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
  detailComponentsOf,
} from './charLedger.js';
import { computeFullCoverage, studyNextSuggestions } from './charCoverage.js';
import { resolveLaunchWord } from './charFrontier.js';
import {
  CHAR_COMPONENTS,
  charPassesLenses,
} from './charGroups.js';
import HelpTip from './HelpTip.jsx';
import { speak } from './audio.js';
import { foldPinyin } from './pinyinTone.js';
import { INVENTORY_ACCENT } from './inventoryStatus.js';
import InventoryLegend from './InventoryLegend.jsx';
import { CONFUSABLE_MAP } from '../constants/confusables.js';
import { currentHskTarget } from './data.js';
import { useUiLanguage } from './useUiLanguage.js';
import FilterSelect from './FilterSelect.jsx';
import KnowledgeLenses from './KnowledgeLenses.jsx';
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
  { key: 'unknown', label: 'Not known' },
  { key: 'exposed', label: 'Exposed' },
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

  const rail = (
    <>
      <ProgressCard counts={counts} />
      <CoverageCard coverage={coverage} />
      <StudyNextCard
        suggestions={suggestions}
        learningCount={counts.learning || 0}
        onStudyWord={onStudyWord}
        onDiscoverChars={onDiscoverChars}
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
        padding: isDesktop ? 0 : '12px 16px 8px',
        minWidth: 0,
        width: '100%',
        height: isDesktop ? '100%' : undefined,
        boxSizing: 'border-box',
      }}
    >
      <div className="mn-inv-chrome">
        <div className="mn-inv-title-row" style={isDesktop ? undefined : {
          display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8,
        }}>
          {onSelectLens ? (
            <KnowledgeLenses
              active="characters"
              onSelect={onSelectLens}
              trailing={(
                <HelpTip title={t('Characters')}>
                  Frequency-ordered HSK glyphs. Tap opens detail; hold (or right-click) cycles Unknown → Exposed → Learning → Learned. Orange = exposed (seen, not trained). Marks are a manual self-assessment — they never change SRS grading or count toward Progress “Mastered,” which is only earned through Study. HSK, status, component, and frequency are the dropdowns.
                </HelpTip>
              )}
            />
          ) : (
            <div className="mn-display" style={{
              display: 'inline-flex', alignItems: 'center', gap: 8,
              fontSize: isDesktop ? undefined : 22, lineHeight: 1.15,
            }}>
              {t('Characters')}
              <HelpTip title={t('Characters')}>
                Frequency-ordered HSK glyphs. Tap opens detail; hold (or right-click) cycles Unknown → Exposed → Learning → Learned. Orange = exposed (seen, not trained). Marks are a manual self-assessment — they never change SRS grading or count toward Progress “Mastered,” which is only earned through Study. HSK, status, component, and frequency are the dropdowns.
              </HelpTip>
            </div>
          )}
          {isDesktop && (
            <div className="mn-inv-legend" style={{ padding: 0 }}>
              <InventoryLegend domain="characters" style={{ padding: 0 }} />
            </div>
          )}
        </div>

        {quest && QUEST_COPY[quest] && (
          <div
            style={{
              marginBottom: 8,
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

        <div
          className={isDesktop ? 'mn-inv-toolbar' : 'mn-inv-toolbar-compact'}
          style={isDesktop ? undefined : {
            display: 'flex', flexWrap: 'nowrap', gap: 8, alignItems: 'center',
          }}
        >
          <div className="mn-search" style={isDesktop ? undefined : { flex: '1 1 auto', minWidth: 0, height: 44, minHeight: 44 }}>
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
                  return { value: f.key, label: `${f.label} (${n})` };
                })}
              />
              {partsKnownCount > 0 && (
                <button
                  type="button"
                  className="mn-pressable"
                  onClick={selectPartsKnown}
                  title={t('Characters whose components are already Learning or Learned')}
                  aria-pressed={partsKnownActive}
                  style={{
                    flexShrink: 0, height: 32, padding: '0 10px', borderRadius: 10,
                    fontSize: 13, fontWeight: 550,
                    border: '0.5px solid var(--mn-divider)',
                    background: partsKnownActive
                      ? 'color-mix(in oklab, var(--mn-tint) 12%, transparent)'
                      : 'var(--mn-surface-2)',
                    color: partsKnownActive ? 'var(--mn-tint)' : 'var(--mn-text-2)',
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
              <span className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 12, flexShrink: 0 }}>
                {visible.length} · click detail · right-click cycle
              </span>
            </>
          )}
          {!isDesktop && (
            <>
              <span className="mn-callout" style={{
                color: 'var(--mn-text-3)', fontSize: 12, flexShrink: 0,
                fontVariantNumeric: 'tabular-nums',
              }}>
                {visible.length}
              </span>
              {partsKnownCount > 0 && (
                <button
                  type="button"
                  onClick={selectPartsKnown}
                  className="mn-pressable"
                  aria-pressed={partsKnownActive}
                  title={t('Characters whose components are already Learning or Learned')}
                  style={{
                    flexShrink: 0, height: 44, minHeight: 44, padding: '0 12px', borderRadius: 999,
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    fontSize: 13, fontWeight: 650,
                    background: partsKnownActive
                      ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                      : 'var(--mn-surface-2)',
                    color: partsKnownActive ? 'var(--mn-tint)' : 'var(--mn-text-2)',
                    border: '0.5px solid var(--mn-divider)',
                  }}
                >
                  Parts known {partsKnownCount}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFiltersOpen(true)}
                className="mn-pressable"
                aria-expanded={filtersOpen}
                aria-haspopup="dialog"
                data-testid="char-filters-btn"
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
                <CharFilterGlyph size={13} />
                Filters
                {filterActiveCount > 0 && (
                  <span style={{
                    fontVariantNumeric: 'tabular-nums', fontSize: 11, fontWeight: 700,
                    minWidth: 16, height: 16, borderRadius: 999,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: 'var(--mn-tint)', color: '#fff', padding: '0 4px',
                  }}>{filterActiveCount}</span>
                )}
              </button>
            </>
          )}
        </div>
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

      <div className="mn-inv-body">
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
            <div
              data-testid="char-empty"
              style={{ padding: '28px 16px 8px', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}
            >
              <div className="mn-title-1" style={{ fontSize: 18, marginBottom: 8 }}>
                {t('Nothing in this slice')}
              </div>
              <p className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 16, lineHeight: 1.5 }}>
                {t('These filters hide every character right now. Widen them to see the grid again.')}
              </p>
              <button
                type="button"
                className="mn-cta"
                data-testid="char-show-all"
                onClick={showAllCharacters}
                style={{ height: 40, minWidth: 160, fontSize: 14 }}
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
            isDesktop={isDesktop}
            onClose={closeDetail}
            onCycle={() => { cycleCharStatus(detail.char, srsMap); bump(); }}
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
                {f.label} ({n})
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

function ProgressCard({ counts }) {
  const { t } = useUiLanguage();
  return (
    <div className="mn-card" style={{ padding: '10px 12px', overflow: 'hidden' }}>
      <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Progress')}</div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 10px' }}>
        <Stat n={counts.learned} label={t('Learned')} color={STATUS_ACCENT.learned} />
        <Stat n={counts.learning} label={t('Learning')} color={STATUS_ACCENT.learning} />
        <Stat n={counts.exposed || 0} label={t('Exposed')} color={STATUS_ACCENT.exposed} />
        <Stat n={counts.unknown} label={t('Not known')} color={STATUS_ACCENT.unknown} />
      </div>
    </div>
  );
}

