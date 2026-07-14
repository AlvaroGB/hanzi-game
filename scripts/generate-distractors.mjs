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
import { CONFUSABLE_MAP } from '../src/constants/confusables.js';
import WORD_BREAKDOWN from '../src/constants/wordBreakdown.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'src/constants/semanticDistractors.json');

// The confusion-type taxonomy every distractor is tagged with. Kept in one place so
// the generator prompt, the sanitizer, and validate-distractors.mjs agree. The tag is
// pedagogical metadata (why this foil is confusable) that downstream features — the B1
// "why wrong?" micro-coach, ErrorPatternEngine analytics — can read; runtime MC wiring
// only needs the id, so an untagged legacy entry is still valid.
export const DISTRACTOR_TAGS = [
  'same-radical',       // shares a character / visually-confusable component
  'near-pinyin',        // near-identical romanisation (differs by a sound)
  'same-tone-family',   // same base syllable, different/identical tone confusion
  'semantic-neighbour', // same meaning field / topic / part of speech
  'classic-L2-trap',    // textbook beginner mix-up (this/that, in/at, 二/两)
];
const TAG_SET = new Set(DISTRACTOR_TAGS);

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const DEEPSEEK_MODEL = 'deepseek-chat';

const argv = process.argv.slice(2);
const DRY_RUN = argv.includes('--dry-run');
const LIMIT = (() => {
  const i = argv.indexOf('--limit');
  return i >= 0 ? parseInt(argv[i + 1], 10) : Infinity;
})();
// --sample N: instead of the first N missing words (which are all HSK 1, since the vocab
// is level-ordered), take N missing words EVENLY SPACED across the whole missing list so a
// pilot covers HSK 1/2/3. Used to prove shape + measure cost representatively.
const SAMPLE = (() => {
  const i = argv.indexOf('--sample');
  return i >= 0 ? parseInt(argv[i + 1], 10) : 0;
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

// ── Pinyin proximity ──
// Vocab pinyin is tone-marked, no spaces (e.g. "zhōngxuéshēng"). Strip diacritics to
// compare the toneless syllable skeleton: two words that romanise to the same base
// letters are either near-homophones or a same-tone-family confusion (jìde vs juéde,
// 二 èr vs 两 liǎng are caught by shared chars/L2 traps instead). Cheap, pure string op.
const toneless = (py = '') => py.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Component chars of a word: its own characters PLUS any breakdown component chars.
// WORD_BREAKDOWN is keyed by hanzi and lists {char, meaning} per component, so it lets a
// multi-char word match a foil that merely shares an inner component.
function componentChars(v) {
  const set = new Set(v.hanzi.split(''));
  const bd = WORD_BREAKDOWN[v.hanzi];
  if (Array.isArray(bd)) for (const part of bd) if (part?.char) set.add(part.char);
  return set;
}

// The set of characters visually confusable with any character in `chars`, via the
// look-alike CONFUSABLE_MAP the char-disc drill already uses. Feeds same-radical foils.
function confusableChars(chars) {
  const out = new Set();
  for (const c of chars) {
    const look = CONFUSABLE_MAP.get(c);
    if (look) for (const l of look) out.add(l);
  }
  return out;
}

// ── Candidate pool: same HSK ±1, RANKED by confusability so the strongest foils are
// guaranteed in-pool, then capped. A flat slice would hand the model an arbitrary
// subset and miss the best distractors. The ranking now leans on the app's existing
// assets — CONFUSABLE_MAP (look-alikes), WORD_BREAKDOWN (shared components) and pinyin
// proximity — before the LLM makes the final pedagogical call. ──
function candidatePool(target) {
  const tTopics = new Set(target.topics || []);
  const tChars = componentChars(target);
  const tLookAlikes = confusableChars(tChars);
  const tPinyin = toneless(target.pinyin);
  const score = (v) => {
    let s = 0;
    const vChars = componentChars(v);
    if ([...vChars].some(c => tChars.has(c))) s += 4;              // shares a char/component
    if ([...vChars].some(c => tLookAlikes.has(c))) s += 3;        // visually confusable char
    const vPinyin = toneless(v.pinyin);
    if (vPinyin && vPinyin === tPinyin) s += 3;                   // same toneless syllables
    else if (vPinyin && tPinyin && (vPinyin.includes(tPinyin) || tPinyin.includes(vPinyin))) s += 2; // near-pinyin
    if ((v.topics || []).some(t => tTopics.has(t))) s += 3;       // same topic
    if (v.type && v.type === target.type) s += 2;                // same part of speech
    if (v.hanzi.length === target.hanzi.length) s += 1;          // same length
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
4. Words sharing a character or a look-alike character with the target.

TAG each distractor with the ONE reason it is most confusable, from this fixed set:
- "same-radical": shares a character, component, or look-alike character with the target.
- "near-pinyin": romanises almost identically (jìde vs juéde, sìshí vs shísì).
- "same-tone-family": same base syllable, the learner confuses the tone.
- "semantic-neighbour": same meaning field / topic / part of speech (爱 vs 喜欢).
- "classic-L2-trap": textbook beginner mix-up (this/that, in/at, 二 vs 两).

HARD RULES:
- Choose ONLY ids that appear in the POOL. Never invent a word.
- Never choose a word whose English meaning is the SAME as the target (that would be a correct answer).
- Return 4-6 ids, best first. Every entry MUST have a "tag" from the set above.

OUTPUT — a single raw JSON object, no markdown:
{"distractors":[{"id":"<pool id>","tag":"<one of the tags>","reason":"<≤8 words why it's confusable>"}]}`;

function buildUserPrompt(target, pool) {
  const poolLines = pool.map(v => `${v.id}\t${v.pinyin}\t${v.english}\t(HSK${v.hsk}, ${v.type || '?'})`).join('\n');
  return `TARGET: ${target.id}\t${target.pinyin}\t${target.english}\t(HSK${target.hsk}, ${target.type || '?'})

POOL (choose distractor ids only from here):
${poolLines}`;
}

// Running token tally so a pilot can report measured cost and extrapolate the full run.
const usage = { prompt: 0, completion: 0, calls: 0 };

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
  if (data?.usage) {
    usage.prompt += data.usage.prompt_tokens || 0;
    usage.completion += data.usage.completion_tokens || 0;
    usage.calls += 1;
  }
  const text = data?.choices?.[0]?.message?.content || '';
  let parsed;
  try { parsed = JSON.parse(text); } catch {
    const m = text.match(/\{[\s\S]*\}/);
    parsed = m ? JSON.parse(m[0]) : null;
  }
  return Array.isArray(parsed?.distractors) ? parsed.distractors : [];
}

// Infer a confusion tag mechanically when the model omits or invents one, so every
// entry ends up with a valid tag from DISTRACTOR_TAGS. Mirrors the pool's own signals.
function inferTag(target, foil) {
  const tChars = componentChars(target);
  const fChars = componentChars(foil);
  if ([...fChars].some(c => tChars.has(c))) return 'same-radical';
  if ([...fChars].some(c => confusableChars(tChars).has(c))) return 'same-radical';
  const tp = toneless(target.pinyin), fp = toneless(foil.pinyin);
  if (tp && fp && tp === fp) return 'same-tone-family';
  if (tp && fp && (tp.includes(fp) || fp.includes(tp))) return 'near-pinyin';
  return 'semantic-neighbour';
}

// Drop anything that isn't a real, non-synonym, non-self pool id; cap at 6. Normalise
// the confusion tag to the fixed taxonomy (fall back to a mechanical inference).
function sanitize(target, raw, poolIds) {
  const seen = new Set();
  const clean = [];
  for (const d of raw) {
    const id = d?.id;
    if (!id || id === target.id || !poolIds.has(id) || seen.has(id)) continue;
    if (isSynonym(target, VOCAB_BY_ID[id])) continue;
    seen.add(id);
    const tag = TAG_SET.has(d?.tag) ? d.tag : inferTag(target, VOCAB_BY_ID[id]);
    clean.push({ id, tag, reason: String(d.reason || '').slice(0, 60) });
    if (clean.length >= 6) break;
  }
  return clean;
}

async function main() {
  const bank = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf-8')) : {};
  const missing = ALL_VOCAB.filter(v => !bank[v.id]);
  let todo;
  if (SAMPLE > 0) {
    const stride = Math.max(1, Math.floor(missing.length / SAMPLE));
    todo = missing.filter((_, i) => i % stride === 0).slice(0, SAMPLE);
  } else {
    todo = missing.slice(0, LIMIT);
  }
  console.error(`${ALL_VOCAB.length} words, ${Object.keys(bank).length} already done, ${todo.length} to do${SAMPLE ? ` (spread sample of ${SAMPLE})` : ''}${DRY_RUN ? ' (dry run)' : ''}.`);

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
    if (usage.calls > 0) {
      // DeepSeek-chat pricing (cache-miss): $0.27 / 1M input, $1.10 / 1M output (USD).
      // Update if the provider's rate card changes — see the claude-api skill's note that
      // DeepSeek/Grok pricing is not Anthropic's; confirm against api.deepseek.com/pricing.
      const IN = 0.27 / 1e6, OUT_$ = 1.10 / 1e6;
      const cost = usage.prompt * IN + usage.completion * OUT_$;
      const perCall = cost / usage.calls;
      const remaining = ALL_VOCAB.length - Object.keys(bank).length;
      console.error(`\nTOKENS: ${usage.prompt} in + ${usage.completion} out over ${usage.calls} calls`);
      console.error(`COST: $${cost.toFixed(4)} this run ($${perCall.toFixed(5)}/word)`);
      console.error(`EST full run of ${ALL_VOCAB.length} words: ~$${(perCall * ALL_VOCAB.length).toFixed(2)} total (${remaining} words, ~$${(perCall * remaining).toFixed(2)} left)`);
    }
  } else {
    console.error(`Dry run complete — ${todo.length} prompts buildable. Pools look sane above.`);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
