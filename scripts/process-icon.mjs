#!/usr/bin/env node
/**
 * Process the Grok samurai icon into PWA/TWA icon sizes.
 * - Removes the grey/beige external background
 * - For maskable: fills corners with red (#e02020) to match the icon's red bg
 * - Generates 192px, 512px, and 512px maskable
 */
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'icons');

const src = process.argv[2];
if (!src) { console.error('Usage: node process-icon.mjs <source-image-path>'); process.exit(1); }

const meta = await sharp(src).metadata();
console.log(`Source: ${meta.width}x${meta.height}, ${meta.format}`);

// Read raw pixels with alpha
const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width, height, channels } = info;

// --- Standard icon (transparent background) ---
const stdBuf = Buffer.from(data);
const bgR = data[0], bgG = data[1], bgB = data[2];
console.log(`Background color detected: rgb(${bgR}, ${bgG}, ${bgB})`);

for (let i = 0; i < data.length; i += channels) {
  const r = data[i], g = data[i+1], b = data[i+2];
  const dist = Math.sqrt((r - bgR)**2 + (g - bgG)**2 + (b - bgB)**2);
  if (dist < 55) {
    stdBuf[i+3] = 0; // transparent
  }
}

// Standard 512
await sharp(stdBuf, { raw: { width, height, channels } })
  .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(join(outDir, 'icon-512.png'));
console.log('✓ icon-512.png');

// Standard 192
await sharp(stdBuf, { raw: { width, height, channels } })
  .resize(192, 192, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .png()
  .toFile(join(outDir, 'icon-192.png'));
console.log('✓ icon-192.png');

// --- Maskable icon (fill corners with the icon's red background color) ---
// For maskable, replace the grey bg with red (#e02020) to match the icon's main color
const maskBuf = Buffer.from(data);
const fillR = 0xe0, fillG = 0x20, fillB = 0x20; // Red matching the icon's bg

for (let i = 0; i < data.length; i += channels) {
  const r = data[i], g = data[i+1], b = data[i+2];
  const dist = Math.sqrt((r - bgR)**2 + (g - bgG)**2 + (b - bgB)**2);
  if (dist < 55) {
    maskBuf[i] = fillR;
    maskBuf[i+1] = fillG;
    maskBuf[i+2] = fillB;
    maskBuf[i+3] = 255; // fully opaque
  }
}

// Maskable: resize content to 80% with red padding (safe zone)
await sharp(maskBuf, { raw: { width, height, channels } })
  .resize(430, 430, { fit: 'contain', background: { r: fillR, g: fillG, b: fillB, alpha: 255 } })
  .extend({
    top: 41, bottom: 41, left: 41, right: 41,
    background: { r: fillR, g: fillG, b: fillB, alpha: 255 }
  })
  .png()
  .toFile(join(outDir, 'icon-512-maskable.png'));
console.log('✓ icon-512-maskable.png');

console.log('\nDone!');
