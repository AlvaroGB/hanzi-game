// ============================================================
// AUTH UI — shared sign-in surface bits
// ------------------------------------------------------------
// One home for the Google sign-in button, the Terms/Privacy caption, the two
// spinners and the "Synced / Syncing…" trust signal, so Settings and Onboarding
// render an identical sign-in experience instead of drifting copies. Purely
// presentational — the actual auth flow lives in MinimalApp / firebase.js.
// ============================================================

// Google "G" — official four-colour mark.
export function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

export function Spinner() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style={{ animation: 'mn-spin 0.7s linear infinite' }}>
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M9 2a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// Smaller spinner tuned for the inline "Syncing…" trust signal in the account row.
export function MiniSpinner() {
  return (
    <svg width="12" height="12" viewBox="0 0 18 18" aria-hidden="true" style={{ animation: 'mn-spin 0.7s linear infinite', flexShrink: 0 }}>
      <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <path d="M9 2a7 7 0 0 1 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

// The Google "Sign in" button — mark + spinner + label, in one place so its look
// (and the disabled/busy behaviour) is identical everywhere it appears.
export function SignInButton({ onClick, signingIn = false, style }) {
  return (
    <button
      onClick={onClick}
      disabled={signingIn}
      aria-busy={signingIn}
      className="mn-cta"
      style={{ background: 'var(--mn-surface-2)', color: 'var(--mn-text)', boxShadow: 'none', gap: 10, opacity: signingIn ? 0.6 : 1, ...style }}
    >
      {signingIn ? <Spinner /> : <GoogleMark />}
      {signingIn ? 'Signing in…' : 'Sign in with Google'}
    </button>
  );
}

// The legal caption under the sign-in button.
export function TermsPrivacyNote({ style }) {
  return (
    <div className="mn-caption" style={{ textAlign: 'center', ...style }}>
      By signing in you agree to our{' '}
      <a href="/terms.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mn-tint)' }}>Terms</a>
      {' '}and{' '}
      <a href="/privacy.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mn-tint)' }}>Privacy Policy</a>.
    </div>
  );
}

// The inline "Synced" ✓ / "Syncing…" spinner trust signal, shared by the Settings
// account row and the Onboarding sync step so both read identically.
/** Compact Google account control for the desktop sidebar foot / More sheet. */
export function SidebarAccount({
  user,
  signingIn = false,
  authResolved = true,
  authError,
  onSignIn,
  onSignOut,
  t = (s) => s,
  // Desktop sidebar foot: avatar + sign-out as icon buttons in one row.
  // Signed out, compact renders nothing (the full Sign in button sits below).
  compact = false,
  onOpenProfile = null,
}) {
  if (compact) {
    if (!authResolved) {
      return (
        <span className="mn-sidebar-icon-btn is-quiet" role="status" title={t('Checking sign-in…')} aria-label={t('Checking sign-in…')}>
          <Spinner />
        </span>
      );
    }
    if (!user) return null;
    const label = user.displayName || user.email || t('Signed in');
    const initial = String(label).trim()[0]?.toUpperCase() || '?';
    return (
      <>
        <button
          type="button"
          className="mn-sidebar-icon-btn"
          onClick={onOpenProfile || undefined}
          title={label}
          aria-label={`${t('Account')}: ${label}`}
        >
          {user.photoURL ? (
            <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="mn-sidebar-avatar" />
          ) : (
            <span className="mn-sidebar-avatar is-initial" aria-hidden="true">{initial}</span>
          )}
        </button>
        <button
          type="button"
          className="mn-sidebar-icon-btn"
          onClick={onSignOut}
          title={t('Sign out')}
          aria-label={t('Sign out')}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
          </svg>
        </button>
      </>
    );
  }
  if (!authResolved) {
    return (
      <div className="mn-sidebar-account mn-caption" style={{ padding: '8px 12px', color: 'var(--mn-text-3)' }}>
        {t('Checking sign-in…')}
      </div>
    );
  }
  if (user) {
    const label = user.displayName || user.email || t('Signed in');
    const initial = String(label).trim()[0]?.toUpperCase() || '?';
    return (
      <div className="mn-sidebar-account">
        <div className="mn-sidebar-item" style={{ cursor: 'default', minHeight: 44 }} aria-label={label}>
          <span className="mn-sidebar-item-icon" aria-hidden="true" style={{ display: 'flex', justifyContent: 'center' }}>
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt=""
                referrerPolicy="no-referrer"
                style={{ width: 22, height: 22, borderRadius: 999 }}
              />
            ) : (
              <span style={{
                width: 22, height: 22, borderRadius: 999,
                background: 'color-mix(in oklab, var(--mn-tint) 18%, transparent)',
                color: 'var(--mn-tint)', fontSize: 11, fontWeight: 650,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>{initial}</span>
            )}
          </span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        </div>
        <button
          type="button"
          className="mn-sidebar-item"
          onClick={onSignOut}
          aria-label={t('Sign out')}
          style={{ minHeight: 44 }}
        >
          <span className="mn-sidebar-item-icon" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </span>
          <span>{t('Sign out')}</span>
        </button>
      </div>
    );
  }
  return (
    <div className="mn-sidebar-account">
      <button
        type="button"
        className="mn-sidebar-item"
        onClick={onSignIn}
        disabled={signingIn}
        aria-busy={signingIn}
        aria-label={t('Sign in with Google')}
        data-testid="sidebar-google-signin"
        style={{ minHeight: 44 }}
      >
        <span className="mn-sidebar-item-icon" aria-hidden="true" style={{ display: 'flex', justifyContent: 'center' }}>
          {signingIn ? <Spinner /> : <GoogleMark />}
        </span>
        <span>{signingIn ? t('Signing in…') : t('Sign in with Google')}</span>
      </button>
      {authError ? (
        <div className="mn-caption" style={{ padding: '4px 12px 0', color: 'var(--mn-danger)' }}>{authError}</div>
      ) : (
        <TermsPrivacyNote style={{ padding: '4px 12px 0', textAlign: 'left', fontSize: 11 }} />
      )}
    </div>
  );
}

export function SyncStatus({ cloudSettled, failed = false }) {
  if (failed) {
    return (
      <span aria-live="polite" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mn-danger)' }}>
        Sync failed
      </span>
    );
  }
  if (cloudSettled) {
    return (
      <span aria-live="polite" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mn-success)' }}>
        <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}>
          <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Synced
      </span>
    );
  }
  return (
    <span aria-live="polite" style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--mn-text-3)' }}>
      <MiniSpinner />
      Syncing…
    </span>
  );
}
