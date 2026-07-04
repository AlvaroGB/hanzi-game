# UI Next Level — Design Elevation Roadmap

_Loop: "take the UI of Hanzi Samurai to the next level." Iteration 1 — audit +
ranked roadmap. Author: frontend-engineer. Date: 2026-07-04._

This is **not** a bug list. Two prior loops already closed readability, mobile
nav, dark mode, and empty-state gaps. This roadmap is about moving from **clean
and correct** to **premium, distinctive, and delightful** — what an exceptional
product designer would change, ranked by impact-per-effort.

## Current design character (the honest read)

Hanzi Samurai today is a **well-executed iOS-Settings clone with a Chinese
skin**. It is calm, legible, consistent, and correct — grouped cards, soft
shadows, a disciplined 4px spacing scale, a restrained 6-skill accent palette,
proper dark mode, and a genuinely well-tokenized system (`tokens.css` is
strong). But it is **generic where it should be distinctive**: the samurai /
imperial-scholar brand lives almost entirely in copy and a few hanzi glyphs, not
in the visual language. And it is **flat where it should be rewarding**: the
moments that should feel earned — finishing a session, getting an answer right,
unlocking a drill or a tale, climbing a rank — are announced, not celebrated.
The app is a beautifully-set table with no meal on it yet. The elevation is:
(1) make the payoff moments _feel_ like payoffs, and (2) give the brand a visual
signature beyond "system blue + a hanzi."

Verified live across: Home, Study (teach card), Library (split + detail), Tales
(locked), Progress, Settings, Tea House (locked), Onboarding — at 1280 and 390,
light and dark.

---

