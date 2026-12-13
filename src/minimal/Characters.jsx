// ── Characters tab: most-common HSK glyphs by frequency ──────────────────────
// Frequency grid with hybrid Learning / Learned status, reading-coverage ring,
// and Study Next suggestions. Sibling surface to Library Words + Sound Map.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CHAR_LIST, CHAR_TOTAL, CHAR_BY_GLYPH } from '../constants/charFrequency.js';
import { ALL_VOCAB, ensureHskLevels } from '../constants/vocabData.js';
import {
  buildStatusMap,
  buildKnownPartsHintSet,
  cycleCharStatus,
  charProgressCounts,
  seedCharLedgerFromSrs,
  wordsContaining,
  charStatusInfo,
  charExposureStats,
  mapComponentsOf,
  readLedger,
  setCharStatus,
} from './charLedger.js';
import CharPartsPanel from './CharPartsPanel.jsx';
import { charNavDirection, isTypingTarget } from './charNav.js';
import { computeFullCoverage, studyNextSuggestions } from './charCoverage.js';
import { resolveLaunchWord } from './charFrontier.js';
import {
  CHAR_COMPONENTS,
  charPassesLenses,
} from './charGroups.js';
import HelpTip from './HelpTip.jsx';
import { speak } from './audio.js';
import { foldPinyin } from './pinyinTone.js';
import { INVENTORY_ACCENT, charToInventory } from './inventoryStatus.js';
import { KnowledgeStatusLine, KnowledgeActions, KnowledgeTabAction, ListenButton } from './KnowledgeDetail.jsx';
import InventoryLegend from './InventoryLegend.jsx';
import { CONFUSABLE_MAP } from '../constants/confusables.js';
import { currentHskTarget } from './data.js';
import { useUiLanguage } from './useUiLanguage.js';
import FilterSelect from './FilterSelect.jsx';
import KnowledgeLenses from './KnowledgeLenses.jsx';
import PageHeader from './PageHeader.jsx';
import { markPathStepDone } from './pathProgress.js';
import { PATH_CHARACTERS_TODAY } from './todayPath.js';

// Domain keys (unknown/exposed/learning/learned) + visual-only `hint`
// (unknown, but built from learned components) → shared inventory accents.
const STATUS_ACCENT = {
  unknown: INVENTORY_ACCENT.unseen,
  hint: INVENTORY_ACCENT.hint,
  exposed: INVENTORY_ACCENT.exposed,
  learning: INVENTORY_ACCENT.learning,
  learned: INVENTORY_ACCENT.trained,
};

const FILTERS = [
  { key: 'all', label: 'All' },
  // Keys are stable (tests, saved prefs); labels follow the shared ladder.
  { key: 'unknown', label: 'Not yet' },
  { key: 'exposed', label: 'Seen' },
  { key: 'learning', label: 'Learning' },
  { key: 'learned', label: 'Learned' },
];

const READY_FROM_PARTS_GROUP = 'known-parts';

const HSK_FILTERS = [
  { key: 'all', label: 'All HSK' },
  { key: '1', label: 'HSK 1' },
  { key: '2', label: 'HSK 2' },
  { key: '3', label: 'HSK 3' },
];

// Frequency bands for scanning a long grid without drowning.
const RANGES = [
  { key: 'all', label: 'All frequency bands', lo: 1, hi: CHAR_TOTAL },
  { key: '1-100', label: 'Top 100', lo: 1, hi: 100 },
  { key: '101-250', label: '101–250', lo: 101, hi: 250 },
  { key: '251-500', label: '251–500', lo: 251, hi: 500 },
  { key: '501+', label: '501+', lo: 501, hi: CHAR_TOTAL },
];

function pct(n) {
  if (!Number.isFinite(n)) return '0%';
  return `${(Math.max(0, Math.min(1, n)) * 100).toFixed(n >= 0.1 ? 1 : 2)}%`;
}

function normalizeHskKey(value) {
  const key = String(value || 'all');
  return HSK_FILTERS.some((f) => f.key === key) ? key : 'all';
}

