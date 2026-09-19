# Example-sentence level-fit audit (loop)

**Goal:** every example sentence should stay as close to the learner's level as
possible — ideally use only vocabulary at or below the headword's HSK level, and
never introduce out-of-HSK-1–3 characters that create new doubts.

## Method

`/tmp/analyze_sentences.mjs` segments each `zh` sentence greedily against the
HSK 1–3 dictionary (`hsk-vocabulary.json`) and flags:

- **above-level** — an in-scope word whose HSK level exceeds the headword's level
- **out-of-scope (OOS)** — a character that appears in *no* HSK 1–3 word (genuine
  HSK 4+ / untaught char). Conservative single-char approximation.

Full ranked offender list: `/tmp/sentence_offenders.json` (1,644 sentences).

## Baseline (2026-06-21, 5,556 sentences / 2,640 headwords)

| headword level | clean-sentence rate |
|---|---|
| HSK1 | **61.7%** (840/1362) |
| HSK2 | 63.1% (1154/1830) |
| HSK3 | 80.6% (1822/2260) — remaining 19% = pure OOS HSK4+ chars |

- 18.6% of all sentences use an in-scope word **above the headword level**
  (HSK1 headwords worst: 36.3%).
- 16.2% of all sentences contain ≥1 **out-of-scope** character.
- ~50 headwords are themselves out of HSK 1–3 scope (研究, 措施, 仔细, 啥 …) —
  scope leak; sentences exist for words the curriculum never teaches.
- Top recurring OOS chars: 之 项 案 迟 户 政 趣 研 究 严 细 窗 厅 幅 毕 府 …

## Primary metric (use this, not clean-rate)

**Out-of-scope-char rate** = % of sentences containing ≥1 char that's in no HSK
1–3 word. This is the true doubt-causer signal. `/tmp/oos_only.mjs` measures it.
(The clean-rate above over-penalizes HSK1 headwords for unavoidable grammar like
把/被/虽然, so it barely moves even when real fixes land.)

| date | OOS-char rate |
|---|---|
| baseline | 898 / 5556 = 16.2% |
| after batch 1 (45 HSK1 rewrites) | 864 / 5556 = 15.6% |
| after batch 2 (40 HSK1/2 rewrites) | 834 / 5556 = 15.0% |
| after batch 4 (39 HSK3 rewrites) | 794 / 5556 = 14.3% |
| after batch 5 (40 HSK3 rewrites) | 754 / 5556 = 13.6% |
| after batch 6 (40 HSK3 rewrites) | 718 / 5556 = 12.9% |
| after batch 7 (37 HSK3 rewrites) | 682 / 5556 = 12.3% |
| after batch 8 (40 HSK3 rewrites) | 642 / 5556 = 11.6% (fixable 433) |
| after batch 9 (32 HSK3, 8 collocation-keeps) | 609 / 5556 = 11.0% (fixable 400) |
| after batch 10 (36 HSK3 rewrites) | 571 / 5556 = 10.3% (fixable 362) |
| after batch 11 (36 HSK3 rewrites) | 534 / 5556 = 9.6% (fixable 325) — under 10% |
| after batch 12 (38 HSK3 rewrites) | 496 / 5556 = 8.9% (fixable 287) |
| after batch 13 (36 HSK3 rewrites) | 460 / 5556 = 8.3% (fixable 251) |
| after batch 14 (39 HSK2 rewrites) | 424 / 5556 = 7.6% |
| after batch 15 (40 HSK2 rewrites) | 386 / 5556 = 6.9% (HSK2 fixable ~87) |
| after batch 16 (40 HSK2 rewrites) | 346 / 5556 = 6.2% (fixable 137) |
| after batch 17 (38 HSK1/2 rewrites, fixed 乖 bug) | 308 / 5556 = 5.5% |
| after batch 18 (40 mixed-level rewrites) | 268 / 5556 = 4.8% (fixable 51) |
| after batch 19 (51 mixed-level rewrites) | 217 / 5556 = 3.9% (**fixable 0**) |
| after batch 20 (4 HSK1: 踢球/踢足球/王先生/小王) | HSK1 extra-scope (excl. glue + headword) = **0**; gate in `example-sentences.hsk1-oos.test.js` |

## ✅ OOS OBJECTIVE COMPLETE (batch 19)
Genuinely-fixable in-scope out-of-scope sentences = **0**. From 898 baseline → 217
raw, of which **106 are under off-scope (hsk:0 parking-bucket) headwords**
(USER DECISION: keep/cut/retag — intentional, not loop work) and the rest are
**accepted exceptions** (之一/之间, 踢足球, headword-own chars). ~470 sentences
rewritten across 19 batches, all UNCOMMITTED on dev.

Optional remaining dimensions (not done): (a) off-scope-headword sentences pending
user decision; (b) "above-headword-level in-scope vocab" softer metric (18.6% at
baseline — de-prioritized, over-penalizes essential grammar like 把/被/虽然).

