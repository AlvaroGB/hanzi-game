#!/usr/bin/env node
/**
 * Generate PWA/TWA app icons for Hanzi Samurai
 * Uses sharp to convert inline SVG → PNG at multiple sizes
 */
import { execSync } from 'child_process';
import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

// Samurai-themed icon: dark background with 漢 character and katana slash
const makeSVG = (size, maskable = false) => {
  const pad = maskable ? size * 0.1 : 0; // maskable safe zone = inner 80%
  const s = size;
  const cx = s / 2;
  const cy = s / 2;
  const r = s / 2 - pad;

  // Scale factor relative to 512
  const sf = s / 512;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="70%">
      <stop offset="0%" stop-color="#2a1c14"/>
      <stop offset="100%" stop-color="#0f0a06"/>
    </radialGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="40%">
      <stop offset="0%" stop-color="rgba(200,160,80,0.3)"/>
      <stop offset="100%" stop-color="rgba(200,160,80,0)"/>
    </radialGradient>
    <linearGradient id="slash" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#e8e0d0" stop-opacity="0"/>
      <stop offset="30%" stop-color="#e8e0d0" stop-opacity="0.9"/>
      <stop offset="70%" stop-color="#c8a050" stop-opacity="0.9"/>
      <stop offset="100%" stop-color="#c8a050" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Background -->
  ${maskable
    ? `<rect width="${s}" height="${s}" fill="url(#bg)"/>`
    : `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#bg)"/>
       <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#4a3a2a" stroke-width="${2*sf}"/>`
  }

  <!-- Golden glow -->
  <circle cx="${cx}" cy="${cy * 0.95}" r="${r * 0.7}" fill="url(#glow)"/>

  <!-- Katana slash diagonal -->
  <line x1="${cx - r * 0.55}" y1="${cy + r * 0.45}" x2="${cx + r * 0.55}" y2="${cy - r * 0.45}"
        stroke="url(#slash)" stroke-width="${4 * sf}" stroke-linecap="round"/>

  <!-- 漢 character (main) -->
  <text x="${cx}" y="${cy + r * 0.12}"
        font-family="'Noto Serif SC', 'SimSun', serif"
        font-size="${r * 0.9}px" font-weight="bold"
        fill="#c8a050" text-anchor="middle" dominant-baseline="central"
        stroke="#1a0a00" stroke-width="${2 * sf}">漢</text>
  <text x="${cx}" y="${cy + r * 0.12}"
        font-family="'Noto Serif SC', 'SimSun', serif"
        font-size="${r * 0.9}px" font-weight="bold"
        fill="#c8a050" text-anchor="middle" dominant-baseline="central">漢</text>

  <!-- Subtle border ring -->
  ${!maskable ? `<circle cx="${cx}" cy="${cy}" r="${r - 4 * sf}" fill="none" stroke="rgba(200,160,80,0.15)" stroke-width="${1.5*sf}"/>` : ''}
</svg>`;
};

// Write SVGs then convert
const configs = [
  { name: 'icon-192.png', size: 192, maskable: false },
  { name: 'icon-512.png', size: 512, maskable: false },
  { name: 'icon-512-maskable.png', size: 512, maskable: true },
];

for (const cfg of configs) {
  const svg = makeSVG(cfg.size, cfg.maskable);
  const svgPath = join(outDir, cfg.name.replace('.png', '.svg'));
  const pngPath = join(outDir, cfg.name);
  writeFileSync(svgPath, svg);

  try {
    execSync(`npx sharp-cli -i "${svgPath}" -o "${pngPath}" -- resize ${cfg.size} ${cfg.size}`, { stdio: 'pipe' });
    console.log(`✓ Generated ${cfg.name} (${cfg.size}x${cfg.size}${cfg.maskable ? ', maskable' : ''})`);
  } catch (e) {
    console.error(`✗ Failed to generate ${cfg.name}: ${e.message}`);
  }
}

// Clean up SVG intermediaries
import { unlinkSync } from 'fs';
for (const cfg of configs) {
  try { unlinkSync(join(outDir, cfg.name.replace('.png', '.svg'))); } catch {}
}

console.log('\nDone! Icons saved to public/icons/');
