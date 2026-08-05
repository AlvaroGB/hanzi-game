import { useEffect, useRef, useState } from 'react';
import { DAILY_WORD_GOAL_DEFAULT } from '../utils/streak.js';
import { clearAllProgress } from '../utils/progressReset.js';
import { clearAllProgressSignedIn } from '../utils/clearProgressFlow.js';
import {
  purgeProgressSnapshots,
  takeProgressSnapshot,
  listProgressSnapshots,
  restoreProgressSnapshot,
} from '../utils/saveSnapshots.js';
import { loadGame, readLocalSaveData, getActiveSaveKey, writeLocalSaveData } from '../utils/saveLoad.js';
import { getCachedProgressEpoch } from '../utils/progressEpoch.js';
import {
  countStudiedWords,
  downloadProgressBackup,
  parseProgressBackup,
  importProgressBackup,
  readResetHint,
  writeResetHint,
  clearResetHint,
} from '../utils/progressExport.js';
import { hydrateSideProgress } from '../utils/progressSideStores.js';
import { hydrateCharLedgerFromSave } from './charLedger.js';
import { useViewport } from './useViewport.js';
import { SESSION_LENGTHS, getSessionLength, setSessionLength } from './data.js';
import { deleteUserData, firebaseConfigured, restoreProgressServer } from '../firebase';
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

