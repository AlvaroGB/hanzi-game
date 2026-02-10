import { readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Input TSV path (pass as CLI arg or use default)
const tsvPath = process.argv[2] || resolve(__dirname, '../../../HSK 3.0 1-9 Vocabulary & Tracker _ Master Sheet - Sheet24 (1).tsv');
const outPath = resolve(__dirname, '../src/hsk-vocabulary.json');

console.log(`Reading TSV from: ${tsvPath}`);

const raw = readFileSync(tsvPath, 'utf-8');
const lines = raw.split('\n').filter(l => l.trim());

const TARGET_LEVELS = new Set(['1', '2', '3']);
const seen = new Set();
const vocab = [];

for (const line of lines) {
  const parts = line.split('\t');
  if (parts.length < 4) continue;

  let [hanzi, pinyin, level, english] = parts.map(s => s.trim());

  // Filter to HSK 1-3 only
  if (!TARGET_LEVELS.has(level)) continue;

  // Clean hanzi: strip full-width parenthetical annotations like （形） （量） etc.
  hanzi = hanzi.replace(/（[^）]*）/g, '').trim();
  // Take first variant before full-width pipe: 爸爸｜爸 → 爸爸
  hanzi = hanzi.split('｜')[0].trim();

  // Skip empty hanzi after cleaning
  if (!hanzi) continue;

  // Deduplicate by hanzi (keep first occurrence = lower HSK level)
  if (seen.has(hanzi)) continue;
  seen.add(hanzi);

  // Clean pinyin: take first variant before ASCII pipe
  pinyin = pinyin.split('|')[0].trim();
  // Strip parenthetical annotations: dì (dì-èr) → dì, yǒu(yī)xiē → yǒuxiē
  pinyin = pinyin.replace(/\s*\([^)]*\)/g, '').trim();

  // Clean english: trim whitespace
  english = english.trim();

  vocab.push({
    hanzi,
    pinyin,
    hsk: parseInt(level, 10),
    english,
  });
}

// ============================================================
// CLUSTER & SHUFFLE within each HSK level
// ============================================================
// Strategy: group words that share the same first character (e.g. 电话, 电脑, 电视)
// into clusters, then shuffle the clusters. Within each cluster, keep related words
// together. This gives variety while preserving natural word-family groupings.

// Deterministic seed-based shuffle so the JSON is stable across runs
function seededShuffle(arr, seed) {
  const result = [...arr];
  let s = seed;
  const rng = () => { s = (s * 16807 + 0) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function clusterAndShuffle(words, seed) {
  // Group by first character
  const clusters = new Map();
  for (const w of words) {
    const key = w.hanzi[0];
    if (!clusters.has(key)) clusters.set(key, []);
    clusters.get(key).push(w);
  }

  // Convert to array of clusters
  let clusterArr = [...clusters.values()];

  // Shuffle the clusters
  clusterArr = seededShuffle(clusterArr, seed);

  // Within each cluster that has >1 word, shuffle internally too
  clusterArr = clusterArr.map((c, i) => c.length > 1 ? seededShuffle(c, seed + i * 31) : c);

  // Flatten back
  return clusterArr.flat();
}

// Split by level, cluster+shuffle each, then recombine
const byLevel = {};
for (const v of vocab) {
  if (!byLevel[v.hsk]) byLevel[v.hsk] = [];
  byLevel[v.hsk].push(v);
}

const SEED = 42; // Fixed seed for deterministic output
const result = [];
for (const level of [1, 2, 3]) {
  if (byLevel[level]) {
    result.push(...clusterAndShuffle(byLevel[level], SEED + level * 1000));
  }
}

writeFileSync(outPath, JSON.stringify(result, null, 0), 'utf-8');

// Stats
const levelCounts = {};
for (const v of result) {
  levelCounts[v.hsk] = (levelCounts[v.hsk] || 0) + 1;
}

console.log(`\nGenerated: ${outPath}`);
console.log(`Total words: ${result.length}`);
for (const [level, count] of Object.entries(levelCounts)) {
  console.log(`  HSK ${level}: ${count} words`);
}

// Show ordering to verify clustering works
console.log(`\nFirst 20 HSK1 words (should be clustered, not alphabetical):`);
const hsk1 = result.filter(v => v.hsk === 1);
for (let i = 0; i < Math.min(20, hsk1.length); i++) {
  console.log(`  ${i + 1}. ${hsk1[i].hanzi} (${hsk1[i].pinyin}) — ${hsk1[i].english}`);
}

// Show a cluster example
console.log(`\nCluster examples (words sharing first char that appear together):`);
const firstChars = {};
for (let i = 0; i < hsk1.length; i++) {
  const fc = hsk1[i].hanzi[0];
  if (!firstChars[fc]) firstChars[fc] = [];
  firstChars[fc].push({ idx: i, word: hsk1[i].hanzi });
}
let shown = 0;
for (const [char, entries] of Object.entries(firstChars)) {
  if (entries.length >= 3 && shown < 3) {
    console.log(`  "${char}" family: ${entries.map(e => `${e.word}@${e.idx}`).join(', ')}`);
    shown++;
  }
}
