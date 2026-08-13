import { useEffect, useRef, useState } from 'react';
import { speak } from './audio.js';
import ChineseTargetLengthHint from './ChineseTargetLengthHint.jsx';
import DrillHeading from './DrillHeading.jsx';
import RevealBlock from './RevealBlock.jsx';

// Speech-recognition-backed Production card.
//
// Flow:
//   1. Show only the meaning (English).
//   2. User taps mic and speaks the Chinese word.
//   3. If SpeechRecognition is available (Chrome / Edge / Safari with
//      webkit prefix), we transcribe via zh-CN and compare. On match
//      we auto-grade as "good"; on mismatch we still show the answer
//      and let the user self-rate via the standard buttons (parent
//      keeps showing those when `revealed` is true).
//   4. If recognition is unavailable, the same UI works as a self-
//      paced speak-then-rate exercise.

const SR_CLASS =
  typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
const SR_SUPPORTED = !!SR_CLASS;

// Best-effort match for ASR auto-grade: strip whitespace and Chinese/ASCII
// punctuation, then accept exact match OR a longer utterance that contains the
// full target (learner said the word inside a short phrase).
// Do NOT accept the reverse (target contains transcript) — saying 好 for 你好
// or 学 for 学生 must NOT auto-grade as good (that was a real false-positive).
/** Example line is only useful if it is more than the headword plus punctuation. */
export function sampleAddsContext(sample, word) {
  const zh = String(sample?.zh || '').trim();
  if (!zh) return false;
  const strip = (s) => String(s || '').replace(/[\s。，、！？!?,.;:：；“”‘’"'…—\-]/g, '');
  return strip(zh) !== strip(word?.hanzi);
}

export function looseMatches(transcript, target) {
  if (!transcript || !target) return false;
  const clean = (s) => s.replace(/[\s。，、！？.,!?;:'"“”‘’\-]/g, '');
  const t = clean(transcript);
  const g = clean(target);
  if (!t || !g) return false;
  if (t === g) return true;
  // Transcript is longer and fully contains the target word.
  return t.length > g.length && t.includes(g);
}

export default function ProductionCard({ word, revealed, onAutoGrade, sample = null }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'heard' | 'error'
  const [transcript, setTranscript] = useState('');
  const [matched, setMatched] = useState(null); // boolean once we've evaluated
  const recRef = useRef(null);
  const autoGradedRef = useRef(false);
  const fakeTimerRef = useRef(null);
  const autoGradeTimerRef = useRef(null);

  // If the parent reveals (= user pressed Show answer), stop recognition AND cancel any
  // pending auto-grade. Revealing means the learner is about to self-rate (or already is);
  // letting the 800 ms auto-grade timer fire too would grade the same card twice — SM-2
  // advances two reps and the parent's setIdx skips the next card. Cancel it here so a
  // manual grade always wins the race.
  useEffect(() => {
    if (revealed) {
      stopRecognition();
      clearTimeout(autoGradeTimerRef.current);
      autoGradeTimerRef.current = null;
    }
  }, [revealed]);

  function stopRecognition() {
    try { recRef.current?.stop(); } catch {}
    recRef.current = null;
  }

  function start() {
    if (!SR_SUPPORTED || autoGradedRef.current) {
      setStatus('listening'); // fake state so the UI reflects intent even without SR
      fakeTimerRef.current = setTimeout(() => setStatus('idle'), 1500);
      return;
    }
    try {
      const rec = new SR_CLASS();
      rec.lang = 'zh-CN';
      rec.interimResults = false;
      rec.maxAlternatives = 3;
      rec.continuous = false;
      rec.onresult = (e) => {
        let any = '';
        for (let i = 0; i < e.results.length; i++) {
          const r = e.results[i];
          for (let j = 0; j < r.length; j++) {
            any = any || r[j].transcript;
          }
        }
        setTranscript(any);
        const ok = looseMatches(any, word.hanzi);
        setMatched(ok);
        setStatus('heard');
        if (ok && !autoGradedRef.current) {
          autoGradedRef.current = true;
          // Brief celebratory pause, then auto-grade good. Store the id so reveal /
          // unmount can cancel it — otherwise a manual grade landing inside the 800 ms
          // window lets this fire too and the card gets graded twice.
          autoGradeTimerRef.current = setTimeout(() => onAutoGrade?.('good'), 800);
        }
      };
      rec.onerror = () => { setStatus('error'); };
      // Functional updater only — the bare `status` closure here is the one
      // captured when the handler was created and goes stale, leaving the card
      // stuck on "Listening…" after recognition ends.
      rec.onend = () => setStatus(s => (s === 'listening' ? 'idle' : s));
      recRef.current = rec;
      setStatus('listening');
      setTranscript('');
      setMatched(null);
      rec.start();
    } catch {
      setStatus('error');
    }
  }

  useEffect(() => () => {
    stopRecognition();
    clearTimeout(fakeTimerRef.current);
    clearTimeout(autoGradeTimerRef.current);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Say it out loud" color="var(--mn-skill-production)"
        note="Say this word in Chinese" />

      {/* Prompt: the English meaning is what's shown, the user has to produce the Chinese */}
      <div style={{ textAlign: 'center', padding: '4px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="mn-title-2">{word.english}</div>
        <ChineseTargetLengthHint hanzi={word.hanzi} />
      </div>

      {/* Mic button */}
      <button
        onClick={start}
        aria-label={status === 'listening' ? 'Listening' : 'Tap to speak'}
        disabled={status === 'listening'}
        style={{
          width: 108, height: 108, borderRadius: '50%',
          background: status === 'listening'
            ? 'color-mix(in oklab, var(--mn-skill-production) 28%, transparent)'
            : 'color-mix(in oklab, var(--mn-skill-production) 14%, transparent)',
          color: 'var(--mn-skill-production)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative',
          transition: 'transform 160ms ease, background 200ms ease',
        }}
        onPointerDown={e => { if (status !== 'listening') e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <MicGlyph size={42} />
        {status === 'listening' && (
          <span style={{
            position: 'absolute', inset: -6, borderRadius: '50%',
            border: '2px solid var(--mn-skill-production)',
            opacity: 0.6,
            animation: 'mn-pulse 1.4s ease-out infinite',
          }} />
        )}
      </button>

      {/* Status / transcript feedback */}
      {status === 'listening' && (
        <div className="mn-caption" style={{ color: 'var(--mn-skill-production)' }}>Listening…</div>
      )}
      {status === 'heard' && (
        <div style={{
          marginTop: 4, padding: '10px 14px', borderRadius: 12,
          background: matched
            ? 'color-mix(in oklab, var(--mn-success) 14%, transparent)'
            : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
          color: matched ? 'var(--mn-success)' : 'var(--mn-text)',
          textAlign: 'center',
        }}>
          <div className="mn-caption" style={{ marginBottom: 2 }}>You said</div>
          <div className="mn-hanzi" style={{ fontSize: 22 }}>{transcript || '—'}</div>
          {matched && (
            <div style={{ fontSize: 13, marginTop: 4, fontWeight: 600 }}>Great!</div>
          )}
        </div>
      )}
      {!SR_SUPPORTED && status === 'idle' && (
        <div className="mn-caption" style={{ textAlign: 'center', maxWidth: 260 }}>
          Mic recognition isn't available in this browser — tap above to practice, then rate yourself.
        </div>
      )}

      {/* Reveal — parent CTA sets revealed; height expands as a continuum. */}
      <RevealBlock show={revealed}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 4 }}>
          <button
            onClick={() => speak(word.hanzi)}
            className="mn-hanzi"
            style={{ fontSize: 56, fontWeight: 300, lineHeight: 1, background: 'transparent' }}
          >
            {word.hanzi}
          </button>
          <button
            onClick={() => speak(word.hanzi)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
              color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500 }}
            className="mn-mono"
          >
            <SpeakerGlyph />
            {word.pinyin}
          </button>
          {sampleAddsContext(sample, word) && (
            <div className="mn-caption" style={{ marginTop: 8, color: 'var(--mn-text-2)', textAlign: 'center' }}>
              {sample.zh}
            </div>
          )}
        </div>
      </RevealBlock>
    </div>
  );
}

function MicGlyph({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <rect x="9" y="3" width="6" height="12" rx="3" fill="currentColor" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function SpeakerGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
