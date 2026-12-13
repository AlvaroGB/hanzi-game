// ============================================================
// SESSION RESULTS — the post-round payoff
// ------------------------------------------------------------
// After a study sitting this is the beat that has to land. One hero (ring +
// first-try score + headline, skills as one quiet line), then the words met as
// a grid of hanzi tiles (tap/hover for meaning; missed ones marked), then one
// grouped "what's next" list (new story, next unlock, daily rank), then a
// single primary CTA with quiet text actions.
//
// Accuracy is only shown when the sitting graded enough cards to mean
// something. A first sitting is mostly "New word" teach cards: leading with a
// 0% ring there is wrong and demoralising, so it leads with the words met.
// ============================================================

import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getDailyGoal } from './data.js';
import { SKILLS } from './data.js';
import { nextLockedDrill } from './drills.js';
import { resultWords, unlockProgress } from './sessionResultsData.js';
import { getDailyTier, FIRST_TIER } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import { getDailyWordProgress } from '../utils/streak.js';
import { useUiLanguage } from './useUiLanguage.js';
import { playUiSfx } from './uiSfx.js';
import { sessionComeback, comebackLine } from './sessionComeback.js';
// Read-only: the results line reports the schedule, it never writes it.
import { loadGame } from '../utils/saveLoad.js';
import { HANZI_TO_IDS } from '../constants/vocabData.js';
import { ResultsTaleContext, pickResultsTale, markResultsTaleShown } from './taleResultsNotice.js';
import { isHskLevelLocked } from './plan.js';

/** Fewer graded cards than this and a percentage says nothing useful. */
export const MIN_GRADED_FOR_SCORE = 3;

/** Words to name on the results screen: new ones first, then a short tail. */
export function metLine(met, limit = 4) {
  const seen = new Set();
  const unique = [];
  for (const m of Array.isArray(met) ? met : []) {
    if (!m?.hanzi || seen.has(m.hanzi)) continue;
    seen.add(m.hanzi);
    unique.push(m);
  }
  unique.sort((a, b) => Number(!!b.introduced) - Number(!!a.introduced));
  const shown = unique.slice(0, limit);
  return { shown, extra: Math.max(0, unique.length - shown.length) };
}

function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

