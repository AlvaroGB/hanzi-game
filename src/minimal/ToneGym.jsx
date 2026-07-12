// ── Tone Gym — unanchored ear-training ───────────────────────────────────────
// A vocabulary-INDEPENDENT listening drill for the raw building blocks of Mandarin
// sound. Each trial is EITHER a tone contrast (one syllable across its tones) or a
// minimal sound pair (b/p, s/sh, -an/-ang, u/ü …) — mixed automatically, no
// selectors. Every option is a real pre-baked Grok recording, so a wrong option
// is heard, never inferred; being untied to HSK vocabulary, beginners can train
// pure perception from day one.
//
// Difficulty adapts on its own (we pick what fits the learner, they don't choose):
// starts at 2 options, climbs to 3 then 4 as they string correct answers together,
// and eases back if they slip. Level persists across sessions. Sound pairs are
// inherently binary, so higher levels lean toward tone trials (which carry >2
// options) while still mixing sounds in.
//
// Standalone flow (mounted by MinimalApp like Sentence Bloom), not a Study card:
// it has no SRS identity and never touches the review scheduler.

import { useCallback, useEffect, useRef, useState } from 'react';
import { SYLLABLES, TONE_SETS, SOUND_SETS } from '../constants/toneDrills.js';
import { speakSyllable } from './audio.js';

// Tone CONTOUR, not ordinal — "rising" teaches the shape; "Second" teaches nothing.
const CONTOUR = { 1: 'high', 2: 'rising', 3: 'dipping', 4: 'falling' };
const LEVEL_KEY = 'hanzi_tonegym_level';
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const sample = (arr) => arr[Math.floor(Math.random() * arr.length)];

const readLevel = () => {
  try { const n = parseInt(localStorage.getItem(LEVEL_KEY) || '', 10); return Number.isFinite(n) ? Math.min(4, Math.max(2, n)) : 2; }
  catch { return 2; }
};
const writeLevel = (n) => { try { localStorage.setItem(LEVEL_KEY, String(n)); } catch { /* ignore */ } };

// One tone trial: N tones of a single base (target + N-1 others), so only the tone
// distinguishes the options. `prevBase` avoids repeating the same base back-to-back.
export function buildToneTrial(optionCount, prevBase = null) {
  let set = sample(TONE_SETS);
  for (let i = 0; i < 4 && set.id === prevBase; i++) set = sample(TONE_SETS);
  const target = sample(set.options);
  const n = Math.max(1, Math.min(optionCount, set.options.length) - 1);
  const others = shuffle(set.options.filter(id => id !== target)).slice(0, n);
  return { target, options: shuffle([target, ...others]), kind: 'tone', base: set.id };
}

// One sound trial: a minimal pair (always 2 — it's a binary contrast).
export function buildSoundTrial(prevTarget = null) {
  let set = sample(SOUND_SETS);
  for (let i = 0; i < 4 && set.options.includes(prevTarget); i++) set = sample(SOUND_SETS);
  const target = sample(set.options);
  return { target, options: shuffle(set.options), kind: 'sound', note: set.note };
}

// Mix tones + sounds. Higher levels bias toward tone trials, since only they can
// carry 3–4 options; sound pairs stay 2 but keep the ear honest across contrasts.
export function buildTrial(optionCount, prev = null) {
  const toneProb = optionCount >= 3 ? 0.75 : 0.5;
  if (Math.random() < toneProb) return buildToneTrial(optionCount, prev?.base ?? null);
  return buildSoundTrial(prev?.kind === 'sound' ? prev?.target : null);
}

