import { useState } from 'react';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { SKILLS } from './data.js';
import { useViewport } from './useViewport.js';
import BrandMark from './BrandMark.jsx';
import TierEmblem from './TierEmblem.jsx';
import { DAILY_TIERS } from './dailyTiers.js';
import { SignInButton, TermsPrivacyNote, SyncStatus } from './AuthUI.jsx';
import { paywallEnabled, isTrialing, TRIAL_DAYS } from './plan.js';
import { INVENTORY_ACCENT } from './inventoryStatus.js';
import { useUiLanguage } from './useUiLanguage.js';

// Welcome · Skills · Maps · Begin · Sync
const LAST_STEP = 4;

const MAP_CARDS = [
  {
    key: 'sounds',
    glyph: '耳',
    title: 'Sounds',
    accent: 'var(--mn-skill-phonetics)',
    body: 'Tone Gym and the Sound Map — train tones and syllables with no vocab required.',
  },
  {
    key: 'characters',
    glyph: '字',
    title: 'Characters',
    accent: 'var(--mn-skill-writing)',
    body: 'A frequency map of HSK glyphs. Review moves between Exposed and Learning; green Learned is earned through SRS practice.',
  },
  {
    key: 'meanings',
    glyph: '意',
    title: 'Meanings',
    accent: 'var(--mn-skill-recall)',
    body: 'Every sense you’ve met. Mark Seen or Learning yourself; green Learned is earned through Study.',
  },
];

const START_PATHS = [
  {
    key: 'study',
    glyph: '学',
    title: 'Start studying',
    body: 'Jump into Today — short drills across the six skills, beginning at your chosen HSK focus.',
    accent: 'var(--mn-tint)',
    toTones: false,
  },
  {
    key: 'ear',
    glyph: '耳',
    title: 'Warm up the ear',
    body: 'Open Tone Gym first — pure listening practice, then come back to words when you’re ready.',
    accent: 'var(--mn-skill-phonetics)',
    toTones: true,
  },
];

export default function Onboarding({ onDone, onDoneToTones, user, onSignIn, signingIn = false, authError, cloudSettled = true }) {
  const { t } = useUiLanguage();
  const [step, setStep] = useState(0);
  // Chosen on the Begin step — hand off to Tone Gym after Sync if ear path selected.
  const [toTones, setToTones] = useState(false);
  const [startHsk, setStartHsk] = useState(1);
  const { isDesktop } = useViewport();

  // Persist the chosen focus before the (optional) sign-in step, so that if signing in
  // triggers a cloud-merge reload mid-onboarding, the "has levels" signal that
  // suppresses re-onboarding already survives.
  const commitStartingFocus = () => {
    const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
    saveGame(save.srsMap, save.stats, [startHsk], { hskFocusLevel: startHsk });
  };

  const advance = () => {
    if (step === LAST_STEP - 1) commitStartingFocus();
    if (step < LAST_STEP) setStep(step + 1);
    else {
      commitStartingFocus();
      if (toTones && onDoneToTones) onDoneToTones();
      else onDone?.();
    }
  };

  const stepCount = LAST_STEP + 1;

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
        minHeight: 'min(640px, 92vh)',
      } : { display: 'contents' }}>
      <div
        style={{ display: 'flex', justifyContent: 'center', gap: 8, marginBottom: 28 }}
        role="progressbar"
        aria-valuemin={1} aria-valuemax={stepCount} aria-valuenow={step + 1}
        aria-label={`Step ${step + 1} of ${stepCount}`}
      >
        {Array.from({ length: stepCount }, (_, i) => (
          <div key={i} style={{
            width: i === step ? 24 : 8, height: 8, borderRadius: 999,
            background: i === step ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 14%, transparent)',
            transition: 'all 280ms cubic-bezier(.2,.7,.2,1)',
          }} />
        ))}
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0 }}>
        {step === 0 && <WelcomeStep />}
        {step === 1 && <SkillsStep />}
        {step === 2 && <MapsStep />}
        {step === 3 && <BeginStep toTones={toTones} onPick={setToTones} startHsk={startHsk} onPickHsk={setStartHsk} />}
        {step === 4 && <SyncStep user={user} onSignIn={onSignIn} signingIn={signingIn} authError={authError} cloudSettled={cloudSettled} />}
      </div>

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
            : step === 3
              ? (toTones ? 'Continue to ear training' : 'Continue')
              : 'Continue'}
        </button>
        {step > 0 && (
          <button
            onClick={() => setStep(step - 1)}
            className="mn-callout"
            style={{ color: 'var(--mn-text-2)', alignSelf: 'center', padding: 8 }}
          >
            {t('Back')}
          </button>
        )}
      </div>
      </div>
    </div>
  );
}

function WelcomeStep() {
  return (
    <div style={{ textAlign: 'center' }}>
      <BrandMark animated size={104} style={{ margin: '0 auto 24px' }} />
      <div className="mn-result-in mn-display" style={{ '--mn-stagger': '620ms', marginBottom: 4, letterSpacing: '-0.02em' }}>Hanzi Samurai</div>
      <div className="mn-result-in mn-callout" style={{ '--mn-stagger': '700ms', color: 'var(--mn-text-3)', marginBottom: 14 }}>汉字侠</div>
      <div className="mn-result-in mn-body" style={{ '--mn-stagger': '780ms', color: 'var(--mn-text-2)', maxWidth: 320, margin: '0 auto', lineHeight: 1.5 }}>
        A calm, focused way to learn Chinese — words, characters, and sound, built around how memory actually works.
      </div>
      <div className="mn-result-in" style={{ '--mn-stagger': '900ms', marginTop: 26 }}>
        <RankLadderGlimpse />
      </div>
    </div>
  );
}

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
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center', marginBottom: 28, maxWidth: 320, margin: '0 auto 28px', lineHeight: 1.45 }}>
        Every meaning is practiced across senses — not crammed as a single flashcard.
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

