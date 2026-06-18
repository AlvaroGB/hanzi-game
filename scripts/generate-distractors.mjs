#!/usr/bin/env node
/**
 * generate-distractors.mjs — Offline "smart distractor" bank for meaning-based MCs.
 *
 * The recognition/production cards that ask "what does 这个词 mean?" currently fill
 * their wrong answers with random / same-HSK words, which are trivially eliminable.
 * This script asks a cheap LLM (DeepSeek, same key/endpoint as api/expand.js) to pick,
 * for each word, the 4-6 OTHER REAL vocab words a learner would most plausibly confuse
 * it with — near-synonyms, same-topic same-POS neighbours, classic L2 mix-ups.
 *
 * COST: this is a Tier-A, one-time, build-time spend. Output ships as static JSON
 * (src/constants/semanticDistractors.json) and costs $0 at runtime. The run is
 * resumable — re-running only fills missing entries.
 *
 * SAFETY: the model may only choose ids from a candidate pool we hand it (no
 * hallucinated words), and we drop any distractor that is a true SYNONYM of the
 * target (a synonym would be a *correct* answer). A separate validate-distractors.mjs
 * is the hard build gate; this script applies the same guard so partial output is sane.
 *
 * Usage:
 *   node scripts/generate-distractors.mjs --dry-run            # build prompts, no API calls
 *   node scripts/generate-distractors.mjs --limit 20           # generate first 20 missing
 *   node scripts/generate-distractors.mjs                      # generate all missing
 *
 * Env: DEEPSEEK_API_KEY (required unless --dry-run).
 */

import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'src/constants/semanticDistractors.json');

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

const argv = process.argv.slice(2);
const DRY_RUN = argv.includes('--dry-run');
const LIMIT = (() => {
  const i = argv.indexOf('--limit');
  return i >= 0 ? parseInt(argv[i + 1], 10) : Infinity;
})();

// ── Load vocab (HSK 1-3, mirroring vocabData.js's filter) ──
const ALL_VOCAB = JSON.parse(readFileSync(resolve(ROOT, 'src/hsk-vocabulary.json'), 'utf-8'))
  .filter(v => v.hsk <= 3);
const VOCAB_BY_ID = Object.fromEntries(ALL_VOCAB.map(v => [v.id, v]));

// ── Synonym guard: primary-meaning + substring containment (mirrors vocabData.js) ──
// A distractor whose primary English meaning equals the target's would be a correct
// answer, so it must never be offered. This catches the worst case the LLM will hit.
const primaryMeaning = (en = '') =>
  en.toLowerCase().replace(/\(.*?\)/g, '').split(/[;]/)[0].trim()
    .replace(/^to /, '').replace(/^a /, '').replace(/^the /, '');

// A distractor is invalid if it could itself be a CORRECT answer. Two cases:
//   - same primary English meaning (记得/想起 both "recall") — a broken MC item, even
//     when neither hanzi contains the other. This is the strict distractor invariant.
//   - short/long forms of the same word (牛奶 problem) — same meaning + substring.
// The substring branch is kept for parity with vocabData.js's SYNONYM_MAP, but the
// meaning-equality check is what actually guards MC correctness.
const isSynonym = (a, b) => {
  if (!a || !b) return false;
  if (a.type && b.type && a.type !== b.type) return false;
  return primaryMeaning(a.english) === primaryMeaning(b.english);
};

// ── Candidate pool: same HSK ±1, RANKED by confusability so the strongest foils are
// guaranteed in-pool, then capped. A flat slice would hand the model an arbitrary
// subset and miss the best distractors. ──
function candidatePool(target) {
  const tTopics = new Set(target.topics || []);
  const tChars = new Set(target.hanzi.split(''));
  const score = (v) => {
    let s = 0;
    if (v.hanzi.split('').some(c => tChars.has(c))) s += 4; // shares a character
    if ((v.topics || []).some(t => tTopics.has(t))) s += 3; // same topic
    if (v.type && v.type === target.type) s += 2;           // same part of speech
    if (v.hanzi.length === target.hanzi.length) s += 1;     // same length
    return s;
  };
  return ALL_VOCAB
    .filter(v => v.id !== target.id && Math.abs((v.hsk || 1) - (target.hsk || 1)) <= 1)
    .filter(v => !isSynonym(target, v))
    .sort((a, b) => score(b) - score(a))
    .slice(0, 120); // strongest foils first; cap keeps the prompt small
}

