# 漢字俠 Hanzi Samurai — Visual Redesign Specification

## Design Direction

**Core adjectives:** Eastern, zen, golden
**Feel:** Warm, meditative, premium — like aged paper under golden lamplight. Not flashy, not gamified. Quietly beautiful.

The app currently uses a dark charcoal base (`#242424`) with a gold accent (`rgba(200,160,80,...)`) and Cinzel serif for headings. This spec formalises and elevates that foundation into a complete, production-ready design system.

---

## 1. Color Palette

### Dark Mode (Primary)

| Token | Hex | Role |
|---|---|---|
| `--bg-deep` | `#09070a` | Page background — near-black with warm undertone |
| `--bg` | `#0f0c08` | Root background — deep warm black |
| `--surface` | `#1c160f` | Card/panel surface |
| `--surface-raised` | `#252015` | Elevated surface (modals, popovers) |
| `--surface-overlay` | `rgba(15,12,8,0.85)` | Backdrop for overlays |
| `--border` | `#3a2d1c` | Default border |
| `--border-subtle` | `#2a2015` | Subtle dividers |
| `--border-glow` | `rgba(200,160,80,0.35)` | Active/focus border |

**Accent — Gold Family**
| Token | Hex | Role |
|---|---|---|
| `--gold` | `#c8a050` | Primary accent — buttons, links, active states |
| `--gold-bright` | `#e8c870` | Bright gold — headings, emphasis |
| `--gold-dim` | `#8a7030` | Muted gold — secondary text, inactive |
| `--gold-glow` | `rgba(200,160,80,0.15)` | Glow backgrounds |
| `--gold-border` | `rgba(200,160,80,0.3)` | Gold-tinted borders |

**Text**
| Token | Hex | Role |
|---|---|---|
| `--text` | `#d4c8a0` | Primary text — warm cream |
| `--text-dim` | `#8a7a60` | Secondary text |
| `--text-muted` | `#5a4a35` | Placeholder, disabled |
| `--text-bright` | `#f0e8d0` | High-emphasis text |

**Semantic**
| Token | Hex | Role |
|---|---|---|
| `--success` | `#4ade80` | Correct answer, positive feedback |
| `--success-bg` | `rgba(74,222,128,0.08)` | Success background tint |
| `--success-border` | `rgba(74,222,128,0.25)` | Success border tint |
| `--error` | `#f87171` | Wrong answer, error |
| `--error-bg` | `rgba(248,113,113,0.08)` | Error background tint |
| `--error-border` | `rgba(248,113,113,0.25)` | Error border tint |
| `--info` | `#60a5fa` | Informational |
| `--info-bg` | `rgba(96,165,250,0.08)` | Info background tint |

**Skill Colors** (keep from current, refine values)
| Skill | Hex |
|---|---|
| Recall | `#d4a030` |
| Reading | `#34d399` → refined to `#4ade80` |
| Listening | `#38bdf8` → refined to `#60a5fa` |
| Production | `#f87171` |
| Phonetics | `#a78bfa` |
| Writing | `#fb923c` |

---

### Light Mode

| Token | Hex | Role |
|---|---|---|
| `--bg-deep` | `#faf6ef` | Page background — warm ivory |
| `--bg` | `#f5efe4` | Root background |
| `--surface` | `#ffffff` | Card surface |
| `--surface-raised` | `#faf6f0` | Elevated surface |
| `--surface-overlay` | `rgba(245,239,228,0.85)` | Overlay backdrop |
| `--border` | `#e0d5c0` | Default border |
| `--border-subtle` | `#ede6d8` | Subtle dividers |
| `--border-glow` | `rgba(180,140,60,0.4)` | Active/focus border |

**Accent — Gold Family**
| Token | Hex | Role |
|---|---|---|
| `--gold` | `#b8860b` | Darker gold for light mode contrast |
| `--gold-bright` | `#c8a050` | Bright gold |
| `--gold-dim` | `#8a7030` | Muted gold |
| `--gold-glow` | `rgba(200,160,80,0.12)` | Glow backgrounds |
| `--gold-border` | `rgba(180,140,60,0.3)` | Gold-tinted borders |

**Text**
| Token | Hex | Role |
|---|---|---|
| `--text` | `#2a2015` | Primary text — dark warm brown |
| `--text-dim` | `#6a5a48` | Secondary text |
| `--text-muted` | `#a09080` | Placeholder, disabled |
| `--text-bright` | `#1a1008` | High-emphasis text |