function HskFilterChips({ value, onChange, target, showLabel = true }) {
  const { t } = useUiLanguage();
  return (
    <div
      role="group"
      aria-label={t('HSK level')}
      style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6,
        flexShrink: 0,
      }}
    >
      {showLabel && (
        <span className="mn-caption" style={{
          fontSize: 11, fontWeight: 650, letterSpacing: '0.04em',
          textTransform: 'uppercase', color: 'var(--mn-text-3)', marginRight: 2,
        }}>
          HSK
        </span>
      )}
      {HSK_FILTERS.map((f) => {
        const on = value === f.key;
        const isTarget = String(target || '') === f.key;
        return (
          <button
            key={f.key}
            type="button"
            onClick={() => onChange(f.key)}
            aria-pressed={on}
            aria-label={isTarget && f.key !== 'all' ? `${f.label} (current)` : f.label}
            className="mn-pill mn-pressable"
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              height: 44, minHeight: 44, padding: '0 12px', fontSize: 13, fontWeight: 600,
              boxSizing: 'border-box',
              ...(on ? {
                background: 'color-mix(in oklab, var(--mn-tint) 18%, transparent)',
                color: 'var(--mn-tint)',
                borderColor: 'color-mix(in oklab, var(--mn-tint) 40%, transparent)',
              } : {}),
            }}
          >
            {f.label}
            {isTarget && f.key !== 'all' && (
              <span style={{
                fontSize: 9, fontWeight: 700, letterSpacing: '0.02em',
                textTransform: 'uppercase',
                opacity: on ? 0.85 : 0.55,
              }}>{t('now')}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

const QUEST_COPY = {
  place: {
    title: 'Mark what you know',
    body: 'Top 100 by frequency. Review moves a character between Learning (blue) and Exposed (yellow). Green is earned through SRS practice.',
  },
  exposed: {
    title: 'Train exposed hanzi',
    body: 'These showed up in meanings you’ve met but aren’t trained yet. Review them into Learning (blue), or study a related word to earn green through SRS.',
  },
  meet: {
    title: 'Meet this character',
    body: 'This is one written character. Tap it to hear how it sounds. You will meet more as you study.',
  },
};

export default function Characters({
  snapshot,
  isDesktop,
  onStudyWord,
  onDiscoverChars,
  onNotebookCopy,
  onReviewLearning = null,
  overlayOpen = false,
  focusIntent = null, // 'place' | 'exposed' | a single glyph | null — from Today path
  onConsumeFocus,
  onSelectLens = null,
}) {
  const { t } = useUiLanguage();
  const srsMap = snapshot?.srsMap || {};
  const hskTarget = useMemo(
    () => currentHskTarget(srsMap, snapshot?.hskFocusLevel),
    [srsMap, snapshot?.hskFocusLevel],
  );

  // Ensure HSK 2/3 bank is present so word counts / study CTAs are complete.
  useEffect(() => { ensureHskLevels([1, 2, 3]).catch(() => {}); }, []);

  // Soft-sync SRS → ledger whenever the save snapshot changes (session end, etc.).
  // Does not clobber manual marks.
  useEffect(() => {
    seedCharLedgerFromSrs(srsMap);
    setTick((t) => t + 1);
  }, [srsMap]);

  // Filters are SESSION-ONLY: opening Characters always starts from the neutral
  // view (all statuses, the HSK band in progress, no group/component/range), the
  // same state the Reset button produces. They used to be restored from the
  // cloud-synced char ledger, so a narrow filter set days ago on another device
  // silently greeted you with a near-empty grid and no obvious cause. The
  // Meanings shelf already worked this way (plain useState, no persistence);
  // this brings Characters in line. Deep links still aim the screen — see the
  // focusIntent effect below, which is an explicit request, not restoration.
  const [filter, setFilter] = useState('all');
  const [rangeKey, setRangeKey] = useState('all');
  const [hskKey, setHskKey] = useState(String(hskTarget));
  const [groupKey, setGroupKey] = useState('all');
  const [radicalKey, setRadicalKey] = useState(null);
  const [query, setQuery] = useState('');
  // Bump to re-read ledger after mutations.
  const [tick, setTick] = useState(0);
  const [detail, setDetail] = useState(null); // CHAR_LIST item or null
  // Path quest banner — set from focusIntent, dismissible
  const [quest, setQuest] = useState(null); // 'place' | 'exposed' | null
  // Mobile: status / HSK / component / frequency band live in a bottom sheet.
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Apply path quest: filter + range so the user lands mid-task, not lost on “All”.
  useEffect(() => {
    if (!focusIntent) return;
    if (focusIntent === 'exposed') {
      setFilter('exposed');
      setRangeKey('all');
      setHskKey('all');
      setGroupKey('all');
      setRadicalKey(null);
      setQuest('exposed');
    } else if (focusIntent === 'place') {
      setFilter('all');
      setRangeKey('1-100');
      setHskKey('all');
      setGroupKey('all');
      setRadicalKey(null);
      setQuest('place');
    } else if (typeof focusIntent === 'string' && [...focusIntent].length >= 1) {
      const glyph = [...focusIntent][0];
      const item = CHAR_BY_GLYPH[glyph];
      if (item) {
        setDetail(item);
        setQuest('meet');
        setHskKey(item.hskMin ? String(Math.min(3, item.hskMin)) : '1');
        setFilter('all');
        setRangeKey('all');
        setGroupKey('all');
        setRadicalKey(null);
        try { markPathStepDone(PATH_CHARACTERS_TODAY); } catch { /* */ }
      }
    }
    onConsumeFocus?.();
  }, [focusIntent, onConsumeFocus]);

  const statusMap = useMemo(() => buildStatusMap(srsMap), [srsMap, tick]);
  // Visual-only: unknown chars whose radical components are all learned
  const knownPartsSet = useMemo(() => buildKnownPartsHintSet(statusMap), [statusMap]);
  const counts = useMemo(() => charProgressCounts(srsMap), [srsMap, tick]);

  const vocabScoped = useMemo(
    () => ALL_VOCAB.filter((v) => v.hsk >= 1 && v.hsk <= 3),
    // ALL_VOCAB mutates in place when levels load — tick + length proxy
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tick, ALL_VOCAB.length],
  );

  const coverage = useMemo(
    () => computeFullCoverage(srsMap, vocabScoped),
    [srsMap, vocabScoped, tick],
  );

  const suggestions = useMemo(
    () => studyNextSuggestions(srsMap, 3),
    [srsMap, tick],
  );

  const range = RANGES.find((r) => r.key === rangeKey) || RANGES[0];
  const q = query.trim().toLowerCase();
  const qFold = q ? foldPinyin(q) : '';

  // Freeze which glyphs belong in a *status* filter (Not known / Exposed / …)
  // at the moment that filter is selected (or the page mounts with it). Marking
  // a char Learning → Learned must NOT yank it out of the grid mid-pass — the
  // tile recolors in place so mis-taps stay visible. Membership re-evaluates
  // when the status filter itself changes, or on a full remount/reload — not
  // on every ledger tick. Range / group / search stay live on top of this set.
  const statusMembership = useMemo(() => {
    if (filter === 'all') return null;
    const set = new Set();
    for (const item of CHAR_LIST) {
      if ((statusMap.get(item.char) || 'unknown') === filter) set.add(item.char);
    }
    return set;
    // statusMap intentionally omitted: capture statuses when `filter` changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const visible = useMemo(() => {
    return CHAR_LIST.filter((item) => {
      if (item.rank < range.lo || item.rank > range.hi) return false;
      if (hskKey !== 'all' && String(item.hskMin) !== hskKey) return false;
      if (statusMembership && !statusMembership.has(item.char)) return false;
      if (!charPassesLenses(item, { groupKey, radicalKey, knownPartsSet })) return false;
      if (!q) return true;
      if (item.char.includes(query.trim())) return true;
      if (item.pinyin && foldPinyin(item.pinyin).includes(qFold)) return true;
      if (item.gloss && item.gloss.toLowerCase().includes(q)) return true;
      if (String(item.rank) === q) return true;
      return false;
    });
  }, [statusMembership, range, hskKey, groupKey, radicalKey, knownPartsSet, q, qFold, query]);

  const bump = useCallback(() => setTick((t) => t + 1), []);

  const selectPartsKnown = () => {
    const active = groupKey === READY_FROM_PARTS_GROUP;
    const nextGroup = active ? 'all' : READY_FROM_PARTS_GROUP;
    setFilter('all');
    setGroupKey(nextGroup);
    setRadicalKey(null);
    setRangeKey('all');
    setHskKey('all');
  };

  const onFilter = (key) => {
    setFilter(key);
    if (groupKey === READY_FROM_PARTS_GROUP && key !== 'all') {
      setHskKey(String(hskTarget));
      setGroupKey('all');
    }
  };
  const onRange = (key) => {
    setRangeKey(key);
    if (groupKey === READY_FROM_PARTS_GROUP && key !== 'all') {
      setHskKey(String(hskTarget));
      setGroupKey('all');
    }
  };
  const onHsk = (key) => {
    const next = normalizeHskKey(key);
    setHskKey(next);
    if (groupKey === READY_FROM_PARTS_GROUP && next !== 'all') {
      setGroupKey('all');
    }
  };
  const onGroup = (key) => {
    if (key === READY_FROM_PARTS_GROUP) {
      selectPartsKnown();
      return;
    }
    setGroupKey('all');
  };
  const onRadical = (key) => {
    const next = key || null;
    setRadicalKey(next);
    if (groupKey === READY_FROM_PARTS_GROUP && next) {
      setHskKey(String(hskTarget));
      setGroupKey('all');
    }
  };

  // Toolbar control height: phones keep the 44px tap target.
  const ctlH = isDesktop ? 36 : 44;

  const filterActiveCount = useMemo(() => {
    let n = 0;
    if (filter !== 'all') n += 1;
    if (groupKey !== 'all') n += 1;
    if (radicalKey) n += 1;
    if (groupKey !== READY_FROM_PARTS_GROUP && hskKey !== String(hskTarget)) n += 1;
    if (rangeKey !== 'all') n += 1;
    return n;
  }, [filter, groupKey, radicalKey, hskKey, hskTarget, rangeKey]);

  const partsKnownCount = knownPartsSet.size;
  const partsKnownActive = groupKey === READY_FROM_PARTS_GROUP;

  const resetCharFilters = () => {
    setFilter('all');
    setGroupKey('all');
    setRadicalKey(null);
    setHskKey(String(hskTarget));
    setRangeKey('all');
  };

  const showAllCharacters = () => {
    resetCharFilters();
    setQuery('');
  };

  // Left-click / tap → detail. Right-click / long-press → review cycle.
  const handleClick = (item, e) => {
    e?.preventDefault?.();
    openDetail(item);
  };

  // Touch long-press often also synthesizes `contextmenu` — guard so we don't
  // double-advance status in one hold.
  const touchCycleGuardUntil = useRef(0);
  const handleContext = (item, e) => {
    e.preventDefault();
    if (e?.type === 'contextmenu' && Date.now() < touchCycleGuardUntil.current) return;
    cycleCharStatus(item.char, srsMap);
    bump();
  };

  // Long-press on touch → cycle (same as right-click on desktop)
  const longPress = useLongPress((item) => {
    touchCycleGuardUntil.current = Date.now() + 900;
    cycleCharStatus(item.char, srsMap);
    bump();
  });

  const openDetail = (item) => setDetail(item);
  const closeDetail = () => setDetail(null);

  // "I know this" / "Undo" — the one status control on the character sheet.
  // Same write as the old "Move to Learning": a manual Learning mark in the
  // char ledger (hanzi_char_ledger, cloud-synced by charLedger.js) via
  // cycleCharStatus, which also ticks the Today path's mark step. Green stays
  // SRS-earned. Undo puts back the exact ledger entry from before the tap
  // (this visit), or removes the manual mark so status falls back to evidence.
  const priorCharRef = useRef(new Map());
  const knowChar = (ch) => {
    const prior = readLedger().chars?.[ch] || null;
    priorCharRef.current.set(ch, prior ? { ...prior } : null);
    cycleCharStatus(ch, srsMap);
    bump();
  };
  const undoKnowChar = (ch) => {
    const prior = priorCharRef.current.has(ch) ? priorCharRef.current.get(ch) : null;
    priorCharRef.current.delete(ch);
    if (prior && prior.status && !(prior.source === 'manual' && prior.status === 'learning')) {
      setCharStatus(ch, prior.status, { source: prior.source || 'manual' });
    } else {
      setCharStatus(ch, 'unknown');
    }
    bump();
  };

  // Arrow keys and a clear horizontal swipe move within the visible filtered
  // list. They stop at the ends, ignore typing, and do nothing while the
  // sheet is closed. Vertical scrolling is left alone.
  useEffect(() => {
    if (!detail) return undefined;
    const go = (dir) => {
      const index = visible.findIndex((item) => item.char === detail.char);
      if (index < 0) return;
      const next = index + dir;
      if (next < 0 || next >= visible.length) return;
      setDetail(visible[next]);
    };
    const onKey = (e) => {
      if (isTypingTarget(e.target)) return;
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      go(e.key === 'ArrowRight' ? 1 : -1);
    };
    let x0 = 0;
    let y0 = 0;
    let touchId = null;
    const onStart = (e) => {
      const touch = e.changedTouches && e.changedTouches[0];
      if (!touch || isTypingTarget(e.target)) return;
      x0 = touch.clientX;
      y0 = touch.clientY;
      touchId = touch.identifier;
    };
    const onEnd = (e) => {
      if (touchId == null) return;
      const touch = [...e.changedTouches].find((item) => item.identifier === touchId);
      touchId = null;
      if (!touch) return;
      const dir = charNavDirection(touch.clientX - x0, touch.clientY - y0);
      if (dir) go(dir);
    };
    const onCancel = () => { touchId = null; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchend', onEnd, { passive: true });
    window.addEventListener('touchcancel', onCancel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', onCancel);
    };
  }, [detail, visible]);

  const rail = (
    <>
      <OverviewCard counts={counts} coverage={coverage} />
      <StudyNextCard
        suggestions={suggestions}
        learningCount={counts.learning || 0}
        onNotebookCopy={onNotebookCopy}
        onReviewLearning={onReviewLearning ? () => {
          onFilter('learning');
          onReviewLearning();
        } : null}
        overlayOpen={overlayOpen}
        onOpenDetail={(ch) => {
          const item = CHAR_LIST.find((c) => c.char === ch);
          if (item) openDetail(item);
        }}
        onMark={(ch) => {
          cycleCharStatus(ch, srsMap);
          bump();
        }}
      />
    </>
  );

  return (
    <div
      className="mn-stagger mn-inv"
      data-tour="characters-map"
      style={{
        padding: isDesktop ? 0 : '0 0 8px',
        minWidth: 0,
        width: '100%',
        height: isDesktop ? '100%' : undefined,
        boxSizing: 'border-box',
      }}
    >
      <div className="mn-inv-chrome mn-kn-head">
        <PageHeader
          title={onSelectLens ? t('Knowledge') : t('Characters')}
          actions={(
            <>
            <KnowledgeTabAction
              label={t('Learn new characters')}
              onClick={onDiscoverChars}
              disabled={overlayOpen}
            />
            <HelpTip title={t('Characters')}>
              Frequency-ordered HSK glyphs. Tap opens detail; hold (or right-click) cycles Unknown → Exposed → Learning → Learned. Orange = exposed (seen, not trained). Marks are a manual self-assessment — they never change SRS grading or count toward Progress “Mastered,” which is only earned through Study. HSK, status, component, and frequency are the dropdowns.
            </HelpTip>
            </>
          )}
        />
        <div className="mn-inv-title-row">
          {onSelectLens ? (
            <KnowledgeLenses
              active="characters"
              onSelect={onSelectLens}
              end={isDesktop ? <InventoryLegend domain="characters" /> : null}
            />
          ) : (
            isDesktop ? <InventoryLegend domain="characters" /> : null
          )}
        </div>

        {quest && QUEST_COPY[quest] && (
          <div
            style={{
              marginTop: 12,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'color-mix(in oklab, var(--mn-skill-writing) 12%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-skill-writing) 35%, transparent)',
              display: 'flex', gap: 10, alignItems: 'flex-start',
            }}
          >
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 650, color: 'var(--mn-text)' }}>
                {QUEST_COPY[quest].title}
              </div>
              <div style={{ fontSize: 12, color: 'var(--mn-text-2)', marginTop: 2, lineHeight: 1.35 }}>
                {QUEST_COPY[quest].body}
              </div>
            </div>
            <button
              type="button"
              className="mn-pressable"
              onClick={() => setQuest(null)}
              aria-label={t('Dismiss')}
              style={{
                flexShrink: 0, fontSize: 12, fontWeight: 600,
                color: 'var(--mn-text-3)', background: 'transparent', padding: '2px 4px',
              }}
            >
              {t('Got it')}
            </button>
          </div>
        )}

        <div className={isDesktop ? 'mn-inv-toolbar' : 'mn-inv-toolbar-compact'}>
          <div className="mn-search">
            <svg width="13" height="13" viewBox="0 0 14 14" fill="none" aria-hidden="true" style={{ color: 'var(--mn-text-3)', flexShrink: 0 }}>
              <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
              <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Search…')}
              aria-label={t('Search characters')}
              style={{ width: '100%' }}
            />
          </div>
          {isDesktop && (
            <>
              <FilterSelect
                ariaLabel={t('HSK level')}
                value={hskKey}
                onChange={onHsk}
                options={HSK_FILTERS.map((f) => ({
                  value: f.key,
                  label: String(hskTarget) === f.key && f.key !== 'all'
                    ? `${f.label} · ${t('now')}`
                    : f.label,
                }))}
              />
              <FilterSelect
                ariaLabel={t('Character status')}
                value={filter}
                onChange={onFilter}
                options={FILTERS.map((f) => {
                  const n = f.key === 'all'
                    ? CHAR_TOTAL
                    : f.key === 'unknown' ? counts.unknown
                      : f.key === 'exposed' ? (counts.exposed || 0)
                        : f.key === 'learning' ? counts.learning
                          : counts.learned;
                  return { value: f.key, label: `${t(f.label)} (${n})` };
                })}
              />
              <FilterSelect
                ariaLabel="Component"
                value={radicalKey || ''}
                onChange={onRadical}
                options={[
                  { value: '', label: 'Any component' },
                  ...CHAR_COMPONENTS.map((c) => ({
                    value: c.key,
                    label: `${c.hz} · ${c.meaning}`,
                  })),
                ]}
              />
              <FilterSelect
                ariaLabel="Frequency band"
                value={rangeKey}
                onChange={onRange}
                options={RANGES.map((r) => ({ value: r.key, label: r.label }))}
              />
            </>
          )}
          {/* Parts known is an exclusive lens, not a dropdown axis — a toggle
              after the selects on desktop, before Filters on phones. */}
          {partsKnownCount > 0 && (
            <button
              type="button"
              onClick={selectPartsKnown}
              className="mn-inv-btn mn-pressable"
              aria-pressed={partsKnownActive}
              title={t('Characters whose components are already Learning or Learned')}
              style={{ height: ctlH, minHeight: ctlH }}
            >
              {isDesktop ? `Parts known (${partsKnownCount})` : `Parts known ${partsKnownCount}`}
            </button>
          )}
          {!isDesktop && (
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className={`mn-inv-btn mn-pressable${filterActiveCount > 0 ? ' is-on' : ''}`}
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              data-testid="char-filters-btn"
              style={{ height: ctlH, minHeight: ctlH }}
            >
              <CharFilterGlyph size={13} />
              Filters
              {filterActiveCount > 0 && (
                <span className="mn-inv-btn-badge">{filterActiveCount}</span>
              )}
            </button>
          )}
          {isDesktop && (
            <span className="mn-inv-count" data-testid="char-count">
              {visible.length.toLocaleString()} {visible.length === 1 ? t('character') : t('characters')}
            </span>
          )}
        </div>
        {!isDesktop && visible.length > 0 && (
          <div className="mn-inv-count" style={{ marginTop: 8 }}>
            {visible.length.toLocaleString()} {visible.length === 1 ? t('character') : t('characters')}
          </div>
        )}
      </div>

      {filtersOpen && !isDesktop && (
        <CharactersFiltersSheet
          onClose={() => setFiltersOpen(false)}
          filter={filter}
          onFilter={onFilter}
          groupKey={groupKey}
          onGroup={onGroup}
          radicalKey={radicalKey}
          onRadical={onRadical}
          hskKey={hskKey}
          onHsk={onHsk}
          hskTarget={hskTarget}
          rangeKey={rangeKey}
          onRange={onRange}
          counts={counts}
          coverage={coverage}
          partsKnownCount={partsKnownCount}
          filterActiveCount={filterActiveCount}
          onReset={resetCharFilters}
        />
      )}

      <div
        className="mn-inv-body"
        style={isDesktop ? undefined : { padding: '0 var(--mn-kn-gutter)' }}
      >
        <div className="mn-inv-main" style={{ paddingRight: isDesktop ? 2 : 0 }}>
          <div
            role="list"
            aria-label={t('Characters by frequency')}
            data-testid="char-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: isDesktop
                ? 'repeat(auto-fill, minmax(58px, 1fr))'
                : 'repeat(auto-fill, minmax(52px, 1fr))',
              gap: isDesktop ? 7 : 6,
              paddingRight: 2,
              paddingBottom: 8,
              boxSizing: 'border-box',
              contentVisibility: 'auto',
              containIntrinsicSize: 'auto 600px',
            }}
          >
            {visible.map((item) => {
              const st = statusMap.get(item.char) || 'unknown';
              const paint = (st === 'unknown' && knownPartsSet.has(item.char)) ? 'hint' : st;
              return (
                <CharTile
                  key={item.char}
                  item={item}
                  status={paint}
                  knownParts={knownPartsSet.has(item.char) ? mapComponentsOf(item.char) : null}
                  onClick={(e) => handleClick(item, e)}
                  onContextMenu={(e) => handleContext(item, e)}
                  longPressHandlers={longPress(item)}
                  disabled={overlayOpen}
                />
              );
            })}
          </div>

          {visible.length === 0 && (
            <div className="mn-inv-empty" data-testid="char-empty">
              <div className="mn-inv-empty-title">{t('Nothing in this slice')}</div>
              <p className="mn-inv-empty-body">
                {t('These filters hide every character right now. Widen them to see the grid again.')}
              </p>
              <button
                type="button"
                className="mn-cta"
                data-testid="char-show-all"
                onClick={showAllCharacters}
                style={{ height: 40 }}
              >
                {t('Show all characters')}
              </button>
            </div>
          )}
        </div>

        {isDesktop && (
          <aside className="mn-inv-rail">
            {rail}
          </aside>
        )}
      </div>


      {detail && (() => {
        const st = statusMap.get(detail.char) || 'unknown';
        const paint = (st === 'unknown' && knownPartsSet.has(detail.char)) ? 'hint' : st;
        return (
          <DetailSheet
            item={detail}
            status={st}
            paintStatus={paint}
            srsMap={srsMap}
            statusMap={statusMap}
            isDesktop={isDesktop}
            onClose={closeDetail}
            onKnow={() => knowChar(detail.char)}
            onUndo={() => undoKnowChar(detail.char)}
            onStudyWord={onStudyWord}
            onSelectChar={(ch) => {
              const it = CHAR_LIST.find((c) => c.char === ch);
              if (it) setDetail(it);
            }}
            preferHsk={snapshot?.hsk || [1, 2, 3]}
          />
        );
      })()}
    </div>
  );

}

