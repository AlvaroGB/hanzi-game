import { useEffect, useRef, useState } from 'react';
import { speak } from './audio.js';
import ChineseTargetLengthHint from './ChineseTargetLengthHint.jsx';
import DrillHeading from './DrillHeading.jsx';
import RevealBlock from './RevealBlock.jsx';
import { useUiLanguage } from './useUiLanguage.js';
import { TypedPinyinBox, TypedPinyinVerdict } from './TypedPinyin.jsx';
import { ContinueButton } from './Study.jsx';
import SampleSentence from './SampleSentence.jsx';
import { useAdvanceOnKey } from './drillCards.jsx';
import {
  MIC_UNAVAILABLE,
  speechRecognitionCtor,
  startMicSession,
} from './micSession.js';

// Speech-recognition-backed Production card.
//
// Flow:
//   1. Show only the meaning (English).
//   2. User taps mic and speaks the Chinese word.
//   3. If SpeechRecognition is available (Chrome / Edge / Android Chrome,
//      Safari via the webkit prefix), we transcribe via zh-CN and compare.
//      On match we auto-grade as "good"; on mismatch we still show the
//      answer and let the user self-rate via the standard buttons (parent
//      keeps showing those when `revealed` is true).
//   4. Tap starts listening; tap again stops. The engine is restarted if
//      it ends before any speech (Chrome pause, Safari onend). Brave's
//      `network` error, a missing mic, or a blocked permission show a
//      message. Firefox has no API — the message is shown immediately
//      and the learner rates themselves. No paid speech-to-text.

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

export default function ProductionCard({ word, revealed, onAutoGrade, sample = null, onTypedGraded = null, onTypedDone = null }) {
  const { t } = useUiLanguage();
  // No speech recognition (Firefox, Brave's network error, blocked mic): offer
  // the same optional typed-pinyin box as "Say X in Chinese".
  const [typed, setTyped] = useState(null);
  const finishTyped = () => { if (typed) onTypedDone?.(typed.grade); };
  useAdvanceOnKey(!!typed, finishTyped);
  const [status, setStatus] = useState('idle'); // 'idle' | 'listening' | 'heard' | 'error'
  const [transcript, setTranscript] = useState('');
  const [matched, setMatched] = useState(null); // boolean once we've evaluated
  const [message, setMessage] = useState('');
  const sessionRef = useRef(null);
  const listeningRef = useRef(false);
  const mountedRef = useRef(true);
  const autoGradedRef = useRef(false);
  const autoGradeTimerRef = useRef(null);
  const supported = !!speechRecognitionCtor();

  function stopRecognition() {
    listeningRef.current = false;
    sessionRef.current?.stop();
    sessionRef.current = null;
  }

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

  function begin() {
    if (autoGradedRef.current) return;
    if (!speechRecognitionCtor()) {
      setMessage(MIC_UNAVAILABLE);
      setStatus('error');
      return;
    }
    sessionRef.current?.stop();
    setTranscript('');
    setMatched(null);
    setMessage('');
    sessionRef.current = startMicSession({
      onListening: (on) => {
        listeningRef.current = on;
        if (!mountedRef.current || !on) return;
        setStatus('listening');
        setMessage('');
      },
      onTranscript: (parsed) => {
        if (!mountedRef.current) return;
        const pieces = parsed.alternatives.length ? parsed.alternatives : [parsed.text];
        const ok = pieces.some((piece) => looseMatches(piece, word.hanzi));
        setTranscript(parsed.text);
        setMatched(ok);
        // Interim text means they have started speaking — keep the mic open
        // until a final utterance so a mid-word pause doesn't grade early.
        if (!parsed.isFinal) return;
        setStatus('heard');
        if (ok && !autoGradedRef.current) {
          autoGradedRef.current = true;
          // Brief celebratory pause, then auto-grade good. Store the id so reveal /
          // unmount can cancel it — otherwise a manual grade landing inside the 800 ms
          // window lets this fire too and the card gets graded twice.
          autoGradeTimerRef.current = setTimeout(() => onAutoGrade?.('good'), 800);
        }
        sessionRef.current?.stop('speech');
      },
      onMessage: (msg) => {
        if (!mountedRef.current) return;
        setMessage(msg);
        setStatus('error');
      },
      onEnd: ({ reason }) => {
        listeningRef.current = false;
        if (!mountedRef.current) return;
        if (reason === 'error' || reason === 'unavailable') {
          setStatus('error');
          return;
        }
        if (reason === 'speech') {
          setStatus((s) => (s === 'error' ? s : 'heard'));
          return;
        }
        setStatus((s) => (s === 'heard' || s === 'error' ? s : 'idle'));
      },
    });
  }

  function onMicClick() {
    if (listeningRef.current) {
      stopRecognition();
      setStatus((s) => (s === 'heard' || s === 'error' ? s : 'idle'));
      return;
    }
    begin();
  }

  useEffect(() => () => {
    mountedRef.current = false;
    listeningRef.current = false;
    sessionRef.current?.stop();
    sessionRef.current = null;
    clearTimeout(autoGradeTimerRef.current);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, width: '100%' }}>
      <DrillHeading label="Say it out loud" color="var(--mn-skill-production)"
        note="Say this word in Chinese" />

      {/* Prompt: the English meaning is what's shown, the user has to produce the Chinese */}
      <div style={{ textAlign: 'center', padding: '4px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div className="mn-title-2">{word.english}</div>
        <ChineseTargetLengthHint hanzi={word.hanzi} />
      </div>

      {/* Mic button */}
      <button
        type="button"
        onClick={onMicClick}
        aria-label={status === 'listening' ? 'Listening… tap to stop' : 'Tap to speak'}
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
        <div className="mn-caption" style={{ color: 'var(--mn-skill-production)' }}>{t('Listening… tap to stop')}</div>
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
      {status !== 'listening' && (message || !supported) && (
        <div className="mn-caption" role="status" style={{ textAlign: 'center', maxWidth: 320 }}>
          {t(message || MIC_UNAVAILABLE)}
        </div>
      )}

      {!revealed && !typed && onTypedDone && (!supported || status === 'error') && (
        <TypedPinyinBox word={word} onGraded={(r) => { setTyped(r); onTypedGraded?.(); }} />
      )}

      {/* Reveal — parent CTA sets revealed; height expands as a continuum. */}
      <RevealBlock show={revealed || !!typed} style={{ width: '100%' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 4, width: '100%' }}>
          {typed && <TypedPinyinVerdict result={typed} word={word} />}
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
            <SampleSentence sample={sample} target={word.hanzi} style={{ marginTop: 14 }} />
          )}
        </div>
      </RevealBlock>
      {typed && <ContinueButton onClick={finishTyped} grade={typed.grade} />}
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