function Stat({ n, label, color }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{
        fontSize: 18,
        fontWeight: 700,
        color: color || 'var(--mn-text)',
        lineHeight: 1.1,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {n}
      </div>
      <div style={{
        fontSize: 10, color: 'var(--mn-text-3)', marginTop: 2,
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>
        {label}
      </div>
    </div>
  );
}

function CoverageCard({ coverage }) {
  const { t } = useUiLanguage();
  const learnedText = coverage.tokenPct || 0;
  const learningText = coverage.learningTokenPct || 0;
  return (
    <div className="mn-card" style={{
      padding: '12px',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      gap: 8,
      boxSizing: 'border-box',
    }}>
      <div className="mn-eyebrow" style={{
        alignSelf: 'stretch', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 0,
      }}>
        {t('Coverage')}
        <HelpTip text="Share of HSK 1–3 character occurrences by status: green is Learned and blue is Learning. Not the same as words studied." />
      </div>

      {/* Reading-coverage ring — larger so the rail’s main signal is readable */}
      <CoverageRing learnedValue={learnedText} learningValue={learningText} size={112} stroke={10} />

      <div style={{ textAlign: 'center', width: '100%' }}>
        <div style={{
          fontSize: 12, fontWeight: 600, color: 'var(--mn-text)', lineHeight: 1.3,
        }}>
          {coverage.learnedCount} learned · {pct(learnedText)} of text
        </div>
        <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--mn-text-2)', marginTop: 2, lineHeight: 1.3 }}>
          {coverage.learningCount} learning · {pct(learningText)} of text
        </div>
        {coverage.wordPct > 0 && (
          <div style={{ fontSize: 11, color: 'var(--mn-text-3)', marginTop: 2, lineHeight: 1.3 }}>
            {pct(coverage.wordPct)} of words fully readable
          </div>
        )}
      </div>

    </div>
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

function CoverageRing({ learnedValue, learningValue = 0, size = 88, stroke = 8 }) {
  const { t } = useUiLanguage();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const learned = Math.max(0, Math.min(1, learnedValue || 0));
  const learning = Math.max(0, Math.min(1 - learned, learningValue || 0));
  const combined = learned + learning;
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="color-mix(in oklab, var(--mn-text) 10%, transparent)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="var(--mn-tint)" strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c * (1 - combined)}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 500ms ease' }}
        />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none"
          stroke="var(--mn-success)" strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c * (1 - learned)}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 500ms ease' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{
          fontFamily: 'var(--mn-font-mono)', fontWeight: 700, fontSize: size >= 100 ? 22 : 16,
          color: 'var(--mn-text)', fontVariantNumeric: 'tabular-nums',
          lineHeight: 1,
        }}>
          {pct(combined).replace('%', '')}
          <span style={{ fontSize: size >= 100 ? 13 : 11, fontWeight: 600 }}>%</span>
        </span>
        <span style={{
          fontSize: size >= 100 ? 10 : 9, color: 'var(--mn-text-3)',
          letterSpacing: '0.04em', marginTop: 2,
        }}>{t('IN PROGRESS')}</span>
      </div>
    </div>
  );
}

