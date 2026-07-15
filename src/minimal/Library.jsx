import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import vocabAll from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import { SKILLS, isStudied, isWordMastered, isWordForgotten, everStudied } from './data.js';
import { isHskLevelLocked } from './plan.js';
import { bloomsForWord, deleteBloom, splitAdded } from '../utils/blooms.js';
import { ANTONYM_MAP, SYNONYM_MAP, FAMILY_MAP, VOCAB_BY_ID } from '../constants/vocabData.js';
import { NOUN_MW, MW_DEFS } from '../constants/measureWords.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { getConfusablesForWord } from '../constants/confusables.js';
import CONFUSABLE_TIPS from '../constants/confusable-tips.json';
import { speak } from './audio.js';
import { foldPinyin } from './pinyinTone.js';
import HelpTip from './HelpTip.jsx';
import { useListNav } from './keyboard/useListNav.js';
import SoundMap from './SoundMap.jsx';

// "How to tell them apart" tip for a confusable pair. The tips file is keyed by
// the two characters joined with "|" in sorted (code-point) order, so build that
// key regardless of argument order. Returns the { tip, contrast, etymology }
// object, or null when the pair has no curated tip.
function tipForPair(a, b) {
  if (!a || !b) return null;
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  return CONFUSABLE_TIPS[key] || null;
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

// The Library lists every meaning the learner has seen (discovered). The status
// chips mutually-exclusively partition that set by lifecycle state — Seen,
// Learning, To refresh, Mastered (the same four funnel stages Progress shows) —
// so each lands in exactly one. The last chip, Mixed-up, is a cross-cutting
// confusion signal (orthogonal to the funnel), so it isn't part of the partition.
// The 'new' key is kept as the internal id for the first stage (Seen).
const STATUS_FILTERS = [
  { key: 'all',      label: 'Any' },
  { key: 'new',      label: 'Seen' },
  { key: 'learning', label: 'Learning' },
  { key: 'refresh',  label: 'To refresh' },
  { key: 'mastered', label: 'Mastered' },
  { key: 'confused', label: 'Mixed-up' },
];

// Sort modes for the list. 'default' keeps the natural (frequency) vocab order.
const SORT_OPTIONS = [
  { key: 'default', label: 'Default' },
  { key: 'recent',  label: 'Recently studied' },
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
  { key: 'hsk',    label: 'HSK level' },
  { key: 'status', label: 'Status' },
  { key: 'none',   label: 'None' },
];

// Which lifecycle stage a seen word sits in — the mutually-exclusive partition
// the status chips and the Status grouping share. Mirrors the chip predicates in
// allMatches: mastered ⟂ refresh ⟂ learning ⟂ new (Seen). Order of checks
// matters (mastered wins, then the everStudied split).
function statusOf(card) {
  if (isWordMastered(card)) return 'mastered';
  if (everStudied(card)) return isStudied(card) ? 'learning' : 'refresh';
  return 'new';
}

// Section metadata per grouping mode — label, accent, and display order. Status
// leads with the most actionable stage (To refresh) and ends on Mastered, so the
// words wanting attention sit at the top of the shelf.
const STATUS_GROUPS = [
  { key: 'refresh',  label: 'To refresh', accent: 'var(--mn-warn)' },
  { key: 'learning', label: 'Learning',   accent: 'var(--mn-tint)' },
  { key: 'new',      label: 'Seen',       accent: 'var(--mn-text-3)' },
  { key: 'mastered', label: 'Mastered',   accent: 'var(--mn-success)' },
];

// Title-case a raw word type ("measure word" → "Measure word") for the dropdown.
const titleCase = s => s.charAt(0).toUpperCase() + s.slice(1);

// The Library lists every word you've actually drilled — "seen", not "passed".
// A word counts the moment it's the focus of a graded drill card (ANY grade,
// including Again/Hard), which stamps lastSeen on that skill track. We gate on
// lastSeen rather than repetitions on purpose: repetitions only climbs on a
// correct Good/Easy answer, so gating on it would hide hard words you've drilled
// repeatedly but not yet got right — exactly the ones worth seeing on the shelf.
// (repetitions still drives the Weak/Strong split below, and the global studied
// count / drill-unlock ladder elsewhere keep their stricter "passed" meaning.)
function isSeen(card) {
  return !!card && SKILLS.some(s => (card[s.key]?.lastSeen || 0) > 0);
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


export default function Library({ snapshot, isDesktop, preselect, onConsumePreselect, onStudyWord, onBloomWord, onProGate, onToneGym, pendingSounds = false, onConsumeSounds, overlayOpen = false }) {
  const [q, setQ] = useState('');
  const [hsk, setHsk] = useState('all');
  const [status, setStatus] = useState('all');
  const [type, setType] = useState('all');
  const [sort, setSort] = useState('default');
  // How the list is broken into sections, and which section keys are folded away.
  const [groupBy, setGroupBy] = useState('hsk');
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selected, setSelected] = useState(null);
  // Measured height of the pinned controls bar, fed to CSS so mobile sticky group
  // headers park just BELOW it instead of hiding behind it (desktop ignores this —
  // its headers stick inside the list pane at top:0).
  const controlsRef = useRef(null);
  const [controlsH, setControlsH] = useState(0);
  // 'words' (the vocabulary shelf) | 'sounds' (the Sound Map). The Library is the
  // record of everything known — words and sounds — so both live under one screen,
  // toggled by a segmented control in the header.
  const [view, setView] = useState('words');
  const listRef = useRef(null);

  // When a word is pushed in from the command palette, select it then consume.
  // Clear every filter so the incoming word is guaranteed visible.
  useEffect(() => {
    if (preselect) {
      setView('words');
      setSelected(preselect);
      setHsk('all');
      setStatus('all');
      setType('all');
      setSort('default');
      setCollapsed(new Set()); // expand every section so the incoming word is visible
      setQ('');
      onConsumePreselect?.();
    }
  }, [preselect, onConsumePreselect]);

  // Track the pinned controls' height (mobile only) so the sticky group headers
  // can offset beneath it. ResizeObserver keeps it correct as the filter pills
  // wrap/unwrap across widths. No-op on desktop where the CSS offset is 0.
  useEffect(() => {
    const el = controlsRef.current;
    if (!el || isDesktop || view !== 'words') { setControlsH(0); return undefined; }
    const measure = () => setControlsH(el.offsetHeight || 0);
    measure();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [isDesktop, view]);

  // Command-palette "Sound Map" action / a deep-link lands here with a pending
  // flag — flip to the sounds view once, then consume (mirrors the preselect flow).
  useEffect(() => {
    if (pendingSounds) {
      setView('sounds');
      onConsumeSounds?.();
    }
  }, [pendingSounds, onConsumeSounds]);

  const srsMap = snapshot.srsMap || {};
  const studiedTotal = useMemo(
    () => vocab.reduce((n, w) => n + (isSeen(srsMap[w.id]) ? 1 : 0), 0),
    [srsMap],
  );
  // Word types present among studied words — the dropdown only offers types the
  // learner can actually see, so it never lists an option that filters to zero.
  const studiedTypes = useMemo(() => {
    const set = new Set();
    for (const w of vocab) {
      if (w.type && isSeen(srsMap[w.id])) set.add(w.type);
    }
    return [...set].sort();
  }, [srsMap]);
  // Words the learner has personally mixed up (both directions of every trap
  // pair), with per-word confusion totals for most-confused-first ordering.
  const confused = useMemo(() => computeConfusedIds(srsMap), [srsMap]);
  const LIST_CAP = 400;
  const allMatches = useMemo(() => {
    const out = vocab.filter(w => {
      // The Library is a record of what you've drilled — only words you've seen
      // in a drill ever appear, never the untouched remainder of the dictionary.
      if (!isSeen(srsMap[w.id])) return false;
      // Paywall: free users can't browse HSK levels reserved for Pro. No-op when
      // the paywall is dormant (the default) — every level stays browsable.
      if (isHskLevelLocked(w.hsk)) return false;
      if (hsk !== 'all' && w.hsk !== hsk) return false;
      if (type !== 'all' && w.type !== type) return false;
      // Lifecycle status chips mutually-exclusively subset the seen words — a
      // word is in exactly one of New / Learning / To refresh / Mastered. An
      // empty result is fine and handled by the empty state below.
      const card = srsMap[w.id];
      if (status === 'new'      && everStudied(card)) return false;
      if (status === 'learning' && !(everStudied(card) && isStudied(card) && !isWordMastered(card))) return false;
      if (status === 'refresh'  && !isWordForgotten(card)) return false;
      if (status === 'mastered' && !isWordMastered(card)) return false;
      // Mixed-up: a cross-cutting confusion subset (the words in a personal
      // confusion pair), orthogonal to the lifecycle partition above.
      if (status === 'confused' && !confused.ids.has(w.id)) return false;
      return matches(w, q);
    });
    // The status chips now subset rather than re-order, so they no longer drive
    // ordering. Only an explicit sort choice changes the order; Mixed-up still
    // defaults to most-confused-first when no sort is chosen.
    const effectiveSort = sort !== 'default' ? sort
                        : status === 'confused' ? 'confused'
                        : 'default';
    if (effectiveSort !== 'default') {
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
    }
    return out;
  }, [q, hsk, status, type, sort, srsMap, confused]);
  // Cap the rendered rows for perf, but surface the true match count in the
  // header so it never contradicts the "2,482 words" subtitle above.
  const filtered = useMemo(() => allMatches.slice(0, LIST_CAP), [allMatches]);
  const truncated = allMatches.length > filtered.length;

  // Per-status tallies for the chip labels — computed over the seen set passing
  // every OTHER filter (HSK, type, search) but NOT the status chip itself, so
  // each chip shows how many words it would surface. Makes an empty stage obvious
  // before it's tapped and gives the funnel a legible shape at a glance.
  const statusCounts = useMemo(() => {
    const c = { all: 0, new: 0, learning: 0, refresh: 0, mastered: 0, confused: 0 };
    for (const w of vocab) {
      const card = srsMap[w.id];
      if (!isSeen(card)) continue;
      if (isHskLevelLocked(w.hsk)) continue;
      if (hsk !== 'all' && w.hsk !== hsk) continue;
      if (type !== 'all' && w.type !== type) continue;
      if (!matches(w, q)) continue;
      c.all += 1;
      c[statusOf(card)] += 1;
      if (confused.ids.has(w.id)) c.confused += 1;
    }
    return c;
  }, [hsk, type, q, srsMap, confused]);

  // Break the (already sorted, capped) matches into collapsible sections. HSK and
  // Status each partition the list; None is a single unheaded flat list that just
  // follows the Sort order. Empty buckets are dropped so no stray "0" header shows.
  const sections = useMemo(() => {
    if (groupBy === 'none' || filtered.length === 0) {
      return [{ key: '__all', label: null, rows: filtered }];
    }
    if (groupBy === 'status') {
      const buckets = { refresh: [], learning: [], new: [], mastered: [] };
      for (const w of filtered) buckets[statusOf(srsMap[w.id])].push(w);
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
  }, [filtered, groupBy, srsMap]);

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

  // On desktop, default-select the first visible row so the right pane isn't empty
  const detailWord = isDesktop ? (selected || visibleRows[0] || null) : selected;

  // Arrow-key row navigation (desktop) via the shared list-nav hook — ↑↓ / j k /
  // Home / End move the selection; it stands down while a modal overlay sits on
  // top of the Library (overlayOpen) so arrows never drive the hidden list, and
  // ignores keys while the search input is focused (the hook's text-field guard).
  const navIndex = Math.max(0, visibleRows.findIndex(w => w.id === detailWord?.id));
  useListNav({
    items: visibleRows,
    index: navIndex,
    setIndex: (i) => setSelected(visibleRows[i]),
    enabled: isDesktop && !overlayOpen && visibleRows.length > 0,
    getRowEl: (w) => listRef.current?.querySelector(`[data-row-id="${w.id.replace(/"/g, '\\"')}"]`),
  });

  return (
    <div className="mn-enter" style={{ '--mn-lib-controls-h': controlsH ? `${controlsH}px` : '0px' }}>
      <div style={{ padding: isDesktop ? '4px 0 4px' : '12px 20px 4px' }}>
        <div className="mn-display" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          Library
          <HelpTip title="Library" size={17}>
            Every meaning you've seen in a drill, searchable any time — including ones you haven't got right yet, so they're easy to come back to. Each one opens a deep card — pronunciation, example sentences, a character-by-character breakdown, and easily-confused look-alikes — so you can understand a meaning, not just memorise it. Tap any entry to study again or grow it into a sentence.
          </HelpTip>
        </div>
        <div className="mn-caption" style={{ marginTop: 4 }}>
          {view === 'sounds'
            ? 'Your pronunciation progress across tones, consonants and pairs'
            : studiedTotal === 0
              ? 'Meanings you see in drills will collect here'
              : `${studiedTotal.toLocaleString()} ${studiedTotal === 1 ? 'meaning' : 'meanings'} seen across HSK 1–3`}
        </div>
      </div>

      {/* Words | Sounds — the Library holds everything known: vocabulary AND the
          phonetic inventory. A segmented control (built from the pill idiom) flips
          between the two; the sounds view hides search/filters and shows the map. */}
      <div style={{ padding: isDesktop ? '10px 0 0' : '10px 20px 0' }}>
        <div style={{
          display: 'inline-flex', gap: 2, padding: 2, borderRadius: 999,
          background: 'var(--mn-surface-2)',
        }}>
          {[{ key: 'words', label: 'Words' }, { key: 'sounds', label: 'Sounds' }].map(seg => {
            const on = view === seg.key;
            return (
              <button
                key={seg.key}
                onClick={() => setView(seg.key)}
                aria-pressed={on}
                className="mn-pressable"
                style={{
                  padding: '6px 16px', borderRadius: 999, fontSize: 13, fontWeight: 600,
                  background: on ? 'var(--mn-surface)' : 'transparent',
                  color: on ? 'var(--mn-text)' : 'var(--mn-text-2)',
                  boxShadow: on ? 'var(--mn-shadow-1)' : 'none',
                }}
              >{seg.label}</button>
            );
          })}
        </div>
      </div>

      {view === 'sounds' ? (
        <div style={{ marginTop: 16 }}>
          <SoundMap onTrain={(focus) => onToneGym?.({ focus })} isDesktop={isDesktop} />
        </div>
      ) : (
      <>
      {/* Controls — search + filter pills + group/type/sort. Wrapped as one unit
          so it can pin to the top of the scroller on mobile (see .mn-lib-controls
          in tokens.css); the long list then scrolls beneath an always-reachable
          filter bar instead of the filters scrolling away. */}
      <div className="mn-lib-controls" ref={controlsRef}>
      {/* Search */}
      <div style={{ padding: isDesktop ? '12px 0 0' : '12px 20px 0' }}>
        <div className="mn-search" style={isDesktop ? { maxWidth: 460 } : undefined}>
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          {/* No autoFocus: stealing focus on arrival swallowed the number-key
              tab shortcuts (typing "2" filtered instead of navigating). The
              field only captures typing once the user clicks/taps into it. */}
          <input
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="Hanzi, pinyin, or English"
            style={{ flex: 1, height: 36 }}
          />
          {q && (
            <button onClick={() => setQ('')} style={{ color: 'var(--mn-text-3)', fontSize: 14 }}>✕</button>
          )}
        </div>
      </div>

      {/* Filters: HSK level + SRS status. Wrap to a second line rather than
          scroll-with-clip — on a narrow phone the 7 chips overflow ~33px and the
          last one ("Strong") looked cut off. For a filter, seeing every option
          at once beats a hidden horizontal scroll. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, rowGap: 8, alignItems: 'center', padding: isDesktop ? '12px 0 4px' : '12px 20px 4px' }}>
        {HSK_FILTERS.map(f => {
          // HSK 2/3 are Pro. For a free user (paywall live) the level chip is a
          // gentle upsell: it shows a small lock and, on tap, opens the paywall
          // instead of filtering to content they can't yet browse.
          const proLocked = typeof f.key === 'number' && isHskLevelLocked(f.key);
          const on = hsk === f.key;
          return (
            <button
              key={f.key}
              onClick={() => proLocked ? onProGate?.(f.key) : setHsk(f.key)}
              aria-label={proLocked ? `${f.label} — unlock with Pro` : undefined}
              className="mn-pill mn-pressable"
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5,
                ...(on ? {
                  background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                  color: 'var(--mn-tint)',
                } : proLocked ? { color: 'var(--mn-text-3)' } : {}),
              }}
            >
              {f.label}
              {proLocked && <LockGlyph />}
            </button>
          );
        })}
        <span style={{ width: 1, alignSelf: 'stretch', margin: '2px 4px',
          background: 'var(--mn-divider)', flexShrink: 0 }} aria-hidden="true" />
        {STATUS_FILTERS.map(f => {
          const on = status === f.key;
          const accent = f.key === 'mastered' ? 'var(--mn-success)'
                       : f.key === 'refresh' ? 'var(--mn-warn)'
                       : f.key === 'confused' ? 'var(--mn-danger)'
                       : f.key === 'learning' ? 'var(--mn-tint)'
                       : 'var(--mn-tint)';
          // Count for this chip (Any → the full seen total). A dimmed trailing
          // number so the funnel's shape reads at a glance and an empty stage is
          // obvious before it's tapped.
          const n = f.key === 'all' ? statusCounts.all : statusCounts[f.key];
          return (
            <button
              key={f.key}
              onClick={() => setStatus(f.key)}
              className="mn-pill mn-pressable"
              style={on ? {
                background: `color-mix(in oklab, ${accent} 16%, transparent)`,
                color: accent,
              } : {}}
            >
              {f.label}
              <span style={{
                fontVariantNumeric: 'tabular-nums',
                color: on ? accent : 'var(--mn-text-3)',
                opacity: on ? 0.8 : 1,
              }}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* Group + type + sort dropdowns — a quieter second row beneath the pills.
          Group is first because it's the primary way to organise the shelf. */}
      {studiedTotal > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: isDesktop ? '4px 0 0' : '4px 20px 0' }}>
          <LibSelect
            value={groupBy}
            onChange={setGroupBy}
            active={groupBy !== 'hsk'}
            prefix="Group: "
            options={GROUP_OPTIONS}
          />
          <LibSelect
            value={type}
            onChange={setType}
            active={type !== 'all'}
            options={[
              { key: 'all', label: 'All types' },
              ...studiedTypes.map(t => ({ key: t, label: titleCase(t) })),
            ]}
          />
          <LibSelect
            value={sort}
            onChange={setSort}
            active={sort !== 'default'}
            prefix="Sort: "
            options={SORT_OPTIONS}
          />
        </div>
      )}

      </div>{/* /.mn-lib-controls */}

      {/* Split-pane on desktop, single column on mobile */}
      <div className={isDesktop ? 'mn-lib-split' : ''} style={{ marginTop: 12 }}>
        {/* List pane */}
        <div className={isDesktop ? 'mn-lib-list' : ''} ref={listRef}>
          <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 0 }}>
            <div className="mn-section-head">
              {allMatches.length.toLocaleString()} {allMatches.length === 1 ? 'meaning' : 'meanings'}
              {truncated && (
                <span className="mn-caption" style={{ marginLeft: 8, fontSize: 12, color: 'var(--mn-text-3)' }}>
                  · showing first {LIST_CAP}, search to narrow
                </span>
              )}
              {isDesktop && visibleRows.length > 0 && !truncated && (
                <span className="mn-caption" style={{ marginLeft: 8, fontSize: 12, color: 'var(--mn-text-3)' }}>
                  · ↑↓ to navigate
                </span>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className="mn-list">
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--mn-text-2)' }}>
                  {q
                    ? `No studied words match “${q}”`
                    : status === 'confused'
                      ? 'No mix-ups yet — words you confuse in drills will collect here'
                      : status === 'refresh'
                        ? 'Nothing to refresh — nice work'
                        : status === 'mastered'
                          ? 'No mastered words yet — keep reviewing and they’ll land here'
                          : status === 'learning'
                            ? 'Nothing in progress right now'
                            : status === 'new'
                              ? 'Nothing waiting — every meaning you’ve met is already in rotation'
                              : 'No studied words yet — words you practice will appear here'}
                </div>
              </div>
            ) : (
              // Grouped, collapsible sections. Each section carries a sticky header
              // (label · count · chevron) so you always know which HSK level /
              // stage you're scrolling through and can fold one away. The 'none'
              // grouping renders a single headerless list (the classic flat shelf).
              sections.map(sec => {
                const isCollapsed = sec.label != null && collapsed.has(sec.key);
                return (
                  <div key={sec.key} style={{ marginBottom: sec.label ? 10 : 0 }}>
                    {sec.label && (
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
                        <span style={{ color: sec.accent }}>{sec.label}</span>
                        <span style={{ marginLeft: 'auto', color: 'var(--mn-text-3)',
                          fontVariantNumeric: 'tabular-nums' }}>{sec.rows.length}</span>
                      </button>
                    )}
                    {!isCollapsed && (
                      <div className="mn-list">
                        {sec.rows.map(w => {
                          const card = snapshot.srsMap[w.id];
                          const m = masteryFor(card);
                          const isSelected = isDesktop && detailWord?.id === w.id;
                          return (
                            <button
                              key={w.id}
                              data-row-id={w.id}
                              className="mn-row mn-row-tap mn-pressable"
                              style={{
                                width: '100%', textAlign: 'left',
                                background: isSelected ? 'color-mix(in oklab, var(--mn-tint) 10%, transparent)' : undefined,
                              }}
                              onClick={() => setSelected(w)}
                            >
                              <div className="mn-hanzi" style={{ fontSize: 28, minWidth: 56, lineHeight: 1 }}>{w.hanzi}</div>
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                                  <span className="mn-mono" style={{ fontSize: 14, color: 'var(--mn-text-2)' }}>{w.pinyin}</span>
                                  <span className="mn-caption" style={{ fontSize: 12 }}>HSK {w.hsk}</span>
                                </div>
                                <div style={{ fontSize: 14, color: 'var(--mn-text)', marginTop: 2,
                                              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {w.english}
                                </div>
                              </div>
                              <MasteryDot value={m} />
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

        {/* Detail pane (desktop only — mobile uses bottom sheet) */}
        {isDesktop && detailWord && (
          <div className="mn-lib-detail">
            <div className="mn-card-lg" style={{ padding: '20px 24px 24px' }}>
              <WordDetail word={detailWord} srsMap={snapshot.srsMap} onStudyWord={onStudyWord} onBloomWord={onBloomWord} onSelectWord={setSelected} />
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* Mobile bottom sheet */}
      {view === 'words' && !isDesktop && selected && (
        <WordSheet
          word={selected}
          srsMap={snapshot.srsMap}
          onClose={() => setSelected(null)}
          onStudyWord={onStudyWord}
          onBloomWord={onBloomWord}
          onSelectWord={setSelected}
        />
      )}
    </div>
  );
}

// A native <select> dressed as a pill — keeps the filter row clean and the OS
// picker accessible. Tints itself when a non-default option is chosen.
function LibSelect({ value, onChange, options, active, prefix = '' }) {
  const accent = 'var(--mn-tint)';
  const sel = options.find(o => o.key === value) || options[0];
  return (
    <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
      <span
        className="mn-pill"
        style={{
          paddingRight: 26,
          ...(active ? { background: `color-mix(in oklab, ${accent} 16%, transparent)`, color: accent } : {}),
        }}
      >
        {prefix}{sel.label}
      </span>
      <svg width="9" height="9" viewBox="0 0 10 10" fill="none" aria-hidden="true"
           style={{ position: 'absolute', right: 10, color: active ? accent : 'var(--mn-text-3)', pointerEvents: 'none' }}>
        <path d="M1 3.5L5 7l4-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          position: 'absolute', inset: 0, width: '100%', height: '100%',
          opacity: 0, cursor: 'pointer', appearance: 'none', WebkitAppearance: 'none',
        }}
      >
        {options.map(o => <option key={o.key} value={o.key}>{prefix}{o.label}</option>)}
      </select>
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

// Humanized "next review" countdown. Renders long spans in sensible units
// (months, years) instead of a raw day count, and defensively rejects garbage
// inputs (NaN / non-finite / negative / absurd) so the panel can never again show
// a many-digit "In … d" string even if an unhealed value slips through.
export function fmtNext(ts) {
  if (ts == null || !Number.isFinite(ts) || ts <= 0) return null;
  const now = Date.now();
  const diff = ts - now;
  if (!Number.isFinite(diff)) return null;
  const min = 60 * 1000, hr = 60 * min, day = 24 * hr;
  if (diff <= 0) return 'Due now';
  if (diff < hr) return `In ${Math.round(diff / min)} min`;
  if (diff < day) return `In ${Math.round(diff / hr)} h`;
  const days = Math.round(diff / day);
  if (days < 45) return `In ${days} d`;
  if (days < 365) return `In ${Math.round(days / 30)} mo`;
  // Cap the year figure so a corrupt value can never balloon the display.
  return `In ${Math.min(Math.round(days / 365), 99)} yr`;
}

function MasteryBar({ value, color }) {
  return (
    <div className="mn-skillbar" style={{ width: 60 }}>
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

// Shared content — used in both bottom sheet (mobile) and right pane (desktop).
function WordDetail({ word, srsMap, onStudyWord, onBloomWord, onSelectWord }) {
  const samples = sentences[word.id] || sentences[word.hanzi] || [];
  const card = srsMap?.[word.id];
  const studied = !!card;
  return (
    <>
      <div style={{ textAlign: 'center', padding: '8px 0 16px' }}>
        <button
          onClick={() => speak(word.hanzi)}
          aria-label={`Play ${word.hanzi}`}
          className="mn-hanzi"
          style={{ fontSize: 80, lineHeight: 1, fontWeight: 300, background: 'transparent' }}
        >
          {word.hanzi}
        </button>
        <button
          onClick={() => speak(word.hanzi)}
          className="mn-mono"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            fontSize: 18, color: 'var(--mn-text-2)', marginTop: 8,
          }}
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
            <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
          </svg>
          {word.pinyin}
        </button>
        <div className="mn-title-3" style={{ marginTop: 4 }}>{word.english}</div>
      </div>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', marginBottom: 18 }}>
        <span className="mn-pill">HSK {word.hsk}</span>
        {word.type && <span className="mn-pill">{word.type}</span>}
        {word.topics?.slice(0, 2).map(t => (
          <span key={t} className="mn-pill">{t}</span>
        ))}
      </div>

      {onStudyWord && (
        <button className="mn-cta" style={{ marginBottom: onBloomWord ? 10 : 18 }} onClick={() => onStudyWord(word)}>
          Study this word
        </button>
      )}
      {onBloomWord && (
        <button
          className="mn-row mn-row-tap"
          style={{ width: '100%', marginBottom: 18, borderRadius: 14 }}
          onClick={() => onBloomWord(word)}
        >
          <div className="mn-hanzi" style={{
            width: 30, height: 30, borderRadius: 8,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'color-mix(in oklab, var(--mn-skill-production) 18%, transparent)',
            color: 'var(--mn-skill-production)', fontSize: 16, fontWeight: 500,
          }}>长</div>
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontSize: 15, fontWeight: 500 }}>Grow a sentence</div>
            <div className="mn-caption" style={{ marginTop: 1 }}>Bloom this word into a sentence</div>
          </div>
          <svg width="8" height="14" viewBox="0 0 8 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
            <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}

      {studied && (
        <>
          <div className="mn-section-head" style={{ padding: '0 4px', display: 'flex', alignItems: 'center', gap: 5 }}>
            Your progress
            <HelpTip title="Your progress">
              Your strength in this exact word, broken out by skill, with each bar's countdown showing when spaced repetition will surface it next. Reviewing right before that date — not sooner — is what makes the memory stick with the least effort.
            </HelpTip>
          </div>
          <div className="mn-list" style={{ marginBottom: 18 }}>
            {SKILLS.map(s => {
              const sk = card[s.key];
              const reps = sk?.repetitions || 0;
              const mastery = Math.min(1, reps / 7);
              const next = sk?.nextReview ? fmtNext(sk.nextReview) : null;
              return (
                <div key={s.key} className="mn-row" style={{ padding: '10px 16px' }}>
                  <span style={{ fontSize: 14, fontWeight: 500, flex: 1 }}>{s.label}</span>
                  <MasteryBar value={mastery} color={s.color} />
                  <span className="mn-caption mn-mono" style={{ minWidth: 72, textAlign: 'right' }}>
                    {reps === 0 ? '—' : next}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Examples sit directly under the skills/progress; all other reference
          detail (breakdown, measure words, related words, blooms) follows. */}
      {samples.length > 0 && (
        <>
          <div className="mn-section-head" style={{ padding: '0 4px' }}>Examples</div>
          <div className="mn-list" style={{ marginBottom: 18 }}>
            {samples.slice(0, 5).map((s, i) => (
              <div key={i} className="mn-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
                <div className="mn-hanzi" style={{ fontSize: 17 }}>{s.zh}</div>
                <div className="mn-mono mn-caption">{s.py}</div>
                <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{s.en}</div>
              </div>
            ))}
          </div>
        </>
      )}

      <CharBreakdown word={word} />

      <Confusables word={word} />

      <MeasureWords word={word} />

      <RelatedWords word={word} srsMap={srsMap} onSelectWord={onSelectWord} />

      <WordBlooms word={word} />
    </>
  );
}

// Character breakdown for multi-character words — each component character's
// meaning, so a compound's sense is recoverable from its parts (电视 = 电
// "electric" + 视 "view"). Curated in wordBreakdown.js (keyed by hanzi); was
// unused in the minimal UI. Tap a character to hear it.
function CharBreakdown({ word }) {
  const parts = WORD_BREAKDOWN[word.hanzi];
  if (!parts || parts.length < 2 || (word.hanzi && word.hanzi.length < 2)) return null;
  const accent = 'var(--mn-skill-writing)';
  return (
    <>
      <div className="mn-section-head" style={{ padding: '0 4px', color: accent, display: 'flex', alignItems: 'center', gap: 5 }}>
        Character breakdown
        <HelpTip title="Character breakdown">
          Most Chinese words are built from smaller characters that each carry meaning — 电话 is literally “electric + speech” = telephone. Seeing the parts turns rote memorisation into logic: learn a handful of building blocks and dozens of new words suddenly make sense. Tap a character to hear it.
        </HelpTip>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 14px' }}>
        {parts.map((p, i) => (
          <button
            key={i}
            className="mn-row-tap"
            onClick={() => speak(p.char)}
            aria-label={`Play ${p.char}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '8px 12px', borderRadius: 12, textAlign: 'left',
              background: 'var(--mn-surface-2)',
              border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1, fontWeight: 400 }}>{p.char}</span>
            <span className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>{p.meaning}</span>
            <SpeakAffordance />
          </button>
        ))}
      </div>
    </>
  );
}

// Easily-confused look-alike characters — the visual near-twins of this word's
// characters (我/找, 己/已), so a learner can pre-empt the mix-up. From the
// curated confusables map; we keep only look-alikes we can actually teach (those
// with a known pinyin) so the section stays signal, not obscure glyphs.
function Confusables({ word }) {
  // Each foil keeps the word's own character it's confused WITH (`source`), so we
  // can look up the curated "how to tell them apart" tip for that exact pair.
  const items = useMemo(() => {
    const groups = getConfusablesForWord(word.hanzi, VOCAB_BY_ID);
    const seen = new Set([...(word.hanzi || '')]); // don't list the word's own chars
    const out = [];
    for (const g of groups) {
      for (const c of g.confusables) {
        if (!c.pinyin || seen.has(c.char)) continue;
        seen.add(c.char);
        out.push({ ...c, source: g.char, tip: tipForPair(g.char, c.char) });
      }
    }
    return out.slice(0, 8);
  }, [word.hanzi]);

  // Which foil's tip is expanded (by char). Reset when the word changes — done
  // during render (the React-recommended way to derive state from a changed prop)
  // rather than in an effect, which avoids an extra render and a lint warning.
  const [openChar, setOpenChar] = useState(null);
  const prevHanzi = useRef(word.hanzi);
  if (prevHanzi.current !== word.hanzi) {
    prevHanzi.current = word.hanzi;
    setOpenChar(null);
  }

  if (!items.length) return null;
  const accent = 'var(--mn-warn)';
  return (
    <>
      <div className="mn-section-head" style={{ padding: '0 4px', color: accent, display: 'flex', alignItems: 'center', gap: 5 }}>
        Easily confused
        <HelpTip title="Easily confused">
          Characters that look almost identical — 我/找, 末/未 — are the classic trap for learners. Seeing the look-alikes side by side now trains your eye to spot the tiny differences, so you don't mix them up when reading later. Where there's a tip, tap “how to tell apart” to see what gives each one away.
        </HelpTip>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 14px' }}>
        {items.map((c, i) => {
          const open = openChar === c.char;
          return (
            <div
              key={c.char + i}
              style={{
                display: 'flex', flexDirection: 'column',
                // When the tip is open, give the card its own full-width row so
                // the reading text below it isn't cramped beside other chips.
                flexBasis: open ? '100%' : 'auto',
                borderRadius: 12, overflow: 'hidden',
                background: 'var(--mn-surface-2)',
                border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
              }}
            >
              <button
                className="mn-row-tap"
                onClick={() => speak(c.char)}
                aria-label={`Play ${c.char}`}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '8px 12px', textAlign: 'left', background: 'transparent',
                }}
              >
                <span className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1, fontWeight: 400 }}>{c.char}</span>
                <span style={{ minWidth: 0 }}>
                  <span className="mn-mono mn-caption" style={{ display: 'block', color: accent }}>{c.pinyin}</span>
                  {c.english && (
                    <span className="mn-caption" style={{ display: 'block', maxWidth: 160,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.english}</span>
                  )}
                </span>
                <SpeakAffordance />
              </button>

              {/* Disclosure: only rendered when this pair has a curated tip, so
                  foils without one degrade to a plain tap-to-speak chip. */}
              {c.tip && (
                <>
                  <button
                    onClick={() => setOpenChar(open ? null : c.char)}
                    aria-expanded={open}
                    aria-label={open ? 'Hide tip' : `How to tell ${word.hanzi} and ${c.char} apart`}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      padding: '5px 12px 8px', textAlign: 'left', background: 'transparent',
                      color: accent, fontSize: 12, lineHeight: 1.2,
                    }}
                  >
                    <span>how to tell apart</span>
                    <span style={{ opacity: 0.6 }}>{open ? '▾' : '▸'}</span>
                  </button>

                  {open && (
                    <div style={{
                      padding: '8px 12px 11px',
                      borderTop: '0.5px solid var(--mn-divider)',
                    }}>
                      <div className="mn-body" style={{ color: 'var(--mn-text)', lineHeight: 1.5 }}>
                        {c.tip.tip}
                      </div>
                      {c.tip.contrast && (
                        <div className="mn-caption" style={{ marginTop: 6, color: 'var(--mn-text-2)', lineHeight: 1.5 }}>
                          {c.tip.contrast}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

// Measure word(s) a noun takes — the classifier used when counting it (一 *个* 人).
// A core Chinese concept that the legacy word detail surfaced; restored here from
// the curated NOUN_MW map. First key is the most common choice. Tap to hear it.
function MeasureWords({ word }) {
  const keys = NOUN_MW[word.id] || NOUN_MW[word.hanzi];
  const mws = (keys || []).map(k => MW_DEFS[k]).filter(Boolean);
  if (!mws.length) return null;
  const accent = 'var(--mn-skill-recall)';
  return (
    <>
      <div className="mn-section-head" style={{ padding: '0 4px', color: accent, display: 'flex', alignItems: 'center', gap: 5 }}>
        {mws.length > 1 ? 'Measure words' : 'Measure word'}
        <HelpTip title="Measure words">
          Chinese can't say “three books” directly — it needs a counter word between the number and the noun (三 <span className="mn-hanzi">本</span> 书). Different nouns take different counters; using the right one is what makes you sound fluent rather than textbook. Here's the one this noun takes — tap to hear it.
        </HelpTip>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 14px' }}>
        {mws.map((mw, i) => (
          <button
            key={mw.hz + i}
            className="mn-row-tap"
            onClick={() => speak(mw.hz)}
            aria-label={`Play ${mw.hz}`}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '8px 12px', borderRadius: 12, textAlign: 'left',
              background: 'var(--mn-surface-2)',
              border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1, fontWeight: 400 }}>{mw.hz}</span>
            <span style={{ minWidth: 0 }}>
              <span className="mn-mono mn-caption" style={{ display: 'block', color: accent }}>{mw.py}</span>
              <span className="mn-caption" style={{ display: 'block', maxWidth: 220,
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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

// Related words — opposites (antonyms), variant forms (synonyms) and lexical
// families. The data lives in vocabData's hand-curated maps; this surfaces it as
// the Library's reference content. Every chip is tappable and swaps the detail
// to that word (desktop pane re-selects, mobile sheet re-renders in place).
function RelatedChip({ word, accent, onSelectWord }) {
  return (
    <button
      className="mn-row-tap mn-pressable"
      onClick={() => onSelectWord?.(word)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '8px 12px', borderRadius: 12, textAlign: 'left',
        background: 'var(--mn-surface-2)',
        border: `0.5px solid color-mix(in oklab, ${accent} 32%, transparent)`,
      }}
    >
      <span className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1, fontWeight: 400 }}>{word.hanzi}</span>
      <span style={{ minWidth: 0 }}>
        <span className="mn-mono mn-caption" style={{ display: 'block', color: accent }}>{word.pinyin}</span>
        <span className="mn-caption" style={{ display: 'block', maxWidth: 132,
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{word.english}</span>
      </span>
      <OpenAffordance />
    </button>
  );
}

function RelatedGroup({ label, accent, words, onSelectWord, help }) {
  if (!words.length) return null;
  return (
    <>
      <div className="mn-section-head" style={{ padding: '0 4px', color: accent, display: 'flex', alignItems: 'center', gap: 5 }}>
        {label}
        {help && <HelpTip title={label}>{help}</HelpTip>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 14px' }}>
        {words.map(w => (
          <RelatedChip key={w.id} word={w} accent={accent} onSelectWord={onSelectWord} />
        ))}
      </div>
    </>
  );
}

function RelatedWords({ word, srsMap, onSelectWord }) {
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
      <RelatedGroup label="Opposite" accent="var(--mn-danger)" words={related.antonyms} onSelectWord={onSelectWord} />
      <RelatedGroup label="Also written as" accent="var(--mn-tint)" words={related.synonyms} onSelectWord={onSelectWord} />
      <RelatedGroup label="Word family" accent="var(--mn-skill-reading)" words={related.family} onSelectWord={onSelectWord}
        help="Words that share a character with this one — like 学 in 学生 (student), 学校 (school) and 学习 (to study). Learning them together turns one character you know into a cluster of words you can guess, which is how Chinese vocabulary compounds fast." />
    </>
  );
}

// Saved Sentence Bloom sessions for this word — the personalised sentences the
// learner grew. Collapsed to the final (deepest) sentence; tap to expand the
// whole progression and re-hear any level, or remove a bloom.
function WordBlooms({ word }) {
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
      <div className="mn-section-head" style={{ padding: '0 4px' }}>Your sentence blooms</div>
      <div className="mn-list" style={{ marginBottom: 18 }}>
        {list.map(b => {
          const last = b.steps[b.steps.length - 1];
          const open = openTs === b.ts;
          return (
            <div key={b.ts} className="mn-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <button
                  onClick={() => setOpenTs(open ? null : b.ts)}
                  style={{ flex: 1, textAlign: 'left', background: 'transparent', minWidth: 0 }}
                >
                  <div className="mn-hanzi" style={{ fontSize: 16, lineHeight: 1.5 }}>{last.hanzi}</div>
                  <div className="mn-caption" style={{ marginTop: 3, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span>{b.steps.length} levels</span>
                    <span style={{ opacity: 0.5 }}>{open ? '▾' : '▸'}</span>
                  </div>
                </button>
                <button
                  onClick={() => speak(last.hanzi)}
                  className="mn-pill"
                  aria-label="Play sentence"
                  style={{ height: 30, minWidth: 30 }}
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
                  >Remove</button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function WordSheet({ word, srsMap, onClose, onStudyWord, onBloomWord, onSelectWord }) {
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
        className="mn-card-lg"
        style={{
          background: 'var(--mn-surface)',
          width: '100%', maxWidth: 640, margin: '0 auto',
          borderTopLeftRadius: 28, borderTopRightRadius: 28,
          borderBottomLeftRadius: 0, borderBottomRightRadius: 0,
          padding: '12px 20px 32px',
          maxHeight: '88vh', overflowY: 'auto',
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          <div style={{ width: 36, height: 5, borderRadius: 3,
            background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
        </div>
        <WordDetail
          word={word}
          srsMap={srsMap}
          onStudyWord={onStudyWord ? (w) => { onClose?.(); onStudyWord(w); } : undefined}
          onBloomWord={onBloomWord ? (w) => { onClose?.(); onBloomWord(w); } : undefined}
          onSelectWord={onSelectWord}
        />
      </div>
    </div>,
    // Mount inside .mn-root (not document.body) so the design-token CSS
    // variables defined there still cascade in; .mn-root carries no transform,
    // so the fixed overlay's containing block is the viewport.
    document.querySelector('.mn-root') || document.body
  );
}
