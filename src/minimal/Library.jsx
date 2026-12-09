import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ALL_VOCAB as vocabAll, ensureHskLevels } from '../constants/vocabData.js';
import sentences from '../example-sentences.json';
import { SKILLS, isStudied, isWordLearned, isWordForgotten, everStudied, isWordSeen, markKnownMeaning, currentHskTarget } from './data.js';
import {
  cycleMeaningOverride,
  toggleMeaningLearning,
  meaningLearningActionLabel,
  effectiveMeaningStatus,
  meaningShelfFilterKey,
  meaningShelfSeen,
  meaningStatusToInventory,
  readMeaningOverrides,
} from './meaningOverrides.js';
import { isHskLevelLocked } from './plan.js';
import { bloomsForWord, deleteBloom, splitAdded } from '../utils/blooms.js';
import {
  ANTONYM_MAP, SYNONYM_MAP, FAMILY_MAP, VOCAB_BY_ID,
  HANZI_TO_IDS, MULTI_MEANING,
} from '../constants/vocabData.js';
import { NOUN_MW, MW_DEFS } from '../constants/measureWords.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { getConfusablesForWord } from '../constants/confusables.js';
import { SEPARABLE_VERBS, SEPARABLE_EXAMPLES } from '../constants/separableVerbs.js';
import { resolveWordGrammar, hasWordGrammar, annotateGrammarTip } from '../constants/wordGrammarResolve.js';
import { COLLOCATION_PAIRS } from '../constants/collocations.js';
import { REGISTER_PAIRS } from '../constants/registerPairs.js';
import { speak, speakSentence } from './audio.js';
import { foldPinyin } from './pinyinTone.js';
import HelpTip from './HelpTip.jsx';
import { useListNav } from './keyboard/useListNav.js';
import { charStatus } from './charLedger.js';
import { CHAR_BY_GLYPH } from '../constants/charFrequency.js';
import { INVENTORY_ACCENT, charToInventory } from './inventoryStatus.js';
import InventoryLegend from './InventoryLegend.jsx';
import { combinationsFor } from '../utils/wordCombinations.js';
import { detectWordDetailSections, buildWordDetailLayout } from './wordDetailPriority.js';
import { useUiLanguage } from './useUiLanguage.js';
import FilterSelect from './FilterSelect.jsx';
import KnowledgeLenses from './KnowledgeLenses.jsx';


/** Chip / filter accent for a Meanings status key — shared inventory colours. */
function statusFilterAccent(key) {
  if (key === 'learned') return INVENTORY_ACCENT.trained;
  if (key === 'learning') return INVENTORY_ACCENT.learning;
  // Seen + To refresh share orange (Characters “exposed”).
  if (key === 'refresh' || key === 'new') return INVENTORY_ACCENT.exposed;
  if (key === 'undiscovered') return INVENTORY_ACCENT.unseen;
  if (key === 'confused') return 'var(--mn-danger)';
  return 'var(--mn-text-2)';
}

// App scope is HSK 1–3 only — drop anything outside that range so it
// doesn't leak into search results / counts.
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

const HSK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 1, label: 'HSK 1' },
  { key: 2, label: 'HSK 2' },
  { key: 3, label: 'HSK 3' },
];

/** Initial / page size for lazy Meaning grid (Not yet / dense browse). */
const GRID_PAGE = 96;

// The Library lists every meaning the learner has seen (discovered). The status
// chips mutually-exclusively partition that set by lifecycle state — Seen,
// Learning, To refresh, Learned (domain claim; Progress “Mastered” is study-only) —
// so each lands in exactly one. "Not yet" is the undiscovered remainder of the
// HSK bank (Characters-style browse). Mixed-up is a cross-cutting confusion
// signal (orthogonal to the funnel). The 'new' key is the internal id for Seen.
const STATUS_FILTERS = [
  { key: 'all',           label: 'Any' },
  { key: 'undiscovered',  label: 'Not yet' },
  { key: 'new',           label: 'Seen' },
  { key: 'learning',      label: 'Learning' },
  { key: 'refresh',       label: 'To refresh' },
  { key: 'learned',       label: 'Learned' },
  { key: 'confused',      label: 'Mixed-up' },
];

// Sort modes for the list. 'default' keeps the natural (frequency) vocab order.
const SORT_OPTIONS = [
  { key: 'default', label: 'Default' },
  { key: 'recent',  label: 'Recently reviewed' },
  { key: 'strong',  label: 'Strongest first' },
  { key: 'weak',    label: 'Weakest first' },
  { key: 'az',      label: 'Pinyin A–Z' },
];

// How the flat result is broken into collapsible, sticky-headed sections. HSK
// level is the default because it's a stable, meaningful landmark for scanning a
// long shelf; Status groups by lifecycle stage (the same funnel the chips use);
// None keeps one flat list that follows the Sort order only. ('hsk' used to be a
// sort mode — it's now a grouping, which reads far better than a re-order.)
const GROUP_OPTIONS = [
  { key: 'status', label: 'Status' },
  { key: 'hsk',    label: 'HSK level' },
  { key: 'none',   label: 'None' },
];

// Which lifecycle stage a seen word sits in — the mutually-exclusive partition
// the status chips and the Status grouping share. Mirrors the chip predicates in
// allMatches: learned ⟂ refresh ⟂ learning ⟂ new (Seen). Order of checks
// matters (learned wins, then the everStudied split).
function statusOf(card) {
  if (isWordLearned(card)) return 'learned';
  if (everStudied(card)) return isStudied(card) ? 'learning' : 'refresh';
  return 'new';
}

/** Strip a single wrapping (gloss) pair only — never a trailing ")" inside the gloss. */
function gridGloss(english) {
  const s = String(english || '').trim();
  if (s.length >= 2 && s.startsWith('(') && s.endsWith(')')) return s.slice(1, -1).trim();
  return s;
}

// Section metadata per grouping mode — label, accent, and display order. Status
// leads with the most actionable stage (To refresh) and ends on Learned, so the
// words wanting attention sit at the top of the shelf.
const STATUS_GROUPS = [
  { key: 'refresh',  label: 'To refresh', accent: INVENTORY_ACCENT.exposed },
  { key: 'learning', label: 'Learning',   accent: INVENTORY_ACCENT.learning },
  // Seen uses the same orange as Characters “exposed” (not muted grey).
  { key: 'new',      label: 'Seen',       accent: INVENTORY_ACCENT.exposed },
  { key: 'learned',  label: 'Learned',    accent: INVENTORY_ACCENT.trained },
  // Shown when a tile is demoted to Not yet mid-pass (frozen membership keeps it).
  { key: 'undiscovered', label: 'Not yet', accent: INVENTORY_ACCENT.unseen },
];

// Title-case a raw word type ("measure word" → "Measure word") for the dropdown.
const titleCase = s => s.charAt(0).toUpperCase() + s.slice(1);

// The Library lists every word you've actually drilled — "seen", not "passed".
// A word counts once a meaning-facing skill was touched (or a writing drill was
// graded). Writing.lastSeen alone does not count — Characters map taps must not
// invent Meanings-shelf entries. See data.js isWordSeen.
function isSeen(card) {
  return isWordSeen(card);
}

// Most-recent time any skill of this word was reviewed (0 if never).
function lastSeenFor(card) {
  if (!card) return 0;
  let max = 0;
  for (const s of SKILLS) {
    const ls = card[s.key]?.lastSeen || 0;
    if (ls > max) max = ls;
  }
  return max;
}

// Personal-confusion signal: which studied words the learner has actually mixed
// up. Each SRS entry carries `confusedWith: { [otherVocabId]: count }`, populated
// when a wrong answer was specifically confused with another real word (see
// srs.js updateSrsSkill). The relationship is meaningful *both* directions — if A
// was confused for B, B is just as much a member of the trap pair — so we union
// every id that appears on either side and total the counts per id for ordering.
// Returns { ids: Set<string>, totals: Map<string, number> }.
function computeConfusedIds(srsMap) {
  const totals = new Map();
  const bump = (id, n) => totals.set(id, (totals.get(id) || 0) + n);
  for (const [id, entry] of Object.entries(srsMap || {})) {
    const cw = entry?.confusedWith;
    if (!cw) continue;
    for (const [otherId, count] of Object.entries(cw)) {
      if (!(count > 0)) continue;
      bump(id, count);        // this word's own confusion total
      bump(otherId, count);   // the other word, confused *with* this one
    }
  }
  return { ids: new Set(totals.keys()), totals };
}

function matches(word, q) {
  if (!q) return true;
  const n = q.toLowerCase();
  // Pinyin matches tone- and space-insensitively (foldPinyin), so "nihao",
  // "ni hao" and "nǐhǎo" all find nǐ hǎo — no need to type the accents.
  return (
    word.hanzi.includes(q) ||
    foldPinyin(word.pinyin).includes(foldPinyin(q)) ||
    word.english.toLowerCase().includes(n)
  );
}

// ── Mastery / Weak / Strong calibration ──────────────────────────────────────
// The SRS resets `repetitions` to 0 on every lapse (see sm2UpdateTuned in
// srs.js), so a rep-only mastery score swings wildly and a word the learner
// keeps failing reads as "fresh" right after each miss. We therefore blend two
// signals per skill track:
//   • progress — how many clean reps have accrued (capped), and
//   • stability — how badly the card's easeFactor has decayed from its 2.5
//     start, which (unlike reps) survives a lapse and so flags chronic strugglers.
// The per-skill score weights progress more heavily but is dragged down when
// ease has clearly decayed. We only count skill tracks the learner has actually
// touched (lastSeen > 0), so an untested skill never dilutes the average.

const MASTERY_REP_TARGET = 4;   // clean reps that count as "solid" on a track
const EASE_START = 2.5;         // newSrsCard default ease
const EASE_DECAYED = 1.7;       // at/below this, a track is treated as struggling
                                // (above every per-skill easeFloor: 1.3–1.6, so
                                // a card that has slid this low has clearly lapsed)

// Per-skill mastery in [0,1]: rep progress, penalised by ease decay.
function skillMastery(sk) {
  const reps = sk.repetitions || 0;
  const ease = typeof sk.easeFactor === 'number' ? sk.easeFactor : EASE_START;
  const progress = Math.min(1, reps / MASTERY_REP_TARGET);
  // Stability in [0,1]: 1 at the 2.5 start, 0 once ease has fully decayed.
  const stability = Math.max(0, Math.min(1, (ease - EASE_DECAYED) / (EASE_START - EASE_DECAYED)));
  // Weight progress (2/3) over stability (1/3) so normal practice climbs, but a
  // decayed ease still pulls a high-rep word down toward the middle band.
  return progress * 0.67 + progress * stability * 0.33;
}

// Composite mastery in [0,1] averaged over the skill tracks the learner has
// actually touched. Drives the dot, the Strongest/Weakest sorts, and the bucket
// split below. Returns 0 for a never-studied card.
function masteryFor(card) {
  if (!card) return 0;
  let sum = 0, n = 0;
  for (const s of SKILLS) {
    const sk = card[s.key];
    if (sk && (sk.lastSeen || 0) > 0) { sum += skillMastery(sk); n += 1; }
  }
  return n ? sum / n : 0;
}


