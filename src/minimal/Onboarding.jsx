import { useEffect, useState } from 'react';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { useViewport } from './useViewport.js';
import BrandMark from './BrandMark.jsx';
import { speak } from './audio.js';
import { useUiLanguage } from './useUiLanguage.js';
import { ensureHskLevels } from '../constants/vocabData.js';
import { isHskLevelLocked } from './plan.js';
import PlacementCheck from './PlacementCheck.jsx';
import { guestHasFirstStudy } from './firstRun.js';

// Welcome (a real word + six faces) · Choose a start. HSK 1 is silent. Sign-in
// waits until Settings — we don't ask for an account before the first win.
const LAST_STEP = 1;
const DEFAULT_HSK = 1;

const FIRST_WORD = {
  hanzi: '你',
  pinyin: 'nǐ',
  english: 'you',
};

// Landing cube faces (public/duomian-landing.html). Felt, not a syllabus.
const FACES = [
  { key: 'recall',     glyph: '意', label: 'Recall',     color: 'var(--mn-skill-recall)' },
  { key: 'reading',    glyph: '读', label: 'Reading',    color: 'var(--mn-skill-reading)' },
  { key: 'listening',  glyph: '听', label: 'Listening',  color: 'var(--mn-skill-listening)' },
  { key: 'production', glyph: '说', label: 'Production', color: 'var(--mn-skill-production)' },
  { key: 'phonetics',  glyph: '声', label: 'Phonetics',  color: 'var(--mn-skill-phonetics)' },
  { key: 'writing',    glyph: '写', label: 'Writing',    color: 'var(--mn-skill-writing)' },
];

const START_PATHS = [
  {
    key: 'study',
    glyph: '学',
    title: 'Start with a word',
    body: 'Meet a few everyday meanings. One button, a short sitting, then you’re done.',
    accent: 'var(--mn-tint)',
    toTones: false,
  },
  {
    key: 'ear',
    glyph: '耳',
    title: 'Start with tones',
    body: 'Hear the four tones apart first — no vocabulary required. Words come after.',
    accent: 'var(--mn-skill-phonetics)',
    toTones: true,
  },
];