**Near floor.** ~70% reduction from baseline. ~51 genuinely-fixable remain (excl.
permanent 踢足球 keep, 之, headword-own chars). 1–2 more batches. The rest of the
268 raw = accepted exceptions + off-scope-headword sentences (intentional).

**CURATOR BLIND SPOT (caught 2×):** curators keep claiming common words are
in-scope from general knowledge — 趣/兴趣 AND 季/季节 are BOTH out of HSK1-3 in
the app's HSK 3.0 data (verified: neither char is in any band-1-3 word). The
`dump_offenders.mjs` script is authoritative; do NOT let a curator skip a sentence
on a "that's in-scope" claim without the script confirming. 季节(季) still needs
fixing in 四/叫作 sentences.

CORRECTION: 趣/兴趣 (interest) IS out of scope (absent from HSK1-3 vocab; only in an
off-scope entry) — confirmed via script. Treat as OOS and swap (兴趣→喜欢/爱好). A
curator wrongly kept 西方's 趣 sentence claiming in-scope; will recur until fixed.

**Fixable now concentrated at HSK2.** Breakdown of the 251: HSK2=163, HSK3=47,
HSK1=39, off-scope=20. Recent batches over-targeted HSK3; PIVOT next batches to
HSK2 (largest bucket, mostly clean single-char swaps). HSK3 nearly floored.

Note: "fixable" now includes idiomatic collocations intentionally kept (踢足球/遇到/新鲜/耐心) — the true should-fix count is lower and will plateau; naturalness > mechanical compliance.

### Refined metric (`/tmp/oos_true.mjs`) — decompose the 718 raw OOS sentences:
- **512 genuinely fixable** (in-scope headwords, real untaught support vocab) ← loop's actual remaining work, ~13 batches.
- **96 under off-scope headwords** ← the 48-headword USER DECISION, not loop work.
- **~110 accepted exceptions** (之 in 之一/之间; headword-own chars like 控 in 控制) ← cannot/should-not remove.

### Resolved: 政府 is avoidable — swap civic actor to 学校/老师/公司. Keep out of HSK1-3.

### RESOLVED: off-scope / hsk:0 headwords are INTENTIONAL
The app standard is **HSK 3.0 (`new-` band)** — 97.6% of vocab matches. `hsk: 0`
is the app's deliberate "present-but-parked-out-of-scope" bucket (165 entries:
~62 are new-4, ~33 new-5). The ~48 off-scope headwords (particles 嘛/啦/哇…,
content words 研究/措施/犯罪/聪明/严重…) are NOT bugs — keep routing sentences
around them, don't re-level or delete.

### CLOSED: missing-word additions (迟到/获得/聪明/严重/严格/质量)
Verified against HSK 3.0: ALL SIX are HSK 4–5 (old HSK 2.0 had 聪明/迟到 at L3,
hence earlier confusion). Adding = guardrail violation. NOT added; loop keeps
swapping them out. In-scope substitutes: 聪明→认真, 严重→重要/难, 迟到→晚 (来晚了).

### Open decision for the user — recurring OOS words
钥匙 (key), 窗户 (window), 邻居 (neighbor), 答案 (answer) appear as OOS across many
sentences. content-curator recommends ADDING them to `hsk-vocabulary.json` (high
daily utility). BUT 钥匙/答案 are HSK4 in the common standard → conflicts with the
"HSK 1–3 only" guardrail. **Loop default = swap them out** (guardrail-safe). User
may override to add 邻居/窗户 (borderline HSK2–3) if confirmed in-scope; adding any
needs new audio.

## Standing rule: every example must contain a main verb / real predicate

Added 2026-06-21 (user). Bare noun-phrase examples (我的书 / 两个人 / 什么颜色？)
have no educational value — they don't show the word working in a sentence.
Detector: `/tmp/verbless3.mjs` (word-level "no verb" + excludes predicate-adj,
noun-predicate date/age, valid elliptical Qs). Over-flags ~40%, so use curator
judgment. Edge case: do NOT force a verb into valid noun-predicate sentences
where it'd be unnatural (ages: 我今年二十岁了, NOT …是…岁); DO add 是 to dates
(今天星期日 → 今天是星期日).

| date | bare-fragment count |
|---|---|
| baseline | 105 / 5556 |
| after batch 3 (55 replaced) | 52 / 5556 (remainder = detector false positives) |

## Fix plan (iterate worst-first)

1. **HSK1 headwords (460 offenders)** — highest priority; beginners get the
   biggest relative jumps. Rewrite to use HSK1-only vocab where possible.
2. HSK2 headwords (~540).
3. Decide scope leaks: either remove off-scope headwords' sentences or accept
   them as advanced extras (don't surface to HSK1–3 learners).
4. Re-run analyzer after each batch; track clean-rate climbing.

**Constraint:** keep sentences natural — a slightly above-level word that is
genuinely the most natural phrasing beats a stilted "compliant" sentence. Flag,
don't blindly purge.