**Semantic** — same hue values, reduced opacity backgrounds for light mode.

---

### CSS Variable Implementation

Add to `src/index.css` under `:root` (light) and `dark` class:

```css
/* ── Dark mode (default) ── */
:root {
  --bg-deep: #09070a;
  --bg: #0f0c08;
  --surface: #1c160f;
  --surface-raised: #252015;
  --surface-overlay: rgba(15,12,8,0.85);
  --border: #3a2d1c;
  --border-subtle: #2a2015;
  --border-glow: rgba(200,160,80,0.35);
  --gold: #c8a050;
  --gold-bright: #e8c870;
  --gold-dim: #8a7030;
  --gold-glow: rgba(200,160,80,0.15);
  --gold-border: rgba(200,160,80,0.3);
  --text: #d4c8a0;
  --text-dim: #8a7a60;
  --text-muted: #5a4a35;
  --text-bright: #f0e8d0;
  --success: #4ade80;
  --success-bg: rgba(74,222,128,0.08);
  --success-border: rgba(74,222,128,0.25);
  --error: #f87171;
  --error-bg: rgba(248,113,113,0.08);
  --error-border: rgba(248,113,113,0.25);
  --info: #60a5fa;
  --info-bg: rgba(96,165,250,0.08);
}

/* ── Light mode ── */
.light {
  --bg-deep: #faf6ef;
  --bg: #f5efe4;
  --surface: #ffffff;
  --surface-raised: #faf6f0;
  --surface-overlay: rgba(245,239,228,0.88);
  --border: #e0d5c0;
  --border-subtle: #ede6d8;
  --border-glow: rgba(180,140,60,0.4);
  --gold: #b8860b;
  --gold-bright: #c8a050;
  --gold-dim: #8a7030;
  --gold-glow: rgba(200,160,80,0.12);
  --gold-border: rgba(180,140,60,0.3);
  --text: #2a2015;
  --text-dim: #6a5a48;
  --text-muted: #a09080;
  --text-bright: #1a1008;
}
```

---

## 2. Typography System

### Font Stack

| Role | Fonts | Notes |
|---|---|---|
| **Headings / UI Labels** | `'Cinzel', 'Noto Serif SC', serif` | Cinzel for English headings, Noto Serif SC for Chinese |
| **Body / UI Text** | `'Inter', 'Noto Sans SC', sans-serif` | Clean, highly legible for UI |
| **Chinese characters (display)** | `'Noto Serif SC', 'STSong', 'SimSun', serif` | Serif — brushstroke feel |
| **Chinese characters (body)** | `'Noto Sans SC', 'PingFang SC', sans-serif` | Sans — readability in dense text |
| **Pinyin** | `'Inter', system-ui, sans-serif` | Clean Latin letters, no serif |
| **Monospace (input, codes)** | `'JetBrains Mono', 'Fira Code', monospace` | For typed answers |

### Google Fonts Import

Add to `index.html` or as a CSS import:
```
@import url('https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;700&family=Inter:wght@400;500;600;700&family=Noto+Serif+SC:wght@400;600;700&family=Noto+Sans+SC:wght@400;500;700&family=JetBrains+Mono:wght@400;500&display=swap');
```

### Type Scale

| Context | Font | Size | Weight | Line Height | Letter Spacing |
|---|---|---|---|---|---|
| App title / Logo | Cinzel | `clamp(20px, 5vw, 28px)` | 700 | 1.1 | 0.12em |
| Screen heading (h1) | Cinzel | `clamp(18px, 4.5vw, 24px)` | 600 | 1.2 | 0.08em |
| Section heading (h2) | Cinzel | `clamp(14px, 3.5vw, 18px)` | 600 | 1.25 | 0.06em |
| Subsection (h3) | Cinzel | `clamp(12px, 3vw, 15px)` | 600 | 1.3 | 0.04em |
| Card heading | Noto Serif SC | `clamp(20px, 5vw, 28px)` | 600 | 1.1 | 0 |
| Body text | Inter | `clamp(14px, 3.5vw, 16px)` | 400 | 1.55 | 0 |
| Body text (small) | Inter | `clamp(12px, 3vw, 14px)` | 400 | 1.5 | 0 |
| Caption / meta | Inter | `clamp(11px, 2.5vw, 13px)` | 400 | 1.4 | 0.02em |
| Button text | Cinzel | `clamp(12px, 3vw, 14px)` | 600 | 1 | 0.08em |
| Pinyin | Inter | `clamp(14px, 3.5vw, 18px)` | 500 | 1.2 | 0.04em |
| Chinese char (flashcard main) | Noto Serif SC | `clamp(80px, 22vw, 140px)` | 700 | 1 | 0 |
| Chinese char (context/inline) | Noto Sans SC | `clamp(16px, 4vw, 22px)` | 400 | 1.6 | 0 |
| Skill label (pill) | Cinzel | `10px` | 700 | 1 | 0.12em |
| Toast message | Inter | `clamp(13px, 3vw, 15px)` | 500 | 1.4 | 0.02em |
| Input / typed answer | JetBrains Mono | `clamp(18px, 5vw, 28px)` | 500 | 1.2 | 0 |

