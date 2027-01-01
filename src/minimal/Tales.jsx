import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import stories from '../stories.json';
import { speakTale, playConversation, stopConversation, assignStoryVoices } from './audio.js';
import { assignStorySpeakerTints } from '../utils/taleVoices.js';
import { smoothScrollToCenter } from '../utils/smoothScroll.js';
import HelpTip from './HelpTip.jsx';
import TaleSceneImage from './TaleSceneImage.jsx';
import { knownShare, UNLOCK_THRESHOLD, taleSize, SIZE_META, topicMeta, taleTopics, markTaleOpened, getReleasedIds } from '../utils/tales.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import { useListNav } from './keyboard/useListNav.js';
import { markTaleStorySeen } from './data.js';
import { isHskLevelLocked } from './plan.js';
import { logEvent } from '../firebase';
import { annotateTaleLine, taleCharStats } from './taleCharHighlight.js';
import { useUiLanguage } from './useUiLanguage.js';
import { glossForLang } from '../utils/glossLang.js';
import TalesQuiz from './TalesQuiz.jsx';
import { quizForStory } from './taleQuiz.js';

// How many more of a tale's unique words must be studied before it becomes
// eligible to unlock (the unlock MODEL itself lives in utils/tales.js and is
// untouched here — this is presentational, mirroring knownShare's word grammar
// to turn its 0–1 share into a concrete "N more words" hint on locked cards).
function wordsToUnlock(story, srsMap) {
  const seen = new Map();
  for (const line of story.sentences || []) {
    for (const tok of segmentSentence(line.zh)) {
      if (tok.type === 'word' && !seen.has(tok.text)) {
        seen.set(tok.text, tok.vocabIds.some(id => srsMap?.[id]?.lastSeen > 0));
      }
    }
  }
  const total = seen.size;
  let known = 0;
  for (const k of seen.values()) if (k) known++;
  const needed = Math.max(0, Math.ceil(UNLOCK_THRESHOLD * total) - known);
  return { total, known, needed };
}

// Tales — short Chinese dialogues read sentence-by-sentence.  Two views:
//   - List of all 15 stories (filter by HSK)
//   - Reader for one story with pinyin toggle and per-line audio.
// Self-contained: doesn't write to SRS.  Read-progress is a small local
// flag set keyed in localStorage — purely a "have I finished this" marker.

const HSK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 1, label: 'HSK 1' },
  { key: 2, label: 'HSK 2' },
  { key: 3, label: 'HSK 3' },
];

const SIZE_FILTERS = [
  { key: 'all', label: 'Any length' },
  { key: 'short', label: 'Short' },
  { key: 'medium', label: 'Medium' },
  { key: 'long', label: 'Long' },
];

const READ_KEY = 'hanzi_tales_read';
// Preference: underline glyphs not yet "learned" on the Characters map.
// Not learning progress — survives clear-progress like theme / pinyin prefs.
const HIGHLIGHT_UNKNOWN_KEY = 'hanzi_tales_highlight_unknown';

// List (compact rows, default) vs big illustrated cards. Display preference only —
// survives clear-progress like theme / pinyin prefs.
const VIEW_KEY = 'hanzi_tales_view';
function loadView() {
  try { return localStorage.getItem(VIEW_KEY) === 'cards' ? 'cards' : 'list'; } catch { return 'list'; }
}

