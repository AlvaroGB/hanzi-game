import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DrillHeading from './DrillHeading.jsx';
import {
  buildNotebookSession,
  LEVEL_LABEL,
  strokeAnimationSpeedFor,
  estimateStrokeCount,
  applyPace,
  holdAfterMs,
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

/**
 * Single-glyph: grey outline + stroke-by-stroke ink.
 * Multi-char / sentence: same, one character at a time (no left-to-right wipe).
 */
function InkFill({ text, durationMs, size, onComplete }) {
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
      onComplete={onComplete}
    />
  );
}

function HanziWriterFill({ char, durationMs, size, onComplete }) {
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

    let ink = '#2a241c';
    let outline = 'rgba(42, 36, 28, 0.22)';
    try {
      const raw = getComputedStyle(document.documentElement).getPropertyValue('--mn-text').trim();
      if (raw) {
        ink = raw;
        outline = `color-mix(in oklab, ${raw} 22%, transparent)`;
      }
    } catch { /* */ }

    import('hanzi-writer').then(({ default: HanziWriter }) => {
      if (cancelled || !el) return;
      try {
        const strokesGuess = estimateStrokeCount(char);
        const speed = strokeAnimationSpeedFor(durationMs, strokesGuess);
        const writer = HanziWriter.create(el, char, {
          width: size,
          height: size,
          padding: 8,
          showOutline: true,
          showCharacter: false,
          outlineColor: outline.includes('color-mix') ? 'rgba(128, 120, 110, 0.28)' : outline,
          strokeColor: ink.startsWith('#') || ink.startsWith('rgb') ? ink : '#2a241c',
          strokeAnimationSpeed: speed,
          delayBetweenStrokes: Math.max(40, Math.round(durationMs / Math.max(4, strokesGuess) * 0.12)),
        });
        try {
          const probe = document.createElement('span');
          probe.style.color = 'var(--mn-text)';
          document.body.appendChild(probe);
          const resolved = getComputedStyle(probe).color;
          document.body.removeChild(probe);
          if (resolved) {
            writer.updateColor('strokeColor', resolved);
            const m = resolved.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
            if (m) {
              writer.updateColor('outlineColor', `rgba(${m[1]}, ${m[2]}, ${m[3]}, 0.22)`);
            }
          }
        } catch { /* */ }

        writer.animateCharacter({
          onComplete: () => {
            if (cancelled || doneRef.current) return;
            doneRef.current = true;
            onCompleteRef.current?.();
          },
        });
      } catch {
        if (!cancelled) {
          el.textContent = char;
          el.style.fontSize = `${Math.round(size * 0.72)}px`;
          el.style.color = 'var(--mn-text)';
          setTimeout(() => {
            if (!cancelled && !doneRef.current) {
              doneRef.current = true;
              onCompleteRef.current?.();
            }
          }, durationMs);
        }
      }
    }).catch(() => {
      if (cancelled) return;
      setTimeout(() => {
        if (!doneRef.current) {
          doneRef.current = true;
          onCompleteRef.current?.();
        }
      }, durationMs);
    });

    const safety = setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        onCompleteRef.current?.();
      }
    }, durationMs + 800);

    return () => {
      cancelled = true;
      clearTimeout(safety);
    };
  }, [char, durationMs, size]);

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
    />
  );
}