function MapsStep() {
  return (
    <div className="mn-enter">
      <div className="mn-display" style={{ textAlign: 'center', marginBottom: 8 }}>Three maps</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center', marginBottom: 22, maxWidth: 340, margin: '0 auto 22px', lineHeight: 1.45 }}>
        Browse what you know — and mark what you already recognise — with one shared colour key.
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
        {MAP_CARDS.map((m) => (
          <div
            key={m.key}
            className="mn-card"
            style={{
              padding: '12px 14px',
              display: 'flex', gap: 12, alignItems: 'flex-start',
              border: `0.5px solid color-mix(in oklab, ${m.accent} 28%, transparent)`,
              background: `color-mix(in oklab, ${m.accent} 8%, var(--mn-surface))`,
            }}
          >
            <div className="mn-hanzi" style={{
              width: 40, height: 40, borderRadius: 10, flexShrink: 0,
              background: `color-mix(in oklab, ${m.accent} 18%, transparent)`,
              color: m.accent,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 20, fontWeight: 500,
            }}>{m.glyph}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--mn-text)' }}>{m.title}</div>
              <div className="mn-caption" style={{ marginTop: 3, lineHeight: 1.4, color: 'var(--mn-text-2)' }}>{m.body}</div>
            </div>
          </div>
        ))}
      </div>
      <div
        role="list"
        aria-label="Status colour key"
        style={{
          display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 14px',
          padding: '4px 2px',
        }}
      >
        {[
          { key: 'unseen', label: 'Not yet' },
          { key: 'exposed', label: 'Seen' },
          { key: 'learning', label: 'Learning' },
          { key: 'trained', label: 'Learned' },
        ].map(({ key, label }) => (
          <span key={key} role="listitem" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              aria-hidden="true"
              style={{
                width: 11, height: 11, borderRadius: 3, flex: '0 0 auto',
                background: key === 'unseen'
                  ? 'var(--mn-surface-2)'
                  : `color-mix(in oklab, ${INVENTORY_ACCENT[key]} 14%, var(--mn-surface))`,
                border: `1px solid color-mix(in oklab, ${INVENTORY_ACCENT[key]} ${key === 'unseen' ? 30 : 55}%, transparent)`,
              }}
            />
            <span className="mn-caption" style={{ fontSize: 11 }}>{label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function BeginStep({ toTones, onPick, startHsk, onPickHsk }) {
  return (
    <div className="mn-enter">
      <div className="mn-display" style={{ textAlign: 'center', marginBottom: 8 }}>Where to begin</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center', marginBottom: 24, maxWidth: 320, margin: '0 auto 24px', lineHeight: 1.45 }}>
        Choose the HSK band you want to work on. Earlier bands stay available to browse and review, but nothing is pre-marked as learned.
      </div>
      <div role="radiogroup" aria-label="Starting path" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {START_PATHS.map((p) => {
          const on = toTones === p.toTones;
          return (
            <button
              key={p.key}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(p.toTones)}
              className="mn-pressable"
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: 14,
                display: 'flex', gap: 12, alignItems: 'flex-start',
                cursor: 'pointer',
                background: on
                  ? 'var(--mn-selection-bg)'
                  : 'var(--mn-surface)',
                border: `1.5px solid ${on ? 'var(--mn-selection-border)' : `color-mix(in oklab, ${p.accent} 22%, transparent)`}`,
                boxShadow: 'none',
              }}
            >
              <div className="mn-hanzi" style={{
                width: 42, height: 42, borderRadius: 12, flexShrink: 0,
                background: `color-mix(in oklab, ${p.accent} 18%, transparent)`,
                color: p.accent,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20, fontWeight: 500,
              }}>{p.glyph}</div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 650, color: on ? 'var(--mn-tint)' : 'var(--mn-text)' }}>
                  {p.title}
                  {on && <span style={{ marginLeft: 6, fontSize: 12, opacity: 0.85 }}>✓</span>}
                </div>
                <div className="mn-caption" style={{ marginTop: 4, lineHeight: 1.4, color: 'var(--mn-text-2)' }}>
                  {p.body}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <div style={{ marginTop: 18 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 8 }}>Starting HSK focus</div>
        <div role="radiogroup" aria-label="Starting HSK focus" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {[1, 2, 3].map((level) => {
            const on = startHsk === level;
            return (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onPickHsk(level)}
                className="mn-pill mn-pressable"
                style={{
                  minHeight: 42, justifyContent: 'center', cursor: 'pointer',
                  color: on ? 'var(--mn-tint)' : 'var(--mn-text-2)',
                  background: on ? 'var(--mn-selection-bg)' : 'var(--mn-surface)',
                  border: `1px solid ${on ? 'var(--mn-selection-border)' : 'color-mix(in oklab, var(--mn-tint) 20%, transparent)'}`,
                  boxShadow: 'none',
                }}
              >HSK {level}</button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SyncStep({ user, onSignIn, signingIn, authError, cloudSettled = true }) {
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
          <div className="mn-caption" style={{ display: 'inline-flex' }}>
            <SyncStatus cloudSettled={cloudSettled} />
          </div>
          {trialActive && (
            <div className="mn-caption" style={{ color: 'var(--mn-tint)', lineHeight: 1.4 }}>
              Your {TRIAL_DAYS}-day free trial of Pro is active — everything&apos;s unlocked.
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
