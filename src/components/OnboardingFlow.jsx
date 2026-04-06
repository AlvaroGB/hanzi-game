import { useState } from 'react';
import hskVocab from '../hsk-vocabulary.json';
import { newMultiSrsEntry } from '../utils/srs.js';

// ── Onboarding content ────────────────────────────────────────────────────────

const FIRST_WORDS = [
  { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello' },
  { hanzi: '谢谢', pinyin: 'xièxie', english: 'thank you' },
  { hanzi: '是',   pinyin: 'shì',    english: 'to be' },
  { hanzi: '我',   pinyin: 'wǒ',     english: 'I / me' },
  { hanzi: '好',   pinyin: 'hǎo',    english: 'good' },
];

const TONES = [
  { syllable: 'mā', tone: '1st — flat',    hanzi: '妈', meaning: 'mother'     },
  { syllable: 'má', tone: '2nd — rising',  hanzi: '麻', meaning: 'hemp / numb' },
  { syllable: 'mǎ', tone: '3rd — dipping', hanzi: '马', meaning: 'horse'       },
  { syllable: 'mà', tone: '4th — falling', hanzi: '骂', meaning: 'to scold'    },
];

// ── Sub-screens ───────────────────────────────────────────────────────────────

function Screen1() {
  return (
    <div style={styles.screen}>
      <div style={styles.hanziBig}>你好</div>
      <p style={styles.tagline}>This means "hello".</p>
      <p style={{ ...styles.body, marginTop: 8 }}>You just read Chinese.</p>
    </div>
  );
}

function Screen2() {
  return (
    <div style={styles.screen}>
      <p style={styles.label}>Each character has a pronunciation</p>
      <p style={{ ...styles.label, marginBottom: 24, color: '#9a8a6a' }}>
        written in the Latin alphabet — called <span style={{ color: '#c9a227', fontStyle: 'italic' }}>pinyin</span>.
      </p>
      <div style={{ position: 'relative', display: 'inline-block' }}>
        <div style={styles.pinyin}>nǐ</div>
        <div style={styles.hanziMedium}>你</div>
      </div>
      <p style={{ ...styles.body, marginTop: 32 }}>
        The little marks over letters show the <span style={{ color: '#c9a227' }}>tone</span> — which you'll see on the next screen.
      </p>
    </div>
  );
}

function Screen3() {
  return (
    <div style={styles.screen}>
      <p style={styles.label}>Chinese uses tones.</p>
      <p style={{ ...styles.body, marginBottom: 28, color: '#9a8a6a' }}>
        Same sound, different pitch = different word.
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, width: '100%', maxWidth: 320 }}>
        {TONES.map((t, i) => (
          <div key={i} style={styles.toneCard}>
            <div style={styles.toneSyllable}>{t.syllable}</div>
            <div style={styles.toneHanzi}>{t.hanzi}</div>
            <div style={styles.toneMeaning}>{t.meaning}</div>
            <div style={styles.toneDesc}>{t.tone}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Screen4({ cardIdx, setCardIdx, onTouchStart, onTouchEnd }) {
  return (
    <div style={styles.screen}>
      <p style={styles.label}>These are your first 5 words.</p>

      {/* Card */}
      <div
        style={styles.wordCard}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <div style={styles.wordHanzi}>{FIRST_WORDS[cardIdx].hanzi}</div>
        <div style={styles.wordPinyin}>{FIRST_WORDS[cardIdx].pinyin}</div>
        <div style={styles.wordEnglish}>{FIRST_WORDS[cardIdx].english}</div>
      </div>

      {/* Dot indicators */}
      <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
        {FIRST_WORDS.map((_, i) => (
          <button
            key={i}
            onClick={() => setCardIdx(i)}
            style={{
              width: 8, height: 8, borderRadius: '50%', border: 'none', padding: 0, cursor: 'pointer',
              background: i === cardIdx ? '#c9a227' : 'rgba(201,162,39,0.25)',
              transition: 'background 0.2s',
            }}
          />
        ))}
      </div>

      {/* Prev / Next arrows */}
      <div style={{ display: 'flex', gap: 16, marginTop: 16 }}>
        <button
          onClick={() => setCardIdx(i => Math.max(i - 1, 0))}
          disabled={cardIdx === 0}
          style={{ ...styles.arrowBtn, opacity: cardIdx === 0 ? 0.3 : 1 }}
        >←</button>
        <button
          onClick={() => setCardIdx(i => Math.min(i + 1, FIRST_WORDS.length - 1))}
          disabled={cardIdx === FIRST_WORDS.length - 1}
          style={{ ...styles.arrowBtn, opacity: cardIdx === FIRST_WORDS.length - 1 ? 0.3 : 1 }}
        >→</button>
      </div>
    </div>
  );
}

function Screen5({ onStart }) {
  return (
    <div style={styles.screen}>
      <div style={{ fontSize: 52, marginBottom: 12, color: '#c9a227', fontFamily: "'Zhi Mang Xing', cursive", letterSpacing: '0.05em', textShadow: '0 0 24px rgba(201,162,39,0.5)' }}>
        汉字侠
      </div>
      <p style={{ ...styles.tagline, marginBottom: 8 }}>You're ready to start.</p>
      <p style={{ ...styles.body, color: '#6a5a3a', marginBottom: 40 }}>
        Your first 15 words are loaded. Fight your way to fluency.
      </p>
      <button onClick={onStart} style={styles.ctaBtn}>
        <span style={{ fontSize: 20, marginRight: 10 }}>开始</span>
        <span style={{ fontSize: 15, opacity: 0.85 }}>Start</span>
      </button>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function OnboardingFlow({ onComplete, srsMap = {} }) {
  const [step, setStep] = useState(1);
  const [cardIdx, setCardIdx] = useState(0);
  const [touchStart, setTouchStart] = useState(null);

  const handleComplete = () => {
    try { localStorage.setItem('hanzi_onboarded', 'true'); } catch {}
    try { localStorage.setItem('hanzi_seen_intro', '1'); } catch {}
    // Seed 15 HSK1 words not yet in srsMap
    const hsk1 = hskVocab.filter(w => w.hsk === 1 && !srsMap[w.id]);
    const seeded = { ...srsMap };
    hsk1.slice(0, 15).forEach(w => {
      const entry = newMultiSrsEntry();
      entry.lastSeen = Date.now();
      seeded[w.id] = entry;
    });
    onComplete(seeded);
  };

  const handleTouchStart = (e) => setTouchStart(e.touches[0].clientX);
  const handleTouchEnd = (e) => {
    if (touchStart === null) return;
    const delta = touchStart - e.changedTouches[0].clientX;
    if (Math.abs(delta) > 50) {
      if (delta > 0) setCardIdx(i => Math.min(i + 1, FIRST_WORDS.length - 1));
      else           setCardIdx(i => Math.max(i - 1, 0));
    }
    setTouchStart(null);
  };

  return (
    <div style={styles.overlay}>
      {/* Step dots */}
      <div style={styles.stepDots}>
        {[1, 2, 3, 4, 5].map(n => (
          <div key={n} style={{
            width: 7, height: 7, borderRadius: '50%',
            background: n === step ? '#c9a227' : 'rgba(201,162,39,0.22)',
            transition: 'background 0.3s',
          }} />
        ))}
      </div>

      {/* Screen */}
      <div style={styles.screenWrap}>
        {step === 1 && <Screen1 />}
        {step === 2 && <Screen2 />}
        {step === 3 && <Screen3 />}
        {step === 4 && (
          <Screen4
            cardIdx={cardIdx}
            setCardIdx={setCardIdx}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          />
        )}
        {step === 5 && <Screen5 onStart={handleComplete} />}
      </div>

      {/* Navigation (hidden on Screen 5 — CTA lives inside the screen) */}
      {step < 5 && (
        <div style={styles.navRow}>
          {step > 1 ? (
            <button onClick={() => setStep(s => s - 1)} style={styles.backBtn}>
              ← Back
            </button>
          ) : (
            <div style={{ width: 72 }} />
          )}
          <button onClick={() => setStep(s => s + 1)} style={styles.nextBtn}>
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = {
  overlay: {
    position: 'fixed',
    inset: 0,
    zIndex: 300,
    background: 'linear-gradient(160deg, #1a0e08 0%, #0d0a0e 100%)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'flex-start',
    overflowY: 'auto',
    WebkitOverflowScrolling: 'touch',
    paddingTop: 'calc(20px + env(safe-area-inset-top, 0px))',
    paddingBottom: 'calc(48px + env(safe-area-inset-bottom, 0px))',
    animation: 'fadeIn 0.5s ease-out',
    userSelect: 'none',
  },
  stepDots: {
    display: 'flex',
    gap: 8,
    paddingTop: 4,
    flexShrink: 0,
  },
  screenWrap: {
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    padding: '16px 24px',
    maxWidth: 480,
  },
  screen: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    textAlign: 'center',
    width: '100%',
    animation: 'fadeInUp 0.35s ease-out',
  },
  navRow: {
    display: 'flex',
    gap: 12,
    alignItems: 'center',
    flexShrink: 0,
    marginTop: 8,
  },

  // Typography
  hanziBig: {
    fontSize: 'clamp(72px, 20vw, 108px)',
    lineHeight: 1.1,
    color: '#e8c868',
    fontFamily: "'Noto Sans SC', 'Noto Serif SC', sans-serif",
    textShadow: '0 0 40px rgba(232,200,104,0.35)',
    marginBottom: 24,
  },
  hanziMedium: {
    fontSize: 'clamp(60px, 16vw, 84px)',
    lineHeight: 1,
    color: '#e8c868',
    fontFamily: "'Noto Sans SC', 'Noto Serif SC', sans-serif",
    textShadow: '0 0 30px rgba(232,200,104,0.3)',
  },
  pinyin: {
    fontSize: 22,
    color: '#c9a227',
    fontStyle: 'italic',
    letterSpacing: '0.05em',
    marginBottom: 6,
    fontFamily: 'serif',
  },
  tagline: {
    fontSize: 22,
    color: '#d4c4a0',
    letterSpacing: '0.02em',
    margin: 0,
    fontFamily: "'Cinzel', Georgia, serif",
  },
  body: {
    fontSize: 15,
    color: '#8a7a6a',
    lineHeight: 1.6,
    maxWidth: 320,
    margin: '0 auto',
  },
  label: {
    fontSize: 13,
    color: '#b0a080',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
    marginBottom: 4,
  },

  // Tone cards
  toneCard: {
    background: 'rgba(255,255,255,0.03)',
    border: '1px solid rgba(201,162,39,0.15)',
    borderRadius: 10,
    padding: '14px 10px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 4,
  },
  toneSyllable: {
    fontSize: 26,
    color: '#e8c868',
    fontFamily: 'serif',
    letterSpacing: '0.04em',
    lineHeight: 1,
  },
  toneHanzi: {
    fontSize: 20,
    color: '#d4c4a0',
    fontFamily: "'Noto Sans SC', sans-serif",
  },
  toneMeaning: {
    fontSize: 11,
    color: '#8a7a6a',
    lineHeight: 1.3,
  },
  toneDesc: {
    fontSize: 9,
    color: '#5a4a3a',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
    marginTop: 2,
  },

  // Word carousel card
  wordCard: {
    width: '100%',
    maxWidth: 300,
    background: 'linear-gradient(160deg, rgba(42,28,20,0.9) 0%, rgba(28,20,14,0.95) 100%)',
    border: '1px solid rgba(201,162,39,0.25)',
    borderRadius: 16,
    padding: '32px 24px 28px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 10,
    marginTop: 20,
    boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
    touchAction: 'pan-y',
  },
  wordHanzi: {
    fontSize: 'clamp(52px, 14vw, 72px)',
    color: '#e8c868',
    fontFamily: "'Noto Sans SC', 'Noto Serif SC', sans-serif",
    lineHeight: 1,
    textShadow: '0 0 24px rgba(232,200,104,0.3)',
  },
  wordPinyin: {
    fontSize: 20,
    color: '#c9a227',
    fontFamily: 'serif',
    fontStyle: 'italic',
    letterSpacing: '0.04em',
  },
  wordEnglish: {
    fontSize: 15,
    color: '#8a7a6a',
    letterSpacing: '0.02em',
  },

  // Carousel arrows
  arrowBtn: {
    background: 'rgba(201,162,39,0.08)',
    border: '1px solid rgba(201,162,39,0.2)',
    borderRadius: 8,
    color: '#c9a227',
    fontSize: 18,
    width: 40,
    height: 40,
    cursor: 'pointer',
    transition: 'background 0.15s',
  },

  // Navigation buttons
  nextBtn: {
    background: 'rgba(201,162,39,0.12)',
    border: '1px solid rgba(201,162,39,0.35)',
    borderRadius: 10,
    color: '#c9a227',
    fontSize: 14,
    padding: '10px 24px',
    cursor: 'pointer',
    letterSpacing: '0.04em',
    minWidth: 100,
    transition: 'background 0.15s',
  },
  backBtn: {
    background: 'transparent',
    border: '1px solid rgba(90,74,58,0.4)',
    borderRadius: 10,
    color: '#5a4a3a',
    fontSize: 13,
    padding: '10px 18px',
    cursor: 'pointer',
    letterSpacing: '0.04em',
    minWidth: 72,
  },
  ctaBtn: {
    background: 'linear-gradient(135deg, rgba(201,162,39,0.18) 0%, rgba(201,162,39,0.1) 100%)',
    border: '1px solid rgba(201,162,39,0.5)',
    borderRadius: 14,
    color: '#e8c868',
    fontSize: 18,
    padding: '16px 40px',
    cursor: 'pointer',
    letterSpacing: '0.06em',
    display: 'flex',
    alignItems: 'center',
    gap: 4,
    boxShadow: '0 0 24px rgba(201,162,39,0.15)',
    fontFamily: "'Cinzel', Georgia, serif",
    transition: 'box-shadow 0.2s',
  },
};
