---
name: ui-filters
description: >
  How inventory and list filters stay consistent across Hanzi Samurai's minimal UI
  (Grammar rules, Characters, Library, Tales, future maps). Covers when to use
  dropdowns vs pill chips vs a Filters sheet, one-control-per-axis, HSK + topic
  pairing, labels, session-only state, active badges, and tokens. Use whenever
  adding, changing, or redesigning filters, filter chips, dropdowns, HSK level
  selectors, topic/status/group lenses, mobile Filters sheets, or when the user
  says "filter", "chips", "dropdown", "HSK filter", or "keep filters consistent".
---

# UI filters (inventory & lists)

**Goal:** every filtered list in the minimal app feels like the same product —
same density, same “one axis = one control,” same language — whether the surface
is Meanings, Characters, Grammar, Tales, or something new.

This skill owns **filter chrome and behavior**. It does not own domain data
(what a “topic” is — see `grammarGroups.js`; what HSK totals are — see `data.js`).

## Canonical surfaces (read before inventing)

| Surface | Axes | Control pattern today |
|---|---|---|
| **Grammar rules** (`GrammarRules.jsx`) | Level (HSK) + Topic (pedagogical group) | **Two labeled native `<select>`s** (`.mn-grammar-filters` / `.mn-grammar-filter`) |
| **Characters** (`Characters.jsx`) | Status + HSK + component + frequency band | Status = pills; HSK = pills (`HskFilterChips`); secondary = `FilterSelect`; **mobile → Filters sheet** |
| **Library / Meanings** (`Library.jsx`) | HSK + status (+ search) | Desktop HSK pills always on; rest in **Filters sheet**; mobile search + Filters button |
| **Tales** (`Tales.jsx`) | HSK | Simple pill row |

When you add a filter, **match the nearest sibling surface** first. Prefer
converging on Grammar’s dual-select for multi-axis secondary filters, and
Characters/Library for inventory maps with a primary status/HSK lens.

## Hard rules

### 1. One axis → one control

Never merge independent dimensions into a single control.

- **Wrong:** one dropdown with “HSK 2” and “Questions” as exclusive options  
  (can’t pick HSK 2 + Questions together).
- **Right:** Level select **and** Topic select (Grammar).  
  Or HSK pills **and** status pills (Library / Characters).

Each axis keeps its own state key (`hskFilter`, `groupFilter`, `status`, …) and
filters **compose** with AND.

### 2. Choose control type by option count + primacy

| Situation | Use |
|---|---|
| **≤ 5 options**, primary always-visible lens (HSK on inventory maps) | **Pill chips** (`.mn-pill mn-pressable`, `aria-pressed`) |
| **Many options** (topics, radicals, ranges) or crowded chrome | **Native `<select>`** with caption label above |
| **Mobile**, more than ~2 axes or secondary lenses | **Filters sheet** (button + badge count + reset) — don’t dump 10 chips into the title row |
| Segmented exclusive modes that aren’t “filters” (pace, density) | Keep as compact pill/segment; don’t call them filters |

**Do not** invent a third filter widget (custom multi-select, chip cloud for 12 topics, etc.) without product intent. Prefer select → sheet overflow.

### 3. HSK is always its own axis

HSK level is **unlock / plan / corpus scope**, not a “topic.”

- Label: short **Level** / **HSK** (caption or uppercase `mn-caption`).
- Values: `all` + `1` + `2` + `3` (same mental model as Library/Characters).
- Pro-locked levels: keep existing gate pattern (Library: lock glyph + `onProGate`), don’t hide locked levels silently if other surfaces show them.
- Optional **“now”** badge on the learner’s current focus level (Library / Characters) — only on HSK chips, not on topic selects.

### 4. Topic / status / group are separate from HSK

Pedagogical or status groupings use their own control:

| Domain | Axis name | Source of truth |
|---|---|---|
| Grammar | Topic | `src/constants/grammarGroups.js` (`group` on rules) |
| Characters | Status | char ledger statuses |
| Library | Status | meaning funnel / overrides |

Section headers in a list (Grammar topic sections) appear when that axis is
**All**; hide redundant headers when the list is already locked to one topic.

### 5. Visual / token consistency

**Selects (Grammar-style — prefer for new dual filters):**

- Row: flex wrap, gap ~10–12px, fields `flex: 1 1 140px; max-width: ~220px`
- Caption label above (`mn-caption`, muted)
- Control: height **36px**, radius **10px**, border `0.5px solid color-mix(… text 14%)`,
  surface-2 fill, custom chevron (no default ugly arrow), focus ring via tint
