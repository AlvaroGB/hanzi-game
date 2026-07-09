import { useState } from 'react';
import { DAILY_WORD_GOAL_DEFAULT } from '../utils/streak.js';
import { clearAllProgress } from '../utils/progressReset.js';
import { setCloudLoadInProgress } from '../utils/saveLoad.js';
import { useViewport } from './useViewport.js';
import { SESSION_LENGTHS, getSessionLength, setSessionLength } from './data.js';
import { firebaseConfigured, deleteCloudSave } from '../firebase';
import { paywallEnabled, isPro, isTrialing, trialDaysLeft } from './plan.js';
import HelpTip from './HelpTip.jsx';
import JoinClass from './JoinClass.jsx';
import { SignInButton, TermsPrivacyNote, SyncStatus } from './AuthUI.jsx';
import { DAILY_TIERS, GOAL_TIER, tierThreshold } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';

const THEME_OPTIONS = [
  { key: 'auto',  label: 'Auto',  hint: 'Follow system' },
  { key: 'light', label: 'Light', hint: '' },
  { key: 'dark',  label: 'Dark',  hint: '' },
];

const GOAL_KEY = 'hanzi_daily_word_goal';

// The word the user must type to arm "Clear all progress" (matched
// case-insensitively after trimming). Replaces the old two-tap confirm.
const CLEAR_CONFIRM_WORD = 'delete';

function readGoal() {
  try {
    const v = parseInt(localStorage.getItem(GOAL_KEY) || '', 10);
    return Number.isFinite(v) && v > 0 ? v : DAILY_WORD_GOAL_DEFAULT;
  } catch { return DAILY_WORD_GOAL_DEFAULT; }
}

function writeGoal(n) {
  try { localStorage.setItem(GOAL_KEY, String(n)); } catch {}
}

