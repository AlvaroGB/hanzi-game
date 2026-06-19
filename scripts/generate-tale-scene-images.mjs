#!/usr/bin/env node
/**
 * Generate tale scene PNGs via xAI Imagine, then convert to webp.
 *
 * Usage:
 *   node scripts/generate-tale-scene-images.mjs              # missing only
 *   node scripts/generate-tale-scene-images.mjs --all        # regenerate all
 *   node scripts/generate-tale-scene-images.mjs breakfast    # specific ids
 *   node scripts/generate-tale-scene-images.mjs --dry-run
 *
 * Needs XAI_API_KEY (env or .env).
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { SCENE_PROMPTS } from './generate-tale-scenes.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const INCOMING = join(ROOT, 'public', 'tales', '_incoming');
const WEBP_DIR = join(ROOT, 'public', 'tales');
const XAI_URL = 'https://api.x.ai/v1/images/generations';
const MODEL = 'grok-imagine-image-quality';
const DELAY_MS = 1200;
const MIN_BYTES = 10_000;

const STYLE_SUFFIX =
  ' Soft illustrated storybook style, warm amber and cream palette, gentle watercolor-digital hybrid. Contemporary China setting. Wide 16:9 landscape composition. Pure visual storytelling only: NO text, NO letters, NO numbers, NO Chinese characters, NO signs with writing, NO labels, NO watermarks, NO logos.';

const args = process.argv.slice(2);
const all = args.includes('--all');
const dryRun = args.includes('--dry-run');
const ids = args.filter(a => !a.startsWith('--'));

function apiKey() {
  if (process.env.XAI_API_KEY) return process.env.XAI_API_KEY;
  try {
    const env = readFileSync(resolve(ROOT, '.env'), 'utf-8');
    const m = env.match(/^\s*XAI_API_KEY\s*=\s*(.+?)\s*$/m);
    if (m) return m[1].replace(/^["']|["']$/g, '');
  } catch {}
  return null;
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function generateImage(prompt, apiK) {
  const resp = await fetch(XAI_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiK}`,
    },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      aspect_ratio: '16:9',
      resolution: '1k',
      response_format: 'b64_json',
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`xAI ${resp.status}: ${err.slice(0, 400)}`);
  }
  const data = await resp.json();
  const b64 = data?.data?.[0]?.b64_json;
  if (!b64) throw new Error('No image data in response');
  return Buffer.from(b64, 'base64');
}

async function main() {
  const apiK = apiKey();
  if (!apiK && !dryRun) {
    console.error('XAI_API_KEY not set (env or .env).');
    process.exit(1);
  }

  const stories = JSON.parse(readFileSync(join(ROOT, 'src', 'stories.json'), 'utf8'));
  mkdirSync(INCOMING, { recursive: true });

  let targets = stories;
  if (ids.length) targets = stories.filter(s => ids.includes(s.id));
  if (!all) {
    targets = targets.filter(s => {
      const webp = join(WEBP_DIR, `${s.id}.webp`);
      if (!existsSync(webp)) return true;
      try { return statSync(webp).size < MIN_BYTES; } catch { return true; }
    });
  }

  if (!targets.length) {
    console.log('All tale scene images present.');
    return;
  }

  console.log(`Generating ${targets.length} scene image(s)...`);
  let ok = 0;
  let fail = 0;

  for (const story of targets) {
    const scene = SCENE_PROMPTS[story.id];
    if (!scene) {
      console.warn(`  skip ${story.id}: no prompt`);
      fail++;
      continue;
    }
    const prompt = scene + STYLE_SUFFIX;
    const out = join(INCOMING, `${story.id}.png`);

    if (dryRun) {
      console.log(`  [dry-run] ${story.id} — ${story.titleEn}`);
      continue;
    }

    process.stdout.write(`  ${story.id}... `);
    try {
      const buf = await generateImage(prompt, apiK);
      if (buf.length < MIN_BYTES) throw new Error(`too small (${buf.length} B)`);
      writeFileSync(out, buf);
      console.log(`ok (${(buf.length / 1024).toFixed(0)} KB)`);
      ok++;
    } catch (e) {
      console.log(`FAIL — ${e.message}`);
      fail++;
    }
    await sleep(DELAY_MS);
  }

  if (!dryRun && ok > 0) {
    console.log('\nConverting PNG → webp...');
    const { execSync } = await import('child_process');
    execSync('node scripts/generate-tale-scenes.mjs', { cwd: ROOT, stdio: 'inherit' });
  }

  console.log(`\nDone: ${ok} generated, ${fail} failed.`);
  if (fail) process.exit(1);
}

main().catch(e => { console.error(e); process.exit(1); });