### Tailwind CSS Custom Config

Add to `tailwind.config.js` (or `tailwind.config.ts`):

```js
/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    fontFamily: {
      cinzel: ['Cinzel', 'Noto Serif SC', 'serif'],
      serif: ['Noto Serif SC', 'STSong', 'SimSun', 'serif'],
      sans: ['Inter', 'Noto Sans SC', 'system-ui', 'sans-serif'],
      mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      pinyin: ['Inter', 'system-ui', 'sans-serif'],
    },
    colors: {
      bg: 'var(--bg)',
      surface: 'var(--surface)',
      'surface-raised': 'var(--surface-raised)',
      gold: {
        DEFAULT: 'var(--gold)',
        bright: 'var(--gold-bright)',
        dim: 'var(--gold-dim)',
        glow: 'var(--gold-glow)',
        border: 'var(--gold-border)',
      },
      text: {
        DEFAULT: 'var(--text)',
        dim: 'var(--text-dim)',
        muted: 'var(--text-muted)',
        bright: 'var(--text-bright)',
      },
      border: {
        DEFAULT: 'var(--border)',
        subtle: 'var(--border-subtle)',
        glow: 'var(--border-glow)',
      },
      success: 'var(--success)',
      error: 'var(--error)',
      info: 'var(--info)',
    },
    borderRadius: {
      sm: '6px',
      md: '10px',
      lg: '14px',
      xl: '20px',
      full: '9999px',
    },
    boxShadow: {
      'gold-glow': '0 0 20px rgba(200,160,80,0.2)',
      'gold-glow-lg': '0 0 40px rgba(200,160,80,0.3)',
      'surface': '0 4px 24px rgba(0,0,0,0.4)',
      'surface-lg': '0 8px 40px rgba(0,0,0,0.5)',
      'inset-gold': 'inset 0 0 0 1px var(--gold-border)',
    },
  },
}
```

---

## 3. Component Specifications

### 3.1 Flashcard

**Anatomy:**
- Container: full-width, centered, `padding: 24px 20px`
- Top prompt: `"What does this character mean?"` in `--text-dim`, `text-sm`, centered
- Main character: `font-serif`, `fontSize: clamp(80px, 22vw, 140px)`, `--text-bright`, `textShadow: 0 0 30px rgba(245,237,224,0.15)` (dark) / `0 2px 8px rgba(0,0,0,0.1)` (light)
- Pinyin (revealed): `--text-dim`, `text-base`, below character
- Meaning (revealed): `--text-bright`, `text-xl font-semibold`
- Breakdown (revealed): horizontal flex, chips with `--surface-raised` bg, `--gold-dim` text, `border: 1px solid --border`
- Tap hint (before reveal): `text-xs uppercase tracking-widest`, `--text-muted`, with a subtle pulse animation

**States:**
| State | Visual change |
|---|---|
| Default (unrevealed) | Character in `--text-bright`, no glow, tap hint visible |
| Hover/Touch | Slight scale `1.02`, `cursor: pointer` |
| Revealed | Character shifts to `--success` color with `textShadow: 0 0 40px rgba(74,222,128,0.3)`, fade-in animation for meaning/pinyin |
| Loading (next card) | Fade out current, fade in next, 250ms |

**Animation:** `fadeIn 0.35s ease-out` for reveal; `fadeOut 0.2s ease-in` for exit.

---

### 3.2 Buttons

**Primary Button**
```
background: var(--gold);
color: #0f0c08;  (dark text on gold)
border: 1px solid rgba(255,255,255,0.1);
border-radius: 10px;
font-family: Cinzel, serif;
font-size: clamp(12px, 3vw, 14px);
font-weight: 600;
letter-spacing: 0.08em;
padding: 12px 24px;
cursor: pointer;
transition: all 0.18s ease;
```
**Hover:** `background: var(--gold-bright)`, `box-shadow: 0 0 20px rgba(200,160,80,0.3)`
**Active:** `background: var(--gold-dim)`, scale `0.97`, `box-shadow: none`
**Disabled:** `opacity: 0.4`, `cursor: not-allowed`

