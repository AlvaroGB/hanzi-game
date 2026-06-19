# Leveraging LLMs in Hanzi Samurai — without blowing the budget

Companion to the Sentence Bloom work. The guiding question: where else do LLMs add
real learning value, and how do we get it for ~$0 at runtime?

## The cost framework (read this first)

Every idea below is sorted into one of four cost tiers. **Default to Tier A.**

- **Tier A — Build-time generation, $0 runtime.** If the content isn't personalized,
  generate it *once* offline, validate/curate it, and ship it as static JSON. This is
  already how example sentences, `WORD_BREAKDOWN`, and `stories.json` work. Premium
  models are fine here — you pay once, the quality is permanent and inspectable.
- **Tier B — Runtime but cached over a finite key space.** Anything keyed on a bounded
  tuple — `(wordId, skill, wrongAnswer)` — can be generated on cache-miss and stored in
  Firebase. After warm-up it converges to nearly free. Cheap model.
- **Tier C — Teacher-facing, batched / on-demand.** Lowest call volume in the whole app,
  highest willingness-to-pay (schools). A nightly batch or a per-click generation is
  trivially cheap relative to its value.
- **Tier D — Per-user runtime, free text.** The expensive tier (Tea House, Bloom live
  here). Keep it: cheap model (DeepSeek), short context (Yun already trims to 12 msgs),
  `max_tokens` caps, password gate, per-session turn caps. Reserve for features whose
  value *is* the open-ended interaction.

Rule of thumb: if you can't name a finite key space for the output, ask whether it
really needs to be per-request — most "AI features" are actually Tier A in disguise.

## Ideas, best ROI first

### A1. Smart distractors for multiple choice  *(Tier A — top pick)*
Today MC wrong-answers are likely near-random. Generate *pedagogically confusable*
distractors per word per skill, offline: same radical, near-identical pinyin/tone,
semantic neighbours, classic L2 traps. Ship as JSON. Makes recognition/production
drills genuinely diagnostic and feeds `ErrorPatternEngine` real confusion pairs.
Validatable mechanically (distractors must be real vocab, must differ from the answer).

### A2. Character mnemonics + etymology  *(Tier A)*
One memorable story per character linking its `WORD_BREAKDOWN` components to
meaning/sound. ~2,659 one-time calls, shipped as JSON, surfaced in WordDiscovery and
gloss popups. Big retention lever. Validate: the mnemonic must mention the actual
components.

### A3. Cloze bank from the existing sentence corpus  *(Tier A)*
5,192 example sentences already exist but are used one-at-a-time. Offline, pick the
best blank per sentence + 3 distractors → a huge grammar/fill-in drill bank at $0
runtime. Pure leverage of an asset we already paid to build.

### A4. Scale the Tales corpus  *(Tier A — already half-built)*
`validate-stories.mjs` already gates stories mechanically (out-of-vocab / level fails
the build). That makes AI-authored stories cheap *and* safe. Push the 30-story plan to
100+ offline.

### B1. "Why am I wrong?" micro-coach  *(Tier B — top pick)*
On a failed card, a one-line targeted explanation ("你 vs 您 — 您 is the polite form").
Cache by `(wordId, skill, chosenWrongAnswer)` in Firebase — finite key space, so it
warms up to near-free. Turns every mistake into a teachable moment without a static
content-authoring burden.

### B2. Personalized daily story  *(Tier B/D)*
Tales, but generated for *you* from your due/weak words. Bound it: 1 call/day/active
user, cache the day's story. Same validation harness as A4 keeps it safe.

### C1. Class gap narrative + lesson plan  *(Tier C — monetization lever)*
`ClassGapAnalysis` already computes the stats. An LLM turns the aggregate into plain
English: "your class is shaky on 把-sentences; here's a 10-minute warm-up." On-demand
per teacher click or nightly batch — negligible volume, high perceived value for the
schools track.