export default function Library({ snapshot, isDesktop, preselect, onConsumePreselect, onStudyWord, onStudyGrammarWord, onBloomWord, onProGate, overlayOpen = false, onSelectLens = null }) {
  const { t } = useUiLanguage();
  const hskTarget = useMemo(
    () => currentHskTarget(snapshot?.srsMap, snapshot?.hskFocusLevel),
    [snapshot?.srsMap, snapshot?.hskFocusLevel],
  );
  const [q, setQ] = useState('');
  // Default to the HSK band in progress (not All) — keeps Not yet / browse scoped.
  const [hsk, setHsk] = useState(() => currentHskTarget(snapshot?.srsMap));
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('default');
  // Status-first: To refresh → Learning → Seen → Learned (actionable on top).
  const [groupBy, setGroupBy] = useState('status');
  // Compact glyph grid is the default inventory (Characters-style); list is opt-in.
  const [density, setDensity] = useState('grid'); // 'list' | 'grid'
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selected, setSelected] = useState(null);
  // Filter sheet (compact chrome: search + Filters button; full controls live here).
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Measured height of the pinned controls bar, fed to CSS so mobile sticky group
  // headers park just BELOW it instead of hiding behind it (desktop ignores this —
  // its headers stick inside the list pane at top:0).
  const controlsRef = useRef(null);
  const [controlsH, setControlsH] = useState(0);
  const listRef = useRef(null);
  const [, setVocabTick] = useState(0);
  // Manual meaning overrides (cycle + show/hide toggle) — bump to re-read LS.
  const [overrideTick, setOverrideTick] = useState(0);
  // Progressive grid window — Not yet can be thousands of tiles; render a page
  // at a time and grow on scroll (IntersectionObserver sentinel).
  const [gridShown, setGridShown] = useState(GRID_PAGE);

  // A higher starting focus keeps lower bands available for honest review and
  // browsing, even though Smart Mix studies only the selected active band.
  useEffect(() => {
    const highest = Math.max(...(snapshot?.hsk?.length ? snapshot.hsk : [1, 2, 3]));
    const levels = Array.from({ length: Math.max(1, highest) }, (_, i) => i + 1);
    ensureHskLevels(levels).then(() => {
      setVocabTick((n) => n + 1);
    }).catch(() => {});
  }, [snapshot?.hsk]);

  useEffect(() => {
    const bump = () => setOverrideTick((n) => n + 1);
    window.addEventListener('hanzi-meaning-overrides-updated', bump);
    return () => window.removeEventListener('hanzi-meaning-overrides-updated', bump);
  }, []);

  // Re-read on tick so cycle / Settings toggle recolour without a full remount.
  const overrideLedger = useMemo(() => readMeaningOverrides(), [overrideTick]);
  const showOverrides = overrideLedger.prefs?.showOverrides !== false;
  const shelfOpts = useMemo(
    () => ({ useOverrides: showOverrides, ledger: overrideLedger }),
    [showOverrides, overrideLedger],
  );

  // When a word is pushed in from the command palette, select it then consume.
  // Clear every filter so the incoming word is guaranteed visible.
  useEffect(() => {
    if (preselect) {
      setSelected(preselect);
      setHsk('all');
      setStatus('all');
      setType('all');
      setSort('default');
      setGroupBy('status');
      setDensity('grid');
      setFiltersOpen(false);
      setCollapsed(new Set()); // expand every section so the incoming word is visible
      setQ('');
      onConsumePreselect?.();
    }
  }, [preselect, onConsumePreselect]);

  // Not-yet browse → compact grid by default (Characters-style inventory).
  // If HSK is still "All", scope to the level in progress so the bank isn't huge.
  useEffect(() => {
    if (status === 'undiscovered') {
      setDensity('grid');
      setHsk((prev) => (prev === 'all' ? hskTarget : prev));
    }
  }, [status, hskTarget]);

  // Reset the lazy window whenever the match set identity changes.
  useEffect(() => {
    setGridShown(GRID_PAGE);
  }, [q, hsk, status, type, sort, density]);

  // Track the pinned controls' height (mobile only) so the sticky group headers
  // can offset beneath it. ResizeObserver keeps it correct as the filter pills
  // wrap/unwrap across widths. No-op on desktop where the CSS offset is 0.
  useEffect(() => {
    const el = controlsRef.current;
    if (!el || isDesktop) { setControlsH(0); return undefined; }
    const measure = () => setControlsH(el.offsetHeight || 0);
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [isDesktop]);

  const srsMap = snapshot.srsMap || {};
  const studiedTotal = useMemo(
    () => vocab.reduce((n, w) => n + (meaningShelfSeen(w.id, srsMap[w.id], shelfOpts) ? 1 : 0), 0),
    [srsMap, shelfOpts],
  );
  // Word types present among the current browse set — dropdown never lists a
  // type that filters to zero for the active status mode.
  const studiedTypes = useMemo(() => {
    const set = new Set();
    for (const w of vocab) {
      if (!w.type || isHskLevelLocked(w.hsk)) continue;
      const seen = meaningShelfSeen(w.id, srsMap[w.id], shelfOpts);
      if (status === 'undiscovered' ? !seen : seen) set.add(w.type);
    }
    return [...set].sort();
  }, [srsMap, status, shelfOpts]);
  // Words the learner has personally mixed up (both directions of every trap
  // pair), with per-word confusion totals for most-confused-first ordering.
  const confused = useMemo(() => computeConfusedIds(srsMap), [srsMap]);
  // Freeze which meanings belong on the shelf for the active status view at the
  // moment that chip is selected (or the page mounts with it). Cycling mid-pass
  // must NOT yank the tile out — it recolors in place (Characters-style).
  // "Any" freezes the discovered set so demoting to Not yet stays visible until
  // the status chip changes or the page remounts/reloads. Mixed-up stays live
  // (confusion is orthogonal). HSK / type / search stay live on top of this set.
  const statusMembership = useMemo(() => {
    if (status === 'confused') return null;
    const set = new Set();
    for (const w of vocab) {
      if (isHskLevelLocked(w.hsk)) continue;
      if (status === 'all') {
        if (meaningShelfSeen(w.id, srsMap[w.id], shelfOpts)) set.add(w.id);
      } else {
        const key = meaningShelfFilterKey(w.id, srsMap[w.id], shelfOpts);
        if (key === status) set.add(w.id);
      }
    }
    return set;
    // srsMap / shelfOpts intentionally omitted: capture statuses when `status` changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
  const LIST_CAP = status === 'undiscovered' || density === 'grid' ? 2500 : 400;
  const allMatches = useMemo(() => {
    const out = vocab.filter(w => {
      // Paywall: free users can't browse HSK levels reserved for Pro.
      if (isHskLevelLocked(w.hsk)) return false;
      if (statusMembership) {
        if (!statusMembership.has(w.id)) return false;
      } else {
        // Mixed-up — live discovered shelf (not a frozen status partition).
        if (!meaningShelfSeen(w.id, srsMap[w.id], shelfOpts)) return false;
      }
      if (hsk !== 'all' && w.hsk !== hsk) return false;
      if (type !== 'all' && w.type !== type) return false;
      if (status === 'confused' && !confused.ids.has(w.id)) return false;
      return matches(w, q);
    });
    const effectiveSort = sort !== 'default' ? sort
                        : status === 'confused' ? 'confused'
                        : 'default';
    if (effectiveSort !== 'default' && status !== 'undiscovered') {
      out.sort((a, b) => {
        const ca = srsMap[a.id], cb = srsMap[b.id];
        switch (effectiveSort) {
          case 'recent':   return lastSeenFor(cb) - lastSeenFor(ca);
          case 'strong':   return masteryFor(cb) - masteryFor(ca);
          case 'weak':     return masteryFor(ca) - masteryFor(cb);
          case 'confused': return (confused.totals.get(b.id) || 0) - (confused.totals.get(a.id) || 0);
          case 'az':       return a.pinyin.localeCompare(b.pinyin);
          default:         return 0;
        }
      });
    } else if (status === 'undiscovered' || sort === 'az') {
      out.sort((a, b) => a.pinyin.localeCompare(b.pinyin));
    }
    return out;
  }, [q, hsk, status, type, sort, srsMap, confused, statusMembership, density, shelfOpts]);
  // Cap the rendered rows for perf, but surface the true match count in the
  // header so it never contradicts the "2,482 words" subtitle above.
  const filtered = useMemo(() => allMatches.slice(0, LIST_CAP), [allMatches, LIST_CAP]);
  const truncated = allMatches.length > filtered.length;

  // Per-status tallies for the chip labels — computed over words passing every
  // OTHER filter (HSK, type, search) but NOT the status chip itself.
  const statusCounts = useMemo(() => {
    const c = { all: 0, undiscovered: 0, new: 0, learning: 0, refresh: 0, learned: 0, confused: 0 };
    for (const w of vocab) {
      if (isHskLevelLocked(w.hsk)) continue;
      if (hsk !== 'all' && w.hsk !== hsk) continue;
      if (type !== 'all' && w.type !== type) continue;
      if (!matches(w, q)) continue;
      const card = srsMap[w.id];
      const shelfKey = meaningShelfFilterKey(w.id, card, shelfOpts);
      if (shelfKey === 'undiscovered') {
        c.undiscovered += 1;
        continue;
      }
      c.all += 1;
      c[shelfKey] += 1;
      if (confused.ids.has(w.id)) c.confused += 1;
    }
    return c;
  }, [hsk, type, q, srsMap, confused, shelfOpts]);

  // When browsing Not yet, Status grouping is meaningless — fall back to HSK.
  const effectiveGroupBy = status === 'undiscovered'
    ? (groupBy === 'status' ? 'hsk' : groupBy)
    : groupBy;
  // Break the (already sorted, capped) matches into collapsible sections. HSK and
  // Status each partition the list; None is a single unheaded flat list that just
  // follows the Sort order. Empty buckets are dropped so no stray "0" header shows.
  const sections = useMemo(() => {
    if (effectiveGroupBy === 'none' || filtered.length === 0) {
      return [{ key: '__all', label: null, rows: filtered }];
    }
    if (effectiveGroupBy === 'status') {
      const buckets = {
        refresh: [], learning: [], new: [], learned: [], undiscovered: [],
      };
      for (const w of filtered) {
        const key = meaningShelfFilterKey(w.id, srsMap[w.id], shelfOpts);
        if (buckets[key]) buckets[key].push(w);
      }
      return STATUS_GROUPS
        .filter(g => buckets[g.key].length)
        .map(g => ({ ...g, rows: buckets[g.key] }));
    }
    // hsk
    const buckets = {};
    for (const w of filtered) (buckets[w.hsk] ||= []).push(w);
    return [1, 2, 3]
      .filter(h => buckets[h]?.length)
      .map(h => ({ key: `hsk${h}`, label: `HSK ${h}`, accent: 'var(--mn-tint)', rows: buckets[h] }));
  }, [filtered, effectiveGroupBy, srsMap, shelfOpts]);

  // The flat, visual-order list of rows currently ON SCREEN — excludes any row in
  // a collapsed section. This is the single source of truth for both the desktop
  // default selection and arrow-key navigation, so folding a section can never
  // strand the cursor on a hidden row.
  const visibleRows = useMemo(
    () => sections.flatMap(s => (collapsed.has(s.key) ? [] : s.rows)),
    [sections, collapsed],
  );

  const toggleSection = (key) => setCollapsed(prev => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  // On desktop, default-select the first visible row so the right pane isn't empty.
  const detailWord = isDesktop
    ? (selected || visibleRows[0] || null)
    : null;

  // Arrow-key row navigation (desktop) via the shared list-nav hook — ↑↓ / j k /
  // Home / End move the selection; it stands down while a modal overlay sits on
  // top of the Library (overlayOpen) so arrows never drive the hidden list, and
  // ignores keys while the search input is focused (the hook's text-field guard).
  const navIndex = Math.max(0, visibleRows.findIndex(w => w.id === detailWord?.id));
  useListNav({
    items: visibleRows,
    index: navIndex,
    setIndex: (i) => setSelected(visibleRows[i]),
    enabled: isDesktop && !overlayOpen && !filtersOpen && visibleRows.length > 0,
    getRowEl: (w) => listRef.current?.querySelector(`[data-row-id="${w.id.replace(/"/g, '\\"')}"]`),
  });

  const resetFilters = () => {
    setHsk(hskTarget);
    setStatus('all');
    setType('all');
    setSort('default');
    setGroupBy('status');
    setDensity('grid');
  };

  const markKnown = useCallback((w) => {
    if (!w?.id || isSeen(srsMap[w.id])) return;
    markKnownMeaning(w.id);
    // Snapshot refresh arrives via LOCAL_SAVE_UPDATED_EVENT on MinimalApp.
  }, [srsMap]);

  // Left-click / tap → detail. Right-click / long-press → manual shelf cycle
  // (Not yet → Seen → Learning); SRS study is the sole route to green Learned.
  const touchCycleGuardUntil = useRef(0);
  const handleTileClick = useCallback((w, e) => {
    e?.preventDefault?.();
    setSelected(w);
  }, []);

  // Tile hold / right-click: the full unseen → seen → learning browse ring.
  const applyCycle = useCallback((w) => {
    if (!w?.id) return;
    cycleMeaningOverride(w.id, srsMap[w.id]);
    setOverrideTick((n) => n + 1);
  }, [srsMap]);

  // Detail popup button: the deliberate two-state Learning toggle, matching the
  // Characters detail sheet. Separate from applyCycle on purpose — a labelled
  // button must do exactly what it says, not advance an invisible ring.
  const applyLearningToggle = useCallback((w) => {
    if (!w?.id) return;
    toggleMeaningLearning(w.id, srsMap[w.id]);
    setOverrideTick((n) => n + 1);
  }, [srsMap]);

  const handleTileCycle = useCallback((w, e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (e?.type === 'contextmenu' && Date.now() < touchCycleGuardUntil.current) return;
    applyCycle(w);
  }, [applyCycle]);

  const meaningLongPress = useCallback((w) => {
    let timer = null;
    let fired = false;
    return {
      onTouchStart: () => {
        fired = false;
        timer = setTimeout(() => {
          fired = true;
          // Block the follow-up contextmenu + click that mobile browsers emit.
          touchCycleGuardUntil.current = Date.now() + 900;
          applyCycle(w);
        }, 480);
      },
      onTouchEnd: (e) => {
        if (timer) clearTimeout(timer);
        if (fired) {
          e.preventDefault();
          e.stopPropagation?.();
        }
      },
      onTouchMove: () => { if (timer) clearTimeout(timer); },
      onTouchCancel: () => { if (timer) clearTimeout(timer); },
      onClickCapture: (e) => {
        if (fired || Date.now() < touchCycleGuardUntil.current) {
          e.preventDefault();
          e.stopPropagation();
          fired = false;
        }
      },
    };
  }, [applyCycle]);

  // Non-default filters → chips (desktop) + badge on the Filters button.
  // HSK default is the level in progress; Status default is Any.
  const activeFilterChips = useMemo(() => {
    const chips = [];
    // HSK + status live in the toolbar dropdowns — don't repeat them as chips.
    if (type !== 'all') {
      chips.push({ key: 'type', label: titleCase(type), clear: () => setType('all') });
    }
    if (groupBy !== 'status') {
      const lab = GROUP_OPTIONS.find(g => g.key === groupBy)?.label || groupBy;
      chips.push({ key: 'group', label: `Group: ${lab}`, clear: () => setGroupBy('status') });
    }
    if (sort !== 'default') {
      const lab = SORT_OPTIONS.find(s => s.key === sort)?.label || sort;
      chips.push({ key: 'sort', label: lab, clear: () => setSort('default') });
    }
    return chips;
  }, [type, groupBy, sort]);

  const filterActiveCount = (
    (hsk !== hskTarget ? 1 : 0)
    + (status !== 'all' ? 1 : 0)
    + activeFilterChips.length
  );

  const loadMoreGrid = useCallback(() => {
    setGridShown((n) => n + GRID_PAGE);
  }, []);

  // Grid renders a growing window; list still uses LIST_CAP.
  const gridWords = useMemo(
    () => (density === 'grid' ? allMatches.slice(0, gridShown) : filtered),
    [density, allMatches, gridShown, filtered],
  );
  const gridHasMore = density === 'grid' && gridShown < allMatches.length;

  return (
    <div
      className="mn-stagger mn-lib"
      data-tour="meanings-shelf"
      style={{ '--mn-lib-controls-h': controlsH ? `${controlsH}px` : '0px' }}
    >
      {/* Fixed chrome: title and filters stay put. Only the body panes below
          scroll — so the shelf never forces whole-page scroll. Sound Map lives
          on the Sounds tab now (first-class ear inventory). */}
      <div className="mn-lib-chrome" ref={controlsRef}>
        {/* Desktop: full toolbar. Mobile: title + one search/Filters/density row. */}
        <div
          className="mn-inv-title-row"
          style={isDesktop ? undefined : {
            display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8,
            padding: '10px 16px 0',
          }}
        >
          {onSelectLens ? (
            <KnowledgeLenses
              active="library"
              onSelect={onSelectLens}
              trailing={(
                <HelpTip title={t('Meanings')} size={16}>
                  Same colour key as Characters and Sounds. Tap opens detail; hold (or right-click) cycles Not yet → Seen → Learning. Learned is earned through Study and is the same official green count used on Today and Progress. HSK defaults to your current focus. Status and HSK are the dropdowns; More holds grouping, type, and sort.
                </HelpTip>
              )}
            />
          ) : (
            <div className="mn-display" style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0,
              fontSize: isDesktop ? undefined : 22, lineHeight: 1.15,
            }}>
              {t('Meanings')}
              <HelpTip title={t('Meanings')} size={16}>
                Same colour key as Characters and Sounds. Tap opens detail; hold (or right-click) cycles Not yet → Seen → Learning. Learned is earned through Study and is the same official green count used on Today and Progress. HSK defaults to your current focus. Status and HSK are the dropdowns; More holds grouping, type, and sort.
              </HelpTip>
            </div>
          )}
          {isDesktop && (
            <>
              <div className="mn-inv-legend" style={{ padding: 0 }}>
                <InventoryLegend domain="meanings" style={{ padding: 0 }} />
              </div>
              <span className="mn-caption" style={{ flexShrink: 0, whiteSpace: 'nowrap', marginLeft: 'auto' }}>
                {studiedTotal === 0 && status !== 'undiscovered'
                  ? 'Empty'
                  : status === 'undiscovered'
                    ? `${statusCounts.undiscovered.toLocaleString()} left`
                    : `${studiedTotal.toLocaleString()}`}
              </span>
            </>
          )}
        </div>

        <div
          className={isDesktop ? 'mn-inv-toolbar' : 'mn-inv-toolbar-compact'}
          style={isDesktop ? undefined : {
            display: 'flex', flexWrap: 'nowrap', gap: 8, alignItems: 'center',
            padding: '8px 16px 0',
          }}
        >
          <div className="mn-search" style={isDesktop ? undefined : { flex: '1 1 auto', minWidth: 0, height: 44, minHeight: 44 }}>
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" style={{ color: 'var(--mn-text-3)', flexShrink: 0 }}>
              <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder={t('Search…')}
              aria-label={t('Search meanings')}
              style={{ flex: 1, minWidth: 0, fontSize: 13 }}
            />
            {q && (
              <button type="button" onClick={() => setQ('')} style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>✕</button>
            )}
          </div>

          {isDesktop && (
            <>
              <FilterSelect
                ariaLabel={t('HSK level')}
                value={String(hsk)}
                onChange={(v) => {
                  const key = v === 'all' ? 'all' : Number(v);
                  if (typeof key === 'number' && isHskLevelLocked(key)) onProGate?.(key);
                  else setHsk(key);
                }}
                options={HSK_FILTERS.map((f) => ({
                  value: String(f.key),
                  disabled: typeof f.key === 'number' && isHskLevelLocked(f.key),
                  label: f.key === hskTarget && f.key !== 'all'
                    ? `${t(f.label)} · ${t('now')}`
                    : t(f.label),
                }))}
              />
              <FilterSelect
                ariaLabel={t('Meaning status')}
                value={status}
                onChange={setStatus}
                options={STATUS_FILTERS
                  .filter((f) => (
                    f.key === 'all' || f.key === 'undiscovered' || status === f.key
                    || (statusCounts[f.key] || 0) > 0
                  ))
                  .map((f) => {
                    const n = f.key === 'all' ? statusCounts.all : statusCounts[f.key];
                    return { value: f.key, label: `${t(f.label)} (${n})` };
                  })}
              />
            </>
          )}

          <button
            type="button"
            onClick={() => setDensity((d) => (d === 'grid' ? 'list' : 'grid'))}
            className="mn-pressable"
            aria-pressed={density === 'grid'}
            aria-label={density === 'grid' ? 'Switch to list view' : 'Switch to compact grid'}
            title={density === 'grid' ? 'List view' : 'Compact grid'}
            style={{
              flexShrink: 0, height: 44, minHeight: 44, padding: '0 12px', borderRadius: 999,
              fontSize: 13, fontWeight: 600,
              background: density === 'grid'
                ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                : 'var(--mn-surface-2)',
              color: density === 'grid' ? 'var(--mn-tint)' : 'var(--mn-text)',
              border: '0.5px solid var(--mn-divider)',
            }}
          >
            {density === 'grid' ? 'Grid' : 'List'}
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen(true)}
            className="mn-pressable"
            aria-expanded={filtersOpen}
            aria-haspopup="dialog"
            data-testid="lib-filters-btn"
            style={{
              flexShrink: 0, height: 44, minHeight: 44, padding: '0 12px', borderRadius: 999,
              display: 'inline-flex', alignItems: 'center', gap: 5,
              fontSize: 13, fontWeight: 600,
              background: filterActiveCount > 0
                ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                : 'var(--mn-surface-2)',
              color: filterActiveCount > 0 ? 'var(--mn-tint)' : 'var(--mn-text)',
              border: '0.5px solid var(--mn-divider)',
            }}
          >
            <FilterGlyph size={13} />
            {isDesktop ? 'More' : 'Filters'}
            {filterActiveCount > 0 && (
              <span style={{
                fontVariantNumeric: 'tabular-nums', fontSize: 11, fontWeight: 700,
                minWidth: 16, height: 16, borderRadius: 999,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                background: 'var(--mn-tint)', color: '#fff', padding: '0 4px',
              }}>{filterActiveCount}</span>
            )}
          </button>
        </div>

        {/* Active filter chips — desktop only (mobile uses badge + sheet). */}
        {isDesktop && activeFilterChips.length > 0 && (
          <div style={{
            display: 'flex', flexWrap: 'wrap', gap: 6,
            padding: '8px 0 0',
          }}>
            {activeFilterChips.map(chip => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.clear}
                className="mn-pill mn-pressable"
                aria-label={t('Clear {name}', { name: t(chip.label) })}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  background: `color-mix(in oklab, ${chip.accent || 'var(--mn-tint)'} 14%, transparent)`,
                  color: chip.accent || 'var(--mn-tint)',
                  fontSize: 12,
                  height: 28,
                }}
              >
                {t(chip.label)}
                <span style={{ opacity: 0.7, fontSize: 11 }} aria-hidden="true">✕</span>
              </button>
            ))}
          </div>
        )}
      </div>{/* /.mn-lib-chrome */}

      {filtersOpen && (
        <LibraryFiltersSheet
          isDesktop={isDesktop}
          onClose={() => setFiltersOpen(false)}
          hsk={hsk} setHsk={setHsk}
          status={status} setStatus={setStatus}
          type={type} setType={setType}
          sort={sort} setSort={setSort}
          groupBy={groupBy} setGroupBy={setGroupBy}
          statusCounts={statusCounts}
          studiedTypes={studiedTypes}
          studiedTotal={studiedTotal}
          onProGate={onProGate}
          onReset={resetFilters}
          filterActiveCount={filterActiveCount}
        />
      )}

      {/* Split-pane on desktop when a detail card is up; single scrolling list
          on mobile (or desktop empty). Both panes fill leftover viewport height
          and scroll independently — never the whole page. */}
      <div className={`mn-lib-body${isDesktop && detailWord ? ' mn-lib-split' : ''}`}>
          {/* List pane */}
          <div className="mn-lib-list" ref={listRef}>
            <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 0 }}>
              <div className="mn-section-head" style={{ fontSize: 12, opacity: 0.9 }}>
                {allMatches.length.toLocaleString()} {allMatches.length === 1 ? 'meaning' : 'meanings'}
                {(status === 'undiscovered' || status === 'new' || density === 'grid') && (
                  <span className="mn-caption" style={{ marginLeft: 8, fontSize: 12, color: 'var(--mn-text-3)' }}>
                    · tap detail · hold cycles status → Learned
                  </span>
                )}
                {truncated && (
                  <span className="mn-caption" style={{ marginLeft: 8, fontSize: 12, color: 'var(--mn-text-3)' }}>
                    · first {LIST_CAP}
                  </span>
                )}
              </div>

              {filtered.length === 0 ? (
                <div
                  className="mn-list"
                  data-testid="lib-empty"
                  style={{ padding: '28px 16px', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}
                >
                  {(() => {
                    const empty = q
                      ? {
                        title: t('Nothing for that search'),
                        body: t('Try another spelling, or clear the box to see the shelf again.'),
                        cta: t('Clear search'),
                        onClick: () => setQ(''),
                        testid: 'lib-empty-clear-search',
                      }
                      : status === 'undiscovered'
                        ? {
                          title: t('Nothing left unmarked'),
                          body: t('Try another HSK level, or clear filters to see the whole shelf.'),
                          cta: t('Clear filters'),
                          onClick: () => { resetFilters(); setQ(''); },
                          testid: 'lib-empty-reset',
                        }
                      : status === 'confused'
                        ? {
                          title: t('No mix-ups yet'),
                          body: t('Words you confuse in drills collect here. Keep studying.'),
                          cta: t('Show all meanings'),
                          onClick: () => setStatus('all'),
                          testid: 'lib-empty-all',
                        }
                      : status === 'refresh'
                        ? {
                          title: t('Nothing to refresh'),
                          body: t('Nice work — every studied meaning is in good shape.'),
                          cta: t('Show all meanings'),
                          onClick: () => setStatus('all'),
                          testid: 'lib-empty-all',
                        }
                      : status === 'learned'
                        ? {
                          title: t('No learned meanings yet'),
                          body: t('Mark ones you know, or keep studying. Not yet is the browse list.'),
                          cta: t('Browse Not yet'),
                          onClick: () => setStatus('undiscovered'),
                          testid: 'lib-empty-notyet',
                        }
                      : status === 'learning'
                        ? {
                          title: t('Nothing in progress'),
                          body: t('Words you are actively learning will land here.'),
                          cta: t('Show all meanings'),
                          onClick: () => setStatus('all'),
                          testid: 'lib-empty-all',
                        }
                      : status === 'new'
                        ? {
                          title: t('Nothing waiting'),
                          body: t('Every meaning you have met is already in rotation.'),
                          cta: t('Show all meanings'),
                          onClick: () => setStatus('all'),
                          testid: 'lib-empty-all',
                        }
                        : {
                          title: t('Your shelf is waiting'),
                          body: t('Study a round, or mark words you already know in Not yet.'),
                          cta: t('Browse Not yet'),
                          onClick: () => setStatus('undiscovered'),
                          testid: 'lib-empty-notyet',
                        };
                    return (
                      <>
                        <div className="mn-title-1" style={{ fontSize: 18, marginBottom: 8 }}>{empty.title}</div>
                        <p className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 16, lineHeight: 1.5 }}>
                          {empty.body}
                        </p>
                        <button
                          type="button"
                          className="mn-cta"
                          data-testid={empty.testid}
                          onClick={empty.onClick}
                          style={{ height: 40, minWidth: 160, fontSize: 14 }}
                        >
                          {empty.cta}
                        </button>
                      </>
                    );
                  })()}
                </div>
              ) : density === 'grid' ? (
                <MeaningGrid
                  words={gridWords}
                  total={allMatches.length}
                  hasMore={gridHasMore}
                  onNeedMore={loadMoreGrid}
                  scrollRootRef={listRef}
                  srsMap={srsMap}
                  shelfOpts={shelfOpts}
                  isDesktop={isDesktop}
                  detailId={detailWord?.id}
                  onActivate={handleTileClick}
                  onCycle={handleTileCycle}
                  longPressFor={meaningLongPress}
                />
              ) : (
                sections.map(sec => {
                  const isCollapsed = sec.label != null && collapsed.has(sec.key);
                  const showHead = sec.label != null && status === 'all' && effectiveGroupBy !== 'none';
                  return (
                    <div key={sec.key} style={{ marginBottom: showHead ? 8 : 0 }}>
                      {showHead && (
                        <button
                          onClick={() => toggleSection(sec.key)}
                          aria-expanded={!isCollapsed}
                          className="mn-lib-group-head mn-pressable"
                        >
                          <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true"
                               style={{ color: sec.accent, flexShrink: 0,
                                 transform: isCollapsed ? 'rotate(-90deg)' : 'none',
                                 transition: 'transform 140ms ease' }}>
                            <path d="M1 3.5L5 7l4-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          <span style={{ color: sec.accent }}>{t(sec.label)}</span>
                          <span style={{ marginLeft: 'auto', color: 'var(--mn-text-3)',
                            fontVariantNumeric: 'tabular-nums' }}>{sec.rows.length}</span>
                        </button>
                      )}
                      {(!showHead || !isCollapsed) && (
                        <div className="mn-list" style={{ gap: 0 }}>
                          {sec.rows.map(w => {
                            const card = snapshot.srsMap[w.id];
                            const m = masteryFor(card);
                            const isSelected = isDesktop && detailWord?.id === w.id;
                            const shelfSt = effectiveMeaningStatus(w.id, card, shelfOpts);
                            const undiscovered = shelfSt === 'unseen';
                            const invAccent = INVENTORY_ACCENT[meaningStatusToInventory(shelfSt)]
                              || INVENTORY_ACCENT.unseen;
                            return (
                              <button
                                key={w.id}
                                data-row-id={w.id}
                                className="mn-row mn-row-tap mn-pressable"
                                style={{
                                  width: '100%', textAlign: 'left',
                                  padding: isDesktop ? '8px 10px' : '9px 12px',
                                  gap: 10,
                                  alignItems: 'center',
                                  background: isSelected
                                    ? `color-mix(in oklab, ${invAccent} 10%, transparent)`
                                    : undefined,
                                  borderBottom: '0.5px solid color-mix(in oklab, var(--mn-text) 6%, transparent)',
                                  opacity: undiscovered ? 0.92 : 1,
                                }}
                                onClick={(e) => handleTileClick(w, e)}
                                onContextMenu={(e) => handleTileCycle(w, e)}
                                {...meaningLongPress(w)}
                              >
                                <div
                                  className="mn-hanzi"
                                  style={{
                                    fontSize: isDesktop ? 22 : 24,
                                    minWidth: isDesktop ? 72 : 78,
                                    width: isDesktop ? 72 : 78,
                                    flexShrink: 0,
                                    lineHeight: 1.05,
                                    fontWeight: 500,
                                    color: undiscovered ? 'var(--mn-text-2)' : invAccent,
                                  }}
                                >{w.hanzi}</div>
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div className="mn-mono mn-pinyin" style={{
                                    fontSize: 14, color: 'var(--mn-text)', fontWeight: 500,
                                    textAlign: 'left',
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                  }}>
                                    {w.pinyin}
                                  </div>
                                  <div style={{
                                    fontSize: 12, color: 'var(--mn-text-3)', marginTop: 1,
                                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                                  }}>
                                    {w.english}
                                  </div>
                                </div>
                                <span style={{
                                  flexShrink: 0, alignItems: 'center', gap: 8,
                                  display: 'inline-flex',
                                  fontSize: 11, fontWeight: 600,
                                  color: 'var(--mn-text-3)',
                                  fontVariantNumeric: 'tabular-nums',
                                }}>
                                  {w.hsk === 0 ? t('Extra') : `HSK ${w.hsk}`}
                                  {undiscovered
                                    ? <span style={{ color: 'var(--mn-tint)' }}>{t('Mark')}</span>
                                    : <MasteryDot value={m} />}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Detail pane (desktop only — mobile selection uses the sheet below). */}
          {isDesktop && detailWord && (
            <div className="mn-lib-detail" key={detailWord.id}>
              <div className="mn-card-lg mn-lib-detail-card">
                <div className="mn-lib-detail-inner">
                  <WordDetail
                    word={detailWord}
                    srsMap={snapshot.srsMap}
                    onStudyWord={onStudyWord}
                    onStudyGrammarWord={onStudyGrammarWord}
                    onBloomWord={onBloomWord}
                    onSelectWord={setSelected}
                    onMarkKnown={markKnown}
                    onCycleStatus={() => applyLearningToggle(detailWord)}
                    compact
                  />
                </div>
              </div>
            </div>
          )}
        </div>

      {/* Mobile bottom sheet — desktop always uses the right detail rail. */}
      {selected && !isDesktop && (
        <WordSheet
          word={selected}
          srsMap={snapshot.srsMap}
          onClose={() => setSelected(null)}
          onStudyWord={onStudyWord}
          onStudyGrammarWord={onStudyGrammarWord}
          onBloomWord={onBloomWord}
          onSelectWord={setSelected}
          onMarkKnown={markKnown}
          onCycleStatus={() => applyLearningToggle(selected)}
        />
      )}
    </div>
  );
}

function FilterGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
         aria-hidden="true">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}

/** Compact Characters-style glyph grid for Meanings browse / Not yet marking.
 *  Always shows English gloss under the hanzi so multi-sense entries that share
 *  a form (会 / 行 / 得 …) stay distinguishable. Multi-sense tiles get a discreet
 *  sense index (1…N) top-left so repeats of the same hanzi read as distinct.
 *  Renders lazily: `words` is the current window; a sentinel loads the next page.
 *  Click opens detail; right-click / long-press cycles shelf override status. */
function MeaningGrid({
  words, total, hasMore, onNeedMore, scrollRootRef,
  srsMap, shelfOpts, isDesktop, detailId, onActivate, onCycle, longPressFor,
}) {
  const { t } = useUiLanguage();
  const sentinelRef = useRef(null);

  useEffect(() => {
    if (!hasMore || !onNeedMore) return undefined;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const node = sentinelRef.current;
    if (!node) return undefined;
    const root = scrollRootRef?.current || null;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) onNeedMore();
      },
      { root, rootMargin: '240px 0px', threshold: 0 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [hasMore, onNeedMore, scrollRootRef, words.length]);

  return (
    <div
      role="list"
      aria-label={t('Meanings grid')}
      aria-busy={hasMore ? 'true' : undefined}
      style={{
        display: 'grid',
        // Wider cells so English gloss stays readable (was 76px).
        gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))',
        gap: 8,
        padding: isDesktop ? '4px 0 12px' : '4px 4px 4px',
        contentVisibility: 'auto',
      }}
    >
      {words.map((w) => {
        const card = srsMap[w.id];
        const shelfSt = effectiveMeaningStatus(w.id, card, shelfOpts);
        const seen = shelfSt !== 'unseen';
        const accent = INVENTORY_ACCENT[meaningStatusToInventory(shelfSt)]
          || INVENTORY_ACCENT.unseen;
        const isSelected = detailId === w.id;
        const gloss = gridGloss(w.english);
        const senseIds = HANZI_TO_IDS[w.hanzi] || [];
        const senseCount = senseIds.length;
        const senseIndex = senseCount > 1 ? senseIds.indexOf(w.id) + 1 : 0;
        return (
          <button
            key={w.id}
            type="button"
            role="listitem"
            data-row-id={w.id}
            data-sense-index={senseIndex || undefined}
            className="mn-pressable"
            onClick={(e) => onActivate?.(w, e)}
            onContextMenu={(e) => onCycle?.(w, e)}
            {...(longPressFor ? longPressFor(w) : {})}
            title={`${w.hanzi} · ${w.pinyin} · ${w.english}${senseIndex ? ` · sense ${senseIndex} of ${senseCount}` : ''} · right-click to cycle`}
            aria-label={seen
              ? `${w.hanzi}, ${w.english}${senseIndex ? `, meaning ${senseIndex} of ${senseCount}` : ''}. Click for details; right-click to cycle.`
              : `Mark known: ${w.hanzi}, ${w.english}${senseIndex ? `, meaning ${senseIndex} of ${senseCount}` : ''}. Click for details; right-click to mark known.`}
            style={{
              position: 'relative',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 5, minHeight: 88, padding: '10px 9px 9px', borderRadius: 10,
              background: isSelected
                ? `color-mix(in oklab, ${accent} 18%, var(--mn-surface))`
                : seen
                  ? `color-mix(in oklab, ${accent} 12%, var(--mn-surface))`
                  : 'var(--mn-surface-2)',
              border: `0.5px solid color-mix(in oklab, ${accent} ${seen ? 40 : 22}%, transparent)`,
              opacity: seen ? 1 : 0.88,
              cursor: 'pointer',
              boxSizing: 'border-box',
            }}
          >
            {senseIndex > 0 && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute', top: 5, left: 6,
                  fontSize: 9, fontWeight: 650, lineHeight: 1,
                  fontVariantNumeric: 'tabular-nums',
                  color: 'var(--mn-text-3)',
                  opacity: 0.75,
                  letterSpacing: '-0.02em',
                }}
              >
                {senseIndex}
              </span>
            )}
            <span className="mn-hanzi" style={{
              fontSize: w.hanzi.length > 2 ? 16 : 20, lineHeight: 1.05, fontWeight: 500,
              color: seen ? accent : 'var(--mn-text-2)',
            }}>{w.hanzi}</span>
            {gloss ? (
              <span style={{
                fontSize: 13, lineHeight: 1.3, fontWeight: 500,
                color: 'var(--mn-text-2)',
                textAlign: 'center',
                maxWidth: '100%',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                wordBreak: 'break-word',
                padding: '0 2px',
              }}>{gloss}</span>
            ) : null}
          </button>
        );
      })}
      {hasMore && (
        <div
          ref={sentinelRef}
          role="status"
          aria-label={`Showing ${words.length} of ${total}`}
          style={{
            gridColumn: '1 / -1',
            padding: '12px 4px 8px',
            textAlign: 'center',
            color: 'var(--mn-text-3)',
            fontSize: 12,
          }}
        >
          Loading more… {words.length.toLocaleString()} / {total.toLocaleString()}
        </div>
      )}
    </div>
  );
}

// Small monochrome padlock for the Pro-locked HSK filter chips — matches the
// stroke line-icon system (currentColor) rather than the platform 🔒 emoji, so
// it inherits the chip's muted text colour.
function LockGlyph({ size = 10 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
         stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
         aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

// Filter sheet — HSK, lifecycle status, group/type/sort. Portaled so it escapes
// any overflow clip on the Library frame. Desktop: centered card. Mobile: bottom sheet.
function LibraryFiltersSheet({
  isDesktop, onClose,
  hsk, setHsk, status, setStatus, type, setType, sort, setSort, groupBy, setGroupBy,
  statusCounts, studiedTypes, studiedTotal, onProGate, onReset, filterActiveCount,
}) {
  const { t } = useUiLanguage();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const typeOptions = [
    { key: 'all', label: 'All types' },
    ...studiedTypes.map(t => ({ key: t, label: titleCase(t) })),
  ];

  const body = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Meanings filters')}
      onClick={e => e.stopPropagation()}
      className={`mn-card-lg${isDesktop ? '' : ' mn-sheet'}`}
      style={{
        background: 'var(--mn-surface)',
        width: '100%',
        maxWidth: isDesktop ? 420 : 640,
        margin: isDesktop ? '0 auto' : undefined,
        borderRadius: isDesktop ? 20 : undefined,
        borderTopLeftRadius: isDesktop ? 20 : 28,
        borderTopRightRadius: isDesktop ? 20 : 28,
        borderBottomLeftRadius: isDesktop ? 20 : 0,
        borderBottomRightRadius: isDesktop ? 20 : 0,
        padding: isDesktop ? '18px 20px 20px' : undefined,
        maxHeight: isDesktop ? 'min(88vh, 640px)' : undefined,
        overflowY: isDesktop ? 'auto' : undefined,
        boxShadow: 'var(--mn-shadow-3)',
      }}
    >
      <div className={isDesktop ? undefined : 'mn-sheet-chrome'}>
        {!isDesktop && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <div style={{
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: isDesktop ? 16 : 0 }}>
          <div className="mn-title-3" style={{ flex: 1 }}>{t('Filters')}</div>
          {filterActiveCount > 0 && (
            <button type="button" onClick={onReset} className="mn-caption mn-pressable"
              style={{ color: 'var(--mn-tint)', background: 'transparent', fontWeight: 600 }}>
              {t('Reset')}
            </button>
          )}
          <button type="button" onClick={onClose} aria-label={t('Close filters')}
            className="mn-sheet-close mn-pressable">✕</button>
        </div>
      </div>

      <div className={isDesktop ? undefined : 'mn-sheet-body'}>
      <FilterSection label={t('HSK level')}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {HSK_FILTERS.map(f => {
            const proLocked = typeof f.key === 'number' && isHskLevelLocked(f.key);
            const on = hsk === f.key;
            return (
              <button
                key={String(f.key)}
                type="button"
                onClick={() => proLocked ? onProGate?.(f.key) : setHsk(f.key)}
                aria-label={proLocked ? `${f.label} — unlock with Pro` : undefined}
                className="mn-pill mn-pressable"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  height: 44, minHeight: 44, boxSizing: 'border-box',
                  ...(on ? {
                    background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                    color: 'var(--mn-tint)',
                  } : proLocked ? { color: 'var(--mn-text-3)' } : {}),
                }}
              >
                {t(f.label)}
                {proLocked && <LockGlyph />}
              </button>
            );
          })}
        </div>
      </FilterSection>

      <FilterSection label={t('Status')}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {STATUS_FILTERS.map(f => {
            const on = status === f.key;
            const accent = statusFilterAccent(f.key);
            const n = f.key === 'all' ? statusCounts.all : statusCounts[f.key];
            // Keep Any + Not yet visible even at zero; hide empty lifecycle chips.
            if (f.key !== 'all' && f.key !== 'undiscovered' && n === 0 && !on) return null;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setStatus(f.key)}
                className="mn-pill mn-pressable"
                style={on ? {
                  background: `color-mix(in oklab, ${accent} 16%, transparent)`,
                  color: accent,
                } : {}}
              >
                {t(f.label)}
                <span style={{
                  fontVariantNumeric: 'tabular-nums',
                  color: on ? accent : 'var(--mn-text-3)',
                  opacity: on ? 0.85 : 1,
                }}>{n}</span>
              </button>
            );
          })}
        </div>
      </FilterSection>

      {studiedTotal > 0 && (
        <>
          <FilterSection label={t('Group by')}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {GROUP_OPTIONS.map(o => {
                const on = groupBy === o.key;
                return (
                  <button key={o.key} type="button" onClick={() => setGroupBy(o.key)}
                    className="mn-pill mn-pressable"
                    style={on ? {
                      background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                      color: 'var(--mn-tint)',
                    } : {}}>
                    {t(o.label)}
                  </button>
                );
              })}
            </div>
          </FilterSection>

          <FilterSection label={t('Word type')}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {typeOptions.map(o => {
                const on = type === o.key;
                return (
                  <button key={o.key} type="button" onClick={() => setType(o.key)}
                    className="mn-pill mn-pressable"
                    style={on ? {
                      background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                      color: 'var(--mn-tint)',
                    } : {}}>
                    {t(o.label)}
                  </button>
                );
              })}
            </div>
          </FilterSection>

          <FilterSection label={t('Sort')}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {SORT_OPTIONS.map(o => {
                const on = sort === o.key;
                return (
                  <button key={o.key} type="button" onClick={() => setSort(o.key)}
                    className="mn-pill mn-pressable"
                    style={on ? {
                      background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                      color: 'var(--mn-tint)',
                    } : {}}>
                    {t(o.label)}
                  </button>
                );
              })}
            </div>
          </FilterSection>
        </>
      )}

      <button type="button" className="mn-cta" onClick={onClose} style={{ marginTop: 8 }}>
        {t('Done')}
      </button>
      </div>
    </div>
  );

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 40,
        background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: isDesktop ? 'center' : 'flex-end',
        justifyContent: 'center',
        padding: isDesktop ? 24 : 0,
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      {body}
    </div>,
    document.querySelector('.mn-root') || document.body,
  );
}