function CharTile({ item, status, knownParts = null, onClick, onContextMenu, longPressHandlers, disabled }) {
  const accent = STATUS_ACCENT[status] || STATUS_ACCENT.unknown;
  const isHint = status === 'hint';
  const dim = status === 'unknown';
  const partsNote = knownParts?.length ? ` · parts known: ${knownParts.join('')}` : '';
  const reading = (item.pinyin || '').trim();
  return (
    <button
      type="button"
      role="listitem"
      disabled={disabled}
      aria-label={`${item.char}${reading ? `, ${reading}` : ''}, rank ${item.rank}, ${isHint ? 'parts known' : status}. Click for details; right-click to cycle.`}
      title={`#${item.rank} ${reading} ${item.gloss || ''}${partsNote} · click for details · right-click to cycle`.trim()}
      onClick={onClick}
      onContextMenu={onContextMenu}
      {...longPressHandlers}
      style={{
        aspectRatio: '1',
        width: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        borderRadius: 'var(--mn-r-md, 12px)',
        // Known-parts: clearly brighter than not-known (tint-kissed fill + solid glyph).
        // Keep borders inside the cell (border-box) so the last column isn't clipped.
        border: isHint
          ? `1px solid color-mix(in oklab, ${accent} 42%, transparent)`
          : `0.5px solid color-mix(in oklab, ${accent} ${dim ? 14 : 48}%, transparent)`,
        background: isHint
          ? `color-mix(in oklab, ${accent} 16%, var(--mn-surface))`
          : dim
            ? 'var(--mn-surface)'
            : `color-mix(in oklab, ${accent} 14%, var(--mn-surface))`,
        color: dim
          ? 'color-mix(in oklab, var(--mn-text) 42%, transparent)'
          : 'var(--mn-text)',
        opacity: dim ? 0.72 : 1,
        boxShadow: isHint
          ? 'inset 0 0 0 1px color-mix(in oklab, var(--mn-tint) 10%, transparent)'
          : undefined,
        cursor: disabled ? 'default' : 'pointer',
        padding: '5px 2px 6px',
        minHeight: 0,
        minWidth: 0,
        overflow: 'visible',
        transition: 'background 120ms ease, border-color 120ms ease, color 120ms ease, opacity 120ms ease',
        WebkitUserSelect: 'none',
        userSelect: 'none',
      }}
    >
      <span style={{
        fontFamily: 'var(--mn-font-hanzi, "PingFang SC", "Noto Sans SC", sans-serif)',
        fontSize: 24,
        lineHeight: 1.05,
        fontWeight: isHint ? 600 : 500,
      }}>
        {item.char}
      </span>
      {/* Pinyin on the tile so you don't need the sheet just to read it.
          Never clip: overflow+tight line-height ate descenders (p, q, j, g, y). */}
      <span
        className="mn-pinyin"
        style={{
          fontSize: 11,
          fontWeight: 500,
          color: isHint ? accent : 'var(--mn-text-2)',
          maxWidth: '100%',
          opacity: dim ? 0.75 : 0.95,
          flexShrink: 0,
        }}
      >
        {reading || '·'}
      </span>
    </button>
  );
}