**Secondary Button**
```
background: transparent;
color: var(--gold);
border: 1px solid var(--gold-border);
border-radius: 10px;
font-family: Cinzel, serif;
font-size: clamp(12px, 3vw, 14px);
font-weight: 600;
padding: 12px 24px;
```
**Hover:** `background: var(--gold-glow)`, `border-color: var(--gold)`
**Active:** `background: rgba(200,160,80,0.2)`

**Ghost Button**
```
background: transparent;
color: var(--text-dim);
border: 1px solid var(--border-subtle);
border-radius: 8px;
padding: 8px 16px;
font-size: text-sm;
```
**Hover:** `color: var(--text)`, `border-color: var(--border)`

**Icon Button**
```
background: transparent;
color: var(--text-dim);
border: none;
border-radius: 8px;
padding: 8px;
size: 36px × 36px min-touch-target: 44px
```
**Hover:** `color: var(--text)`, `background: var(--surface)`

---

### 3.3 Progress Indicators

**Streak Counter**
- Display: `🔥 {n} day streak` or `⚡ {n}` in condensed form
- Font: Cinzel `12px`, color `--gold`
- Background: `var(--gold-glow)`, border `var(--gold-border)`, border-radius `20px`
- Padding: `4px 12px`

**Daily Progress Ring**
- SVG circle, stroke `var(--gold)`, track `var(--border-subtle)`
- Diameter: `48px` (mobile), `64px` (tablet)
- Stroke width: `4px`
- Center text: percentage or fraction, Cinzel `10px`

**HSK Level Bar**
- Height: `8px`, border-radius `4px`
- Track: `var(--border-subtle)`
- Fill: gradient from `--gold-dim` to `--gold-bright`
- Label: Cinzel `10px` uppercase tracking-widest, `--text-dim`

**Skill Radar (existing)**
- Keep current hex structure but update colors to match refined palette
- Data polygon fill: `rgba(200,160,80,0.12)`
- Data polygon stroke: `var(--gold)`, stroke-width `1.5`
- Vertex labels: Cinzel `10px`, `--text-dim`

---

### 3.4 Navigation / Menu

**Top Bar**
- Height: `56px` (mobile), `64px` (tablet)
- Background: `var(--bg)` with `border-bottom: 1px solid var(--border-subtle)`
- Title: Cinzel `16px`, `--text-bright`
- Left/right icon buttons: `44px` touch target

**Bottom Tab Bar** (if used)
- Height: `64px` + safe area
- Background: `var(--surface)` with `border-top: 1px solid var(--border-subtle)`
- Icons: `24px`, inactive `--text-muted`, active `--gold`
- Label: Cinzel `10px` tracking-widest

**Drawer / Side Menu**
- Width: `280px`
- Background: `var(--surface)`
- Border-right: `1px solid var(--border)`
- Backdrop: `var(--surface-overlay)` on rest of screen
- Menu items: `padding: 14px 20px`, Cinzel `13px`, `--text` default, `--gold` active
- Divider: `1px solid var(--border-subtle)`

---

### 3.5 Modals / Overlays

**Modal Container**
```
position: fixed;
inset: 0;
z-index: 100;
display: flex;
align-items: center;
justify-content: center;
padding: 20px;
background: var(--surface-overlay);
backdrop-filter: blur(8px);
```

**Modal Panel**
```
background: var(--surface-raised);
border: 1px solid var(--border-glow);
border-radius: 20px;
box-shadow: 0 24px 80px rgba(0,0,0,0.6);
max-width: 480px;
width: 100%;
max-height: 85dvh;
overflow-y: auto;
padding: 24px;
animation: modalIn 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
```

**Modal Header**
- Title: Cinzel `18px`, `--text-bright`
- Close button: top-right, icon button style
- Border-bottom: `1px solid var(--border-subtle)`, padding-bottom `16px`, margin-bottom `20px`

**Bottom Sheet**
- Same panel style but anchored to bottom
- Border-radius: `20px 20px 0 0`
- `max-height: 90dvh`
- Drag handle: `40px × 4px` rounded, `--border-subtle`, centered, margin-bottom `12px`

---

### 3.6 Toast Notifications