### C2. Auto-generated worksheet / quiz from a class's weak words  *(Tier C)*
Teacher clicks once → one batched generation → printable. Reuses A1/A3 generators.

### D1. Free-response production grader  *(Tier D — highest value, handle with care)*
Learner *writes/speaks* a sentence using the target word; LLM grades grammar +
naturalness and offers a recast. This is the one thing flashcards fundamentally can't
do, and it directly closes the plan's "production is only ever multiple-choice" gap —
generatively, not just via tile-scramble. Free text so it can't be cached; mitigate
with cheap model, short prompt, production-drills-only, opt-in. Worth the runtime cost.

### D2. Sentence Bloom siblings  *(Tier D — cheap extensions of shipped code)*
- **Wilt** — reverse Bloom: simplify an ornate sentence down to its core.
- **Branch** — one seed, two divergent blooms (formal vs casual) to compare register.
Both reuse `expand.js` almost verbatim.

## Recommended next builds
1. **A1 smart distractors** — improves the *core* SRS loop, not a side feature, $0 runtime.
2. **B1 "why wrong" micro-coach** — converts mistakes to coaching, converges to ~free.
3. **D1 free-response grader** — the real production fix; accept the bounded runtime cost.

---

## A1 — detailed design (semantic distractor bank)

### The actual gap (grounded in the code)
- **Visual confusion is already solved.** `charDisc` drills pull foils from a static
  `CONFUSABLE_MAP` and boost real confusion pairs via `ErrorPatternEngine`
  (`src/utils/srs.js:797`, `src/systems/ErrorPatternEngine.js`). `charPick` falls back
  to same-length / same-HSK fill (`srs.js:435`).
- **Meaning confusion is NOT.** The recognition/production cards that ask "what does
  这个词 mean?" (or the reverse) have no semantic distractor logic — wrong English
  options are effectively random or same-HSK. A random wrong meaning is trivially
  eliminable, so these MCs under-train. **This is the target.**

### What "smart" means here
For each word, 3–6 *plausible-but-wrong* English meanings drawn from **other real
vocab** a learner would actually confuse:
- near-synonyms in the same semantic field (爱/喜欢, 看/见/读)
- same topic + same part of speech (借/还/买 around money)
- classic L2 beginner mix-ups (in/at, this/that, 二/两)
- morphologically related words sharing a character

### Data shape — follow the existing static-content pattern
Ship `src/constants/semanticDistractors.json`, keyed by vocab `id`, loaded through
`vocabData.js` and injected into `drillData` exactly like `WORD_BREAKDOWN` /
`EXAMPLE_SENTENCES` already are (`HanziSamurai.jsx:5137`):

```json
{
  "记得": [
    { "id": "认识", "reason": "both about knowing/memory" },
    { "id": "觉得", "reason": "shares 得; near-homophone confusion" },
    { "id": "想",    "reason": "same mental-verb field" }
  ]
}
```
Store **vocab ids**, not free-text English — the card renders the distractor's own
`english`, so the bank stays consistent with any future translation edits and we get
the wrong-answer hanzi/pinyin for free.

### Offline generation (`scripts/generate-distractors.mjs`)
- Batch over `ALL_VOCAB` (~2,659), cheap model (DeepSeek, same key/endpoint as
  `expand.js`). Prompt: given the target + a candidate pool of same-HSK±1 vocab, pick
  the 4–6 most *confusable* and say why. Pass the pool so the model can only choose
  **real vocab ids** (no hallucinated words).
- Resumable + cached to JSON so a re-run only fills gaps — this is a one-time spend.
- Premium model is affordable here if quality warrants (Tier A: pay once).

