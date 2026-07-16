# Bug-hunt loop — iteration 2 report (2026-07-16)

Target: the 2026-07-15 feature slate on `dev` (commits 2b9655c6..b351f1fa, ~5,000
lines): Mock Exam, micro-coach client, smart-distractor wiring, Library sections,
Sound Map overlay. Read-only sweep; findings only, no edits.

**Baseline gates:** `npm test` → **785 passed, 1 skipped** (66 files). Green.
Method: code-path reading + throwaway vitest probes (deleted) for the two claims
that needed proof. Carry-over iter-1 findings #3/#4/#5 adversarially re-verified.

---

## Confirmed bugs

### HIGH — none this iteration.

### MEDIUM

1. **Mock-exam cloze can render the answer inside the prompt** — `src/minimal/mockExam.js:333`
   (`buildCloze`). The blank is made with `s.zh.replace(word.hanzi, '＿＿')`, which
   replaces only the FIRST occurrence. For any reduplication / repeated-character
   sentence the answer stays visible in the prompt, so the item is trivially
   solvable. **Proven** with a 120-seed × 3-level probe: 12 leaking items, e.g.
   - HSK3 answer `拍` → prompt `他高兴地＿＿了拍手。` (拍 still shown in 拍手)
   - HSK1 answer `想` → prompt `我＿＿一想。`
   - HSK2 answer `改` → prompt `你得＿＿一改。`
   - HSK1 answer `帮` → prompt `＿＿帮我。` (from 帮帮我)
   Same `replace`/`indexOf` first-occurrence pattern also risks blanking a
   character that only appears *inside a larger compound* (e.g. anchor `中` inside
   `中国` → `＿＿国`), mis-blanking another word. Fix: blank the anchor's actual
   token position via `segmentSentence` (already imported here), or reject
   sentences where the anchor hanzi appears more than once / only as a substring.
   → **drill-designer** (data/generator; content-curator may co-own the sentence side).

2. **Mock-exam: an answer given in the last ~780 ms before a section deadline is
   dropped and graded wrong** — `src/minimal/MockExam.jsx:139-144, 434-438, 441-450`.
   A tapped option is only *recorded* inside `handleItemDone` (the `onDone`
   callback), which the item schedules `FLASH_MS` (780 ms) after the tap. If the
   section wall-clock deadline passes during that flash, the timer effect calls
   `nextSection()` directly; the item unmounts and its `useEffect` cleanup clears
   the pending advance timer (correct, prevents double-advance) — so `onDone`
   never fires and `responsesRef` never gets the answer. The learner answered
   (often correctly) but the item scores as unanswered/wrong. Also applies to the
   final item of the final section (answer lost AND exam finishes). Fix: record
   the response synchronously in `choose`/`finish` (write `responsesRef` at pick
   time), not only in the delayed `onDone`. → **drill-designer**.

---

## LOW / by-design (verified, noted for completeness)

3. **Micro-coach caches transient failures for the whole session** —
   `src/utils/microCoach.js:83`. `_resolved.set(key, line)` memoises `null` too
   ("never refetch a dud"). A Pro user's cold miss that fails on a transient
   network blip, or a free user who upgrades mid-session, will never see coaching
   for that pair until a reload. Intended trade-off; flagging as a known limit.
   → llm-engineer (only if we want retry-on-null-after-network-error).

4. **Micro-coach malformed-cache-doc render** — `microCoach.js:57` returns
   `snap.data()?.line` with only `|| null` guarding. A doc whose `line` is a
   non-string (object) would flow to React as a child and could throw. Real risk
   is negligible: `coaching/{pairId}` is `allow write: if false` (Admin-SDK/server
   only, shape-controlled) — see `firestore.rules:120`. No action unless the
   write path ever changes; a `typeof line === 'string'` guard would harden it.
   → llm-engineer (optional hardening).