**Container**
```
position: fixed;
bottom: 80px;  (above tab bar)
left: 50%;
transform: translateX(-50%);
z-index: 200;
display: flex;
flex-direction: column;
gap: 8px;
pointer-events: none;
```

**Toast**
```
background: var(--surface-raised);
border: 1px solid var(--border);
border-radius: 12px;
padding: 12px 20px;
box-shadow: 0 8px 32px rgba(0,0,0,0.4);
display: flex;
align-items: center;
gap: 12px;
min-width: 200px;
max-width: 360px;
animation: toastIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
```

**Toast Variants**
| Variant | Border accent | Icon |
|---|---|---|
| Success | `--success-border` | checkmark in `--success` |
| Error | `--error-border` | × in `--error` |
| Info | `--gold-border` | ℹ in `--gold` |
| Default | `--border` | — |

**Duration:** 2.5s default, 4s for errors. `animation: toastOut 0.2s ease-in forwards` on exit.

---

### 3.7 Quiz / Drill Answer Buttons

**Answer Option Button (multiple choice)**
```
background: var(--surface);
border: 1px solid var(--border);
border-radius: 12px;
padding: 14px 18px;
font-family: Inter;
font-size: text-base;
color: var(--text);
transition: all 0.18s ease;
```

**Correct State**
```
background: var(--success-bg);
border-color: var(--success-border);
color: var(--success);
animation: correctPulse 0.4s ease-out;
```
`correctPulse`: scale 1 → 1.03 → 1, glow intensifies then fades.

**Wrong State**
```
background: var(--error-bg);
border-color: var(--error-border);
color: var(--error);
animation: wrongShake 0.4s ease-out;
```
`wrongShake`: translateX 0 → -6px → 6px → -4px → 4px → 0 (matches existing `forgeShakeWrong`).

**Selected (before reveal)**
```
border-color: var(--gold-border);
background: var(--gold-glow);
color: var(--text-bright);
```

**Disabled (after answer revealed)**
```
opacity: 0.5;
pointer-events: none;
```

---

### 3.8 Rating Buttons (Post-Card Recall Self-Assessment)

Used after each flashcard to rate recall quality.

**Structure:** Row of 5–6 buttons, evenly spaced.

| Rating | Label | Color | When used |
|---|---|---|---|
| 0 | Again | `--error` | Complete blackout |
| 1 | Hard | `#fb923c` | Struggled, incorrect |
| 2 | Good | `--gold` | Correct with effort |
| 3 | Easy | `--success` | Instant recall |

Additional for writing/phonetics: `4 = Perfect` (bright `--success`), `-1 = Skip`

**Button style:**
```
flex: 1;
min-width: 60px;
padding: 10px 8px;
border-radius: 10px;
border: 1px solid currentColor;
font-family: Cinzel;
font-size: 11px;
font-weight: 600;
letter-spacing: 0.06em;
transition: all 0.15s ease;
```

**Active/pressed:** scale `0.95`, background fills with color, text goes dark.

---

## 4. Animation Philosophy

### Motion Principles

1. **Ink in water** — Elements don't snap; they arrive gently, like ink dispersing. Prefer ease-out curves.
2. **Brush stroke appearing** — Reveals should feel like something being uncovered, not popped in.
3. **Never jarring** — No snappy or mechanical transitions. Everything flows.
4. **Purposeful** — Animation communicates state change. Never animates purely for decoration in core flows.

### Timing Curves

| Purpose | Curve | Notes |
|---|---|---|
| Element entering (fade + translate) | `cubic-bezier(0.22, 1, 0.36, 1)` | Ease-out-expo — slow start, fast end |
| Element exiting | `cubic-bezier(0.55, 0, 1, 0.45)` | Ease-in — fast start |
| Button press | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Spring overshoot — satisfying tap |
| Card flip | `cubic-bezier(0.4, 0, 0.2, 1)` | Standard Material curve |
| Modal appear | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Spring from center |
| Toast appear | `cubic-bezier(0.22, 1, 0.36, 1)` | Slide up from bottom |
| Correct feedback | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Pop + settle |
| Wrong feedback | `cubic-bezier(0.36, 0.07, 0.19, 0.97)` | Quick shake, settle |

### Duration Ranges

| Interaction type | Duration |
|---|---|
| Micro (button press, toggle) | 120–180ms |
| Small (card reveal, toast) | 250–350ms |
| Medium (modal open, page transition) | 300–450ms |
| Large (screen transition, radar animate) | 400–600ms |
| Celebration (streak, victory) | 600–1000ms |

