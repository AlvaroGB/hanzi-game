# 漢字俠 Hanzi Samurai — UI Architecture Proposal: "Study Is the Home"

Companion to `VISUAL_REDESIGN.md`. That document defines how the app *looks*
(colors, type, motion). This one proposes a radically different *structure* —
what screens exist, how you move between them, and what greets you when the
app opens.

---

## 0. What this keeps — untouched

Everything that makes the app valuable survives intact:

- **Data:** 2,449 HSK 1–3 entries, example sentences, recorded audio, word
  breakdowns, grammar patterns, measure words, confusables, collocations.
- **Approach:** SM-2 SRS with six skills per word (Recall, Read, Listen, Use,
  Pronounce, Write), Smart Mix session composition, embedded new-word
  introductions, daily goal + streak retention loop.
- **Product language:** `Study`, `Sentence Builder`, `Mind Map`, `Record`,
  action-based skill labels (per `PRODUCT_LANGUAGE.md`).
- **Aesthetic:** the zen/gold/ink design system from `VISUAL_REDESIGN.md` —
  this proposal is the skeleton it gets applied to.
- **Business layer:** access tiers, pricing, teacher/class features.

What changes is only the *shape of the container*.

---

## 1. Diagnosis — what the current UI costs us

The current architecture is **hub-and-spoke with modal stacking**:

1. **The home screen is a poster, not a tool.** `SkillRadarHome` is beautiful
   but every single session begins by traversing it: open app → look at radar
   → find the Smart Study button → tap → wait for session build. The user's
   *only* daily job (review due cards) is one full screen away, every day.
   For a habit app, time-to-first-card is the conversion metric.

2. **Five disconnected full-screen states** (`menu`, `study`, `review`,
   `vocabulary`, `stats`) with hard context switches. Finishing a session
   ejects you back to the poster. There is no sense of place — only teleports.

3. **~15 stacked modals** (settings, feedback, pricing, guide, news, join
   class, vocab detail, lock popup, confirm dialogs…) each with bespoke
   markup inside a 2,248-line `MainMenu.jsx` and a ~14k-line
   `HanziSamurai.jsx`. On mobile, core functions hide behind a burger.

4. **The richest data in the app is buried.** Each word carries a six-skill
   SRS vector — a genuinely differentiating asset — but it's only visible as
   one aggregate radar on the menu, or by drilling into a single word's
   detail tab. Browsing (Mind Map) and progress (Record) are separate silos
   that never inform each other.

5. **Desktop is centered mobile.** Teachers — the paying institutional
   audience — get the same single column.

---

## 2. The new model — three claims