function StudyNextCard({
  suggestions,
  learningCount = 0,
  onStudyWord,
  onDiscoverChars,
  onNotebookCopy,
  onReviewLearning,
  onOpenDetail,
  onMark,
  overlayOpen,
}) {
  const { t } = useUiLanguage();
  const hasReview = !!(onReviewLearning && learningCount > 0);
  const ctaBase = {
    width: '100%', height: 40, fontSize: 14, marginBottom: 10,
    color: 'var(--mn-skill-writing)',
  };
  return (
    <div className="mn-card" style={{ padding: '14px 16px', overflow: 'hidden' }}>
      <div className="mn-eyebrow" style={{ marginBottom: 10 }}>{t('Study next')}</div>
      {hasReview && (
        <button
          type="button"
          className="mn-cta mn-pressable"
          disabled={overlayOpen}
          onClick={() => onReviewLearning()}
          style={{
            ...ctaBase,
            background: 'color-mix(in oklab, var(--mn-skill-writing) 22%, var(--mn-surface))',
            border: '0.5px solid color-mix(in oklab, var(--mn-skill-writing) 42%, transparent)',
            fontWeight: 650,
          }}
        >
          {/* No live count here — learningCount recomputes on every SRS save
              anywhere in the app (any card graded, any word marked), so a
              number on this button visibly ticked up/down mid-session. It's
              a nav CTA, not a live counter. */}
          Review Learning
        </button>
      )}
      {onNotebookCopy && learningCount > 0 && (
        <button
          type="button"
          className="mn-cta mn-pressable"
          disabled={overlayOpen}
          onClick={() => onNotebookCopy()}
          style={{
            ...ctaBase,
            background: 'color-mix(in oklab, var(--mn-skill-writing) 12%, var(--mn-surface))',
            border: '0.5px solid color-mix(in oklab, var(--mn-skill-writing) 30%, transparent)',
          }}
        >
          {t('Handwriting')}
        </button>
      )}
      {onDiscoverChars && (
        <button
          type="button"
          className="mn-cta mn-pressable"
          disabled={overlayOpen}
          onClick={() => onDiscoverChars()}
          style={{
            ...ctaBase,
            background: 'color-mix(in oklab, var(--mn-skill-writing) 8%, var(--mn-surface))',
            border: '0.5px solid color-mix(in oklab, var(--mn-skill-writing) 24%, transparent)',
          }}
        >
          {t('Learn new characters')}
        </button>
      )}
      {suggestions.length === 0 ? (
        <div style={{ fontSize: 13, color: 'var(--mn-text-3)' }}>
          {hasReview || onDiscoverChars || onNotebookCopy
            ? 'Or mark glyphs above · all set in this slice.'
            : 'All set in this range.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {suggestions.map((s) => (
            <button
              key={s.char}
              type="button"
              className="mn-row-tap mn-pressable"
              onClick={() => {
                const w = resolveLaunchWord(s.singleIds?.[0], s.char);
                if (w && onStudyWord) {
                  onStudyWord({ id: w.id, hanzi: w.hanzi });
                } else if (s.singleIds?.[0] && onStudyWord) {
                  onStudyWord({ id: s.singleIds[0], hanzi: s.char });
                } else {
                  onOpenDetail?.(s.char);
                }
              }}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '8px 8px', borderRadius: 12, textAlign: 'left',
                border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
                background: 'var(--mn-surface-2)',
                cursor: 'pointer', width: '100%',
                boxSizing: 'border-box',
                minWidth: 0,
              }}
            >
              <span
                onClick={(e) => { e.stopPropagation(); onMark?.(s.char); }}
                style={{
                  width: 36, height: 36, borderRadius: 10,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 20,
                  fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
                  background: 'var(--mn-surface)',
                  border: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)',
                  flexShrink: 0,
                }}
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
                  display: 'block', marginTop: 2, fontSize: 11, color: 'var(--mn-text-3)',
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
  unknown: 'Not known',
  hint: 'Parts known',
  exposed: 'Exposed',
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

function DetailSheet({
  item, status, srsMap, isDesktop, onClose, onCycle, onStudyWord, preferHsk,
  paintStatus = null, onSelectChar,
}) {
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

  // Structural parts only (IDS) — no radical-family dump that bloated the sheet.
  const components = useMemo(() => {
    return detailComponentsOf(item.char).map((g) => {
      const meta = CHAR_BY_GLYPH[g];
      return {
        key: `g-${g}`,
        glyph: g,
        meaning: meta?.gloss || '',
        pinyin: meta?.pinyin || '',
      };
    });
  }, [item.char]);
  const canStudyStandalone = !!(item.singleIds?.[0] && onStudyWord);
  const info = useMemo(() => charStatusInfo(item.char, srsMap), [item.char, srsMap, status]);
  const exposure = useMemo(() => charExposureStats(item.char, srsMap, 4), [item.char, srsMap]);
  // Visual paint may be "hint" while domain status stays unknown.
  const displayStatus = paintStatus || status;
  const accent = STATUS_ACCENT[displayStatus] || STATUS_ACCENT.unknown;
  const statusActionLabel = charLearningActionLabel(status);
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
        display: 'flex', alignItems: 'center', gap: 16,
        padding: '14px 14px 16px',
        marginBottom: 14,
        borderRadius: 18,
        background: `color-mix(in oklab, ${accent} 10%, ${panelBg2})`,
        border: `0.5px solid color-mix(in oklab, ${accent} 28%, transparent)`,
      }}>
        <button
          type="button"
          onClick={() => speak(item.char)}
          title={t('Play pronunciation')}
          aria-label={`Play ${item.char}`}
          style={{
            width: 84, height: 84, flexShrink: 0,
            borderRadius: 18,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
            fontSize: 48, lineHeight: 1, fontWeight: 500,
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
          <div style={{
            fontFamily: 'var(--mn-font-mono)',
            fontSize: 20, fontWeight: 600, letterSpacing: '0.02em',
            color: 'var(--mn-text)',
            lineHeight: 1.2,
          }}>
            {item.pinyin || '—'}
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

      {/* Status row */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center',
        marginBottom: 16,
      }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          padding: '5px 11px', borderRadius: 999,
          background: `color-mix(in oklab, ${accent} 16%, ${panelBg2})`,
          color: accent, fontSize: 12, fontWeight: 600,
        }}>
          <span aria-hidden="true" style={{
            width: 7, height: 7, borderRadius: 99, background: accent, flexShrink: 0,
          }} />
          {STATUS_LABEL[displayStatus] || displayStatus}
        </span>
        <span style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>{sourceLabel}</span>
      </div>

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

      {/* Actions */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="mn-pill mn-pressable"
          onClick={onCycle}
          style={{
            background: panelBg2, flex: '1 1 auto', justifyContent: 'center',
            height: 44, minHeight: 44, boxSizing: 'border-box',
          }}
        >
          {statusActionLabel}
        </button>
      </div>
      {canStudyStandalone && (
        <button
          type="button"
          className="mn-cta"
          style={{ width: '100%', height: 46, fontSize: 15, marginBottom: 18 }}
          onClick={() => {
            const w = resolveLaunchWord(item.singleIds?.[0], item.char);
            onStudyWord({ id: w?.id || item.singleIds[0], hanzi: w?.hanzi || item.char });
          }}
        >
          {t('Study this meaning')}
        </button>
      )}
      {!canStudyStandalone && words.length > 0 && (
        <div className="mn-callout" style={{ marginBottom: 14, color: 'var(--mn-text-3)', fontSize: 12 }}>
          {t('No standalone meaning in the bank — study a related word below.')}
        </div>
      )}

      {/* Components — compact chips (glyph + gloss + pinyin), IDS-only */}
      {components.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Parts')}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {components.map((row) => (
              <button
                key={row.key}
                type="button"
                onClick={() => {
                  speak(row.glyph);
                  onSelectChar?.(row.glyph);
                }}
                title={row.meaning ? `${row.glyph} ${row.pinyin} ${row.meaning}` : row.glyph}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  padding: '5px 9px 5px 6px', borderRadius: 999,
                  background: panelBg2,
                  border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  cursor: 'pointer', color: 'inherit',
                  maxWidth: '100%',
                }}
              >
                <span style={{
                  fontFamily: 'var(--mn-font-hanzi, "PingFang SC", sans-serif)',
                  fontSize: 16, lineHeight: 1, fontWeight: 600,
                }}>
                  {row.glyph}
                </span>
                {row.pinyin && (
                  <span className="mn-pinyin" style={{
                    fontSize: 11, color: 'var(--mn-text-2)',
                  }}>
                    {row.pinyin}
                  </span>
                )}
                {row.meaning && (
                  <span style={{
                    fontSize: 11, color: 'var(--mn-text-3)',
                    maxWidth: 88, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    {row.meaning}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}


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
