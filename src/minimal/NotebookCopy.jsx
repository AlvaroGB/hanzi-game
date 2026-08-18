import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DrillHeading from './DrillHeading.jsx';
import {
  buildNotebookSession,
  LEVEL_LABEL,
  strokeAnimationSpeedFor,
  estimateStrokeCount,
  applyPace,
  holdAfterMs,
  gapBetweenCharsMs,
  readNotebookPace,
  writeNotebookPace,
  notebookItemMeta,
  hanziCharsIn,
  PACE_KEYS,
  PACE_LABEL,
} from './notebookCopy.js';
import { creditNotebookRound } from './learnerTruth.js';
import { speak, speakSentence, stopSpeaking } from './audio.js';
import DrillIntroCurtain from './DrillIntroCurtain.jsx';
import { getDrill, drillSkillColor } from './drills.js';
import Kbd from './keyboard/Kbd.jsx';
import KbdBar from './keyboard/KbdBar.jsx';
import { usePressedKeyFlash } from './keyboard/usePressedKeyFlash.js';
import { useUiLanguage } from './useUiLanguage.js';
import { incrementDailyWordCount } from '../utils/streak.js';
import { notebookDailyCardCount } from './notebookDailyCount.js';

/**
 * Single-glyph: grey outline + stroke-by-stroke ink.
 * Multi-char / sentence: same, one character at a time (no left-to-right wipe).
 */
function InkFill({ text, durationMs, size, onComplete, pace = 'normal' }) {
  const chars = [...(text || '')];
  const hanziN = hanziCharsIn(text).length;

  if (hanziN <= 1 && chars.length === 1) {
    return (
      <HanziWriterFill
        char={chars[0]}
        durationMs={durationMs}
        size={size}
        onComplete={onComplete}
      />
    );
  }

  return (
    <MultiCharStrokeFill
      text={text}
      durationMs={durationMs}
      size={size}
      pace={pace}
      onComplete={onComplete}
    />
  );
}

/** Resolve theme ink / outline for hanzi-writer (stroke engine, not a UI font). */
function resolveWriterColors() {
  let ink = '#2a241c';
  let outline = 'rgba(128, 120, 110, 0.28)';
  try {
    const probe = document.createElement('span');
    probe.style.color = 'var(--mn-text)';
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    if (resolved) {
      ink = resolved;
      const m = resolved.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (m) outline = `rgba(${m[1]}, ${m[2]}, ${m[3]}, 0.22)`;
    }
  } catch { /* */ }
  return { ink, outline };
}

/**
 * Always render via hanzi-writer so pending / animating / finished glyphs share
 * the same stroke look — never swap in --mn-font-hanzi (that flicker).
 *
 * mode:
 *  - pending — faint outline only (not yet written)
 *  - active  — stroke-by-stroke animation
 *  - done    — full inked character
 */
