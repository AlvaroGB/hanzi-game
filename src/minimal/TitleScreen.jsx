// TITLE SCREEN — the sign-in gate's first impression.
//
// With `onContinueGuest`, sign-in is offered but not required for today: progress
// stays on this device, and the guest can continue. Without that callback the
// screen stays a hard wall ("Sign in to start learning."). It borrows the
// WelcomeStep's brand-first voice (the 多面 mark brushes on, then title/subtitle
// land in a soft stagger) and folds the login module straight in.
//
// Purely presentational: it owns no auth logic. The Google flow, `signingIn`
// and `authError` all live in MinimalApp; this just wires the shared AuthUI
// bits to the `onSignIn` callback and surfaces the error.
import BrandMark from './BrandMark.jsx';
import { SignInButton, TermsPrivacyNote } from './AuthUI.jsx';

export default function TitleScreen({ onSignIn, signingIn = false, authError, isDesktop, onContinueGuest }) {
  return (
    // Same container idiom as the Onboarding shell: centered card on desktop,
    // full-bleed with comfortable safe-area padding on mobile.
    <div className="mn-enter" style={{
      position: 'absolute', inset: 0,
      display: 'flex', flexDirection: 'column',
      alignItems: 'center',
      justifyContent: isDesktop ? 'center' : 'stretch',
      background: 'var(--mn-bg)',
      padding: 'calc(env(safe-area-inset-top, 0px) + 24px) 24px calc(env(safe-area-inset-bottom, 0px) + 24px)',
    }}>
      <div style={{
        width: '100%', maxWidth: 400,
        display: 'flex', flexDirection: 'column',
        flex: isDesktop ? undefined : 1,
        justifyContent: 'center',
        textAlign: 'center',
      }}>
        {/* Brand — the mark brushes on, then the wordmark stagger lands, mirroring
            the onboarding WelcomeStep so the two first impressions read as one. */}
        <BrandMark animated size={isDesktop ? 104 : 88} style={{ margin: '0 auto 24px' }} />
        {/* No standalone 多面 caption here — the mark above already carries the
            hanzi, so repeating it as its own line was pure redundancy. */}
        <div className="mn-result-in mn-display" style={{ '--mn-stagger': '620ms', marginBottom: 14, letterSpacing: '-0.02em' }}>DuōMiàn</div>
        <div className="mn-result-in mn-body" style={{ '--mn-stagger': '780ms', color: 'var(--mn-text-2)', maxWidth: 320, margin: '0 auto', lineHeight: 1.5 }}>
          A calm, focused way to learn Chinese words from every side: meaning, sound, reading, writing, and use.
        </div>

        {/* Login module — lands last, closing the stagger. */}
        <div className="mn-result-in" style={{ '--mn-stagger': '900ms', marginTop: 30, display: 'flex', flexDirection: 'column', gap: 12 }}>
          {onContinueGuest ? (
            <>
              <div className="mn-callout" style={{ color: 'var(--mn-text)' }}>Your progress is saved on this device.</div>
              <div className="mn-callout" style={{ color: 'var(--mn-text-2)' }}>Sign in to keep it safe across devices.</div>
            </>
          ) : (
            <div className="mn-callout" style={{ color: 'var(--mn-text-3)' }}>Sign in to start learning.</div>
          )}
          <SignInButton onClick={onSignIn} signingIn={signingIn} />
          {onContinueGuest ? (
            <button
              type="button"
              data-testid="title-continue-guest"
              className="mn-pressable"
              onClick={onContinueGuest}
              style={{
                minHeight: 44,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'transparent',
                color: 'var(--mn-tint)',
                border: 'none',
                fontWeight: 600,
              }}
            >
              Continue as guest
            </button>
          ) : null}
          <TermsPrivacyNote />
          {/* Mirrors the Onboarding SyncStep error pattern. */}
          <div aria-live="polite">
            {authError && (
              <div className="mn-caption" style={{ color: 'var(--mn-danger)' }}>{authError}</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
