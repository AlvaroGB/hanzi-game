#!/usr/bin/env node
/**
 * Lightweight content ↔ study index for graphify / agents.
 * Code-only AST graphs miss hsk-vocabulary.json + example-sentences.json;
 * this sidecar makes content coverage queryable without an LLM pass.
 *
 * Usage: node scripts/graphify-index-content.mjs
 * Output: graphify-out/content-index.json
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'graphify-out');
mkdirSync(outDir, { recursive: true });

const vocab = JSON.parse(readFileSync(join(root, 'src/hsk-vocabulary.json'), 'utf8'));
const sentences = JSON.parse(readFileSync(join(root, 'src/example-sentences.json'), 'utf8'));

const particleGrammar = (await import(pathToFileURL(join(root, 'src/constants/particleGrammar.js')).href)).default;
const prepositionGrammar = (await import(pathToFileURL(join(root, 'src/constants/prepositionGrammar.js')).href)).default;

// Avoid importing drills.js (it pulls JSON via vocabData with import attributes).
const drillsSrc = readFileSync(join(root, 'src/minimal/drills.js'), 'utf8');
const liveDrills = [];
const soonDrills = [];
const drillRe = /\{\s*id:\s*'([^']+)'[\s\S]*?mode:\s*([^,]+)[\s\S]*?status:\s*'([^']+)'[\s\S]*?unlockAt:\s*(\d+)/g;
let m;
while ((m = drillRe.exec(drillsSrc))) {
  const modeRaw = m[2].trim();
  const entry = {
    id: m[1],
    mode: modeRaw === 'null' ? null : modeRaw.replace(/^'|'$/g, ''),
    status: m[3],
    unlockAt: Number(m[4]),
  };
  if (entry.status === 'live') liveDrills.push(entry);
  else if (entry.status === 'soon') soonDrills.push(entry);
}

const hsk1to3 = vocab.filter(v => v.hsk >= 1 && v.hsk <= 3);
const byHsk = { 1: 0, 2: 0, 3: 0 };
for (const v of hsk1to3) byHsk[v.hsk] = (byHsk[v.hsk] || 0) + 1;

let withSentences = 0;
let sentenceTotal = 0;
const missingSentences = [];
for (const v of hsk1to3) {
  const entries = sentences[v.id] || sentences[v.hanzi] || [];
  if (entries.length) {
    withSentences += 1;
    sentenceTotal += entries.length;
  } else if (missingSentences.length < 40) {
    missingSentences.push({ id: v.id, hanzi: v.hanzi, hsk: v.hsk });
  }
}

const grammarKeys = new Set([
  ...Object.keys(particleGrammar || {}),
  ...Object.keys(prepositionGrammar || {}),
]);
const grammarHeadwordsInVocab = hsk1to3.filter(v => grammarKeys.has(v.hanzi));
const orphanGrammarKeys = [...grammarKeys].filter(
  (h) => !hsk1to3.some(v => v.hanzi === h),
);

const index = {
  builtAt: new Date().toISOString(),
  vocab: {
    hsk1to3: hsk1to3.length,
    byHsk,
  },
  sentences: {
    keyedEntries: Object.keys(sentences).length,
    wordsWithAtLeastOne: withSentences,
    wordsMissing: hsk1to3.length - withSentences,
    totalExamples: sentenceTotal,
    missingSample: missingSentences,
  },
  grammar: {
    particleAndPrepKeys: grammarKeys.size,
    headwordsInHsk1to3: grammarHeadwordsInVocab.length,
    orphanKeysNotInVocab: orphanGrammarKeys,
    note: 'Study grammar drill gates on PARTICLE_GRAMMAR|PREPOSITION_GRAMMAR; GrammarRules inventory uses HSK_GRAMMAR topics. GrammarSrs.js is intentionally unwired.',
  },
  drills: {
    live: liveDrills.map(d => ({ id: d.id, mode: d.mode, unlockAt: d.unlockAt })),
    soon: soonDrills.map(d => ({ id: d.id, mode: d.mode })),
    grammarDrillUnlockAt: liveDrills.find(d => d.id === 'grammar')?.unlockAt ?? null,
  },
  agentHints: [
    'Prefer this file for content coverage questions; graphify AST graph for code wiring.',
    'After vocab/sentence edits: node scripts/graphify-index-content.mjs',
    'Grammar UX backlog: lower grammar unlockAt, Today Path grammar step, Library teach→grammar, defer GrammarSrs.',
  ],
};

const outPath = join(outDir, 'content-index.json');
writeFileSync(outPath, JSON.stringify(index, null, 2) + '\n');
console.log(`wrote ${outPath}`);
console.log(`  vocab HSK1–3: ${index.vocab.hsk1to3}`);
console.log(`  words with sentences: ${index.sentences.wordsWithAtLeastOne} / missing ${index.sentences.wordsMissing}`);
console.log(`  grammar headwords: ${index.grammar.headwordsInHsk1to3} (keys ${index.grammar.particleAndPrepKeys})`);
console.log(`  live drills: ${index.drills.live.length}; grammar unlockAt=${index.drills.grammarDrillUnlockAt}`);