function HanziWriterFill({
  char,
  size,
  mode = 'active',
  durationMs = 2000,
  onComplete,
}) {
  const ref = useRef(null);
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    doneRef.current = false;
    if (!ref.current || !char) return undefined;
    let cancelled = false;
    const el = ref.current;
    el.innerHTML = '';
    el.style.fontSize = '';
    el.style.color = '';
    el.textContent = '';

    const { ink, outline } = resolveWriterColors();
    const strokesGuess = estimateStrokeCount(char);
    const speed = mode === 'active'
      ? strokeAnimationSpeedFor(durationMs, strokesGuess)
      : 1;
    const safetyMs = mode === 'active' ? durationMs + 800 : 4000;

    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled || !el) return;
      try {
        const writer = HanziWriter.create(el, char, {
          width: size,
          height: size,
          padding: 8,
          // Same stroke engine for every state — only visibility differs.
          showOutline: mode !== 'done',
          showCharacter: mode === 'done',
          outlineColor: outline,
          strokeColor: ink,
          strokeAnimationSpeed: speed,
          delayBetweenStrokes: mode === 'active'
            ? Math.max(40, Math.round(durationMs / Math.max(4, strokesGuess) * 0.12))
            : 0,
        });
        if (mode === 'active') {
          writer.animateCharacter({
            onComplete: () => {
              if (cancelled || doneRef.current) return;
              doneRef.current = true;
              onCompleteRef.current?.();
            },
          });
        }
      } catch {
        if (!cancelled) {
          // Last resort: still avoid mismatched UI fonts — use kai if available.
          el.textContent = char;
          el.style.fontFamily = 'var(--mn-font-kai), var(--mn-font-hanzi), sans-serif';
          el.style.fontSize = `${Math.round(size * 0.72)}px`;
          el.style.color = mode === 'pending'
            ? 'color-mix(in oklab, var(--mn-text) 28%, transparent)'
            : 'var(--mn-text)';
          if (mode === 'active') {
            setTimeout(() => {
              if (!cancelled && !doneRef.current) {
                doneRef.current = true;
                onCompleteRef.current?.();
              }
            }, durationMs);
          }
        }
      }
    }).catch(() => {
      if (cancelled || mode !== 'active') return;
      setTimeout(() => {
        if (!doneRef.current) {
          doneRef.current = true;
          onCompleteRef.current?.();
        }
      }, durationMs);
    });

    const safety = mode === 'active'
      ? setTimeout(() => {
          if (!doneRef.current) {
            doneRef.current = true;
            onCompleteRef.current?.();
          }
        }, safetyMs)
      : null;

    return () => {
      cancelled = true;
      if (safety) clearTimeout(safety);
    };
  }, [char, durationMs, size, mode]);

  return (
    <div
      ref={ref}
      style={{
        width: size,
        height: size,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      aria-label={char}
      aria-hidden={mode === 'pending' || mode === 'done' ? true : undefined}
    />
  );
}

/** Sequential stroke-by-stroke fill across every hanzi in a word/sentence. */
function MultiCharStrokeFill({ text, durationMs, size, onComplete, pace = 'normal' }) {
  const steps = useMemo(() => (
    [...(text || '')].map((ch, i) => {
      const isHanzi = /[\u4e00-\u9fff]/.test(ch);
      return {
        ch,
        i,
        isHanzi,
        strokes: isHanzi ? estimateStrokeCount(ch) : 0,
      };
    })
  ), [text]);

  const hanziSteps = useMemo(() => steps.filter((s) => s.isHanzi), [steps]);
  const totalStrokes = Math.max(1, hanziSteps.reduce((a, s) => a + s.strokes, 0));
  const n = Math.max(1, hanziSteps.length);
  const charSize = Math.max(44, Math.min(size, Math.round((size * 1.15) / Math.sqrt(n))));
  const gapMs = gapBetweenCharsMs(pace);

  const [step, setStep] = useState(0);
  const [inked, setInked] = useState(() => new Set());
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  const gapTimerRef = useRef(null);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    doneRef.current = false;
    setStep(0);
    setInked(new Set());
    if (gapTimerRef.current) {
      clearTimeout(gapTimerRef.current);
      gapTimerRef.current = null;
    }
  }, [text, durationMs, pace]);

  useEffect(() => () => {
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
  }, []);

  useEffect(() => {
    if (step >= steps.length) {
      if (!doneRef.current) {
        doneRef.current = true;
        onCompleteRef.current?.();
      }
      return undefined;
    }
    const cur = steps[step];
    if (!cur.isHanzi) {
      setInked((prev) => {
        const next = new Set(prev);
        next.add(step);
        return next;
      });
      setStep((s) => s + 1);
    }
    return undefined;
  }, [step, steps]);

  const current = steps[step];
  const currentBudget = current?.isHanzi
    ? Math.max(500, Math.round(durationMs * (current.strokes / totalStrokes)))
    : 0;

  const advanceAfterChar = (i) => {
    setInked((prev) => {
      const next = new Set(prev);
      next.add(i);
      return next;
    });
    // Rest between characters (pen up → next box). No delay after the last hanzi.
    const moreHanzi = steps.slice(i + 1).some((s) => s.isHanzi);
    if (!moreHanzi) {
      setStep(i + 1);
      return;
    }
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    gapTimerRef.current = setTimeout(() => {
      gapTimerRef.current = null;
      setStep(i + 1);
    }, gapMs);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: n > 6 ? 0 : 2,
        maxWidth: '100%',
        rowGap: 4,
      }}
      aria-label={text}
    >
      {steps.map((s, i) => {
        if (!s.isHanzi) {
          // Punctuation / spacing only — not stroke glyphs.
          const shown = inked.has(i) || i < step;
          return (
            <span
              key={`${s.ch}-${i}`}
              aria-hidden
              style={{
                width: Math.max(12, charSize * 0.35),
                height: charSize,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'var(--mn-font-hanzi, "PingFang SC", "Noto Sans SC", sans-serif)',
                fontSize: Math.round(charSize * 0.55),
                lineHeight: 1,
                color: shown
                  ? 'var(--mn-text)'
                  : 'color-mix(in oklab, var(--mn-text) 22%, transparent)',
              }}
            >
              {s.ch}
            </span>
          );
        }
        // Hanzi always through hanzi-writer (pending outline / active animate / done ink).
        const mode = (inked.has(i) || i < step)
          ? 'done'
          : (i === step ? 'active' : 'pending');
        return (
          <HanziWriterFill
            key={`${s.ch}-${i}`}
            char={s.ch}
            size={charSize}
            mode={mode}
            durationMs={mode === 'active' ? currentBudget : 0}
            onComplete={mode === 'active' ? () => advanceAfterChar(i) : undefined}
          />
        );
      })}
    </div>
  );
}