### Named Animations to Add/Replace in `index.css`

```css
/* ── Enter: fade + rise ── */
@keyframes fadeInUp {
  from { opacity: 0; transform: translateY(16px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ── Enter: scale + fade ── */
@keyframes scaleIn {
  from { opacity: 0; transform: scale(0.92); }
  to { opacity: 1; transform: scale(1); }
}

/* ── Modal ── */
@keyframes modalIn {
  from { opacity: 0; transform: scale(0.9) translateY(20px); }
  to { opacity: 1; transform: scale(1) translateY(0); }
}

/* ── Toast ── */
@keyframes toastIn {
  from { opacity: 0; transform: translateY(20px) scale(0.95); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes toastOut {
  from { opacity: 1; transform: translateY(0) scale(1); }
  to { opacity: 0; transform: translateY(-8px) scale(0.97); }
}

/* ── Correct answer: pulse + glow ── */
@keyframes correctPulse {
  0% { transform: scale(1); box-shadow: 0 0 0 0 rgba(74,222,128,0.4); }
  40% { transform: scale(1.04); box-shadow: 0 0 20px 4px rgba(74,222,128,0.3); }
  100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(74,222,128,0); }
}

/* ── Wrong answer: shake ── */
@keyframes wrongShake {
  0%, 100% { transform: translateX(0); }
  15% { transform: translateX(-6px); }
  35% { transform: translateX(6px); }
  55% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
  90% { transform: translateX(-2px); }
}

/* ── Card reveal (fade) ── */
@keyframes fadeReveal {
  from { opacity: 0; }
  to { opacity: 1; }
}

/* ── Gold glow pulse (streak active) ── */
@keyframes goldPulse {
  0%, 100% { box-shadow: 0 0 0 0 rgba(200,160,80,0.4); }
  50% { box-shadow: 0 0 16px 6px rgba(200,160,80,0.25); }
}

/* ── Page transition ── */
@keyframes pageIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ── Radial progress fill ── */
@keyframes chargeRing {
  from { stroke-dashoffset: 170; }
  to { stroke-dashoffset: 0; }
}

/* ── Floating ambient (decorative) ── */
@keyframes floatUp {
  0% { opacity: 0.6; transform: translateY(0) scale(1); }
  100% { opacity: 0; transform: translateY(-40px) scale(1.2); }
}
```

### Existing Animations to Keep/Refine

- `forgeShakeWrong` — refine timings to match new `wrongShake` curve
- `forgeFlyUp` — rename to `xpFlyUp`, keep for XP burst
- `slideUpSheet` — rename to `sheetSlideUp`, keep for bottom sheets
- `swipeExitLeft/Right` — keep for vocab modal navigation
- `chargeRing` — keep for radial progress
- `wavePulse` — rename to `ripplePulse`, keep for touch feedback

---

## 5. Spatial System

### Spacing Scale

Based on `4px` base unit.

| Token | Value | Usage |
|---|---|---|
| `--space-1` | `4px` | Icon gap, tight list items |
| `--space-2` | `8px` | Chip padding, inline gaps |
| `--space-3` | `12px` | Button internal padding (small) |
| `--space-4` | `16px` | Card padding (compact), menu items |
| `--space-5` | `20px` | Card padding (default), section gaps |
| `--space-6` | `24px` | Screen padding (mobile), modal padding |
| `--space-8` | `32px` | Section dividers, large gaps |
| `--space-10` | `40px` | Major section breaks |
| `--space-12` | `48px` | Screen top/bottom safe areas |
| `--space-16` | `64px` | Hero spacing |

**In Tailwind config, add to `spacing`:**
```js
spacing: {
  'safe-top': 'var(--sai-top)',
  'safe-bottom': 'var(--sai-bottom)',
}
```

### Border Radius Scale

| Token | Value | Usage |
|---|---|---|
| `r-sm` | `6px` | Small chips, tags, inline elements |
| `r-md` | `10px` | Buttons, small cards, inputs |
| `r-lg` | `14px` | Cards, modals |
| `r-xl` | `20px` | Large cards, bottom sheets |
| `r-full` | `9999px` | Pills, avatar, circular buttons |

### Shadow System

