// ── Mock Exam — a seeded, timed HSK practice sitting ─────────────────────────
// A standalone flow (mounted by MinimalApp like Tone Gym / Sentence Bloom), NOT a
// Study card. The pure engine (./mockExam.js) owns WHAT the exam is — blueprint,
// item selection, grading and scoring. On finish, answered items soft-rate the
// matching skill (and wrong MC foils feed confusedWith) without daily-goal
// inflation — so exam evidence joins Study truth. This screen owns the sitting:
// a level-pick intro, a sectioned run with a per-section wall-clock countdown, and
// a results readout.
//
// EXAM MODE vs STUDY. The Study drill cards (drillCards.jsx) are self-paced: you
// answer, read a debrief, then tap Continue. An exam is the opposite — you answer
// once, get a brief right/wrong flash, and it moves on. No re-tries, no teaching,
// no Continue. So rather than reuse the Study card components (which are built
// around useGradedAdvance + reveal debriefs), we render the engine's pre-built
// items directly here with exam behaviour, matching the drill-design *visual*
// conventions (the same option-tile treatment, skill colours, hanzi scale).
// Rendering the engine items directly also keeps the sitting deterministic and
// lets scoreExam()/verdict() grade exactly what the learner saw.
//
// TIMER. Each section has its own countdown, computed from a wall-clock deadline
// (Date.now() + seconds) rather than by decrementing a counter — so it's drift-
// free and keeps elapsing while the tab is backgrounded (setInterval throttling
// can't slow real time). When the deadline passes the section auto-submits:
// unanswered items simply never get a response and grade as wrong.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EXAM_BLUEPRINTS, generateExam, scoreExam, verdict,
} from './mockExam.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { speak, speakSentence } from './audio.js';
import { isHskLevelLocked } from './plan.js';
import { saveMockExamResult } from '../utils/saveLoad.js';
import { creditMockExamEvidence } from './examTruth.js';
import { incrementDailyWordCount } from '../utils/streak.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import { useUiLanguage } from './useUiLanguage.js';

// English labels for the engine's Chinese section keys/labels.
const SECTION_EN = { listening: 'Listening', reading: 'Reading', writing: 'Writing' };
// Each section paints in its skill colour, so the sitting reads with the same
// colour language as the rest of the app.
const SECTION_COLOR = {
  listening: 'var(--mn-skill-listening)',
  reading: 'var(--mn-skill-reading)',
  writing: 'var(--mn-skill-writing)',
};

// One short instruction line per item type — plain-spoken, exam-appropriate.
const INSTRUCTION = {
  'listen-meaning': 'Listen, then choose the meaning',
  'listen-choice': 'Listen, then choose the word you heard',
  'meaning-mc': 'Choose the meaning',
  cloze: 'Choose the word that fills the blank',
  antonym: 'Choose the opposite',
  synonym: 'Choose the word that means the same',
  'measure-word': 'Choose the measure word',
  'pick-character': 'Choose the character',
  'sentence-builder': 'Put the words in order',
};

// How the four options render, by item type.
//   'text'         → full-width English tiles (stacked)
//   'hanzi'        → 2-col grid of bare hanzi
//   'hanzi-pinyin' → 2-col grid of hanzi + pinyin
function optionKindFor(type) {
  if (type === 'listen-meaning' || type === 'meaning-mc') return 'text';
  if (type === 'antonym' || type === 'synonym') return 'hanzi-pinyin';
  return 'hanzi'; // listen-choice, cloze, measure-word, pick-character
}

const FLASH_MS = 780;       // how long the right/wrong flash holds before advancing
const WARN_SECONDS = 30;    // timer chip turns urgent under this
const fmtClock = (s) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;
const arraysEqual = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);

// Feedback classes for a graded option tile (defined globally in tokens.css) —
// the pop/sink + check-badge beat, same as the Study cards.
const optClass = (showCorrect, showWrong) =>
  'mn-opt' + (showCorrect ? ' mn-opt-correct' : showWrong ? ' mn-opt-wrong' : '');

// Shared option-tile background/border for a graded state.
function optColors(showCorrect, showWrong) {
  const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
  const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
    : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
      : 'var(--mn-surface-2)';
  return { border, bg };
}