function PaceSelector({ pace, onChange, compact = false }) {
  return (
    <div
      role="radiogroup"
      aria-label="Pace"
      style={{
        display: 'inline-flex', gap: 4, padding: 3, borderRadius: 999,
        background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
      }}
    >
      {PACE_KEYS.map((key) => {
        const on = pace === key;
        return (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={on}
            className="mn-pressable"
            onClick={() => onChange(key)}
            style={{
              border: 'none', cursor: 'pointer',
              padding: compact ? '4px 10px' : '6px 14px',
              borderRadius: 999,
              fontSize: compact ? 12 : 13,
              fontWeight: on ? 650 : 500,
              color: on ? 'var(--mn-skill-writing)' : 'var(--mn-text-2)',
              background: on
                ? 'color-mix(in oklab, var(--mn-skill-writing) 16%, var(--mn-surface))'
                : 'transparent',
            }}
          >
            {PACE_LABEL[key]}
          </button>
        );
      })}
    </div>
  );
}

/** Chronological history of written items — left rail (desktop) or strip (mobile). */
function HistoryRail({ history, isDesktop, fill = false }) {
  const scrollerRef = useRef(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    el.scrollLeft = el.scrollWidth;
  }, [history.length]);

  if (!history.length) {
    return isDesktop ? (
      <aside
        aria-hidden
        style={{
          width: 132, flexShrink: 0,
          opacity: 0.35,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          writingMode: 'vertical-rl',
          fontSize: 12, color: 'var(--mn-text-3)', letterSpacing: '0.08em',
        }}
      >
        History
      </aside>
    ) : null;
  }

  if (!isDesktop) {
    return (
      <div
        ref={scrollerRef}
        aria-label="Written so far"
        style={{
          width: '100%', maxWidth: 480, margin: '0 auto 10px',
          display: 'flex', gap: 8, overflowX: 'auto',
          padding: '4px 12px 8px',
          WebkitOverflowScrolling: 'touch',
        }}
      >
        {history.map((h, i) => (
          <span
            key={`${h.text}-${i}`}
            className="mn-hanzi"
            style={{
              flexShrink: 0,
              fontSize: h.level === 'sentence' ? 15 : h.level === 'word' ? 20 : 26,
              lineHeight: 1.2,
              padding: '6px 8px',
              borderRadius: 10,
              background: 'color-mix(in oklab, var(--mn-skill-writing) 8%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-skill-writing) 22%, transparent)',
              color: 'var(--mn-text)',
            }}
          >
            {h.text}
          </span>
        ))}
      </div>
    );
  }

  return (
    <aside
      aria-label="Written so far"
      style={{
        width: fill ? 200 : 148,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        maxHeight: fill ? '70dvh' : 'var(--mn-drill-slot-h, 520px)',
        // This rail shares the stage row with the ink card. Centre the whole
        // written stack against that card rather than pinning it below the
        // session controls at the top of the viewport.
        alignSelf: fill ? 'stretch' : 'center',
      }}
    >
      <div className="mn-eyebrow" style={{
        color: 'var(--mn-skill-writing)', marginBottom: 8, paddingLeft: 2,
      }}>
        Written · {history.length}
      </div>
      <div
        ref={scrollerRef}
        style={{
          flex: 1, minHeight: 0, overflowY: 'auto',
          display: 'flex', flexDirection: 'column', gap: 8,
          paddingRight: 4,
        }}
      >
        {history.map((h, i) => (
          <div
            key={`${h.text}-${i}`}
            className="mn-hanzi mn-enter"
            style={{
              fontSize: h.level === 'sentence' ? 15 : h.level === 'word' ? 22 : 32,
              lineHeight: 1.25,
              padding: '8px 10px',
              borderRadius: 12,
              background: 'color-mix(in oklab, var(--mn-skill-writing) 7%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-skill-writing) 20%, transparent)',
              color: 'var(--mn-text)',
              wordBreak: 'break-word',
            }}
          >
            {h.text}
          </div>
        ))}
      </div>
    </aside>
  );
}

