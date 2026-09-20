import { useEffect, useState } from 'react';
import { loadGame, saveGame, defaultStats } from '../utils/saveLoad.js';
import { useViewport } from './useViewport.js';
import BrandMark from './BrandMark.jsx';
import { speak } from './audio.js';
import { useUiLanguage } from './useUiLanguage.js';
import { ensureHskLevels } from '../constants/vocabData.js';
// Removed: level/placement chooser for first-run — welcome-only onboarding
import { guestHasFirstStudy } from './firstRun.js';

// Welcome (a real word + six faces). Sign-in waits until Settings — we don't
// ask for an account before the first win. Continue finishes onboarding.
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

export default function Onboarding({ onDone }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const isPhone = useIsPhone(); // <720px

  // Preload HSK 1 word data — silent; study boot loads the rest as needed.
  useEffect(() => { ensureHskLevels([1]).catch(() => {}); }, []);

  const commitStartingFocus = (placement = null) => {
    const save = loadGame() || { srsMap: {}, stats: defaultStats(), hskLevels: null };
    const level = DEFAULT_HSK;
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
    try {
      commitStartingFocus(placement);
    } catch {
      // If saving fails, still proceed into first study.
    } finally {
      onDone?.();
    }
  };

  const advance = () => { finish(); };

  const cta = t('Continue');

  return (
    <div className="mn-enter" style={{
      position: 'absolute', inset: 0,
      display: 'flex', flexDirection: 'column',
      alignItems: isDesktop ? 'center' : 'stretch',
      justifyContent: isDesktop ? 'center' : 'stretch',
      background: 'var(--mn-bg)',
      padding: isPhone
        ? 'calc(env(safe-area-inset-top, 0px) + 24px) 24px calc(env(safe-area-inset-bottom, 0px) + 88px)'
        : 'calc(env(safe-area-inset-top, 0px) + 24px) 24px calc(env(safe-area-inset-bottom, 0px) + 24px)',
    }}>
      <div style={{
        width: '100%', maxWidth: isDesktop ? 480 : '100%',
        display: 'flex', flexDirection: 'column',
        minHeight: isDesktop ? 'min(640px, 92vh)' : '100%',
      }}>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 0, overflow: 'auto' }}>
          <WelcomeStep t={t} />
        </div>

        {!isPhone && (
          <div
            style={{
              display: 'flex', flexDirection: 'column', gap: 12,
              '--mn-stagger': '160ms',
              position: 'sticky', bottom: 0, zIndex: 2,
              background: 'var(--mn-bg)', paddingTop: 12, flexShrink: 0,
              pointerEvents: 'auto',
            }}
          >
            <button type="button" className="mn-cta" onClick={advance} style={{ pointerEvents: 'auto' }}>
              {cta}
            </button>
          </div>
        )}
      </div>
      {/* Fixed bottom Continue bar on phone, rendered outside scrolling/sticky trees */}
      {isPhone && <FixedContinueBar label={cta} onClick={advance} />}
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
      <div className="mn-result-in mn-display" style={{ '--mn-stagger': '0ms', marginBottom: 4, letterSpacing: '-0.02em' }}>DuōMiàn</div>
      <div className="mn-result-in mn-callout" style={{ '--mn-stagger': '40ms', color: 'var(--mn-text-3)', marginBottom: 10 }}>多面</div>
      <div className="mn-result-in mn-body" style={{ '--mn-stagger': '80ms', color: 'var(--mn-text-2)', maxWidth: 320, margin: '0 auto', lineHeight: 1.45 }}>
        {t('DuōMiàn means “many-sided”: every Chinese word has sides you learn to see, hear, and use.')}
      </div>
      <div
        className="mn-result-in"
        style={{
          '--mn-stagger': '120ms',
          marginTop: 20,
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        <button
          type="button"
          className={`mn-pressable${speaking ? ' mn-speaking' : ''}`}
          onClick={play}
          aria-label={`${t('Play pronunciation')}: ${FIRST_WORD.hanzi}`}
          style={{
            display: 'block',
            width: '100%',
            maxWidth: 280,
            margin: '0 auto',
            boxSizing: 'border-box',
            padding: '20px 18px 16px',
            borderRadius: 18,
            border: '0.5px solid color-mix(in oklab, var(--mn-tint) 28%, transparent)',
            background: 'color-mix(in oklab, var(--mn-tint) 8%, var(--mn-surface))',
            cursor: 'pointer',
            color: 'inherit',
            textAlign: 'center',
          }}
        >
          <div
            className={`mn-hanzi${speaking ? ' mn-speaking' : ''}`}
            style={{ fontSize: 64, lineHeight: 1, fontWeight: 400 }}
          >
            {FIRST_WORD.hanzi}
          </div>
          <div style={{ marginTop: 12, fontSize: 16, fontWeight: 600, letterSpacing: '0.01em' }}>
            {t('Reads “{pinyin}”', { pinyin: FIRST_WORD.pinyin })}
          </div>
          <div style={{ marginTop: 4, fontSize: 16, fontWeight: 600 }}>
            {t('Means “{english}”', { english: FIRST_WORD.english })}
          </div>
          <div className="mn-caption" style={{ marginTop: 12, color: 'var(--mn-text-3)' }}>
            {t('Tap to hear. The marks on the pinyin are the tone.')}
          </div>
        </button>
      </div>
      <FacesAndMemory />
    </div>
  );
}

