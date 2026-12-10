// ============================================================
// SESSION RESULTS — the post-round payoff
// ------------------------------------------------------------
// After a study sitting this is the beat that has to land. Seal + accuracy
// hero, then a compact skills contribution (spectrum + tiles), then rank /
// unlock, then path CTAs (Today's path continue first).
// ============================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { getDailyGoal } from './data.js';
import { SKILLS } from './data.js';
import { nextLockedDrill } from './drills.js';
import { getDailyTier, FIRST_TIER } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import { getDailyWordProgress } from '../utils/streak.js';
import { useUiLanguage } from './useUiLanguage.js';
import { playUiSfx } from './uiSfx.js';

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

function ResultMark({ pct, shown, color }) {
  const R = 54;
  const CIRC = 2 * Math.PI * R;
  const end = CIRC * (1 - Math.max(0, Math.min(1, pct / 100)));
  return (
    <div className="mn-results-mark" role="img" aria-label={`${pct} percent`}>
      <svg width="148" height="148" viewBox="0 0 148 148" aria-hidden="true">
        <circle
          cx="74"
          cy="74"
          r={R}
          fill="none"
          strokeWidth="8"
          stroke="color-mix(in oklab, var(--mn-text) 10%, transparent)"
        />
        <circle
          className="mn-result-ring"
          cx="74"
          cy="74"
          r={R}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          transform="rotate(-90 74 74)"
          style={{
            strokeDasharray: CIRC,
            '--mn-ring-len': CIRC,
            '--mn-ring-end': end,
            filter: `drop-shadow(0 0 14px color-mix(in oklab, ${color} 50%, transparent))`,
          }}
        />
      </svg>
      <div className="mn-results-mark-readout" style={{ color }}>
        <span className="mn-mono">{shown}</span>
        <span className="mn-results-pct-unit">%</span>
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

function SkillChip({ skill, n, index }) {
  return (
    <div
      className="mn-result-skill mn-result-in"
      style={{
        '--skill': skill.color,
        '--mn-stagger': `${520 + index * 50}ms`,
      }}
    >
      <span className="mn-result-skill-glyph mn-hanzi" aria-hidden="true">{skill.glyph}</span>
      <span className="mn-result-skill-label">{skill.label}</span>
      <span className="mn-result-skill-n mn-mono">{n}</span>
    </div>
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
}) {
  const { t } = useUiLanguage();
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
  const total = stats.recall + stats.reading + stats.listening
    + (stats.phonetics || 0) + (stats.writing || 0) + (stats.production || 0);
  const correct = stats.correct;
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
  const pctShown = useCountUp(pct, 900, 280);
  const correctShown = useCountUp(correct, 820, 320);
  const newLearning = stats.newLearning || 0;
  const newLearned = stats.newLearned || 0;
  const introduced = stats.introduced || 0;
  const hasKnowledgeDelta = newLearning > 0 || newLearned > 0 || introduced > 0;
  // Digestion nudge: Learning grew, nothing became Learned, and stock is already high.
  const stockLevel = stats.learningStockLevel || null;
  const showDigestNudge = (stockLevel === 'elevated' || stockLevel === 'overload')
    && newLearned === 0
    && (newLearning > 0 || introduced > 0);

  const storyTitle = pct >= 90 ? t('Clean round')
    : pct >= 70 ? t('Solid work')
    : pct >= 45 ? t('Good work')
    : total > 0 ? t('Keep going')
    : t('Session complete');

  const rank = useMemo(() => {
    const daily = getDailyWordProgress();
    const goal = getDailyGoal();
    return getDailyTier(daily.count || 0, goal > 0 ? goal : 20);
  }, []);

  const nextUnlock = useMemo(() => nextLockedDrill(itemsStudied || 0), [itemsStudied]);
  const meaningsToUnlock = nextUnlock
    ? Math.max(0, (nextUnlock.unlockAt || 0) - (itemsStudied || 0))
    : 0;

  const bySkill = SKILLS
    .map((s) => ({ ...s, n: stats[s.key] || 0 }))
    .filter((b) => b.n > 0);

  const accent = rank.current ? rank.current.color : FIRST_TIER.color;
  const washA = bySkill[0]?.color || accent;
  const washB = bySkill[1]?.color || bySkill[0]?.color || accent;

  const { shown: metShown, extra: metExtra } = metLine(stats.met);

  const moodClass = pct >= 90 ? 'is-sharp'
    : pct >= 70 ? 'is-solid'
    : pct >= 45 ? 'is-good'
    : 'is-push';

  return (
    <div className={`mn-results mn-enter ${moodClass}`}>
      <div
        className="mn-results-wash"
        aria-hidden="true"
        style={{ '--wash-a': washA, '--wash-b': washB, '--wash-accent': accent }}
      />

      <div className="mn-results-inner">
        <div className="mn-results-hero">
          <div className="mn-caption mn-results-kicker mn-result-in" style={{ '--mn-stagger': '80ms' }}>
            {t('Session complete')}
          </div>
          <ResultMark pct={pct} shown={pctShown} color={accent} />
          <div className="mn-display mn-results-title mn-result-in" style={{ '--mn-stagger': '280ms' }}>
            {storyTitle}
          </div>
          {metShown.length > 0 && (
            <div className="mn-results-met mn-result-in" style={{ '--mn-stagger': '320ms', marginTop: 8 }}>
              <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{t('You met')}</div>
              <div className="mn-hanzi" style={{ fontSize: 22, letterSpacing: '0.06em', marginTop: 2 }}>
                {metShown.map((m) => m.hanzi).join(' · ')}
                {metExtra > 0 && (
                  <span className="mn-caption" style={{ letterSpacing: 0, marginLeft: 8, color: 'var(--mn-text-3)' }}>
                    +{metExtra}
                  </span>
                )}
              </div>
            </div>
          )}
          {total > 0 && (
            <div className="mn-results-score mn-result-in" style={{ '--mn-stagger': '340ms' }}>
              <span className="mn-mono">{correctShown}</span>
              <span className="mn-results-score-of"> {t('of')} {total}</span>
              <span className="mn-results-score-label"> {t('first try')}</span>
            </div>
          )}
          {hasKnowledgeDelta && (
            <div
              className="mn-results-knowledge mn-result-in"
              style={{
                '--mn-stagger': '440ms',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '8px 14px',
                justifyContent: 'center',
                marginTop: 10,
              }}
            >
              {introduced > 0 && (
                <span className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>
                  <strong className="mn-mono" style={{ color: 'var(--mn-teach, var(--mn-tint))' }}>+{introduced}</strong>
                  {' '}new
                </span>
              )}
              {newLearning > 0 && (
                <span className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>
                  <strong className="mn-mono" style={{ color: 'var(--mn-skill-recall)' }}>+{newLearning}</strong>
                  {' '}Learning
                </span>
              )}
              {newLearned > 0 && (
                <span className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>
                  <strong className="mn-mono" style={{ color: 'var(--mn-success)' }}>+{newLearned}</strong>
                  {' '}Learned
                </span>
              )}
            </div>
          )}
          {showDigestNudge && (
            <div
              className="mn-results-digest mn-result-in"
              style={{ '--mn-stagger': '470ms' }}
            >
              <span aria-hidden="true" style={{ color: 'var(--mn-tint)', flexShrink: 0 }}>
                <PileFullIcon size={16} />
              </span>
              <span>
                {t('Your Learning pile is full — next sessions will deepen what you started.')}
              </span>
            </div>
          )}
        </div>

        {bySkill.length > 0 && (
          <section className="mn-results-skills mn-result-in" style={{ '--mn-stagger': '500ms' }} aria-label="Skills fed">
            {bySkill.length > 1 && (
              <div className="mn-results-spectrum" aria-hidden="true">
                {bySkill.map((b, i) => (
                  <div
                    key={b.key}
                    className="mn-results-spectrum-seg"
                    style={{
                      flexGrow: b.n,
                      background: b.color,
                      '--seg-delay': `${480 + i * 70}ms`,
                    }}
                    title={`${b.label}: ${b.n}`}
                  />
                ))}
              </div>
            )}
            <div className="mn-results-skill-grid">
              {bySkill.map((b, i) => (
                <SkillChip key={b.key} skill={b} n={b.n} index={i} />
              ))}
            </div>
          </section>
        )}

        <div className="mn-results-meta-row mn-result-in" style={{ '--mn-stagger': '700ms' }}>
          <div className="mn-results-meta mn-results-rank">
            <TierEmblem id={rank.current ? rank.current.id : FIRST_TIER.id} size={56} active />
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
              {rank.current ? (
                <>
                  <div className="mn-body" style={{ fontWeight: 750, fontSize: 17 }}>
                    {rank.current.hanzi} {rank.current.en}
                  </div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>
                    {rank.atApex
                      ? t('Apex — the dragon is yours today')
                      : t('{n} more to {rank}', {
                          n: rank.toNext,
                          rank: `${rank.next.hanzi} ${rank.next.en}`,
                        })}
                  </div>
                  {!rank.atApex && (
                    <div className="mn-results-rank-track" aria-hidden="true">
                      <div
                        className="mn-results-rank-fill"
                        style={{
                          width: `${Math.round((rank.ringValue || 0) * 100)}%`,
                          background: accent,
                        }}
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="mn-caption">
                  {t('First rank today: {rank}', { rank: `${FIRST_TIER.hanzi} ${FIRST_TIER.en}` })}
                </div>
              )}
            </div>
          </div>

          {nextUnlock && (
            <div className="mn-results-meta mn-results-unlock">
              <div className="mn-eyebrow" style={{ marginBottom: 4 }}>{t('Next unlock')}</div>
              <div className="mn-body" style={{ fontWeight: 700 }}>
                <span className="mn-hanzi" style={{ marginRight: 6 }}>{nextUnlock.glyph}</span>
                {nextUnlock.label}
              </div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                {meaningsToUnlock === 0
                  ? 'Ready — open All drills'
                  : <>{meaningsToUnlock} more {meaningsToUnlock === 1 ? 'meaning' : 'meanings'}</>}
              </div>
            </div>
          )}
        </div>

        <div className="mn-results-ctas mn-result-in" style={{ '--mn-stagger': '780ms' }}>
          {pathDoneNow ? (
            <>
              <div className="mn-caption mn-results-path-eyebrow">
                {t('Today’s path is done')}
              </div>
              {/* Same exit as "Go to Today", so the step is recorded the same way. */}
              <button type="button" className="mn-cta" autoFocus onClick={onExit}>
                {t('Back to Today')}
              </button>
            </>
          ) : onContinuePath && pathContinue?.cta ? (
            <>
              <div className="mn-caption mn-results-path-eyebrow">
                {pathContinue.title
                  ? t('Next on today’s path · {title}', { title: pathContinue.title })
                  : (pathContinue.eyebrow || t("Today’s path"))}
              </div>
              <button
                type="button"
                className="mn-cta"
                autoFocus
                onClick={() => onContinuePath(pathContinue)}
              >
                {pathContinue.cta}
              </button>
            </>
          ) : onAgain ? (
            <button type="button" className="mn-cta" autoFocus onClick={onAgain}>
              Study again
            </button>
          ) : (
            <button type="button" className="mn-cta" autoFocus onClick={onExit}>
              Done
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
                  Study again
                </button>
              )}
              <button type="button" className="mn-results-alt-btn" onClick={onExit}>
                {onContinuePath ? 'Go to Today' : 'Done'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
