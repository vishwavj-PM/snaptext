import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const ROOT = process.cwd();
const DIST = resolve(ROOT, 'dist');

function run(command) {
  execSync(command, { stdio: 'inherit', cwd: ROOT });
}

function ensureDependencies() {
  const requiredPackages = ['vite', '@vitejs/plugin-react'];
  const missing = requiredPackages.filter((pkg) => !existsSync(resolve(ROOT, 'node_modules', pkg)));
  if (missing.length > 0) {
    console.error(
      `[Snaptext] Missing project dependencies (${missing.join(', ')}). Run "npm install" first.`
    );
    process.exit(1);
  }
}

/**
 * Generates deterministic PNG extension icons (16, 32, 48, 128) using pure Node zlib
 * so the extension is immediately loadable with zero external image dependencies.
 */
function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = size * 0.22;
  const pad = Math.max(1, Math.round(size * 0.14));
  const stroke = Math.max(1.5, size * 0.09);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      // Rounded square SDF
      const cx = Math.abs(x + 0.5 - size / 2) - (size / 2 - radius);
      const cy = Math.abs(y + 0.5 - size / 2) - (size / 2 - radius);
      const outsideDist = Math.hypot(Math.max(cx, 0), Math.max(cy, 0)) + Math.min(Math.max(cx, cy), 0) - radius;

      if (outsideDist > 0.5) {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
        continue;
      }

      // Fluent blue-indigo gradient background
      const t = (x + y) / (2 * size);
      let r = Math.round(15 + t * 22);
      let g = Math.round(108 + t * 18);
      let b = Math.round(212 + t * 34);
      let a = Math.round(Math.min(1, Math.max(0, 0.5 - outsideDist)) * 255);

      // Draw crisp white viewfinder corners + center text bars
      const inLeft = x >= pad && x < pad + stroke;
      const inRight = x >= size - pad - stroke && x < size - pad;
      const inTop = y >= pad && y < pad + stroke;
      const inBottom = y >= size - pad - stroke && y < size - pad;
      const armLen = size * 0.26;
      const nearH = x < pad + armLen || x >= size - pad - armLen;
      const nearV = y < pad + armLen || y >= size - pad - armLen;

      const isCorner =
        ((inTop || inBottom) && nearH && x >= pad && x < size - pad) ||
        ((inLeft || inRight) && nearV && y >= pad && y < size - pad);

      const barLeft = size * 0.29;
      const barRight = size * 0.71;
      const bar1Y = size * 0.37;
      const bar2Y = size * 0.50;
      const bar3Y = size * 0.63;
      const barH = Math.max(1, size * 0.065);
      const isTextBar =
        x >= barLeft &&
        ((x <= barRight && Math.abs(y - bar1Y) <= barH) ||
          (x <= barRight && Math.abs(y - bar2Y) <= barH) ||
          (x <= size * 0.56 && Math.abs(y - bar3Y) <= barH));

      if (isCorner || isTextBar) {
        r = 255;
        g = 255;
        b = 255;
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function generateIcons() {
  const iconDirs = [
    resolve(ROOT, 'public/assets/icons'),
    resolve(DIST, 'assets/icons'),
  ];
  for (const dir of iconDirs) {
    mkdirSync(dir, { recursive: true });
    for (const size of [16, 32, 48, 128]) {
      writeFileSync(resolve(dir, `icon-${size}.png`), createIconPng(size));
    }
  }
}

function copyTesseractAssets() {
  const tesseractOut = resolve(DIST, 'assets/tesseract');
  const tessdataOut = resolve(DIST, 'assets/tessdata');
  mkdirSync(tesseractOut, { recursive: true });
  mkdirSync(tessdataOut, { recursive: true });

  const workerSrc = resolve(ROOT, 'node_modules/tesseract.js/dist/worker.min.js');
  if (existsSync(workerSrc)) {
    cpSync(workerSrc, resolve(tesseractOut, 'worker.min.js'));
  } else {
    console.warn('[Snaptext build] Warning: tesseract.js worker.min.js not found.');
  }

  const coreDir = resolve(ROOT, 'node_modules/tesseract.js-core');
  if (existsSync(coreDir)) {
    for (const file of readdirSync(coreDir)) {
      if (file.startsWith('tesseract-core') && (file.endsWith('.wasm') || file.endsWith('.wasm.js'))) {
        cpSync(resolve(coreDir, file), resolve(tesseractOut, file));
      }
    }
  } else {
    console.warn('[Snaptext build] Warning: tesseract.js-core directory not found.');
  }

  const engDataDir = resolve(ROOT, 'node_modules/@tesseract.js-data/eng/4.0.0_best_int');
  const engFallbackDir = resolve(ROOT, 'node_modules/@tesseract.js-data/eng');
  const sourceDir = existsSync(engDataDir) ? engDataDir : engFallbackDir;
  if (existsSync(sourceDir)) {
    for (const file of readdirSync(sourceDir)) {
      if (file.endsWith('.traineddata.gz') || file.endsWith('.traineddata')) {
        cpSync(resolve(sourceDir, file), resolve(tessdataOut, file));
      }
    }
  } else {
    console.warn('[Snaptext build] Warning: @tesseract.js-data/eng not found.');
  }

  // Also copy any custom offline language packs placed in src/assets/tessdata
  const customTessdata = resolve(ROOT, 'src/assets/tessdata');
  if (existsSync(customTessdata)) {
    for (const file of readdirSync(customTessdata)) {
      if (file.endsWith('.traineddata.gz') || file.endsWith('.traineddata')) {
        cpSync(resolve(customTessdata, file), resolve(tessdataOut, file));
      }
    }
  }
}

ensureDependencies();

console.log('[Snaptext] Generating icons...');
generateIcons();

console.log('[Snaptext] Building extension pages (popup, options, offscreen)...');
run('npx --no-install vite build --config vite.config.ts');

console.log('[Snaptext] Building background service worker...');
run('npx --no-install vite build --config vite.background.config.ts');

console.log('[Snaptext] Building content overlay script...');
run('npx --no-install vite build --config vite.content.config.ts');

console.log('[Snaptext] Bundling local Tesseract WASM & traineddata assets...');
copyTesseractAssets();

console.log('[Snaptext] Build complete -> dist/');
