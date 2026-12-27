import { useEffect, useMemo, useRef, useState } from 'react';
import { speak, SLOW_RATE } from './audio.js';
import { useViewport } from './useViewport.js';
import DrillHeading from './DrillHeading.jsx';
import WordMeta from './WordMeta.jsx';
import { useCardAudio, ContinueButton, SpeakerGlyph } from './Study.jsx';
import { useAdvanceOnKey } from './drillCards.jsx';
import {
  gradeWritingQuiz, prefersTouchQuiz, writingPrompt, writingQuizFeedback,
  WRITING_QUIZ_HINT_AFTER, WRITING_DATA_TIMEOUT_MS,
} from './writingQuiz.js';
import { playGradeSfx } from './uiSfx.js';
import { useUiLanguage } from './useUiLanguage.js';

// Pure picker for the "Appears in" panel. Keeps the focus word first (so the
// traced glyph is always anchored in the word being studied) and randomises the
// rest, capping the total shown to `cap`. Extracted + exported so the mobile
// item-cap (2) and desktop cap (6) share one tested code path.
export function pickAppearsIn(list, focusId, cap) {
  if (!list || list.length === 0) return [];
  if (list.length <= cap) return list;
  const focus = list.find(w => w.id === focusId);
  const rest = list.filter(w => w.id !== focusId);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return focus ? [focus, ...rest.slice(0, cap - 1)] : rest.slice(0, cap);
}

// Minimal stroke-order Writing card. Uses hanzi-writer for the animation and the
// interactive quiz.
//
// The FRONT never shows the glyph: it gives the meaning + the traced syllable's
// pinyin (tap to hear it) and asks the learner to produce the character. Showing
// 六 above "Recall the stroke order" handed the answer over.
//
// Two grading paths, chosen by the runner (`quiz` prop):
//  - Touch (coarse pointer): the hanzi-writer quiz IS the prompt. The learner
//    writes on a blank canvas (no outline, no character) and the card grades from
//    the quiz's mistakes (gradeWritingQuiz), shows the right stroke order, and
//    waits for Continue. The runner hands the footer to the card. "Show me"
//    stops the quiz and reveals the stroke order, then the learner self-rates on
//    the same 4-button scale as the desktop path (it is not graded as a hint).
//  - Desktop / mouse (owner default): reveal-then-rate. Picture the strokes, tap
//    Show answer, watch the stroke animation, self-rate on the 4-button scale.
// If the stroke data can't load (CDN down / offline), the quiz path reports
// `onQuizUnavailable` and the runner falls back to self-grading for this card;
// the reveal then shows the plain glyph instead of an empty canvas.

const GRADE_TINT = { good: 'var(--mn-tint)', hard: 'var(--mn-warn)', again: 'var(--mn-danger)' };

// Same 4-button self-rating scale as the runner footer (Study.jsx RATINGS):
// same keys, labels and colours.
const SELF_RATINGS = [
  { key: 'again', label: 'Missed', color: 'var(--mn-danger)' },
  { key: 'hard',  label: 'Tough',  color: 'var(--mn-warn)' },
  { key: 'good',  label: 'Got it', color: 'var(--mn-tint)' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-success)' },
];