function useCountUp(target, duration = 700, delay = 0) {
  const [val, setVal] = useState(() => (prefersReducedMotion() ? target : 0));
  useEffect(() => {
    if (prefersReducedMotion() || target === 0) { setVal(target); return; }
    let raf;
    let start;
    let delayTimer;
    const ease = (t) => 1 - Math.pow(1 - t, 3);
    const begin = () => {
      const tick = (now) => {
        if (start == null) start = now;
        const p = Math.min(1, (now - start) / duration);
        setVal(Math.round(ease(p) * target));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    if (delay > 0) delayTimer = setTimeout(begin, delay);
    else begin();
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(delayTimer);
    };
  }, [target, duration, delay]);
  return val;
}

/**
 * Hero ring. Score mode: "9/12" with "first try" under it. Count mode (a
 * mostly-teach sitting): the number of words with "new"/"met" under it.
 * One accent (the theme's primary) — the ring is the only coloured mark.
 */
function ResultMark({ pct, value, of = null, unit, label }) {
  const R = 70;
  const CIRC = 2 * Math.PI * R;
  const end = CIRC * (1 - Math.max(0, Math.min(1, pct / 100)));
  return (
    <div
      className={`mn-results-mark${of == null ? ' is-count' : ''}`}
      role="img"
      aria-label={label}
    >
      <svg width="168" height="168" viewBox="0 0 168 168" aria-hidden="true">
        <circle className="mn-results-mark-track" cx="84" cy="84" r={R} fill="none" strokeWidth="7" />
        <circle
          className="mn-result-ring mn-results-mark-arc"
          cx="84"
          cy="84"
          r={R}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          transform="rotate(-90 84 84)"
          style={{ strokeDasharray: CIRC, '--mn-ring-len': CIRC, '--mn-ring-end': end }}
        />
      </svg>
      <div className="mn-results-mark-readout" aria-hidden="true">
        <div className="mn-results-mark-num">
          <span className="mn-mono">{value}</span>
          {of != null && <span className="mn-results-mark-of">/{of}</span>}
        </div>
        <div className="mn-results-mark-unit">{unit}</div>
      </div>
    </div>
  );
}

// Stacked-layers glyph for the "Learning pile is full" nudge — same line-icon
// grammar as the tab bar (20px, 1.7 stroke, currentColor), with the top layer
// filled solid to read as "topped off" rather than a generic stack/library icon.
function PileFullIcon({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3.5 21 8l-9 4.5L3 8l9-4.5Z" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      <path d="M3 12.5 12 17l9-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 16.5 12 21l9-4.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WordTile({ w, index, open, onToggle, t }) {
  const label = [w.hanzi, w.pinyin, w.gloss].filter(Boolean).join(', ')
    + (w.missed ? ` — ${t('needs another look')}` : '');
  return (
    <li className="mn-results-word-cell">
      <button
        type="button"
        className={`mn-results-word${open ? ' is-open' : ''}${w.missed ? ' is-missed' : ''}${w.hanzi.length > 3 ? ' is-long' : ''}`}
        style={{ '--i': Math.min(index, 24) }}
        aria-pressed={open}
        aria-label={label}
        onClick={onToggle}
      >
        {w.missed && <span className="mn-results-word-dot" aria-hidden="true" />}
        <span className="mn-results-word-hanzi mn-hanzi" aria-hidden="true">{w.hanzi}</span>
        <span className="mn-results-word-foot" aria-hidden="true">
          <span className="mn-results-word-pinyin">{w.pinyin || ' '}</span>
          <span className="mn-results-word-gloss">{w.gloss || w.pinyin || ' '}</span>
        </span>
      </button>
    </li>
  );
}

/**
 * @param {{
 *   stats: Record<string, number>,
 *   onExit: () => void,
 *   onAgain?: () => void,
 *   onComplete?: () => void,
 *   itemsStudied?: number,
 *   pathContinue?: { cta?: string, eyebrow?: string, action?: object } | null,
 *   onContinuePath?: ((meta: object) => void) | null,
 *   srsMap?: Record<string, object> | null,  // progress after the sitting; read from the save when omitted
 * }} props
 */
export default function SessionResults({
  stats,
  onExit,
  onAgain,
  onComplete = null,
  itemsStudied = 0,
  pathContinue = null,
  onContinuePath = null,
  srsMap = null,
}) {
  const { t, isSpanish } = useUiLanguage();
  // Last open step of Today’s path just finished: lead back to Today.
  const pathDoneNow = pathContinue?.action?.type === 'path-done';
  // Parent uses this to unlock the fixed Today's-path completion only after the
  // session genuinely reached Results (rather than inferring it from a counter).
  const reportedComplete = useRef(false);
  useEffect(() => {
    if (reportedComplete.current) return;
    reportedComplete.current = true;
    onComplete?.();
    playUiSfx('session_done');
  }, [onComplete]);
  // "New story unlocked": ask the shell to run its normal tale-release pass now
  // (it otherwise only runs on the way back to Today, too late for a first
  // session), then name the released — or an older, never-announced unseen —
  // tale. Once per mount; the ref also absorbs StrictMode's double effect.
  const taleApi = useContext(ResultsTaleContext);
  const [newTale, setNewTale] = useState(null);
  const taleChecked = useRef(false);
  useEffect(() => {
    if (taleChecked.current || !taleApi?.openTale) return;
    taleChecked.current = true;
    let fresh = [];
    try { fresh = taleApi.releaseTales?.() || []; } catch { fresh = []; }
    const tale = pickResultsTale(fresh, { canOpen: (s) => !isHskLevelLocked(s.hsk) });
    if (!tale) return;
    markResultsTaleShown(tale.id);
    // Syncing from an external system (the shell's release pass + localStorage)
    // once on mount — the effect is the right home for it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNewTale(tale);
  }, [taleApi]);
  const openNewTale = () => {
    if (!newTale) return;
    // Leave the sitting exactly as "Go to Today" does, then open the reader.
    onExit?.();
    taleApi?.openTale?.(newTale.id);
  };
  // Skill tallies only move on a graded answer (teach cards add nothing), so
  // their sum is the graded-card count the accuracy is taken over.
  const total = (stats.recall || 0) + (stats.reading || 0) + (stats.listening || 0)
    + (stats.phonetics || 0) + (stats.writing || 0) + (stats.production || 0);
  const correct = stats.correct || 0;
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const newLearning = stats.newLearning || 0;
  const newLearned = stats.newLearned || 0;
  const introduced = stats.introduced || 0;
  const { shown: metShown, extra: metExtra } = metLine(stats.met);
  const metCount = metShown.length + metExtra;
  // Too few graded cards for a percentage → lead with the words instead.
  const showScore = total >= MIN_GRADED_FOR_SCORE;
  const wordsLead = !showScore && (introduced > 0 || metCount > 0);
  const wordsN = introduced > 0 ? introduced : metCount;
  const heroValue = wordsLead ? wordsN : correct;
  const heroShown = useCountUp(heroValue, 900, 280);

  const comeback = useMemo(() => {
    try {
      const map = srsMap || loadGame()?.srsMap || null;
      return comebackLine(sessionComeback(stats.met, map, HANZI_TO_IDS), t);
    } catch { return ''; }
  }, [srsMap, stats.met, t]);
  const hasKnowledgeDelta = newLearning > 0 || newLearned > 0 || (introduced > 0 && !wordsLead);
  // Digestion nudge: Learning grew, nothing became Learned, and stock is already high.
  const stockLevel = stats.learningStockLevel || null;
  const showDigestNudge = (stockLevel === 'elevated' || stockLevel === 'overload')
    && newLearned === 0
    && (newLearning > 0 || introduced > 0);

  const storyTitle = wordsLead ? (introduced > 0 ? t('Good start') : t('Session complete'))
    : !showScore ? t('Session complete')
    : pct >= 90 ? t('Clean round')
    : pct >= 70 ? t('Solid work')
    : pct >= 45 ? t('Good work')
    : t('Keep going');

  const rank = useMemo(() => {
    const daily = getDailyWordProgress();
    const goal = getDailyGoal();
    return getDailyTier(daily.count || 0, goal > 0 ? goal : 20);
  }, []);

  // The next drill the learner can earn, and how far along they are. Ordered
  // and gated by drillFocusAt (same as nextLockedDrill), so the distance shown
  // matches when it actually opens.
  const nextUnlock = useMemo(() => nextLockedDrill(itemsStudied || 0), [itemsStudied]);
  const unlock = useMemo(() => unlockProgress(nextUnlock, itemsStudied), [nextUnlock, itemsStudied]);

  // Skills fed: one quiet line, biggest first.
  const bySkill = SKILLS
    .map((s) => ({ ...s, n: stats[s.key] || 0 }))
    .filter((b) => b.n > 0)
    .sort((a, b) => b.n - a.n);

  // The words are the reward: all of them, tap/hover to see the meaning.
  const words = useMemo(() => resultWords(stats.met, { spanish: isSpanish }), [stats.met, isSpanish]);
  const missedN = words.filter((w) => w.missed).length;
  const newN = words.filter((w) => w.introduced).length;
  const [openWord, setOpenWord] = useState(null);

  const moodClass = !showScore ? 'is-good'
    : pct >= 90 ? 'is-sharp'
    : pct >= 70 ? 'is-solid'
    : pct >= 45 ? 'is-good'
    : 'is-push';

  const rankTier = rank.current || FIRST_TIER;
  const rankLine = !rank.current
    ? (rank.toNext === 1 ? t('1 more card today') : t('{n} more cards today', { n: rank.toNext }))
    : rank.atApex
      ? t('Apex — the dragon is yours today')
      : t('{n} more to {rank}', { n: rank.toNext, rank: t(rank.next.en) });

  // Focus the primary action for keyboard users without scrolling the page to
  // it (autoFocus would jump past the hero on short screens).
  const ctaRef = useRef(null);
  useEffect(() => {
    try { ctaRef.current?.focus({ preventScroll: true }); } catch { /* old browsers */ }
  }, []);

  const step = (ms) => ({ '--mn-stagger': `${ms}ms` });

  return (
    <div className={`mn-results mn-enter ${moodClass}`}>
      <div className="mn-results-wash" aria-hidden="true" />

      <div className="mn-results-inner">
        <header className="mn-results-hero">
          <div className="mn-results-kicker mn-result-in" style={step(60)}>
            {t('Session complete')}
          </div>
          {wordsLead ? (
            <ResultMark
              pct={100}
              value={heroShown}
              unit={introduced > 0 ? t('new') : t('met')}
              label={introduced > 0
                ? t('{n} new meanings', { n: wordsN })
                : t('{n} meanings met', { n: wordsN })}
            />
          ) : showScore ? (
            <ResultMark
              pct={pct}
              value={heroShown}
              of={total}
              unit={t('first try')}
              label={t('{n} of {total} first try', { n: correct, total })}
            />
          ) : null}
          <h1 className="mn-display mn-results-title mn-result-in" style={step(220)}>
            {storyTitle}
          </h1>
          {bySkill.length > 0 && (
            <p className="mn-results-skillline mn-result-in" style={step(300)} aria-label={t('Skills fed')}>
              {bySkill.map((b, i) => (
                <span key={b.key} className="mn-results-skillline-item">
                  {i > 0 && <span className="mn-results-sep" aria-hidden="true">·</span>}
                  {t(b.label)} <span className="mn-mono">{b.n}</span>
                </span>
              ))}
            </p>
          )}
          {hasKnowledgeDelta && (
            <p className="mn-results-knowledge mn-result-in" style={step(340)}>
              {introduced > 0 && !wordsLead && (
                <span><strong className="mn-mono">+{introduced}</strong> {t('new')}</span>
              )}
              {newLearning > 0 && (
                <span><strong className="mn-mono">+{newLearning}</strong> {t('Learning')}</span>
              )}
              {newLearned > 0 && (
                <span><strong className="mn-mono">+{newLearned}</strong> {t('Learned')}</span>
              )}
            </p>
          )}
          {showDigestNudge && (
            <div className="mn-results-digest mn-result-in" style={step(360)}>
              <span aria-hidden="true" className="mn-results-digest-icon">
                <PileFullIcon size={16} />
              </span>
              <span>
                {t('Your Learning pile is full — next sessions will deepen what you started.')}
              </span>
            </div>
          )}
        </header>

        {words.length > 0 ? (
          <section className="mn-results-words mn-result-in" style={step(400)} aria-label={t('Meanings this session')}>
            <div className="mn-results-words-head">
              <span className="mn-results-section-label">
                {words.length === 1 ? t('1 meaning this session') : t('{n} meanings this session', { n: words.length })}
                {newN > 0 && !wordsLead && (
                  <span className="mn-results-words-new"> · {t('{n} new', { n: newN })}</span>
                )}
              </span>
              {missedN > 0 && (
                <span className="mn-results-words-legend">
                  <span className="mn-results-word-dot is-inline" aria-hidden="true" />
                  {t('needs another look')}
                </span>
              )}
            </div>
            <ul className="mn-results-word-grid">
              {words.map((w, i) => (
                <WordTile
                  key={w.hanzi}
                  w={w}
                  index={i}
                  t={t}
                  open={openWord === w.hanzi}
                  onToggle={() => setOpenWord((cur) => (cur === w.hanzi ? null : w.hanzi))}
                />
              ))}
            </ul>
            <div className="mn-results-words-foot">
              {comeback && <p className="mn-results-comeback">{comeback}</p>}
              <p className="mn-results-words-hint">{t('Tap a word to see its meaning')}</p>
            </div>
          </section>
        ) : comeback ? (
          <p className="mn-results-comeback mn-result-in" style={step(400)}>{comeback}</p>
        ) : null}

        {(newTale || nextUnlock || rankTier) && (
          <section className="mn-results-next mn-result-in" style={step(520)} aria-label={t('What’s next')}>
            {newTale && (
              <button
                type="button"
                className="mn-results-row mn-results-tale"
                data-testid="results-new-tale"
                onClick={openNewTale}
                aria-label={t('New story unlocked: {title}. Read it', { title: newTale.title })}
              >
                <span className="mn-results-row-glyph mn-hanzi is-tint" aria-hidden="true">书</span>
                <span className="mn-results-row-body">
                  <span className="mn-results-row-label">{t('New story unlocked')}</span>
                  <span className="mn-results-row-title mn-hanzi">{newTale.title}</span>
                </span>
                <span className="mn-results-row-go" aria-hidden="true">{t('Read it')} ›</span>
              </button>
            )}

            {nextUnlock && unlock && (
              <div className="mn-results-row mn-results-unlock">
                <span className="mn-results-row-glyph mn-hanzi" aria-hidden="true">{nextUnlock.glyph}</span>
                <span className="mn-results-row-body">
                  <span className="mn-results-row-label">
                    {unlock.left === 0 ? t('Unlocked') : t('Next unlock')}
                  </span>
                  <span className="mn-results-row-title">{t(nextUnlock.label)}</span>
                  {nextUnlock.blurb && (
                    <span className="mn-results-row-sub">{t(nextUnlock.blurb)}</span>
                  )}
                </span>
                <span className="mn-results-row-side">
                  <span className="mn-results-row-meter">
                    {unlock.left === 0
                      ? t('Ready in All drills')
                      : unlock.left === 1
                        ? t('1 more meaning')
                        : t('{n} more meanings', { n: unlock.left })}
                  </span>
                  <span
                    className="mn-results-unlock-track"
                    role="progressbar"
                    aria-label={t('{n} of {total} meanings studied', { n: unlock.studied, total: unlock.total })}
                    aria-valuemin={0}
                    aria-valuemax={unlock.total}
                    aria-valuenow={unlock.studied}
                  >
                    <span className="mn-results-unlock-fill" style={{ '--p': unlock.ratio }} />
                  </span>
                </span>
              </div>
            )}

            <div className={`mn-results-row mn-results-rank${rank.current ? '' : ' is-unearned'}`}>
              <span className="mn-results-row-emblem" aria-hidden="true">
                <TierEmblem id={rankTier.id} size={36} active={!!rank.current} />
              </span>
              <span className="mn-results-row-body">
                <span className="mn-results-row-label">{t('Daily rank')}</span>
                <span className="mn-results-row-title">
                  <span className="mn-hanzi">{rankTier.hanzi}</span> {t(rankTier.en)}
                </span>
              </span>
              <span className="mn-results-row-side">
                <span className="mn-results-row-meter">{rankLine}</span>
                {!rank.atApex && rank.current && (
                  <span className="mn-results-unlock-track" aria-hidden="true">
                    <span className="mn-results-unlock-fill" style={{ '--p': rank.ringValue || 0 }} />
                  </span>
                )}
              </span>
            </div>
          </section>
        )}

        <div className="mn-results-ctas mn-result-in" style={step(600)}>
          {pathDoneNow ? (
            <>
              <div className="mn-results-path-eyebrow">{t('Today’s path is done')}</div>
              {/* Same exit as "Go to Today", so the step is recorded the same way. */}
              <button type="button" className="mn-cta" ref={ctaRef} onClick={onExit}>
                {t('Back to Today')}
              </button>
            </>
          ) : onContinuePath && pathContinue?.cta ? (
            <button
              type="button"
              className="mn-cta"
              autoFocus
              onClick={() => onContinuePath(pathContinue)}
            >
              {pathContinue.cta}
            </button>
          ) : onAgain ? (
            <button type="button" className="mn-cta" ref={ctaRef} onClick={onAgain}>
              {t('Study again')}
            </button>
          ) : (
            <button type="button" className="mn-cta" ref={ctaRef} onClick={onExit}>
              {t('Done')}
            </button>
          )}
          {pathDoneNow ? (
            onAgain && (
              <div className="mn-results-alt">
                <button type="button" className="mn-results-alt-btn" onClick={onAgain}>
                  {t('Study again')}
                </button>
              </div>
            )
          ) : (onContinuePath || onAgain) && (
            <div className="mn-results-alt">
              {onContinuePath && onAgain && (
                <button type="button" className="mn-results-alt-btn" onClick={onAgain}>
                  {t('Study again')}
                </button>
              )}
              <button type="button" className="mn-results-alt-btn" onClick={onExit}>
                {onContinuePath ? t('Go to Today') : t('Done')}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
