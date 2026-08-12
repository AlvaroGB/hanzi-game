#!/usr/bin/env node
/**
 * Generate PWA/TWA app icons for DuoMian
 * Uses sharp to convert inline SVG to PNG at multiple sizes.
 */
import { mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// DuoMian icon: a red/yellow perspective cube that stays legible at favicon size.
const makeSVG = (size, maskable = false) => {
  const pad = maskable ? size * 0.1 : 0; // maskable safe zone = inner 80%
  const s = size;
  const cx = s / 2;
  const cy = s / 2;
  const r = s / 2 - pad;

  // Scale factor relative to 512
  const sf = s / 512;
  const faceScale = maskable ? 0.98 : 1.14;
  const cube = {
    top: `${cx},${cy - r * 0.78 * faceScale} ${cx + r * 0.62 * faceScale},${cy - r * 0.38 * faceScale} ${cx},${cy + r * 0.02 * faceScale} ${cx - r * 0.62 * faceScale},${cy - r * 0.38 * faceScale}`,
    left: `${cx - r * 0.62 * faceScale},${cy - r * 0.38 * faceScale} ${cx},${cy + r * 0.02 * faceScale} ${cx},${cy + r * 0.82 * faceScale} ${cx - r * 0.62 * faceScale},${cy + r * 0.42 * faceScale}`,
    right: `${cx + r * 0.62 * faceScale},${cy - r * 0.38 * faceScale} ${cx},${cy + r * 0.02 * faceScale} ${cx},${cy + r * 0.82 * faceScale} ${cx + r * 0.62 * faceScale},${cy + r * 0.42 * faceScale}`,
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <linearGradient id="topFace" x1="28%" y1="18%" x2="78%" y2="68%">
      <stop offset="0%" stop-color="#fff36a"/>
      <stop offset="55%" stop-color="#ffd33d"/>
      <stop offset="100%" stop-color="#ffb21c"/>
    </linearGradient>
    <linearGradient id="leftFace" x1="12%" y1="22%" x2="62%" y2="88%">
      <stop offset="0%" stop-color="#ff5a3d"/>
      <stop offset="58%" stop-color="#f2362f"/>
      <stop offset="100%" stop-color="#b81f25"/>
    </linearGradient>
    <linearGradient id="rightFace" x1="42%" y1="18%" x2="88%" y2="88%">
      <stop offset="0%" stop-color="#ff9d26"/>
      <stop offset="56%" stop-color="#ff6b1f"/>
      <stop offset="100%" stop-color="#d83a20"/>
    </linearGradient>
    <linearGradient id="edge" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff7b0" stop-opacity="0.8"/>
      <stop offset="50%" stop-color="#fff7b0" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#481006" stop-opacity="0.55"/>
    </linearGradient>
    <filter id="softShadow" x="-35%" y="-25%" width="170%" height="165%">
      <feDropShadow dx="0" dy="${10 * sf}" stdDeviation="${10 * sf}" flood-color="#3c0a04" flood-opacity="0.48"/>
    </filter>
  </defs>

  <!-- Perspective cube -->
  <g filter="url(#softShadow)">
    <polygon points="${cube.left}" fill="url(#leftFace)" stroke="#4a1008" stroke-width="${5 * sf}" stroke-linejoin="round"/>
    <polygon points="${cube.right}" fill="url(#rightFace)" stroke="#4a1008" stroke-width="${5 * sf}" stroke-linejoin="round"/>
    <polygon points="${cube.top}" fill="url(#topFace)" stroke="#4a1008" stroke-width="${5 * sf}" stroke-linejoin="round"/>
    <polyline points="${cx - r * 0.62 * faceScale},${cy - r * 0.38 * faceScale} ${cx},${cy + r * 0.02 * faceScale} ${cx + r * 0.62 * faceScale},${cy - r * 0.38 * faceScale}" fill="none" stroke="url(#edge)" stroke-width="${3.4 * sf}" stroke-linecap="round" stroke-linejoin="round"/>
    <line x1="${cx}" y1="${cy + r * 0.02 * faceScale}" x2="${cx}" y2="${cy + r * 0.82 * faceScale}" stroke="rgba(72,16,6,0.38)" stroke-width="${3 * sf}" stroke-linecap="round"/>
    <line x1="${cx - r * 0.45 * faceScale}" y1="${cy - r * 0.39 * faceScale}" x2="${cx - r * 0.04 * faceScale}" y2="${cy - r * 0.15 * faceScale}" stroke="#fff7a8" stroke-width="${4 * sf}" stroke-linecap="round" opacity="0.82"/>
  </g>

</svg>`;
};

// Write SVGs then convert
const configs = [
  { name: 'favicon-16.png', size: 16, maskable: false },
  { name: 'favicon-32.png', size: 32, maskable: false },
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-512-maskable.png', size: 512, maskable: true },
];

for (const cfg of configs) {
  const svg = makeSVG(cfg.size, cfg.maskable);
  const pngPath = join(outDir, cfg.name);
  try {
    await sharp(Buffer.from(svg)).png().toFile(pngPath);
    console.log(`✓ Generated ${cfg.name} (${cfg.size}x${cfg.size}${cfg.maskable ? ', maskable' : ''})`);
  } catch (e) {
    console.error(`✗ Failed to generate ${cfg.name}: ${e.message}`);
  }
}

console.log('\nDone! Icons saved to public/icons/');