> **Status 2026-07-04 (loop complete):** #1–#9 and #11–#15 ALL LANDED on dev —
> 52cfbbf8 Results · 34e1f163 feedback beat · 5eb33c24 session stage · 8064b848
> ink brand · db502f75 sealed tales · f4b46c1e radar jewel · d2b49123 nav
> transitions · fa1fdf22 rank celebration · 15de7f59 ring/flame · 32ea21b2
> pressable+CTA (#11+#13) · 07b2f7db stats dashboard · 411ce8e9 ⌘K palette ·
> 35cf1961 onboarding. Every item passed the qa-reviewer gate. **Open:** #10
> (hanzi display face) and #16 (sound/haptics layer) await user decision.
> Parked follow-ups: heatmap roving tabindex, palette aria-activedescendant,
> optional veto of the radar's score^0.7 easing. Note: tales unlock at 80%
> known words (`UNLOCK_THRESHOLD` in utils/tales.js), not the ~60% assumed
> below.

## Ranked roadmap (impact-per-effort)

### ★ DO FIRST — #1. Session-complete screen that feels earned
- **What/why:** The end-of-session `Results` screen (`Study.jsx` ~L1659) is a
  static text `✓`, "Nice session", a percentage, and a by-skill count. It is the
  single biggest missed delight moment in the app — the reward for the work the
  user just did. Elevate it: animate the checkmark/ring sealing (reuse the
  existing `mn-ring-complete` seal + `mn-pop`), count the score up, tie it to the
  daily rank ("you're 3 words from 熊猫 Panda" using the same `dailyTiers` data the
  Home hero already uses), and land the by-skill numbers with a soft stagger.
  Calm, not confetti — one confident beat.
- **Files:** `src/minimal/Study.jsx` (Results component only), `tokens.css` (one
  or two keyframes), reuses `dailyTiers.js`, `TierEmblem.jsx`.
- **Impact:** High · **Effort:** S–M · **Risk:** Low. Touches `Study.jsx` but
  only the isolated `Results` view — not the drill/grading runner, so it doesn't
  collide with drill-designer's surface. Purely presentational.
- **Why first:** Highest emotional ROI, self-contained, one sitting, respects
  "calm not clutter," and it makes every single session end better.

### #2. A real answer-feedback beat on graded cards
- **What/why:** Right/wrong on MC drills is a 200ms border+background color swap
  (`Study.jsx` option buttons) — correct. But there's no _felt_ moment: no scale
  pop on the right answer, no gentle settle on wrong, no optional haptic
  (`navigator.vibrate` — nothing in the app uses it). A tiny spring on the
  correct tile + a subtle checkmark badge makes grading feel responsive and
  physical. Keep the self-graded "wait for Continue" rule intact (no
  auto-advance).
- **Files:** `src/minimal/Study.jsx` (shared option-button render), `tokens.css`
  (keyframe). Pairs with drill-designer for the shared pattern.
- **Impact:** High · **Effort:** M · **Risk:** Med — touches the contended
  option-button pattern used by ~12 drills; coordinate with drill-designer so the
  visual change lands once in the shared style, not per-drill.

### #3. Give Study a real "stage" instead of a card floating in a void
- **What/why:** On desktop (and tall phones) the Study card sits in a large empty
  canvas with big dead bands above/below (verified in preview). Premium quiz apps
  give the drill a considered vertical rhythm: a slim always-visible progress
  header, the card anchored in a comfortable optical center (not dead center of a
  1280px viewport), and breathing room that feels intentional. Add a subtle
  ambient backdrop (a faint skill-tinted radial wash behind the card that shifts
  hue per skill) so the session has atmosphere.
- **Files:** `src/minimal/Study.jsx` (session layout wrapper), `tokens.css`.
- **Impact:** High · **Effort:** M · **Risk:** Med — layout of the session shell;
  keep card internals untouched to avoid drill collisions.

### #4. A brand signature: the progress bar → a "brush ink" fill + a real logo mark
- **What/why:** The strongest brand asset is the name (漢字俠 / samurai / imperial
  ranks) but the visuals are pure iOS. Introduce ONE distinctive, reusable motif:
  an ink-brush texture/edge on progress fills (session progress, HSK bars, skill
  bars) and a proper wordmark for the sidebar/onboarding (currently a plain `字`
  in a tinted rounded square). This is the difference between "a language app"
  and "Hanzi _Samurai_." Restrained — a signature, not a theme.
- **Files:** `tokens.css` (fill treatment, gradient/mask), `src/minimal/*` where
  bars render (Study header, Stats, Library detail), sidebar brand mark in
  `MinimalApp.jsx`/`tokens.css`, `Onboarding.jsx`.
- **Impact:** High · **Effort:** M–L · **Risk:** Low (additive visual layer).

### #5. Tales locked-state: anticipation instead of six grey rectangles
- **What/why:** The Tales grid when locked is six near-identical flat dark cards
  with a lock glyph (verified). It reads as "dead," not "coming soon." Elevate
  the locked card: a faint illustrated silhouette / ink-wash cover, a progress
  hint ("12 more words unlocks this tale"), and a shimmer-on-hover so the locked
  state feels like a sealed scroll you're working toward.
- **Files:** `src/minimal/Tales.jsx`, `tokens.css`.
- **Impact:** Med–High · **Effort:** S–M · **Risk:** Low.

### #6. Skill radar: from a sparse web to a jewel
- **What/why:** The radar (Home + Stats) at rest reads as thin grey web lines with
  a tiny central color cluster (verified on mobile especially — underwhelming for
  what is a signature "identity" surface). Elevate: a soft filled gradient
  polygon (skill-tinted), animated draw-in on mount, and a subtle glow on the
  strongest skill so the shape tells a story at a glance.
- **Files:** `src/minimal/SkillRadar.jsx`, `tokens.css`.
- **Impact:** Med–High · **Effort:** M · **Risk:** Low–Med (SVG math; keep labels
  ≥12px).

### #7. Page & tab transitions with spatial continuity
- **What/why:** Tab changes use one `mn-page-in` fade-up (240ms) — fine but
  undifferentiated. Premium apps give direction: content that slides/settles in a
  way that implies where you came from, and a tab-bar indicator that glides
  rather than snaps. Small, but it's the connective tissue that reads as
  "considered."
- **Files:** `tokens.css`, `MinimalApp.jsx` (tab/sidebar active indicator).
- **Impact:** Med · **Effort:** M · **Risk:** Low.

### #8. Rank-up celebration: elevate from "modal with a pulsing circle"
- **What/why:** `RankUpCelebration.jsx` is decent (pop-in card, glyph in a glowing
  ring) but generic — a dialog with a breathing halo. For the app's marquee
  reward, add a one-shot particle/ink-splash burst in the rank's color, the
  `TierEmblem` crest instead of a plain ring, and a subtle backdrop rank-glyph
  watermark. Make the dragon (apex) visibly grander than the snake.
- **Files:** `src/minimal/RankUpCelebration.jsx`, `TierEmblem.jsx`, `tokens.css`.
- **Impact:** Med · **Effort:** M · **Risk:** Low (isolated component).

### #9. Streak & daily-goal micro-celebration on Home
- **What/why:** The daily ring seals nicely when the goal is met, but the streak
  stat is just a number. A streak is the #1 retention lever — give the flame a
  living treatment (a gentle heat shimmer at high streaks, a "milestone" glow at
  7/30/100), and animate the ring fill on Home mount so returning users see
  today's progress _arrive_.
- **Files:** `src/minimal/Home.jsx`, `tokens.css`.
- **Impact:** Med · **Effort:** S–M · **Risk:** Low.

### #10. Typography: earn the samurai identity with a display face for hanzi
- **What/why:** All hanzi use the system CJK stack (PingFang). It's legible but
  characterless. Consider a single, more calligraphic display weight for the
  _hero_ hanzi only (the big Study/Library headword and rank glyphs) — not body,
  not lists — to give the character-learning core a distinctive face. Must stay
  ≥16px (Cormorant rule) and legible. Ship-blocking check: font loading cost /
  offline (self-host a subset, or use a system serif fallback).
- **Files:** `tokens.css` (`--mn-font-hanzi-display`), Study/Library hero hanzi.
- **Impact:** Med · **Effort:** M–L · **Risk:** Med (perf/loading; verify no
  layout shift, keep fallback).

### #11. Elevated pressed/hover states across interactive surfaces
- **What/why:** Rows and CTAs have `:active` scale/opacity, but many tappable
  surfaces (pills, skill tiles, notification rows, library rows) have inconsistent
  or absent press feedback. Define ONE token-driven press treatment (scale 0.985 +
  bg shift) and apply it everywhere tappable, so the whole app feels equally
  responsive to touch.
- **Files:** `tokens.css` (shared `.mn-pressable`), light touch across screens.
- **Impact:** Med · **Effort:** S · **Risk:** Low.

### #12. Stats heatmap & cards → a richer "dashboard" feel
- **What/why:** Progress is functional but reads as a spreadsheet (grey heatmap,
  plain stat blocks). Elevate the heatmap (rounded, skill-green with a subtle
  gradient per intensity already exists — add hover tooltips + a "today" ring),
  and give the top stat cards a hint of hierarchy (the streak/mastery numbers are
  the story). Calm, but it should feel like _your journey_, not a report.
- **Files:** `src/minimal/Stats.jsx`, `tokens.css`.
- **Impact:** Med · **Effort:** M · **Risk:** Low.

### #13. CTA & button system: depth and a signature press
- **What/why:** The primary CTA is a flat system-blue pill with a tiny shadow.
  Give the button system one considered detail — a subtle top-highlight gradient
  or a crisper press physics — so the primary action feels tactile. Applies once
  in `.mn-cta`, propagates everywhere.
- **Files:** `tokens.css` (`.mn-cta`).
- **Impact:** Med · **Effort:** S · **Risk:** Low.

### #14. Command palette (⌘K) polish
- **What/why:** A power-user surface that should feel Linear-grade: crisper entry
  animation, result-row iconography, keyboard-nav highlight, and a subtle
  backdrop treatment. Currently plain.
- **Files:** `src/minimal/CommandPalette.jsx`, `tokens.css`.
- **Impact:** Low–Med · **Effort:** M · **Risk:** Low.

### #15. Onboarding: a memorable first 10 seconds
- **What/why:** Onboarding is clean but static (a `字` mark + copy + Continue). The
  first impression should introduce the brand's atmosphere — a subtle animated
  ink stroke drawing the logo, or the rank ladder previewed. Sets the tone before
  the user has any progress to show.
- **Files:** `src/minimal/Onboarding.jsx`, `tokens.css`.
- **Impact:** Low–Med · **Effort:** M · **Risk:** Low.

### #16. Sound & haptics layer (optional, settings-gated)
- **What/why:** The app is silent on interaction. A whisper-quiet, tasteful
  feedback layer — a soft tick on correct, a subtle rank-up chime, light haptics
  on mobile — massively raises perceived quality. Must be off-by-default-able and
  respect a settings toggle. (Audio assets are audio-engineer's domain — flag for
  pairing.)
- **Files:** `Study.jsx`, `Settings.jsx`, `audio.js` (audio-engineer), `tokens`.
- **Impact:** Med · **Effort:** M–L · **Risk:** Med (cross-domain; needs
  audio-engineer + a mute default).

---

## Constraints honored in every proposal
- **HSK 1–3 scope only** — no new content, no scope creep.
- **No new `api/*` functions** — everything above is client-side/CSS.
- **Text ≥12px**, Cormorant serif only ≥16px (readability standard).
- **Self-graded MC drills never auto-advance** — #1/#2 keep the explicit Continue.
- **Fast & calm** — elevation via _one confident beat_ per moment, honoring
  `prefers-reduced-motion` everywhere (the codebase already does this well).

## Surface-ownership notes (for the orchestrator)
- `Study.jsx` is **contended** with drill-designer. Items #1 (Results) and #3
  (session shell) touch _presentational wrappers_ only and are safe solo. Item #2
  (answer feedback) touches the _shared option-button pattern_ — pair with
  drill-designer.
- Item #16 needs **audio-engineer**.
- Items #4, #10, #15 (brand/type/onboarding) may benefit from a **content-curator**
  glance for any new copy, but are primarily visual.

## Recommended first move
**#1 — the session-complete screen.** It is the highest emotional payoff, fully
self-contained in the isolated `Results` component (no drill-runner collision),
implementable in one sitting (S–M), and it improves _every_ session's ending. It
also establishes the "one confident beat" celebration vocabulary (ring seal +
count-up + rank tie-in) that #8, #9, and #2 will reuse — so it's the right
foundation stone for the whole loop.
