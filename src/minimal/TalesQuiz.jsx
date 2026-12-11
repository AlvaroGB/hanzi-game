import { useEffect, useMemo, useRef, useState } from 'react';
import { quizForStory, scoreQuiz } from './taleQuiz.js';
import { useUiLanguage } from './useUiLanguage.js';
import { isTextTarget, isModifierChord, isActivatable } from './keyboard/shortcuts.js';

// ============================================================
// TalesQuiz — comprehension questions after a tale's last line
// ------------------------------------------------------------
// One question at a time, options shuffled (see taleQuiz.js), immediate
// feedback with the right answer highlighted, then a small summary. Reaching
// the summary or tapping Skip calls `onFinish` — the reader's existing
// "mark as read" path — so what "read" writes never changes here. No SRS.
//
// Keyboard (desktop): 1–4 answer, Enter continues. Only while the quiz is on
// screen, and captured ahead of the app-shell 1–9 tab jump.
// ============================================================

/**
 * @param {{
 *   story: object,
 *   attempt?: number,
 *   overlayOpen?: boolean,
 *   onFinish: () => void,        // mark the tale read (Skip or reaching the summary)
 *   onSkip: () => void,          // after onFinish: leave the quiz
 *   onDone: () => void,          // summary "Done"
 *   onBackToStory: () => void,   // scroll back up to re-read
 * }} props
 */
export default function TalesQuiz({ story, attempt = 0, overlayOpen = false, onFinish, onSkip, onDone, onBackToStory }) {
  const { t } = useUiLanguage();
  const quiz = useMemo(() => quizForStory(story, attempt), [story, attempt]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [done, setDone] = useState(false);
  const rootRef = useRef(null);
  const nextRef = useRef(null);
  const doneRef = useRef(null);
  const finishedRef = useRef(false);

  const q = quiz[index];
  const picked = answers[index];
  const answered = picked != null;
  const isLast = index >= quiz.length - 1;

  const finishOnce = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish?.();
  };

  const pick = (i) => {
    if (answered || done || !q || i < 0 || i >= q.options.length) return;
    setAnswers((a) => ({ ...a, [index]: i }));
  };
  const next = () => {
    if (!answered || done) return;
    if (isLast) { finishOnce(); setDone(true); return; }
    setIndex((n) => n + 1);
  };
  const skip = () => { finishOnce(); onSkip?.(); };

  // Bring the continue button into reach (short phones) and give it focus so
  // Enter / Space activate it natively.
  useEffect(() => {
    const el = answered ? nextRef.current : done ? doneRef.current : null;
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch { /* */ }
    try { el.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); } catch { /* */ }
  }, [answered, done]);

  // Keys only count while the quiz is actually on screen.
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([entry]) => setVisible(!!entry?.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const live = useRef({});
  useEffect(() => { live.current = { pick, next, onDone, answered, done, visible, overlayOpen, q }; });
  useEffect(() => {
    const onKey = (e) => {
      const s = live.current;
      if (!s.visible || s.overlayOpen) return;
      if (isTextTarget(e.target) || isModifierChord(e) || e.repeat) return;
      if (!s.done && !s.answered && e.key >= '1' && e.key <= '9') {
        // Any digit belongs to the question while it's waiting for an answer:
        // keep the app-shell 1–9 tab jump from yanking the learner away.
        e.preventDefault();
        e.stopPropagation();
        s.pick(e.key.charCodeAt(0) - 49);
        return;
      }
      if (e.key === 'Enter') {
        // A focused button handles Enter itself (Next / Done get focus).
        const active = typeof document !== 'undefined' ? document.activeElement : null;
        if (isActivatable(active)) return;
        if (s.done) { e.preventDefault(); s.onDone?.(); }
        else if (s.answered) { e.preventDefault(); s.next(); }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  if (quiz.length === 0) return null;

  if (done) {
    const { correct, total } = scoreQuiz(quiz, answers);
    const line = correct === total
      ? t('{n} of {total} — nice reading', { n: correct, total })
      : correct * 2 >= total
        ? t('{n} of {total} — good reading', { n: correct, total })
        : t('{n} of {total} — worth a re-read', { n: correct, total });
    return (
      <section ref={rootRef} className="mn-tale-quiz is-done mn-enter" data-testid="tale-quiz-done" aria-live="polite">
        <span className="mn-tale-quiz-check" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 14 14" fill="none">
            <path d="M3 7l3 3 5-6" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <div className="mn-tale-quiz-score">{line}</div>
        <div className="mn-caption mn-tale-quiz-sub">{t('Marked as read')}</div>
        <button ref={doneRef} type="button" className="mn-cta mn-tale-quiz-cta" onClick={onDone}>
          {t('Done')}
        </button>
        <button type="button" className="mn-tale-quiz-link" onClick={onBackToStory}>
          {t('Back to the story')}
        </button>
      </section>
    );
  }

  return (
    <section ref={rootRef} className="mn-tale-quiz" data-testid="tale-quiz" aria-label={t('Check your understanding')}>
      <div className="mn-tale-quiz-head">
        <span className="mn-eyebrow">{t('Check your understanding')}</span>
        {quiz.length > 1 && (
          <span className="mn-caption mn-tale-quiz-count">
            {t('Question {n} of {total}', { n: index + 1, total: quiz.length })}
          </span>
        )}
      </div>
      <div className="mn-tale-quiz-q" id={`tale-q-${story.id}-${index}`}>{q.q}</div>
      <div className="mn-tale-quiz-opts" role="group" aria-labelledby={`tale-q-${story.id}-${index}`}>
        {q.options.map((opt, i) => {
          const isRight = answered && i === q.answerIndex;
          const isWrong = answered && i === picked && i !== q.answerIndex;
          return (
            <button
              key={`${index}-${i}`}
              type="button"
              data-n={i + 1}
              data-correct={i === q.answerIndex ? '1' : undefined}
              className={`mn-opt mn-tale-quiz-opt${isRight ? ' mn-opt-correct is-right' : ''}${isWrong ? ' mn-opt-wrong is-wrong' : ''}`}
              disabled={answered}
              aria-pressed={i === picked}
              onClick={() => pick(i)}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className={`mn-tale-quiz-feedback${picked === q.answerIndex ? ' is-right' : ' is-wrong'}`} role="status">
          {picked === q.answerIndex
            ? t('Right')
            : t('Not quite — it’s “{answer}”', { answer: q.options[q.answerIndex] })}
        </div>
      )}
      <div className="mn-tale-quiz-foot">
        {answered && (
          <button ref={nextRef} type="button" className="mn-cta mn-tale-quiz-cta" onClick={next}>
            {isLast ? t('See how you did') : t('Next question')}
          </button>
        )}
        <div className="mn-tale-quiz-links">
          <button type="button" className="mn-tale-quiz-link" onClick={onBackToStory}>
            {t('Back to the story')}
          </button>
          <span aria-hidden="true" className="mn-tale-quiz-dot">·</span>
          <button type="button" className="mn-tale-quiz-link" data-testid="tale-quiz-skip" onClick={skip}>
            {t('Skip')}
          </button>
        </div>
      </div>
    </section>
  );
}
