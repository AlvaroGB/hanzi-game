import { useState } from 'react';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { SKILLS } from './data.js';
import { useViewport } from './useViewport.js';
import BrandMark from './BrandMark.jsx';
import TierEmblem from './TierEmblem.jsx';
import { DAILY_TIERS } from './dailyTiers.js';
import { SignInButton, TermsPrivacyNote, SyncStatus } from './AuthUI.jsx';
import { paywallEnabled, isTrialing, TRIAL_DAYS } from './plan.js';

const LAST_STEP = 2; // Welcome · Skills · Sync

export default function Onboarding({ onDone, onDoneToTones, user, onSignIn, signingIn = false, authError, cloudSettled = true }) {
  const [step, setStep] = useState(0);
  // Sticky choice from the Skills step: "Start in Tone Gym". It doesn't skip any
  // step — onboarding still completes normally — but on completion we hand off to
  // Tone Gym instead of landing on Today.
  const [toTones, setToTones] = useState(false);
  const { isDesktop } = useViewport();

  // Every solo learner starts on HSK 1 and earns higher levels by beating them
  // (see nextUnlockedHskLevels in data.js) — there's no level choice to make here.
  // We still persist [1] before the (optional) sign-in step, so that if signing in
  // triggers a cloud-merge reload mid-onboarding, the "has levels" signal that
  // suppresses re-onboarding already survives.
  const commitDefaultLevel = () => {
    const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
    saveGame(save.srsMap, save.stats, [1]);
  };

  const advance = () => {
    if (step === 1) commitDefaultLevel(); // persist [1] before the sign-in step
    if (step < LAST_STEP) setStep(step + 1);
    else {
      commitDefaultLevel();
      // Complete onboarding exactly as normal, then (if they opted in on the
      // Skills step) hand off into Tone Gym rather than the Today screen.
      if (toTones && onDoneToTones) onDoneToTones();
      else onDone?.();
    }
  };

  return (
    <div className="mn-enter" style={{
      position: 'absolute', inset: 0,
      display: 'flex', flexDirection: 'column',
      alignItems: isDesktop ? 'center' : 'stretch',
      justifyContent: isDesktop ? 'center' : 'stretch',
      background: 'var(--mn-bg)',
      padding: 'calc(env(safe-area-inset-top, 0px) + 24px) 24px calc(env(safe-area-inset-bottom, 0px) + 24px)',
    }}>
      <div style={isDesktop ? {
        width: '100%', maxWidth: 480,
        display: 'flex', flexDirection: 'column',
        minHeight: 'min(620px, 92vh)',
      } : { display: 'contents' }}>
      {/* Step dots */}
      <div
        style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 32 }}
        role="progressbar"
        aria-valuemin={1} aria-valuemax={LAST_STEP + 1} aria-valuenow={step + 1}
        aria-label={`Step ${step + 1} of ${LAST_STEP + 1}`}
      >
        {[0, 1, 2].map(i => (
          <div key={i} style={{
            width: i === step ? 24 : 8, height: 8, borderRadius: 999,
            background: i === step ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 14%, transparent)',
            transition: 'all 280ms cubic-bezier(.2,.7,.2,1)',
          }} />
        ))}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {step === 0 && <WelcomeStep />}
        {step === 1 && <SkillsStep toTones={toTones} onToggleTones={() => setToTones(v => !v)} />}
        {step === 2 && <SyncStep user={user} onSignIn={onSignIn} signingIn={signingIn} authError={authError} cloudSettled={cloudSettled} />}
      </div>

      {/* Footer — on the welcome step it lands last, after the brand entrance
          and the ladder glimpse, closing the soft stagger. */}
      <div
        key={step === 0 ? 'foot-welcome' : 'foot'}
        className={step === 0 ? 'mn-result-in' : undefined}
        style={{ display: 'flex', flexDirection: 'column', gap: 12, ...(step === 0 ? { '--mn-stagger': '1020ms' } : null) }}
      >
        <button
          className="mn-cta"
          onClick={advance}
        >
          {step === LAST_STEP
            ? (user ? 'Start learning' : 'Skip for now')
            : 'Continue'}
        </button>
        {step > 0 && (
          <button
            onClick={() => setStep(step - 1)}
            className="mn-callout"
            style={{ color: 'var(--mn-text-2)', alignSelf: 'center', padding: 8 }}
          >
            Back
          </button>
        )}
      </div>
      </div>
    </div>
  );
}

function WelcomeStep() {
  // The first impression: the brand brushes itself on, then title, subtitle and
  // a quiet glimpse of the rank ladder land in a soft stagger (the .mn-result-in
  // pattern, delays via --mn-stagger). Under reduced motion everything is
  // composed instantly by the .mn-root reset — nothing is left invisible.
  return (
    <div style={{ textAlign: 'center' }}>
      <BrandMark animated size={104} style={{ margin: '0 auto 24px' }} />
      <div className="mn-result-in mn-display" style={{ '--mn-stagger': '620ms', marginBottom: 4, letterSpacing: '-0.02em' }}>Hanzi Samurai</div>
      <div className="mn-result-in mn-callout" style={{ '--mn-stagger': '700ms', color: 'var(--mn-text-3)', marginBottom: 14 }}>汉字侠</div>
      <div className="mn-result-in mn-body" style={{ '--mn-stagger': '780ms', color: 'var(--mn-text-2)', maxWidth: 320, margin: '0 auto', lineHeight: 1.5 }}>
        A calm, focused way to learn Chinese characters — built around how memory actually works.
      </div>
      <div className="mn-result-in" style={{ '--mn-stagger': '900ms', marginTop: 26 }}>
        <RankLadderGlimpse />
      </div>
    </div>
  );
}