function CharFilterGlyph({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" style={{ flexShrink: 0 }}>
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}

function CharactersFiltersSheet({
  onClose, filter, onFilter, groupKey, onGroup, radicalKey, onRadical,
  hskKey, onHsk, hskTarget,
  rangeKey, onRange, counts, coverage, partsKnownCount = 0,
  filterActiveCount, onReset,
}) {
  const { t } = useUiLanguage();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const body = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('Character filters')}
      onClick={(e) => e.stopPropagation()}
      className="mn-card-lg mn-sheet"
      style={{
        maxWidth: 640,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        boxShadow: 'var(--mn-shadow-3)',
      }}
    >
      <div className="mn-sheet-chrome">
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
          <div style={{
            width: 36, height: 5, borderRadius: 3,
            background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
          }} />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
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

      <div className="mn-sheet-body">
        <div style={{ marginBottom: 14 }}>
          <CoverageBar coverage={coverage} />
        </div>

        <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Status')}</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
          {FILTERS.map((f) => {
            const n = f.key === 'all'
              ? CHAR_TOTAL
              : f.key === 'unknown' ? counts.unknown
                : f.key === 'exposed' ? (counts.exposed || 0)
                  : f.key === 'learning' ? counts.learning
                    : counts.learned;
            const active = filter === f.key;
            const accent = f.key === 'all' ? null : STATUS_ACCENT[f.key];
            return (
              <button
                key={f.key}
                type="button"
                className={`mn-pill mn-pressable ${active ? 'is-active' : ''}`}
                onClick={() => onFilter(f.key)}
                style={{
                  height: 44, minHeight: 44, boxSizing: 'border-box',
                  ...(active && accent ? { borderColor: accent, color: accent } : {}),
                }}
              >
                {t(f.label)} ({n})
              </button>
            );
          })}
        </div>

        <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('HSK level')}</div>
        <div style={{ marginBottom: 16 }}>
          <HskFilterChips value={hskKey} onChange={onHsk} target={hskTarget} showLabel={false} />
        </div>

        <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Parts & components')}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          {partsKnownCount > 0 && (
            <button
              type="button"
              className={`mn-pill mn-pressable ${groupKey === READY_FROM_PARTS_GROUP ? 'is-active' : ''}`}
              onClick={() => onGroup(groupKey === READY_FROM_PARTS_GROUP ? 'all' : READY_FROM_PARTS_GROUP)}
              aria-pressed={groupKey === READY_FROM_PARTS_GROUP}
              style={{
                width: '100%',
                minHeight: 44,
                height: 44,
                padding: '0 12px',
                borderRadius: 999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                fontSize: 13,
                fontWeight: 650,
                background: groupKey === READY_FROM_PARTS_GROUP
                  ? 'color-mix(in oklab, var(--mn-tint) 14%, var(--mn-surface))'
                  : 'var(--mn-surface-2)',
                color: groupKey === READY_FROM_PARTS_GROUP ? 'var(--mn-tint)' : 'var(--mn-text)',
                border: `0.5px solid ${groupKey === READY_FROM_PARTS_GROUP
                  ? 'color-mix(in oklab, var(--mn-tint) 34%, transparent)'
                  : 'var(--mn-divider)'}`,
              }}
            >
              Parts known ({partsKnownCount})
            </button>
          )}
          <FilterSelect
            ariaLabel="Component"
            value={radicalKey || ''}
            onChange={onRadical}
            options={[
              { value: '', label: 'Any component' },
              ...CHAR_COMPONENTS.map((c) => ({
                value: c.key,
                label: `${c.hz} · ${c.meaning}`,
              })),
            ]}
          />
          <FilterSelect
            ariaLabel="Frequency band"
            value={rangeKey}
            onChange={onRange}
            options={RANGES.map((r) => ({ value: r.key, label: r.label }))}
          />
        </div>

        <button type="button" className="mn-cta" onClick={onClose}>{t('Done')}</button>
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
        alignItems: 'flex-end',
        justifyContent: 'center',
        padding: 0,
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      {body}
    </div>,
    document.querySelector('.mn-root') || document.body,
  );
}