function FilterSection({ label, children }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{label}</div>
      {children}
    </div>
  );
}

function MasteryDot({ value }) {
  const color = value < 0.05 ? 'var(--mn-text-3)'
              : value < 0.3  ? 'var(--mn-warn)'
              : value < 0.7  ? 'var(--mn-tint)'
              :                'var(--mn-success)';
  return (
    <div style={{
      width: 18, height: 18, borderRadius: 999,
      border: `2px solid ${color}`,
      background: `conic-gradient(${color} ${value * 360}deg, transparent 0)`,
      opacity: value === 0 ? 0.25 : 1,
    }} />
  );
}

function MasteryBar({ value, color, compact = false }) {
  return (
    <div className="mn-skillbar" style={{ width: compact ? 48 : 60, height: compact ? 4 : undefined }}>
      <span style={{ width: `${value * 100}%`, background: color }} />
    </div>
  );
}

// Two visually-identical chip styles live in the word card but do different
// things on tap: some PLAY the item aloud, others OPEN that word's own card.
// A trailing affordance disambiguates them — a speaker means "tap to hear", a
// chevron means "tap to open" (same chevron as the "Grow a sentence" row).
function SpeakAffordance() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true"
         style={{ marginLeft: 2, color: 'var(--mn-text-3)', flexShrink: 0 }}>
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
function OpenAffordance() {
  return (
    <svg width="7" height="12" viewBox="0 0 8 14" fill="none" aria-hidden="true"
         style={{ marginLeft: 2, color: 'var(--mn-text-3)', flexShrink: 0 }}>
      <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
// Same chevron shape/stroke as OpenAffordance, mirrored for "previous" so both
// directions of the example cycler come from one path. Inherits the button's
// colour rather than pinning text-3, since these are real controls.
function CycleChevron({ back = false }) {
  return (
    <svg width="7" height="12" viewBox="0 0 8 14" fill="none" aria-hidden="true"
         style={{ transform: back ? 'scaleX(-1)' : undefined, flexShrink: 0 }}>
      <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Shared content — used in both bottom sheet (mobile) and right pane (desktop).
// `compact`: desktop split-pane — centered column, hero plate, section bands.
// Mobile keeps a looser stacked sheet layout.
function WordDetail({
  word, srsMap, onStudyWord, onStudyGrammarWord, onBloomWord, onSelectWord,
  onMarkKnown, onCycleStatus, compact = false,
}) {
  const { t } = useUiLanguage();
  const card = srsMap?.[word.id];
  const studied = isSeen(card);
  const hasGrammar = hasWordGrammar(word.hanzi);
  // Mirrors the Characters detail sheet: the button names its outcome rather
  // than saying "Cycle status". A meaning Learned through Study is SRS-earned,
  // so the annotation cannot move it — show that instead of a no-op button.
  const meaningStatus = effectiveMeaningStatus(word.id, card);
  const learnedInStudy = meaningStatus === 'learned';
  const statusActions = onCycleStatus && (
    <div style={{
      display: 'flex', gap: 8, flexWrap: 'wrap',
      marginBottom: compact ? 0 : 4,
    }}>
      <button
        type="button"
        className="mn-pill mn-pressable"
        onClick={learnedInStudy ? undefined : onCycleStatus}
        disabled={learnedInStudy}
        title={learnedInStudy
          ? 'Earned in Study — manual marks never change this'
          : undefined}
        style={{
          flex: '1 1 auto', justifyContent: 'center',
          background: 'var(--mn-surface-2)',
          minHeight: 40,
          opacity: learnedInStudy ? 0.55 : 1,
          cursor: learnedInStudy ? 'default' : 'pointer',
        }}
      >
        {learnedInStudy ? 'Learned in Study' : meaningLearningActionLabel(meaningStatus)}
      </button>
    </div>
  );

  const metaPills = (
    <>
      <span className="mn-pill" style={compact ? { padding: '4px 10px', fontSize: 12 } : undefined}>
        {word.hsk === 0 ? t('Extra') : `HSK ${word.hsk}`}
      </span>
      {word.type && (
        <span className="mn-pill" style={compact ? { padding: '4px 10px', fontSize: 12 } : undefined}>
          {word.type}
        </span>
      )}
      {MULTI_MEANING.has(word.hanzi) && (
        <span className="mn-pill" style={compact ? { padding: '4px 10px', fontSize: 12 } : undefined}>
          {t('Multi-meaning')}
        </span>
      )}
      {SEPARABLE_VERBS.has(word.hanzi) && (
        <span className="mn-pill" style={compact ? { padding: '4px 10px', fontSize: 12 } : undefined}>
          {t('Separable')}
        </span>
      )}
      {word.topics?.slice(0, compact ? 2 : 2).map((t) => (
        <span key={t} className="mn-pill" style={compact ? { padding: '4px 10px', fontSize: 12 } : undefined}>
          {t}
        </span>
      ))}
    </>
  );

  // Spine (expanded) + accordion drawers — see wordDetailPriority.js.
  // openSection: null | drawer id | 'progress' — only one extra block open at a time
  // so dense cards don’t stack past the pane.
  const [openSection, setOpenSection] = useState(null);
  const prevWordId = useRef(word.id);
  if (prevWordId.current !== word.id) {
    prevWordId.current = word.id;
    setOpenSection(null);
  }

  const learnMore = (
    <WordDetailLearnMore
      word={word}
      srsMap={srsMap}
      onSelectWord={onSelectWord}
      compact={compact}
      openDrawer={openSection && openSection !== 'progress' ? openSection : null}
      onOpenDrawer={(id) => setOpenSection((prev) => (prev === id ? null : id))}
    />
  );

  // Ultra-compact skill strip (one row). Full labels only on demand so it
  // never burns half a viewport the way the old 6-row list did.
  const progressBlock = studied && (
    <ProgressStrip
      card={card}
      expanded={openSection === 'progress'}
      onToggle={() => setOpenSection((prev) => (prev === 'progress' ? null : 'progress'))}
      compact={compact}
    />
  );

  if (compact) {
    return (
      <div className="mn-wd">
        {/* Zone 1 — identity */}
        <header className="mn-wd-hero">
          <button
            type="button"
            onClick={() => speak(word.hanzi)}
            aria-label={`Play ${word.hanzi}`}
            className="mn-hanzi mn-wd-hanzi"
          >
            {word.hanzi}
          </button>
          <button
            type="button"
            onClick={() => speak(word.hanzi)}
            className="mn-mono mn-wd-pinyin"
          >
            <svg width={13} height={13} viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
              <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
            </svg>
            {word.pinyin}
          </button>
          <div className="mn-wd-gloss">{word.english}</div>
          <div className="mn-wd-meta">{metaPills}</div>
        </header>

        {/* Zone 2 — do something */}
        {(statusActions || onStudyWord || onStudyGrammarWord || onBloomWord || (!studied && onMarkKnown)) && (
          <div className="mn-wd-actions">
            {statusActions}
            {!studied && onMarkKnown && (
              <button
                type="button"
                className="mn-cta"
                onClick={() => onMarkKnown(word)}
              >
                {t('I know this')}
              </button>
            )}
            {onStudyWord && (
              <button
                type="button"
                className="mn-cta"
                onClick={() => onStudyWord(word)}
              >
                {t('Study this word')}
              </button>
            )}
            {hasGrammar && onStudyGrammarWord && (
              <button
                type="button"
                className="mn-wd-secondary"
                onClick={() => onStudyGrammarWord(word)}
              >
                <span className="mn-hanzi mn-wd-secondary-glyph" aria-hidden="true">语</span>
                <span className="mn-wd-secondary-label">{t('Drill this pattern')}</span>
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
                  <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
            {onBloomWord && (
              <button
                type="button"
                className="mn-wd-secondary"
                onClick={() => onBloomWord(word)}
              >
                <span className="mn-hanzi mn-wd-secondary-glyph" aria-hidden="true">长</span>
                <span className="mn-wd-secondary-label">{t('Grow a sentence')}</span>
                <svg width="8" height="14" viewBox="0 0 8 14" fill="none" aria-hidden="true">
                  <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
        )}

        {/* Zone 3 — progress (only if studied) */}
        {progressBlock}

        {/* Zone 4 — learn more (examples + full reference stack) */}
        <div className="mn-wd-body">
          {learnMore}
        </div>
      </div>
    );
  }

  // Mobile / sheet — original looser stack
  return (
    <>
      <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
        <button
          onClick={() => speak(word.hanzi)}
          aria-label={`Play ${word.hanzi}`}
          className="mn-hanzi"
          style={{
            fontSize: 80, lineHeight: 1, fontWeight: 300,
            background: 'transparent',
          }}
        >
          {word.hanzi}
        </button>
        <button
          onClick={() => speak(word.hanzi)}
          className="mn-mono"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            fontSize: 18, color: 'var(--mn-text-2)',
            marginTop: 8,
          }}
        >
          <svg width={14} height={14} viewBox="0 0 16 16" fill="none">
            <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
            <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </svg>
          {word.pinyin}
        </button>
        <div className="mn-title-3" style={{ marginTop: 4, lineHeight: 1.3 }}>
          {word.english}
        </div>
        <div style={{
          display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap',
          marginTop: 12,
        }}>
          {metaPills}
        </div>
      </div>

      {(statusActions || onStudyWord || onStudyGrammarWord || onBloomWord || (!studied && onMarkKnown)) && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
          {statusActions}
          {!studied && onMarkKnown && (
            <button type="button" className="mn-cta" onClick={() => onMarkKnown(word)}>
              {t('I know this')}
            </button>
          )}
          {onStudyWord && (
            <button className="mn-cta" onClick={() => onStudyWord(word)}>
              {t('Study this word')}
            </button>
          )}
          {hasGrammar && onStudyGrammarWord && (
            <button
              type="button"
              className="mn-wd-secondary"
              onClick={() => onStudyGrammarWord(word)}
              style={{ height: 48, borderRadius: 14, justify: '1px solid color-mix(in oklab, var(--mn-text) 12%, transparent)' }}
            >
              <span className="mn-hanzi mn-wd-secondary-glyph" aria-hidden="true">语</span>
              <span className="mn-wd-secondary-label">{t('Drill this pattern')}</span>
            </button>
          )}
          {onBloomWord && (
            <button
              className="mn-row mn-row-tap"
              style={{ width: '100%', borderRadius: 14 }}
              onClick={() => onBloomWord(word)}
            >
              <div className="mn-hanzi" style={{
                width: 30, height: 30, borderRadius: 8,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'color-mix(in oklab, var(--mn-skill-production) 18%, transparent)',
                color: 'var(--mn-skill-production)', fontSize: 16, fontWeight: 500,
              }}>长</div>
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 15, fontWeight: 500, lineHeight: 1.2 }}>{t('Grow a sentence')}</div>
                <div className="mn-caption" style={{ marginTop: 1 }}>{t('Bloom this word into a sentence')}</div>
              </div>
              <svg width="8" height="14" viewBox="0 0 8 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
                <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
        </div>
      )}

      {progressBlock}

      {learnMore}
    </>
  );
}

// Single-row skill strip. Expanded mode shows full labels; only one of
// progress / drawers can be expanded at a time (parent owns openSection).
function ProgressStrip({ card, expanded, onToggle, compact = false }) {
  const { t } = useUiLanguage();
  const skills = SKILLS.map((s) => {
    const sk = card[s.key];
    const reps = sk?.repetitions || 0;
    const mastery = Math.min(1, reps / 7);
    return { ...s, mastery, reps };
  });

  return (
    <section
      className={`mn-wd-progress${expanded ? ' is-open' : ''}`}
      aria-label={t('Your progress')}
    >
      <button
        type="button"
        className="mn-wd-progress-head mn-pressable"
        onClick={onToggle}
        aria-expanded={expanded}
      >
        <span className="mn-wd-progress-title">{t('Progress')}</span>
        {!expanded && (
          <span className="mn-wd-progress-strip" aria-hidden="true">
            {skills.map((s) => (
              <span
                key={s.key}
                className="mn-wd-progress-cell"
                title={`${s.label}: ${Math.round(s.mastery * 100)}%`}
              >
                <span className="mn-wd-progress-glyph" style={{ color: s.color }}>{s.glyph}</span>
                <span className="mn-wd-progress-track">
                  <span style={{ width: `${s.mastery * 100}%`, background: s.color }} />
                </span>
              </span>
            ))}
          </span>
        )}
        <span className="mn-wd-progress-chevron" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
      </button>
      {expanded && (
        <div className="mn-wd-progress-body">
          {skills.map((s) => (
            <div key={s.key} className="mn-wd-progress-row">
              <span className="mn-wd-progress-row-glyph" style={{ color: s.color }}>{s.glyph}</span>
              <span className="mn-wd-progress-row-label">{s.label}</span>
              <MasteryBar value={s.mastery} color={s.color} compact={compact} />
            </div>
          ))}
          <p className="mn-caption mn-wd-progress-hint">
            {t('Bars fill as you review each skill. The scheduler decides when each returns.')}
          </p>
        </div>
      )}
    </section>
  );
}

// Collapsible reference drawer — count badge + chevron; accordion (one open).
function DetailDrawer({ id, label, count, open, onToggle, compact = false, children }) {
  return (
    <section className={`mn-wd-drawer${open ? ' is-open' : ''}`} data-drawer={id}>
      <button
        type="button"
        className="mn-wd-drawer-head mn-pressable"
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="mn-wd-drawer-label">{label}</span>
        {count > 0 && (
          <span className="mn-wd-drawer-count" aria-hidden="true">{count}</span>
        )}
        <span className="mn-wd-drawer-chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="mn-wd-drawer-body" style={{ paddingTop: compact ? 4 : 6 }}>
          {children}
        </div>
      )}
    </section>
  );
}

// Reference stack: auto spine (≤3 expanded beats) + accordion drawers.
// openDrawer / onOpenDrawer are owned by WordDetail so Progress can join the
// same exclusive-expand set.
function WordDetailLearnMore({
  word, srsMap, onSelectWord, compact = false,
  openDrawer = null, onOpenDrawer,
}) {
  const hasExamples = !!(sentences[word.id] || sentences[word.hanzi] || []).length;
  const avail = useMemo(
    () => detectWordDetailSections(word, srsMap, { hasExamples }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [word.id, word.hanzi, srsMap, hasExamples],
  );
  const layout = useMemo(() => buildWordDetailLayout(avail), [avail]);

  // Keys include word.id so local UI state (show-all, cyclers, more-examples)
  // resets when the shelf selection changes.
  const k = (section) => `${word.id}:${section}`;
  const renderSection = (key) => {
    switch (key) {
      case 'examples':
        return <ExampleSentences key={k('examples')} word={word} compact={compact} />;
      case 'otherMeanings':
        return <OtherMeanings key={k('otherMeanings')} word={word} srsMap={srsMap} onSelectWord={onSelectWord} compact={compact} />;
      case 'breakdown':
        return <CharBreakdown key={k('breakdown')} word={word} srsMap={srsMap} compact={compact} />;
      case 'separable':
        return <SeparableVerbNote key={k('separable')} word={word} compact={compact} />;
      case 'grammar':
        return <GrammarPocket key={k('grammar')} word={word} compact={compact} />;
      case 'combinations':
        return <WordCombinations key={k('combinations')} word={word} onSelectWord={onSelectWord} compact={compact} />;
      case 'collocations':
        return <CollocationNotes key={k('collocations')} word={word} onSelectWord={onSelectWord} compact={compact} />;
      case 'register':
        return <RegisterNotes key={k('register')} word={word} onSelectWord={onSelectWord} compact={compact} />;
      case 'measure':
        return <MeasureWords key={k('measure')} word={word} compact={compact} />;
      case 'confusables':
        return <Confusables key={k('confusables')} word={word} compact={compact} />;
      case 'personalConfusions':
        return <PersonalConfusions key={k('personalConfusions')} word={word} srsMap={srsMap} onSelectWord={onSelectWord} compact={compact} />;
      case 'related':
        return <RelatedWords key={k('related')} word={word} srsMap={srsMap} onSelectWord={onSelectWord} compact={compact} />;
      case 'blooms':
        return <WordBlooms key={k('blooms')} word={word} compact={compact} />;
      default:
        return null;
    }
  };

  // When a drawer is open, keep only Examples on the spine so the open
  // section doesn’t fight multi-section teaching beats for vertical space.
  const spineKeys = openDrawer
    ? layout.spine.filter((key) => key === 'examples')
    : layout.spine;

  return (
    <>
      {spineKeys.map((key) => renderSection(key))}
      {layout.drawers.map((d) => (
        <DetailDrawer
          key={d.id}
          id={d.id}
          label={d.label}
          count={d.count}
          open={openDrawer === d.id}
          onToggle={() => onOpenDrawer?.(d.id)}
          compact={compact}
        >
          {d.sections.map((key) => renderSection(key))}
        </DetailDrawer>
      ))}
    </>
  );
}

// Examples — ONE sentence at a time, with a small cycler for the rest of the
// pool. The pool per meaning is growing (2 → 5+), and stacking every sentence
// as a full hanzi/pinyin/english row pushed the breakdown, measure words and
// related words far below the fold. Showing one and letting the learner step
// through keeps the section a fixed, readable height whatever the pool length.
//
// The prev/next controls live in the section-head row, not in or under the
// sentence: the row itself is the tap-to-play target, so the cycler has to be a
// clearly separate pair of buttons — and putting them in the head costs no
// extra vertical space, which matters most in the dense desktop pane.
function ExampleSentences({ word, compact = false }) {
  const { t } = useUiLanguage();
  const samples = sentences[word.id] || sentences[word.hanzi] || [];
  const [i, setI] = useState(0);

  if (!samples.length) return null;

  const n = samples.length;
  // Defensive clamp: the pool is data-driven and may shrink under a live index.
  const idx = Math.min(i, n - 1);
  const s = samples[idx];
  const gap = compact ? 12 : 18;
  // Wrap rather than clamp — with pools this short, a disabled arrow at either
  // end reads as broken far more often than wrapping surprises anyone.
  const step = (d) => setI((idx + d + n) % n);
  const navSize = compact ? 24 : 30;
  const navStyle = {
    width: navSize, height: navSize, padding: 0, borderRadius: 999,
    justifyContent: 'center', color: 'var(--mn-text-2)',
  };

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', marginBottom: compact ? 4 : undefined,
        fontSize: compact ? 12 : undefined,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
      }}>
        <span>{t('Examples')}</span>
        {n > 1 && (
          <span style={{ display: 'flex', alignItems: 'center', gap: compact ? 3 : 5 }}>
            <button
              type="button"
              className="mn-pill mn-pressable"
              onClick={() => step(-1)}
              aria-label={t('Previous example')}
              style={navStyle}
            ><CycleChevron back /></button>
            <span className="mn-mono" aria-hidden="true" style={{
              fontSize: 12, color: 'var(--mn-text-2)', minWidth: 26, textAlign: 'center',
            }}>{idx + 1}/{n}</span>
            <button
              type="button"
              className="mn-pill mn-pressable"
              onClick={() => step(1)}
              aria-label={t('Next example')}
              style={navStyle}
            ><CycleChevron /></button>
            {/* The visible counter is decorative punctuation ("2/5"); this is the
                part assistive tech reads, and announces on each step. */}
            <span className="mn-sr-only" aria-live="polite">Example {idx + 1} of {n}</span>
          </span>
        )}
      </div>
      <div className={compact ? undefined : 'mn-list'} style={{ marginBottom: gap }}>
        {/* The whole row is the play control — tap-to-hear, matching how the
            hanzi hero and the drill cards already behave (no speaker icons;
            see the drill-audio convention). Routed through speakSentence so
            connected speech uses Grok TTS rather than the Web Speech API,
            which mangles multi-word Chinese. */}
        <button
          type="button"
          className={compact ? 'mn-wd-example mn-pressable' : 'mn-row mn-row-tap mn-pressable'}
          onClick={() => speakSentence(s.zh)}
          aria-label={`Play: ${s.zh}`}
          style={compact ? undefined : {
            width: '100%', textAlign: 'left',
            flexDirection: 'column', alignItems: 'flex-start',
            gap: 4,
            cursor: 'pointer',
          }}
        >
          {/* Hanzi carry far more stroke detail than Latin text, so they need
              more size to stay legible — 15px example sentences were the
              worst offender in this pane. */}
          <div className="mn-hanzi" style={{ fontSize: compact ? 18 : 20, lineHeight: 1.4 }}>{s.zh}</div>
          <div className="mn-mono mn-caption" style={compact ? { fontSize: 12 } : undefined}>{s.py}</div>
          <div className="mn-body" style={{
            color: 'var(--mn-text-2)',
            fontSize: compact ? 13.5 : undefined,
            lineHeight: compact ? 1.4 : undefined,
          }}>{s.en}</div>
        </button>
      </div>
    </>
  );
}

// Character breakdown for multi-character words — each component character's
// meaning, so a compound's sense is recoverable from its parts (电视 = 电
// "electric" + 视 "view"). Tile border tints share the Characters/Sounds
// inventory legend (unseen / exposed / learning / trained).
function CharBreakdown({ word, srsMap, compact = false }) {
  const { t } = useUiLanguage();
  const parts = WORD_BREAKDOWN[word.hanzi];
  if (!parts || parts.length < 2 || (word.hanzi && word.hanzi.length < 2)) return null;
  const fallbackAccent = 'var(--mn-skill-writing)';
  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: fallbackAccent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {t('Character breakdown')}
        <HelpTip title={t('Character breakdown')} size={compact ? 13 : undefined}>
          Most Chinese words are built from smaller characters that each carry meaning — 电话 is literally “electric + speech” = telephone. Tile colours match the Characters map (and Sounds): grey not known, orange exposed, blue learning, green learned. Tap a character to hear it.
        </HelpTip>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 6 : 8, padding: compact ? '0 2px 10px' : '0 4px 14px' }}>
        {parts.map((p, i) => {
          const st = charStatus(p.char, srsMap);
          const inv = charToInventory(st);
          const accent = INVENTORY_ACCENT[inv] || fallbackAccent;
          const dim = inv === 'unseen';
          return (
            <button
              key={i}
              className="mn-row-tap"
              onClick={() => speak(p.char)}
              aria-label={`Play ${p.char}, ${st}`}
              title={
                st === 'learned' ? 'Learned on character map'
                  : st === 'learning' ? 'Learning'
                    : st === 'exposed' ? 'Exposed — seen but not trained'
                      : 'Not marked yet'
              }
              style={{
                display: 'flex', alignItems: 'center', gap: compact ? 6 : 8,
                padding: compact ? '5px 9px' : '8px 12px', borderRadius: compact ? 10 : 12, textAlign: 'left',
                background: dim
                  ? 'var(--mn-surface-2)'
                  : `color-mix(in oklab, ${accent} 12%, var(--mn-surface-2))`,
                border: `0.5px solid color-mix(in oklab, ${accent} ${dim ? 28 : 48}%, transparent)`,
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: compact ? 18 : 22, lineHeight: 1, fontWeight: 400 }}>{p.char}</span>
              <span className="mn-caption" style={{ color: 'var(--mn-text-2)', fontSize: compact ? 12 : undefined }}>{p.meaning}</span>
              <SpeakAffordance />
            </button>
          );
        })}
      </div>
    </>
  );
}