export default function Onboarding({ onDone, onDoneToTones }) {
  const { t } = useUiLanguage();
  const [step, setStep] = useState(0);
  const [toTones, setToTones] = useState(false);
  const [focusLevel, setFocusLevel] = useState(DEFAULT_HSK);
  const [knowSome, setKnowSome] = useState(false);
  const [placing, setPlacing] = useState(false);
  const { isDesktop } = useViewport();

  useEffect(() => {
    if (knowSome && focusLevel > 1) {
      ensureHskLevels([1, 2, focusLevel === 3 ? 3 : 2]).catch(() => {});
    }
  }, [knowSome, focusLevel]);

  const commitStartingFocus = (placement = null) => {
    const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
    const level = knowSome ? focusLevel : DEFAULT_HSK;
    // replaceSrsMap is only legal for a true empty guest. A returning learner
    // who somehow lands here must not have their map wiped.
    const srsEmpty = !guestHasFirstStudy(save);
    const levels = srsEmpty
      ? [level]
      : (Array.isArray(save.hskLevels) && save.hskLevels.length ? save.hskLevels : [level]);
    saveGame(srsEmpty ? {} : (save.srsMap || {}), save.stats, levels, {
      hskFocusLevel: srsEmpty ? level : (save.hskFocusLevel || level),
      hskFocusSetAt: srsEmpty ? Date.now() : save.hskFocusSetAt,
      ...(srsEmpty ? { replaceSrsMap: true } : {}),
      ...(placement ? { placement } : {}),
    });
  };

  const finish = (placement = null) => {
    commitStartingFocus(placement);
    if (toTones && onDoneToTones) onDoneToTones();
    else onDone?.();
  };

  const advance = () => {
    if (step < LAST_STEP) {
      setStep(step + 1);
      return;
    }
    if (knowSome && focusLevel > 1 && !placing) {
      setPlacing(true);
      return;
    }
    finish();
  };

  const stepCount = LAST_STEP + 1 + (placing ? 1 : 0);
  const cta = step === 0
    ? t('Continue')
    : placing
      ? null
      : (toTones ? t('Warm up the ear') : t('Meet your first word'));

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
          {step === 0 && <WelcomeStep t={t} />}
          {step === 1 && !placing && (
            <BeginStep
              toTones={toTones}
              onPick={setToTones}
              knowSome={knowSome}
              focusLevel={focusLevel}
              onKnowSome={setKnowSome}
              onFocusLevel={setFocusLevel}
              t={t}
            />
          )}
          {placing && (
            <PlacementCheck
              focusLevel={focusLevel}
              onDone={(record) => finish(record)}
            />
          )}
        </div>

        <div
          key={step === 0 ? 'foot-welcome' : 'foot'}
          className={step === 0 ? 'mn-result-in' : undefined}
          style={{ display: 'flex', flexDirection: 'column', gap: 12, ...(step === 0 ? { '--mn-stagger': '1020ms' } : null) }}
        >
          {cta && (
            <button className="mn-cta" onClick={advance}>
              {cta}
            </button>
          )}
          {step > 0 && (
            <button
              onClick={() => {
                if (placing) { setPlacing(false); return; }
                setStep(step - 1);
              }}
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

function WelcomeStep({ t }) {
  const [speaking, setSpeaking] = useState(false);
  const play = () => {
    setSpeaking(true);
    Promise.resolve(speak(FIRST_WORD.hanzi, { wait: true }))
      .catch(() => {})
      .finally(() => setSpeaking(false));
  };

  return (
    <div style={{ textAlign: 'center' }}>
      <BrandMark animated size={88} style={{ margin: '0 auto 16px' }} />
      <div className="mn-result-in mn-display" style={{ '--mn-stagger': '620ms', marginBottom: 4, letterSpacing: '-0.02em' }}>DuōMiàn</div>
      <div className="mn-result-in mn-callout" style={{ '--mn-stagger': '700ms', color: 'var(--mn-text-3)', marginBottom: 10 }}>多面</div>
      <div className="mn-result-in mn-body" style={{ '--mn-stagger': '780ms', color: 'var(--mn-text-2)', maxWidth: 320, margin: '0 auto', lineHeight: 1.45 }}>
        {t('DuōMiàn means “many-sided”: every Chinese word has sides you learn to see, hear, and use.')}
      </div>
      <div className="mn-result-in" style={{ '--mn-stagger': '900ms', marginTop: 20 }}>
        <button
          type="button"
          className={`mn-pressable${speaking ? ' mn-speaking' : ''}`}
          onClick={play}
          aria-label={`${t('Play pronunciation')}: ${FIRST_WORD.hanzi}`}
          style={{
            width: '100%', maxWidth: 280, margin: '0 auto',
            padding: '18px 16px 16px',
            borderRadius: 18,
            border: '0.5px solid color-mix(in oklab, var(--mn-tint) 28%, transparent)',
            background: 'color-mix(in oklab, var(--mn-tint) 8%, var(--mn-surface))',
            cursor: 'pointer',
            color: 'inherit',
          }}
        >
          <div
            className={`mn-hanzi${speaking ? ' mn-speaking' : ''}`}
            style={{ fontSize: 64, lineHeight: 1, fontWeight: 400 }}
          >
            {FIRST_WORD.hanzi}
          </div>
          <div style={{ marginTop: 8, fontSize: 18, fontWeight: 650, letterSpacing: '0.02em' }}>
            {FIRST_WORD.pinyin}
          </div>
          <div className="mn-caption" style={{ marginTop: 2, fontSize: 14 }}>
            {FIRST_WORD.english}
          </div>
          <div className="mn-caption" style={{ marginTop: 10, color: 'var(--mn-text-3)' }}>
            {t('Tap to hear. The marks on the pinyin are the tone.')}
          </div>
        </button>
      </div>
      <div
        className="mn-result-in"
        style={{ '--mn-stagger': '1020ms', marginTop: 22 }}
        aria-label={t('Every word has six faces: Recall, Reading, Listening, Production, Phonetics, Writing.')}
      >
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 1fr)',
          gap: 6,
          maxWidth: 320,
          margin: '0 auto',
        }}>
          {FACES.map((face) => (
            <div key={face.key} style={{ textAlign: 'center', minWidth: 0 }}>
              <div
                className="mn-hanzi"
                style={{
                  width: 40, height: 40, margin: '0 auto',
                  borderRadius: 12,
                  background: `color-mix(in oklab, ${face.color} 18%, transparent)`,
                  color: face.color,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 18, fontWeight: 500,
                }}
              >
                {face.glyph}
              </div>
              <div className="mn-caption" style={{
                marginTop: 4, fontSize: 10, lineHeight: 1.2,
                color: 'var(--mn-text-3)',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              }}>
                {t(face.label)}
              </div>
            </div>
          ))}
        </div>
        <div className="mn-caption" style={{
          marginTop: 12, color: 'var(--mn-text-2)', lineHeight: 1.4,
          maxWidth: 300, marginLeft: 'auto', marginRight: 'auto',
        }}>
          {t('A word isn’t learned until every face is in long-term memory.')}
        </div>
      </div>
    </div>
  );
}