| Token | Value | Usage |
|---|---|---|
| `shadow-sm` | `0 2px 8px rgba(0,0,0,0.3)` | Subtle elevation |
| `shadow-md` | `0 4px 16px rgba(0,0,0,0.4)` | Cards, menus |
| `shadow-lg` | `0 8px 32px rgba(0,0,0,0.5)` | Modals, popovers |
| `shadow-gold` | `0 0 24px rgba(200,160,80,0.25)` | Active states, focus |
| `shadow-gold-lg` | `0 0 48px rgba(200,160,80,0.35)` | Streak celebration |
| `shadow-inset-gold` | `inset 0 0 0 1px var(--gold-border)` | Bordered containers |

### Layout Grid / Breakpoints

| Breakpoint | Width | Columns | Gutter | Usage |
|---|---|---|---|---|
| Mobile | `< 640px` | 4 | `16px` | Phone portrait |
| Tablet portrait | `640px – 1024px` | 8 | `24px` | Phone landscape, tablet |
| Tablet landscape / desktop | `> 1024px` | 12 | `32px` | Desktop, large tablet |

**Safe area:** Use CSS vars `--sai-top`, `--sai-right`, `--sai-bottom`, `--sai-left` (already in `index.css`) for mobile notches and home indicators.

---

## 6. Iconography

### Style Guidelines

- **Library:** Lucide React (already in use) — clean, consistent 1.5px stroke weight
- **Sizing:** `20px` default, `16px` compact, `24px` feature, `32px` decorative
- **Color:** Inherit `currentColor` — use CSS `--text-dim`, `--gold`, etc.
- **Touch targets:** Minimum `44px × 44px` for interactive icons

### Eastern Feel Implementation

Lucide is western/glyph-style. To add eastern character:
1. For brand/logo icons: use custom inline SVG with brush-stroke aesthetic (e.g., a simplified brush stroke forming a flame or samurai crest)
2. For decorative moments: add subtle ink-wash SVG patterns as section backgrounds
3. For skill icons: Lucide's `Brain`, `Ear`, `Pen`, `BookOpen`, `Mic`, `Eye` work well — no change needed

### Custom Icons Needed

| Icon | Usage | Style |
|---|---|---|
| Samurai crest / logo mark | App header, splash | Custom brush-stroke SVG, 32×32 |
| Streak flame | Streak badge | Custom or Lucide `Flame` with gold color |
| Zen circle (ensō) | Empty states, celebration | Custom SVG |
| Ink splatter | Decorative backgrounds | CSS radial gradients in `--gold-glow` |

### Icon Usage by Context

| Context | Icon set | Treatment |
|---|---|---|
| Navigation (top bar) | Lucide | `20px`, `--text-dim` inactive, `--gold` active |
| Action buttons | Lucide | `20px`, color inherits button text color |
| Skill indicators | Lucide + custom | Colored with skill color |
| Decorative | Custom SVG | Gold tinted, low opacity |
| Status indicators | Lucide | `16px`, color matches status |

---

## 7. Dark vs Light Mode Approach

### Decision: Both Exist

- Dark mode is primary (current users are dark-mode users)
- Light mode is an **additional mode**, not a replacement
- Toggle in settings (moon/sun icon in top bar)
- Persist preference in `localStorage` as `theme: 'dark' | 'light'`
- Respect `prefers-color-scheme` as default if no preference stored

### How They Differ

**Same everywhere:**
- Typography system (identical)
- Component shapes and layouts
- Animation timings and curves
- Spatial system

**Different:**
- Color palette (as defined in Section 1)
- Text shadow / shadow intensity (dark: higher intensity; light: subtle)
- Background textures: dark mode uses subtle noise grain overlay (`opacity: 0.03`), light mode uses none

### Implementation

```css
/* In index.css */
@media (prefers-color-scheme: light) {
  :root:not(.dark) {
    /* light mode vars */
  }
}
.dark {
  /* dark mode vars */
}
```

In React: add/remove `.dark` class on the root element based on state.

---

## 8. Feedback (Visual + Sound)

### Visual Feedback

| Event | Visual |
|---|---|
| **Correct answer** | Button flashes `--success` with `correctPulse` animation (400ms), card border briefly glows green |
| **Wrong answer** | Button shakes (`wrongShake` 400ms), flashes `--error`, correct answer highlighted in `--success` |
| **Learn new word** | Gold shimmer passes across card (`xpFlyUp` adapted), toast `"New word learned!"` in `--gold` |
| **Complete streak** | Radial burst of gold particles, ring fills with `chargeRing`, celebration toast |
| **Level up** | Full-screen overlay with ensō circle animation, HSK badge glows, `goldPulse` |
| **Master character** | Special card reveal with gold border animation |
| **Empty state** | Zen circle (ensō) SVG, gentle fade-in, text in `--text-dim` |