// Easily-confused look-alike characters — show the word's glyph beside each
// near-twin (我 vs 找) so the eye can compare. Curated confusables with pinyin only.
function confusableCharMeta(ch) {
  const ids = HANZI_TO_IDS[ch] || [];
  if (ids.length) {
    const v = VOCAB_BY_ID[ids[0]];
    if (v) {
      return {
        pinyin: v.pinyin || null,
        english: v.english ? String(v.english).split(/[,;]/)[0].trim() : null,
      };
    }
  }
  const cf = CHAR_BY_GLYPH[ch];
  if (cf) return { pinyin: cf.pinyin || null, english: cf.gloss || null };
  return { pinyin: null, english: null };
}

function Confusables({ word, compact = false }) {
  const { t } = useUiLanguage();
  const items = useMemo(() => {
    const groups = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
    const seen = new Set([...(word.hanzi || '')]);
    const out = [];
    for (const g of groups) {
      const srcMeta = confusableCharMeta(g.char);
      for (const c of g.confusables) {
        if (!c.pinyin || seen.has(c.char)) continue;
        seen.add(c.char);
        out.push({
          ...c,
          source: g.char,
          sourcePinyin: srcMeta.pinyin,
          sourceEnglish: srcMeta.english,
        });
      }
    }
    return out.slice(0, compact ? 6 : 8);
  }, [word.hanzi, compact]);

  if (!items.length) return null;
  const accent = 'var(--mn-warn)';

  const side = (hanzi, pinyin, english, aria) => (
    <button
      type="button"
      className="mn-row-tap"
      onClick={() => speak(hanzi)}
      aria-label={aria || `Play ${hanzi}`}
      style={{
        flex: 1, minWidth: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
        padding: compact ? '6px 4px' : '8px 6px',
        background: 'transparent', textAlign: 'center',
      }}
    >
      <span className="mn-hanzi" style={{ fontSize: compact ? 26 : 32, lineHeight: 1, fontWeight: 400 }}>{hanzi}</span>
      {pinyin && (
        <span className="mn-mono mn-caption mn-pinyin" style={{ color: accent, fontSize: compact ? 11 : 12 }}>{pinyin}</span>
      )}
      {english && (
        <span className="mn-caption" style={{
          maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          fontSize: compact ? 11 : 12, color: 'var(--mn-text-2)',
        }}>{english}</span>
      )}
    </button>
  );

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {t('Easily confused')}
        <HelpTip title={t('Easily confused')} size={compact ? 13 : undefined}>
          Characters that look almost identical — 我/找, 末/未 — are classic traps. Compare each pair side by side and tap either character to hear it.
        </HelpTip>
      </div>
      <div style={{
        display: 'flex', flexDirection: 'column', gap: compact ? 6 : 8,
        padding: compact ? '0 2px 10px' : '0 4px 14px',
      }}>
        {items.map((c, i) => (
          <div
            key={c.char + i}
            style={{
              display: 'flex', alignItems: 'stretch', gap: 0,
              borderRadius: compact ? 10 : 12, overflow: 'hidden',
              background: 'var(--mn-surface-2)',
              border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
            }}
          >
            {side(c.source, c.sourcePinyin, c.sourceEnglish, `Play ${c.source} (this word)`)}
            <div aria-hidden="true" style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              width: compact ? 22 : 28, flexShrink: 0,
              color: accent, opacity: 0.55, fontSize: compact ? 11 : 12, fontWeight: 600,
              borderLeft: '0.5px solid var(--mn-divider)',
              borderRight: '0.5px solid var(--mn-divider)',
            }}>
              {t('vs')}
            </div>
            {side(c.char, c.pinyin, c.english, `Play look-alike ${c.char}`)}
          </div>
        ))}
      </div>
    </>
  );
}