function BeginStep({ toTones, onPick, knowSome, focusLevel, onKnowSome, onFocusLevel, t }) {
  const canHigher = !isHskLevelLocked(2);
  return (
    <div className="mn-enter">
      <div className="mn-display" style={{ textAlign: 'center', marginBottom: 8 }}>{t('Where to begin')}</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center', marginBottom: 24, maxWidth: 320, margin: '0 auto 24px', lineHeight: 1.45 }}>
        {t('One short sitting. You can switch later.')}
      </div>
      {canHigher && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          <div role="radiogroup" aria-label={t('Starting level')} style={{ display: 'flex', gap: 8 }}>
            <LevelChip
              on={!knowSome}
              label={t('New to Chinese')}
              onClick={() => { onKnowSome(false); onFocusLevel(1); }}
            />
            <LevelChip
              on={knowSome}
              label={t('I know some')}
              onClick={() => { onKnowSome(true); onFocusLevel(focusLevel > 1 ? focusLevel : 2); }}
            />
          </div>
          {knowSome && (
            <div role="radiogroup" aria-label={t('HSK focus')} style={{ display: 'flex', gap: 8 }}>
              <LevelChip on={focusLevel === 2} label={t('HSK 2')} onClick={() => onFocusLevel(2)} />
              {!isHskLevelLocked(3) && (
                <LevelChip on={focusLevel === 3} label={t('HSK 3')} onClick={() => onFocusLevel(3)} />
              )}
            </div>
          )}
          {knowSome && (
            <div className="mn-caption" style={{ color: 'var(--mn-text-3)', lineHeight: 1.4 }}>
              {t('A 12-word check aims the word list. Drills still unlock as you study.')}
            </div>
          )}
        </div>
      )}
      <div role="radiogroup" aria-label={t('Starting path')} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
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
                  {t(p.title)}
                  {on && <span style={{ marginLeft: 6, fontSize: 12, opacity: 0.85 }}>✓</span>}
                </div>
                <div className="mn-caption" style={{ marginTop: 4, lineHeight: 1.4, color: 'var(--mn-text-2)' }}>
                  {t(p.body)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LevelChip({ on, label, onClick }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className="mn-pressable"
      style={{
        flex: 1,
        padding: '10px 12px',
        borderRadius: 12,
        fontSize: 14,
        fontWeight: 650,
        cursor: 'pointer',
        background: on ? 'var(--mn-selection-bg)' : 'var(--mn-surface)',
        border: `1.5px solid ${on ? 'var(--mn-selection-border)' : 'color-mix(in oklab, var(--mn-text) 12%, transparent)'}`,
        color: on ? 'var(--mn-tint)' : 'var(--mn-text)',
      }}
    >
      {label}
    </button>
  );
}