### Live-verified (2026-06-18 smoke test, 12 words)
A `--limit 12` run produced strong foils (中学生 → 小学生/大学生/留学生; 半年 → 半夜/半天/今年/
去年/明年). It also exposed a real guard bug: the meaning-equality check must NOT also
require substring containment — same-meaning non-substring pairs (记得/想起 both "recall")
were slipping through. Fixed in both scripts: **a distractor is invalid iff it shares the
target's primary English meaning**, period. Words whose entire in-pool foil set are
synonyms (e.g. 听到, foils 听见…) are *skipped* (the builder declines <3 valid distractors);
runtime falls back to the existing same-HSK logic for those. A 11-entry sample bank is
checked in as a fixture. **The full 2,647-word run is a modest one-time spend awaiting
explicit go-ahead** — it is not run autonomously.

### Validation gate (mechanical — the thing that keeps it safe)
A `scripts/validate-distractors.mjs` that **fails the build** if any distractor:
1. is not a real vocab id, or
2. equals the answer, or
3. is a **true synonym** of the answer (cross-check `SYNONYM_MAP` from `vocabData.js`) —
   a synonym would be a *correct* answer, so it must never be a distractor. This is the
   subtle correctness bug an LLM will introduce; the synonym map catches it for free.

### Runtime wiring ($0)
Add `semanticDistractors` to the `drillData` object; in the meaning-MC builder, prefer
bank entries, then fall back to today's same-HSK fill when the bank is thin. No new
API calls at play time.

### Runtime wiring — the exact change (no new API calls)
The clearest plug-in point is the `context` drill at **`src/utils/srs.js:733`**, whose
fallback today is *8 random words → slice(2)* — trivially eliminable:
```js
const distractorPool = siblings.length >= 1
  ? siblings.map(s => s.english)
  : allVocab.filter(...).sort(() => Math.random() - 0.5).slice(0, 8).map(x => x.english);
```
Change: after siblings, prefer the bank, then fall back to random:
```js
const banked = (drillData.semanticDistractors?.[v.id] || [])
  .map(d => drillData.vocabById?.[d.id]?.english).filter(Boolean);
const distractorPool = siblings.length >= 1 ? siblings.map(s => s.english)
  : banked.length >= 2 ? banked
  : allVocab.filter(...).sort(() => Math.random() - 0.5).slice(0, 8).map(x => x.english);
```
Then add `semanticDistractors: SEMANTIC_DISTRACTORS` to the `drillData` object passed at
`HanziSamurai.jsx:5137` (load the JSON via `vocabData.js` like `EXAMPLE_SENTENCES`).
The same pattern applies to the core recall MC and `charPick` (`srs.js:435`).

**Gotcha (verified):** vocab `id` ≠ hanzi in general (multi-meaning words split into
`想_1`-style ids). The bank stores **ids**, both scripts validate id membership, and the
wiring resolves `id → english` through `vocabById` — never assume `id === hanzi`.

### Why this is the right #1
Pure leverage of data we already have (vocab + synonym map + breakdowns), it upgrades
the *core* daily SRS loop rather than a side feature, the failure mode is mechanically
guarded, and runtime cost is zero. Next iteration: scaffold `generate-distractors.mjs`
against the real DeepSeek call shape from `expand.js`.

---

## B1 — detailed design ("why am I wrong?" micro-coach)

### The data is already there
When a learner picks a wrong MC option, the SRS already records the exact confusion:
`e.confusedWith[wrongId] = count` (`src/utils/srs.js:188`, written via the
`confusedWithId` option to `updateSrsSkill`). So every mistake hands us a clean
**`(targetId, wrongId)`** key with no new instrumentation. The micro-coach turns that
into a one-line explanation: *"您 is the polite form of 你 — use it with elders/strangers."*

