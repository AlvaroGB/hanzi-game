// ── Tone Gym — unanchored ear-training ───────────────────────────────────────
// A vocabulary-INDEPENDENT listening drill for the raw building blocks of Mandarin
// sound. Two clearly separated exercises:
//   • Tones  — one syllable across its tones; you pick the tone you heard.
//   • Sounds — minimal pairs (b/p, s/sh, -an/-ang, u/ü …); you pick which you heard.
// Every option is a real pre-baked Grok recording (see scripts/generate-syllable-
// audio.mjs), so a wrong option is heard, never inferred — and because it isn't
// tied to HSK vocabulary, beginners can train pure perception from day one.
//
// Standalone flow (mounted by MinimalApp like Sentence Bloom), not a Study card:
// it has no SRS identity and never touches the review scheduler.

import { useCallback, useEffect, useRef, useState } from 'react';
import { SYLLABLES, TONE_SETS, SOUND_SETS } from '../constants/toneDrills.js';
import { speakSyllable } from './audio.js';

const TONE_NAME = { 1: 'First (ˉ)', 2: 'Second (ˊ)', 3: 'Third (ˇ)', 4: 'Fourth (ˋ)' };
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const sample = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Build one trial. `tones` picks a base and N of its tones as options; `sounds`
// picks a minimal-pair set and uses both members. Either way, `target` is the id
// to play and `options` are the ids shown (shuffled), one of them the target.
export function buildTrial(exercise, toneCount, prevTarget) {
  if (exercise === 'sounds') {
    let set = sample(SOUND_SETS);
    // Avoid repeating the exact same prompt twice in a row when we can.
    for (let i = 0; i < 4 && set.options.includes(prevTarget); i++) set = sample(SOUND_SETS);
    const target = sample(set.options);
    return { target, options: shuffle(set.options), note: set.note };
  }
  let set = sample(TONE_SETS);
  for (let i = 0; i < 4 && set.id === (prevTarget && SYLLABLES[prevTarget]?.base); i++) set = sample(TONE_SETS);
  const target = sample(set.options);
  const others = shuffle(set.options.filter(id => id !== target)).slice(0, Math.max(1, toneCount - 1));
  return { target, options: shuffle([target, ...others]), note: `${SYLLABLES[target].base} · tones` };
}