/** Sequential stroke-by-stroke fill across every hanzi in a word/sentence. */
function MultiCharStrokeFill({ text, durationMs, size, onComplete }) {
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

  const [step, setStep] = useState(0);
  const [inked, setInked] = useState(() => new Set());
  const doneRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    doneRef.current = false;
    setStep(0);
    setInked(new Set());
  }, [text, durationMs]);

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
        if (i === step && s.isHanzi) {
          return (
            <HanziWriterFill
              key={`${s.ch}-${i}-${durationMs}`}
              char={s.ch}
              durationMs={currentBudget}
              size={charSize}
              onComplete={() => {
                setInked((prev) => {
                  const next = new Set(prev);
                  next.add(i);
                  return next;
                });
                setStep(i + 1);
              }}
            />
          );
        }
        const shown = inked.has(i) || i < step;
        return (
          <span
            key={`${s.ch}-${i}`}
            aria-hidden
            style={{
              width: s.isHanzi ? charSize : Math.max(12, charSize * 0.35),
              height: charSize,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontFamily: 'var(--mn-font-hanzi, "PingFang SC", "Noto Sans SC", sans-serif)',
              fontSize: Math.round(charSize * (s.isHanzi ? 0.72 : 0.55)),
              lineHeight: 1,
              color: shown
                ? 'var(--mn-text)'
                : 'color-mix(in oklab, var(--mn-text) 22%, transparent)',
            }}
          >
            {s.ch}
          </span>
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
  const items = session.items;
  // Handwriting is always Learning-only (no discovery of unknown forms).
  const isLearningOnly = !Array.isArray(focusStatuses)
    || focusStatuses.length === 0
    || (focusStatuses.length === 1 && focusStatuses[0] === 'learning');

  const [phase, setPhase] = useState(session.empty ? 'empty' : 'intro');
  const [shinyDone, setShinyDone] = useState(session.empty);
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
        setPhase('done');
        return i;
      }
      return next;
    });
  }, [items.length, commitCurrentToHistory]);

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
    const title = drill?.label || 'Handwriting';
    const sub = isLearningOnly
      ? (drill?.blurb || 'Use pen and paper: copy Learning characters before they fade')
      : (drill?.blurb || 'Use pen and paper: copy known characters before they fade');
    return (
      <div className="mn-discover-shell" style={{ '--mn-stage-tint': tint }}>
        <DrillIntroCurtain
          title={title}
          sub={sub}
          tag="Drill"
          glyph={drill?.glyph || '本'}
          tint={tint}
          dismiss="confirm"
          isDesktop={isDesktop}
          ariaLabel={`${title} — tap or Space to start`}
          onDone={() => setShinyDone(true)}
        />
      </div>
    );
  }

  return (
    <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': 'var(--mn-skill-writing)' }}>
      <div style={{ flex: '0 0 auto', ...(isDesktop ? { zIndex: 2 } : null) }}>
        <div style={{
          display: 'flex', alignItems: 'center',
          padding: isDesktop ? '4px 0 7px' : '1px 12px 1px',
          maxWidth: isDesktop ? 880 : 720,
          width: isDesktop ? 'calc(100% - 40px)' : '100%',
          margin: '0 auto', minHeight: 18, gap: 8,
        }}>
          <div style={{ flex: '0 0 auto', display: 'flex', justifyContent: 'flex-start' }}>
            {isDesktop ? (
              <button
                type="button"
                onClick={() => onExit?.({ completed: phase === 'done' })}
                aria-label="Exit Handwriting"
                className="mn-session-back"
                style={{
                  width: 36, height: 36, borderRadius: 99,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  border: 'none', cursor: 'pointer', color: 'var(--mn-text-2)', fontSize: 18,
                }}
              >
                ←
              </button>
            ) : (
              <button
                type="button"
                className="mn-pill"
                onClick={() => onExit?.({ completed: phase === 'done' })}
                style={{ fontSize: 13 }}
              >
                Exit
              </button>
            )}
          </div>
          <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
            {phase === 'run' && (
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>
                {Math.min(history.length + 1, total)} / {total}
              </span>
            )}
          </div>
          <div style={{ flex: '0 0 auto', display: 'flex', justifyContent: 'flex-end' }}>
            {phase === 'run' && (
              <PaceSelector pace={pace} onChange={setPaceAndRemember} compact={!isDesktop} />
            )}
          </div>
        </div>
        {phase === 'run' && (
          <div style={{
            height: 3, maxWidth: isDesktop ? 880 : 720,
            width: isDesktop ? 'calc(100% - 40px)' : '100%',
            margin: '0 auto 4px', borderRadius: 99,
            background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
            overflow: 'hidden',
          }}>
            <div style={{
              height: '100%', width: `${progressPct}%`,
              background: 'var(--mn-skill-writing)',
              transition: 'width 280ms ease',
            }} />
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

        <div className="mn-drill-slot" style={{ flex: '1 1 auto', minWidth: 0, width: '100%' }}>
          <div
            className="mn-card-lg"
            style={{
              padding: isDesktop
                ? (phase === 'done' ? '28px 24px 24px' : '44px 28px 32px')
                : (phase === 'done' ? '16px 12px 16px' : '24px 18px 20px'),
              width: '100%',
              maxWidth: phase === 'done' ? (isDesktop ? 760 : 560) : (isDesktop ? 520 : 480),
              textAlign: 'center',
              marginInline: 'auto',
            }}
          >
            {phase === 'intro' && (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
                <DrillHeading
                  label={t('Handwriting')}
                  color="var(--mn-skill-writing)"
                  note="Grab a pen and paper before you start. Copy each character by hand as the strokes fill in — you’ll hear it too. History stacks on the left."
                />
                <div className="mn-hanzi" style={{ fontSize: 72, lineHeight: 1, color: 'var(--mn-skill-writing)', opacity: 0.85 }}>
                  本
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                  <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>Pace</div>
                  <PaceSelector pace={pace} onChange={setPaceAndRemember} />
                </div>
                <button type="button" className="mn-cta" onClick={() => { setIndex(0); setHistory([]); setPhase('run'); }}>
                  Ready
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
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                {!credited ? (
                  <>
                    <DrillHeading
                      label="Check your handwriting"
                      color="var(--mn-skill-writing)"
                      note={history.length
                        ? 'Tap what you wrote correctly. Writing practice (plus a light reading credit) follows your taps.'
                        : 'Nothing to grade — next time, stay for a few characters.'}
                    />
                    {history.length > 0 && (
                      <>
                        <div style={{
                          width: '100%',
                          display: 'grid',
                          gridTemplateColumns: history.some((h) => h.level === 'sentence')
                            ? '1fr'
                            : 'repeat(auto-fill, minmax(108px, 1fr))',
                          gap: 6,
                          textAlign: 'left',
                        }}>
                          {history.map((h, i) => {
                            const on = gotRight.has(i);
                            const meta = notebookItemMeta(h);
                            const long = h.level === 'sentence' || (h.text || '').length > 4;
                            return (
                              <button
                                key={`${h.text}-${i}`}
                                type="button"
                                className="mn-pressable"
                                aria-pressed={on}
                                onClick={() => toggleGotRight(i)}
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  alignItems: long ? 'flex-start' : 'center',
                                  gap: 2,
                                  padding: long ? '7px 10px' : '6px 6px 7px',
                                  borderRadius: 10,
                                  border: on
                                    ? '1.5px solid color-mix(in oklab, var(--mn-success) 55%, transparent)'
                                    : '1.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)',
                                  background: on
                                    ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface))'
                                    : 'var(--mn-surface-2)',
                                  color: 'var(--mn-text)',
                                  cursor: 'pointer',
                                  minWidth: 0,
                                }}
                              >
                                <span
                                  className="mn-hanzi"
                                  style={{
                                    fontSize: long ? 15 : 18,
                                    lineHeight: 1.25,
                                    fontWeight: 500,
                                    wordBreak: 'break-word',
                                  }}
                                >
                                  {h.text}
                                </span>
                                {meta.pinyin ? (
                                  <span className="mn-mono" style={{
                                    fontSize: 12, lineHeight: 1.25,
                                    color: 'var(--mn-text-2)',
                                    overflow: 'hidden', textOverflow: 'ellipsis',
                                    whiteSpace: long ? 'normal' : 'nowrap',
                                    maxWidth: '100%',
                                  }}>
                                    {meta.pinyin}
                                  </span>
                                ) : null}
                                {meta.english ? (
                                  <span style={{
                                    fontSize: 12, lineHeight: 1.3,
                                    color: 'var(--mn-text-3)',
                                    overflow: 'hidden', textOverflow: 'ellipsis',
                                    display: '-webkit-box',
                                    WebkitLineClamp: long ? 2 : 1,
                                    WebkitBoxOrient: 'vertical',
                                    maxWidth: '100%',
                                  }}>
                                    {meta.english}
                                  </span>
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
                        onClick={() => onExit?.({ completed: true })}
                      >
                        {t('Done')}
                      </button>
                    )}
                  </>
                ) : (
                  <>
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
                      onClick={() => onExit?.({ completed: true })}
                    >
                      {t('Done')}
                    </button>
                  </>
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
