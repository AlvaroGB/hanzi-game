import { useEffect, useId, useState } from 'react';
import { DAILY_WORD_GOAL_DEFAULT } from '../utils/streak.js';
import { clearAllProgress } from '../utils/progressReset.js';
import { clearAllProgressSignedIn } from '../utils/clearProgressFlow.js';
import {
  purgeProgressSnapshots,
  takeProgressSnapshot,
  listProgressSnapshots,
  restoreProgressSnapshot,
} from '../utils/saveSnapshots.js';
import {
  loadGame,
  readLocalSaveData,
  getActiveSaveKey,
  writeLocalSaveData,
  getCloudSyncState,
  isCloudSyncRisky,
} from '../utils/saveLoad.js';
import { getCachedProgressEpoch } from '../utils/progressEpoch.js';
import {
  countStudiedWords,
  readResetHint,
  writeResetHint,
  clearResetHint,
} from '../utils/progressExport.js';
import { hydrateSideProgress } from '../utils/progressSideStores.js';
import { hydrateCharLedgerFromSave } from './charLedger.js';
import {
  getShowMeaningOverrides,
  setShowMeaningOverrides,
  clearAllMeaningOverrides,
  countMeaningOverrides,
} from './meaningOverrides.js';
import { useViewport } from './useViewport.js';
import { SESSION_LENGTHS, getSessionLength, setSessionLength, discoveredBreakdown, scrubSoftKnownMeanings } from './data.js';
import { deleteUserData, firebaseConfigured, restoreProgressServer } from '../firebase';
import { paywallEnabled, isPro, isTrialing, trialDaysLeft } from './plan.js';
import HelpTip from './HelpTip.jsx';
import JoinClass from './JoinClass.jsx';
import { SignInButton, TermsPrivacyNote, SyncStatus } from './AuthUI.jsx';
import { DAILY_TIERS, GOAL_TIER, tierThreshold } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import {
  loadYunPrefs,
  saveYunPrefs,
  YUN_ATTITUDES,
  YUN_INTERESTS,
} from './yunPrefs.js';
import { UI_LANGUAGE_OPTIONS } from '../utils/i18n.js';
import { setUiLanguage } from '../utils/grammarLocale.js';
import { useUiLanguage } from './useUiLanguage.js';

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

// ── Section ────────────────────────────────────────────────────────────────
// One concern = one bounded, foldable group: a header button (title + optional
// HelpTip) over a single card/list. Everything a learner rarely touches (Yun's
// vibe, admin, help, the danger zone) starts folded, so opening Settings shows
// a short list of headings instead of every option at once. Collapsing is
// presentation only — nothing is removed, and no control changes behaviour.
function Section({ title, tip, tipTitle, tone, defaultOpen = true, children }) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  return (
    <section className={`mn-set-group${tone === 'danger' ? ' is-danger' : ''}`}>
      <div className="mn-set-head">
        <button
          type="button"
          className="mn-set-head-btn"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-controls={bodyId}
        >
          <svg className="mn-set-chev" width="8" height="11" viewBox="0 0 8 12" fill="none" aria-hidden="true">
            <path d="M2 1.5 6.5 6 2 10.5" stroke="currentColor" strokeWidth="1.6"
                  strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {title}
        </button>
        {tip && <HelpTip title={tipTitle || title}>{tip}</HelpTip>}
      </div>
      {open && <div className="mn-set-body" id={bodyId}>{children}</div>}
    </section>
  );
}

// ── Cloud sync readout (READ-ONLY) ─────────────────────────────────────────
// saveLoad.js has always tracked every cloud push (`getCloudSyncState()` →
// { inFlight, lastPushOk, lastPushAt }) but nothing in the UI showed it, so a
// push that was merely slow looked exactly like lost data on the other machine.
// This surfaces that state and NOTHING else: it never starts, retries or alters
// a push, and it reads the same state the sign-out gate already uses.
function relSyncTime(ts) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return `on ${new Date(ts).toLocaleDateString()}`;
}