- Classes today: `.mn-grammar-filters`, `.mn-grammar-filter-field`, `.mn-grammar-filter`
  in `tokens.css` — **reuse these class names** for new surfaces or promote to
  shared `.mn-filter-*` if you extract a component (see below)

**Pills (inventory HSK / status):**

- `.mn-pill.mn-pressable`, height ~30, font 12 / weight 600
- Active: tint mix bg + tint text + tint border (same recipe as Library HSK)
- Group with `role="group"` + `aria-label`

**Filters sheet (mobile / overflow):**

- Title “Filters”, close control, **Reset** when any axis ≠ default
- Badge count on the Filters button = number of non-default axes
- Backdrop dismiss; don’t trap focus poorly

### 6. State & defaults

- **Session-only by default** (Characters already documents this). Don’t persist
  filter state to cloud/localStorage unless product explicitly asks — a narrow
  filter left open last week must not strand the learner on next visit.
- Defaults: HSK → often **current plan focus** on inventory maps; Grammar → `all` / `all`.
- Path quests may set filters on entry; clear or document the handoff.
- Empty result copy: plain sentence + hint to widen filters (not a blank void).

### 7. a11y

- Every select: associated `<label htmlFor>` or `aria-label`
- Pill groups: `role="group"`, buttons `aria-pressed`
- Filters sheet: `aria-label`, focusable close, Escape to dismiss where the
  surface already does so for dialogs

### 8. i18n

- Labels go through `t()` / `useUiLanguage` / grammar locale helpers — no
  hard-coded English-only topic names in UI when Spanish exists
  (`grammarGroupLabels(id, lang)` for topics)

## Decision flow (adding a filter)

```
Is this a new axis or a new option on an existing axis?
  → Existing axis: extend the same control (options list / group registry).
  → New axis:
       1. Name it in product language (Level, Topic, Status…)
       2. Own state key; AND-compose with others
       3. Pick control type by table in §2
       4. Desktop: show primary 1–2 axes in chrome; rest → sheet if crowded
       5. Mobile: prefer sheet for everything past search + one primary lens
       6. Empty state + reset path
       7. Match tokens/classes above — no one-off hex colors
```

## Anti-patterns

| Don’t | Do |
|---|---|
| 12 topic chips under the title | One Topic `<select>` |
| One mega-dropdown that OR-mixes HSK and topic | Two controls, AND filter |
| Different HSK chip styles per tab | Copy Library/Characters active pill recipe |
| Persist filters without being asked | Session-only defaults |
| Custom multi-select UI for first version | Native select / pills / sheet |
| Duplicate FilterSelect styles inline everywhere forever | Reuse `.mn-grammar-filter` or extract `FilterSelect` to a shared module when touching 3+ call sites |

## Shared component (optional, when refactoring)

Characters already has a local `FilterSelect`. Grammar has CSS classes.
When a third surface needs the same dual-select chrome, extract:

- `src/minimal/FilterSelect.jsx` (or `inventoryFilters.jsx`) — labeled field + select
- Shared tokens under `.mn-filter-row` / `.mn-filter-field` / `.mn-filter-select`
- Migrate Grammar + Characters call sites in the **same** PR

Until then: **copy Grammar’s markup + classes** rather than inventing a fourth look.

## Checklist before shipping a filter change

1. [ ] Each independent axis has its own control and state  
2. [ ] Axes compose with AND  
3. [ ] Control type matches option count (pills vs select vs sheet)  
4. [ ] HSK not folded into topic/status  
5. [ ] Labels + Spanish (if the surface is localized)  
6. [ ] Empty state + reset (if multi-axis)  
7. [ ] Mobile chrome not overflowing (sheet if needed)  
8. [ ] Visual match to Grammar selects or Library HSK pills  
9. [ ] Session-only unless product said otherwise  
10. [ ] Update this skill if you establish a new shared pattern  

## Files

- `src/minimal/GrammarRules.jsx` + `.mn-grammar-filter*` in `tokens.css` — dual select reference  
- `src/minimal/Characters.jsx` — `FilterSelect`, `HskFilterChips`, Filters sheet  
- `src/minimal/Library.jsx` — HSK pills + Filters sheet + active count  
- `src/constants/grammarGroups.js` — grammar topic axis data  
- `src/minimal/Tales.jsx` — simple HSK pills  

## Related

- **drill-design** — drill chrome (not inventory filters); don’t mix drill session UI with map filters  
- **grammarGroups** (code) — pedagogical topic IDs for Grammar’s Topic select  