// ── Play button (pure-audio prompt) ──────────────────────────────────────────
// Listening items have nothing to read, so the tap target is a circular audio
// button — the established pattern for pure-listening drills. Reading items keep
// the convention of making the hanzi itself the tap target (no separate icon).
function PlayButton({ onClick, color, size = 100 }) {
  const { t } = useUiLanguage();
  return (
    <button
      onClick={onClick}
      aria-label={t('Play audio')}
      style={{
        width: size, height: size, borderRadius: '50%',
        background: `color-mix(in oklab, ${color} 14%, transparent)`,
        color, display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'transform 160ms ease',
      }}
      onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
      onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
    >
      <svg width={size * 0.42} height={size * 0.42} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M4 9v6h4l5 4V5L8 9H4z" />
        <path d="M16 8a4.5 4.5 0 0 1 0 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </button>
  );
}

// ── One multiple-choice exam item ────────────────────────────────────────────
// Renders the engine item's prompt + options. Tapping an option locks it, flashes
// correct/incorrect, then reports the chosen index up so the parent records it and
// advances. Keyed by item id in the parent, so it remounts fresh per question.
function ExamMcItem({ item, color, onDone, onPick }) {
  const [picked, setPicked] = useState(null); // chosen option index | null
  const pickedRef = useRef(null);
  const advanceTimer = useRef(null);
  // Clear a pending advance if this item unmounts first (e.g. the section timer
  // expires mid-flash and auto-submits) — otherwise the stale timeout would fire
  // onDone after unmount and double-advance the parent.
  useEffect(() => () => clearTimeout(advanceTimer.current), []);
  const word = item.wordId ? VOCAB_BY_ID[item.wordId] : null;
  const kind = optionKindFor(item.type);
  const isListening = item.type === 'listen-meaning' || item.type === 'listen-choice';

  // Auto-play the prompt audio once for listening items.
  const playedRef = useRef(false);
  useEffect(() => {
    if (!isListening || playedRef.current) return undefined;
    playedRef.current = true;
    const t = setTimeout(() => speak(item.prompt.audio), 200);
    return () => clearTimeout(t);
  }, [item.id, isListening, item.prompt.audio]);

  const choose = useCallback((i) => {
    if (pickedRef.current != null) return;
    pickedRef.current = i;
    setPicked(i);
    onPick(i); // record now — survives a section auto-submit that fires during the flash
    advanceTimer.current = setTimeout(() => onDone(), FLASH_MS);
  }, [onPick, onDone]);

  // Number-key selection (1..N), until answered.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (pickedRef.current != null) return;
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key < '1' || e.key > '9') return;
      const i = e.key.charCodeAt(0) - 49;
      if (i >= item.options.length) return;
      e.preventDefault();
      choose(i);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item.options.length, choose]);

  // Play the isolated headword (reading prompts make the hanzi the tap target).
  const playWord = () => { if (word) speak(word.hanzi); };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, width: '100%' }}>
      <div className="mn-body" style={{ fontSize: 15, color, fontWeight: 600, textAlign: 'center' }}>
        {INSTRUCTION[item.type]}
      </div>

      {/* Prompt */}
      {isListening ? (
        <PlayButton onClick={() => speak(item.prompt.audio)} color={color} />
      ) : item.type === 'cloze' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
          <div className="mn-hanzi" style={{ fontSize: 30, lineHeight: 1.55, textAlign: 'center', maxWidth: 460 }}>
            {renderCloze(item.prompt.sentence, color)}
          </div>
          {item.prompt.english && <div className="mn-gloss" style={{ textAlign: 'center' }}>{item.prompt.english}</div>}
        </div>
      ) : item.type === 'pick-character' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
          <div className="mn-title-2" style={{ textAlign: 'center' }}>{item.prompt.english}</div>
          {item.prompt.pinyin && <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{item.prompt.pinyin}</div>}
        </div>
      ) : (
        // meaning-mc, antonym, synonym, measure-word — a hanzi prompt (tap to play).
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <button onClick={playWord} className="mn-hanzi"
            style={{ fontSize: 56, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
            {item.prompt.hanzi}
          </button>
          <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{item.prompt.pinyin}</div>
          {item.prompt.english && (item.type === 'antonym' || item.type === 'synonym' || item.type === 'measure-word') && (
            <div className="mn-gloss" style={{ fontSize: 16 }}>{item.prompt.english}</div>
          )}
        </div>
      )}

      {/* Options */}
      {kind === 'text' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          {item.options.map((opt, i) => {
            const showCorrect = picked != null && opt.correct;
            const showWrong = picked === i && !opt.correct;
            const { border, bg } = optColors(showCorrect, showWrong);
            return (
              <button key={i} onClick={() => choose(i)} disabled={picked != null}
                className={optClass(showCorrect, showWrong)}
                style={{
                  padding: '14px 16px', borderRadius: 14, background: bg,
                  border: `2px solid ${border}`, color: 'var(--mn-text)',
                  fontSize: 16, fontWeight: 500, textAlign: 'center',
                  transition: 'border-color 200ms ease, background 200ms ease',
                  cursor: picked != null ? 'default' : 'pointer',
                }}>
                {opt.text}
              </button>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
          {item.options.map((opt, i) => {
            const showCorrect = picked != null && opt.correct;
            const showWrong = picked === i && !opt.correct;
            const { border, bg } = optColors(showCorrect, showWrong);
            return (
              <button key={i} onClick={() => choose(i)} disabled={picked != null}
                className={optClass(showCorrect, showWrong)}
                style={{
                  padding: '16px 12px', borderRadius: 14, background: bg,
                  border: `2px solid ${border}`, color: 'var(--mn-text)',
                  display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                  transition: 'border-color 200ms ease, background 200ms ease',
                  cursor: picked != null ? 'default' : 'pointer',
                }}>
                <span className="mn-hanzi" style={{ fontSize: 30, fontWeight: 400, lineHeight: 1.1 }}>{opt.text}</span>
                {kind === 'hanzi-pinyin' && opt.pinyin && (
                  <span className="mn-mono mn-caption">{opt.pinyin}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Render a blanked cloze sentence, tinting the ＿＿ gap in the section colour.
function renderCloze(sentence, color) {
  const parts = String(sentence).split('＿＿');
  return parts.map((p, i) => (
    <span key={i}>
      {p}
      {i < parts.length - 1 && <span style={{ color, fontWeight: 500 }}>＿＿</span>}
    </span>
  ));
}

// ── Sentence-builder exam item ───────────────────────────────────────────────
// Tap the scrambled word tiles into order; grades on full placement, flashes, then
// reports the placed order up. Tapping a placed tile pops it back (while unlocked).
function ExamBuilderItem({ item, color, onDone, onPick }) {
  const [placed, setPlaced] = useState([]); // rack indices, in tap order
  const [result, setResult] = useState(null); // null | boolean
  const lockedRef = useRef(false);
  const advanceTimer = useRef(null);
  // Cancel a pending advance if the section auto-submits mid-flash (see ExamMcItem).
  useEffect(() => () => clearTimeout(advanceTimer.current), []);
  const used = new Set(placed);
  const target = item.answer;

  const finish = useCallback((placedValues) => {
    lockedRef.current = true;
    const ok = arraysEqual(placedValues, target);
    setResult(ok);
    onPick(placedValues); // record now — survives a section auto-submit during the flash (see ExamMcItem)
    advanceTimer.current = setTimeout(() => onDone(), FLASH_MS + 140);
  }, [onPick, onDone, target]);

  const tapTile = (idx) => {
    if (lockedRef.current || used.has(idx) || placed.length >= target.length) return;
    const next = [...placed, idx];
    setPlaced(next);
    if (next.length === target.length) {
      finish(next.map(i => item.tiles[i]));
      const zh = `${target.join('')}${item.prompt?.trailing || ''}`;
      speakSentence(zh);
    } else {
      speak(item.tiles[idx]);
    }
  };
  const popPlaced = (pos) => { if (!lockedRef.current) setPlaced(placed.filter((_, i) => i !== pos)); };

  // Keyboard: 1..N place, Backspace pop.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || lockedRef.current) return;
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Backspace') { e.preventDefault(); setPlaced(p => p.slice(0, -1)); return; }
      if (e.key < '1' || e.key > '9') return;
      const n = e.key.charCodeAt(0) - 49;
      if (n >= item.tiles.length) return;
      e.preventDefault();
      tapTile(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const slotBorder = result == null ? 'var(--mn-text-3)' : result ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, width: '100%' }}>
      <div className="mn-body" style={{ fontSize: 15, color, fontWeight: 600, textAlign: 'center' }}>
        {INSTRUCTION['sentence-builder']}
      </div>
      <div className="mn-gloss" style={{ textAlign: 'center' }}>{item.prompt.english}</div>

      {/* Answer slots — tap a filled slot to pop it back (while unlocked). */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {Array.from({ length: target.length }).map((_, pos) => {
          const tileIdx = placed[pos];
          const filled = tileIdx != null;
          return (
            <button key={pos} onClick={() => filled && popPlaced(pos)} disabled={!filled || result != null}
              style={{
                minWidth: 48, height: 48, padding: '0 8px', borderRadius: 10,
                border: `2px solid color-mix(in oklab, ${slotBorder} ${filled ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && result == null ? 'pointer' : 'default',
              }}>
              <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{filled ? item.tiles[tileIdx] : ''}</span>
            </button>
          );
        })}
      </div>

      {/* Tile rack */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {item.tiles.map((t, idx) => (
          <button key={idx} onClick={() => tapTile(idx)} disabled={used.has(idx) || result != null}
            style={{
              minWidth: 48, height: 48, padding: '0 12px', borderRadius: 10,
              background: 'var(--mn-surface-2)', border: '2px solid transparent',
              color: 'var(--mn-text)', opacity: used.has(idx) ? 0.28 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: used.has(idx) || result != null ? 'default' : 'pointer',
              transition: 'opacity 160ms ease',
            }}>
            <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{t}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── The screen ───────────────────────────────────────────────────────────────
// Phases: 'intro' (pick level) → 'interstitial' (section preview) → 'exam'
// (answering) → repeat per section → 'results'. `onProGate(level)` routes a locked
// HSK 2/3 pick to the Paywall (owned by MinimalApp).
export default function MockExam({ onExit, isDesktop, onProGate = null }) {
  const [phase, setPhase] = useState('intro');
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [exam, setExam] = useState(null);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [itemIndex, setItemIndex] = useState(0);
  const [sectionEndsAt, setSectionEndsAt] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const [result, setResult] = useState(null);
  const [abandoning, setAbandoning] = useState(false);

  // Responses accumulate in a ref (keyed by item id) so the final score reads the
  // last answer without waiting on a state flush; startRef stamps the wall-clock
  // start of the first section for the total-duration figure.
  const responsesRef = useRef({});
  const startRef = useRef(null);
  const finishedRef = useRef(false); // one sitting = at most one scored result

  const sectionKeys = useMemo(() => (exam ? Object.keys(exam.sections) : []), [exam]);
  const section = exam ? exam.sections[sectionKeys[sectionIndex]] : null;
  const item = section ? section.items[itemIndex] : null;
  const color = section ? SECTION_COLOR[section.key] : 'var(--mn-tint)';

  // ── Start / advance ──
  const startExam = () => {
    if (isHskLevelLocked(selectedLevel)) { onProGate?.(selectedLevel); return; }
    const ex = generateExam(selectedLevel);
    responsesRef.current = {};
    startRef.current = null;
    finishedRef.current = false;
    setExam(ex);
    setSectionIndex(0);
    setItemIndex(0);
    setSectionEndsAt(null);
    setResult(null);
    setPhase('interstitial');
  };

  const beginSection = useCallback(() => {
    if (!section) return;
    if (startRef.current == null) startRef.current = Date.now();
    setSectionEndsAt(Date.now() + section.seconds * 1000);
    setNow(Date.now());
    setPhase('exam');
  }, [section]);

  const finishExam = useCallback(() => {
    if (!exam || finishedRef.current) return;
    finishedRef.current = true;
    const durationSec = startRef.current ? Math.round((Date.now() - startRef.current) / 1000) : 0;
    const r = scoreExam(exam, responsesRef.current, { durationSec });
    setResult(r);
    setPhase('results');
    // Persistence — the single call site. Completed sittings only; an abandoned
    // exam never reaches here, so it's never saved (saveMockExamResult dedupes by
    // dateISO+seed+level and caps the synced history).
    try { saveMockExamResult(r); } catch { /* storage unavailable — non-fatal */ }
    try {
      const credited = creditMockExamEvidence(exam, responsesRef.current);
      incrementDailyWordCount(credited?.credited || 0);
    } catch { /* soft SRS write — non-fatal */ }
  }, [exam]);

  const nextSection = useCallback(() => {
    const ns = sectionIndex + 1;
    if (ns < sectionKeys.length) {
      setSectionIndex(ns);
      setItemIndex(0);
      setSectionEndsAt(null);
      setPhase('interstitial');
    } else {
      finishExam();
    }
  }, [sectionIndex, sectionKeys.length, finishExam]);

  // Record an answer the instant it's picked — SYNCHRONOUSLY, before the right/wrong
  // flash and the delayed advance. If the section wall-clock deadline passes during
  // that flash, the item unmounts and its pending advance timer is cleared, so its
  // onDone never fires; recording here means the answer is still scored instead of
  // being silently dropped. Keyed by item id, so a re-record with the same value is
  // a harmless no-op. (See ExamMcItem/ExamBuilderItem, which call this at pick time.)
  const recordResponse = useCallback((response) => {
    if (item) responsesRef.current[item.id] = response;
  }, [item]);

  // Advance to the next item (or next section). The response was already recorded at
  // pick time by recordResponse, so this only moves the cursor — it never grades.
  const handleItemDone = useCallback(() => {
    if (section && itemIndex + 1 < section.items.length) setItemIndex(i => i + 1);
    else nextSection();
  }, [section, itemIndex, nextSection]);

  // Timer tick + wall-clock auto-submit. Runs only during the answering phase.
  useEffect(() => {
    if (phase !== 'exam' || sectionEndsAt == null) return undefined;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= sectionEndsAt) nextSection(); // section time up → auto-submit the rest
    };
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [phase, sectionEndsAt, nextSection]);

  const abandon = () => {
    if (phase === 'intro') { onExit?.(); return; }
    if (phase === 'results') { onExit?.(); return; }
    setAbandoning(true);
  };

  // Phase-level keyboard: Esc abandons/exits; Enter/Space begins a section or, on
  // results, returns. Item-level number keys live inside the item components.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.key === 'Escape') { e.preventDefault(); if (!abandoning) abandon(); return; }
      if (e.key === 'Enter' || e.key === ' ') {
        if (phase === 'interstitial') { e.preventDefault(); beginSection(); }
        else if (phase === 'results') { e.preventDefault(); onExit?.(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // no deps — always reads current phase/handlers

  const remaining = sectionEndsAt != null ? Math.max(0, Math.ceil((sectionEndsAt - now) / 1000)) : 0;

  return (
    <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': color }}>
      {/* Session band: back + (during a section) timer + progress */}
      <div style={{ flex: '0 0 auto', padding: isDesktop ? '16px 20px 0' : '10px 16px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', maxWidth: 720, margin: '0 auto', width: '100%' }}>
          <button onClick={abandon} aria-label="Exit mock exam"
            style={{ fontSize: 26, lineHeight: 1, color: 'var(--mn-text-3)', padding: '4px 10px 8px 0', background: 'transparent' }}>‹</button>
          <div style={{ flex: 1 }} />
          {phase === 'exam' && section && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span className="mn-mono mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>
                {itemIndex + 1}/{section.items.length}
              </span>
              <span className="mn-mono" style={{
                fontSize: 13, fontWeight: 600, padding: '3px 10px', borderRadius: 999,
                color: remaining <= WARN_SECONDS ? 'var(--mn-danger)' : 'var(--mn-text-2)',
                background: remaining <= WARN_SECONDS
                  ? 'color-mix(in oklab, var(--mn-danger) 14%, transparent)'
                  : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
              }}>{fmtClock(remaining)}</span>
            </div>
          )}
        </div>
      </div>

      {phase === 'intro' && (
        <IntroScreen
          isDesktop={isDesktop}
          selectedLevel={selectedLevel}
          onSelectLevel={setSelectedLevel}
          onStart={startExam}
        />
      )}

      {phase === 'interstitial' && section && (
        <SectionInterstitial
          isDesktop={isDesktop}
          section={section}
          index={sectionIndex}
          total={sectionKeys.length}
          color={color}
          onBegin={beginSection}
        />
      )}

      {phase === 'exam' && item && (
        <div className="mn-stage-card">
          <div className="mn-card-lg" style={{ padding: isDesktop ? '30px 24px 26px' : '22px 18px 20px', width: '100%', maxWidth: 460 }}>
            {item.type === 'sentence-builder'
              ? <ExamBuilderItem key={item.id} item={item} color={color} onDone={handleItemDone} onPick={recordResponse} />
              : <ExamMcItem key={item.id} item={item} color={color} onDone={handleItemDone} onPick={recordResponse} />}
          </div>
        </div>
      )}

      {phase === 'results' && result && (
        <ResultsScreen isDesktop={isDesktop} exam={exam} result={result} onBack={() => onExit?.()} />
      )}

      <div className="mn-stage-tail" aria-hidden="true" />

      {abandoning && (
        <ConfirmDialog
          title="Leave the exam?"
          tone="danger"
          body="You're partway through. If you leave now, this attempt won't be saved."
          confirmLabel="Leave"
          cancelLabel="Keep going"
          onConfirm={() => { setAbandoning(false); onExit?.(); }}
          onCancel={() => setAbandoning(false)}
        />
      )}
    </div>
  );
}

// ── Intro: pick a level, preview the structure ───────────────────────────────
function IntroScreen({ isDesktop, selectedLevel, onSelectLevel, onStart }) {
  const { t } = useUiLanguage();
  const bp = EXAM_BLUEPRINTS[selectedLevel];
  const totalItems = bp.sections.reduce((n, s) => n + s.items, 0);
  const locked = isHskLevelLocked(selectedLevel);

  return (
    <div className="mn-stage-card">
      <div className="mn-card-lg" style={{ padding: isDesktop ? '32px 26px 26px' : '24px 18px 22px', width: '100%', maxWidth: 460, textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
          <div className="mn-hanzi" style={{ fontSize: 44, lineHeight: 1, color: 'var(--mn-tint)' }} aria-hidden="true">考</div>
          <div>
            <div className="mn-title-1">{t('Mock exam')}</div>
            <div className="mn-caption" style={{ marginTop: 4, maxWidth: 340, lineHeight: 1.5 }}>
              A timed, exam-style run — sections, a countdown, one shot per question. Sit it end to end.
            </div>
          </div>

          {/* Level picker */}
          <div style={{ display: 'flex', gap: 8, width: '100%' }}>
            {[1, 2, 3].map((lvl) => {
              const active = selectedLevel === lvl;
              const lvlLocked = isHskLevelLocked(lvl);
              return (
                <button key={lvl} onClick={() => onSelectLevel(lvl)}
                  className="mn-pressable"
                  style={{
                    flex: 1, padding: '12px 8px', borderRadius: 14,
                    border: `1px solid ${active ? 'var(--mn-selection-border)' : 'transparent'}`,
                    background: active ? 'var(--mn-selection-bg)' : 'var(--mn-surface-2)',
                    boxShadow: 'none',
                    color: 'var(--mn-text)', cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                  }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 15, fontWeight: 600 }}>
                    HSK {lvl}
                    {lvlLocked && <LockGlyph size={12} />}
                  </span>
                  <span className="mn-caption" style={{ fontSize: 11 }}>{lvl === 1 ? 'Free' : 'Pro'}</span>
                </button>
              );
            })}
          </div>

          {/* Structure preview for the selected level */}
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {bp.sections.map((s) => (
              <div key={s.key} style={{
                display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px',
                borderRadius: 12, background: 'var(--mn-surface-2)', textAlign: 'left',
              }}>
                <span className="mn-hanzi" style={{ fontSize: 18, color: SECTION_COLOR[s.key], width: 26 }}>{s.label}</span>
                <span style={{ flex: 1, fontSize: 15, fontWeight: 500 }}>{SECTION_EN[s.key]}</span>
                <span className="mn-mono mn-caption">{s.items} Q</span>
                <span className="mn-mono mn-caption" style={{ color: 'var(--mn-text-3)', minWidth: 44, textAlign: 'right' }}>{fmtClock(s.seconds)}</span>
              </div>
            ))}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 6px', marginTop: 2 }}>
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{totalItems} questions</span>
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>about {bp.minutes} min</span>
            </div>
          </div>

          <button className="mn-cta" onClick={onStart} style={{ width: '100%' }}>
            {locked ? `Unlock HSK ${selectedLevel}` : `Start HSK ${selectedLevel} mock`}
          </button>
          <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>Practice estimate, not an official score.</div>
        </div>
      </div>
    </div>
  );
}

// ── Section transition interstitial ──────────────────────────────────────────
function SectionInterstitial({ isDesktop, section, index, total, color, onBegin }) {
  return (
    <div className="mn-stage-card">
      <div className="mn-card-lg" style={{ padding: isDesktop ? '34px 24px 28px' : '26px 18px 22px', width: '100%', maxWidth: 420, textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div className="mn-hanzi" style={{ fontSize: 46, lineHeight: 1, color }} aria-hidden="true">{section.label}</div>
          <div>
            <div className="mn-caption" style={{ marginBottom: 2 }}>Section {index + 1} of {total}</div>
            <div className="mn-title-2" style={{ color, fontWeight: 700 }}>{SECTION_EN[section.key]}</div>
          </div>
          <div style={{
            display: 'flex', gap: 26, padding: '14px 26px', borderRadius: 16,
            background: `color-mix(in oklab, ${color} 12%, var(--mn-surface-2))`,
          }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1 }}>{section.items.length}</div>
              <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>questions</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div className="mn-mono" style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1, color }}>{fmtClock(section.seconds)}</div>
              <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>on the clock</div>
            </div>
          </div>
          <div className="mn-caption" style={{ color: 'var(--mn-text-3)', maxWidth: 320, lineHeight: 1.5 }}>
            The timer starts when you begin and can't be paused. When it runs out the section submits on its own.
          </div>
          <button className="mn-cta" onClick={onBegin} style={{ marginTop: 2 }}>Begin section</button>
        </div>
      </div>
    </div>
  );
}

// ── Results ──────────────────────────────────────────────────────────────────
function ResultsScreen({ isDesktop, exam, result, onBack }) {
  const { t } = useUiLanguage();
  const v = verdict(result);
  const vColor = v.passed ? 'var(--mn-success)' : 'var(--mn-danger)';
  const pct = result.scaledMax > 0 ? Math.round((result.scaledTotal / result.scaledMax) * 100) : 0;

  return (
    <div className="mn-stage-card">
      <div className="mn-card-lg" style={{ padding: isDesktop ? '32px 26px 26px' : '24px 18px 22px', width: '100%', maxWidth: 460, textAlign: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div className="mn-caption">HSK {result.level} mock · complete</div>

          {/* Scaled total */}
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
            padding: '16px 30px', borderRadius: 18,
            background: `color-mix(in oklab, ${vColor} 12%, var(--mn-surface-2))`,
          }}>
            <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.1, color: 'var(--mn-text)' }}>
              {result.scaledTotal}<span style={{ fontSize: 20, color: 'var(--mn-text-3)' }}> / {result.scaledMax}</span>
            </div>
            <div className="mn-mono mn-caption" style={{ color: vColor }}>{pct}%</div>
          </div>

          <div>
            <div className="mn-title-2" style={{ color: vColor, fontWeight: 700 }}>{v.line}</div>
            <div className="mn-caption" style={{ marginTop: 4 }}>{v.caption}</div>
          </div>

          {/* Per-section bars */}
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12, marginTop: 2 }}>
            {Object.keys(exam.sections).map((key) => {
              const sec = result.sections[key];
              const c = SECTION_COLOR[key];
              return (
                <div key={key} style={{ width: '100%' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                    <span style={{ fontSize: 14, fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span className="mn-hanzi" style={{ color: c, fontSize: 15 }}>{exam.sections[key].label}</span>
                      {SECTION_EN[key]}
                    </span>
                    <span className="mn-mono mn-caption" style={{ color: 'var(--mn-text-2)' }}>
                      {sec.raw}/{sec.items} · {sec.scaled}
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 999, overflow: 'hidden', background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)' }}>
                    <div style={{ height: '100%', width: `${sec.scaled}%`, borderRadius: 999, background: c, transition: 'width .5s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>

          <button className="mn-cta" onClick={onBack} style={{ width: '100%', marginTop: 4 }}>{t('Back')}</button>
        </div>
      </div>
    </div>
  );
}

// Monochrome stroke padlock — matches the app's line-icon system.
function LockGlyph({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}
