import { useState } from 'react';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { SKILLS } from './data.js';
import { useViewport } from './useViewport.js';
import vocabAll from '../hsk-vocabulary.json';
import BrandMark from './BrandMark.jsx';
import TierEmblem from './TierEmblem.jsx';
import { DAILY_TIERS } from './dailyTiers.js';

// Real per-level counts from the vocab data, so the first-run copy matches
// what Settings and Library show (was hardcoded ~150/~300/~600).
const HSK_COUNTS = vocabAll.reduce((m, v) => {
  if (v.hsk >= 1 && v.hsk <= 3) m[v.hsk] = (m[v.hsk] || 0) + 1;
  return m;
}, {});

const HSK_OPTIONS = [
  { level: 1, label: 'HSK 1', detail: 'Beginner',     note: 'essential words' },
  { level: 2, label: 'HSK 2', detail: 'Elementary',   note: 'words for everyday life' },
  { level: 3, label: 'HSK 3', detail: 'Intermediate', note: 'words for fuller sentences' },
];

const LAST_STEP = 3; // Welcome · Skills · Levels · Sync

export default function Onboarding({ onDone, user, onSignIn, signingIn = false, authError }) {
  const [step, setStep] = useState(0);
  const [hsk, setHsk] = useState(new Set([1]));
  const { isDesktop } = useViewport();

  const toggle = (level) => {
    const next = new Set(hsk);
    if (next.has(level)) {
      if (next.size > 1) next.delete(level);
    } else next.add(level);
    setHsk(next);
  };

  // Persist the chosen levels before the (optional) sign-in step, so that if
  // signing in triggers a cloud-merge reload mid-onboarding, the selection — and
  // the "has levels" signal that suppresses re-onboarding — already survives.
  const commitLevels = () => {
    const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
    saveGame(save.srsMap, save.stats, Array.from(hsk).sort());
  };

  const advance = () => {
    if (step === 2) commitLevels();
    if (step < LAST_STEP) setStep(step + 1);
    else { commitLevels(); onDone?.(); }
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
        {[0, 1, 2, 3].map(i => (
          <div key={i} style={{
            width: i === step ? 24 : 8, height: 8, borderRadius: 999,
            background: i === step ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 14%, transparent)',
            transition: 'all 280ms cubic-bezier(.2,.7,.2,1)',
          }} />
        ))}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        {step === 0 && <WelcomeStep />}
        {step === 1 && <SkillsStep />}
        {step === 2 && <LevelsStep hsk={hsk} toggle={toggle} />}
        {step === 3 && <SyncStep user={user} onSignIn={onSignIn} signingIn={signingIn} authError={authError} />}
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
          {step === 2
            ? `Start with ${hsk.size} level${hsk.size === 1 ? '' : 's'}`
            : step === LAST_STEP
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

function SkillsStep() {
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
    </div>
  );
}

function SyncStep({ user, onSignIn, signingIn, authError }) {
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
        <div className="mn-card" style={{ padding: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <span style={{ color: 'var(--mn-success)' }}>✓</span>
          <span style={{ fontWeight: 500 }}>Signed in as {user.displayName || user.email}</span>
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
            <GoogleMark />
            {signingIn ? 'Signing in…' : 'Sign in with Google'}
          </button>
          <div className="mn-caption" style={{ marginTop: 12 }}>
            By signing in you agree to our{' '}
            <a href="/terms.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mn-tint)' }}>Terms</a>
            {' '}and{' '}
            <a href="/privacy.html" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--mn-tint)' }}>Privacy Policy</a>.
          </div>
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

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z" />
    </svg>
  );
}

function LevelsStep({ hsk, toggle }) {
  return (
    <div className="mn-enter">
      <div className="mn-display" style={{ textAlign: 'center', marginBottom: 8 }}>Where to start?</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center', marginBottom: 28, maxWidth: 320, margin: '0 auto 28px' }}>
        Pick one or more HSK levels — you can change this anytime in Settings.
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {HSK_OPTIONS.map(opt => {
          const on = hsk.has(opt.level);
          return (
            <button
              key={opt.level}
              onClick={() => toggle(opt.level)}
              aria-pressed={on}
              className="mn-card"
              style={{
                padding: 16,
                display: 'flex', alignItems: 'center', gap: 14,
                border: `2px solid ${on ? 'var(--mn-tint)' : 'transparent'}`,
                background: on
                  ? 'color-mix(in oklab, var(--mn-tint) 8%, var(--mn-surface))'
                  : 'var(--mn-surface)',
                transition: 'border-color 160ms ease, background 160ms ease',
              }}
            >
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 18, fontWeight: 600 }}>{opt.label}</span>
                  <span className="mn-caption">{opt.detail}</span>
                </div>
                <div className="mn-caption" style={{ marginTop: 4 }}>
                  {(HSK_COUNTS[opt.level] || 0).toLocaleString()} {opt.note}
                </div>
              </div>
              <div style={{
                width: 26, height: 26, borderRadius: '50%',
                border: `2px solid ${on ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 22%, transparent)'}`,
                background: on ? 'var(--mn-tint)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0, transition: 'all 160ms ease',
              }}>
                {on && (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                    <path d="M3 7l3 3 5-6" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