5. **Sparse-pool degradation is graceful, not a crash** — `mockExam.js:508` +
   `MockExam.jsx` scoring. If a section can't fill its item count (impossible at
   HSK 1–3 given pool size, but the code allows it), `buildSection` returns fewer
   items, `scoreExam` divides by the actual count, and the UI shows the short
   count. No crash. A fully-empty section would still add 100 to `scaledMax`
   (`mockExam.js:601`), dragging the total — theoretical only. No action.

---

## Carry-over iter-1 findings — adversarial re-verification

- **#3 heatmap double-count → RESOLVED.** `src/minimal/data.js:114` now calls
  `incrementDailyWordCount(1)` ONLY; the duplicate `recordStudyActivity(1)` is
  gone (explicit comment at :111-113). `streak.js:159` shows the single internal
  call. No longer a bug.
- **#4 "Clear all progress" leaves the unlock high-water key → RESOLVED.**
  `src/utils/progressReset.js:48` now lists the live `hanzi_words_studied` (plus
  the retired `hanzi_items_studied` at :49). Fresh account no longer inherits the
  previous user's unlock count. No longer a bug.
- **#5 ASR auto-grade double-grade → RESOLVED.** `src/minimal/ProductionCard.jsx`
  now stores the timer in `autoGradeTimerRef` (:89) and clears it on reveal
  (:50-51) and on unmount (:110), with `autoGradedRef` guarding re-entry (:84).
  A manual grade (which reveals first) cancels the pending auto-grade — the race
  is closed. No longer a bug.

---

## Cleared on inspection (suspected, not bugs)

- **Smart-distractor sampling** (`srs.js:30-61` `bankDistractors`): cannot return
  the target (added to `exclude`) or duplicates (`seen` set + splice-on-pick).
  Rank-weighted sampling-without-replacement is correct. Bank data checked: 2,580
  keys, 0 self-references, 0 non-array entries. Fallback when all ids fail to
  resolve returns `[]` and every call site fills from its own same-HSK pool
  (`mockExam.js:237-257`, `drillCards.jsx:746-762, 1204-1216`). Solid.
- **Micro-coach key collisions** (`coachCacheKey.js`): key is `v1__id__mode__id`
  joined on `__`. A collision needs `__` inside a vocab id — 0 vocab ids contain
  `__` (checked), and `mode` is a fixed ASCII slug. No real collision surface.
- **Micro-coach setState-after-unmount**: `MicroCoach` (drillCards.jsx:180-191)
  has a `cancelled` flag set in cleanup and checked before `setLine`. Handled.
- **Sound Map overlay** (`ToneGym.jsx`): the drill is self-paced (explicit Continue,
  no auto-advance flash timer), so "opening during an answer-flash timeout" has no
  racing timer to collide with; `pick()` records the score immediately, so a
  `trainFocus` hand-off that replaces the trial can't double-count. Portal falls
  back to inline render when `.mn-root` is missing (`ToneGym.jsx:726-727`); the
  Library WordDetail portal falls back to `document.body` (`Library.jsx:1349`).
  Overlay stands the gym's keyboard down while open (`ToneGym.jsx:401`).
- **Library sections** (`Library.jsx`): `collapsed` is component state that
  persists across the words/sounds view toggle (component stays mounted) and
  resets on full unmount (expected); `controlsH` re-measures via ResizeObserver
  and resets to 0 off the words view (:239-247). `statusOf` buckets are memoised
  per render on `[filtered, groupBy, srsMap]` — consistent within a paint. No bug.
- **Mock-exam double-tap / keyboard during interstitials**: `choose` guards on
  `pickedRef` and options are `disabled` once picked; item-level number-key
  listeners only mount during the `exam` phase. Handled.

## Next iteration

Priorities not yet swept: audio pipeline (`audio.js`, TTS on-demand for sentences),
Tea House / Sentence Bloom LLM client error paths, and the `api/coach.js` server
side (entitlement gate + cache write-through) end-to-end. Also worth a targeted
test for finding #2 (synchronous response recording) once fixed.
