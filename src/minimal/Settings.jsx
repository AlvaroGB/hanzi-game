import { useState } from 'react';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { DAILY_WORD_GOAL_DEFAULT } from '../utils/streak.js';
import { clearAllProgress } from '../utils/progressReset.js';
import { useViewport } from './useViewport.js';
import { SESSION_LENGTHS, getSessionLength, setSessionLength } from './data.js';
import { firebaseConfigured } from '../firebase';
import { paywallEnabled, isPro, isTrialing, trialDaysLeft, isHskLevelLocked } from './plan.js';
import vocabAll from '../hsk-vocabulary.json';
import HelpTip from './HelpTip.jsx';
import JoinClass from './JoinClass.jsx';
import { getClassLevel, markClassLevelOverride } from './classCap.js';
import { DAILY_TIERS, GOAL_TIER, tierThreshold } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';

// Real per-level word counts within the app's HSK 1–3 scope, derived from the
// vocab data so the subtitles never drift from what Library / Progress show.
const HSK_COUNTS = vocabAll.reduce((m, v) => {
  if (v.hsk >= 1 && v.hsk <= 3) m[v.hsk] = (m[v.hsk] || 0) + 1;
  return m;
}, {});

const THEME_OPTIONS = [
  { key: 'auto',  label: 'Auto',  hint: 'Follow system' },
  { key: 'light', label: 'Light', hint: '' },
  { key: 'dark',  label: 'Dark',  hint: '' },
];

const HSK_OPTIONS = [
  { level: 1, label: 'HSK 1', tier: 'Beginner' },
  { level: 2, label: 'HSK 2', tier: 'Elementary' },
  { level: 3, label: 'HSK 3', tier: 'Intermediate' },
];

const GOAL_KEY = 'hanzi_daily_word_goal';

function readGoal() {
  try {
    const v = parseInt(localStorage.getItem(GOAL_KEY) || '', 10);
    return Number.isFinite(v) && v > 0 ? v : DAILY_WORD_GOAL_DEFAULT;
  } catch { return DAILY_WORD_GOAL_DEFAULT; }
}

function writeGoal(n) {
  try { localStorage.setItem(GOAL_KEY, String(n)); } catch {}
}

