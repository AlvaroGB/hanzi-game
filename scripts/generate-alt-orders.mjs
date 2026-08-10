#!/usr/bin/env node
/**
 * generate-alt-orders.mjs — offline proposer for Sentence Builder alternate word orders.
 *
 * WHY THIS IS OFFLINE AND HUMAN-REVIEWED
 * --------------------------------------
 * Sentence Builder grades a learner's tile arrangement against ONE stored order.
 * Chinese word order is genuinely flexible for some constructions — a time-when
 * adverbial can sit either after the subject ("他每天下午在图书馆学习。") or in front
 * of it ("每天下午他在图书馆学习。") — so the single stored order marks correct
 * answers wrong.
 *
 * The fix is NOT a runtime heuristic. A naive "time word after the subject is
 * frontable" rule produces confident false positives even inside this narrow shape:
 *
 *   我们放假三天。   三天 is a DURATION COMPLEMENT, not a movable time-when
 *                    adverbial. "三天我们放假。" is ungrammatical.
 *   这个星期很忙。   这个星期 IS the subject ("this week is busy"). There is no
 *                    separate subject to front around.
 *
 * A wrong "Correct!" teaches bad grammar, so the app only ever consults
 * src/constants/sentenceAltOrders.json — a static, pre-approved lookup. This script
 * PROPOSES entries; a human content reviewer accepts or rejects each one, and
 * rejections are recorded in REJECTED below so a re-run can never resurrect them.
 *
 * WHAT IT MATCHES
 * ---------------
 * Only the one shape that was measured to be worth it: [Subject][Time-run][rest],
 * where the time run begins at tile index 1 (immediately after the subject) and uses
 * ONLY words from the closed TIME_WHEN list. The proposed alternate is
 * [Time-run][Subject][rest]. Nothing else is inferred.
 *
 * Eligibility mirrors sentenceBuilderSample() in src/minimal/Study.jsx exactly, via
 * the shared tiler in scripts/lib/sentence-tiles.mjs (no out-of-vocab tiles, 3–8 word
 * tiles, trailing punctuation only).
 *
 * Usage:
 *   node scripts/generate-alt-orders.mjs            # propose + write the review file
 *   node scripts/generate-alt-orders.mjs --write    # ALSO merge accepted entries into
 *                                                   # src/constants/sentenceAltOrders.json
 *   node scripts/generate-alt-orders.mjs --verbose  # print every rejection with its reason
 *
 * Outputs:
 *   scripts/out/alt-orders-review.json  — human review file (accepted + rejected)
 *   src/constants/sentenceAltOrders.json (only with --write; merged, never clobbered)
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve } from 'path';
import { ROOT, makeTiler, loadSentences } from './lib/sentence-tiles.mjs';

const argv = process.argv.slice(2);
const WRITE = argv.includes('--write');
const VERBOSE = argv.includes('--verbose');

const OUT_DATA = resolve(ROOT, 'src/constants/sentenceAltOrders.json');
const OUT_REVIEW = resolve(ROOT, 'scripts/out/alt-orders-review.json');

// ─────────────────────────────────────────────────────────────────────────────
// 1. TIME_WHEN — closed, hand-authored list of movable time-WHEN adverbials.
// ─────────────────────────────────────────────────────────────────────────────
// Deliberately NOT derived from topics: ['calendar'] / ['time']. Those tags pull in
// bare nouns (点, 天, 星期, 月, 年, 小时, 次) that are measure/duration nouns, not
// standalone frontable adverbials — matching on them generates garbage.
//
// Membership test for this list: can the word stand alone at the very front of a
// sentence, before the subject, as "at/on <when>"? Only then does it belong here.
//
// Deliberately EXCLUDED, and why:
//   - Frequency/aspect adverbs (常常, 经常, 一直, 总是, 往往, 老是, 正在, 刚刚, 就,
//     才, 又, 再, 已经): preverbal only. "常常我去" is ungrammatical.
//   - Bare time nouns / measure nouns (天, 年, 月, 星期, 周, 小时, 分钟, 点, 次, 岁,
//     时候, 日子, 时间): duration or head-noun uses, never standalone adverbials.
//   - Ownable time nouns (生日, 暑假, 寒假, 空儿): "我暑假很长" is possessive
//     ("my summer break is long"), not "[I][in summer] am long" — fronting breaks it.
//   - 至今 / 暂时 / 整天 / 然后 / 未来: preverbal or connective; fronted forms are
//     awkward-to-wrong, and the corpus yield is negligible.
//   - 有时 ("sometimes"): a SEGMENTATION TRAP. 有时间 is not a vocab surface form, so
//     greedy longest-match splits it 有时|间 — "你有时间吗？" tiles as
//     [你][有时][间][吗] and a naive match would emit "有时你间吗", which is gibberish.
//     Dropping it costs two genuinely valid sentences (我有时晚上出去走走 /
//     你有时会想家吗) and buys immunity from a whole class of corrupt output. 有时候
//     is unaffected and stays. (See also the bound-morpheme note in the handoff:
//     scripts/audit-bound-morphemes.mjs is the natural home for auditing this split.)
const TIME_WHEN = new Set([
  // deictic days / years
  '今天', '明天', '昨天', '后天', '前天', '那天',
  '今年', '明年', '去年', '前年', '后年',
  // parts of the day
  '早上', '早晨', '上午', '中午', '下午', '晚上', '昨晚', '白天', '夜里', '半夜',
  // weeks / recurrence
  '每天', '周末', '上周', '下周', '上次', '下次',
  // seasons + festival (adverbial "in spring" / "at Spring Festival")
  '春天', '夏天', '秋天', '冬天', '春节',
  // deictic / relative time
  '现在', '最近', '刚才', '后来', '当时', '那时候', '那会儿', '从前', '将来', '今后',
  '一会儿',
  // habitual framing (frontable, unlike the frequency adverbs above)
  '平时', '平常', '通常', '有时候',
  // bare relative-time adverbials — see POSTPOSITION_RISK below, pronoun subjects only
  '以前', '以后', '之前', '之后',
]);

// 以前/以后/之前/之后 are ALSO postpositions ("吃饭以前", "春节以前"). When the tile in
// front of them is a noun they attach to it and are not a standalone constituent, so
// fronting would shred the phrase. Restricting them to PRONOUN subjects ("我以前…")
// keeps only the unambiguous standalone-adverbial reading.
const POSTPOSITION_RISK = new Set(['以前', '以后', '之前', '之后']);

// ─────────────────────────────────────────────────────────────────────────────
// 2. SUBJECTS — closed list of tiles allowed in the position-0 subject slot.
// ─────────────────────────────────────────────────────────────────────────────
// Pronouns plus simple bare person nouns. Everything else at position 0 in this
// corpus is a verb (下课以后, 睡觉以前), a place (学校, 图书馆, 北京), or a time-ish
// noun (生日) — none of which is a subject the time phrase can front around.
const PRONOUNS = new Set([
  '我', '你', '您', '他', '她', '它', '我们', '你们', '他们', '她们', '咱们', '咱', '大家',
]);
const PERSON_NOUNS = new Set([
  '妈妈', '爸爸', '父亲', '母亲', '哥哥', '姐姐', '弟弟', '妹妹', '爷爷', '奶奶',
  '儿子', '女儿', '丈夫', '妻子', '孩子',
  '老师', '学生', '小学生', '同学', '校长', '班长', '组长', '主任', '教练',
  '医生', '大夫', '警察', '司机', '经理', '老板', '同事', '朋友', '农民',
]);
const SUBJECTS = new Set([...PRONOUNS, ...PERSON_NOUNS]);

// ─────────────────────────────────────────────────────────────────────────────
// 3. Hard disqualifiers.
// ─────────────────────────────────────────────────────────────────────────────
// Determiners: "这个星期很忙。" — 这个星期 is the SUBJECT, not subject+time. These can
// never open a [Subject][Time] match. SUBJECTS already excludes them; listed
// explicitly so the intent survives future edits to the subject list.
const DETERMINERS = new Set(['这', '那', '每', '这个', '那个', '这些', '那些', '哪', '哪个']);

// Numerals: guard against duration complements ("放假三天", "住了两年"). The closed
// TIME_WHEN list already keeps bare 天/年/小时 out of a run, so this is belt-and-braces
// for any future list edit.
const NUMERALS = new Set([
  '一', '二', '两', '三', '四', '五', '六', '七', '八', '九', '十', '半', '几', '多少',
  '百', '千', '万', '第一', '第二', '第三',
]);

// A predicate cannot start with a bare particle.
const PARTICLES = new Set(['了', '的', '吗', '呢', '吧', '啊', '呀', '啦', '么', '着', '过']);

// ─────────────────────────────────────────────────────────────────────────────
// 4. REJECTED — human review decisions, keyed by the exact `zh` sentence.
// ─────────────────────────────────────────────────────────────────────────────
// Every entry here was PROPOSED by the matcher above and then rejected by content
// review. Keeping them in the source means a re-run can never resurrect a sentence a
// human already ruled ungrammatical. Add to this list, never delete from it.
const REJECTED = {
  // ── Stranded monosyllabic predicate ──
  // The matcher is blind to how much predicate is left after the subject. When the
  // whole predicate is ONE syllable, the time adverbial is carrying the sentence and
  // fronting it leaves the verb dangling. 明天见 / 我们明天见 are the idiomatic forms;
  // 明天我们见 is not something a speaker says.
  '我们明天见！': 'Fronting strands the monosyllabic 见 — "明天我们见！" is not idiomatic (明天见 / 我们明天见 are).',
  '我们一会儿见。': 'Same stranded-见 problem as 我们明天见 — "一会儿我们见。" reads as a broken sentence, not a farewell.',
  // ── Fronting creates a garden-path reading ──
  '我明天会他。': '会 here is the verb "to meet", but "明天我会他" strongly invites the auxiliary reading ("tomorrow I will…he"), leaving a broken sentence. The canonical order keeps 会 verbal.',
};

// ─────────────────────────────────────────────────────────────────────────────
// 5. Matcher.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Find the [Subject][Time-run][rest] shape. Returns a proposal, or a rejection with
 * the disqualifier that fired, or null when the sentence simply doesn't match.
 */