// Measure word(s) a noun takes — the classifier used when counting it (一 *个* 人).
// A core Chinese concept that the legacy word detail surfaced; restored here from
// the curated NOUN_MW map. First key is the most common choice. Tap to hear it.
function MeasureWords({ word, compact = false }) {
  const { t } = useUiLanguage();
  const keys = NOUN_MW[word.id] || NOUN_MW[word.hanzi];
  const mws = (keys || []).map(k => MW_DEFS[k]).filter(Boolean);
  if (!mws.length) return null;
  const accent = 'var(--mn-skill-recall)';
  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {mws.length > 1 ? 'Measure words' : 'Measure word'}
        <HelpTip title={t('Measure words')} size={compact ? 13 : undefined}>
          Chinese can't say “three books” directly — it needs a counter word between the number and the noun (三 <span className="mn-hanzi">本</span> 书). Different nouns take different counters; using the right one is what makes you sound fluent rather than textbook. Here's the one this noun takes — tap to hear it.
        </HelpTip>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 6 : 8, padding: compact ? '0 2px 10px' : '0 4px 14px' }}>
        {mws.map((mw, i) => (
          <button
            key={mw.hz + i}
            className="mn-row-tap"
            onClick={() => speak(mw.hz)}
            aria-label={`Play ${mw.hz}`}
            style={{
              display: 'flex', alignItems: 'center', gap: compact ? 8 : 10,
              padding: compact ? '5px 9px' : '8px 12px', borderRadius: compact ? 10 : 12, textAlign: 'left',
              background: 'var(--mn-surface-2)',
              border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: compact ? 18 : 22, lineHeight: 1, fontWeight: 400 }}>{mw.hz}</span>
            <span style={{ minWidth: 0 }}>
              <span className="mn-mono mn-caption" style={{ display: 'block', color: accent, fontSize: compact ? 12 : undefined }}>{mw.py}</span>
              <span className="mn-caption" style={{ display: 'block', maxWidth: compact ? 160 : 220,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                fontSize: compact ? 12 : undefined }}>
                {mw.en}{i === 0 && mws.length > 1 ? ' · usual' : ''}
              </span>
            </span>
            <SpeakAffordance />
          </button>
        ))}
      </div>
    </>
  );
}

