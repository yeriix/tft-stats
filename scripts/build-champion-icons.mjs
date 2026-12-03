import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

// Generates square 128px WebP icons for the champions of the current set,
// cropping the center of the official art (the original sprites are only 48px).
const BASE_URL = 'https://raw.githubusercontent.com/noxelisdev/TFT_DDragon/master/img/champion';
const SET_KEY = 'TFTSet18';
const SIZE = 128;
const CONCURRENCY = 6;

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataFile = path.join(root, 'backend', 'src', 'main', 'resources', 'static-data', 'champion.json');
const outDir = path.join(root, 'frontend', 'public', 'tft', 'champions');

const { data } = JSON.parse(await readFile(dataFile, 'utf8'));

// One entry per champion id of the current set
const champions = new Map();
for (const [key, entry] of Object.entries(data)) {
  if (key.includes(SET_KEY) && entry.image?.full && !champions.has(entry.id)) {
    champions.set(entry.id, entry.image.full);
  }
}

await mkdir(outDir, { recursive: true });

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

async function buildIcon([id, fileName]) {
  const source = await download(`${BASE_URL}/${fileName}`);
  const { width, height } = await sharp(source).metadata();
  const side = Math.min(width, height);
  const left = Math.floor((width - side) / 2);
  const icon = await sharp(source)
    .extract({ left, top: 0, width: side, height: side })
    .resize(SIZE, SIZE)
    .webp({ quality: 85 })
    .toBuffer();
  await writeFile(path.join(outDir, `${id}.webp`), icon);
}

const queue = [...champions.entries()];
const failures = [];
let done = 0;

async function worker() {
  while (queue.length > 0) {
    const item = queue.shift();
    try {
      await buildIcon(item);
    } catch (error) {
      failures.push(`${item[0]}: ${error.message}`);
    }
    done++;
    if (done % 10 === 0) {
      console.log(`${done} / ${champions.size}`);
    }
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));

console.log(`Done: ${champions.size - failures.length} icons generated in ${outDir}`);
if (failures.length > 0) {
  console.error(`${failures.length} failed:\n${failures.join('\n')}`);
  process.exit(1);
}