### The cost trick: a GLOBAL cache, not per-user
The explanation for a confusion pair is identical for every learner, so it must be
cached in a **shared** Firestore collection — `coaching/{targetId__wrongId}` — NOT in
the per-user `saves` doc. Firebase already has the doc/getDoc/setDoc plumbing
(`src/firebase.js:170`). Flow on a wrong answer:
1. `getDoc(coaching/{pair})` — a cheap Firestore read, no LLM.
2. Hit → render instantly, $0.
3. Miss → one DeepSeek call (cheap model, ~80-token answer), `setDoc` the result.
The key space is finite (only pairs learners actually confuse), and it's shared across
the whole userbase, so it converges to ~100% hit rate fast. The *N*th user to confuse
a pair pays nothing.

### The synergy: A1's bank seeds B1 (collapses Tier B → Tier A)
Every `(target, distractor)` pair in `semanticDistractors.json` is, by construction, a
pair we *expect* learners to confuse. So **pre-generate explanations offline for exactly
those pairs** (`generate-coaching.mjs` — a near-clone of `generate-distractors.mjs`
iterating the bank's pairs) and ship them as static JSON / seed the `coaching`
collection. Result: no cold-start, $0 runtime for the common case; the live DeepSeek
call survives only as a fallback for confusion pairs the bank didn't predict (rare). The
ErrorPatternEngine's real confusion pairs (`src/systems/ErrorPatternEngine.js`) are the
second seed source — they're empirically confused, the highest-value explanations to
pre-bake.

### Guardrails
- Explanation must be SHORT (1-2 lines), learner-level, and contrastive (why THESE two
  differ), not a dictionary dump — same prompt discipline as the Tea House.
- Cache by normalized `(targetId, wrongId)` only; ignore skill/context to maximize hits.
- Rate-limit the live fallback per session (cap misses/min) so a cold cache can't spike
  cost; degrade gracefully to "no tip" rather than blocking the answer reveal.

### Why this is the right #2
It converts the app's most teachable moment — a mistake — into instruction, reuses data
and infra that already exist, and the global-cache + bank-seeding design makes it
*nearly* a Tier-A feature despite feeling like a live AI tutor.

---

## D1 — detailed design (free-response production grader)

### The gap and the existing substrate
`production` today is only `activeRecall` / `cloze` / `context` / `collocation`
(`src/utils/srs.js:574+`) — all recognition or fill-in. None is true *generation*, the
exact gap the improvement plan flags. But the substrate is already here:
**`src/minimal/ProductionCard.jsx` already runs browser `SpeechRecognition` (zh-CN)** and
transcribes spoken Chinese, matching single words via `looseMatches`. D1 elevates that
word-level card into sentence-level production:

> Prompt: *"Say or type a sentence using 苹果 (apple)."* → learner speaks (existing SR
> pipeline) or types → LLM grades usage + grammar + naturalness → recast + 1-line tip.

This is the one thing flashcards fundamentally cannot do, and it can feed a **real**
`production` SRS score (`updateSrsSkill(..., 'production', score)`) — generative credit,
not MC credit.

### Cost control (this is the one genuinely Tier-D feature)
Free text can't be cached, so the budget discipline is about *not spending calls on junk*:
1. **Free local pre-check first.** Reuse `looseMatches`: the transcript MUST contain the
   target hanzi and clear a min length. Fail → deterministic feedback ("I didn't catch
   苹果 — try again"), **zero LLM calls**. This kills the dominant waste (empty / garbled
   / target-missing attempts) before any spend.
2. **Cheap model, tight cap.** DeepSeek, `max_tokens ≈ 150`, single call per submission,
   no multi-turn. New endpoint `api/grade.js` — a near-clone of `expand.js` (same auth,
   password gate, JSON parse/sanitize helpers).
3. **Gate access.** Offer it only as an optional "stretch" on words already well-known
   (high production reps), behind a per-day cap, and/or as a premium feature — the
   `src/minimal/Paywall.jsx` that already exists makes this a consumer monetization lever
   rather than a pure cost.

### Grading endpoint shape
```json
// api/grade.js → { usesTarget, correct, score: 0-3, recast, tip, newWords[] }
```
System prompt discipline mirrors Tea House: SHORT, learner-level, contrastive; recast in
natural Mandarin; tip ≤ 1 line; never punish a valid-but-simple sentence. `score` maps to
the SRS quality scale so a good sentence advances the `production` interval.

### Why it's #3 not #1
Highest *learning* value (real production), but it's the only idea that carries
irreducible per-use runtime cost and needs new UI + endpoint + SRS plumbing. Ship it
after the two $0-runtime wins, and gate it so cost scales with engaged (ideally paying)
users — never with the free top-of-funnel.

---

## C1 — detailed design (teacher class-gap narrative)

### The cheapest LLM feature in the app
`src/components/teacher/ClassGapAnalysis.jsx` already computes everything a narrative
needs — it just renders it as tables/bars today:
- `getHardestWords(students, 15)` — words the class fails most
- `getClassConfusedPairs(students, 10)` — class-level confusion pairs
- `getWeakestClassSkills(students)` — weakest of the six skills
- `getCoverageGaps(students, hskLevel)` — unseen / under-taught words

C1 serializes those four arrays into **one** LLM call that returns plain English: *"Your
class is shaky on 把-sentences and keeps mixing 在/再. Here's a 10-minute warm-up: …"* The
hard part (aggregation) is done; the model only narrates structured data, so the prompt
is tiny and the output bounded.

### Cost = effectively zero
- **On-demand only** (teacher taps "Summarize for me"), not on every dashboard load.
- **Cache by `(classId, weekOf)`** in Firestore — class stats move slowly, so re-opening
  the dashboard the same week is a cache hit. Volume is "teachers × classes × weeks" —
  trivially small, the highest willingness-to-pay surface in the product (schools track).
- One call also yields a printable mini-lesson plan → a concrete teacher deliverable.

### Output shape
```json
{ "summary": "2-3 sentences", "focusAreas": ["…"], "lessonPlan": ["step", "step"], "praise": "one win to share" }
```

---

## Further ideas — round 2 (grounded in assets seen since round 1)

### N1. Grammar-pattern explainer  *(Tier A — fully offline, top of round 2)*
HSK 1-3 has a **finite** set of grammar patterns (把, 被, 虽然…但是, 了/过/着, comparatives
— roughly 50-100). Pre-generate a learner-level micro-explanation + 2 minimal-pair
examples for each, offline, keyed by pattern id. A tap on any pattern in Tales / cloze /
context shows it instantly. Finite key space ⇒ 100% pre-generatable ⇒ $0 runtime, and it
addresses the plan's "grammar pattern data is unused" note.

### N2. Minimal-pair contrast sentences  *(Tier A — reuses B1's pair seeds)*
For each confusion pair from `semanticDistractors.json` / `ErrorPatternEngine`
(在/再, 借/还), generate a *minimal-pair* sentence set that isolates the contrast, offline.
Feeds a new "spot the difference" contrast drill and doubles as the worked example inside
B1's micro-coach. Same seed list as A1/B1 — three features, one pair list.

### N3. Weekly recap in Yun's voice  *(Tier B — delight / retention, bounded)*
Once a week, summarize the learner's progress as a short note from Yun ("你这周学了 20 个
新词，'虽然' 用得越来越好了！"). 1 call/week/active user, cached for the week. Reuses the Tea
House persona + `learnedFacts` — a retention nudge at a hard-capped cost.

### N4. Translate-your-own-thought  *(Tier D — gated, learner-driven)*
Learner types an English idea they want to say; the model either renders it using their
known vocab, or flags which new words they'd need first (i+1 made self-directed). Free
text ⇒ same gating as D1 (known-words pre-check, cap, paywall). High motivation value.

### Round-2 takeaway
The seed list of **confusion pairs** (A1's bank ∪ ErrorPatternEngine) and the **finite
pattern/topic enumerations** are the two reusable "spines" — most high-value features are
just an offline narration over one of them. Keep mining those before reaching for any
per-request call.