export default function WritingCard({ word, revealed, related, quiz = false, onQuizDone, onQuizUnavailable }) {
  const { isDesktop } = useViewport();
  const { t } = useUiLanguage();
  const { char, syllable, isMultiChar } = writingPrompt(word);
  // Voice the traced glyph only — never the host word (学生 must not play for 学).
  const audio = useCardAudio({
    word: char ? () => speak(char, { wait: true }) : null,
    sentence: null,
    slow: char ? () => speak(char, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'word',
  });

  // "Appears in" panel: every word the learner has met that contains the traced
  // glyph (passed in from Study). Desktop shows a 2×3 grid (cap 6); MOBILE shows
  // just 2 (a single row) so the answer state fits the viewport without
  // scrolling — the focus word is always kept first, the rest randomised. Keyed
  // to word.id + the cap so the random pick is stable for the life of the card.
  // It prints the glyph, so it only appears once the answer is out.
  const cap = isDesktop ? 6 : 2;
  const relatedKey = (related || []).map(w => w.id).join(',');
  const shown = useMemo(() => {
    const list = (related && related.length) ? related : [word];
    return pickAppearsIn(list, word.id, cap);
  }, [word.id, relatedKey, cap]); // eslint-disable-line -- relatedKey captures `related` identity

  const containerRef = useRef(null);
  const writerRef = useRef(null);
  // Self-grade path: 'demo' (animation) | 'practice' (optional touch trace with outline).
  const [phase, setPhase] = useState('demo');
  const [replay, setReplay] = useState(0);
  const [failed, setFailed] = useState(false);
  // Quiz path: null while writing; { mistakes, hinted } once finished, or
  // { revealedByShowMe: true } when "Show me" revealed the answer (self-rated).
  const [quizResult, setQuizResult] = useState(null);
  const mistakesRef = useRef(0);
  const hintedRef = useRef(false);
  const unavailableRef = useRef(onQuizUnavailable);
  useEffect(() => { unavailableRef.current = onQuizUnavailable; });

  const quizLive = quiz && !quizResult;
  const answerShown = quiz ? !!quizResult : revealed;
  const canvasOn = quiz || revealed;

  // The canvas is the tallest fixed element on the card; on mobile it's shrunk so
  // the whole card clears the viewport. Still a comfortable trace target at 176px.
  // Also scales with viewport HEIGHT (read once per card) so a short laptop or
  // phone doesn't push the rating row below the fold: 220/176 at full size,
  // never under 160/112.
  const box = useMemo(() => {
    const h = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
    return isDesktop
      ? Math.max(160, Math.min(220, Math.round(h * 0.26)))
      : Math.max(112, Math.min(176, Math.round(h * 0.17)));
  }, [isDesktop]);

  useEffect(() => {
    if (!canvasOn) return undefined;
    if (!containerRef.current || !char) return undefined;
    let cancelled = false;
    let loaded = false;
    let timer = null;
    containerRef.current.innerHTML = '';
    const giveUp = () => {
      if (cancelled || loaded) return;
      if (quizLive) unavailableRef.current?.();
      else setFailed(true);
    };
    if (quizLive) timer = setTimeout(giveUp, WRITING_DATA_TIMEOUT_MS);

    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled || !containerRef.current) return;
      try {
        // Blank canvas for the quiz (no outline — the outline IS the answer);
        // outline + character for the demo; outline only for optional practice.
        const isTrace = quizLive || phase === 'practice';
        const writer = HanziWriter.create(containerRef.current, char, {
          width: box,
          height: box,
          padding: 12,
          showOutline: !quizLive,
          showCharacter: !isTrace,
          outlineColor: 'rgba(255, 100, 130, 0.18)',  // writing skill tint
          strokeColor: '#ff6482',
          drawingColor: '#ff6482',
          drawingWidth: 5,
          highlightOnComplete: true,
          highlightColor: '#34c759',
          strokeAnimationSpeed: 0.9,
          delayBetweenStrokes: 160,
          onLoadCharDataSuccess: () => { loaded = true; if (timer) clearTimeout(timer); },
          onLoadCharDataError: () => { if (timer) clearTimeout(timer); giveUp(); },
        });
        writerRef.current = writer;
        if (quizLive) {
          mistakesRef.current = 0;
          hintedRef.current = false;
          writer.quiz({
            showHintAfterMisses: WRITING_QUIZ_HINT_AFTER,
            onMistake: (d) => {
              mistakesRef.current = d?.totalMistakes ?? (mistakesRef.current + 1);
              if ((d?.mistakesOnStroke || 0) >= WRITING_QUIZ_HINT_AFTER) hintedRef.current = true;
            },
            onComplete: (summary) => {
              if (cancelled) return;
              const mistakes = summary?.totalMistakes ?? mistakesRef.current;
              const result = { mistakes, hinted: hintedRef.current };
              playGradeSfx(gradeWritingQuiz(result) === 'good');
              setQuizResult(result);
            },
          });
        } else if (phase === 'practice') {
          writer.quiz({ onComplete: () => { if (!cancelled) setPhase('demo'); } });
        } else {
          writer.animateCharacter();
        }
      } catch {
        giveUp();
      }
    }).catch(giveUp);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      try { writerRef.current?.cancelQuiz?.(); } catch { /* writer already torn down */ }
      writerRef.current = null;
    };
  }, [char, phase, replay, canvasOn, quizLive, box]);

  // "Show me" reveals the answer and hands grading to the learner: stop the
  // quiz (the effect re-runs without quizLive and animates the stroke order)
  // and show the 4-button rating row instead of an automatic "again".
  const showMe = () => {
    if (!quizLive) return;
    try { writerRef.current?.cancelQuiz?.(); } catch { /* writer already torn down */ }
    setQuizResult({ revealedByShowMe: true });
  };
  const selfRate = !!quizResult?.revealedByShowMe;
  const advance = () => { if (quizResult && !selfRate) onQuizDone?.(gradeWritingQuiz(quizResult)); };
  // Enter/Space must not pick a grade for the learner once they asked to see it.
  useAdvanceOnKey(!!quizResult && !selfRate, advance);

  if (!char) return null;

  const feedback = quizResult && !selfRate ? writingQuizFeedback(quizResult) : null;
  const note = quiz
    ? (quizResult ? t('This is the stroke order') : (isMultiChar ? t('Write the first character of this word') : t('Write the character for this meaning')))
    : (revealed ? t('Did your strokes match?') : t('Picture each stroke, then check'));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 14 : 10 }}>
      <DrillHeading
        label={`${t('Writing')}${isMultiChar && answerShown ? ` · ${char}` : ''}`}
        color="var(--mn-skill-writing)"
        note={note}
      />

      {/* The prompt: meaning + the traced syllable (tap to hear). Never the glyph. */}
      <div data-writing-prompt style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, maxWidth: 360 }}>
        <div className="mn-title-2" style={{ textAlign: 'center', lineHeight: 1.25 }}>{word.english}</div>
        <button
          type="button"
          onClick={audio.playWord}
          aria-label={t('Play the sound')}
          className={`mn-pill${audio.playing === 'word' ? ' mn-speaking' : ''}`}
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: 'color-mix(in oklab, var(--mn-skill-writing) 12%, transparent)',
            color: 'var(--mn-skill-writing)', border: 0, cursor: 'pointer',
          }}
        >
          <SpeakerGlyph size={14} />
          <span className="mn-mono" style={{ fontSize: 16 }}>{syllable}</span>
        </button>
        {isMultiChar && (
          <div className="mn-caption" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
            {t('First character of')} <span className="mn-mono">{word.pinyin}</span>
          </div>
        )}
      </div>

      {canvasOn && (
        <div
          style={{
            width: box, height: box, position: 'relative',
            background: 'color-mix(in oklab, var(--mn-skill-writing) 6%, transparent)',
            borderRadius: 18,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {failed && !quizLive ? (
            // Stroke data unavailable: show the plain glyph so there's still
            // something to check against.
            <span
              data-writing-fallback-glyph
              className="mn-hanzi"
              style={{ fontSize: Math.round(box * 0.68), lineHeight: 1, color: 'var(--mn-text)' }}
            >
              {char}
            </span>
          ) : (
            <div
              ref={containerRef}
              data-writing-canvas
              style={{ width: box, height: box, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            />
          )}
        </div>
      )}

      {!quiz && revealed && <WordMeta word={word} showType={!isMultiChar} />}

      {!quiz && revealed && failed && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>
          {t("Couldn't load the stroke order — rate it from the character.")}
        </div>
      )}

      {/* Quiz path controls. */}
      {quizLive && (
        <button
          type="button"
          data-writing-show-me
          onClick={showMe}
          className="mn-pill"
          style={{ background: 'var(--mn-surface-2)', color: 'var(--mn-text-2)', border: 0, cursor: 'pointer' }}
        >
          {t('Show me')}
        </button>
      )}
      {feedback && (
        <div
          data-writing-result={feedback.grade}
          className="mn-caption"
          style={{ color: GRADE_TINT[feedback.grade], fontWeight: 600, textAlign: 'center' }}
        >
          {t(feedback.key, feedback.vars)}
        </div>
      )}

      {/* Self-grade path controls (after reveal). */}
      {!quiz && revealed && phase === 'demo' && !failed && (
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => setReplay(r => r + 1)}
            className="mn-pill"
            style={{
              background: 'color-mix(in oklab, var(--mn-skill-writing) 12%, transparent)',
              color: 'var(--mn-skill-writing)',
            }}
          >
            ↻ {t('Replay')}
          </button>
          {prefersTouchQuiz() && (
            <button
              onClick={() => setPhase('practice')}
              className="mn-pill"
              style={{
                background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
                color: 'var(--mn-tint)',
              }}
            >
              {t('Try yourself')}
            </button>
          )}
        </div>
      )}
      {!quiz && revealed && phase === 'practice' && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {t('Trace the strokes in order')}
        </div>
      )}
      {quiz && quizResult && (
        <button
          onClick={() => setReplay(r => r + 1)}
          className="mn-pill"
          style={{
            background: 'color-mix(in oklab, var(--mn-skill-writing) 12%, transparent)',
            color: 'var(--mn-skill-writing)',
          }}
        >
          ↻ {t('Replay')}
        </button>
      )}

      {/* "Appears in" — every met word that contains the traced glyph, so the
          character is anchored in the words it builds. Prints the glyph, so it
          waits for the answer. Tap a word to hear it. */}
      {answerShown && (
        <div className="mn-split-aside" style={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 12 : 8, marginTop: 2 }}>
          <div className="mn-title-3" style={{ color: 'var(--mn-text-2)' }}>{t('Appears in')}</div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: shown.length === 1 ? '1fr' : 'repeat(2, minmax(0, 1fr))',
              gap: 8,
              width: '100%',
            }}
          >
            {shown.map((w) => (
              <button
                key={w.id}
                type="button"
                data-appears-in={w.id}
                onClick={() => speak(w.hanzi)}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3,
                  padding: '10px 12px', borderRadius: 12, textAlign: 'left',
                  background: 'var(--mn-surface-2)',
                }}
              >
                <span className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1.1 }}>
                  {[...w.hanzi].map((c, i) => (
                    <span key={i} style={c === char ? { color: 'var(--mn-skill-writing)' } : undefined}>{c}</span>
                  ))}
                </span>
                <span className="mn-mono" style={{ fontSize: 14, color: 'var(--mn-text-2)' }}>{w.pinyin}</span>
                <span
                  style={{
                    fontSize: 14, color: 'var(--mn-text-2)', lineHeight: 1.3,
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                  }}
                >
                  {w.english}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {quizResult && !selfRate && <ContinueButton onClick={advance} grade={gradeWritingQuiz(quizResult)} />}
      {selfRate && (
        <div
          data-writing-self-rate
          style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: isDesktop ? 10 : 8, width: '100%' }}
        >
          {SELF_RATINGS.map(r => (
            <button
              key={r.key}
              type="button"
              data-writing-rate={r.key}
              className="mn-cta mn-cta-tonal mn-rate-btn"
              onClick={() => onQuizDone?.(r.key)}
              style={{ '--mn-rate': r.color, flexDirection: 'column', gap: 1 }}
            >
              <span style={{ color: r.color, fontSize: 14, fontWeight: 600, lineHeight: 1.15 }}>{r.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