function CloudSyncLine() {
  const { t } = useUiLanguage();
  // Poll while the panel is open — the push state is module-local in saveLoad
  // and emits no event; a 2s tick is cheap and keeps "Xs ago" honest.
  const [state, setState] = useState(() => getCloudSyncState());
  const [risky, setRisky] = useState(() => isCloudSyncRisky());
  useEffect(() => {
    const id = setInterval(() => {
      setState(getCloudSyncState());
      setRisky(isCloudSyncRisky());
    }, 2000);
    return () => clearInterval(id);
  }, []);

  // `risky` is saveLoad's own predicate (a push in flight OR the last one
  // failed) — the same one the sign-out gate trusts. Split it for wording.
  const failed = risky && state.lastPushOk === false;
  const pending = risky && !failed;
  const color = failed ? 'var(--mn-danger)' : (pending ? 'var(--mn-text-3)' : 'var(--mn-text-2)');
  const label = failed
    ? t('Sync failed — check your connection')
    : pending
      ? t('Saving to the cloud…')
      : state.lastPushAt
        ? t('Synced {when}', { when: relSyncTime(state.lastPushAt) })
        : t('Nothing new to save yet');

  return (
    <div
      style={{
        marginTop: 12, paddingTop: 12,
        borderTop: '0.5px solid var(--mn-divider)',
        display: 'flex', alignItems: 'center', gap: 6,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 7, height: 7, borderRadius: 999, flexShrink: 0,
          background: failed ? 'var(--mn-danger)' : (pending ? 'var(--mn-warn)' : 'var(--mn-success)'),
        }}
      />
      <span className="mn-caption" style={{ color, flex: 1, minWidth: 0 }} aria-live="polite">
        {label}
      </span>
      <HelpTip title={t('Cloud sync')}>
        Your progress uploads to your account a moment after each change, and
        merges with what's already there — it never overwrites study you did on
        another device. If a push fails your work is still safe on this device
        and goes up the next time you're online.
      </HelpTip>
    </div>
  );
}

