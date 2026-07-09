// ============================================================
// AUTH UI — shared sign-in surface bits
// ------------------------------------------------------------
// One home for the Google sign-in button, the Terms/Privacy caption, the two
// spinners and the "Synced / Syncing…" trust signal, so Settings and Onboarding
// render an identical sign-in experience instead of drifting copies. Purely
// presentational — the actual auth flow lives in MinimalApp / firebase.js.
// ============================================================

import { useState } from 'react';
import { signInWithApple, friendlyAuthError, APPLE_SIGNIN_ENABLED } from '../firebase';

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

// Apple "" — the official monochrome mark, drawn in currentColor so it inverts
// with the button's foreground (white on the dark button, black in the reverse).
export function AppleMark() {
  return (
    <svg width="16" height="18" viewBox="0 0 14 17" aria-hidden="true" style={{ marginTop: -1 }}>
      <path fill="currentColor" d="M11.62 9.03c-.02-1.9 1.55-2.81 1.62-2.85-.88-1.29-2.26-1.47-2.75-1.49-1.17-.12-2.28.69-2.87.69-.59 0-1.5-.67-2.47-.65-1.27.02-2.44.74-3.09 1.87-1.32 2.29-.34 5.68.95 7.54.63.91 1.38 1.93 2.36 1.9.95-.04 1.31-.61 2.46-.61 1.15 0 1.47.61 2.47.59 1.02-.02 1.67-.93 2.29-1.84.72-1.05 1.02-2.07 1.03-2.12-.02-.01-1.98-.76-2-3.02zM9.78 3.5c.52-.63.87-1.51.77-2.38-.75.03-1.65.5-2.19 1.13-.48.56-.9 1.45-.79 2.31.84.06 1.69-.42 2.21-1.06z" />
    </svg>
  );
}

// The Google "Sign in" button — mark + spinner + label, in one place so its look
// (and the disabled/busy behaviour) is identical everywhere it appears.
//
// This renders BOTH providers now: the Google button (driven by the caller's
// onClick/signingIn) and, beneath it, a self-contained Apple button. Bundling
// Apple here means every sign-in surface that already renders <SignInButton>
// (TitleScreen, Onboarding, Settings) offers Apple automatically, with no prop
// plumbing through their parents.
export function SignInButton({ onClick, signingIn = false, style }) {
  return (
    <>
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
      <AppleSignInButton style={style} />
    </>
  );
}

// The Apple "Sign in" button. Unlike the Google button (whose flow lives in
// MinimalApp), this owns its own flow — it calls signInWithApple directly and
// tracks its own busy/error state — so it can be dropped into any surface,
// including ones this task can't edit, without new props. onAuthChange still
// drives the app forward on success. Styled as Apple's high-contrast button:
// foreground = --mn-text, background = --mn-bg inverted via --mn-text, so it
// reads black-on-light / white-on-dark and stays legible in both themes.
export function AppleSignInButton({ style }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Apple isn't wired up server-side yet (see APPLE_SIGNIN_ENABLED). Render the
  // button visibly disabled with a "coming soon" note rather than hiding it, so
  // users see it's on the way but can't tap into an operation-not-allowed error.
  if (!APPLE_SIGNIN_ENABLED) {
    return (
      <>
        <button
          type="button"
          disabled
          aria-disabled="true"
          title="Apple sign-in is coming soon"
          className="mn-cta"
          style={{ background: 'var(--mn-text)', color: 'var(--mn-bg)', boxShadow: 'none', gap: 10, opacity: 0.4, cursor: 'not-allowed', ...style }}
        >
          <AppleMark />
          Sign in with Apple
        </button>
        <div className="mn-caption" style={{ textAlign: 'center', color: 'var(--mn-text-3)' }}>Coming soon</div>
      </>
    );
  }

  const handleApple = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithApple();
    } catch (e) {
      const msg = friendlyAuthError(e); // null = benign (user closed popup)
      if (msg) setError(msg);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        onClick={handleApple}
        disabled={busy}
        aria-busy={busy}
        className="mn-cta"
        style={{ background: 'var(--mn-text)', color: 'var(--mn-bg)', boxShadow: 'none', gap: 10, opacity: busy ? 0.6 : 1, ...style }}
      >
        {busy ? <Spinner /> : <AppleMark />}
        {busy ? 'Signing in…' : 'Sign in with Apple'}
      </button>
      <div aria-live="polite">
        {error && (
          <div className="mn-caption" style={{ color: 'var(--mn-danger)', textAlign: 'center' }}>{error}</div>
        )}
      </div>
    </>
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
export function SyncStatus({ cloudSettled }) {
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
