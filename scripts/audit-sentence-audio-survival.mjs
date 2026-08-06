#!/usr/bin/env node
/**
 * audit-sentence-audio-survival.mjs — Inventory + gate report for example-sentence audio.
 *
 * Answers: of the current bank, how many clips pass technical identity/duration
 * gates, how many are orphaned/broken, and how many survive under the xAI-only
 * sentence policy (ElevenLabs sentence clips are retired).
 *
 * Usage:
 *   node scripts/audit-sentence-audio-survival.mjs
 *   node scripts/audit-sentence-audio-survival.mjs --json
 *
 * See .claude/skills/audio-generation/SKILL.md → "Sentence audio quality checklist".
 */
import { readFileSync, existsSync, statSync, readdirSync } from 'fs';
import { createHash } from 'crypto';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const json = process.argv.includes('--json');

const loadJson = (rel) => JSON.parse(readFileSync(resolve(ROOT, rel), 'utf8'));
const md5_12 = (t) => createHash('md5').update(t).digest('hex').slice(0, 12);

function durationMs(abs) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', abs],
    { encoding: 'utf8' }
  );
  if (r.status !== 0) return null;
  const d = parseFloat((r.stdout || '').trim());
  return Number.isFinite(d) ? Math.round(d * 1000) : null;
}

const man = loadJson('public/audio/manifest.json');
const sentMap = loadJson('src/example-sentences.json');
const vocab = loadJson('src/hsk-vocabulary.json');
const idToHsk = new Map(vocab.map((e) => [e.id, e.hsk]));
const hanziToHsk = new Map();
for (const e of vocab) {
  const cur = hanziToHsk.get(e.hanzi);
  if (cur == null || e.hsk < cur) hanziToHsk.set(e.hanzi, e.hsk);
}

const zhMeta = new Map();
for (const [key, list] of Object.entries(sentMap)) {
  const hsk = idToHsk.get(key) ?? hanziToHsk.get(key) ?? null;
  for (const s of Array.isArray(list) ? list : []) {
    if (!s?.zh) continue;
    const py = s.py || s.pinyin || '';
    const syl = Math.max(
      (s.zh.match(/[\u3400-\u9FFF]/g) || []).length,
      py.split(/\s+/).map((t) => t.replace(/[^A-Za-z\u00C0-\u017FüÜvV]/g, '')).filter(Boolean).length
    );
    const prev = zhMeta.get(s.zh);
    if (!prev || (hsk != null && (prev.hsk == null || hsk < prev.hsk))) {
      zhMeta.set(s.zh, { hsk, syllables: syl || 1 });
    }
  }
}

const baked = man.sentences || {};
const diskFiles = readdirSync(resolve(ROOT, 'public/audio/sentences')).filter((f) => f.endsWith('.mp3'));
const manifestRels = new Set(Object.values(baked));

const counts = {
  bankUnique: zhMeta.size,
  manifestKeys: Object.keys(baked).length,
  diskMp3: diskFiles.length,
  noManifest: 0,
  missingFile: 0,
  tinyFile: 0,
  unreadable: 0,
  tooShort: 0,
  tooLong: 0,
  hashPathMismatch: 0,
  techPass: 0,
  orphanManifest: 0,
  orphanDisk: 0,
};
const byHsk = {};
const ensureHsk = (h) => {
  const k = h == null ? 'unknown' : String(h);
  if (!byHsk[k]) byHsk[k] = { bank: 0, techPass: 0, hardFail: 0, missing: 0 };
  return byHsk[k];
};
const msPerSyl = [];

for (const [zh, meta] of zhMeta) {
  const h = ensureHsk(meta.hsk);
  h.bank++;
  const rel = baked[zh];
  if (!rel) { counts.noManifest++; h.missing++; h.hardFail++; continue; }
  const abs = resolve(ROOT, 'public/audio', rel);
  if (!existsSync(abs)) { counts.missingFile++; h.hardFail++; continue; }
  if (statSync(abs).size < 1500) { counts.tinyFile++; h.hardFail++; continue; }
  const expected = `sentences/${md5_12(zh)}.mp3`;
  const pathOk = rel === expected;
  if (!pathOk) counts.hashPathMismatch++;
  const dur = durationMs(abs);
  if (dur == null) { counts.unreadable++; h.hardFail++; continue; }
  const mps = dur / meta.syllables;
  msPerSyl.push(mps);
  if (dur < 350 || mps < 90) { counts.tooShort++; h.hardFail++; continue; }
  if (mps > 950) { counts.tooLong++; h.hardFail++; continue; }
  if (!pathOk) { h.hardFail++; continue; }
  counts.techPass++;
  h.techPass++;
}