// Rail overview — one card instead of a stat grid + a ring. Stacked bar of
// Learned / Learning / Exposed over the whole frequency list, a one-line
// legend with counts, then reading coverage. At zero it says what happens
// next instead of stacking four zeros and a 0.00% ring.
function OverviewCard({ counts, coverage }) {
  const { t } = useUiLanguage();
  const learned = counts.learned || 0;
  const learning = counts.learning || 0;
  const exposed = counts.exposed || 0;
  const total = Math.max(1, learned + learning + exposed + (counts.unknown || 0));
  const reach = Math.min(1, (coverage.tokenPct || 0) + (coverage.learningTokenPct || 0));
  const started = learned + learning + exposed > 0;
  const seg = (n, color) => (n > 0 ? (
    <span style={{ width: `${Math.max(0.6, (n / total) * 100)}%`, background: color }} />
  ) : null);
  return (
    <div className="mn-card mn-chars-overview">
      <div className="mn-eyebrow">{t('Your characters')}</div>
      {started ? (
        <>
          <div className="mn-chars-overview-bar" aria-hidden="true">
            {seg(learned, STATUS_ACCENT.learned)}
            {seg(learning, STATUS_ACCENT.learning)}
            {seg(exposed, STATUS_ACCENT.exposed)}
          </div>
          <div className="mn-chars-overview-stats">
            {/* Same ladder order as the legend: Not yet → Seen → Learning → Learned. */}
            <OverviewStat n={counts.unknown || 0} label={t('Not yet')} />
            <OverviewStat n={exposed} label={t('Seen')} color={STATUS_ACCENT.exposed} />
            <OverviewStat n={learning} label={t('Learning')} color={STATUS_ACCENT.learning} />
            <OverviewStat n={learned} label={t('Learned')} color={STATUS_ACCENT.learned} />
          </div>
          <div className="mn-chars-overview-reach">
            <span className="mn-chars-overview-reach-num">{pct(reach)}</span>
            <span>
              {t('of everyday Chinese text uses characters you are learning or know')}
              <HelpTip text="Share of HSK 1–3 character occurrences in real text: Learned plus Learning. Not the same as meanings studied." />
            </span>
          </div>
        </>
      ) : (
        <p className="mn-chars-overview-next">
          {t('{n} characters, ordered by how often they appear. Study words or mark glyphs you already know — each one lights up here, along with your share of real Chinese text.', { n: total.toLocaleString() })}
        </p>
      )}
    </div>
  );
}

