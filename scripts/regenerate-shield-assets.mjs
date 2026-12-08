#!/usr/bin/env node
/**
 * scripts/regenerate-shield-assets.mjs
 * Spec 021 (R-009) — Utilidad local idempotente para regenerar los emblemas e íconos PWA
 * del Escudo oficial sin recorte a partir de `.tmp-assets/escudo-misak.png`.
 *
 * NOTA: Este script NO se ejecuta durante `pnpm build:web` ni en CI; los archivos generados
 * dentro de `apps/web-client/public/` se versionan en Git.
 */

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(join(process.cwd(), 'apps/backend-service/package.json'));
const sharp = require('sharp');

const SOURCE_SHIELD = join(process.cwd(), '.tmp-assets/escudo-misak.png');
const PUBLIC_DIR = join(process.cwd(), 'apps/web-client/public');
const BRAND_DIR = join(PUBLIC_DIR, 'brand');

if (!existsSync(SOURCE_SHIELD)) {
  console.error(`❌ No se encontró el recurso fuente: ${SOURCE_SHIELD}`);
  process.exit(1);
}

mkdirSync(BRAND_DIR, { recursive: true });

const TRANSPARENT_BG = { r: 0, g: 0, b: 0, alpha: 0 };
const BLACK_BG = { r: 0, g: 0, b: 0, alpha: 1 };

async function renderShieldPng(size, marginFraction, background) {
  const innerSize = Math.max(8, Math.round(size * (1 - 2 * marginFraction)));
  const resized = await sharp(SOURCE_SHIELD)
    .resize(innerSize, innerSize, {
      fit: 'contain',
      background: TRANSPARENT_BG,
    })
    .png()
    .toBuffer();

  return sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background,
    },
  })
    .composite([{ input: resized, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Icon type
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, buffer } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir.writeUInt8(size >= 256 ? 0 : size, 0);
    dir.writeUInt8(size >= 256 ? 0 : size, 1);
    dir.writeUInt8(0, 2); // Color palette
    dir.writeUInt8(0, 3); // Reserved
    dir.writeUInt16LE(1, 4); // Color planes
    dir.writeUInt16LE(32, 6); // Bits per pixel
    dir.writeUInt32LE(buffer.length, 8);
    dir.writeUInt32LE(offset, 12);

    dirBuffers.push(dir);
    dataBuffers.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

async function writeAsset(relativePath, buffer) {
  const outPath = join(PUBLIC_DIR, relativePath);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, buffer);
  console.log(`✅ ${relativePath} (${buffer.length} bytes)`);
}

async function main() {
  // 1. Emblema maestro cuadrado 1024x1024 (PNG + WebP con transparencia completa)
  const brandPng = await renderShieldPng(1024, 0.04, TRANSPARENT_BG);
  await writeAsset('brand/escudo-misak.png', brandPng);

  const brandWebp = await sharp(brandPng)
    .webp({ quality: 92, alphaQuality: 100, effort: 6 })
    .toBuffer();
  await writeAsset('brand/escudo-misak.webp', brandWebp);

  // 2. Íconos PWA standard ('any')
  await writeAsset('icon-192x192.png', await renderShieldPng(192, 0.06, TRANSPARENT_BG));
  await writeAsset('icon-512x512.png', await renderShieldPng(512, 0.06, TRANSPARENT_BG));

  // 3. Íconos PWA 'maskable' sobre #000000 con 18 % de zona segura por lado (64 % área central)
  await writeAsset('icon-maskable-192x192.png', await renderShieldPng(192, 0.18, BLACK_BG));
  await writeAsset('icon-maskable-512x512.png', await renderShieldPng(512, 0.18, BLACK_BG));

  // 4. Apple Touch Icon 180x180 sobre #000000 con 10 % de margen
  await writeAsset('apple-touch-icon.png', await renderShieldPng(180, 0.1, BLACK_BG));

  // 5. Favicon multi-tamaño (16x16, 32x32, 48x48)
  const icoEntries = [];
  for (const size of [16, 32, 48]) {
    icoEntries.push({ size, buffer: await renderShieldPng(size, 0.05, TRANSPARENT_BG) });
  }
  await writeAsset('favicon.ico', buildIcoFromPngs(icoEntries));
}

main().catch((error) => {
  console.error('❌ Error al regenerar los assets del escudo:', error);
  process.exit(1);
});