function loadRead() {
  try {
    const arr = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
}
function saveRead(set) {
  try { localStorage.setItem(READ_KEY, JSON.stringify([...set])); } catch {}
}

function loadHighlightUnknown() {
  try { return localStorage.getItem(HIGHLIGHT_UNKNOWN_KEY) === '1'; } catch { return false; }
}
function saveHighlightUnknown(on) {
  try { localStorage.setItem(HIGHLIGHT_UNKNOWN_KEY, on ? '1' : '0'); } catch { /* */ }
}

// The list and the Reader render inside the SAME `.mn-scroll` container, so a
// list scrolled halfway down would otherwise carry its offset into the story
// (opening it "almost at the end"). We reset on open and restore on back.
const getScroller = () => (typeof document !== 'undefined' ? document.querySelector('.mn-scroll') : null);

export default function Tales({ isDesktop, highlightIds = [], srsMap = {}, onProGate, overlayOpen = false, openTaleId = null, onConsumeOpenTale = null }) {
  const { t, lang } = useUiLanguage();
  const [view, setViewState] = useState(loadView);
  const setView = (v) => { setViewState(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* storage unavailable */ } };
  const listView = view === 'list';
  const [hsk, setHsk] = useState('all');
  const [size, setSize] = useState('all');
  const [topic, setTopic] = useState('all');
  const [story, setStory] = useState(null);
  // Keyboard row-highlight index into the unlocked (`shown`) grid — -1 until the
  // learner arrows in. Desktop-only nav; see useListNav below.
  const [taleIndex, setTaleIndex] = useState(-1);
  const [read, setRead] = useState(loadRead);
  // Tales flagged "New" by the unlock notification the learner just tapped.
  // Held in local state so opening one clears its badge in-place — the answer
  // to "where do I go" stays visible until each new tale has been visited.
  const [newIds, setNewIds] = useState(() => new Set(highlightIds));

  // A tale opens only once enough of its words have been studied. Locked tales
  // still render — greyed, with a progress bar — so the learner can see what's
  // ahead and what it takes to reach it.
  // "Unlocked" here means RELEASED (handed to the learner), not merely eligible.
  // Releases are paced to ~one a day (see utils/tales.js collectNewlyUnlocked),
  // so the grid grows steadily instead of dumping every eligible tale at once.
  const unlockState = useMemo(() => {
    const released = new Set(getReleasedIds());
    const map = {};
    for (const s of stories) map[s.id] = { unlocked: released.has(s.id), share: knownShare(s, srsMap) };
    return map;
  }, [srsMap, highlightIds]);

  const listScrollRef = useRef(0);
  // Fresh mount (incl. the Home "Continue" CTA, where .mn-scroll still holds the
  // previous tab's offset) starts at the top; opening/closing a story below.
  useLayoutEffect(() => { const sc = getScroller(); if (sc) sc.scrollTop = 0; }, []);
  const storyOpen = !!story;
  const wasOpenRef = useRef(false);
  useLayoutEffect(() => {
    const sc = getScroller();
    if (storyOpen) { if (sc) sc.scrollTop = 0; }
    else if (wasOpenRef.current && sc) {
      // Back: keep the list where it was. Re-apply next frame in case the first
      // layout pass was still shorter than the saved offset (the browser clamps).
      sc.scrollTop = listScrollRef.current;
      const raf = requestAnimationFrame(() => { sc.scrollTop = listScrollRef.current; });
      wasOpenRef.current = storyOpen;
      return () => cancelAnimationFrame(raf);
    }
    wasOpenRef.current = storyOpen;
    return undefined;
  }, [storyOpen, story?.id]);

  const openStory = (s) => {
    // HSK 2/3 tales are Pro: a free user taps into the paywall, not the reader.
    if (isHskLevelLocked(s.hsk)) { onProGate?.(s.hsk); return; }
    if (!unlockState[s.id]?.unlocked) return;
    if (newIds.has(s.id)) {
      setNewIds(prev => { const next = new Set(prev); next.delete(s.id); return next; });
    }
    // Stamp the read so its "rusty" clock restarts — re-reading refreshes
    // recency the same way reviewing a word does (see utils/tales.js).
    markTaleOpened(s.id);
    if (!story) listScrollRef.current = getScroller()?.scrollTop || 0;
    setStory(s);
  };

  useEffect(() => {
    if (!openTaleId) return;
    const s = stories.find((x) => x.id === openTaleId);
    onConsumeOpenTale?.();
    if (s) openStory(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openTaleId]);

  const toggleRead = (id) => {
    setRead(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else { next.add(id); logEvent('tale_complete', { id }); }
      saveRead(next);
      return next;
    });
  };

  // Topics present across the library, for the compact topic dropdown.
  const topicOptions = useMemo(
    () => [{ key: 'all', label: 'All topics', emoji: '' },
           ...taleTopics(stories).map(t => ({ key: t, ...topicMeta(t) }))],
    [],
  );

  const filtered = useMemo(() => {
    const list = stories.filter(s =>
      (hsk === 'all' || s.hsk === hsk) &&
      (size === 'all' || taleSize(s) === size) &&
      (topic === 'all' || s.topic === topic)
    );
    // Float newly-unlocked tales to the top so they're the first thing seen.
    return [...list].sort((a, b) => (newIds.has(b.id) ? 1 : 0) - (newIds.has(a.id) ? 1 : 0));
  }, [hsk, size, topic, newIds]);

  // Split the filtered tales into ones the learner can open now and ones still
  // locked. Locked tales are no longer hidden behind anonymous placeholders —
  // each renders as a SEALED card (ghosted cover + wax seal + a concrete
  // "N more words" hint) so the learner sees a library to work toward, with the
  // closest-to-unlocking tales shown first.
  const shown = useMemo(
    () => filtered.filter(s => unlockState[s.id]?.unlocked),
    [filtered, unlockState],
  );
  const lockedAll = useMemo(
    () => filtered
      .filter(s => !unlockState[s.id]?.unlocked)
      // Nearest-to-unlock first: the shrinking-distance story is more motivating
      // than curriculum order for the locked tail.
      .sort((a, b) => (unlockState[b.id]?.share || 0) - (unlockState[a.id]?.share || 0)),
    [filtered, unlockState],
  );

  // The grid is responsive (auto-fill), so the live column count depends on the
  // viewport. We measure it so placeholders can complete the final row rather
  // than leaving a ragged edge (e.g. 4 unlocked + 2 locked on a 4-wide grid).
  const gridRef = useRef(null);
  const [cols, setCols] = useState(isDesktop ? 4 : 1);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const tpl = getComputedStyle(el).gridTemplateColumns;
      const n = tpl ? tpl.split(' ').filter(Boolean).length : 1;
      setCols(Math.max(1, n));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown.length, lockedAll.length, view]);

  // How many locked (sealed) tales to surface: enough to complete the grid to a
  // tidy two rows' worth of tiles (unlocked + sealed together), then round up to
  // a whole number of rows so the edge never looks ragged. Capped by how many
  // tales actually remain locked. Mobile (1-col) just shows a few teasers.
  const perRow = Math.max(1, cols);
  const minTiles = perRow === 1 ? 3 : perRow * 2;
  const target = perRow === 1
    ? Math.max(shown.length, minTiles)
    : Math.ceil(Math.max(shown.length, minTiles) / perRow) * perRow;
  const sealedCount = Math.min(lockedAll.length, Math.max(0, target - shown.length));
  const sealedShown = lockedAll.slice(0, sealedCount);
  const lockedHidden = lockedAll.length - sealedShown.length;

  const newCount = shown.reduce((n, s) => n + (newIds.has(s.id) ? 1 : 0), 0);
  const unlockedTotal = stories.reduce((n, s) => n + (unlockState[s.id]?.unlocked ? 1 : 0), 0);
  const filtersActive = hsk !== 'all' || size !== 'all' || topic !== 'all';
  const gridEmpty = shown.length === 0 && sealedShown.length === 0;
  const resetFilters = () => { setHsk('all'); setSize('all'); setTopic('all'); };

  // Keyboard navigation over the unlocked tale grid (desktop). ↑↓ / j k / Home /
  // End highlight a card; Enter opens it (openStory routes Pro-locked tales to
  // the paywall, same as a click). Stands down in the reader and under overlays.
  useListNav({
    items: shown,
    index: taleIndex,
    setIndex: setTaleIndex,
    enabled: isDesktop && !story && !overlayOpen && shown.length > 0,
    onActivate: (s) => openStory(s),
    getRowEl: (s, i) => gridRef.current?.querySelector(`[data-tale-index="${i}"]`),
  });

  if (story) {
    return (
      <Reader
        story={story}
        onClose={() => setStory(null)}
        isDesktop={isDesktop}
        isRead={read.has(story.id)}
        onToggleRead={() => toggleRead(story.id)}
        srsMap={srsMap}
        overlayOpen={overlayOpen}
      />
    );
  }

  const readCount = stories.reduce((n, s) => n + (read.has(s.id) ? 1 : 0), 0);

  return (
    <div className="mn-enter" data-tour="tales-grid">
      <div style={{ padding: isDesktop ? '4px 0 4px' : '12px 20px 4px' }}>
        <div className="mn-display" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {t('Tales')}
          <HelpTip title={t('Tales')} size={17}>
            Short stories written entirely from HSK 1–3 words, so you read real Chinese — not flashcards — without constantly hitting unknown characters. Reading in context is how words stop being isolated facts and start feeling natural. Tap any sentence to hear it; new tales unlock as you study.
          </HelpTip>
        </div>
        <div className="mn-caption" style={{ marginTop: 4 }}>
          {newCount > 0
            ? `${newCount} newly unlocked · marked below`
            : readCount > 0
            ? `${readCount} of ${stories.length} read`
            : unlockedTotal > 0
            ? `${unlockedTotal} of ${stories.length} unlocked · keep studying for more`
            : `Study meanings to unlock your first tale`}
        </div>
      </div>

      {/* Filters: two compact rows of one shared chip height (.mn-tales-chip, 32px).
          Row 1 = level; row 2 = length + topic. Rows scroll sideways, chips never wrap.
          Guard: e2e/tales-filters.spec.js. */}
      <div className="mn-tales-chips" data-tales-filter-row="level">
        {HSK_FILTERS.map(f => (
          <button
            key={f.key}
            onClick={() => setHsk(f.key)}
            className={`mn-pill mn-pressable mn-tales-chip${hsk === f.key ? ' is-on' : ''}`}
          >
            {f.label}
          </button>
        ))}
        {/* List / cards toggle lives on this existing row (no extra bar). */}
        <div className="mn-tales-view" role="group" aria-label={t('Tales view')}>
          {[['list', t('List view'), <path key="l" d="M2 4h10M2 7h10M2 10h10" />],
            ['cards', t('Card view'), <path key="c" d="M2 2.5h4v4H2zM8 2.5h4v4H8zM2 8.5h4v3H2zM8 8.5h4v3H8z" />]].map(([key, label, icon]) => (
            <button
              key={key}
              type="button"
              data-tales-view={key}
              aria-pressed={view === key}
              aria-label={label}
              title={label}
              onClick={() => setView(key)}
              className={`mn-tales-view-btn${view === key ? ' is-on' : ''}`}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icon}</svg>
            </button>
          ))}
        </div>
      </div>

      {/* Length + topic: two dropdowns sharing the chip height, always fully visible. */}
      <div className="mn-tales-chips" data-tales-filter-row="length">
        <div className="mn-tales-select-wrap">
          <select
            value={size}
            onChange={e => setSize(e.target.value)}
            aria-label={t('Filter tales by length')}
            className={`mn-pill mn-tales-chip mn-tales-select${size !== 'all' ? ' is-on' : ''}`}
          >
            {SIZE_FILTERS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
          </select>
          <span aria-hidden="true" className="mn-tales-caret">▼</span>
        </div>
        <div className="mn-tales-select-wrap">
          <select
            value={topic}
            onChange={e => setTopic(e.target.value)}
            aria-label={t('Filter tales by topic')}
            className={`mn-pill mn-tales-chip mn-tales-select${topic !== 'all' ? ' is-on' : ''}`}
          >
            {topicOptions.map(o => (
              <option key={o.key} value={o.key}>
                {o.emoji ? `${o.emoji} ${o.label}` : o.label}
              </option>
            ))}
          </select>
          <span aria-hidden="true" className="mn-tales-caret">▼</span>
        </div>
      </div>

      {/* Story grid */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 12 }}>
        <div className="mn-section-head">
          {shown.length > 0
            ? `${shown.length} ${shown.length === 1 ? 'tale' : 'tales'} unlocked`
            : filtersActive
              ? t('No tales in this filter')
              : t('No tales unlocked yet')}
        </div>
        <div ref={gridRef} style={{
          display: 'grid',
          gridTemplateColumns: listView
            ? 'repeat(auto-fill, minmax(320px, 1fr))'
            : (isDesktop ? 'repeat(auto-fill, minmax(260px, 1fr))' : '1fr'),
          gap: listView ? 8 : 12,
        }}>
          {shown.map((s, i) => {
            const { unlocked, share } = unlockState[s.id] || { unlocked: false, share: 0 };
            // HSK 2/3 are Pro. A Pro-locked tale stays tappable (→ paywall) and
            // gets its own treatment, distinct from the grey study-progress lock.
            const proLocked = isHskLevelLocked(s.hsk);
            const openable = unlocked || proLocked;
            const tm = topicMeta(s.topic);
            const kbdActive = taleIndex === i;
            if (listView) {
              return (
                <TaleListRow
                  key={s.id}
                  story={s}
                  index={i}
                  unlocked={unlocked}
                  proLocked={proLocked}
                  openable={openable}
                  isNew={unlocked && !proLocked && newIds.has(s.id)}
                  isRead={read.has(s.id)}
                  kbdActive={kbdActive}
                  share={share}
                  topicMeta={tm}
                  gloss={glossForLang({ english: s.titleEn }, lang)}
                  onOpen={() => openStory(s)}
                />
              );
            }
            return (
            <button
              key={s.id}
              data-tale-index={i}
              onClick={() => openStory(s)}
              disabled={!openable}
              className={openable ? 'mn-card mn-pressable' : 'mn-card'}
              style={{
                textAlign: 'left',
                padding: 0,
                overflow: 'hidden',
                display: 'flex', flexDirection: 'column', gap: 0,
                cursor: openable ? 'pointer' : 'default',
                opacity: proLocked ? 0.88 : unlocked ? 1 : 0.6,
                ...(unlocked && !proLocked && newIds.has(s.id) ? {
                  borderColor: 'var(--mn-selection-border)',
                  background: 'var(--mn-selection-bg)',
                  boxShadow: 'none',
                } : {}),
                // Keyboard highlight — a tint outline that layers over (not
                // replaces) the card's own border/new-badge styling.
                ...(kbdActive ? { outline: '2px solid var(--mn-tint)', outlineOffset: 2 } : {}),
              }}
            >
              <TaleSceneImage
                story={s}
                aspectRatio="16 / 9"
                rounded={0}
                style={{ opacity: unlocked && !proLocked ? 1 : 0.45 }}
              />
              <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                <span className="mn-hanzi" style={{ fontSize: 22, fontWeight: 400, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {(proLocked || !unlocked) && <span style={{ fontSize: 15 }}>🔒</span>}{s.title}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                  {unlocked && !proLocked && newIds.has(s.id) && (
                    <span className="mn-pill" style={{
                      fontSize: 12, padding: '0 8px', height: 22,
                      background: 'var(--mn-tint)', color: '#fff', fontWeight: 600,
                    }}>{t('New')}</span>
                  )}
                  {read.has(s.id) && <ReadCheck />}
                  <span className="mn-pill" style={{ fontSize: 12, padding: '0 8px', height: 22 }}>HSK {s.hsk}</span>
                </span>
              </div>
              {glossForLang({ english: s.titleEn }, lang) && <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{glossForLang({ english: s.titleEn }, lang)}</div>}
              {proLocked ? (
                <div style={{ marginTop: 6 }}>
                  <span className="mn-pill" style={{
                    fontSize: 12, padding: '0 8px', height: 22, fontWeight: 600,
                    background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)',
                  }}>{t('Unlock with Pro')}</span>
                </div>
              ) : unlocked ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6, alignItems: 'center' }}>
                  <span className="mn-pill" style={{
                    fontSize: 12, padding: '0 8px', height: 22, display: 'inline-flex', alignItems: 'center', gap: 4,
                  }}>
                    <span aria-hidden="true">{tm.emoji}</span>{tm.label}
                  </span>
                  <span className="mn-caption" style={{ fontSize: 12 }}>
                    {SIZE_META[taleSize(s)].label} · {s.sentences?.length || 0} lines
                  </span>
                </div>
              ) : (
                // Locked: show progress toward unlock so the learner sees how
                // close they are. Unlocks at 60% of the tale's words studied.
                <div style={{ marginTop: 8 }}>
                  <div style={{ height: 4, borderRadius: 999, background: 'var(--mn-line)', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${Math.round(Math.min(share, 1) * 100)}%`,
                      background: 'var(--mn-text-2)', borderRadius: 999,
                    }} />
                  </div>
                  <span className="mn-caption" style={{ fontSize: 12, marginTop: 6, display: 'block' }}>
                    {t('Study more meanings to unlock')}
                  </span>
                </div>
              )}
              </div>
            </button>
            );
          })}
          {sealedShown.map(s => (
            <SealedTaleCard
              compact={listView}
              key={s.id}
              story={s}
              share={unlockState[s.id]?.share || 0}
              counts={wordsToUnlock(s, srsMap)}
            />
          ))}
        </div>
        {gridEmpty && (
          <div
            data-testid="tales-empty"
            style={{ padding: '28px 16px 8px', textAlign: 'center', maxWidth: 400, margin: '0 auto' }}
          >
            <div className="mn-title-1" style={{ fontSize: 18, marginBottom: 8 }}>
              {filtersActive ? t('Nothing in this slice') : t('Your first tale is almost here')}
            </div>
            <p className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 16, lineHeight: 1.5 }}>
              {filtersActive
                ? t('These filters hide every tale right now. Widen them to see stories you can read — and the ones still sealed.')
                : t('Short stories written from words you are learning. Keep studying and the first one opens.')}
            </p>
            {filtersActive && (
              <button
                type="button"
                className="mn-cta"
                data-testid="tales-show-all"
                onClick={resetFilters}
                style={{ height: 40, minWidth: 160, fontSize: 14 }}
              >
                {t('Show all tales')}
              </button>
            )}
          </div>
        )}
        {lockedHidden > 0 && (
          <div className="mn-caption" style={{ fontSize: 12, marginTop: 14, textAlign: 'center', color: 'var(--mn-text-2)' }}>
            Keep studying — {lockedHidden} more {lockedHidden === 1 ? 'tale' : 'tales'} waiting beyond these.
          </div>
        )}
      </div>
    </div>
  );
}

// A locked tale rendered as a SEALED SCROLL: the real cover art shown as a
// darkened, desaturated ink-wash ghost with the title-hanzi floating faint over
// it, a small wax seal (封), and a concrete "N more words" progress hint so the
// distance to unlock is visible and shrinking. Non-navigable (a <div>, no click
// target) — presentational only; the unlock model is untouched. On desktop a
// quiet ink-sheen sweeps on hover so it feels sealed, not disabled.
// Compact list row (default view): small rounded thumbnail left; hanzi title, translation
// (learner's meaning language only — nothing when missing) and a meta line on the right.
function TaleListRow({ story: s, index, unlocked, proLocked, openable, isNew, isRead, kbdActive, share, topicMeta: tm, gloss, onOpen }) {
  const { t } = useUiLanguage();
  return (
    <button
      data-tale-index={index}
      data-tale-row
      onClick={onOpen}
      disabled={!openable}
      className={`mn-card mn-tale-row${openable ? ' mn-pressable' : ''}`}
      style={{
        opacity: proLocked ? 0.88 : unlocked ? 1 : 0.6,
        ...(isNew ? { borderColor: 'var(--mn-selection-border)', background: 'var(--mn-selection-bg)', boxShadow: 'none' } : {}),
        ...(kbdActive ? { outline: '2px solid var(--mn-tint)', outlineOffset: 2 } : {}),
      }}
    >
      <div className="mn-tale-row-thumb">
        <TaleSceneImage story={s} aspectRatio="1 / 1" rounded={10} sizes="72px"
          style={{ opacity: unlocked && !proLocked ? 1 : 0.45 }} />
      </div>
      <div className="mn-tale-row-body">
        <div className="mn-tale-row-top">
          <span className="mn-hanzi mn-tale-row-title">
            {(proLocked || !unlocked) && <span aria-hidden="true" style={{ fontSize: 13, marginRight: 4 }}>🔒</span>}{s.title}
          </span>
          <span className="mn-tale-row-flags">
            {isNew && <span className="mn-pill mn-tale-row-badge" style={{ background: 'var(--mn-tint)', color: '#fff', fontWeight: 600 }}>{t('New')}</span>}
            {isRead && <ReadCheck />}
            <span className="mn-pill mn-tale-row-badge">HSK {s.hsk}</span>
          </span>
        </div>
        {gloss && <div className="mn-tale-row-gloss">{gloss}</div>}
        {proLocked ? (
          <span className="mn-caption mn-tale-row-meta" style={{ color: 'var(--mn-tint)', fontWeight: 600 }}>{t('Unlock with Pro')}</span>
        ) : unlocked ? (
          <span className="mn-caption mn-tale-row-meta">
            <span className="mn-tale-row-topic"><span aria-hidden="true">{tm.emoji}</span>{tm.label}</span>
            <span>{SIZE_META[taleSize(s)].label} · {s.sentences?.length || 0} lines</span>
          </span>
        ) : (
          <span className="mn-caption mn-tale-row-meta">{t('Study more meanings to unlock')} · {Math.round(Math.min(share, 1) * 100)}%</span>
        )}
      </div>
    </button>
  );
}

function SealedTaleCard({ story, share, counts, compact = false }) {
  const { t } = useUiLanguage();
  const pct = Math.round(Math.min(share, 1) * 100);
  // Prefer the concrete count; fall back to % if segmentation yields nothing.
  const hint = counts.needed > 0
    ? `${counts.needed} more ${counts.needed === 1 ? 'meaning' : 'meanings'} to unlock`
    : counts.total > 0
    ? 'Ready — unlocking soon'
    : `${pct}% studied`;
  // The title-hanzi ghost: first CJK glyph is enough of an identity signature at
  // this faint opacity (a full multi-char title would be too busy behind text).
  const glyph = [...(story.title || '')].find(ch => /[㐀-鿿]/.test(ch)) || story.title || '';
  if (compact) {
    return (
      <div className="mn-card mn-tale-row is-sealed" aria-label={`${story.titleEn || 'Locked tale'} — locked, ${hint}`}>
        <div className="mn-tale-row-thumb" style={{ opacity: 0.45 }}>
          <TaleSceneImage story={story} aspectRatio="1 / 1" rounded={10} sizes="72px" />
          <span className="mn-tale-row-wax" aria-hidden="true">封</span>
        </div>
        <div className="mn-tale-row-body">
          <div className="mn-tale-row-top">
            <span className="mn-caption" style={{ fontSize: 13, fontWeight: 600, color: 'var(--mn-text-2)' }}>{t('Sealed tale')}</span>
            <span className="mn-pill mn-tale-row-badge">HSK {story.hsk}</span>
          </div>
          <div className="mn-tale-seal-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${Math.max(pct, 3)}%` }} />
          </div>
          <span className="mn-caption mn-tale-row-meta">{hint}</span>
        </div>
      </div>
    );
  }
  return (
    <div
      className="mn-card mn-tale-sealed"
      aria-label={`${story.titleEn || 'Locked tale'} — locked, ${hint}`}
      style={{
        padding: 0, overflow: 'hidden',
        display: 'flex', flexDirection: 'column', gap: 0,
      }}
    >
      <div className="mn-tale-seal-cover" style={{ position: 'relative' }}>
        <TaleSceneImage story={story} aspectRatio="16 / 9" rounded={0} />
        <span aria-hidden="true" className="mn-tale-seal-glyph">{glyph}</span>
        <span aria-hidden="true" className="mn-tale-sheen" />
        <span className="mn-tale-wax" aria-hidden="true"><span>封</span></span>
      </div>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span className="mn-caption" style={{ fontSize: 12, fontWeight: 600, letterSpacing: '0.02em', color: 'var(--mn-text-2)' }}>
            {t('Sealed tale')}
          </span>
          <span className="mn-pill" style={{ fontSize: 12, padding: '0 8px', height: 22 }}>HSK {story.hsk}</span>
        </div>
        <div className="mn-tale-seal-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ width: `${Math.max(pct, 3)}%` }} />
        </div>
        <span className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>{hint}</span>
      </div>
    </div>
  );
}

function Reader({ story, onClose, isDesktop, isRead, onToggleRead, srsMap = {}, overlayOpen = false }) {
  const { t } = useUiLanguage();
  const [pinyin, setPinyin] = useState(true);
  const [highlightUnknown, setHighlightUnknown] = useState(loadHighlightUnknown);
  const [revealEn, setRevealEn] = useState({}); // per-sentence reveal
  const [slow, setSlow] = useState(false);      // slow-mode playback
  const [playingAll, setPlayingAll] = useState(false);
  const [activeLine, setActiveLine] = useState(-1);   // line currently sounding
  const [readingLine, setReadingLine] = useState(-1); // last line tapped/heard — a quiet "you are here" marker that persists after audio stops
  const lineRefs = useRef([]);
  const scrollCancelRef = useRef(null);

  const toggleEn = (i) => setRevealEn(s => ({ ...s, [i]: !s[i] }));
  const toggleHighlight = () => {
    setHighlightUnknown((on) => {
      const next = !on;
      saveHighlightUnknown(next);
      return next;
    });
  };

  // How many words this reading newly added to the Library. Surfaced as subtle
  // feedback on the finish view, only when > 0 (a re-read adds nothing → no
  // message). Null until the tale has been marked seen.
  const [newWordCount, setNewWordCount] = useState(null);

  const sentences = story.sentences || [];
  // One voice per character for the whole story (right gender, distinct, stable).
  const voices = useMemo(() => assignStoryVoices(sentences), [story]);
  const speakerTints = useMemo(() => assignStorySpeakerTints(sentences), [story]);
  const rate = slow ? 0.75 : 1;

  useEffect(() => {
    if (activeLine < 0) return undefined;
    const el = lineRefs.current[activeLine];
    if (!el) return undefined;
    scrollCancelRef.current?.();
    scrollCancelRef.current = smoothScrollToCenter(el, { duration: 680 });
    return () => scrollCancelRef.current?.();
  }, [activeLine]);

  // Character-map coverage for this tale (unique glyphs earned through SRS mastery).
  const charStats = useMemo(() => taleCharStats(story, srsMap), [story, srsMap]);

  // Mark every word in this tale as SEEN once — on FINISH or CLOSE, never on open
  // (product decision). The reader only ever mounts for an openable tale (openStory
  // guards paywalled/locked tales), so a paywalled tale can't be closed → can't fire
  // here. markTaleStorySeen is idempotent and returns the newly-seen ids; a ref keeps
  // us from double-counting if it fires on both the read-tap and the unmount.
  const seenDoneRef = useRef(false);
  const markSeenOnce = () => {
    if (seenDoneRef.current) return;
    seenDoneRef.current = true;
    const added = markTaleStorySeen(story);
    setNewWordCount(added.length);
  };

  // Comprehension questions after the last line. Offered on a first read (a
  // tale already marked read starts on the plain Read toggle, with a link to
  // try them again). Finishing — Skip or reaching the summary — goes through
  // the SAME path as "Mark as read" (markSeenOnce + onToggleRead), only ever
  // marking, never un-marking.
  const hasQuiz = useMemo(() => quizForStory(story).length > 0, [story]);
  const [quizOpen, setQuizOpen] = useState(() => hasQuiz && !isRead);
  const [quizAttempt, setQuizAttempt] = useState(0);
  const finishRead = () => {
    markSeenOnce();
    if (!isRead) onToggleRead();
  };
  const backToStory = () => {
    const el = lineRefs.current[0];
    if (!el) return;
    scrollCancelRef.current?.();
    try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch { /* */ }
  };

  // Stop any playback when leaving the reader or switching story; and credit the
  // read on unmount (close via "All tales" or a story switch) if not already done.
  useEffect(() => () => { stopConversation(); markSeenOnce(); }, [story]);

  const playLine = (i) => {
    stopConversation();              // cancel any running "play all"
    setPlayingAll(false);
    setActiveLine(i);
    setReadingLine(i);
    const s = sentences[i];
    // wait:true keeps the line highlighted for its full duration, then clears.
    speakTale(s.zh, { voice: voices[s.speaker], rate, wait: true }).finally(() => {
      setActiveLine(prev => (prev === i ? -1 : prev));
    });
  };

  const togglePlayAll = () => {
    if (playingAll) {
      stopConversation();
      setPlayingAll(false);
      setActiveLine(-1);
      return;
    }
    setPlayingAll(true);
    const lines = sentences.map(s => ({ text: s.zh, voice: voices[s.speaker] }));
    playConversation(lines, {
      rate,
      onLine: (i) => {
        if (i === -1) { setPlayingAll(false); setActiveLine(-1); }
        else { setActiveLine(i); setReadingLine(i); }
      },
    });
  };

  return (
    // Cap the reading column on desktop — full-width lines (~1080px) are a poor
    // measure for prose; ~680px keeps a comfortable line length, matching the
    // Study card's capped width.
    <div className="mn-enter" style={isDesktop ? { maxWidth: 680, margin: '0 auto' } : undefined}>
      <div data-tale-header className="mn-tale-head" style={{ padding: isDesktop ? '4px 0 12px' : '12px 20px 4px' }}>
        <div className="mn-tale-head-main">
          <button onClick={onClose} className="mn-pill mn-pressable" style={{ marginBottom: 8 }}>‹ All tales</button>
          <div className="mn-display mn-hanzi" style={{ fontWeight: 400 }}>{story.title}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 2 }}>{story.titleEn}</div>
          <div className="mn-tale-chips">
            <span className="mn-pill">HSK {story.hsk}</span>
            <span className="mn-pill">{SIZE_META[taleSize(story)].label}</span>
            <span className="mn-pill" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <span aria-hidden="true">{topicMeta(story.topic).emoji}</span>{topicMeta(story.topic).label}
            </span>
          </div>
        </div>
        <div className="mn-tale-toggles">
          <button
            onClick={() => setPinyin(p => !p)}
            className="mn-pill mn-pressable"
            style={pinyin
              ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
              : {}}
            aria-pressed={pinyin}
          >
            Pinyin {pinyin ? 'on' : 'off'}
          </button>
          <button
            onClick={toggleHighlight}
            className="mn-pill mn-pressable"
            style={highlightUnknown
              ? { background: 'color-mix(in oklab, var(--mn-skill-writing) 16%, transparent)', color: 'var(--mn-skill-writing)' }
              : {}}
            aria-pressed={highlightUnknown}
            title={t('Underline characters not yet SRS-mastered on your Characters map')}
          >
            Unknown chars {highlightUnknown ? 'on' : 'off'}
          </button>
        </div>
      </div>

      {highlightUnknown && charStats.total > 0 && (
        <div className="mn-callout" style={{
          padding: isDesktop ? '0 0 0' : '0 20px',
          marginTop: 4,
          color: 'var(--mn-text-3)',
        }}>
          {Math.round(charStats.learnedShare * 100)}% of characters in this tale are SRS-mastered
          {' · '}
          {charStats.unknown + charStats.learning} still unmarked
          <HelpTip title={t('Unknown characters')}>
            Underlines use your Characters map. Only SRS-mastered glyphs stay plain. Learning and unknown both get a mark so you can see what still needs recognition practice. Tale unlocks still depend on meanings studied, not this map.
          </HelpTip>
        </div>
      )}

      <div style={{ marginTop: 12, marginBottom: 4 }}>
        <TaleSceneImage story={story} aspectRatio="16 / 9" rounded={16} />
      </div>

      {/* Playback controls — hear the whole conversation, optionally slowed */}
      <div data-tale-controls className="mn-tale-controls">
        <button
          onClick={togglePlayAll}
          className="mn-pill mn-pressable"
          aria-pressed={playingAll}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600,
            background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
            color: 'var(--mn-tint)',
          }}
        >
          {playingAll
            ? <><PauseGlyph /> {t('Stop')}</>
            : <><PlayGlyph /> {t('Play all')}</>}
        </button>
        <button
          onClick={() => setSlow(s => !s)}
          className="mn-pill mn-pressable"
          aria-pressed={slow}
          title={t('Play more slowly')}
          style={slow
            ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)', fontWeight: 600 }
            : {}}
        >
          Slow {slow ? 'on' : 'off'}
        </button>
      </div>

      {/* Sentences */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {sentences.map((s, i) => (
            <div
              key={i}
              ref={(el) => { lineRefs.current[i] = el; }}
              className={`mn-card mn-tale-line${activeLine === i ? ' is-live' : ''}${readingLine === i ? ' is-here' : ''}`}
              style={{
                padding: 16, display: 'flex', gap: 12, alignItems: 'flex-start',
                '--mn-tale-speaker': speakerTints[s.speaker] || 'var(--mn-text-2)',
              }}
            >
              {s.speaker && (
                <div className="mn-hanzi mn-tale-speaker" style={{
                  fontSize: 14, fontWeight: 500,
                  minWidth: 56, textAlign: 'right',
                }}>{s.speaker}</div>
              )}
              {/* One harmonized reading scale: characters lead at 23px, pinyin
                  follows a step down at 16px (full colour, not muted grey), and
                  the translation/its toggle sit at 15px so nothing is hard to
                  read and the hierarchy is gentle, not jarring. */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <button
                  onClick={() => playLine(i)}
                  className="mn-hanzi"
                  style={{
                    fontSize: 23, lineHeight: 1.5,
                    background: 'transparent', textAlign: 'left',
                    display: 'block', width: '100%',
                  }}
                >
                  {highlightUnknown
                    ? annotateTaleLine(s.zh, srsMap).map((t, j) => (
                      t.status === 'other' || t.status === 'learned'
                        ? <span key={j}>{t.ch}</span>
                        : (
                          <span
                            key={j}
                            className="mn-tale-char-mark"
                            data-status={t.status}
                            title={
                              t.status === 'learning' ? 'Learning on character map'
                                : t.status === 'exposed' ? 'Exposed — seen but not trained'
                                  : 'Not yet learned on character map'
                            }
                          >
                            {t.ch}
                          </span>
                        )
                    ))
                    : s.zh}
                </button>
                {pinyin && (
                  <div className="mn-mono" style={{
                    marginTop: 5, fontSize: 16, lineHeight: 1.4,
                    color: 'var(--mn-text)', fontWeight: 400,
                  }}>
                    {s.py}
                  </div>
                )}
                {revealEn[i] ? (
                  // Tappable so a learner can re-hide it and self-test the line again.
                  <button
                    onClick={() => toggleEn(i)}
                    title={t('Tap to hide')}
                    style={{ fontSize: 15, lineHeight: 1.4, color: 'var(--mn-text-2)',
                             marginTop: 7, background: 'transparent',
                             textAlign: 'left', display: 'block', width: '100%', cursor: 'pointer' }}
                  >
                    {s.en}
                  </button>
                ) : (
                  <button
                    onClick={() => toggleEn(i)}
                    style={{ marginTop: 7, color: 'var(--mn-tint)', background: 'transparent',
                             fontSize: 15, fontWeight: 500 }}
                  >
                    {t('Tap for translation')}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* New words footer */}
      {Array.isArray(story.newWords) && story.newWords.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginBottom: 32 }}>
          <div className="mn-section-head">{t('New words')}</div>
          <div className="mn-list">
            {story.newWords.map((w, i) => (
              <div key={i} className="mn-row">
                <span className="mn-hanzi" style={{ fontSize: 23, minWidth: 56 }}>{w.zh || w.hanzi}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mn-mono" style={{ fontSize: 16, color: 'var(--mn-text)', fontWeight: 400 }}>{w.py || w.pinyin}</div>
                  <div style={{ fontSize: 15, color: 'var(--mn-text-2)', marginTop: 2 }}>{w.en || w.english}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Questions, then mark-as-read */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginBottom: 32 }}>
        {quizOpen ? (
          <TalesQuiz
            key={quizAttempt}
            story={story}
            attempt={quizAttempt}
            overlayOpen={overlayOpen}
            onFinish={finishRead}
            onSkip={() => setQuizOpen(false)}
            onDone={onClose}
            onBackToStory={backToStory}
          />
        ) : (
        <>
        <button
          onClick={() => { markSeenOnce(); onToggleRead(); }}
          className="mn-cta"
          aria-pressed={isRead}
          style={isRead
            ? { background: 'color-mix(in oklab, var(--mn-success) 16%, transparent)', color: 'var(--mn-success)', boxShadow: 'none', gap: 8 }
            : { gap: 8 }}
        >
          {isRead ? <><ReadCheck /> {t('Read')}</> : 'Mark as read'}
        </button>
        {hasQuiz && (
          <div style={{ marginTop: 10, textAlign: 'center' }}>
            <button
              type="button"
              className="mn-tale-quiz-link"
              onClick={() => { setQuizAttempt((n) => n + 1); setQuizOpen(true); }}
            >
              {t('Answer the questions')}
            </button>
          </div>
        )}
        </>
        )}
        {/* Subtle "added to Library" feedback — only when this reading actually
            introduced new words (a re-read adds nothing, so we stay silent). */}
        {newWordCount > 0 && (
          <div
            className="mn-caption"
            role="status"
            style={{ marginTop: 12, textAlign: 'center', color: 'var(--mn-text-2)', fontSize: 13 }}
          >
            {newWordCount} new {newWordCount === 1 ? 'meaning' : 'meanings'} added to your Library
          </div>
        )}
      </div>
    </div>
  );
}

function PlayGlyph() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <path d="M2.5 1.6v8.8a.6.6 0 0 0 .92.5l7-4.4a.6.6 0 0 0 0-1l-7-4.4a.6.6 0 0 0-.92.5Z" />
    </svg>
  );
}

function PauseGlyph() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
      <rect x="2.5" y="1.8" width="2.6" height="8.4" rx="0.6" />
      <rect x="6.9" y="1.8" width="2.6" height="8.4" rx="0.6" />
    </svg>
  );
}

function ReadCheck() {
  const { t } = useUiLanguage();
  return (
    <span style={{
      width: 18, height: 18, borderRadius: 999, flexShrink: 0,
      background: 'var(--mn-success)',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    }} aria-label={t('Read')}>
      <svg width="11" height="11" viewBox="0 0 14 14" fill="none">
        <path d="M3 7l3 3 5-6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}