function OverviewStat({ n, label, color }) {
  return (
    <span className="mn-chars-overview-stat">
      <span
        aria-hidden="true"
        className="mn-inv-key-dot"
        style={{ background: color || 'color-mix(in oklab, var(--mn-text) 22%, transparent)' }}
      />
      <span className="mn-chars-overview-stat-n">{n.toLocaleString()}</span>
      {label}
    </span>
  );
}


function CoverageBar({ coverage }) {
  const { t } = useUiLanguage();
  const tokenPct = coverage.tokenPct || 0;
  return (
    <div className="mn-card" style={{ padding: '12px 14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span className="mn-eyebrow">{t('Reading coverage')}</span>
        <span style={{ fontFamily: 'var(--mn-font-mono)', fontSize: 13, fontWeight: 700, color: 'var(--mn-success)' }}>
          {pct(tokenPct)}
        </span>
      </div>
      <div style={{
        height: 6, borderRadius: 99,
        background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
        overflow: 'hidden',
      }}>
        <div style={{
          height: '100%', width: `${Math.min(100, tokenPct * 100)}%`,
          background: 'var(--mn-success)',
          borderRadius: 99,
          transition: 'width 400ms ease',
        }} />
      </div>
      <div className="mn-callout" style={{ marginTop: 6, color: 'var(--mn-text-3)' }}>
        {coverage.learnedCount} learned · {coverage.learningCount} learning
      </div>
    </div>
  );
}

function StudyNextCard({
  suggestions,
  learningCount = 0,
  onNotebookCopy,
  onReviewLearning,
  onOpenDetail,
  onMark,
  overlayOpen,
}) {
  const { t } = useUiLanguage();
  const hasReview = !!(onReviewLearning && learningCount > 0);
  // "Learn new characters" is the tab-level action (PageHeader, top right) —
  // not repeated here. Rail actions are tonal so the page keeps one primary.
  const actions = [
    hasReview && { key: 'review', label: t('Review Learning'), onClick: () => onReviewLearning() },
    onNotebookCopy && learningCount > 0 && { key: 'notebook', label: t('Handwriting'), onClick: () => onNotebookCopy() },
  ].filter(Boolean);
  return (
    <div className="mn-card mn-chars-next">
      <div className="mn-eyebrow">{t('Study next')}</div>
      {actions.length > 0 && (
        <div className="mn-chars-next-actions">
          {/* No live count on Review — learningCount recomputes on every SRS
              save anywhere in the app, so a number here visibly ticked
              mid-session. It's a nav CTA, not a live counter. */}
          {actions.map((a) => (
            <button
              key={a.key}
              type="button"
              className="mn-cta mn-cta-tonal"
              disabled={overlayOpen}
              onClick={a.onClick}
              style={{ height: 40, fontSize: 14 }}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}
      {suggestions.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--mn-text-3)' }}>
          {hasReview || onNotebookCopy
            ? 'Or mark glyphs above · all set in this slice.'
            : 'All set in this range.'}
        </div>
      ) : (
        <div className="mn-chars-next-list">
          {suggestions.map((s) => (
            <button
              key={s.char}
              type="button"
              className="mn-chars-next-row mn-pressable"
              // Opens the character's detail (hear it, status, Practise this
              // character) — same as a grid tile; no instant session.
              onClick={() => onOpenDetail?.(s.char)}
            >
              <span
                className="mn-chars-next-glyph"
                onClick={(e) => { e.stopPropagation(); onMark?.(s.char); }}
                title={t('Cycle status')}
              >
                {s.char}
              </span>
              <span style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                <span style={{
                  display: 'block', fontWeight: 600, color: 'var(--mn-text)', fontSize: 14,
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  {s.pinyin || s.char}
                </span>
                <span style={{
                  display: 'block', marginTop: 1, fontSize: 12, color: 'var(--mn-text-3)',
                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                }}>
                  {s.gloss || s.reason}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const STATUS_LABEL = {
  unknown: 'Not yet',
  // Not a ladder step: a not-yet glyph whose parts you already know.
  hint: 'Not yet · parts known',
  exposed: 'Seen',
  learning: 'Learning',
  learned: 'Learned',
};

export function charLearningActionLabel(status) {
  return status === 'learning' ? 'Remove from Learning' : 'Move to Learning';
}

function DetailMiniStat({ value, label, color, bg }) {
  return (
    <div style={{
      minWidth: 0,
      padding: '8px 9px',
      borderRadius: 8,
      background: bg,
      border: '0.5px solid color-mix(in oklab, var(--mn-text) 8%, transparent)',
    }}>
      <div
        className="mn-mono"
        style={{
          fontSize: 17,
          lineHeight: 1,
          fontWeight: 750,
          color,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
      <div className="mn-callout" style={{
        marginTop: 4,
        color: 'var(--mn-text-3)',
        fontSize: 10,
        lineHeight: 1.15,
      }}>
        {label}
      </div>
    </div>
  );
}

/**
 * "Write it": the glyph's stroke order, animated in place (hanzi-writer, the
 * same engine as the Writing card). Replay re-runs it; if the stroke data
 * can't load (offline), say so instead of leaving an empty box.
 */
function CharStrokeOrder({ char }) {
  const { t } = useUiLanguage();
  const boxRef = useRef(null);
  const writerRef = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !char) return undefined;
    let cancelled = false;
    el.innerHTML = '';
    // Resolve theme colours inside .mn-root (tokens don't exist on <body>).
    let ink = '#2a241c';
    let outline = 'rgba(128, 120, 110, 0.25)';
    try {
      const probe = document.createElement('span');
      probe.style.color = 'var(--mn-skill-writing)';
      el.parentElement.appendChild(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      if (c) {
        ink = c;
        const m = c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (m) outline = `rgba(${m[1]}, ${m[2]}, ${m[3]}, 0.2)`;
      }
    } catch { /* keep defaults */ }
    const timer = setTimeout(() => { if (!cancelled && !el.querySelector('path')) setFailed(true); }, 6000);
    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled) return;
      try {
        writerRef.current = HanziWriter.create(el, char, {
          width: 160,
          height: 160,
          padding: 10,
          showOutline: true,
          strokeColor: ink,
          outlineColor: outline,
          strokeAnimationSpeed: 0.9,
          delayBetweenStrokes: 180,
          onLoadCharDataError: () => { if (!cancelled) setFailed(true); },
        });
        writerRef.current.animateCharacter();
      } catch { setFailed(true); }
    }).catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      clearTimeout(timer);
      writerRef.current = null;
    };
  }, [char]);

  return (
    <div className="mn-char-write" data-testid="char-write-panel">
      <div
        ref={boxRef}
        className="mn-char-write-canvas"
        aria-label={t('Stroke order')}
        role="img"
        style={failed ? { display: 'none' } : undefined}
      />
      {failed ? (
        <div className="mn-caption" style={{ fontSize: 12 }}>
          {t('Stroke order needs a connection — try again later.')}
        </div>
      ) : (
        <button
          type="button"
          className="mn-kd-know mn-pressable"
          onClick={() => { try { writerRef.current?.animateCharacter(); } catch { /* */ } }}
        >
          {t('Replay')}
        </button>
      )}
    </div>
  );
}

function DetailSheet({
  item, status, srsMap, statusMap, isDesktop, onClose, onKnow, onUndo, onStudyWord, preferHsk,
  paintStatus = null, onSelectChar,
}) {
  // Stroke-order panel is per glyph: opening another character closes it.
  const [writeOpenFor, setWriteOpenFor] = useState(null);
  const writeOpen = writeOpenFor === item.char;
  const { t } = useUiLanguage();
  // From our HSK 1–3 bank only (never invented). Prefer the learner's HSK levels.
  const words = useMemo(
    () => wordsContaining(item.char, 4, { preferHsk }),
    [item.char, preferHsk],
  );
  const lookAlikes = useMemo(() => {
    const set = CONFUSABLE_MAP.get(item.char);
    if (!set || !set.size) return [];
    const out = [];
    for (const ch of set) {
      const meta = CHAR_BY_GLYPH[ch];
      if (!meta) continue; // only show pairs that are on our frequency map
      out.push({
        char: ch,
        pinyin: meta.pinyin || '',
        gloss: meta.gloss || '',
        rank: meta.rank,
      });
    }
    out.sort((a, b) => a.rank - b.rank);
    return out.slice(0, 8);
  }, [item.char]);

  // Practise this character: its own one-character meaning when the bank has
  // one; otherwise the most useful word that contains it (named in the hint).
  const practiseLaunch = useMemo(() => {
    if (!onStudyWord) return null;
    if (item.singleIds?.[0]) {
      const w = resolveLaunchWord(item.singleIds[0], item.char);
      return { id: w?.id || item.singleIds[0], hanzi: w?.hanzi || item.char, via: false };
    }
    const w = words[0];
    return w ? { id: w.id, hanzi: w.hanzi, via: true } : null;
  }, [item.char, item.singleIds, onStudyWord, words]);
  const info = useMemo(() => charStatusInfo(item.char, srsMap), [item.char, srsMap, status]);
  const exposure = useMemo(() => charExposureStats(item.char, srsMap, 4), [item.char, srsMap]);
  // Visual paint may be "hint" while domain status stays unknown.
  const displayStatus = paintStatus || status;
  const accent = STATUS_ACCENT[displayStatus] || STATUS_ACCENT.unknown;
  const sourceLabel = info.source === 'manual'
    ? 'You marked this'
    : info.source === 'drill'
      ? 'From drills'
      : info.source === 'compound'
        ? 'Seen in a compound'
        : info.source === 'srs'
          ? (status === 'exposed' ? 'Seen, not trained' : 'From study')
          : displayStatus === 'hint'
            ? 'Components you already know'
            : 'Not marked yet';

  // Tokens live under .mn-root — portaling to document.body made --mn-surface
  // undefined, so the sheet was transparent and unreadable on dark grids.
  const portalRoot = (typeof document !== 'undefined' && document.querySelector('.mn-root'))
    || (typeof document !== 'undefined' ? document.body : null);

  const panelBg = 'var(--mn-surface)';
  const panelBg2 = 'var(--mn-surface-2)';

  const body = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Character ${item.char}`}
      onClick={(e) => e.stopPropagation()}
      className={`mn-card-lg${isDesktop ? '' : ' mn-sheet'}`}
      style={{
        background: panelBg,
        width: '100%',
        maxWidth: isDesktop ? 420 : undefined,
        overflow: isDesktop ? 'visible' : undefined,
        borderRadius: isDesktop ? 22 : '28px 28px 0 0',
        padding: isDesktop ? '22px 24px 24px' : undefined,
        boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
        color: 'var(--mn-text)',
        boxSizing: 'border-box',
        flexShrink: 0,
        animation: isDesktop
          ? 'mn-pop 320ms cubic-bezier(.2,.8,.2,1) both'
          : 'mn-sheet-up 340ms cubic-bezier(.2,.7,.2,1) both',
        border: `0.5px solid color-mix(in oklab, ${accent} 22%, transparent)`,
      }}
    >
      <div className={isDesktop ? undefined : 'mn-sheet-chrome'}>
        {!isDesktop && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
            <div style={{
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          </div>
        )}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12,
          marginBottom: isDesktop ? 4 : 0,
        }}>
          <div className="mn-eyebrow">{t('Character')}</div>
          <button
            type="button"
            className="mn-sheet-close mn-pressable"
            onClick={onClose}
            aria-label={t('Close')}
          >
            ✕
          </button>
        </div>
      </div>

      <div className={isDesktop ? undefined : 'mn-sheet-body'}>
      {/* Hero: glyph + reading */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16,
        padding: '14px 14px 16px',
        marginBottom: 14,
        borderRadius: 18,
        background: `color-mix(in oklab, ${accent} 10%, ${panelBg2})`,
        border: `0.5px solid color-mix(in oklab, ${accent} 28%, transparent)`,
      }}>
        <button
          type="button"
          data-testid="char-detail-hanzi"
          className="mn-char-hero"
          onClick={() => speak(item.char)}
          title={t('Play pronunciation')}
          aria-label={`Play ${item.char}`}
          style={{
            flexShrink: 0,
            borderRadius: 18,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
            lineHeight: 1, fontWeight: 500,
            background: panelBg,
            border: `1px solid color-mix(in oklab, ${accent} 40%, transparent)`,
            color: 'var(--mn-text)',
            cursor: 'pointer',
            boxShadow: '0 4px 16px color-mix(in oklab, var(--mn-text) 8%, transparent)',
            padding: 0,
          }}
        >
          {item.char}
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              fontFamily: 'var(--mn-font-mono)',
              fontSize: 20, fontWeight: 600, letterSpacing: '0.02em',
              color: 'var(--mn-text)',
              lineHeight: 1.2,
            }}>
              {item.pinyin || '—'}
            </div>
            <ListenButton onClick={() => speak(item.char)} size={32} />
          </div>
          {item.gloss && (
            <div style={{
              marginTop: 6, fontSize: 16, fontWeight: 600,
              color: 'var(--mn-text)', lineHeight: 1.3,
            }}>
              {item.gloss}
            </div>
          )}
          <div style={{
            marginTop: 8, fontSize: 12, color: 'var(--mn-text-3)',
            display: 'flex', flexWrap: 'wrap', gap: '4px 10px',
          }}>
            <span>#{item.rank}</span>
            <span>HSK {item.hskMin}+</span>
            <span>{item.wordCount} word{item.wordCount === 1 ? '' : 's'}</span>
          </div>
        </div>
      </div>

      {/* Status line — the one status control lives here */}
      <KnowledgeStatusLine
        level={displayStatus === 'hint' ? 'unseen' : charToInventory(status)}
        domain="characters"
        label={displayStatus === 'hint' ? STATUS_LABEL.hint : null}
        accent={accent}
        detail={exposure.seenCount > 0
          ? t('seen {n}×', { n: exposure.seenCount })
          : t(sourceLabel)}
        control={status === 'learning' && info.source === 'manual'
          ? 'undo'
          : (status === 'unknown' || status === 'exposed') ? 'know' : null}
        onKnow={onKnow}
        onUndo={onUndo}
      />

      {/* One primary (this character) + Write it */}
      <KnowledgeActions
        primary={practiseLaunch ? {
          label: t('Practise this character'),
          onClick: () => onStudyWord(practiseLaunch),
          testId: 'char-practise',
          hint: practiseLaunch.via
            ? t('Through {w} — it has no word of its own', { w: practiseLaunch.hanzi })
            : null,
        } : null}
        secondary={[{
          key: 'write',
          label: t('Write it'),
          onClick: () => setWriteOpenFor(writeOpen ? null : item.char),
          active: writeOpen,
          expandable: true,
          testId: 'char-write',
        }]}
      />
      {writeOpen && <CharStrokeOrder key={item.char} char={item.char} />}

      {/* Personal exposure — compact evidence from saved study words. */}
      <div style={{ marginBottom: 14 }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 8,
          marginBottom: 8,
        }}>
          <DetailMiniStat
            value={exposure.seenCount}
            label={exposure.seenCount === 1 ? 'time seen' : 'times seen'}
            color={accent}
            bg={panelBg2}
          />
          <DetailMiniStat
            value={exposure.wordCount}
            label={exposure.wordCount === 1 ? 'word' : 'words'}
            color="var(--mn-text)"
            bg={panelBg2}
          />
          <DetailMiniStat
            value={exposure.reviewReps}
            label={t('review reps')}
            color="var(--mn-text)"
            bg={panelBg2}
          />
        </div>
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: 6,
          minHeight: 26,
          alignItems: 'center',
        }}>
          {exposure.words.length > 0 ? exposure.words.map((w) => (
            <span
              key={w.id}
              title={`${w.hanzi} ${w.pinyin} · ${w.english}`}
              style={{
                display: 'inline-flex', alignItems: 'baseline', gap: 5,
                maxWidth: '100%',
                padding: '5px 8px', borderRadius: 8,
                background: panelBg2,
                border: '0.5px solid color-mix(in oklab, var(--mn-text) 8%, transparent)',
              }}
            >
              <span style={{
                fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
                fontSize: 14, fontWeight: 650, color: 'var(--mn-text)',
              }}>
                {w.hanzi}
              </span>
              <span className="mn-mono" style={{ fontSize: 11, color: 'var(--mn-text-2)' }}>
                {w.reviewReps > 0 ? `${w.reviewReps}×` : 'seen'}
              </span>
            </span>
          )) : (
            <span className="mn-caption" style={{ fontSize: 12 }}>
              {t('No saved study words yet')}
            </span>
          )}
        </div>
      </div>

      <CharPartsPanel
        key={item.char}
        char={item.char}
        statusMap={statusMap}
        panelBg2={panelBg2}
        onOpen={onSelectChar}
      />


      {/* Look-alikes — same map, easy to confuse */}
      {lookAlikes.length > 0 && (
        <div style={{ marginBottom: 18 }}>
          <div className="mn-eyebrow" style={{ marginBottom: 10 }}>{t('Looks like')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {lookAlikes.map((la) => (
              <button
                key={la.char}
                type="button"
                onClick={() => {
                  speak(la.char);
                  onSelectChar?.(la.char);
                }}
                title={`#${la.rank} ${la.pinyin} ${la.gloss} · open`}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  gap: 2, minWidth: 56, padding: '8px 8px 6px', borderRadius: 12,
                  background: panelBg2,
                  border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  cursor: 'pointer', color: 'inherit',
                }}
              >
                <span style={{
                  fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
                  fontSize: 26, lineHeight: 1, fontWeight: 500,
                }}>{la.char}</span>
                <span className="mn-pinyin" style={{
                  fontSize: 11, color: 'var(--mn-text-2)',
                }}>{la.pinyin || '—'}</span>
              </button>
            ))}
          </div>
          <div className="mn-callout" style={{ marginTop: 8, color: 'var(--mn-text-3)', fontSize: 12 }}>
            Tap to open & compare with {item.char}
          </div>
        </div>
      )}

      {words.length > 0 && (
        <div>
          <div className="mn-eyebrow" style={{ marginBottom: 10 }}>
            {t('In vocab')}
            <span style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>
              {' · '}HSK {(preferHsk && preferHsk.length) ? preferHsk.join('/') : '1–3'} first
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {words.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onStudyWord?.({ id: w.id, hanzi: w.hanzi })}
                disabled={!onStudyWord}
                style={{
                  display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center',
                  padding: '11px 12px', borderRadius: 12, textAlign: 'left',
                  background: panelBg2,
                  border: '0.5px solid color-mix(in oklab, var(--mn-text) 8%, transparent)',
                  cursor: onStudyWord ? 'pointer' : 'default',
                  color: 'inherit',
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <span style={{
                    fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
                    fontWeight: 600, fontSize: 16, color: 'var(--mn-text)',
                  }}>{w.hanzi}</span>
                  {' '}
                  <span style={{
                    fontFamily: 'var(--mn-font-mono)', fontSize: 12, color: 'var(--mn-text-2)',
                  }}>{w.pinyin}</span>
                </span>
                <span style={{
                  fontSize: 12, color: 'var(--mn-text-3)', textAlign: 'right', flexShrink: 0,
                  maxWidth: '46%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>{w.english}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      </div>
    </div>
  );

  if (!portalRoot) return null;

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 70,
        background: 'rgba(0, 0, 0, 0.55)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: isDesktop ? 'safe center' : 'flex-end',
        justifyContent: 'center',
        padding: isDesktop ? 24 : 0,
        // Sheet body scrolls; scrim must not steal the dismiss affordance.
        overflow: 'hidden',
        overscrollBehavior: 'contain',
        animation: 'mn-scrim-in 200ms ease-out both',
      }}
    >
      {body}
    </div>,
    portalRoot,
  );
}

/** Long-press helper: returns event handlers bound to `item`. */
function useLongPress(onLong, ms = 480) {
  return useCallback((item) => {
    let timer = null;
    let fired = false;
    return {
      onTouchStart: () => {
        fired = false;
        timer = setTimeout(() => {
          fired = true;
          onLong(item);
        }, ms);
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
    };
  }, [onLong, ms]);
}