export default function ToneGym({ onExit, isDesktop }) {
  const [level, setLevel] = useState(readLevel);         // 2 | 3 | 4 — chosen FOR the learner
  const levelRef = useRef(level); levelRef.current = level;
  const [trial, setTrial] = useState(() => buildTrial(readLevel(), null));
  const [picked, setPicked] = useState(null);            // syllable id | null
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [audioMissing, setAudioMissing] = useState(false);
  const streaks = useRef({ correct: 0, wrong: 0 });
  const playedRef = useRef(false);

  const play = useCallback(async (id, slow = false) => {
    const ok = await speakSyllable(id, { rate: slow ? 0.6 : 1, wait: false });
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
    setTrial(t => buildTrial(levelRef.current, t));
  }, []);

  const pick = (id) => {
    if (picked) return;
    const correct = id === trial.target;
    setPicked(id);
    setScore(s => ({ correct: s.correct + (correct ? 1 : 0), total: s.total + 1 }));
    // Adaptive difficulty: 4-in-a-row climbs a level; 2 misses ease back. We pick
    // the level so it always matches where the learner actually is.
    const st = streaks.current;
    if (correct) {
      st.correct += 1; st.wrong = 0;
      if (st.correct >= 4 && levelRef.current < 4) {
        st.correct = 0;
        setLevel(l => { const nl = Math.min(4, l + 1); writeLevel(nl); return nl; });
      }
    } else {
      st.wrong += 1; st.correct = 0;
      if (st.wrong >= 2 && levelRef.current > 2) {
        st.wrong = 0;
        setLevel(l => { const nl = Math.max(2, l - 1); writeLevel(nl); return nl; });
      }
    }
  };

  // Keyboard: 1..N pick, Space replay, Enter next (after answering), Esc exit.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
      if (e.key === ' ') { e.preventDefault(); play(trial.target); return; }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); play(trial.target, true); return; }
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
  const optionCount = trial.options.length;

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
              <div className="mn-caption" style={{ marginTop: 2 }}>Listen, then tap the one you heard</div>
            </div>

            {/* Play button */}
            <button
              onClick={() => play(trial.target)}
              aria-label="Play sound"
              style={{
                width: 104, height: 104, borderRadius: '50%',
                background: 'color-mix(in oklab, var(--mn-skill-phonetics) 14%, transparent)',
                color: 'var(--mn-skill-phonetics)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'transform 160ms ease',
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

            {/* Slow replay — same as the listening/number drills, so a tricky tone
                or sound can be heard at half speed (also the S key). */}
            <button
              onClick={() => play(trial.target, true)}
              className="mn-pill mn-pressable"
              style={{ background: 'color-mix(in oklab, var(--mn-skill-phonetics) 12%, transparent)', color: 'var(--mn-skill-phonetics)' }}
            >
              Slow ½×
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
                // A div (not a button) so the per-option replay control can stay
                // interactive after answering (a nested button inside a disabled
                // button would swallow its clicks).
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
                    {/* After answering, a tone trial names each option's CONTOUR
                        (rising/falling/…), teaching the shape — not a bare ordinal. */}
                    {picked && trial.kind === 'tone'
                      ? <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{CONTOUR[syl.tone]}</span>
                      : null}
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

      {/* Keyboard hints — directly under the card, split in two rows, matching the
          drill convention (not pinned to the bottom of the screen). */}
      {isDesktop && (
        <div style={{ flex: '0 0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '14px 20px 0', fontSize: 12, color: 'var(--mn-text-3)' }}>
          {/* Row 1 = audio (play + slow), on top like the other drills. */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
            <span><Kbd>Space</Kbd> play</span>
            <span><Kbd>S</Kbd> slow</span>
          </div>
          {/* Row 2 = pick + navigation. */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 18, flexWrap: 'wrap' }}>
            <span><Kbd>1</Kbd>{optionCount > 1 ? <>…<Kbd>{optionCount}</Kbd></> : null} pick</span>
            {picked && <span><Kbd>Enter</Kbd> next</span>}
            <span><Kbd>Esc</Kbd> exit</span>
          </div>
        </div>
      )}

      <div className="mn-stage-tail" aria-hidden="true" />
    </div>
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