// ── Restored legacy Meanings detail sections ─────────────────────────────────
// The old vocab modal (Use / Build / Link / Track) carried multi-meaning
// siblings, separable verbs, particle/preposition grammar, collocation notes,
// register pairs, and personal confusions. Those live again here as plain
// stacked sections — digestibility polish comes later.

// Other dictionary meanings of the same hanzi (e.g. 长 zhǎng / 长 cháng).
function OtherMeanings({ word, srsMap, onSelectWord, compact = false }) {
  const { t } = useUiLanguage();
  const siblings = useMemo(() => {
    if (!MULTI_MEANING.has(word.hanzi)) return [];
    const ids = HANZI_TO_IDS[word.hanzi] || [];
    return ids
      .filter((id) => id !== word.id)
      .map((id) => VOCAB_BY_ID[id])
      .filter(Boolean);
  }, [word.id, word.hanzi]);

  if (!siblings.length) return null;
  const accent = 'var(--mn-skill-phonetics)';
  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        Other meanings of {word.hanzi}
        <HelpTip title={t('Other meanings')} size={compact ? 13 : undefined}>
          Same characters, different sense (and often different tone). Chinese
          dictionaries list these as separate entries — learning one does not
          automatically unlock the others.
        </HelpTip>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 6 : 8, padding: compact ? '0 2px 10px' : '0 4px 14px' }}>
        {siblings.map((sib) => {
          const seen = isSeen(srsMap?.[sib.id]);
          return (
            <button
              key={sib.id}
              type="button"
              className="mn-row-tap mn-pressable"
              onClick={() => onSelectWord?.(sib)}
              style={{
                display: 'flex', alignItems: 'center', gap: compact ? 6 : 8,
                padding: compact ? '5px 9px' : '8px 12px', borderRadius: compact ? 10 : 12,
                textAlign: 'left',
                background: 'var(--mn-surface-2)',
                border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
                opacity: seen ? 1 : 0.72,
              }}
            >
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block', color: accent, fontSize: compact ? 12 : undefined }}>
                  {sib.pinyin}
                </span>
                <span className="mn-caption" style={{
                  display: 'block', maxWidth: compact ? 160 : 220,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  fontSize: compact ? 12 : undefined,
                }}>
                  {sib.english}
                  {sib.type ? ` · ${sib.type}` : ''}
                  {!seen ? ' · locked' : ''}
                </span>
              </span>
              <OpenAffordance />
            </button>
          );
        })}
      </div>
    </>
  );
}