function propose(zh, tiles) {
  const subject = tiles[0];

  // Contiguous run of time-when tiles starting immediately after position 0.
  let end = 1;
  while (end < tiles.length && TIME_WHEN.has(tiles[end])) end++;
  const run = tiles.slice(1, end);
  if (!run.length) return null; // not this shape at all — silent, not a "rejection"

  // From here on the sentence LOOKS like [X][Time…][rest], i.e. it is tempting to a
  // naive rule. Every exit below is a recorded rejection, not a silent skip.
  if (DETERMINERS.has(subject)) return { skip: 'position-0 is a determiner — the time phrase IS the subject (这个星期… class)' };
  if (TIME_WHEN.has(subject)) return { skip: 'position-0 is itself a time word — there is no subject to front around' };
  if (!SUBJECTS.has(subject)) return { skip: `position-0 "${subject}" is not a pronoun or a simple person noun (verb / place / other)` };

  const rest = tiles.slice(end);
  if (!rest.length) return { skip: 'nothing left after the time run — no predicate to front around' };
  if (rest[0] === '的') return { skip: 'time word is inside a 的-phrase (a noun modifier, not an adverbial)' };
  if (PARTICLES.has(rest[0])) return { skip: `predicate starts with the particle ${rest[0]}` };
  if (NUMERALS.has(rest[0])) return { skip: 'numeral right after the time run (duration-complement risk, 放假三天 class)' };
  if (rest[0] === '是' && rest[rest.length - 1] === '的') return { skip: '是…的 construction — the time word may sit inside the focus' };
  if (run.some(t => POSTPOSITION_RISK.has(t)) && !PRONOUNS.has(subject)) {
    return { skip: `${run.find(t => POSTPOSITION_RISK.has(t))} after a bare noun reads as a postposition, not a standalone adverbial` };
  }

  return { alt: [...run, subject, ...rest] };
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. Main.
// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  const tiler = await makeTiler();
  const sentences = loadSentences();

  const seen = new Set();
  const accepted = [];
  const autoRejected = [];
  const manualRejected = [];
  let eligible = 0;

  for (const [headword, list] of Object.entries(sentences)) {
    for (const s of list || []) {
      const zh = s?.zh;
      if (!zh || seen.has(zh)) continue;
      seen.add(zh);
      const t = tiler(zh);
      if (!t) continue;
      eligible++;
      const r = propose(zh, t.tiles);
      if (!r) continue;
      if (r.skip) { autoRejected.push({ zh, headword, tiles: t.tiles, reason: r.skip }); continue; }
      if (REJECTED[zh]) { manualRejected.push({ zh, headword, reason: REJECTED[zh] }); continue; }
      accepted.push({
        zh,
        headword,
        canonical: t.tiles,
        alternates: [r.alt],
        canonicalText: t.tiles.join(' ') + t.trailing,
        alternateText: r.alt.join(' ') + t.trailing,
      });
    }
  }

  mkdirSync(resolve(ROOT, 'scripts/out'), { recursive: true });
  writeFileSync(OUT_REVIEW, JSON.stringify({
    generatedFrom: 'src/example-sentences.json',
    uniqueEligibleSentences: eligible,
    accepted: accepted.length,
    autoRejected: autoRejected.length,
    manualRejected: manualRejected.length,
    entries: accepted,
    autoRejections: autoRejected,
    manualRejections: manualRejected,
  }, null, 2) + '\n');

  console.error(`${eligible} unique Sentence-Builder-eligible sentences.`);
  console.error(`  ${accepted.length} proposed alternates`);
  console.error(`  ${autoRejected.length} auto-rejected by a disqualifier`);
  console.error(`  ${manualRejected.length} rejected by prior human review`);
  console.error(`Review file: ${OUT_REVIEW}`);
  if (VERBOSE) {
    for (const r of autoRejected) console.error(`  [auto] ${r.zh} — ${r.reason}`);
    for (const r of manualRejected) console.error(`  [human] ${r.zh} — ${r.reason}`);
  }

  if (!WRITE) {
    console.error('\nDry run — pass --write to merge accepted entries into sentenceAltOrders.json.');
    return;
  }

  // MERGE, never clobber: another agent/session may own entries in this file.
  const existing = existsSync(OUT_DATA) ? JSON.parse(readFileSync(OUT_DATA, 'utf-8')) : {};
  const merged = { ...existing };
  for (const e of accepted) {
    const prior = merged[e.zh] || [];
    const key = (arr) => arr.join(' ');
    const seenOrders = new Set(prior.map(key));
    merged[e.zh] = [...prior, ...e.alternates.filter(a => !seenOrders.has(key(a)))];
  }
  // Any sentence a human later rejected must not linger in shipped data.
  for (const zh of Object.keys(REJECTED)) delete merged[zh];

  // Hand-readable layout: one alternate per line, tiles kept inline. Matches the
  // shape the file was hand-seeded with, so diffs stay reviewable.
  const sortedKeys = Object.keys(merged).sort();
  const body = sortedKeys.map((zh) => {
    const rows = merged[zh].map(a => '    ' + JSON.stringify(a).replace(/","/g, '", "')).join(',\n');
    return `  ${JSON.stringify(zh)}: [\n${rows}\n  ]`;
  }).join(',\n');
  writeFileSync(OUT_DATA, `{\n${body}\n}\n`);
  console.error(`\nWrote ${sortedKeys.length} entries to ${OUT_DATA} (${Object.keys(existing).length} were already present).`);
}

main().catch(e => { console.error(e); process.exit(1); });
