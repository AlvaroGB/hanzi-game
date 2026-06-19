# Minimal UI — Conveying Unlocks (Tales · Library · Tea House)

How newly-available content is announced to the learner. Scope: the
`src/minimal` UI on the `ui-minimal-apple` branch.

## Current state (the gap)

- **Tales** — `src/utils/tales.js` already has a full unlock model
  (`isUnlocked` = ≥60% of a story's unique words studied, plus
  `collectNewlyUnlocked` / `unlockedCount` / `seedUnlockedBaseline` with
  announce-once semantics). **None of it is wired into the minimal UI.**
  `minimal/Tales.jsx` shows all 15 stories, gated only by an HSK filter.
- **Library** — pure reference; every HSK 1–3 word is always browsable.
  No unlock concept.
- **Tea House** — open chat with Yun; adapts to level via `buildVocabContext`
  but has no discrete unlockable features yet.

## Principle — two jobs, two mechanisms

| Mechanism | Job | Lifetime | Noise |
|---|---|---|---|
| **Nav badge (dot)** | "Something new lives here — go look" | Persists until the tab is opened | Low / ambient |
| **Today card** | "You just earned this" — celebrate + 1-tap CTA | Appears once at unlock; dismissible | Higher / momentary |

A real unlock fires **both**: the Today card is the reward moment, the nav
badge is the durable trail if the user ignores it.

An event only qualifies as an "unlock" worth surfacing if it is **discrete,
earned, and low-frequency**. Continuous progress (mastery creeping up) does
*not* qualify — it becomes a passive stat instead.

## Per-surface definition

### Tales — full treatment (the primary, real case)
- Compute `collectNewlyUnlocked(srsMap)` after each study session ends
  (in `exitStudy` → `refresh`). On first load of a profile, call
  `seedUnlockedBaseline` so existing users aren't flooded.
- **Nav badge:** dot on the Tales tab (sidebar + mobile), showing the count of
  *unseen* unlocks. Cleared when the user opens the Tales tab.
- **Today card:** one accent-tinted card, placed above "Word of the day".
  - 1 new tale → title + English title + **Read** CTA (opens that reader).
  - N new tales → "N new tales unlocked" + **Browse** CTA (opens Tales list).
  - Dismiss persists (localStorage), so it doesn't reappear on reload even if
    the user never visits Tales.
- Catalog stays fully visible (no hard lock) — consistent with the gentle
  minimal aesthetic; unlock just adds celebration, it doesn't hide content.

### Library — no notification, passive stat only
- Reference surface; "mastery" is continuous and high-frequency, so badging it
  would be constant noise.
- Surface progress passively in **Progress** instead: a "words mastered"
  figure (optionally "+N this week"). No nav badge, no Today card.

### Tea House — defer, reuse the same mechanism
- No discrete unlockable features exist today, so **no notification now**.
- When scenario/topic packs ship (e.g. "Order at a café" unlocking at a vocab
  threshold), reuse the identical nav-badge + Today-card pattern.
- Explicitly avoid a "Yun knows new words" nudge — not discrete, reads as noise.

## Summary

| Surface | Discrete unlock? | Nav badge | Today card | Passive stat |
|---|---|---|---|---|
| Tales | Yes (≥60% of words) | ✔ unseen count | ✔ once, Read CTA | — |
| Library | No (continuous) | — | — | ✔ mastered count (Progress) |
| Tea House | Not yet | ✔ when scenarios ship | ✔ when scenarios ship | — |

## Visual spec
- **Badge:** 7px filled dot in `--mn-tint`, top-right of the tab glyph. For a
  count >1, a tiny numeric pill in `--mn-tint`; otherwise a plain dot. Quiet,
  matches the existing dot vocabulary.
- **Today card:** single card, `--mn-tint`-tinted background, eyebrow
  "Unlocked", title, CTA button, and a small ✕ to dismiss.

## Wiring checklist (for the build step)
1. `seedUnlockedBaseline(srsMap)` once per profile on first load.
2. After each session: `collectNewlyUnlocked(srsMap)` → fresh ids into app state.
3. App state holds `unseenTales` (ids); badge reads its length; `setTab('tales')`
   clears it.
4. Today card reads the same fresh ids + a `talesCardDismissed` flag.
5. Generic enough that Tea House scenarios can register unlocks the same way.