// No second step — former chips and path choices removed for welcome-only flow.

function FacesAndMemory() {
  const { t } = useUiLanguage();
  return (
    <div
      className="mn-result-in"
      style={{ '--mn-stagger': '180ms', marginTop: 24 }}
      aria-label={'Every word has six faces: Recall, Reading, Listening, Production, Phonetics, Writing.'}
    >
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
        gap: '14px 12px',
        maxWidth: 360,
        margin: '0 auto',
      }}>
        {FACES.map((face) => (
          <div key={face.key} style={{ textAlign: 'center', minWidth: 0 }}>
            <div
              className="mn-hanzi"
              style={{
                width: 56, height: 56, margin: '0 auto',
                borderRadius: 16,
                background: `color-mix(in oklab, ${face.color} 18%, transparent)`,
                color: face.color,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 24, fontWeight: 500,
              }}
            >
              {face.glyph}
            </div>
            <div style={{
              marginTop: 6, fontSize: 12, fontWeight: 600, lineHeight: 1.25,
              color: 'var(--mn-text-2)',
            }}>
              {t(face.label)}
            </div>
          </div>
        ))}
      </div>
      <div className="mn-caption" style={{
        marginTop: 14, color: 'var(--mn-text-2)', lineHeight: 1.4,
        maxWidth: 360, marginLeft: 'auto', marginRight: 'auto',
        paddingBottom: 4,
      }}>
        A word isn’t learned until every face is in long-term memory.
      </div>
    </div>
  );
}

// Fixed bottom Continue bar kept inside the .mn-root tree so tokens apply.
function FixedContinueBar({ label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      // The entire bar is the hit target; tint fill, never disabled.
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 220, // safely above onboarding content
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: 44,
        padding: '14px 24px calc(env(safe-area-inset-bottom, 0px) + 12px)',
        background: 'var(--mn-tint)',
        color: '#ffffff',
        fontSize: 17,
        fontWeight: 600,
        letterSpacing: '-0.01em',
        border: 'none',
        borderRadius: 0,
        boxShadow: '0 -6px 22px color-mix(in oklab, var(--mn-text) 8%, transparent)',
        cursor: 'pointer',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {label}
    </button>
  );
}

// Local phone breakpoint hook for 720px — narrower than useViewport's desktop 900px.
function useIsPhone() {
  const query = '(max-width: 719px)';
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false // jsdom/SSR default to non-phone so desktop tests still see faces grid
  );
  const [isPhone, setIsPhone] = useState(get);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const onChange = (e) => setIsPhone(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, []);
  return isPhone;
}
