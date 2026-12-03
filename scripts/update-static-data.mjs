import { access, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// ---------------------------------------------------------------------------
// Configuration. To move to a new set: change SET and MIRROR_COMMIT
// (the latest commit of https://github.com/noxelisdev/TFT_DDragon) and run again.
// The commit is pinned so the layout of the mirror cannot change under our feet.
// ---------------------------------------------------------------------------
const SET = 19;
const MIRROR_COMMIT = '4685b0e79fa95873e6e4a1ad09130989396f04c2';

const CHAMPION_SIZE = 128;
const ITEM_SIZE = 64;
const CONCURRENCY = 8;
const FORCE = process.argv.includes('--force');

const BASE = `https://raw.githubusercontent.com/noxelisdev/TFT_DDragon/${MIRROR_COMMIT}`;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'backend', 'src', 'main', 'resources', 'static-data', `set${SET}`);
const publicDir = path.join(root, 'frontend', 'public', 'tft');
const championsDir = path.join(publicDir, 'champions');
const itemsDir = path.join(publicDir, 'items');
const traitsDir = path.join(publicDir, 'traits');

const failures = [];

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
  console.log(`${label}: ${jobs.length} checked`);
}

function webpJob(name, url, target, size) {
  return {
    name,
    run: async () => {
      if (!FORCE && (await exists(target))) return;
      const source = await download(url);
      const output = await sharp(source).resize(size, size).webp({ quality: 85 }).toBuffer();
      await writeFile(target, output);
    },
  };
}

function copyJob(name, url, target) {
  return {
    name,
    run: async () => {
      if (!FORCE && (await exists(target))) return;
      await writeFile(target, await download(url));
    },
  };
}

await Promise.all([dataDir, championsDir, itemsDir, traitsDir].map((dir) => mkdir(dir, { recursive: true })));

// 1. Data files (renamed to the names the backend expects)
const data = {};
for (const kind of ['champion', 'item', 'trait']) {
  const file = path.join(dataDir, `${kind}.json`);
  const content = await download(`${BASE}/data/en_US/tft-${kind}.json`);
  await writeFile(file, content);
  data[kind] = Object.values(JSON.parse(content.toString('utf8')).data);
  console.log(`Data ${kind}: ${data[kind].length} entries`);
}

// 2. Icons
await runAll(
  data.champion
    .filter((entry) => entry.image?.icon)
    .map((entry) => webpJob(entry.id, `${BASE}/img/champion/${entry.image.icon}`, path.join(championsDir, `${entry.id}.webp`), CHAMPION_SIZE)),
  'Champion icons',
);
await runAll(
  data.item
    .filter((entry) => entry.image?.full)
    .map((entry) => webpJob(entry.id, `${BASE}/img/item/${entry.image.full}`, path.join(itemsDir, `${entry.id}.webp`), ITEM_SIZE)),
  'Item icons',
);
await runAll(
  data.trait
    .filter((entry) => entry.image?.full)
    .map((entry) => copyJob(entry.id, `${BASE}/img/trait/${entry.image.full}`, path.join(traitsDir, entry.image.full))),
  'Trait icons',
);

if (failures.length > 0) {
  console.error(`\n${failures.length} downloads failed:\n${failures.join('\n')}`);
  process.exit(1);
}
console.log(`\nDone: static data and icons for set ${SET} are ready.`);