// Separate confirm word for permanent account deletion (harder to fat-finger).
const DELETE_ACCOUNT_CONFIRM_WORD = 'delete my account';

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
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteAccountError, setDeleteAccountError] = useState(null);
  const { isDesktop } = useViewport();

  // Backup / restore. `studiedWords` is the stake the danger zone quotes, read
  // once from the live save so the number can't drift while the sheet is open.
  const [studiedWords] = useState(() => {
    try { return countStudiedWords(loadGame()?.srsMap); } catch { return 0; }
  });
  const [backupFile, setBackupFile] = useState(null);
  const [backupError, setBackupError] = useState(null);
  const [skipBackup, setSkipBackup] = useState(false);
  const [restoreState, setRestoreState] = useState('idle'); // idle | working | done | error
  const [restoreMessage, setRestoreMessage] = useState(null);
  const [resetHint, setResetHint] = useState(() => readResetHint());
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState(null);
  const [deviceSnaps, setDeviceSnaps] = useState([]);
  const [deviceSnapMsg, setDeviceSnapMsg] = useState(null);
  const restoreInputRef = useRef(null);

  // Device-local IndexedDB snapshots (written automatically). Listed so a wipe
  // is recoverable even without a downloaded file or cloud backup.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listProgressSnapshots({
          scope: getActiveSaveKey(),
          ownerUid: user?.uid || null,
        });
        if (!cancelled) setDeviceSnaps(rows);
      } catch {
        if (!cancelled) setDeviceSnaps([]);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  // Trial state for the Plan card. trialDaysLeft() floors at 1 while the trial
  // is live, so the ONLY singular case (1 day) is rendered as "Last day" and
  // every numeric day count shown is >= 2 — sidesteps any awkward "1 days".
  const trialing = isTrialing();
  const trialDays = trialing ? trialDaysLeft() : 0;
  const trialLastDay = trialing && trialDays <= 1;

  // The wipe needs BOTH gates: the learner has taken a backup (or said out loud
  // they don't want one), and the confirm word is typed exactly. Backup first —
  // a file downloaded after the wipe would be a file of nothing.
  const backupSettled = !!backupFile || skipBackup;
  const confirmArmed = backupSettled && confirmText.trim().toLowerCase() === CLEAR_CONFIRM_WORD;
  const deleteAccountArmed = deleteConfirmText.trim().toLowerCase() === DELETE_ACCOUNT_CONFIRM_WORD;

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

  const doBackup = () => {
    setBackupError(null);
    try {
      const { fileName } = downloadProgressBackup({ uid: user?.uid || null });
      setBackupFile(fileName);
    } catch {
      setBackupError("Couldn't save the backup file. Check your browser's download settings.");
    }
  };

  const doRestore = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // let the same file be picked again after an error
    if (!file) return;
    setRestoreState('working');
    setRestoreMessage(null);
    try {
      const backup = parseProgressBackup(await file.text());
      const { total, added } = importProgressBackup(backup, { uid: user?.uid || null });
      setRestoreState('done');
      setRestoreMessage(added > 0
        ? `Restored — ${added} word${added === 1 ? '' : 's'} merged back in (${total} total). Reloading…`
        : `Nothing new to restore — your progress already covers this backup (${total} words).`);
      clearResetHint();
      setResetHint(null);
      if (added > 0) setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      setRestoreState('error');
      setRestoreMessage(e?.message || "Couldn't read that backup file.");
    }
  };

  // Undo a clear from the server's pre-clear backup (saveBackups/{uid}_{epoch},
  // written inside the clear transaction). It re-uploads the blob above the
  // tombstone's epoch fence; the reload's cloud merge brings it back down.
  const doUndoReset = async () => {
    if (undoing) return;
    setUndoing(true);
    setUndoError(null);
    try {
      await restoreProgressServer();
      clearResetHint();
      window.location.reload();
    } catch (e) {
      setUndoing(false);
      setUndoError(/No progress backup/i.test(e?.message || '')
        ? 'Your account has no cloud backup to restore. Use a backup file instead.'
        : "Couldn't restore your progress. Check your connection and try again.");
    }
  };

  const doRestoreDeviceSnap = async (id) => {
    setDeviceSnapMsg(null);
    try {
      const current = readLocalSaveData({ key: getActiveSaveKey() }) || loadGame() || {};
      const restored = await restoreProgressSnapshot(id, {
        ownerUid: user?.uid || null,
        epoch: getCachedProgressEpoch(),
        currentSave: current,
      });
      if (!restored) {
        setDeviceSnapMsg("That snapshot isn't available on this device.");
        return;
      }
      writeLocalSaveData(restored);
      try { hydrateSideProgress(restored.sideProgress || {}); } catch { /* optional */ }
      try { hydrateCharLedgerFromSave(restored); } catch { /* optional */ }
      clearResetHint();
      setResetHint(null);
      setDeviceSnapMsg('Restored from this device. Reloading…');
      setTimeout(() => window.location.reload(), 900);
    } catch (e) {
      setDeviceSnapMsg(e?.message || "Couldn't restore that snapshot.");
    }
  };

  const doClear = async () => {
    // Hard guard: the wipe only ever runs when the confirm word is typed exactly.
    // An empty/incorrect input (or a stray invocation) can never reach it. Also
    // bail if a clear is already in flight so we don't double-fire the delete.
    if (!confirmArmed || clearing) return;
    setClearError(null);

    // SIGNED-IN: the clear must be ACCOUNT-WIDE, not device-local. Deleting
    // saves/{uid} (the old flow) was resurrectable — another device still
    // holding the pre-wipe blob re-uploaded it on its next sync with a fresh
    // timestamp, and the merge unioned everything straight back. The shared
    // clearAllProgressSignedIn flow instead has the SERVER bump the account's
    // progressEpoch and write an epoch-stamped tombstone over saves/{uid}
    // (fencing out every stale blob), then wipes this device's local keys.
    // Other devices wipe themselves when their profile listener sees the epoch
    // bump. On server failure it throws WITHOUT wiping local — the user keeps
    // their data and can retry; never a false "success" a refresh would undo.
    if (user?.uid) {
      setClearing(true);
      try {
        await clearAllProgressSignedIn();
      } catch {
        setClearing(false);
        setClearError("Couldn't clear your cloud progress. Check your connection and try again.");
        return;
      }
      // Success: the cloud-push guard stays set — we're about to reload, which
      // resets all module state, so no lingering effect.
      writeResetHint({ file: backupFile, words: studiedWords });
      window.location.reload();
      return;
    }

    // Guest: no cloud account to coordinate — a plain local wipe is complete.
    // The signed-in flow forces its own pre-clear snapshot (clearProgressFlow);
    // a guest's only copy is the IndexedDB one, so take it here before the wipe.
    setClearing(true);
    try {
      const key = getActiveSaveKey();
      await takeProgressSnapshot({
        save: readLocalSaveData({ key }),
        scope: key,
        ownerUid: null,
        reason: 'pre-clear',
        force: true,
      });
    } catch { /* a snapshot must never block the user's own clear */ }
    try {
      clearAllProgress();          // SRS, streak/daily, drills, tales, blooms, grammar, Tea House (local)
    } catch {}
    writeResetHint({ file: backupFile, words: studiedWords });
    window.location.reload();
  };

  // Permanent account deletion (GDPR erasure): cloud save + profile + Firebase
  // Auth user. Local progress is wiped after success; reload lands as guest.
  const doDeleteAccount = async () => {
    if (!user?.uid || !deleteAccountArmed || deletingAccount) return;
    setDeleteAccountError(null);
    setDeletingAccount(true);
    try {
      await deleteUserData();
      try { clearAllProgress(); } catch { /* best-effort */ }
      // Permanent erasure is the ONE flow that must also destroy the local
      // rolling snapshots — they deliberately survive every other wipe (see
      // saveSnapshots.js), and leaving them would keep this account's study
      // history on the device after the account itself is gone.
      try { await purgeProgressSnapshots({ ownerUid: user.uid }); } catch { /* best-effort */ }
      window.location.reload();
    } catch {
      setDeletingAccount(false);
      setDeleteAccountError(
        "Couldn't delete your account. Try again, or email hello@alvaroga.com.",
      );
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.36)',
        backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: isDesktop ? 'center' : 'flex-end',
        justifyContent: 'center',
        zIndex: 20,
        animation: 'mn-scrim-in 200ms ease-out both',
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
          // Desktop: soft pop-in. Mobile: sheet rises from the bottom.
          animation: isDesktop
            ? 'mn-pop 320ms cubic-bezier(.2,.8,.2,1) both'
            : 'mn-sheet-up 340ms cubic-bezier(.2,.7,.2,1) both',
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
                    <>
                      {/* Soft-launch billing is Ko-fi + manual grant (or company gift).
                          Stripe portal only helps once a real Stripe subscription exists;
                          gift/Ko-fi users get support contact instead. */}
                      {typeof onManageSubscription === 'function' && (
                        <button
                          onClick={onManageSubscription}
                          className="mn-callout"
                          style={{ display: 'block', width: '100%', textAlign: 'center', color: 'var(--mn-text-2)', padding: 12, marginTop: 12 }}
                        >
                          Manage card subscription
                        </button>
                      )}
                      <div className="mn-caption" style={{ textAlign: 'center', marginTop: 8, lineHeight: 1.45 }}>
                        Ko-fi or company license? Email{' '}
                        <a href="mailto:hello@alvaroga.com" style={{ color: 'var(--mn-tint)' }}>hello@alvaroga.com</a>
                        {' '}for help.
                      </div>
                    </>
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
            How many cards you finish each day (a card is any drill answered). It fills the ring on Today and sets your scholar rank. A realistic goal you hit daily builds a habit — pick a number you can keep on busy days, not your best ones.
          </HelpTip>
        </div>
        <div className="mn-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 500 }}>Cards per day</div>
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
          Backup
          <HelpTip title="Backups">
            A backup is a file on this device holding your words, streak, characters and everything else you've earned. Restoring it MERGES the file into what you have now — it only ever adds progress back, never erases. Works signed out too.
          </HelpTip>
        </div>

        {/* Post-clear breadcrumb: survives the wipe it describes, so the reset
            has an undo path as long as a backup file was taken. */}
        {resetHint && (
          <div className="mn-card" style={{ padding: 14, marginBottom: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Undo the reset</div>
            <div className="mn-caption" style={{ marginTop: 3, lineHeight: 1.5 }}>
              {resetHint.words > 0
                ? `You cleared ${resetHint.words} word${resetHint.words === 1 ? '' : 's'}. `
                : 'You cleared your progress. '}
              {user?.uid
                ? 'Your account kept a copy from just before the wipe — bring it back below.'
                : (resetHint.file
                  ? `Restore ${resetHint.file} below to bring it all back.`
                  : 'No backup file was saved, so this one can\u2019t be undone.')}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
              {user?.uid && (
                <button
                  onClick={doUndoReset}
                  disabled={undoing}
                  className="mn-pill mn-pressable"
                  style={{
                    background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                    color: 'var(--mn-tint)', fontWeight: 600,
                    cursor: undoing ? 'not-allowed' : 'pointer',
                  }}
                >
                  {undoing ? 'Restoring…' : 'Undo reset'}
                </button>
              )}
              <button
                onClick={() => { clearResetHint(); setResetHint(null); }}
                className="mn-pill mn-pressable"
                style={{ background: 'var(--mn-surface-2)' }}
              >
                Dismiss
              </button>
            </div>
            <div aria-live="polite">
              {undoError && (
                <div className="mn-caption" style={{ marginTop: 8, color: 'var(--mn-danger)', lineHeight: 1.45 }}>
                  {undoError}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mn-list">
          <button
            onClick={doBackup}
            className="mn-row mn-row-tap mn-pressable"
            style={{ width: '100%' }}
          >
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Back up progress</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                {studiedWords > 0
                  ? `Download ${studiedWords} word${studiedWords === 1 ? '' : 's'} and your streak as a file`
                  : 'Download your progress as a file'}
              </div>
            </div>
            <span className="mn-caption" aria-hidden="true">↓</span>
          </button>
          <button
            onClick={() => restoreInputRef.current?.click()}
            disabled={restoreState === 'working'}
            className="mn-row mn-row-tap mn-pressable"
            style={{ width: '100%' }}
          >
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Restore from a backup</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                {restoreState === 'working' ? 'Reading your file…' : 'Merges the file in — nothing is erased'}
              </div>
            </div>
            <span className="mn-caption" aria-hidden="true">↑</span>
          </button>
        </div>
        {deviceSnaps.length > 0 && (
          <div className="mn-card" style={{ padding: 14, marginTop: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>Restore from this device</div>
            <div className="mn-caption" style={{ marginTop: 3, lineHeight: 1.5 }}>
              Automatic snapshots kept on this browser. Merges into what you have now.
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10 }}>
              {deviceSnaps.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => doRestoreDeviceSnap(s.id)}
                  className="mn-pill mn-pressable"
                  style={{
                    justifyContent: 'space-between',
                    background: 'var(--mn-surface-2)',
                    width: '100%',
                    textAlign: 'left',
                  }}
                >
                  <span>
                    {s.studied || 0} word{(s.studied || 0) === 1 ? '' : 's'}
                    {s.createdAt ? ` · ${new Date(s.createdAt).toLocaleString()}` : ''}
                  </span>
                  <span className="mn-caption">Restore</span>
                </button>
              ))}
            </div>
            {deviceSnapMsg && (
              <div className="mn-caption" style={{ marginTop: 8, lineHeight: 1.45 }} aria-live="polite">
                {deviceSnapMsg}
              </div>
            )}
          </div>
        )}
        <input
          ref={restoreInputRef}
          type="file"
          accept="application/json,.json"
          onChange={doRestore}
          style={{ display: 'none' }}
          aria-hidden="true"
          tabIndex={-1}
        />
        <div aria-live="polite">
          {backupFile && !backupError && (
            <div className="mn-caption" style={{ marginTop: 8, padding: '0 4px', color: 'var(--mn-success)' }}>
              Saved {backupFile} to your downloads.
            </div>
          )}
          {backupError && (
            <div className="mn-caption" style={{ marginTop: 8, padding: '0 4px', color: 'var(--mn-danger)' }}>
              {backupError}
            </div>
          )}
          {restoreMessage && (
            <div
              className="mn-caption"
              style={{
                marginTop: 8, padding: '0 4px', lineHeight: 1.45,
                color: restoreState === 'error' ? 'var(--mn-danger)' : 'var(--mn-success)',
              }}
            >
              {restoreMessage}
            </div>
          )}
        </div>

        <div className="mn-section-head" style={{ padding: '24px 4px 0', display: 'flex', alignItems: 'center', gap: 5 }}>
          Danger zone
          <HelpTip title="Clear all progress">
            Permanently wipes your spaced-repetition memory, streak and daily counts — a fresh start. If you're signed in, this clears your whole account: every device wipes itself the next time it connects. A cloud backup is taken first so you can Undo from Settings, and automatic device snapshots also survive the wipe.
          </HelpTip>
        </div>
        {/* Type-to-confirm: the destructive action stays inert until the user
            types the confirm word, so a single mis-tap can't wipe progress. */}
        <div className="mn-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--mn-danger)' }}>
            Clear all progress
          </div>
          <div className="mn-caption" style={{ marginTop: 2, lineHeight: 1.45 }}>
            {studiedWords > 0
              ? `This will clear ${studiedWords} studied word${studiedWords === 1 ? '' : 's'}, plus your streak, characters and daily progress`
              : 'Wipes SRS, streak, and daily progress'}
            {user ? ', including your cloud save' : ''}. Download a backup first — or use Undo after if you're signed in.
          </div>

          {/* Backup gate — the confirm field stays inert until the learner has a
              file in hand or has explicitly waived one. */}
          <button
            onClick={doBackup}
            className="mn-callout mn-pressable"
            style={{
              display: 'block', width: '100%', textAlign: 'center',
              padding: 12, marginTop: 14, borderRadius: 12,
              color: backupFile ? 'var(--mn-success)' : 'var(--mn-text-2)',
              background: backupFile
                ? 'color-mix(in oklab, var(--mn-success) 10%, transparent)'
                : 'color-mix(in oklab, var(--mn-text) 5%, transparent)',
              border: `1px solid ${backupFile
                ? 'color-mix(in oklab, var(--mn-success) 45%, transparent)'
                : 'transparent'}`,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}
          >
            {backupFile ? `Backup saved — ${backupFile}` : 'Download a backup first'}
          </button>
          <label
            style={{
              display: 'flex', alignItems: 'center', gap: 9,
              marginTop: 10, cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={skipBackup}
              onChange={e => setSkipBackup(e.target.checked)}
              disabled={clearing}
              style={{ width: 17, height: 17, flexShrink: 0, accentColor: 'var(--mn-danger)' }}
            />
            <span className="mn-caption">Skip backup — I don't want this progress back</span>
          </label>

          <label
            htmlFor="mn-clear-confirm"
            className="mn-caption"
            style={{ display: 'block', marginTop: 14, marginBottom: 6 }}
          >
            {backupSettled ? (
              <>Type <span className="mn-mono" style={{ fontWeight: 600, color: 'var(--mn-text)' }}>{CLEAR_CONFIRM_WORD}</span> to confirm</>
            ) : (
              'Download a backup, or tick “Skip backup”, to continue'
            )}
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
            disabled={clearing || !backupSettled}
            className="mn-mono"
            style={{
              width: '100%', height: 44, padding: '0 14px', fontSize: 16,
              borderRadius: 10,
              background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
              opacity: backupSettled ? 1 : 0.5,
              cursor: backupSettled ? 'text' : 'not-allowed',
              transition: 'opacity 160ms ease',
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

        {/* Delete account — signed-in only. Separate from clear progress so guests
            aren't offered a no-op, and so erasure is explicit (GDPR). */}
        {user?.uid && (
          <div className="mn-card" style={{ padding: 16, marginTop: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--mn-danger)' }}>
              Delete account
            </div>
            <div className="mn-caption" style={{ marginTop: 2 }}>
              Permanently removes your cloud save, license record, and Google sign-in
              for this App. Local progress on this device is also wiped. This cannot be undone.
            </div>

            <label
              htmlFor="mn-delete-account-confirm"
              className="mn-caption"
              style={{ display: 'block', marginTop: 14, marginBottom: 6 }}
            >
              Type{' '}
              <span className="mn-mono" style={{ fontWeight: 600, color: 'var(--mn-text)' }}>
                {DELETE_ACCOUNT_CONFIRM_WORD}
              </span>{' '}
              to confirm
            </label>
            <input
              id="mn-delete-account-confirm"
              type="text"
              value={deleteConfirmText}
              onChange={e => {
                setDeleteConfirmText(e.target.value);
                if (deleteAccountError) setDeleteAccountError(null);
              }}
              onKeyDown={e => {
                if (e.key === 'Enter' && deleteAccountArmed && !deletingAccount) doDeleteAccount();
              }}
              placeholder={DELETE_ACCOUNT_CONFIRM_WORD}
              aria-label={`Type ${DELETE_ACCOUNT_CONFIRM_WORD} to confirm account deletion`}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              disabled={deletingAccount}
              className="mn-mono"
              style={{
                width: '100%', height: 44, padding: '0 14px', fontSize: 16,
                borderRadius: 10,
                background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
              }}
            />

            <button
              onClick={doDeleteAccount}
              disabled={!deleteAccountArmed || deletingAccount}
              className="mn-row-tap"
              aria-disabled={!deleteAccountArmed || deletingAccount}
              style={{
                width: '100%', marginTop: 12, padding: '12px 16px', borderRadius: 12,
                fontSize: 16, fontWeight: 500, textAlign: 'center',
                color: 'var(--mn-danger)',
                background: deleteAccountArmed
                  ? 'color-mix(in oklab, var(--mn-danger) 14%, transparent)'
                  : 'color-mix(in oklab, var(--mn-danger) 6%, transparent)',
                border: `1px solid ${deleteAccountArmed ? 'var(--mn-danger)' : 'transparent'}`,
                cursor: deleteAccountArmed && !deletingAccount ? 'pointer' : 'not-allowed',
                opacity: deleteAccountArmed ? 1 : 0.55,
                transition: 'background 160ms ease, border-color 160ms ease, opacity 160ms ease',
              }}
            >
              {deletingAccount ? 'Deleting…' : 'Delete my account'}
            </button>

            <div aria-live="polite">
              {deleteAccountError && (
                <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-danger)' }}>
                  {deleteAccountError}
                </div>
              )}
            </div>
          </div>
        )}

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
          {goal} cards makes you the {GOAL_TIER.en} — keep going to ascend toward the Dragon.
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
