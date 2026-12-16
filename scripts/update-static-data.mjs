import { access, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// ---------------------------------------------------------------------------
// Configuration: the app supports the current set and the previous one.
// To move to a new set: add it at the top of the list, remove the oldest one
// and run the script again (the files of removed sets are deleted automatically).
//
//  - commit: commit of https://github.com/noxelisdev/TFT_DDragon to read the set from.
//            It is pinned so the layout of the mirror cannot change under our feet.
//            Latest commit: git ls-remote https://github.com/noxelisdev/TFT_DDragon.git HEAD
//  - layout: 'modern' = tft-*.json files with ready-made icons (patch 19.1 onwards)
//            'legacy' = champion.json, item.json and trait.json with several sets and splash art
// ---------------------------------------------------------------------------
const SETS = [
  { number: 19, layout: 'modern', commit: '4685b0e79fa95873e6e4a1ad09130989396f04c2' },
  { number: 18, layout: 'legacy', commit: '88f1994979ee4a60ba99349c1383f01bad34e9da' },
];

const CHAMPION_SIZE = 128;
const ITEM_SIZE = 64;
const CONCURRENCY = 8;
const FORCE = process.argv.includes('--force');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const staticDataDir = path.join(root, 'backend', 'src', 'main', 'resources', 'static-data');
const publicDir = path.join(root, 'frontend', 'public', 'tft');
const outputDirs = {
  champion: path.join(publicDir, 'champions'),
  item: path.join(publicDir, 'items'),
  trait: path.join(publicDir, 'traits'),
};

const failures = [];
const written = new Set(); // files written in this run: a newer set is never overwritten by an older one
const expected = { champion: new Set(), item: new Set(), trait: new Set() };

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function download(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        return Buffer.from(await response.arrayBuffer());
      }
      lastError = new Error(`HTTP ${response.status} for ${url}`);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

async function runAll(jobs, label) {
  const queue = [...jobs];
  async function worker() {
    while (queue.length > 0) {
      const job = queue.shift();
      try {
        await job.run();
      } catch (error) {
        failures.push(`${label} ${job.name}: ${error.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log(`  ${label}: ${jobs.length} checked`);
}

async function skip(target) {
  return written.has(target) || (!FORCE && (await exists(target)));
}

function webpJob(name, url, target, size, cropCenter = false) {
  return {
    name,
    run: async () => {
      if (await skip(target)) return;
      const source = await download(url);
      let image = sharp(source);
      if (cropCenter) {
        const { width, height } = await sharp(source).metadata();
        const side = Math.min(width, height);
        image = image.extract({ left: Math.floor((width - side) / 2), top: 0, width: side, height: side });
      }
      await writeFile(target, await image.resize(size, size).webp({ quality: 85 }).toBuffer());
      written.add(target);
    },
  };
}

function copyJob(name, url, target) {
  return {
    name,
    run: async () => {
      if (await skip(target)) return;
      await writeFile(target, await download(url));
      written.add(target);
    },
  };
}

// Legacy files contain several sets: keep only the entries of the requested one
function selectEntries(data, kind, set) {
  if (set.layout === 'modern') {
    return data;
  }
  return Object.fromEntries(
    Object.entries(data).filter(
      ([key, entry]) =>
        key.includes(`TFTSet${set.number}`) || (kind !== 'champion' && entry.id.startsWith('DA_')),
    ),
  );
}

await Promise.all([...Object.values(outputDirs), staticDataDir].map((dir) => mkdir(dir, { recursive: true })));

// Newest set first, so that its art wins when an id exists in two sets
for (const set of SETS) {
  console.log(`Set ${set.number} (${set.layout})`);
  const base = `https://raw.githubusercontent.com/noxelisdev/TFT_DDragon/${set.commit}`;
  const setDir = path.join(staticDataDir, `set${set.number}`);
  await mkdir(setDir, { recursive: true });

  const entries = {};
  for (const kind of ['champion', 'item', 'trait']) {
    const fileName = set.layout === 'modern' ? `tft-${kind}.json` : `${kind}.json`;
    const raw = JSON.parse((await download(`${base}/data/en_US/${fileName}`)).toString('utf8'));
    const selected = selectEntries(raw.data, kind, set);
    await writeFile(path.join(setDir, `${kind}.json`), JSON.stringify({ data: selected }));
    entries[kind] = Object.values(selected);
    console.log(`  data ${kind}: ${entries[kind].length} entries`);
  }

  const champions = entries.champion.filter((e) => (set.layout === 'modern' ? e.image?.icon : e.image?.full));
  champions.forEach((e) => expected.champion.add(`${e.id}.webp`));
  await runAll(
    champions.map((e) =>
      set.layout === 'modern'
        ? webpJob(e.id, `${base}/img/champion/${e.image.icon}`, path.join(outputDirs.champion, `${e.id}.webp`), CHAMPION_SIZE)
        : webpJob(e.id, `${base}/img/champion/${e.image.full}`, path.join(outputDirs.champion, `${e.id}.webp`), CHAMPION_SIZE, true),
    ),
    'champion icons',
  );

  const items = entries.item.filter((e) => e.image?.full);
  items.forEach((e) => expected.item.add(`${e.id}.webp`));
  await runAll(
    items.map((e) => webpJob(e.id, `${base}/img/item/${e.image.full}`, path.join(outputDirs.item, `${e.id}.webp`), ITEM_SIZE)),
    'item icons',
  );

  const traits = entries.trait.filter((e) => e.image?.full);
  traits.forEach((e) => expected.trait.add(e.image.full));
  await runAll(
    traits.map((e) => copyJob(e.id, `${base}/img/trait/${e.image.full}`, path.join(outputDirs.trait, e.image.full))),
    'trait icons',
  );
}

if (failures.length > 0) {
  console.error(`\n${failures.length} downloads failed (nothing was deleted):\n${failures.join('\n')}`);
  process.exit(1);
}

// Cleanup: remove icons and data of sets that are no longer configured
for (const [kind, dir] of Object.entries(outputDirs)) {
  for (const file of await readdir(dir)) {
    if (!expected[kind].has(file)) {
      await rm(path.join(dir, file));
      console.log(`Removed unused ${kind} file ${file}`);
    }
  }
}
const keep = new Set(SETS.map((set) => `set${set.number}`));
for (const entry of await readdir(staticDataDir, { withFileTypes: true })) {
  if (entry.isDirectory() && /^set\d+$/.test(entry.name) && !keep.has(entry.name)) {
    await rm(path.join(staticDataDir, entry.name), { recursive: true });
    console.log(`Removed static data of ${entry.name}`);
  }
}

console.log(`\nDone: static data and icons ready for sets ${SETS.map((set) => set.number).join(' and ')}.`);