export default function NotebookCopy({ snapshot, onExit, isDesktop, focusStatuses = null }) {
  const { t } = useUiLanguage();
  const srsMap = snapshot?.srsMap || {};
  const session = useMemo(
    () => buildNotebookSession(srsMap, { focusStatuses: focusStatuses || undefined }),
    // focusStatuses is a small string[] or null — join for stable memo identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [srsMap, Array.isArray(focusStatuses) ? focusStatuses.join(',') : ''],
  );
  // Live list so Endless Mode can append another draw mid-round.
  const [items, setItems] = useState(() => session.items);
  useEffect(() => { setItems(session.items); }, [session.items]);
  // Handwriting is always Learning-only (no discovery of unknown forms).
  const isLearningOnly = !Array.isArray(focusStatuses)
    || focusStatuses.length === 0
    || (focusStatuses.length === 1 && focusStatuses[0] === 'learning');

  const [phase, setPhase] = useState(session.empty ? 'empty' : 'intro');
  const [shinyDone, setShinyDone] = useState(session.empty);
  // Per-round only — set on the flash curtain, never persisted.
  const [endlessMode, setEndlessMode] = useState(false);
  const [index, setIndex] = useState(0);
  const [, setHolding] = useState(false);
  const [history, setHistory] = useState([]);
  const [pace, setPace] = useState(readNotebookPace);
  // Indices the learner marked as “got it on paper” during end review.
  const [gotRight, setGotRight] = useState(() => new Set());
  const [credited, setCredited] = useState(null); // null | summary
  const [saving, setSaving] = useState(false);
  const { pressedKey, flashKey } = usePressedKeyFlash();
  const holdTimer = useRef(null);
  const indexRef = useRef(0);
  const roundRef = useRef(0);
  indexRef.current = index;
  const endlessModeRef = useRef(endlessMode);
  endlessModeRef.current = endlessMode;
  const focusStatusesKey = Array.isArray(focusStatuses) ? focusStatuses.join(',') : '';

  const item = phase === 'run' ? items[index] : null;
  const total = items.length;
  const box = isDesktop ? 240 : 200;
  const durationMs = item ? applyPace(item.durationMs, pace) : 0;

  const setPaceAndRemember = useCallback((next) => {
    setPace(next);
    writeNotebookPace(next);
  }, []);

  const commitCurrentToHistory = useCallback(() => {
    const i = indexRef.current;
    const cur = items[i];
    if (!cur) return;
    setHistory((h) => {
      if (h.length && h[h.length - 1] === cur) return h;
      return [...h, cur];
    });
  }, [items]);

  const advance = useCallback(() => {
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    roundRef.current += 1;
    setHolding(false);
    commitCurrentToHistory();
    setIndex((i) => {
      const next = i + 1;
      if (next >= items.length) {
        // Endless: draw another Learning batch and keep writing; grade screen
        // only when the learner finishes a finite round (or leaves via Back).
        if (endlessModeRef.current) {
          const more = buildNotebookSession(srsMap, {
            focusStatuses: focusStatusesKey
              ? focusStatusesKey.split(',')
              : undefined,
          }).items;
          if (more.length) {
            setItems((prev) => [...prev, ...more]);
            return next;
          }
        }
        setPhase('done');
        return i;
      }
      return next;
    });
  }, [items.length, commitCurrentToHistory, srsMap, focusStatusesKey]);

  const onFillComplete = useCallback(() => {
    const round = roundRef.current;
    setHolding(true);
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null;
      if (round !== roundRef.current) return;
      advance();
    }, holdAfterMs(pace));
  }, [advance, pace]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isDesktop && (e.key === 'Escape' || e.key === ' ' || e.code === 'Space')) {
        flashKey(e.key === 'Escape' ? 'esc' : 'space');
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        onExit?.({ completed: phase === 'done' });
        return;
      }
      if (phase !== 'run') return;
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, advance, onExit]);

  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
  }, []);

  // Play the item as it appears — recordings when available, TTS fallback otherwise.
  useEffect(() => {
    if (phase !== 'run' || !item?.text) return undefined;
    if (item.level === 'sentence') speakSentence(item.text);
    else speak(item.text);
    return () => { stopSpeaking(); };
  }, [phase, index, item?.text, item?.level]);

  const toggleGotRight = useCallback((i) => {
    setGotRight((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });
  }, []);

  const saveRoundGrades = useCallback(() => {
    if (saving || credited) return;
    setSaving(true);
    try {
      const grades = history.map((item, i) => ({
        item,
        correct: gotRight.has(i),
      }));
      const summary = creditNotebookRound(grades);
      incrementDailyWordCount(notebookDailyCardCount(summary));
      setCredited(summary);
    } catch {
      setCredited({ writing: 0, reading: 0, missed: 0 });
    } finally {
      setSaving(false);
    }
  }, [history, gotRight, saving, credited]);

  const markAllRight = useCallback(() => {
    setGotRight(new Set(history.map((_, i) => i)));
  }, [history]);

  const progressPct = total
    ? (history.length / Math.max(1, total)) * 100
    : 0;

  // History rail only while writing; end review uses the tap grid instead.
  const showHistory = phase === 'run' && (history.length > 0 || isDesktop);

  if (!shinyDone && phase === 'intro') {
    const drill = getDrill('notebook-copy');
    const tint = drillSkillColor(drill) || 'var(--mn-skill-writing)';
    const title = t(drill?.label || 'Handwriting');
    const sub = isLearningOnly
      ? t(drill?.blurb || 'Use pen and paper: copy Learning characters before they fade')
      : t(drill?.blurb || 'Use pen and paper: copy known characters before they fade');
    return (
      <div className="mn-discover-shell" style={{ '--mn-stage-tint': tint }}>
        <DrillIntroCurtain
          title={title}
          sub={sub}
          tag={t('Drill')}
          glyph={drill?.glyph || '本'}
          tint={tint}
          dismiss="confirm"
          isDesktop={isDesktop}
          ariaLabel={t('{title} — tap or Space to start', { title })}
          allowEndless={!session.empty}
          endless={endlessMode}
          onEndlessChange={setEndlessMode}
          onDone={() => setShinyDone(true)}
        />
      </div>
    );
  }

  return (
    <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': 'var(--mn-skill-writing)' }}>
      {/* Same session crest as Study / Tone Gym so top spacing matches all drills. */}
      <div className="mn-session-crest" style={isDesktop ? { zIndex: 2 } : undefined}>
        <div className="mn-session-crest-row">
          <div className="mn-session-crest-slot is-start">
            <button
              type="button"
              onClick={() => onExit?.({ completed: phase === 'done' })}
              aria-label="Exit Handwriting"
              className="mn-session-back"
            >
              <svg width="7" height="12" viewBox="0 0 8 14" fill="none" aria-hidden="true"
                   style={{ transform: 'scaleX(-1)', marginRight: 1 }}>
                <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          {phase === 'run' ? (
            <span className="mn-pill mn-mono mn-session-crest-count">
              <span style={{ color: 'var(--mn-text)', fontWeight: 600 }}>
                {Math.min(history.length + 1, Math.max(1, total))}
              </span>
              {endlessMode
                ? <span style={{ color: 'var(--mn-text-3)' }}>&thinsp;·&thinsp;∞</span>
                : <span style={{ color: 'var(--mn-text-3)' }}>&thinsp;/&thinsp;{total}</span>}
            </span>
          ) : (
            <span className="mn-pill mn-mono mn-session-crest-count" style={{ opacity: 0.55 }}>
              <span style={{ color: 'var(--mn-text-3)' }}>—</span>
            </span>
          )}
          <div className="mn-session-crest-slot is-end">
            {phase === 'run' && (
              <PaceSelector pace={pace} onChange={setPaceAndRemember} compact={!isDesktop} />
            )}
          </div>
        </div>
        {phase === 'run' && (
          <div className="mn-session-crest-ink">
            <div
              className="mn-session-crest-ink-fill mn-ink-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {!isDesktop && showHistory && phase === 'run' && (
        <HistoryRail history={history} isDesktop={false} />
      )}

      <div
        className="mn-stage-card"
        style={{
          display: 'flex',
          flexDirection: isDesktop ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          maxWidth: isDesktop ? 880 : undefined,
          margin: '0 auto',
          gap: isDesktop ? 20 : 0,
          paddingInline: isDesktop ? 20 : 0,
          boxSizing: 'border-box',
        }}
      >
        {isDesktop && showHistory && (
          <HistoryRail history={history} isDesktop />
        )}

        {/* Content-size the Logged / empty / intro card so a short summary
            isn't trapped in the tall drill-slot min-height cavern. */}
        <div
          className={`mn-drill-slot${phase !== 'run' ? ' is-content-sized' : ''}`}
          style={{ flex: phase === 'run' ? '1 1 auto' : '0 0 auto', minWidth: 0, width: '100%' }}
        >
          <div
            className={`mn-card-lg${phase !== 'run' ? ' is-content-sized' : ''}`}
            style={{
              padding: isDesktop
                ? (phase === 'done' || phase === 'intro' ? '22px 24px 20px' : '44px 28px 32px')
                : (phase === 'done' || phase === 'intro' ? '16px 16px 14px' : '24px 18px 20px'),
              width: '100%',
              maxWidth: phase === 'done' || phase === 'intro'
                ? (isDesktop ? 560 : 440)
                : (isDesktop ? 520 : 480),
              textAlign: 'center',
              marginInline: 'auto',
            }}
          >
            {phase === 'intro' && (
              // Curtain already sold the drill — this beat is only pace + a short tip.
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20 }}>
                <div
                  className="mn-body"
                  style={{
                    color: 'var(--mn-text-2)',
                    maxWidth: '30ch',
                    lineHeight: 1.45,
                    margin: 0,
                  }}
                >
                  {t('Start on Slow — step up to Normal or Fast once the strokes feel comfortable.')}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{t('Pace')}</div>
                  <PaceSelector pace={pace} onChange={setPaceAndRemember} />
                </div>
                <button type="button" className="mn-cta" onClick={() => { setIndex(0); setHistory([]); setPhase('run'); }}>
                  {t('Ready')}
                </button>
              </div>
            )}

            {phase === 'empty' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
                <DrillHeading
                  label={t('Handwriting')}
                  color="var(--mn-skill-writing)"
                  note="Mark a few characters as exposed or learning first — then come back to copy them."
                />
                <button type="button" className="mn-cta" onClick={() => onExit?.({ completed: false })}>
                  Back to Characters
                </button>
              </div>
            )}

            {phase === 'run' && item && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
                <div className="mn-eyebrow" style={{ color: 'var(--mn-skill-writing)' }}>
                  {LEVEL_LABEL[item.level] || 'Characters'}
                </div>
                <InkFill
                  key={`${item.level}-${item.text}-${index}-${pace}`}
                  text={item.text}
                  durationMs={durationMs}
                  size={item.level === 'sentence' ? (isDesktop ? 200 : 168) : box}
                  pace={pace}
                  onComplete={onFillComplete}
                />
                {isDesktop && (
                  <KbdBar>
                    <span><Kbd active={pressedKey === 'space'}>Space</Kbd> skip</span>
                    <span><Kbd active={pressedKey === 'esc'}>Esc</Kbd> exit</span>
                  </KbdBar>
                )}
              </div>
            )}

            {phase === 'done' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                {!credited ? (
                  <>
                    <DrillHeading
                      label="Check your handwriting"
                      color="var(--mn-skill-writing)"
                      note={history.length
                        ? 'Tap what you wrote correctly.'
                        : 'Nothing to grade — next time, stay for a few characters.'}
                    />
                    {history.length > 0 && (
                      <>
                        {/* Compact fixed tiles — never stretch to full card width. */}
                        <div className="mn-notebook-grade-grid">
                          {history.map((h, i) => {
                            const on = gotRight.has(i);
                            const meta = notebookItemMeta(h);
                            const isSentence = h.level === 'sentence';
                            const isWord = h.level === 'word' || (h.text || '').length > 1;
                            return (
                              <button
                                key={`${h.text}-${i}`}
                                type="button"
                                className={`mn-notebook-grade-tile mn-pressable${on ? ' is-on' : ''}${isSentence ? ' is-sentence' : isWord ? ' is-word' : ' is-char'}`}
                                aria-pressed={on}
                                onClick={() => toggleGotRight(i)}
                                title={[h.text, meta.pinyin, meta.english].filter(Boolean).join(' · ')}
                              >
                                <span className="mn-hanzi mn-notebook-grade-hanzi">{h.text}</span>
                                {meta.pinyin ? (
                                  <span className="mn-mono mn-notebook-grade-py">{meta.pinyin}</span>
                                ) : null}
                                {meta.english ? (
                                  <span className="mn-notebook-grade-en">{meta.english}</span>
                                ) : null}
                              </button>
                            );
                          })}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                          <button type="button" className="mn-pill" onClick={markAllRight}>
                            All correct
                          </button>
                          <button
                            type="button"
                            className="mn-pill"
                            onClick={() => setGotRight(new Set())}
                          >
                            {t('Clear')}
                          </button>
                        </div>
                        <button
                          type="button"
                          className="mn-cta"
                          style={{ width: '100%', maxWidth: 280 }}
                          disabled={saving}
                          onClick={saveRoundGrades}
                        >
                          {saving ? 'Saving…' : `Save · ${gotRight.size} right`}
                        </button>
                      </>
                    )}
                    {!history.length && (
                      <button
                        type="button"
                        className="mn-cta"
                        style={{ width: '100%', maxWidth: 280 }}
                        onClick={() => onExit?.({ completed: true })}
                      >
                        {t('Done')}
                      </button>
                    )}
                  </>
                ) : (
                  <div style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    gap: 12, width: '100%',
                  }}>
                    <DrillHeading
                      label="Logged"
                      color="var(--mn-skill-writing)"
                      note={
                        credited.writing + credited.missed > 0
                          ? `${credited.writing} writing credit${credited.writing === 1 ? '' : 's'}${credited.reading ? ` · ${credited.reading} reading` : ''}${credited.missed ? ` · ${credited.missed} to revisit` : ''}.`
                          : 'Round saved.'
                      }
                    />
                    <button
                      type="button"
                      className="mn-cta"
                      style={{ width: '100%', maxWidth: 320 }}
                      onClick={() => onExit?.({ completed: true })}
                    >
                      {t('Done')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="mn-stage-tail" aria-hidden="true" />
    </div>
  );
}