// Separable verb (离合词): V + insert + O patterns. One example + optional more.
function SeparableVerbNote({ word, compact = false }) {
  const { t } = useUiLanguage();
  const [showMore, setShowMore] = useState(false);
  if (!SEPARABLE_VERBS.has(word.hanzi)) return null;
  const exList = SEPARABLE_EXAMPLES[word.hanzi] || [];
  const chars = [...word.hanzi];
  const verbPart = chars.length >= 2 ? chars[0] : word.hanzi;
  const objPart = chars.length >= 2 ? chars.slice(1).join('') : '';
  const accent = 'var(--mn-skill-phonetics)';
  const visible = showMore ? exList : exList.slice(0, 1);

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {t('Separable verb')}
        <HelpTip title={t('Separable verb')} size={compact ? 13 : undefined}>
          离合词 — verb-object compounds that split. Aspect markers and modifiers
          go between the verb and the object (吃了饭, 见过面), not after the whole word.
        </HelpTip>
      </div>
      <div style={{
        margin: compact ? '0 2px 10px' : '0 4px 14px',
        padding: compact ? '8px 10px' : '10px 12px',
        borderRadius: compact ? 10 : 12,
        background: `color-mix(in oklab, ${accent} 10%, var(--mn-surface-2))`,
        border: `0.5px solid color-mix(in oklab, ${accent} 36%, transparent)`,
      }}>
        {chars.length >= 2 && (
          <div className="mn-hanzi" style={{
            fontSize: compact ? 16 : 18, lineHeight: 1.3, marginBottom: 6,
            color: accent,
          }}>
            {verbPart}
            <span style={{ opacity: 0.45, margin: '0 6px', fontWeight: 400 }}>···</span>
            {objPart}
            <span className="mn-caption" style={{ marginLeft: 8, color: 'var(--mn-text-3)', fontFamily: 'inherit' }}>
              {t('V + insert + O')}
            </span>
          </div>
        )}
        {visible.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 6 : 8 }}>
            {visible.map((ex, j) => (
              <button
                key={j}
                type="button"
                className="mn-pressable"
                onClick={() => speak(ex.zh)}
                style={{
                  textAlign: 'left', background: 'transparent', padding: 0,
                }}
              >
                <div className="mn-hanzi" style={{ fontSize: compact ? 15 : 16, lineHeight: 1.35 }}>{ex.zh}</div>
                <div className="mn-mono mn-caption" style={{ fontSize: compact ? 11 : 12 }}>{ex.py}</div>
                {ex.en && (
                  <div className="mn-caption" style={{ color: 'var(--mn-text-2)', fontSize: compact ? 12 : undefined }}>{ex.en}</div>
                )}
              </button>
            ))}
          </div>
        )}
        {exList.length > 1 && (
          <button
            type="button"
            className="mn-pressable"
            onClick={() => setShowMore((v) => !v)}
            style={{
              marginTop: 6, background: 'transparent', padding: 0,
              fontSize: 12, color: accent, fontWeight: 500,
            }}
          >
            {showMore ? 'Show less' : `More examples (${exList.length - 1})`}
          </button>
        )}
        <div className="mn-caption" style={{ marginTop: compact ? 6 : 8, color: 'var(--mn-text-2)', lineHeight: 1.4 }}>
          Tip: insert 了 / 过 / a modifier between verb and object
          {verbPart && objPart ? (
            <> — e.g. <span className="mn-hanzi" style={{ fontSize: '1.05em' }}>{verbPart}了{objPart}</span></>
          ) : null}
        </div>
      </div>
    </>
  );
}

// Particle / preposition grammar pocket (function, pattern, tip, examples).
// One example by default; rest behind “More examples”.
function GrammarPocket({ word, compact = false }) {
  const { t } = useUiLanguage();
  const [showMore, setShowMore] = useState(false);
  const pg = useMemo(() => resolveWordGrammar(word.hanzi), [word.hanzi]);

  if (!pg) return null;
  const isPrep = pg.kind === 'preposition';
  const accent = isPrep ? 'var(--mn-skill-listening)' : 'var(--mn-text-2)';
  const label = isPrep ? 'Preposition' : 'Particle';
  const examples = pg.examples || [];
  const visible = showMore ? examples : examples.slice(0, 1);

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {label}
        <HelpTip title={label} size={compact ? 13 : undefined}>
          {t('How this function word patterns in a sentence — not just its dictionary gloss.')}
        </HelpTip>
      </div>
      <div style={{
        margin: compact ? '0 2px 10px' : '0 4px 14px',
        padding: compact ? '8px 10px' : '10px 12px',
        borderRadius: compact ? 10 : 12,
        background: 'var(--mn-surface-2)',
        border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
      }}>
        {pg.function && (
          <div style={{ fontSize: compact ? 13 : 14, fontWeight: 500, marginBottom: 4 }}>{pg.function}</div>
        )}
        {pg.pattern && (
          <div className="mn-mono" style={{
            display: 'inline-block',
            fontSize: compact ? 12 : 13,
            padding: '3px 8px',
            borderRadius: 8,
            background: `color-mix(in oklab, ${accent} 14%, transparent)`,
            color: accent,
            marginBottom: 6,
          }}>
            {pg.pattern}
          </div>
        )}
        {pg.tip && (
          <div className="mn-body" style={{
            color: 'var(--mn-text-2)', fontSize: compact ? 13 : undefined, lineHeight: 1.45, marginBottom: 8,
          }}>
            {annotateGrammarTip(pg.tip, pg.examples)}
          </div>
        )}
        {visible.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 6 : 8 }}>
            {visible.map((ex, j) => (
              <button
                key={j}
                type="button"
                className="mn-pressable"
                onClick={() => speakSentence(ex.zh)}
                style={{ textAlign: 'left', background: 'transparent', padding: 0 }}
              >
                <div className="mn-hanzi" style={{ fontSize: compact ? 15 : 16, lineHeight: 1.35 }}>{ex.zh}</div>
                <div className="mn-mono mn-caption" style={{ fontSize: compact ? 11 : 12 }}>{ex.py}</div>
                {ex.en && (
                  <div className="mn-caption" style={{ color: 'var(--mn-text-2)', fontSize: compact ? 12 : undefined }}>{ex.en}</div>
                )}
              </button>
            ))}
          </div>
        )}
        {examples.length > 1 && (
          <button
            type="button"
            className="mn-pressable"
            onClick={() => setShowMore((v) => !v)}
            style={{
              marginTop: 6, background: 'transparent', padding: 0,
              fontSize: 12, color: accent, fontWeight: 500,
            }}
          >
            {showMore ? 'Show less' : `More examples (${examples.length - 1})`}
          </button>
        )}
      </div>
    </>
  );
}

// HSK-graph combinations: words that start with this headword (left/lead) and
// words that end with it (right/trail). Default top 6 total; “Show all” expands.
const COMBO_PREVIEW = 6;

function WordCombinations({ word, onSelectWord, compact = false }) {
  const { t } = useUiLanguage();
  const [showAll, setShowAll] = useState(false);
  const combos = useMemo(
    () => combinationsFor(word.hanzi, { limit: 48 }),
    [word.hanzi],
  );
  const total = combos.startsWith.length + combos.endsWith.length;
  if (!total) return null;
  const accent = 'var(--mn-skill-writing)';

  // Split the preview budget evenly across the two sides when both exist.
  let starts = combos.startsWith;
  let ends = combos.endsWith;
  if (!showAll && total > COMBO_PREVIEW) {
    const half = Math.ceil(COMBO_PREVIEW / 2);
    if (starts.length && ends.length) {
      starts = starts.slice(0, half);
      ends = ends.slice(0, COMBO_PREVIEW - starts.length);
    } else if (starts.length) {
      starts = starts.slice(0, COMBO_PREVIEW);
    } else {
      ends = ends.slice(0, COMBO_PREVIEW);
    }
  }

  const chipRow = (list) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 6 : 8 }}>
      {list.map((w) => (
        <RelatedChip key={w.id} word={w} accent={accent} onSelectWord={onSelectWord} compact={compact} />
      ))}
    </div>
  );

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {t('Combinations')}
        <span className="mn-caption" style={{ color: 'var(--mn-text-3)', fontWeight: 500 }}>{total}</span>
        <HelpTip title={t('Combinations')} size={compact ? 13 : undefined}>
          Other HSK words built around this one. “Starts with” keeps {word.hanzi} on
          the left (学 → 学生); “Ends with” keeps it on the right (学 → 大学).
          Seeing the graph is how compounds stop feeling random.
        </HelpTip>
      </div>
      <div style={{ padding: compact ? '0 2px 10px' : '0 4px 14px', display: 'flex', flexDirection: 'column', gap: compact ? 8 : 10 }}>
        {starts.length > 0 && (
          <div>
            <div className="mn-caption" style={{ marginBottom: 5, color: 'var(--mn-text-2)' }}>
              Starts with {word.hanzi} <span style={{ opacity: 0.55 }}>({word.hanzi} + …)</span>
            </div>
            {chipRow(starts)}
          </div>
        )}
        {ends.length > 0 && (
          <div>
            <div className="mn-caption" style={{ marginBottom: 5, color: 'var(--mn-text-2)' }}>
              Ends with {word.hanzi} <span style={{ opacity: 0.55 }}>(… + {word.hanzi})</span>
            </div>
            {chipRow(ends)}
          </div>
        )}
        {total > COMBO_PREVIEW && (
          <button
            type="button"
            className="mn-pressable"
            onClick={() => setShowAll((v) => !v)}
            style={{
              alignSelf: 'flex-start', background: 'transparent', padding: 0,
              fontSize: 12, color: accent, fontWeight: 500,
            }}
          >
            {showAll ? 'Show less' : `Show all ${total}`}
          </button>
        )}
      </div>
    </>
  );
}

// Collocation pairs — one card at a time (same cycler pattern as Examples).
// Library shows the filled sentence (bold target); drills keep ＿＿ blanks.
function renderFilledBlank(text, blankToken, fill, accent) {
  if (!text || fill == null) return text;
  const parts = String(text).split(blankToken);
  if (parts.length < 2) return text;
  return parts.map((part, i) => (
    // eslint-disable-next-line react/no-array-index-key -- static blank split
    <span key={i}>
      {part}
      {i < parts.length - 1 && (
        <span style={{ fontWeight: 700, color: accent }}>{fill}</span>
      )}
    </span>
  ));
}