export default function ToneGym({ onExit, isDesktop }) {
  const [exercise, setExercise] = useState('tones'); // 'tones' | 'sounds'
  const [toneCount, setToneCount] = useState(2);       // 2 | 3 | 4 (tones only)
  const [trial, setTrial] = useState(() => buildTrial('tones', 2, null));
  const [picked, setPicked] = useState(null);          // syllable id | null
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [audioMissing, setAudioMissing] = useState(false);
  const playedRef = useRef(false);

  const play = useCallback(async (id) => {
    const ok = await speakSyllable(id, { wait: false });
    if (!ok) setAudioMissing(true);
  }, []);

  // Auto-play the target once per trial.
  useEffect(() => {
    playedRef.current = false;
    const t = setTimeout(() => { if (!playedRef.current) { playedRef.current = true; play(trial.target); } }, 220);
    return () => clearTimeout(t);
  }, [trial, play]);

  const next = useCallback(() => {
    setPicked(null);
    setTrial(t => buildTrial(exercise, toneCount, t.target));
  }, [exercise, toneCount]);

  const pick = (id) => {
    if (picked) return;
    const correct = id === trial.target;
    setPicked(id);
    setScore(s => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
  };

  // Switching exercise or difficulty resets to a fresh trial.
  const switchExercise = (ex) => { if (ex === exercise) return; setExercise(ex); setPicked(null); setTrial(buildTrial(ex, toneCount, null)); };
  const switchCount = (n) => { if (n === toneCount) return; setToneCount(n); if (exercise === 'tones') { setPicked(null); setTrial(buildTrial('tones', n, null)); } };

  // Keyboard: 1..N pick, Space replay, Enter next (after answering), Esc exit.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
      if (e.key === ' ') { e.preventDefault(); play(trial.target); return; }
      if (picked) { if (e.key === 'Enter') { e.preventDefault(); next(); } return; }
      if (/^[1-9]$/.test(e.key)) {
        const i = e.key.charCodeAt(0) - 49;
        if (i < trial.options.length) { e.preventDefault(); pick(trial.options[i]); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const accuracy = score.total ? Math.round((score.correct / score.total) * 100) : 0;
  const optionCount = exercise === 'tones' ? toneCount : 2;

  return (
    <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': 'var(--mn-skill-phonetics)' }}>
      {/* Session band: back + score */}
      <div style={{ flex: '0 0 auto', padding: isDesktop ? '16px 20px 0' : '10px 16px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', maxWidth: 720, margin: '0 auto', width: '100%' }}>
          <button onClick={onExit} aria-label="Exit Tone Gym"
            style={{ fontSize: 26, lineHeight: 1, color: 'var(--mn-text-3)', padding: '4px 10px 8px 0', background: 'transparent' }}>‹</button>
          <div style={{ flex: 1 }} />
          <span className="mn-mono mn-caption" style={{ color: 'var(--mn-text-3)', fontSize: 12 }}>
            {score.correct}/{score.total}{score.total ? ` · ${accuracy}%` : ''}
          </span>
        </div>
      </div>

      <div className="mn-stage-card">
        <div className="mn-card-lg" style={{ padding: isDesktop ? '32px 24px 26px' : '22px 18px 20px', width: '100%', maxWidth: 460, textAlign: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
            <div>
              <div className="mn-title-2" style={{ color: 'var(--mn-skill-phonetics)', fontWeight: 700 }}>Tone Gym</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                {exercise === 'tones' ? 'Listen, then pick the tone you hear' : 'Listen, then pick the sound you hear'}
              </div>
            </div>

            {/* Exercise + difficulty selectors — the two exercises are the headline choice. */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Seg on={exercise === 'tones'} onClick={() => switchExercise('tones')}>Tones</Seg>
              <Seg on={exercise === 'sounds'} onClick={() => switchExercise('sounds')}>Sounds</Seg>
            </div>
            {exercise === 'tones' && (
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span className="mn-caption" style={{ fontSize: 12 }}>Options</span>
                {[2, 3, 4].map(n => (
                  <Seg key={n} small on={toneCount === n} onClick={() => switchCount(n)}>{n}</Seg>
                ))}
              </div>
            )}

            {/* Play button */}
            <button
              onClick={() => play(trial.target)}
              aria-label="Play sound"
              style={{
                width: 104, height: 104, borderRadius: '50%',
                background: 'color-mix(in oklab, var(--mn-skill-phonetics) 14%, transparent)',
                color: 'var(--mn-skill-phonetics)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'transform 160ms ease', marginTop: 2,
              }}
              onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
              onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
            >
              <svg width="44" height="44" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M4 9v6h4l5 4V5L8 9H4z" />
                <path d="M16 8a4.5 4.5 0 0 1 0 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </button>

            {audioMissing && (
              <div className="mn-caption" style={{ color: 'var(--mn-warn)', maxWidth: 340, lineHeight: 1.5 }}>
                Recordings aren't generated yet. Run <span className="mn-mono">scripts/generate-syllable-audio.mjs</span> with your XAI_API_KEY to bake them.
              </div>
            )}

            {/* Options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
              {trial.options.map((id, i) => {
                const syl = SYLLABLES[id];
                const isTarget = id === trial.target;
                const showCorrect = picked && isTarget;
                const showWrong = picked === id && !isTarget;
                const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
                const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                  : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                    : 'var(--mn-surface-2)';
                // A div (not a button) so the per-option replay control below can
                // stay interactive after answering — nesting a button inside a
                // disabled button would swallow its clicks.
                return (
                  <div
                    key={id}
                    role="button"
                    tabIndex={picked ? -1 : 0}
                    aria-disabled={!!picked}
                    onClick={() => pick(id)}
                    onKeyDown={(e) => { if (!picked && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(id); } }}
                    style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                      padding: '16px', borderRadius: 14, background: bg,
                      border: `2px solid ${border}`, color: 'var(--mn-text)',
                      transition: 'border-color 200ms ease, background 200ms ease',
                      cursor: picked ? 'default' : 'pointer',
                    }}
                  >
                    <span className="mn-mono mn-caption" style={{ minWidth: 16, textAlign: 'right', color: 'var(--mn-text-3)' }}>{i + 1}</span>
                    <span style={{ fontSize: 26, fontWeight: 600 }}>{syl.pinyin}</span>
                    {picked && exercise === 'tones'
                      ? <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{TONE_NAME[syl.tone]}</span>
                      : null}
                    {/* Replay any option once answered, so wrong picks become a learning moment. */}
                    {picked && (
                      <button type="button" onClick={(e) => { e.stopPropagation(); play(id); }} aria-label={`Replay ${syl.pinyin}`}
                        style={{ marginLeft: 'auto', color: 'var(--mn-text-3)', background: 'transparent', display: 'inline-flex' }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /></svg>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {picked && (
              <button className="mn-cta mn-enter" style={{ marginTop: 2 }} onClick={next}>Next</button>
            )}
          </div>
        </div>
      </div>

      <div className="mn-stage-tail" aria-hidden="true" />

      {/* Desktop hint bar */}
      {isDesktop && (
        <div style={{ flex: '0 0 auto', display: 'flex', justifyContent: 'center', gap: 18, padding: '0 20px 24px', fontSize: 12, color: 'var(--mn-text-3)', flexWrap: 'wrap' }}>
          <span><Kbd>1</Kbd>{optionCount > 1 ? <>…<Kbd>{optionCount}</Kbd></> : null} pick</span>
          <span><Kbd>Space</Kbd> replay</span>
          {picked && <span><Kbd>Enter</Kbd> next</span>}
          <span><Kbd>Esc</Kbd> exit</span>
        </div>
      )}
    </div>
  );
}

function Seg({ on, small, onClick, children }) {
  return (
    <button onClick={onClick} className="mn-pressable" style={{
      padding: small ? '4px 10px' : '7px 16px', borderRadius: 999, fontSize: small ? 13 : 14, fontWeight: 600,
      background: on ? 'color-mix(in oklab, var(--mn-skill-phonetics) 18%, transparent)' : 'var(--mn-surface-2)',
      color: on ? 'var(--mn-skill-phonetics)' : 'var(--mn-text-2)',
      border: `1px solid ${on ? 'color-mix(in oklab, var(--mn-skill-phonetics) 40%, transparent)' : 'transparent'}`,
    }}>{children}</button>
  );
}

function Kbd({ children }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 18, height: 18, padding: '0 4px', marginRight: 4, borderRadius: 4,
      background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
      fontFamily: 'var(--mn-font-mono)', fontSize: 11, color: 'var(--mn-text-2)',
    }}>{children}</kbd>
  );
}