for (const zh of Object.keys(baked)) if (!zhMeta.has(zh)) counts.orphanManifest++;
for (const f of diskFiles) if (!manifestRels.has(`sentences/${f}`)) counts.orphanDisk++;

msPerSyl.sort((a, b) => a - b);
const pct = (p) => (msPerSyl.length ? Math.round(msPerSyl[Math.floor((msPerSyl.length - 1) * p)]) : null);

const report = {
  inventory: {
    bankUniqueZh: counts.bankUnique,
    manifestSentenceKeys: counts.manifestKeys,
    diskSentenceMp3: counts.diskMp3,
  },
  technicalGates: {
    noManifestEntry: counts.noManifest,
    missingFile: counts.missingFile,
    tinyFile: counts.tinyFile,
    unreadable: counts.unreadable,
    tooShortDuration: counts.tooShort,
    tooLongDuration: counts.tooLong,
    hashPathMismatch: counts.hashPathMismatch,
    techPassExactTextFile: counts.techPass,
  },
  orphans: {
    manifestKeysNotInBank: counts.orphanManifest,
    diskFilesNotInManifest: counts.orphanDisk,
  },
  durationMsPerSyllable: { n: msPerSyl.length, p10: pct(0.1), p50: pct(0.5), p90: pct(0.9) },
  byHsk,
  policy: {
    // Sentence path is xAI-only going forward. Existing clips were ElevenLabs.
    provider: 'xAI',
    techPassButLegacyProvider: counts.techPass,
    surviveUnderXaiPolicy: 0,
    bankToBakeWithXai: counts.bankUnique,
  },
};

if (json) {
  console.log(JSON.stringify(report, null, 2));
  process.exit(0);
}

const pctOf = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '—');
console.log('Sentence audio survival audit');
console.log('=============================');
console.log(`Bank unique zh:     ${report.inventory.bankUniqueZh}`);
console.log(`Manifest keys:      ${report.inventory.manifestSentenceKeys}`);
console.log(`Disk MP3s:          ${report.inventory.diskSentenceMp3}`);
console.log('');
console.log('Technical gates (identity + duration, provider-agnostic)');
console.log(`  tech-pass:        ${report.technicalGates.techPassExactTextFile}  (${pctOf(report.technicalGates.techPassExactTextFile, report.inventory.bankUniqueZh)} of bank)`);
console.log(`  no manifest:      ${report.technicalGates.noManifestEntry}`);
console.log(`  missing file:     ${report.technicalGates.missingFile}`);
console.log(`  duration fail:    ${report.technicalGates.tooShortDuration + report.technicalGates.tooLongDuration}`);
console.log(`  path/hash fail:   ${report.technicalGates.hashPathMismatch}`);
console.log(`  orphan manifest:  ${report.orphans.manifestKeysNotInBank}`);
console.log(`  orphan disk:      ${report.orphans.diskFilesNotInManifest}`);
console.log('');
console.log('xAI sentence policy');
console.log(`  survive (xAI):    ${report.policy.surviveUnderXaiPolicy}`);
console.log(`  retire (legacy):  ${report.policy.techPassButLegacyProvider} tech-pass ElevenLabs clips`);
console.log(`  bake with xAI:    ${report.policy.bankToBakeWithXai}`);
console.log('');
console.log('By HSK (bank / tech-pass / hard-fail)');
for (const [hsk, row] of Object.entries(byHsk).sort((a, b) => a[0].localeCompare(b[0]))) {
  console.log(`  HSK ${hsk}: ${row.bank} / ${row.techPass} / ${row.hardFail}`);
}