### Sound Design

**Sound philosophy:** Ambient, gentle, not gamified. Think: wind chimes, soft gongs, brush on paper.

| Event | Sound | Character |
|---|---|---|
| **Correct answer** | Soft chime | Short (300ms), pitched to indicate "right", warm sine wave |
| **Wrong answer** | Low thud | Very short (200ms), not punishing, more like "ink drop" |
| **New word learned** | Soft gong | Gentle resonance, 500ms |
| **Streak maintained** | Wind chime | Light, airy, 400ms |
| **Streak broken** | Single low bell | Somber but not discouraging, 600ms |
| **Button tap** | No sound | Only significant interactions get sound |
| **Modal open** | No sound | Visual only |
| **Session complete** | Victory gong | Warm, triumphant, 800ms |
| **Typing (writing drill)** | Soft key press | Optional, very quiet |

**Implementation:** Audio files stored in `/public/audio/`. Use `AudioSystem` class (already exists). Volume controlled by `sfxVolume` setting.

**No sound:** `sfxSilentMode` setting — when true, all sounds disabled. Visual feedback still works.

---

## 9. Implementation Priority

### Phase 1 — Minimum Viable Refresh (Week 1–2)

These changes alone will make the app feel dramatically more polished and cohesive:

1. **Color palette** — Replace all hardcoded hex values with CSS custom properties (`--gold`, `--text`, `--surface`, etc.) in a new `index.css` section. Update `tailwind.config.js` to use them.
2. **Typography** — Add Google Fonts import (Cinzel + Inter + Noto Serif SC + Noto Sans SC). Update `tailwind.config.js` fontFamily map.
3. **Flashcard** — Update CharMeaningCard and other card components to use new typography scale and colors. Refine font sizes using `clamp()`.
4. **Buttons** — Create a shared button style system (primary/secondary/ghost). Update MainMenu drill shortcuts and rating buttons.
5. **Basic component colors** — Apply new `--surface`, `--border`, `--text` to all components in MainMenu and HanziSamurai.

**Impact:** App will look like a cohesive, premium product. Minimal code change, maximum visual improvement.

### Phase 2 — Core Polish (Week 3–4)

6. **Animation system** — Add named keyframes to `index.css`, replace inline `animation` styles with consistent class names or CSS vars.
7. **Toast system** — Build a reusable `<Toast>` component with variants (success/error/info), implement `toastIn`/`toastOut` animations.
8. **Modal system** — Build a reusable `<Modal>` component with backdrop blur, spring animation, close on backdrop tap.
9. **Dark/Light toggle** — Implement the toggle, CSS variable switching, localStorage persistence.
10. **Progress indicators** — Update streak counter, daily progress ring, HSK bar with new colors and shadows.

**Impact:** App feels smooth, responsive, and complete.

### Phase 3 — Refinement (Week 5–6)

11. **Sound design** — Integrate audio feedback files, wire up to correct/wrong/learn events.
12. **Icon refinements** — Add custom logo SVG, ensō empty state SVG, update icon color usage.
13. **Bottom sheet component** — Build reusable bottom sheet for word details and settings.
14. **Polish animations** — Card flip animation, page transitions, radar animation.
15. **Light mode full implementation** — Verify all components, adjust shadows/text for light readability.

**Impact:** App reaches premium feel — every interaction is considered, nothing feels unfinished.

---

## Quick Reference: Key Numbers

| Property | Value |
|---|---|
| Flashcard character size | `clamp(80px, 22vw, 140px)` |
| Border radius — card | `14px` |
| Border radius — button | `10px` |
| Border radius — modal | `20px` |
| Shadow — card | `0 4px 24px rgba(0,0,0,0.4)` |
| Shadow — modal | `0 24px 80px rgba(0,0,0,0.6)` |
| Gold glow | `0 0 20px rgba(200,160,80,0.2)` |
| Screen padding | `20px` (mobile), `32px` (desktop) |
| Card padding | `24px` |
| Button padding | `12px 24px` |
| Font — headings | Cinzel |
| Font — body | Inter |
| Font — Chinese display | Noto Serif SC |
| Font — Chinese body | Noto Sans SC |
| Font — pinyin | Inter |
| Touch target minimum | `44px` |
| Animation — micro | `120–180ms` |
| Animation — card reveal | `250–350ms` |
| Animation — modal | `300–450ms` |

---

*Document version: 1.0*
*Last updated: June 2026*
*Target: Hanzi Samurai v0.8+*