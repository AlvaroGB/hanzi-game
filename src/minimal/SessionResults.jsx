// ============================================================
// SESSION RESULTS — the post-round payoff
// ------------------------------------------------------------
// After a study sitting this is the beat that has to land. One hero (ring +
// first-try score + headline, skills as one quiet line), then the words met as
// a grid of hanzi tiles (tap/hover for meaning; missed ones marked), then one
// set of milestone cards (new story as a gift, the drill ladder, the daily
// rank) — each with its own emblem, tint and a ring that fills from where the
// sitting started to where it ended — then a single primary CTA with quiet
// text actions.
//
// Accuracy is only shown when the sitting graded enough cards to mean
// something. A first sitting is mostly "New word" teach cards: leading with a
// 0% ring there is wrong and demoralising, so it leads with the words met.
// ============================================================

import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getDailyGoal, getItemsStudied } from './data.js';
import { drillSkillColor } from './drills.js';
import { resultWords, unlockMilestone, unlockProgress, dailyCountBefore } from './sessionResultsData.js';
import { getDailyTier, FIRST_TIER } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import { getDailyWordProgress } from '../utils/streak.js';
import { useUiLanguage } from './useUiLanguage.js';
import { playUiSfx } from './uiSfx.js';
import { dismissNoAudio } from './audio.js';
// Read-only: Results reports progress, it never writes the save.
import { loadGame } from '../utils/saveLoad.js';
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

/**
 * Progress ring around a milestone emblem. Fills from `from` to `to` (0..1)
 * once on entry — the distance this sitting covered — then holds.
 */
function MilestoneRing({ from = 0, to = 0, size = 64, delay = 700, children, progress = null }) {
  const stroke = 4;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const clamp = (v) => Math.max(0, Math.min(1, v || 0));
  const off = (v) => circ * (1 - clamp(v));
  return (
    <span
      className="mn-ms-ring"
      style={{ width: size, height: size }}
      {...(progress ? {
        role: 'progressbar',
        'aria-label': progress.label,
        'aria-valuemin': progress.min,
        'aria-valuemax': progress.max,
        'aria-valuenow': progress.now,
      } : { 'aria-hidden': true })}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle className="mn-ms-ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
        <circle
          className="mn-ms-ring-arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{
            strokeDasharray: circ,
            '--ms-from': off(from),
            '--ms-to': off(to),
            '--ms-delay': `${delay}ms`,
            opacity: clamp(to) > 0 ? undefined : 0,
          }}
        />
      </svg>
      <span className="mn-ms-ring-inner">{children}</span>
    </span>
  );
}

/** A few four-point sparkles that twinkle over a just-reached milestone. */
function Sparkles() {
  return (
    <span className="mn-ms-sparkles" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} className={`mn-ms-sparkle is-${i}`} viewBox="0 0 12 12">
          <path d="M6 0c.5 3 2.5 5.5 6 6-3.5.5-5.5 3-6 6-.5-3-2.5-5.5-6-6 3.5-.5 5.5-3 6-6Z" fill="currentColor" />
        </svg>
      ))}
    </span>
  );
}

function WordTile({ w, index, open, onToggle, t }) {
  const label = [w.hanzi, w.pinyin, w.gloss].filter(Boolean).join(', ')
    + (w.missed ? ` — ${t('needs another look')}` : '');
  return (
    <li className="mn-results-word-cell">
      <button
        type="button"
        className={`mn-results-word${open ? ' is-open' : ''}${w.missed ? ' is-missed' : ''}${w.hanzi.length >= 3 ? ' is-long' : ''}`}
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
 *   itemsStudiedAfter?: number | null,  // meanings studied after the sitting; derived from srsMap when omitted
 *   dailyCounts?: { before: number, now: number } | null,  // today's card count around the sitting; estimated when omitted
 * }} props
 *
 * `itemsStudied` is the count when the sitting STARTED (the drill ladder's
 * meter animates from it to the count after).
 */
/**
 * Results "Continue · …" label. The frozen meta keeps the next step's title as
 * an untranslated key, which for tales is a template ("Read the {zh} ({en}) tale")
 * with its values in titleParams — translate it here with those params so the
 * button never shows literal {zh}/{en}. Falls back to the prebuilt cta when the
 * meta has no title (e.g. the Results preview).
 */
function pathContinueCtaLabel(pathContinue, t = (key) => key) {
  if (!pathContinue) return '';
  const title = pathContinue.title;
  if (!title) return pathContinue.cta || '';
  const params = pathContinue.titleParams || pathContinue.action?.step?.titleParams || {};
  return `${t('Continue')} · ${t(title, params)}`;
}