export default function Settings({ onClose, onChanged, theme = 'auto', onThemeChange, user, authError, onSignIn, onSignOut, signingIn = false, authResolved = true, cloudSettled = true, onUpgrade, onManageSubscription, isAdmin = false, onOpenTeacher, onOpenAdmin }) {
  const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: [1] };
  const [hsk, setHsk] = useState(new Set(save.hskLevels || [1]));
  const [goal, setGoal] = useState(readGoal());
  const [sessionLen, setSessionLen] = useState(getSessionLength());
  const [clearConfirm, setClearConfirm] = useState(false);
  const { isDesktop } = useViewport();

  const setSessionAndSave = (n) => {
    setSessionLen(n);
    setSessionLength(n);
    onChanged?.();
  };

  // The student's enrolled class HSK level, if any (null = none / all levels).
  // A non-null value means their study DEFAULTS to that level (the soft cap),
  // surfaced as a gentle note below; the toggles still work freely.
  const classLevel = getClassLevel();

  const toggle = (level) => {
    const next = new Set(hsk);
    if (next.has(level)) {
      if (next.size > 1) next.delete(level); // at least one level required
    } else {
      next.add(level);
    }
    setHsk(next);
    const levels = Array.from(next).sort();
    saveGame(save.srsMap, save.stats, levels);
    // Choosing levels by hand is the override: from now on, the class default
    // never re-seeds, so this choice sticks across reloads / profile re-reads.
    if (classLevel != null) markClassLevelOverride();
    onChanged?.();
  };

  const setGoalAndSave = (n) => {
    setGoal(n);
    writeGoal(n);
    onChanged?.();
  };

  const doClear = () => {
    if (!clearConfirm) {
      setClearConfirm(true);
      // Reset the confirm prompt if the user doesn't follow through in a few seconds
      setTimeout(() => setClearConfirm(false), 4000);
      return;
    }
    try {
      clearAllProgress();          // SRS, streak/daily, drills, tales, blooms, grammar, Tea House
    } catch {}
    window.location.reload();
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: isDesktop ? 'center' : 'flex-end',
        justifyContent: 'center',
        zIndex: 20,
        animation: 'mn-fade-up 200ms ease-out',
        padding: isDesktop ? 24 : 0,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg"
        style={{
          background: 'var(--mn-surface)',
          width: '100%',
          maxWidth: 560,
          margin: '0 auto',
          borderTopLeftRadius: isDesktop ? 22 : 28,
          borderTopRightRadius: isDesktop ? 22 : 28,
          borderBottomLeftRadius: isDesktop ? 22 : 0,
          borderBottomRightRadius: isDesktop ? 22 : 0,
          padding: isDesktop ? '24px 28px 28px' : '12px 20px 32px',
          maxHeight: isDesktop ? '82vh' : '88vh',
          overflowY: 'auto',
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
          boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
        }}
      >
        {!isDesktop && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <div style={{ width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0 16px' }}>
          <div className="mn-title-1">Settings</div>
          <button onClick={onClose} className="mn-pill" style={{ background: 'var(--mn-surface-2)' }}>Done</button>
        </div>

        {/* Account */}
        {firebaseConfigured && (
        <>
        <div className="mn-section-head" style={{ padding: '0 4px', display: 'flex', alignItems: 'center', gap: 5 }}>
          Account
          <HelpTip title="Why sign in?">
            Signing in syncs your vocabulary, streak and progress to the cloud, so you can pick up on your phone where you left off on your laptop — and never lose your history if you clear this browser. It's optional: everything works signed out, stored on this device.
          </HelpTip>
        </div>
        <div className="mn-card" style={{ padding: 16, marginBottom: 24 }}>
          {!authResolved ? (
            <div className="mn-caption" style={{ textAlign: 'center', padding: '6px 0' }}>
              Checking sign-in…
            </div>
          ) : user ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {user.photoURL ? (
                <img src={user.photoURL} alt="" referrerPolicy="no-referrer"
                     style={{ width: 40, height: 40, borderRadius: 999, flexShrink: 0 }} />
              ) : (
                <div style={{
                  width: 40, height: 40, borderRadius: 999, flexShrink: 0,
                  background: 'color-mix(in oklab, var(--mn-tint) 18%, transparent)',
                  color: 'var(--mn-tint)', fontSize: 17, fontWeight: 600,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {(user.displayName || user.email || '?').trim()[0]?.toUpperCase()}
                </div>
              )}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {user.displayName || 'Signed in'}
                </div>
                <div className="mn-caption" style={{ marginTop: 1, display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                    {user.email}
                  </span>
                  <span aria-hidden="true" style={{ color: 'var(--mn-text-3)', flexShrink: 0 }}>·</span>
                  {cloudSettled ? (
                    <span aria-live="polite" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mn-success)' }}>
                      <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}>
                        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Synced
                    </span>
                  ) : (
                    <span aria-live="polite" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mn-text-3)' }}>
                      <MiniSpinner />
                      Syncing…
                    </span>
                  )}
                </div>
              </div>
              <button onClick={onSignOut} className="mn-pill" style={{ background: 'var(--mn-surface-2)' }}>
                Sign out
              </button>
            </div>
          ) : (
            <>
              <button
                onClick={onSignIn}
                disabled={signingIn}
                aria-busy={signingIn}
                className="mn-cta"
                style={{ background: 'var(--mn-surface-2)', color: 'var(--mn-text)', boxShadow: 'none', gap: 10, opacity: signingIn ? 0.6 : 1 }}
              >
                {signingIn ? <Spinner /> : <GoogleMark />}
                {signingIn ? 'Signing in…' : 'Sign in with Google'}
              </button>
              <div className="mn-caption" style={{ marginTop: 10, textAlign: 'center' }}>
                Sync your progress across devices. Optional — everything works
                signed out, stored on this device.
              </div>
              <div className="mn-caption" style={{ marginTop: 8, textAlign: 'center' }}>
                By signing in you agree to our{' '}
                <a href="/terms.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mn-tint)' }}>Terms</a>
                {' '}and{' '}
                <a href="/privacy.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mn-tint)' }}>Privacy Policy</a>.
              </div>
            </>
          )}
          <div aria-live="polite">
            {authError && (
              <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-danger)', textAlign: 'center' }}>
                {authError}
              </div>
            )}
          </div>
        </div>
        </>
        )}

        {/* Plan — only visible once the paywall is live (dormant by default). */}
        {paywallEnabled() && (
          <>
            <div className="mn-section-head" style={{ padding: '0 4px', display: 'flex', alignItems: 'center', gap: 5 }}>
              Plan
              <HelpTip title="Free vs Pro">
                The core study loop — Smart Mix, the six skills, HSK 1, streaks and stats — is free forever. Pro unlocks the AI-powered extras: chat with Yun in the Tea House, grow sentences in Sentence Bloom, and the full HSK 2–3 vocabulary.
              </HelpTip>
            </div>
            <div className="mn-card" style={{ padding: 16, marginBottom: 24 }}>
              {isPro() ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="mn-hanzi" style={{
                      width: 36, height: 36, borderRadius: 9, flexShrink: 0,
                      background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                      color: 'var(--mn-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 18,
                    }}>侠</div>
                    <div style={{ flex: 1 }}>
                      {isTrialing() ? (
                        <>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>Free trial</div>
                          <div className="mn-caption" style={{ marginTop: 1 }}>
                            {trialDaysLeft()} day{trialDaysLeft() === 1 ? '' : 's'} left · everything unlocked.
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ fontSize: 15, fontWeight: 600 }}>Hanzi Samurai Pro</div>
                          <div className="mn-caption" style={{ marginTop: 1 }}>Active — thank you for supporting the app.</div>
                        </>
                      )}
                    </div>
                  </div>
                  {isTrialing() ? (
                    <button onClick={onUpgrade} className="mn-cta" style={{ marginTop: 14 }}>
                      Subscribe to keep Pro
                    </button>
                  ) : (
                    <button
                      onClick={onManageSubscription}
                      className="mn-callout"
                      style={{ display: 'block', width: '100%', textAlign: 'center', color: 'var(--mn-text-2)', padding: 12, marginTop: 12 }}
                    >
                      Manage subscription
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>Free plan</div>
                  <div className="mn-caption" style={{ marginBottom: 12 }}>
                    Unlock Tea House, Sentence Bloom and HSK 2–3 with Pro.
                  </div>
                  <button onClick={onUpgrade} className="mn-cta">Upgrade to Pro</button>
                </>
              )}
            </div>
          </>
        )}

        {/* Teacher mode — admin-only. Invisible to everyone else. */}
        {isAdmin && (
          <>
            <div className="mn-section-head" style={{ padding: '0 4px' }}>Admin</div>
            <div className="mn-list" style={{ marginBottom: 24 }}>
              <button
                className="mn-row mn-row-tap mn-pressable"
                onClick={() => onOpenAdmin?.()}
                style={{ width: '100%' }}
              >
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500 }}>Admin dashboard</div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>Users and licenses</div>
                </div>
                <span className="mn-caption" aria-hidden="true">›</span>
              </button>
              <button
                className="mn-row mn-row-tap mn-pressable"
                onClick={() => onOpenTeacher?.()}
                style={{ width: '100%' }}
              >
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500 }}>Teacher mode</div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>Classes and rosters</div>
                </div>
                <span className="mn-caption" aria-hidden="true">›</span>
              </button>
            </div>
          </>
        )}

        <div className="mn-section-head" style={{ padding: '0 4px', display: 'flex', alignItems: 'center', gap: 5 }}>
          HSK levels
          <HelpTip title="HSK levels">
            HSK is China's official proficiency exam. Turning a level on adds its words to your study pool; turning it off keeps sessions focused. We cover HSK 1–3 — the ~600 most common words, enough for everyday conversation. Start with HSK 1 and add levels as you grow.
          </HelpTip>
        </div>
        {classLevel != null && (
          <div
            className="mn-card"
            style={{
              padding: '10px 14px', marginBottom: 10,
              background: 'color-mix(in oklab, var(--mn-tint) 8%, transparent)',
              border: '1px solid color-mix(in oklab, var(--mn-tint) 22%, transparent)',
            }}
          >
            <div className="mn-caption" style={{ color: 'var(--mn-text)' }}>
              Your class is focusing on HSK {classLevel}. You can still choose any level.
            </div>
          </div>
        )}
        <div className="mn-list" style={{ marginBottom: 24 }}>
          {HSK_OPTIONS.map(opt => {
            const on = hsk.has(opt.level);
            // HSK 2/3 are Pro. For a free user (paywall live) the toggle would
            // silently select a level they can't actually study, so instead show
            // a Pro lock and route the tap to the paywall — no confusing no-op.
            const proLocked = isHskLevelLocked(opt.level);
            return (
              <button
                key={opt.level}
                className="mn-row mn-row-tap mn-pressable"
                onClick={() => proLocked ? onUpgrade?.(opt.level >= 3 ? 'hsk3' : 'hsk2') : toggle(opt.level)}
                aria-label={proLocked ? `${opt.label} — unlock with Pro` : undefined}
                style={{ width: '100%' }}
              >
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500, display: 'flex', alignItems: 'center', gap: 7 }}>
                    {opt.label}
                    {proLocked && (
                      <span className="mn-pill" style={{
                        height: 19, fontSize: 11, fontWeight: 600, padding: '0 7px',
                        background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
                        color: 'var(--mn-tint)',
                      }}>Pro</span>
                    )}
                  </div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>
                    {opt.tier} · {(HSK_COUNTS[opt.level] || 0).toLocaleString()} words
                  </div>
                </div>
                {proLocked
                  ? <span className="mn-caption" aria-hidden="true" style={{ color: 'var(--mn-text-3)' }}>›</span>
                  : <ToggleSwitch on={on} />}
              </button>
            );
          })}
        </div>

        {/* Join a class — student side, visible to ALL signed-in users (the
            admin-only Teacher mode above is the teacher side). */}
        <JoinClass user={user} onSignIn={onSignIn} signingIn={signingIn} />

        <div className="mn-section-head" style={{ padding: '24px 4px 0', display: 'flex', alignItems: 'center', gap: 5 }}>
          Daily goal
          <HelpTip title="Daily goal">
            How many words you aim to study each day. It fills the ring on Today and sets your scholar rank. A realistic goal you hit daily builds a habit — pick a number you can keep on busy days, not your best ones.
          </HelpTip>
        </div>
        <div className="mn-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Words per day</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Drives the ring on Today</div>
            </div>
            <div className="mn-mono" style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em' }}>{goal}</div>
          </div>
          <input
            type="range"
            min={5} max={100} step={5}
            value={goal}
            onChange={e => setGoalAndSave(parseInt(e.target.value, 10))}
            style={{ width: '100%', accentColor: 'var(--mn-tint)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span className="mn-caption">5</span>
            <span className="mn-caption">100</span>
          </div>
        </div>

        <DailyLadder goal={goal} />

        <div className="mn-section-head" style={{ padding: '24px 4px 0', display: 'flex', alignItems: 'center', gap: 5 }}>
          Session length
          <HelpTip title="Session length">
            How many cards a Smart Mix or drill runs before wrapping up. Shorter sessions are easier to start and finish — and frequent short bursts spaced through the day beat one long slog for memory. Bump it up when you want a deeper sit-down.
          </HelpTip>
        </div>
        <div className="mn-card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Cards per session</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Smart Mix &amp; drills</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {SESSION_LENGTHS.map(n => {
                const on = sessionLen === n;
                return (
                  <button
                    key={n}
                    onClick={() => setSessionAndSave(n)}
                    className="mn-pill mn-mono mn-pressable"
                    aria-pressed={on}
                    style={{
                      minWidth: 40, justifyContent: 'center',
                      ...(on ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' } : {}),
                    }}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mn-section-head" style={{ padding: '24px 4px 0' }}>Appearance</div>
        <div className="mn-list">
          {THEME_OPTIONS.map(opt => {
            const on = theme === opt.key;
            return (
              <button
                key={opt.key}
                className="mn-row mn-row-tap mn-pressable"
                onClick={() => onThemeChange?.(opt.key)}
                style={{ width: '100%' }}
                aria-pressed={on}
              >
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500 }}>{opt.label}</div>
                  {opt.hint && <div className="mn-caption" style={{ marginTop: 2 }}>{opt.hint}</div>}
                </div>
                <div style={{
                  width: 22, height: 22, borderRadius: '50%',
                  border: `2px solid ${on ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 22%, transparent)'}`,
                  background: on ? 'var(--mn-tint)' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 160ms ease',
                }}>
                  {on && <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                    <path d="M3 7l3 3 5-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mn-section-head" style={{ padding: '24px 4px 0', display: 'flex', alignItems: 'center', gap: 5 }}>
          Danger zone
          <HelpTip title="Clear all progress">
            Permanently wipes your spaced-repetition memory, streak and daily counts on this device — a fresh start. There's no undo. If you're signed in, clearing here doesn't touch other signed-in devices until they sync.
          </HelpTip>
        </div>
        <button
          onClick={doClear}
          className="mn-card mn-row mn-row-tap"
          style={{
            width: '100%', padding: 16,
            color: 'var(--mn-danger)',
            background: clearConfirm
              ? 'color-mix(in oklab, var(--mn-danger) 14%, transparent)'
              : 'var(--mn-surface)',
            border: clearConfirm ? '1px solid var(--mn-danger)' : 'none',
            transition: 'background 160ms ease, border-color 160ms ease',
          }}
        >
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontSize: 16, fontWeight: 500 }}>
              {clearConfirm ? 'Tap again to confirm' : 'Clear all progress'}
            </div>
            <div className="mn-caption" style={{ marginTop: 2,
              color: clearConfirm ? 'var(--mn-danger)' : 'var(--mn-text-2)' }}>
              {clearConfirm
                ? 'This will wipe SRS, streak, daily count.'
                : 'Reset SRS, streak, and daily progress.'}
            </div>
          </div>
        </button>

        <div className="mn-section-head" style={{ padding: '24px 4px 0' }}>About</div>
        <div className="mn-list">
          <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="mn-row mn-row-tap" style={{ width: '100%', textDecoration: 'none', color: 'inherit' }}>
            <div style={{ flex: 1, textAlign: 'left', fontSize: 16, fontWeight: 500 }}>Terms of Service</div>
            <span className="mn-caption" aria-hidden="true">↗</span>
          </a>
          <a href="/privacy.html" target="_blank" rel="noopener noreferrer" className="mn-row mn-row-tap" style={{ width: '100%', textDecoration: 'none', color: 'inherit' }}>
            <div style={{ flex: 1, textAlign: 'left', fontSize: 16, fontWeight: 500 }}>Privacy Policy</div>
            <span className="mn-caption" aria-hidden="true">↗</span>
          </a>
        </div>

        <button
          onClick={onClose}
          className="mn-cta"
          style={{ marginTop: 24 }}
        >
          Done
        </button>
      </div>
    </div>
  );
}

// The scholar-rank ladder, explained: each tier's emblem + the word count it
// takes at the user's CURRENT goal. Thresholds come straight from dailyTiers
// (tierThreshold), so they re-compute whenever `goal` changes — no math here.
function DailyLadder({ goal }) {
  return (
    <div style={{ marginTop: 12 }}>
      <div className="mn-card" style={{ padding: 16 }}>
        <div className="mn-caption" style={{ marginBottom: 12, lineHeight: 1.45 }}>
          Each day you climb a ladder of ranks as you study. Reaching your goal of{' '}
          {goal} words makes you the {GOAL_TIER.en} — keep going to ascend toward the Dragon.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {DAILY_TIERS.map(tier => {
            const need = tierThreshold(tier, goal);
            const isGoal = tier.id === GOAL_TIER.id;
            return (
              <div
                key={tier.id}
                style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '6px 8px', borderRadius: 12,
                  background: isGoal
                    ? 'color-mix(in oklab, var(--mn-success) 10%, transparent)'
                    : 'transparent',
                }}
              >
                <div style={{ flexShrink: 0, width: 32, display: 'flex', justifyContent: 'center' }}>
                  <TierEmblem id={tier.id} size={30} />
                </div>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 7 }}>
                  <span className="mn-hanzi" style={{ fontSize: 16 }}>{tier.hanzi}</span>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{tier.en}</span>
                  {isGoal && (
                    <span className="mn-caption" style={{ color: 'var(--mn-success)', fontWeight: 600 }}>
                      your goal
                    </span>
                  )}
                </div>
                <div className="mn-mono" style={{ fontSize: 13, fontWeight: 500, color: 'var(--mn-text-2)', flexShrink: 0 }}>
                  {need === 1 ? '1 word' : `${need} words`}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function GoogleMark() {
  // Google "G" — official four-colour mark.
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style={{ animation: 'mn-spin 0.7s linear infinite' }}>
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M9 2a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Smaller spinner tuned for the inline "Syncing…" trust signal in the account row.
function MiniSpinner() {
  return (
    <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden="true" style={{ animation: 'mn-spin 0.7s linear infinite', flexShrink: 0 }}>
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M9 2a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function ToggleSwitch({ on }) {
  return (
    <div style={{
      width: 50, height: 30, borderRadius: 999,
      background: on ? 'var(--mn-success)' : 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
      position: 'relative',
      transition: 'background 200ms ease',
      flexShrink: 0,
    }}>
      <div style={{
        position: 'absolute', top: 2, left: on ? 22 : 2,
        width: 26, height: 26, borderRadius: 999,
        background: '#fff',
        boxShadow: '0 1px 3px rgba(0,0,0,.2)',
        transition: 'left 200ms cubic-bezier(.2,.7,.2,1)',
      }} />
    </div>
  );
}