export default function Settings({ onClose, onChanged, theme = 'auto', onThemeChange, user, authError, onSignIn, onSignOut, signingIn = false, authResolved = true, cloudSettled = true, onUpgrade, onManageSubscription, isAdmin = false, onOpenTeacher, onOpenAdmin, onShowShortcuts }) {
  const [goal, setGoal] = useState(readGoal());
  const [sessionLen, setSessionLen] = useState(getSessionLength());
  // Type-to-confirm for the destructive "Clear all progress" action: the user
  // must type the word below before the button does anything. `clearing` gates
  // the async cloud delete (disable + spinner); `clearError` surfaces a failed
  // cloud delete so we never reload into restored data and fake success.
  const [confirmText, setConfirmText] = useState('');
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState(null);
  const { isDesktop } = useViewport();

  // Trial state for the Plan card. trialDaysLeft() floors at 1 while the trial
  // is live, so the ONLY singular case (1 day) is rendered as "Last day" and
  // every numeric day count shown is >= 2 — sidesteps any awkward "1 days".
  const trialing = isTrialing();
  const trialDays = trialing ? trialDaysLeft() : 0;
  const trialLastDay = trialing && trialDays <= 1;

  // Case-insensitive, trimmed match — the ONLY thing that arms the wipe.
  const confirmArmed = confirmText.trim().toLowerCase() === CLEAR_CONFIRM_WORD;

  const setSessionAndSave = (n) => {
    setSessionLen(n);
    setSessionLength(n);
    onChanged?.();
  };

  const setGoalAndSave = (n) => {
    setGoal(n);
    writeGoal(n);
    onChanged?.();
  };

  const doClear = async () => {
    // Hard guard: the wipe only ever runs when the confirm word is typed exactly.
    // An empty/incorrect input (or a stray invocation) can never reach it. Also
    // bail if a clear is already in flight so we don't double-fire the delete.
    if (!confirmArmed || clearing) return;
    setClearError(null);

    // For a SIGNED-IN user the Firestore doc saves/{uid} is the source of truth
    // the app re-hydrates from on reload. Wiping only localStorage (the old bug)
    // left that cloud copy intact, so the post-reload sign-in merge unioned the
    // stale counters straight back. We must delete the cloud doc too, and the
    // ORDER matters:
    //
    //   1. Set the cloud-load guard BEFORE the delete. It blocks saveGame from
    //      writing to Firestore, so nothing can re-create saves/{uid} in the
    //      window between the delete and the reload (a stray auto-save would
    //      otherwise resurrect the progress we just wiped).
    //   2. AWAIT the delete, and do it BEFORE wiping local. If it fails (offline
    //      / permission) we restore normal syncing, surface the error, and bail
    //      WITHOUT wiping local or reloading — the user keeps their data and can
    //      retry. Never a false "success" that a refresh would undo.
    //   3. Only once the cloud doc is confirmed gone do we wipe local and reload.
    //      The reload then lands on cloud=null + local-cleared, which
    //      resolveSignedInSave resolves to a genuine fresh start (no stale union).
    if (user?.uid) {
      setClearing(true);
      setCloudLoadInProgress(true); // block saveGame's Firestore writes until reload
      try {
        await deleteCloudSave(user.uid);
      } catch {
        // Cloud delete failed — undo the guard so normal cloud sync resumes,
        // keep local progress, and let the user try again.
        setCloudLoadInProgress(false);
        setClearing(false);
        setClearError("Couldn't clear your cloud progress. Check your connection and try again.");
        return;
      }
      // Success: leave the guard set — we're about to reload, which resets all
      // module state, so no lingering effect.
    }

    try {
      clearAllProgress();          // SRS, streak/daily, drills, tales, blooms, grammar, Tea House (local)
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
                  <SyncStatus cloudSettled={cloudSettled} />
                </div>
              </div>
              <button onClick={onSignOut} className="mn-pill" style={{ background: 'var(--mn-surface-2)' }}>
                Sign out
              </button>
            </div>
          ) : (
            <>
              <SignInButton onClick={onSignIn} signingIn={signingIn} />
              <div className="mn-caption" style={{ marginTop: 10, textAlign: 'center' }}>
                Sync your progress across devices. Optional — everything works
                signed out, stored on this device.
              </div>
              <TermsPrivacyNote style={{ marginTop: 8 }} />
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
                      {trialing ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 15, fontWeight: 600 }}>Free trial</span>
                            <span
                              className="mn-pill"
                              style={{
                                fontWeight: 600,
                                background: trialLastDay
                                  ? 'color-mix(in oklab, var(--mn-warn) 18%, transparent)'
                                  : 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                                color: trialLastDay ? 'var(--mn-warn)' : 'var(--mn-tint)',
                              }}
                            >
                              {trialLastDay ? 'Last day' : `${trialDays} days left`}
                            </span>
                          </div>
                          <div className="mn-caption" style={{ marginTop: 2 }}>
                            Everything unlocked — Tea House, Sentence Bloom and HSK 2–3.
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
                  {trialing ? (
                    <>
                      <button onClick={onUpgrade} className="mn-cta" style={{ marginTop: 14 }}>
                        Upgrade to Pro
                      </button>
                      <div className="mn-caption" style={{ textAlign: 'center', marginTop: 8, lineHeight: 1.45 }}>
                        {trialLastDay
                          ? 'Your trial ends today. Keep Pro with a monthly membership on Ko-fi — no break in access.'
                          : 'Upgrade before your trial ends to keep Pro — a monthly membership on Ko-fi.'}
                      </div>
                    </>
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
        {/* Type-to-confirm: the destructive action stays inert until the user
            types the confirm word, so a single mis-tap can't wipe progress. */}
        <div className="mn-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--mn-danger)' }}>
            Clear all progress
          </div>
          <div className="mn-caption" style={{ marginTop: 2 }}>
            Wipes SRS, streak, and daily progress{user ? ', including your cloud save' : ''}. There's no undo.
          </div>

          <label
            htmlFor="mn-clear-confirm"
            className="mn-caption"
            style={{ display: 'block', marginTop: 14, marginBottom: 6 }}
          >
            Type <span className="mn-mono" style={{ fontWeight: 600, color: 'var(--mn-text)' }}>{CLEAR_CONFIRM_WORD}</span> to confirm
          </label>
          <input
            id="mn-clear-confirm"
            type="text"
            value={confirmText}
            onChange={e => { setConfirmText(e.target.value); if (clearError) setClearError(null); }}
            onKeyDown={e => { if (e.key === 'Enter' && confirmArmed && !clearing) doClear(); }}
            placeholder={CLEAR_CONFIRM_WORD}
            aria-label={`Type ${CLEAR_CONFIRM_WORD} to confirm clearing all progress`}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            disabled={clearing}
            className="mn-mono"
            style={{
              width: '100%', height: 44, padding: '0 14px', fontSize: 16,
              borderRadius: 10,
              background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
            }}
          />

          <button
            onClick={doClear}
            disabled={!confirmArmed || clearing}
            className="mn-row-tap"
            aria-disabled={!confirmArmed || clearing}
            style={{
              width: '100%', marginTop: 12, padding: '12px 16px', borderRadius: 12,
              fontSize: 16, fontWeight: 500, textAlign: 'center',
              color: 'var(--mn-danger)',
              background: confirmArmed
                ? 'color-mix(in oklab, var(--mn-danger) 14%, transparent)'
                : 'color-mix(in oklab, var(--mn-danger) 6%, transparent)',
              border: `1px solid ${confirmArmed ? 'var(--mn-danger)' : 'transparent'}`,
              cursor: confirmArmed && !clearing ? 'pointer' : 'not-allowed',
              opacity: confirmArmed ? 1 : 0.55,
              transition: 'background 160ms ease, border-color 160ms ease, opacity 160ms ease',
            }}
          >
            {clearing ? 'Clearing…' : 'Clear all progress'}
          </button>

          <div aria-live="polite">
            {clearError && (
              <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-danger)' }}>
                {clearError}
              </div>
            )}
          </div>
        </div>

        {/* Keyboard shortcuts — desktop only (a mouse/touch device has none). */}
        {isDesktop && onShowShortcuts && (
          <>
            <div className="mn-section-head" style={{ padding: '24px 4px 0' }}>Keyboard</div>
            <div className="mn-list">
              <button
                onClick={onShowShortcuts}
                className="mn-row mn-row-tap mn-pressable"
                style={{ width: '100%', textAlign: 'left' }}
              >
                <div style={{ flex: 1, fontSize: 16, fontWeight: 500 }}>Keyboard shortcuts</div>
                <span className="mn-pill" style={{ fontFamily: 'var(--mn-font-mono)', fontSize: 12 }}>?</span>
              </button>
            </div>
          </>
        )}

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
