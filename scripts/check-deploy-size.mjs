#!/usr/bin/env node
// Deploy-size + media-pin guard. Run AFTER `STRIP_DEPLOY_MEDIA=1 npm run build`.
//   (a) dist/ must stay under BUDGET_BYTES and must not contain audio/ or tales/
//       when media stripping is expected (STRIP_DEPLOY_MEDIA=1 or VERCEL).
//   (b) MEDIA_SHA in src/utils/mediaHost.js must point at a commit whose
//       public/audio + public/tales trees equal HEAD's.
// `--write-hash` refreshes scripts/media-pin.json (offline fallback for (b)).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const dist = path.join(root, 'dist');
// Measured stripped dist ≈ 15.4 MB (12 MB assets, 2.7 MB screenshots, rest static).
// Budget = 22 MB (~+43% headroom). The unstripped build is ~353 MB.
const BUDGET_BYTES = 22 * 1024 * 1024;
const pinFile = path.join(root, 'scripts', 'media-pin.json');

const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const fail = (m) => { console.error(`✗ check-deploy-size: ${m}`); process.exit(1); };

function dirSize(d) {
  let n = 0;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    n += e.isDirectory() ? dirSize(p) : fs.statSync(p).size;
  }
  return n;
}

const sha = /MEDIA_SHA\s*=\s*'([0-9a-f]{40})'/.exec(fs.readFileSync(path.join(root, 'src/utils/mediaHost.js'), 'utf8'))?.[1];
if (!sha) fail('could not read MEDIA_SHA from src/utils/mediaHost.js');

// Fingerprint of the committed media: the two git tree ids at HEAD.
const localHash = () => ['public/audio', 'public/tales'].map((p) => git('rev-parse', `HEAD:${p}`)).join(':');

if (process.argv.includes('--write-hash')) {
  fs.writeFileSync(pinFile, JSON.stringify({ sha, mediaHash: localHash() }, null, 2) + '\n');
  console.log(`wrote ${path.relative(root, pinFile)} for ${sha}`);
  process.exit(0);
}

// (a) dist checks
if (!fs.existsSync(dist)) fail('dist/ not found — run the build first');
const expectStrip = process.env.STRIP_DEPLOY_MEDIA === '1' || !!process.env.VERCEL;
if (expectStrip) {
  for (const d of ['audio', 'tales']) {
    if (fs.existsSync(path.join(dist, d))) fail(`dist/${d} exists but media stripping is expected — never ship it in deployments`);
  }
}
const size = dirSize(dist);
const mb = (n) => (n / 1048576).toFixed(1);
console.log(`dist size ${mb(size)} MB (budget ${mb(BUDGET_BYTES)} MB)`);
if (size > BUDGET_BYTES) fail(`dist is ${mb(size)} MB, over the ${mb(BUDGET_BYTES)} MB budget. Large media must not be in dist/.`);

// (b) pin freshness
const STALE = 'media changed: update MEDIA_SHA (src/utils/mediaHost.js) to a pushed commit containing the new files, then run `node scripts/check-deploy-size.mjs --write-hash`';
const trees = (ref) => ['public/audio', 'public/tales'].map((p) => git('rev-parse', `${ref}:${p}`));
let pinned = null;
const tryPinned = () => { try { pinned = trees(sha); } catch { pinned = null; } return pinned; };
if (!tryPinned()) {
  try { git('fetch', '--depth=1', '--quiet', 'origin', sha); } catch { /* offline or unreachable */ }
  tryPinned();
}
if (pinned) {
  const head = trees('HEAD');
  if (pinned[0] !== head[0] || pinned[1] !== head[1]) fail(STALE);
  console.log(`✓ MEDIA_SHA ${sha.slice(0, 10)} matches HEAD media`);
} else {
  // Could not obtain the pinned commit: fall back to the committed hash file.
  let rec = null;
  try { rec = JSON.parse(fs.readFileSync(pinFile, 'utf8')); } catch { /* missing */ }
  if (!rec || rec.sha !== sha) fail(`pinned commit ${sha} unavailable and scripts/media-pin.json is missing/out of date (run with --write-hash)`);
  if (rec.mediaHash !== localHash()) fail(STALE);
  console.log('✓ media matches scripts/media-pin.json (pinned commit not fetchable; used stored hash)');
}