export default function Settings({ onClose, onChanged, theme = 'auto', onThemeChange, user, authError, onSignIn, onSignOut, signingIn = false, authResolved = true, cloudSettled = true, onUpgrade, onManageSubscription, isAdmin = false, onOpenTeacher, onOpenAdmin, onShowShortcuts, onStartTour, onOpenFeedback }) {
  const [goal, setGoal] = useState(readGoal());
  const [sessionLen, setSessionLen] = useState(getSessionLength());
  const [showMeaningOverridesUi, setShowMeaningOverridesUi] = useState(() => getShowMeaningOverrides());
  const showMeaningOverrides = showMeaningOverridesUi;
  const [overrideCount, setOverrideCount] = useState(() => countMeaningOverrides());
  const [overrideClearMsg, setOverrideClearMsg] = useState(null);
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
  const [softBreak, setSoftBreak] = useState(() => discoveredBreakdown());
  const [scrubMsg, setScrubMsg] = useState(null);
  const { isDesktop, isLandscape } = useViewport();
  // Landscape phones + desktop get the wide two-column panel; portrait phones
  // keep the thumb-zone bottom sheet.
  const wide = isDesktop || isLandscape;

  // Stake quoted in the danger zone — read once so it can't drift while open.
  const [studiedWords] = useState(() => {
    try { return countStudiedWords(loadGame()?.srsMap); } catch { return 0; }
  });
  const [resetHint, setResetHint] = useState(() => readResetHint());
  const [undoing, setUndoing] = useState(false);
  const [undoError, setUndoError] = useState(null);
  const [deviceSnaps, setDeviceSnaps] = useState([]);
  const [deviceSnapMsg, setDeviceSnapMsg] = useState(null);
  const [yunPrefs, setYunPrefs] = useState(loadYunPrefs);
  // `t` keys off the English source string and falls back to it, so any string
  // not yet in the Castilian table still renders readable English.
  const { lang: uiLang, t } = useUiLanguage();

  // Device-local IndexedDB snapshots (written automatically). Listed so a wipe
  // is recoverable without a downloaded file.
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

  const confirmArmed = confirmText.trim().toLowerCase() === CLEAR_CONFIRM_WORD;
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
        ? 'Your account has no cloud recovery copy. Try a device snapshot below if one is listed.'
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
      writeResetHint({ file: null, words: studiedWords });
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
    writeResetHint({ file: null, words: studiedWords });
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
      className={`mn-settings-scrim ${wide ? 'is-wide' : 'is-sheet'}`}
      role="presentation"
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg mn-settings-panel"
        role="dialog"
        aria-modal="true"
        aria-label={t('Settings')}
      >
        <div className={wide ? undefined : 'mn-settings-sheet-chrome'}>
          {!wide && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
              <div style={{ width: 36, height: 5, borderRadius: 3,
                background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
            </div>
          )}
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: wide ? '4px 0 16px' : '0',
          }}>
            <div className="mn-title-1">{t('Settings')}</div>
            <button
              type="button"
              onClick={onClose}
              className={wide ? 'mn-pill' : 'mn-sheet-close mn-pressable'}
              style={wide ? { background: 'var(--mn-surface-2)' } : undefined}
              aria-label={t('Close settings')}
            >{wide ? t('Done') : '✕'}</button>
          </div>
        </div>

        <div className={wide ? undefined : 'mn-settings-sheet-body'}>
        <div className="mn-settings-grid">
          <div className="mn-settings-col mn-settings-col--account">

        {/* ── Account & plan ─────────────────────────────────────────────── */}
        {firebaseConfigured && (
        <Section
          title={t('Account')}
          tipTitle={t('Why sign in?')}
          tip="Signing in syncs your vocabulary, streak and progress to the cloud, so you can pick up on your phone where you left off on your laptop — and never lose your history if you clear this browser. It's optional: everything works signed out, stored on this device."
        >
        <div className="mn-card" style={{ padding: 16 }}>
          {!authResolved ? (
            <div className="mn-caption" style={{ textAlign: 'center', padding: '6px 0' }}>
              Checking sign-in…
            </div>
          ) : user ? (
            <>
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
                {t('Sign out')}
              </button>
            </div>
            {/* What the cloud has actually accepted, in plain words. */}
            <CloudSyncLine />
            </>
          ) : (
            <>
              <SignInButton onClick={onSignIn} signingIn={signingIn} />
              <div className="mn-caption" style={{ marginTop: 10, textAlign: 'center' }}>
                {t('Optional — syncs your progress across devices.')}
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
        </Section>
        )}

        {/* Plan — only visible once the paywall is live (dormant by default). */}
        {paywallEnabled() && (
          <Section
            title={t('Plan')}
            tipTitle={t('Free vs Pro')}
            tip="The core study loop — Smart Mix, the six skills, HSK 1, streaks and stats — is free forever. Pro unlocks the AI-powered extras: chat with Yun in the Tea House, grow sentences in Sentence Bloom, and the full HSK 2–3 vocabulary."
          >
            <div className="mn-card" style={{ padding: 16 }}>
              {isPro() ? (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div className="mn-hanzi" style={{
                      width: 36, height: 36, borderRadius: 9, flexShrink: 0,
                      background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                      color: 'var(--mn-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 14, fontWeight: 600,
                    }}>多面</div>
                    <div style={{ flex: 1 }}>
                      {trialing ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 15, fontWeight: 600 }}>{t('Free trial')}</span>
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
                          <div style={{ fontSize: 15, fontWeight: 600 }}>DuōMiàn Pro</div>
                          <div className="mn-caption" style={{ marginTop: 1 }}>{t('Active — thank you for supporting the app.')}</div>
                        </>
                      )}
                    </div>
                  </div>
                  {trialing ? (
                    <>
                      <button onClick={onUpgrade} className="mn-cta" style={{ marginTop: 14 }}>
                        {t('Upgrade to Pro')}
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
                          {t('Manage card subscription')}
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
                  <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 2 }}>{t('Free plan')}</div>
                  <div className="mn-caption" style={{ marginBottom: 12 }}>
                    Unlock Tea House, Sentence Bloom and HSK 2–3 with Pro.
                  </div>
                  <button onClick={onUpgrade} className="mn-cta">{t('Upgrade to Pro')}</button>
                </>
              )}
            </div>
          </Section>
        )}

        {/* Teacher mode — admin-only. Invisible to everyone else. */}
        {isAdmin && (
          <Section
            title={t('Admin')}
            tip="Owner-only tools: the licence console and the class/roster view. Learners never see this section."
            defaultOpen={false}
          >
            <div className="mn-list">
              <button
                className="mn-row mn-row-tap mn-pressable"
                onClick={() => onOpenAdmin?.()}
                style={{ width: '100%' }}
              >
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500 }}>{t('Admin dashboard')}</div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>{t('Users and licenses')}</div>
                </div>
                <span className="mn-caption" aria-hidden="true">›</span>
              </button>
              <button
                className="mn-row mn-row-tap mn-pressable"
                onClick={() => onOpenTeacher?.()}
                style={{ width: '100%' }}
              >
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500 }}>{t('Teacher mode')}</div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>{t('Classes and rosters')}</div>
                </div>
                <span className="mn-caption" aria-hidden="true">›</span>
              </button>
            </div>
          </Section>
        )}

        {/* Join a class — student side, visible to ALL signed-in users (the
            admin-only Teacher mode above is the teacher side). */}
        {firebaseConfigured && (
          <Section
            title="Class"
            tipTitle={t('Join a class')}
            tip="If you're studying with a teacher, their join code links this account to their class — they can see your progress and set which HSK level you study. Nothing else about the app changes."
            defaultOpen={false}
          >
            <JoinClass user={user} onSignIn={onSignIn} signingIn={signingIn} />
          </Section>
        )}

        {/* ── Appearance ─────────────────────────────────────────────────── */}
        <Section
          title={t('Appearance')}
          tip={t('Theme follows your device or stays light or dark.')}
        >
        <div className="mn-card" style={{ padding: 12 }}>
          <div className="mn-seg" role="group" aria-label={t('Theme')}>
            {THEME_OPTIONS.map(opt => {
              const on = theme === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  className="mn-seg-btn mn-pressable"
                  onClick={() => onThemeChange?.(opt.key)}
                  aria-pressed={on}
                >
                  <span>{t(opt.label)}</span>
                  {opt.hint && <span className="mn-seg-hint">{t(opt.hint)}</span>}
                </button>
              );
            })}
          </div>
        </div>
        </Section>

        {/* ── Language ───────────────────────────────────────────────────────
            Its own section, not a card buried under the theme rows. Nobody
            hunting for "language" thinks to open "Appearance", so the switch was
            effectively invisible — a section title is the only thing this panel
            offers as a wayfinder. Labelled in the ACTIVE language so a learner
            who lands in the wrong one can still recognise the way back. */}
        <Section
          title={t('Language')}
          tipTitle={t('App Language')}
          tip={uiLang === 'spanish'
            ? 'Inglés o español (España) para significados, consejos de gramática y textos de la interfaz. El chino que estudias no cambia.'
            : 'English or Spanish (Spain) for meanings, grammar tips, and interface copy. The Chinese you study never changes.'}
        >
        <div className="mn-card" style={{ padding: 12 }}>
          <div
            className="mn-seg"
            role="group"
            aria-label={t('App Language')}
          >
            {UI_LANGUAGE_OPTIONS.map(({ code, label }) => {
              const active = code === 'spanish' ? uiLang === 'spanish' : uiLang === 'en';
              return (
                <button
                  key={code}
                  type="button"
                  className="mn-seg-btn mn-pressable"
                  onClick={() => setUiLanguage(code)}
                  aria-pressed={active}
                >
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>
        </Section>

        {/* ── Yun's vibe ─────────────────────────────────────────────────── */}
        <Section
          title="Tea House · Yun"
          tipTitle={t('Yun’s vibe')}
          tip="Attitude changes how she talks (still Chinese-only). Interests steer the topics she brings up — switching one off never bans it, she just won't start it. Her mood shifts a little each visit."
          defaultOpen={false}
        >
        <div className="mn-card">
          <div className="mn-set-block">
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{t('Attitude')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {YUN_ATTITUDES.map((a) => {
                const on = yunPrefs.attitude === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    className="mn-pill"
                    onClick={() => setYunPrefs(saveYunPrefs({ ...yunPrefs, attitude: a.id }))}
                    title={a.hint}
                    aria-pressed={on}
                    style={on
                      ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
                      : { background: 'var(--mn-surface-2)' }}
                  >{a.label}</button>
                );
              })}
            </div>
            <div className="mn-caption" style={{ marginTop: 8 }}>
              {YUN_ATTITUDES.find((a) => a.id === yunPrefs.attitude)?.hint}
            </div>
          </div>
          <div className="mn-set-block">
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>{t('Interests she can lean on')}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {YUN_INTERESTS.map((interest) => {
                const on = yunPrefs.interests.includes(interest.id);
                return (
                  <button
                    key={interest.id}
                    type="button"
                    className="mn-pill"
                    onClick={() => {
                      const next = on
                        ? yunPrefs.interests.filter((id) => id !== interest.id)
                        : [...yunPrefs.interests, interest.id];
                      setYunPrefs(saveYunPrefs({ ...yunPrefs, interests: next }));
                    }}
                    aria-pressed={on}
                    style={on
                      ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
                      : { background: 'var(--mn-surface-2)' }}
                  >{interest.label}</button>
                );
              })}
            </div>
          </div>
        </div>
        </Section>

        {/* ── Help & about (shortcuts + the legal pages) ─────────────────── */}
        <Section title={t('Help & about')} defaultOpen={false}>
        <div className="mn-list">
          {onStartTour && (
            <button
              onClick={onStartTour}
              className="mn-row mn-row-tap mn-pressable"
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>{t('Guided app tour')}</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>{t('A 30-second look at Today and the path — then you play a card')}</div>
              </div>
              <span className="mn-pill" style={{ color: 'var(--mn-tint)', background: 'color-mix(in oklab, var(--mn-tint) 12%, transparent)' }}>{t('Start')}</span>
            </button>
          )}
          {onOpenFeedback && (
            <button
              onClick={onOpenFeedback}
              className="mn-row mn-row-tap mn-pressable"
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>{t('Send feedback')}</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>{t('Bugs, ideas, or anything on your mind — we read every note')}</div>
              </div>
              <span className="mn-caption" aria-hidden="true">💬</span>
            </button>
          )}
          {/* Keyboard shortcuts — desktop only (a touch device has none). */}
          {isDesktop && onShowShortcuts && (
            <button
              onClick={onShowShortcuts}
              className="mn-row mn-row-tap mn-pressable"
              style={{ width: '100%', textAlign: 'left' }}
            >
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>{t('Keyboard shortcuts')}</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>{t('The full list — or press ? anywhere')}</div>
              </div>
              <span className="mn-pill" style={{ fontFamily: 'var(--mn-font-mono)', fontSize: 12 }}>?</span>
            </button>
          )}
          <a href="/terms.html" target="_blank" rel="noopener noreferrer" className="mn-row mn-row-tap" style={{ width: '100%', textDecoration: 'none', color: 'inherit' }}>
            <div style={{ flex: 1, textAlign: 'left', fontSize: 16, fontWeight: 500 }}>{t('Terms of Service')}</div>
            <span className="mn-caption" aria-hidden="true">↗</span>
          </a>
          <a href="/privacy.html" target="_blank" rel="noopener noreferrer" className="mn-row mn-row-tap" style={{ width: '100%', textDecoration: 'none', color: 'inherit' }}>
            <div style={{ flex: 1, textAlign: 'left', fontSize: 16, fontWeight: 500 }}>{t('Privacy Policy')}</div>
            <span className="mn-caption" aria-hidden="true">↗</span>
          </a>
        </div>
        </Section>

          </div>{/* /.mn-settings-col account */}

          <div className="mn-settings-col mn-settings-col--study">

        {/* ── Study — the three things that shape a session ───────────────── */}
        <Section
          title={t('Study')}
          tip="Three dials: how much you aim for in a day, how long one sitting runs, and whether the Meanings shelf shows the status marks you set by hand."
        >
        <div className="mn-card">

          {/* Daily goal */}
          <div className="mn-set-block">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12, gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div className="mn-set-block-head">
                  {t('Cards per day')}
                  <HelpTip title={t('Daily goal')}>
                    {t('How many cards you finish each day (a card is any drill answered). It fills the ring on Today and sets your scholar rank. A realistic goal you hit daily builds a habit — pick a number you can keep on busy days, not your best ones.')}
                  </HelpTip>
                </div>
                <div className="mn-caption" style={{ marginTop: 2 }}>{t('Fills the ring on Today')}</div>
              </div>
              <div className="mn-mono" style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em' }}>{goal}</div>
            </div>
            <input
              type="range"
              min={5} max={100} step={5}
              value={goal}
              onChange={e => setGoalAndSave(parseInt(e.target.value, 10))}
              aria-label={t('Cards per day')}
              style={{ width: '100%', accentColor: 'var(--mn-tint)' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span className="mn-caption">5</span>
              <span className="mn-caption">100</span>
            </div>
            <DailyLadder goal={goal} />
          </div>

          {/* Session length */}
          <div className="mn-set-block">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div className="mn-set-block-head">
                  {t('Cards per session')}
                  <HelpTip title={t('Session length')}>
                    {t('How many cards a Smart Mix or drill runs before wrapping up. Shorter sessions are easier to start and finish — and frequent short bursts spaced through the day beat one long slog for memory. Bump it up when you want a deeper sit-down.')}
                  </HelpTip>
                </div>
                <div className="mn-caption" style={{ marginTop: 2 }}>{t('Smart Mix & drills')}</div>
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

          {/* Meanings shelf */}
          <div className="mn-set-block">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div className="mn-set-block-head">
                  {t('Manual status marks')}
                  <HelpTip title={t('Meanings shelf')}>
                    Right-click (or long-press) a meaning on the shelf to set Not yet → Seen → Learning. Green Learned is earned through spaced Study, so it is the same trustworthy measure on Today and Progress. Turning this off hides the manual shelf colours only; the marks stay until you clear them.
                  </HelpTip>
                </div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {t('Off: the shelf shows study-derived colours only')}
                </div>
              </div>
              <button
                type="button"
                className="mn-pill mn-pressable"
                aria-pressed={showMeaningOverrides}
                aria-label={t('Show manual status marks')}
                onClick={() => {
                  const next = !showMeaningOverrides;
                  setShowMeaningOverrides(next);
                  setShowMeaningOverridesUi(next);
                }}
                style={{
                  flexShrink: 0,
                  background: showMeaningOverrides
                    ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                    : 'var(--mn-surface-2)',
                  color: showMeaningOverrides ? 'var(--mn-tint)' : 'var(--mn-text)',
                  fontWeight: 600,
                }}
              >
                {showMeaningOverrides ? t('On') : t('Off')}
              </button>
            </div>
            {overrideCount > 0 && (
              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="mn-pill mn-pressable"
                  onClick={() => {
                    const { removed } = clearAllMeaningOverrides();
                    setOverrideCount(countMeaningOverrides());
                    setOverrideClearMsg(removed
                      ? `Cleared ${removed} mark${removed === 1 ? '' : 's'}.`
                      : 'Nothing to clear.');
                    onChanged?.();
                  }}
                  style={{ background: 'var(--mn-surface-2)', fontWeight: 600 }}
                >
                  Clear all marks ({overrideCount})
                </button>
                <span className="mn-caption" style={{ flex: 1, minWidth: 140, lineHeight: 1.45 }}>
                  {t('Sends the shelf and progress back to study-derived status')}
                </span>
                {overrideClearMsg && (
                  <div className="mn-caption" style={{ width: '100%', lineHeight: 1.4 }} aria-live="polite">
                    {overrideClearMsg}
                  </div>
                )}
              </div>
            )}
          </div>

        </div>
        </Section>

        {/* ── Recover — automatic device / cloud copies after a wipe ──────── */}
        {(resetHint || deviceSnaps.length > 0) && (
          <Section
            title={t('Recover')}
            tipTitle={t('Recover progress')}
            tip="Automatic snapshots on this device survive a wipe. If you're signed in, the account also keeps a cloud copy from just before a clear — use Undo reset when it appears."
          >
            {resetHint && (
              <div className="mn-card" style={{ padding: 14, marginBottom: 10 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{t('Undo the reset')}</div>
                <div className="mn-caption" style={{ marginTop: 3, lineHeight: 1.5 }}>
                  {resetHint.words > 0
                    ? `You cleared ${resetHint.words} word${resetHint.words === 1 ? '' : 's'}. `
                    : 'You cleared your progress. '}
                  {user?.uid
                    ? 'Your account kept a copy from just before the wipe — bring it back below.'
                    : (deviceSnaps.length
                      ? 'Use a device snapshot below to bring it back.'
                      : 'No recovery copy is available on this device.')}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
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
                    {t('Dismiss')}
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
            {deviceSnaps.length > 0 && (
              <div className="mn-card" style={{ padding: 14 }}>
                <div style={{ fontSize: 15, fontWeight: 600 }}>{t('On this device')}</div>
                <div className="mn-caption" style={{ marginTop: 3, lineHeight: 1.5 }}>
                  {t('Automatic snapshots kept in this browser. Merges into what you have now.')}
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
                      <span className="mn-caption">{t('Restore')}</span>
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
          </Section>
        )}

        {/* ── Danger zone ────────────────────────────────────────────────────
            Folded shut by default and outlined in danger: the wipe controls are
            never one stray tap away, and the type-to-confirm gate below is
            unchanged. */}
        <Section
          title={t('Danger zone')}
          tipTitle={t('Clear all progress')}
          tip="Permanently wipes your spaced-repetition memory, streak and daily counts — a fresh start. If you're signed in, this clears your whole account: every device wipes itself the next time it connects. A cloud recovery copy is taken first so you can Undo from Settings, and automatic device snapshots also survive the wipe."
          tone="danger"
          defaultOpen={false}
        >

        {softBreak.softIntroduced > 0 && (
          <div className="mn-card" style={{ padding: 16, marginBottom: 12 }}>
            <div className="mn-set-block-head" style={{ fontSize: 16 }}>
              Undo recent “I know this” marks
              <HelpTip title={t('Soft marks')}>
                These are meanings you tapped as known on the shelf without ever
                drilling them, which inflates Discovered. Removing them only touches
                soft marks from the last 48 hours — graded study and tale exposure stay.
              </HelpTip>
            </div>
            <div className="mn-caption" style={{ marginTop: 4, lineHeight: 1.45 }}>
              {softBreak.softIntroduced} meaning{softBreak.softIntroduced === 1 ? '' : 's'} were marked
              known without any study reps.
            </div>
            <button
              type="button"
              className="mn-pressable"
              onClick={() => {
                const { removed } = scrubSoftKnownMeanings();
                setSoftBreak(discoveredBreakdown());
                setScrubMsg(removed
                  ? `Removed ${removed} soft mark${removed === 1 ? '' : 's'}. Discovered is now ${discoveredBreakdown().discovered}.`
                  : 'Nothing recent to remove.');
                onChanged?.();
              }}
              style={{
                marginTop: 12, padding: '10px 14px', borderRadius: 12,
                fontSize: 14, fontWeight: 600,
                background: 'color-mix(in oklab, var(--mn-warn) 14%, transparent)',
                color: 'var(--mn-warn)',
                border: '0.5px solid color-mix(in oklab, var(--mn-warn) 35%, transparent)',
              }}
            >
              Remove last-48h soft marks ({softBreak.softIntroduced})
            </button>
            {scrubMsg && (
              <div className="mn-caption" style={{ marginTop: 8, lineHeight: 1.4 }} aria-live="polite">
                {scrubMsg}
              </div>
            )}
          </div>
        )}

        {/* Type-to-confirm: the destructive action stays inert until the user
            types the confirm word, so a single mis-tap can't wipe progress. */}
        <div className="mn-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--mn-danger)' }}>
            {t('Clear all progress')}
          </div>
          <div className="mn-caption" style={{ marginTop: 2, lineHeight: 1.45 }}>
            {studiedWords > 0
              ? `This will clear ${studiedWords} studied word${studiedWords === 1 ? '' : 's'}, plus your streak, characters and daily progress`
              : 'Wipes SRS, streak, and daily progress'}
            {user ? ', including your cloud save' : ''}.
            {user
              ? ' A cloud recovery copy is taken first so you can Undo from Settings.'
              : ' An automatic snapshot on this device is taken first.'}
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

        {/* Delete account — signed-in only. Separate from clear progress so guests
            aren't offered a no-op, and so erasure is explicit (GDPR). */}
        {user?.uid && (
          <div className="mn-card" style={{ padding: 16, marginTop: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--mn-danger)' }}>
              {t('Delete account')}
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
        </Section>

          </div>{/* /.mn-settings-col study */}
        </div>{/* /.mn-settings-grid */}

        {/* Sheet only. On desktop the header already carries a "Done" pill, so a
            second full-width primary bar made DISMISSING the dialog the loudest
            thing in it — louder than any setting. On the phone sheet the header
            is just a ✕, so the thumb-reachable button below stays. */}
        {!wide && (
          <button
            type="button"
            onClick={onClose}
            className="mn-cta"
            style={{ marginTop: 24 }}
          >
            {t('Done')}
          </button>
        )}
        </div>{/* /.mn-settings-sheet-body */}

      </div>
    </div>
  );
}

// The scholar-rank ladder, explained: each tier's emblem + the word count it
// takes at the user's CURRENT goal. Thresholds come straight from dailyTiers
// (tierThreshold), so they re-compute whenever `goal` changes — no math here.
// Folded behind a disclosure: it's a reference table, not a control, and it
// used to eat half the panel before anyone had touched a setting.
function DailyLadder({ goal }) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <div style={{ marginTop: 12 }}>
      <button
        type="button"
        className="mn-pill mn-pressable"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={listId}
        style={{ background: 'var(--mn-surface-2)', fontWeight: 500 }}
      >
        {open ? t('Hide rank ladder') : t('Show rank ladder')}
      </button>
      {open && (
        <div id={listId} className="mn-set-body" style={{ marginTop: 12 }}>
          <div className="mn-caption" style={{ marginBottom: 10, lineHeight: 1.45 }}>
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
                      ? `color-mix(in oklab, ${tier.color} 10%, transparent)`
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
                      <span className="mn-caption" style={{ color: tier.color, fontWeight: 600 }}>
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
      )}
    </div>
  );
}