> **Claim 1 — The next due card is the home screen.**
> An SRS app's home should not *describe* studying; it should *be* studying.
> Open the app → your next card is already there, one tap from flipping.
> (TikTok doesn't open on a menu of videos.)

> **Claim 2 — Browsing and stats are the same activity: seeing what you know.**
> Mind Map + Record merge their data: every word in the map visually carries
> its live SRS state. The map *is* the progress visualization.

> **Claim 3 — Nothing stacks. Everything secondary is a sheet.**
> One sheet layer, swipe-down to dismiss, never two deep. All 15 modals
> become instances of one `<Sheet>` component.

---

## 3. Information architecture — three panes, one gesture language

```
        ◄ swipe ►                    ◄ swipe ►
┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│   MIND MAP   │   │    STUDY     │   │    RECORD    │
│              │   │  (default)   │   │              │
│ living map   │   │ card stream  │   │ streak · HSK │
│ of all 2,449 │   │ opens on the │   │ readiness ·  │
│ words, lit   │   │ next due     │   │ radar · goal │
│ by SRS state │   │ card         │   │ · teacher    │
└──────────────┘   └──────────────┘   └──────────────┘
        ▲ sheets rise from the bottom on all three ▲
   word detail · settings · pricing · feedback · guide
```

- **Horizontal swipe (or bottom nav tap)** moves between the three panes.
- **Vertical motion** is reserved for progress *within* a pane: advancing
  cards in Study, scrolling the map, pulling sheets up/down.
- App always cold-opens on **Study**, mid-stream.

The five `gameState`s and the burger menu disappear. Three panes + one sheet
layer is the entire surface area of the app.

---

## 4. Pane specs

### 4.1 Study — the stream (default pane)

**Cold open:** the next due card is rendered before anything else. A slim
ambient header shows streak flame + daily-goal ring — glanceable, never
blocking. If the session isn't built yet, the card slot shows the skeleton
of a card, not a menu.

**Elastic sessions with checkpoints.** Replace the fixed
session→complete-screen→menu loop with a continuous stream punctuated by
*checkpoints* every ~10 cards / ~3 minutes:

- A checkpoint card slides in: cards done, accuracy, goal-ring progress,
  and two actions — **Keep going** (default, large) and **Done for now**.
- "Done for now" doesn't eject to a menu; it settles the Study pane into
  its *resting state*: today's summary + "Continue" + due-tomorrow preview.
- Daily-goal credit, streak logic, and Smart Mix batch composition are
  unchanged underneath — checkpoints are a UI boundary, not an SRS one.

**Embedded discovery stays embedded.** New-word intros (`MeaningPrimer`),
grammar cards, recovery interstitials, and mastery celebrations already
flow inside sessions — the stream model finally matches the product
language ("words are unlocked into study, not dropped").

**Rating = swipe or tap.** Keep the rating buttons, add gestures:
swipe left = Again, swipe right = Good, swipe up = Easy. One-handed,
thumb-zone, zero reach. Buttons remain for precision and accessibility.

**Skill focus without leaving.** Long-press the header ring → a small lens
chooses Smart Mix (default) or one of the six skills (free practice). The
current radar-tap-to-focus interaction moves here.

### 4.2 Mind Map — the living map

All 2,449 words rendered as a zoomable field, grouped by HSK band (and
optionally by family/radical clusters — `FAMILY_DEFS` already exists).
**Every word's tile encodes its live SRS state:**

| State | Visual |
|---|---|
| Locked | dim, low-contrast ink |
| Introduced / learning | outlined tile, partial gold ring |
| Six-skill detail | the ring has six segments — one per skill, filled by that skill's SM-2 strength |
| Mastered | solid gold fill, serif glyph |
| Due now | subtle pulse |

The aggregate radar becomes a **lens** over the map: tap a radar axis →
the map highlights words weak in that skill, with a one-tap "Drill these"
that launches focused practice (existing `selectFocusedSession`).

Tapping any word opens the existing **word sheet** (use/build/link/track
tabs — unchanged content, now in the shared sheet component). Search and
lock-state filters live in a fixed bar at the top of the pane.

This pane absorbs the current `vocabulary` screen and most of `stats` —
the map *is* the stat.

### 4.3 Record — identity, rhythm, and the institutional layer

What remains of `stats` after the map absorbs per-word data — the
*personal* layer:

- Streak (with calendar heat-strip), daily-goal ring history, weekly rhythm.
- **HSK readiness** per level (reuses `HskReadinessBar`).
- Radar over time (snapshot history — the only place the big radar lives now).
- Milestones / unlock history.
- Account, plan, settings, feedback, guide — all as sheets launched from here.
- **Teachers:** this pane swaps its lower half for class summary +
  "Open Teacher Dashboard". Students see "My class" + join code entry.

---

## 5. Gesture language (complete)

| Gesture | Context | Action |
|---|---|---|
| Swipe left/right | between panes | navigate Mind Map ↔ Study ↔ Record |
| Tap | unflipped card | reveal |
| Swipe left / right / up | flipped card | rate Again / Good / Easy |
| Tap rating button | flipped card | rate (precision path) |
| Long-press header ring | Study | skill-focus lens |
| Pinch / scroll | Mind Map | zoom / pan the field |
| Tap word | Mind Map | word sheet |
| Swipe down | any sheet | dismiss |

One rule enforced globally: **horizontal = where, vertical = what.**

---

## 6. Desktop & tablet — the command center

Above 1024px the three panes stop being alternatives and become **columns**:

```
┌────────────┬──────────────────────┬────────────┐
│  MIND MAP  │        STUDY         │   RECORD   │
│  (live,    │   card stream stays  │  rhythm &  │
│  reactive) │   center, keyboard-  │  readiness │
│            │   driven: space=flip │            │
│            │   1-4=rate           │            │
└────────────┴──────────────────────┴────────────┘
```

- The map column *reacts to the stream*: when you review 喝, the word
  glints in the map. Progress becomes visible peripherally — this is the
  single biggest desktop win and costs little (both read `srsMap`).
- Keyboard: `space` flip, `1–4` rate, `/` search the map.
- **Teacher mode** replaces the Mind Map column with the class roster /
  gap analysis (existing `TeacherDashboard`, `ClassGapAnalysis` content),
  making the dashboard a first-class surface instead of a modal.

---

## 7. Onboarding — the first card is the tutorial

Delete the 6-step guide overlay as an entry gate. First launch lands on the
Study pane with a primed first session (existing "first 10 words" flow).
The first three cards carry inline coach marks ("tap to reveal", "swipe
right if you knew it", "this ring is your daily goal"). The guide content
remains available as a sheet from Record. Onboarding *is* session one —
which the data model already supports (`OnboardingFlow` → first Smart
Session).

---

## 8. Mapping — where every current surface goes

| Current | Becomes |
|---|---|
| `menu` (SkillRadarHome) | deleted; radar → Mind Map lens + Record history |
| `study` / `review` screens | Study pane (stream + checkpoints) |
| `vocabulary` screen | Mind Map pane |
| `stats` screen | split: per-word → Mind Map; personal → Record |
| Session-complete screen | checkpoint card + Study resting state |
| Burger menu | deleted; bottom nav (3 stops) |
| Settings / feedback / news / guide modals | sheets from Record |
| Vocab detail modal + tabs | word sheet (same tabs) |
| Lock popup | word sheet with unlock action |
| Pricing modal | sheet (triggered contextually, unchanged logic) |
| Teacher dashboard modal | Record entry on mobile; left column on desktop |
| Onboarding flow | first-session coach marks |
| Confirm dialogs (erase, external link) | sheets |

Nothing is lost; everything has exactly one place.

---

## 9. Why this is optimal *for this app specifically*

1. **The habit loop gets shorter.** The product's economics depend on daily
   return. Cold-opening into the next card removes every step between
   intent and review — the highest-leverage funnel change available.
2. **It matches the stated product philosophy.** `PRODUCT_LANGUAGE.md`:
   "words are introduced, not dropped… unlocked into study." A continuous
   stream with embedded discovery is that sentence as architecture. The
   current menu-and-modes UI contradicts it.
3. **It surfaces the moat.** No competitor has per-word six-skill vectors
   across 2,449 words. Today that's one aggregate hexagon; in the map it
   becomes thousands of visible, individually-lit proof points of progress.
4. **It collapses code, not just UX.** Five gameStates + 15 bespoke modals
   → 3 panes + 1 sheet system. This is the forcing function to decompose
   the 14k-line `HanziSamurai.jsx` along real seams.
5. **Mobile-first becomes thumb-first.** Rating by swipe in the bottom
   half, nav by horizontal swipe, sheets from the bottom — the whole app
   is operable one-handed on a commute, which is when SRS happens.

---

## 10. Migration path (incremental, shippable at every phase)

**Phase 1 — Pane shell.** Build the 3-pane swipe container + bottom nav +
shared `<Sheet>`. Mount the *existing* study/vocabulary/stats screens
inside the panes unmodified. Cold-open on Study (which initially still
shows a "begin" state). Ship. *(Low risk: pure re-housing.)*

**Phase 2 — The stream.** Pre-build the session on app load; render the
first card as the Study pane's default state. Add checkpoints, resting
state, swipe-to-rate. Delete the menu screen. Ship.

**Phase 3 — The living map.** Rebuild vocabulary browse as the SRS-lit
map with virtualized tiles (2,449 nodes needs virtualization or canvas).
Move radar-lens + focused-drill launch here. Migrate all modals to sheets.
Ship.

**Phase 4 — Command center.** Desktop three-column layout, reactive map,
keyboard driving, teacher column. Ship.

Each phase is independently valuable; Phase 1+2 alone deliver most of the
retention upside.

---

## 11. Open questions

- **Map rendering:** DOM grid with virtualization vs. canvas/WebGL field.
  Recommend starting with a virtualized CSS grid grouped by HSK band
  (simpler, accessible), graduating to a zoomable canvas only if needed.
- **Swipe-to-rate granularity:** SM-2 uses 4 ratings; gestures cover 3
  (Again/Good/Easy). "Hard" stays button-only — acceptable? (Anki data
  suggests Hard is the rarest rating.)
- **Audio-first drills** (Listen/Pronounce) in a stream that can be used
  in public: keep the existing per-drill audio prompt, but the checkpoint
  could offer "quiet mode" reordering — batches Listen drills together so
  the user can defer them. Smart Mix already batches by skill.
- **Guest paywall moments** (1 free Smart Session/day) map cleanly to
  checkpoints: the gate appears *as a checkpoint card*, mid-stream, which
  is a softer sell than a locked button.

---

*Document version: 1.0 — June 2026*
*Depends on: VISUAL_REDESIGN.md (visual system), PRODUCT_LANGUAGE.md (naming)*