const SYSTEM_PROMPT = `You are a Chinese (Mandarin) vocabulary assessment designer. Given a TARGET word and a POOL of other real HSK words, choose the 4-6 pool words that make the BEST multiple-choice distractors for testing whether a learner truly knows the TARGET's meaning.

A great distractor is plausible-but-wrong — a learner who half-knows the word would be tempted. Prefer, in order:
1. Near-synonyms / same semantic field (爱 vs 喜欢, 看 vs 见 vs 读).
2. Same topic AND same part of speech as the target.
3. Classic L2 beginner mix-ups (this/that, in/at, 二 vs 两).
4. Words sharing a character with the target.

HARD RULES:
- Choose ONLY ids that appear in the POOL. Never invent a word.
- Never choose a word whose English meaning is the SAME as the target (that would be a correct answer).
- Return 4-6 ids, best first.

OUTPUT — a single raw JSON object, no markdown:
{"distractors":[{"id":"<pool id>","reason":"<≤8 words why it's confusable>"}]}`;

function buildUserPrompt(target, pool) {
  const poolLines = pool.map(v => `${v.id}\t${v.pinyin}\t${v.english}\t(HSK${v.hsk}, ${v.type || '?'})`).join('\n');
  return `TARGET: ${target.id}\t${target.pinyin}\t${target.english}\t(HSK${target.hsk}, ${target.type || '?'})

POOL (choose distractor ids only from here):
${poolLines}`;
}

async function callDeepSeek(target, pool) {
  const resp = await fetch(DEEPSEEK_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      max_tokens: 300,
      temperature: 0.4, // mostly deterministic; we want the *best* foils, not variety
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildUserPrompt(target, pool) },
      ],
      response_format: { type: 'json_object' },
    }),
  });
  if (!resp.ok) {
    const body = await resp.text().catch(() => '');
    throw new Error(`DeepSeek ${resp.status}: ${body.slice(0, 160)}`);
  }
  const data = await resp.json();
  const text = data?.choices?.[0]?.message?.content || '';
  let parsed;
  try { parsed = JSON.parse(text); } catch {
    const m = text.match(/\{[\s\S]*\}/);
    parsed = m ? JSON.parse(m[0]) : null;
  }
  return Array.isArray(parsed?.distractors) ? parsed.distractors : [];
}

// Drop anything that isn't a real, non-synonym, non-self pool id; cap at 6.
function sanitize(target, raw, poolIds) {
  const seen = new Set();
  const clean = [];
  for (const d of raw) {
    const id = d?.id;
    if (!id || id === target.id || !poolIds.has(id) || seen.has(id)) continue;
    if (isSynonym(target, VOCAB_BY_ID[id])) continue;
    seen.add(id);
    clean.push({ id, reason: String(d.reason || '').slice(0, 60) });
    if (clean.length >= 6) break;
  }
  return clean;
}

async function main() {
  const bank = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf-8')) : {};
  const todo = ALL_VOCAB.filter(v => !bank[v.id]).slice(0, LIMIT);
  console.error(`${ALL_VOCAB.length} words, ${Object.keys(bank).length} already done, ${todo.length} to do${DRY_RUN ? ' (dry run)' : ''}.`);

  let done = 0;
  for (const target of todo) {
    const pool = candidatePool(target);
    if (DRY_RUN) {
      if (done < 2) console.error(`\n--- ${target.id} (${target.english}) — pool ${pool.length} ---\n${buildUserPrompt(target, pool).slice(0, 400)}…`);
      done++;
      continue;
    }
    try {
      const raw = await callDeepSeek(target, pool);
      const clean = sanitize(target, raw, new Set(pool.map(v => v.id)));
      if (clean.length >= 3) bank[target.id] = clean;
      else console.error(`skip ${target.id}: only ${clean.length} valid distractors`);
    } catch (e) {
      console.error(`error ${target.id}: ${e.message}`);
    }
    if (++done % 25 === 0) {
      writeFileSync(OUT, JSON.stringify(bank, null, 0));
      console.error(`…${done}/${todo.length} (checkpoint saved)`);
    }
  }
  if (!DRY_RUN) {
    writeFileSync(OUT, JSON.stringify(bank, null, 0));
    console.error(`Wrote ${Object.keys(bank).length} entries to ${OUT}`);
  } else {
    console.error(`Dry run complete — ${todo.length} prompts buildable. Pools look sane above.`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