// A single quiet row of the daily-rank emblems (蛇 → 龙, left to right) with one
// line of copy — a glimpse of the journey before the learner has any progress.
// Opacity climbs toward the apex so the eye is drawn rightward to the gold dragon.
function RankLadderGlimpse() {
  const last = DAILY_TIERS.length - 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {DAILY_TIERS.map((t, i) => (
          <TierEmblem
            key={t.id}
            id={t.id}
            size={26}
            style={{ opacity: i === last ? 1 : 0.42 + (i / last) * 0.4 }}
          />
        ))}
      </div>
      <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 300 }}>
        Climb from 蛇 Snake to 龙 Dragon every day you study.
      </div>
    </div>
  );
}

function SkillsStep({ toTones = false, onToggleTones }) {
  return (
    <div className="mn-enter">
      <div className="mn-display" style={{ textAlign: 'center', marginBottom: 8 }}>Six skills</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center', marginBottom: 32, maxWidth: 320, margin: '0 auto 32px' }}>
        Every character is practiced across multiple senses, not memorised in isolation.
      </div>
      <div className="mn-list">
        {SKILLS.map(s => (
          <div key={s.key} className="mn-row">
            <div className="mn-hanzi" style={{
              width: 40, height: 40, borderRadius: 10,
              background: `color-mix(in oklab, ${s.color} 18%, transparent)`,
              color: s.color,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 20, fontWeight: 500, flexShrink: 0,
            }}>{s.glyph}</div>
            <div>
              <div style={{ fontSize: 15, fontWeight: 500 }}>{s.label}</div>
              <div className="mn-caption" style={{ marginTop: 1 }}>{s.hint}</div>
            </div>
          </div>
        ))}
      </div>
      {/* Ear-training opt-in: give phonetics co-equal billing from day one. A
          phonetics-tinted pill button that flags a hand-off into Tone Gym once
          onboarding completes — it doesn't skip any remaining step. Toggling it
          shows a selected (checked) state so the choice reads as sticky. */}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 18 }}>
        <button
          onClick={onToggleTones}
          aria-pressed={toTones}
          className="mn-pressable"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 7,
            padding: '9px 16px', borderRadius: 999,
            fontSize: 14, fontWeight: 600, cursor: 'pointer',
            color: 'var(--mn-skill-phonetics)',
            background: `color-mix(in oklab, var(--mn-skill-phonetics) ${toTones ? 20 : 10}%, transparent)`,
            border: `1px solid color-mix(in oklab, var(--mn-skill-phonetics) ${toTones ? 55 : 30}%, transparent)`,
          }}
        >
          <span className="mn-hanzi" aria-hidden="true" style={{ fontSize: 15 }}>耳</span>
          {toTones ? 'Starting with ear training ✓' : 'Start with ear training →'}
        </button>
      </div>
    </div>
  );
}

function SyncStep({ user, onSignIn, signingIn, authError, cloudSettled = true }) {
  // When the paywall is live, signing in also starts the free 7-day trial (no
  // card) — surface that so the sign-in step reads as a clear upside, not a
  // chore. Caption-weight only; the step's layout is unchanged.
  const paywallOn = paywallEnabled();
  const trialActive = paywallOn && isTrialing();
  return (
    <div className="mn-enter" style={{ textAlign: 'center' }}>
      <div className="mn-hanzi" style={{
        width: 64, height: 64, borderRadius: 18, margin: '0 auto 20px',
        background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
        color: 'var(--mn-tint)', display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 30, fontWeight: 400,
      }}>云</div>
      <div className="mn-display" style={{ marginBottom: 8 }}>Save your progress</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', maxWidth: 320, margin: '0 auto 24px', lineHeight: 1.5 }}>
        Sign in to sync across devices and never lose your streak. Optional — you
        can keep learning on this device and sign in later from Settings.
      </div>

      {user ? (
        <div className="mn-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span style={{ color: 'var(--mn-success)' }}>✓</span>
            <span style={{ fontWeight: 500 }}>Signed in as {user.displayName || user.email}</span>
          </div>
          {/* Same Synced / Syncing… trust signal as the Settings account row. */}
          <div className="mn-caption" style={{ display: 'inline-flex' }}>
            <SyncStatus cloudSettled={cloudSettled} />
          </div>
          {trialActive && (
            <div className="mn-caption" style={{ color: 'var(--mn-tint)', lineHeight: 1.4 }}>
              Your {TRIAL_DAYS}-day free trial of Pro is active — everything's unlocked.
            </div>
          )}
        </div>
      ) : (
        <>
          <SignInButton onClick={onSignIn} signingIn={signingIn} />
          {paywallOn && (
            <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-text-2)', maxWidth: 320, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.4 }}>
              Signing in starts a free {TRIAL_DAYS}-day trial with everything unlocked — no card needed.
            </div>
          )}
          <TermsPrivacyNote style={{ marginTop: 12 }} />
          <div aria-live="polite">
            {authError && (
              <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-danger)' }}>{authError}</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