export default function SessionResults({
  stats,
  onExit,
  onAgain,
  onComplete = null,
  itemsStudied = 0,
  pathContinue = null,
  onContinuePath = null,
  srsMap = null,
  itemsStudiedAfter = null,
  dailyCounts = null,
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
  // A leftover "No audio for this sentence" banner must never sit over the results actions.
  useEffect(() => { dismissNoAudio(); }, []);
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

  // Today's rank now, and before this sitting (so the ring fills the distance
  // this sitting covered, and a climb is celebrated).
  const { rank, rankBefore } = useMemo(() => {
    const daily = getDailyWordProgress();
    const goal = getDailyGoal();
    const g = goal > 0 ? goal : 20;
    const now = Number.isFinite(dailyCounts?.now) ? dailyCounts.now : (daily.count || 0);
    const before = Number.isFinite(dailyCounts?.before) ? dailyCounts.before : dailyCountBefore(now, total);
    return {
      rank: getDailyTier(now, g),
      rankBefore: getDailyTier(Math.min(before, now), g),
    };
  }, [dailyCounts?.before, dailyCounts?.now, total]);
  const rankUp = !!rank.current && rank.index > rankBefore.index;
  // The next rank is within a few cards: worth a nudge.
  const rankAlmost = !rankUp && !rank.atApex && rank.toNext > 0
    && (rank.toNext <= 3 || rank.ringValue >= 0.8);

  // The drill ladder. `itemsStudied` is the count when the sitting started
  // (Study freezes it at mount); the count after comes from the saved progress,
  // unless the caller passes it. Gated by drillFocusAt (same as
  // nextLockedDrill), so the distance shown matches when a drill opens.
  const itemsAfter = useMemo(() => {
    if (Number.isFinite(itemsStudiedAfter)) return Math.max(itemsStudied || 0, itemsStudiedAfter);
    try {
      const map = srsMap || loadGame()?.srsMap || {};
      return Math.max(itemsStudied || 0, getItemsStudied(map) || 0);
    } catch { return itemsStudied || 0; }
  }, [itemsStudied, itemsStudiedAfter, srsMap]);
  const ladder = useMemo(() => unlockMilestone(itemsStudied || 0, itemsAfter), [itemsStudied, itemsAfter]);
  const nextUnlock = ladder.next;
  const unlock = ladder.progress;
  const justUnlocked = ladder.justUnlocked;
  const justUnlockedRing = useMemo(
    () => (justUnlocked ? unlockProgress(justUnlocked, itemsAfter, { before: itemsStudied || 0 }) : null),
    [justUnlocked, itemsAfter, itemsStudied],
  );

  // The words are the reward: all of them, tap/hover to see the meaning.
  const words = useMemo(() => resultWords(stats.met, { lang: isSpanish ? 'spanish' : 'en' }), [stats.met, isSpanish]);
  const missedN = words.filter((w) => w.missed).length;
  const newN = words.filter((w) => w.introduced).length;
  const [openWord, setOpenWord] = useState(null);
  const [wordsOpen, setWordsOpen] = useState(false); // grid starts collapsed; header keeps count + miss marker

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
          {hasKnowledgeDelta && (
            <p className="mn-results-knowledge mn-result-in" style={step(340)}>
              {introduced > 0 && !wordsLead && (
                <span><strong className="mn-mono">+{introduced}</strong> {t('new')}</span>
              )}
              {newLearning > 0 && (
                <span><strong className="mn-mono">+{newLearning}</strong> {t('learning')}</span>
              )}
              {newLearned > 0 && (
                <span><strong className="mn-mono">+{newLearned}</strong> {t('learned')}</span>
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
            <button type="button" className="mn-results-words-head" data-testid="results-words-toggle" aria-expanded={wordsOpen} onClick={() => setWordsOpen((v) => !v)}>
              <span className="mn-results-words-text">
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
              </span>
              <svg className="mn-results-words-chev" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M3 5.25 7 9.25 11 5.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            {wordsOpen && (
              <>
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
            <p className="mn-results-words-hint">{t('Tap a word to see its meaning')}</p>
              </>
            )}
          </section>
        ) : null}

        <section className="mn-results-next mn-result-in" style={step(520)} aria-labelledby="mn-results-next-title">
          <h2 id="mn-results-next-title" className="mn-results-section-label mn-results-next-title" data-testid="results-next-title">{t('What’s next')}</h2>
          {newTale && (
            <button
              type="button"
              className="mn-ms mn-ms-tale is-reward"
              data-testid="results-new-tale"
              onClick={openNewTale}
              aria-label={t('New story unlocked: {title}. Read it', { title: newTale.title })}
            >
              <Sparkles />
              <span className="mn-ms-gift mn-hanzi" aria-hidden="true">书</span>
              <span className="mn-ms-body" aria-hidden="true">
                <span className="mn-ms-label">{t('New story unlocked')}</span>
                <span className="mn-ms-title mn-hanzi">{newTale.title}</span>
              </span>
              <span className="mn-ms-go" aria-hidden="true">{t('Read it')} ›</span>
            </button>
          )}

          <div className="mn-ms-grid">
            {justUnlocked ? (
              <div
                className="mn-ms mn-results-unlock is-reward"
                style={{ '--ms-accent': drillSkillColor(justUnlocked) }}
              >
                <Sparkles />
                <MilestoneRing from={justUnlockedRing?.fromRatio ?? 0} to={1}>
                  <span className="mn-ms-glyph mn-hanzi">{justUnlocked.glyph}</span>
                </MilestoneRing>
                <span className="mn-ms-body">
                  <span className="mn-ms-label">
                    {ladder.alsoUnlocked > 0
                      ? t('New drills unlocked')
                      : t('New drill unlocked')}
                  </span>
                  <span className="mn-ms-title">{t(justUnlocked.label)}</span>
                  <span className="mn-ms-meter">{t('Ready in All drills')}</span>
                  {nextUnlock && unlock && (
                    <span className="mn-ms-then">
                      {t('Next: {drill}', { drill: t(nextUnlock.label) })}
                      {' · '}
                      <span className="mn-ms-nowrap">
                        {unlock.left === 1
                          ? t('1 meaning to go')
                          : t('{n} meanings to go', { n: unlock.left })}
                      </span>
                    </span>
                  )}
                </span>
              </div>
            ) : nextUnlock && unlock ? (
              <div
                className={`mn-ms mn-results-unlock${unlock.almost ? ' is-almost' : ''}`}
                style={{ '--ms-accent': drillSkillColor(nextUnlock) }}
              >
                <MilestoneRing
                  from={unlock.fromRatio}
                  to={unlock.ratio}
                  progress={{
                    label: t('{n} of {total} meanings studied', { n: unlock.studied, total: unlock.total }),
                    min: unlock.from,
                    max: unlock.total,
                    now: unlock.studied,
                  }}
                >
                  <span className="mn-ms-glyph mn-hanzi" aria-hidden="true">{nextUnlock.glyph}</span>
                </MilestoneRing>
                <span className="mn-ms-body">
                  <span className="mn-ms-label">
                    {t('Next unlock')}
                    {unlock.almost && <span className="mn-ms-badge">{t('Almost there')}</span>}
                  </span>
                  <span className="mn-ms-title">{t(nextUnlock.label)}</span>
                  <span className="mn-ms-meter">
                    {unlock.left === 1
                      ? t('1 meaning to go')
                      : t('{n} meanings to go', { n: unlock.left })}
                    {ladder.gained > 0 && (
                      <span className="mn-ms-gain"> · {t('+{n} this session', { n: ladder.gained })}</span>
                    )}
                  </span>
                </span>
              </div>
            ) : null}

            <div
              className={`mn-ms mn-results-rank${rank.current ? '' : ' is-unearned'}${rankUp ? ' is-reward' : ''}${rankAlmost ? ' is-almost' : ''}`}
              style={{ '--ms-accent': rankTier.color }}
            >
              {rankUp && <Sparkles />}
              <MilestoneRing
                from={rankUp ? 0 : rankBefore.ringValue}
                to={rank.atApex ? 1 : rank.ringValue}
                delay={820}
              >
                <TierEmblem id={rankTier.id} size={44} active={!!rank.current} />
              </MilestoneRing>
              <span className="mn-ms-body">
                <span className="mn-ms-label">
                  {rankUp ? t('New rank today') : t('Daily rank')}
                  {rankAlmost && <span className="mn-ms-badge">{t('Almost there')}</span>}
                </span>
                <span className="mn-ms-title">
                  <span className="mn-hanzi">{rankTier.hanzi}</span> {t(rankTier.en)}
                </span>
                <span className="mn-ms-meter">{rankLine}</span>
              </span>
            </div>
          </div>
        </section>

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
              {pathContinueCtaLabel(pathContinue, t)}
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