/** Bold the first vocab-gloss token that appears as a whole word in `english`. */
function renderEnglishWithGloss(english, gloss, accent) {
  if (!english) return null;
  if (!gloss) return english;
  const candidates = String(gloss)
    .split(/[,;/()]/)
    .map((s) => s.trim().replace(/^(to|a|an|the)\s+/i, '').trim())
    .filter((s) => s.length >= 2)
    .sort((a, b) => b.length - a.length);
  for (const c of candidates) {
    const escaped = c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b(${escaped})\\b`, 'i');
    const m = english.match(re);
    if (!m) continue;
    const idx = m.index;
    const len = m[0].length;
    return (
      <>
        {english.slice(0, idx)}
        <span style={{ fontWeight: 700, color: accent }}>{english.slice(idx, idx + len)}</span>
        {english.slice(idx + len)}
      </>
    );
  }
  return english;
}

function CollocationNotes({ word, onSelectWord, compact = false }) {
  const { t } = useUiLanguage();
  const pairs = useMemo(() => {
    const h = word.hanzi;
    return COLLOCATION_PAIRS.filter((p) => p.correctHanzi === h || p.foilHanzi === h);
  }, [word.hanzi]);
  const [i, setI] = useState(0);
  const prevHanzi = useRef(word.hanzi);
  if (prevHanzi.current !== word.hanzi) {
    prevHanzi.current = word.hanzi;
    setI(0);
  }
  if (!pairs.length) return null;
  const accent = 'var(--mn-skill-production)';
  const n = pairs.length;
  const idx = Math.min(i, n - 1);
  const p = pairs[idx];
  const step = (d) => setI((idx + d + n) % n);
  const navSize = compact ? 24 : 30;
  const navStyle = {
    width: navSize, height: navSize, padding: 0, borderRadius: 999,
    justifyContent: 'center', color: 'var(--mn-text-2)',
  };

  const resolve = (hanzi) => {
    const ids = HANZI_TO_IDS[hanzi];
    if (ids?.length) return VOCAB_BY_ID[ids[0]] || null;
    return null;
  };
  const isCorrect = p.correctHanzi === word.hanzi;
  const otherHanzi = isCorrect ? p.foilHanzi : p.correctHanzi;
  const other = resolve(otherHanzi);
  const correctVocab = resolve(p.correctHanzi);
  const fillPy = correctVocab?.pinyin || p.correctHanzi;

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {t('Collocations')}
          <HelpTip title={t('Collocations')} size={compact ? 13 : undefined}>
            Near-synonyms that are not interchangeable. The bold word is the one that
            fits; the note is the rule of thumb.
          </HelpTip>
        </span>
        {n > 1 && (
          <span style={{ display: 'flex', alignItems: 'center', gap: compact ? 3 : 5 }}>
            <button type="button" className="mn-pill mn-pressable" onClick={() => step(-1)}
              aria-label={t('Previous collocation')} style={navStyle}><CycleChevron back /></button>
            <span className="mn-mono" aria-hidden="true" style={{
              fontSize: 12, color: 'var(--mn-text-2)', minWidth: 26, textAlign: 'center',
            }}>{idx + 1}/{n}</span>
            <button type="button" className="mn-pill mn-pressable" onClick={() => step(1)}
              aria-label={t('Next collocation')} style={navStyle}><CycleChevron /></button>
          </span>
        )}
      </div>
      <div style={{ padding: compact ? '0 2px 10px' : '0 4px 14px' }}>
        <div style={{
          padding: compact ? '8px 10px' : '10px 12px',
          borderRadius: compact ? 10 : 12,
          background: 'var(--mn-surface-2)',
          border: `0.5px solid color-mix(in oklab, ${accent} 28%, transparent)`,
        }}>
          <div className="mn-hanzi" style={{ fontSize: compact ? 15 : 16, lineHeight: 1.4 }}>
            {renderFilledBlank(p.sentence, '＿＿', p.correctHanzi, accent)}
          </div>
          {p.pinyin && (
            <div className="mn-mono mn-caption" style={{ fontSize: compact ? 11 : 12 }}>
              {renderFilledBlank(p.pinyin, '___', fillPy, accent)}
            </div>
          )}
          {p.english && (
            <div className="mn-caption" style={{ color: 'var(--mn-text-2)', marginTop: 2 }}>
              {renderEnglishWithGloss(p.english, correctVocab?.english, accent)}
            </div>
          )}
          <div className="mn-body" style={{
            marginTop: 6, fontSize: compact ? 13 : 13.5, lineHeight: 1.45, color: 'var(--mn-text)',
          }}>
            {p.note}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' }}>
            <span className="mn-pill" style={{ fontSize: 11, padding: '3px 8px' }}>
              fits: {p.correctHanzi}
            </span>
            {other && (
              <button
                type="button"
                className="mn-pill mn-pressable"
                onClick={() => onSelectWord?.(other)}
                style={{ fontSize: 11, padding: '3px 8px' }}
              >
                vs {other.hanzi} {other.pinyin}
              </button>
            )}
            {!other && otherHanzi && (
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>vs {otherHanzi}</span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}

// Register / near-synonym usage pairs — one scenario at a time.
function RegisterNotes({ word, onSelectWord, compact = false }) {
  const { t } = useUiLanguage();
  const items = useMemo(() => {
    const h = word.hanzi;
    return REGISTER_PAIRS.filter(
      (p) => p.anchorHanzi === h || (p.options || []).includes(h) || p.correctHanzi === h,
    );
  }, [word.hanzi]);
  const [i, setI] = useState(0);
  const prevHanzi = useRef(word.hanzi);
  if (prevHanzi.current !== word.hanzi) {
    prevHanzi.current = word.hanzi;
    setI(0);
  }
  if (!items.length) return null;
  const accent = 'var(--mn-skill-recall)';
  const n = items.length;
  const idx = Math.min(i, n - 1);
  const p = items[idx];
  const step = (d) => setI((idx + d + n) % n);
  const navSize = compact ? 24 : 30;
  const navStyle = {
    width: navSize, height: navSize, padding: 0, borderRadius: 999,
    justifyContent: 'center', color: 'var(--mn-text-2)',
  };

  const resolve = (hanzi) => {
    const ids = HANZI_TO_IDS[hanzi];
    if (ids?.length) return VOCAB_BY_ID[ids[0]] || null;
    return null;
  };

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          Register &amp; usage
          <HelpTip title={t('Register & usage')} size={compact ? 13 : undefined}>
            Dictionary synonyms that are not free substitutes — politeness, counting,
            ability vs permission, question vs statement “or”, and similar traps.
          </HelpTip>
        </span>
        {n > 1 && (
          <span style={{ display: 'flex', alignItems: 'center', gap: compact ? 3 : 5 }}>
            <button type="button" className="mn-pill mn-pressable" onClick={() => step(-1)}
              aria-label={t('Previous register note')} style={navStyle}><CycleChevron back /></button>
            <span className="mn-mono" aria-hidden="true" style={{
              fontSize: 12, color: 'var(--mn-text-2)', minWidth: 26, textAlign: 'center',
            }}>{idx + 1}/{n}</span>
            <button type="button" className="mn-pill mn-pressable" onClick={() => step(1)}
              aria-label={t('Next register note')} style={navStyle}><CycleChevron /></button>
          </span>
        )}
      </div>
      <div style={{ padding: compact ? '0 2px 10px' : '0 4px 14px' }}>
        <div style={{
          padding: compact ? '8px 10px' : '10px 12px',
          borderRadius: compact ? 10 : 12,
          background: 'var(--mn-surface-2)',
          border: `0.5px solid color-mix(in oklab, ${accent} 28%, transparent)`,
        }}>
          <div className="mn-hanzi" style={{ fontSize: compact ? 15 : 16, lineHeight: 1.4 }}>
            {p.context}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {(p.options || []).map((opt) => {
              const v = resolve(opt);
              const win = opt === p.correctHanzi;
              return (
                <button
                  key={opt}
                  type="button"
                  className="mn-pill mn-pressable"
                  onClick={() => v && onSelectWord?.(v)}
                  style={{
                    fontSize: 12,
                    padding: '4px 10px',
                    border: win
                      ? `0.5px solid color-mix(in oklab, ${accent} 55%, transparent)`
                      : undefined,
                    background: win
                      ? `color-mix(in oklab, ${accent} 16%, transparent)`
                      : undefined,
                  }}
                >
                  {opt}{win ? ' ✓' : ''}
                </button>
              );
            })}
          </div>
          {p.note && (
            <div className="mn-body" style={{
              marginTop: 6, fontSize: compact ? 13 : 13.5, lineHeight: 1.45, color: 'var(--mn-text)',
            }}>
              {p.note}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// Personal confusion hotspots from this word's srsMap.confusedWith (and reverse).
function PersonalConfusions({ word, srsMap, onSelectWord, compact = false }) {
  const { t } = useUiLanguage();
  const items = useMemo(() => {
    if (!srsMap) return [];
    const counts = new Map();
    const bump = (id, n) => {
      if (!id || id === word.id || !(n > 0)) return;
      counts.set(id, (counts.get(id) || 0) + n);
    };
    const own = srsMap[word.id]?.confusedWith;
    if (own) {
      for (const [otherId, n] of Object.entries(own)) bump(otherId, n);
    }
    for (const [id, entry] of Object.entries(srsMap)) {
      if (id === word.id) continue;
      const n = entry?.confusedWith?.[word.id];
      if (n > 0) bump(id, n);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id, count]) => {
        const v = VOCAB_BY_ID[id];
        return v ? { word: v, count } : null;
      })
      .filter(Boolean);
  }, [word.id, srsMap]);

  if (!items.length) return null;
  const accent = 'var(--mn-danger)';
  const gloss = (english) => (english ? String(english).split(/[,;]/)[0].trim() : '');

  const side = (w, aria, { openable } = {}) => (
    <button
      type="button"
      className="mn-row-tap mn-pressable"
      onClick={() => (openable ? onSelectWord?.(w) : speak(w.hanzi))}
      aria-label={aria}
      style={{
        flex: 1, minWidth: 0,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
        padding: compact ? '6px 4px' : '8px 6px',
        background: 'transparent', textAlign: 'center',
      }}
    >
      <span className="mn-hanzi" style={{ fontSize: compact ? 26 : 32, lineHeight: 1, fontWeight: 400 }}>{w.hanzi}</span>
      <span className="mn-mono mn-caption mn-pinyin" style={{ color: accent, fontSize: compact ? 11 : 12 }}>{w.pinyin}</span>
      <span className="mn-caption" style={{
        maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        fontSize: compact ? 11 : 12, color: 'var(--mn-text-2)',
      }}>{gloss(w.english)}</span>
    </button>
  );

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {t('Often mixed up')}
        <HelpTip title={t('Often mixed up')} size={compact ? 13 : undefined}>
          Words you have actually confused with this one in drills — your personal
          trap list, not the curated look-alikes above. Tap the other word to open it.
        </HelpTip>
      </div>
      <div style={{
        display: 'flex', flexDirection: 'column', gap: compact ? 6 : 8,
        padding: compact ? '0 2px 10px' : '0 4px 14px',
      }}>
        {items.map(({ word: w, count }) => (
          <div
            key={w.id}
            style={{
              display: 'flex', alignItems: 'stretch',
              borderRadius: compact ? 10 : 12, overflow: 'hidden',
              background: `color-mix(in oklab, ${accent} 10%, var(--mn-surface-2))`,
              border: `0.5px solid color-mix(in oklab, ${accent} 36%, transparent)`,
            }}
          >
            {side(word, `This word ${word.hanzi}`)}
            <div aria-hidden="true" style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              width: compact ? 28 : 36, flexShrink: 0, gap: 2,
              color: accent, opacity: 0.75, fontSize: compact ? 10 : 11, fontWeight: 600,
              borderLeft: '0.5px solid var(--mn-divider)',
              borderRight: '0.5px solid var(--mn-divider)',
            }}>
              <span>{t('vs')}</span>
              <span className="mn-mono" style={{ opacity: 0.85 }}>{count}×</span>
            </div>
            {side(w, `Open ${w.hanzi}`, { openable: true })}
          </div>
        ))}
      </div>
    </>
  );
}

// Related words — opposites (antonyms), variant forms (synonyms) and lexical
// families. The data lives in vocabData's hand-curated maps; this surfaces it as
// the Library's reference content. Every chip is tappable and swaps the detail
// to that word (desktop pane re-selects, mobile sheet re-renders in place).
function RelatedChip({ word, accent, onSelectWord, compact = false }) {
  return (
    <button
      className="mn-row-tap mn-pressable"
      onClick={() => onSelectWord?.(word)}
      style={{
        display: 'flex', alignItems: 'center', gap: compact ? 6 : 8,
        padding: compact ? '5px 9px' : '8px 12px', borderRadius: compact ? 10 : 12, textAlign: 'left',
        background: 'var(--mn-surface-2)',
        border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
      }}
    >
      <span className="mn-hanzi" style={{ fontSize: compact ? 18 : 22, lineHeight: 1, fontWeight: 400 }}>{word.hanzi}</span>
      <span style={{ minWidth: 0 }}>
        <span className="mn-mono mn-caption" style={{ display: 'block', color: accent, fontSize: compact ? 12 : undefined }}>{word.pinyin}</span>
        <span className="mn-caption" style={{ display: 'block', maxWidth: compact ? 100 : 132,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          fontSize: compact ? 12 : undefined }}>{word.english}</span>
      </span>
      <OpenAffordance />
    </button>
  );
}

function RelatedGroup({ label, accent, words, onSelectWord, help, compact = false }) {
  if (!words.length) return null;
  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', color: accent, display: 'flex', alignItems: 'center', gap: 5,
        fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>
        {label}
        {help && <HelpTip title={label} size={compact ? 13 : undefined}>{help}</HelpTip>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? 6 : 8, padding: compact ? '0 2px 10px' : '0 4px 14px' }}>
        {words.map(w => (
          <RelatedChip key={w.id} word={w} accent={accent} onSelectWord={onSelectWord} compact={compact} />
        ))}
      </div>
    </>
  );
}

function RelatedWords({ word, srsMap, onSelectWord, compact = false }) {
  const { t } = useUiLanguage();
  const related = useMemo(() => {
    const resolve = ids => (ids || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
    const antonyms = resolve(ANTONYM_MAP.get(word.id));
    const synonyms = resolve(SYNONYM_MAP.get(word.id));
    // Flatten family members (dedup, exclude self and anything already shown as
    // a synonym/antonym so a word never appears twice).
    const shown = new Set([word.id, ...antonyms.map(w => w.id), ...synonyms.map(w => w.id)]);
    const family = [];
    for (const fam of (FAMILY_MAP.get(word.id) || [])) {
      for (const id of fam.members) {
        if (shown.has(id)) continue;
        const v = VOCAB_BY_ID[id];
        if (v) { family.push(v); shown.add(id); }
      }
    }
    return { antonyms, synonyms, family };
  }, [word.id]);

  if (!related.antonyms.length && !related.synonyms.length && !related.family.length) return null;

  return (
    <>
      <RelatedGroup label={t('Opposite')} accent="var(--mn-danger)" words={related.antonyms} onSelectWord={onSelectWord} compact={compact} />
      <RelatedGroup label={t('Also written as')} accent="var(--mn-tint)" words={related.synonyms} onSelectWord={onSelectWord} compact={compact} />
      <RelatedGroup label={t('Word family')} accent="var(--mn-skill-reading)" words={related.family} onSelectWord={onSelectWord} compact={compact}
        help="Words that share a character with this one — like 学 in 学生 (student), 学校 (school) and 学习 (to study). Learning them together turns one character you know into a cluster of words you can guess, which is how Chinese vocabulary compounds fast." />
    </>
  );
}

// Saved Sentence Bloom sessions for this word — the personalised sentences the
// learner grew. Collapsed to the final (deepest) sentence; tap to expand the
// whole progression and re-hear any level, or remove a bloom.
function WordBlooms({ word, compact = false }) {
  const { t } = useUiLanguage();
  const [list, setList] = useState(() => bloomsForWord(word.id));
  const [openTs, setOpenTs] = useState(null);

  useEffect(() => { setList(bloomsForWord(word.id)); setOpenTs(null); }, [word.id]);

  if (!list.length) return null;

  const remove = (ts) => {
    deleteBloom(word.id, ts);
    setList(bloomsForWord(word.id));
    if (openTs === ts) setOpenTs(null);
  };

  return (
    <>
      <div className="mn-section-head" style={{
        padding: '0 2px', fontSize: compact ? 12 : undefined, marginBottom: compact ? 4 : undefined,
      }}>{t('Your sentence blooms')}</div>
      <div className="mn-list" style={{ marginBottom: compact ? 12 : 18 }}>
        {list.map(b => {
          const last = b.steps[b.steps.length - 1];
          const open = openTs === b.ts;
          return (
            <div key={b.ts} className="mn-row" style={{
              flexDirection: 'column', alignItems: 'stretch',
              gap: compact ? 6 : 8, padding: compact ? '8px 10px' : undefined,
            }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: compact ? 8 : 10 }}>
                <button
                  onClick={() => setOpenTs(open ? null : b.ts)}
                  style={{ flex: 1, textAlign: 'left', background: 'transparent', minWidth: 0 }}
                >
                  <div className="mn-hanzi" style={{ fontSize: compact ? 14 : 16, lineHeight: 1.4 }}>{last.hanzi}</div>
                  <div className="mn-caption" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, fontSize: compact ? 12 : undefined }}>
                    <span>{b.steps.length} levels</span>
                    <span style={{ opacity: 0.5 }}>{open ? '▾' : '▸'}</span>
                  </div>
                </button>
                <button
                  onClick={() => speak(last.hanzi)}
                  className="mn-pill"
                  aria-label={t('Play sentence')}
                  style={{ height: compact ? 28 : 30, minWidth: compact ? 28 : 30 }}
                >🔊</button>
              </div>

              {open && (
                <div style={{
                  display: 'flex', flexDirection: 'column', gap: 10,
                  paddingTop: 8, borderTop: '0.5px solid var(--mn-divider)',
                }}>
                  {b.steps.map((s, i) => {
                    const sp = splitAdded(s.hanzi, s.added);
                    return (
                      <button key={i} onClick={() => speak(s.hanzi)}
                              style={{ textAlign: 'left', background: 'transparent' }}>
                        <div className="mn-hanzi" style={{ fontSize: 15, lineHeight: 1.5 }}>
                          {sp.before}
                          <span style={{ color: 'var(--mn-skill-production)' }}>{sp.mid}</span>
                          {sp.after}
                        </div>
                        {s.pinyin && <div className="mn-mono mn-caption" style={{ marginTop: 1 }}>{s.pinyin}</div>}
                        {s.english && <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{s.english}</div>}
                      </button>
                    );
                  })}
                  <button
                    onClick={() => remove(b.ts)}
                    style={{ alignSelf: 'flex-start', color: 'var(--mn-danger)', background: 'transparent', fontSize: 12, marginTop: 2 }}
                  >{t('Remove')}</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function WordSheet({
  word, srsMap, onClose, onStudyWord, onStudyGrammarWord, onBloomWord,
  onSelectWord, onMarkKnown, onCycleStatus,
}) {
  const { t } = useUiLanguage();
  // Portal to <body>: the screen content lives inside .mn-scroll-inner, which
  // carries a transform from the page-transition animation. A transformed
  // ancestor becomes the containing block for position:fixed descendants, so
  // an inline overlay would be trapped inside the (short) content box instead
  // of covering the viewport — leaving the sheet stranded near the top with a
  // black gap above the tab bar. Rendering into <body> escapes that subtree.
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex', alignItems: 'flex-end', zIndex: 20,
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg mn-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={t('Word detail')}
        style={{
          maxWidth: 640, margin: '0 auto',
          borderTopLeftRadius: 28, borderTopRightRadius: 28,
          borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
        }}
      >
        <div className="mn-sheet-chrome" style={{ position: 'relative' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 2 }}>
            <div style={{
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          </div>
          <button
            type="button"
            className="mn-sheet-close mn-pressable"
            onClick={onClose}
            aria-label={t('Close')}
            style={{ position: 'absolute', right: 16, top: 8 }}
          >
            ✕
          </button>
        </div>
        <div className="mn-sheet-body">
          <WordDetail
            word={word}
            srsMap={srsMap}
            onStudyWord={onStudyWord ? (w) => { onClose?.(); onStudyWord(w); } : undefined}
            onStudyGrammarWord={onStudyGrammarWord ? (w) => { onClose?.(); onStudyGrammarWord(w); } : undefined}
            onBloomWord={onBloomWord ? (w) => { onClose?.(); onBloomWord(w); } : undefined}
            onSelectWord={onSelectWord}
            onMarkKnown={onMarkKnown}
            onCycleStatus={onCycleStatus}
          />
        </div>
      </div>
    </div>,
    // Mount inside .mn-root (not document.body) so the design-token CSS
    // variables defined there still cascade in; .mn-root carries no transform,
    // so the fixed overlay's containing block is the viewport.
    document.querySelector('.mn-root') || document.body
  );
}
