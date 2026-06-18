import { useMemo, useRef, useState } from 'react';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { buildVocabContext } from '../utils/teaHouseContext.js';
import { loadGame } from '../utils/saveLoad.js';
import { speak } from './audio.js';

// ── Sentence Bloom ───────────────────────────────────────────────────────────
// A speaking-practice drill: start from a seed word the learner is studying and
// the simplest sentence that uses it, then "bloom" the sentence one increment at
// a time — each tap of Expand grows it by a clause, leaning on already-known
// vocabulary. The newly-added span animates in, and the learner is invited to
// say the whole sentence aloud before growing it further. LLM-driven (DeepSeek
// via /api/expand) so expansions respect the learner's actual known words.

const MAX_STEPS = 6;

// When the learner has barely studied yet, seed from a few sturdy HSK-1 words
// that build sentences nicely. Ids equal the hanzi for single-meaning words.
const FALLBACK_SEED_IDS = ['我', '狗', '猫', '茶', '朋友', '老师', '喜欢', '学校', '书', '吃'];

function pickSeeds(srsMap) {
  const studied = [];
  for (const id in (srsMap || {})) {
    const v = VOCAB_BY_ID[id];
    const e = srsMap[id];
    if (v && e && (e.lastSeen > 0)) studied.push({ v, lastSeen: e.lastSeen });
  }
  studied.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
  const seeds = studied.slice(0, 12).map(s => s.v);
  const have = new Set(seeds.map(s => s.id));
  for (const id of FALLBACK_SEED_IDS) {
    const v = VOCAB_BY_ID[id];
    if (v && !have.has(v.id) && seeds.length < 10) { seeds.push(v); have.add(v.id); }
  }
  return seeds;
}

export default function SentenceBloom({ snapshot, onExit, isDesktop }) {
  const srsMap = snapshot?.srsMap || {};
  const seeds = useMemo(() => pickSeeds(srsMap), [srsMap]);
  const vocabContext = useMemo(() => {
    const save = loadGame() || { srsMap: {} };
    return buildVocabContext(save.srsMap || {});
  }, []);

  const [seed, setSeed] = useState(null);          // chosen vocab word
  const [steps, setSteps] = useState([]);          // generated expansions
  const [cursor, setCursor] = useState(0);         // which step is on screen
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const [bloomKey, setBloomKey] = useState(0);     // remounts the added span to replay its animation
  const animateRef = useRef(false);                // only the freshly-generated step blooms

  const callExpand = async (chosenSeed, prevSteps) => {
    setLoading(true);
    setError(null);
    const step = prevSteps.length;
    const sentence = step > 0 ? prevSteps[prevSteps.length - 1] : null;
    try {
      const resp = await fetch('/api/expand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          seed: { hanzi: chosenSeed.hanzi, pinyin: chosenSeed.pinyin, english: chosenSeed.english },
          sentence,
          step,
          maxSteps: MAX_STEPS,
          vocabContext,
        }),
      });
      if (!resp.ok) {
        let m = `API ${resp.status}`;
        try { const j = await resp.json(); if (j.error) m = j.error; } catch {}
        throw new Error(m);
      }
      const data = await resp.json();
      if (data.error) throw new Error(data.error);
      const next = [...prevSteps, data];
      animateRef.current = true;
      setSteps(next);
      setCursor(next.length - 1);
      setBloomKey(k => k + 1);
      // Auto-play the new, fuller sentence so the learner hears the target.
      speak(data.hanzi);
    } catch (e) {
      setError(e.message || 'Could not reach the sentence garden');
    } finally {
      setLoading(false);
    }
  };

  const startWith = (chosenSeed) => {
    setSeed(chosenSeed);
    setSteps([]);
    setCursor(0);
    setError(null);
    callExpand(chosenSeed, []);
  };

  const reset = () => {
    setSeed(null);
    setSteps([]);
    setCursor(0);
    setError(null);
  };

  // ── Seed picker ────────────────────────────────────────────────────────────
  if (!seed) {
    return (
      <div className="mn-enter" style={wrap(isDesktop)}>
        <Header isDesktop={isDesktop} onExit={onExit} />
        <div style={{ flex: 1, overflowY: 'auto', padding: isDesktop ? '8px 4px' : '8px 20px 20px' }}>
          <div className="mn-title-2" style={{ marginBottom: 4 }}>Pick a word to grow</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)', fontSize: 14, marginBottom: 18 }}>
            Start from one word, then watch a sentence bloom around it — simple at first, then richer with every tap. Say each one aloud before you grow it.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {seeds.map(v => (
              <button
                key={v.id}
                onClick={() => startWith(v)}
                className="mn-card mn-row-tap"
                style={{
                  padding: '12px 16px', textAlign: 'left',
                  display: 'flex', flexDirection: 'column', gap: 2, minWidth: 96,
                }}
              >
                <span className="mn-hanzi" style={{ fontSize: 26, fontWeight: 400, lineHeight: 1.1 }}>{v.hanzi}</span>
                <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>{v.pinyin}</span>
                <span className="mn-body" style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>{v.english}</span>
              </button>
            ))}
          </div>
          {seeds.length > 0 && (
            <button
              onClick={() => startWith(seeds[Math.floor((Date.now() / 1000) % seeds.length)])}
              className="mn-pill"
              style={{ marginTop: 18, height: 34, padding: '0 16px', fontSize: 13 }}
            >
              ✦ Surprise me
            </button>
          )}
        </div>
      </div>
    );
  }

  // ── Drill ──────────────────────────────────────────────────────────────────
  const current = steps[cursor];
  const atLatest = cursor === steps.length - 1;
  const canGenerate = atLatest && steps.length < MAX_STEPS && !loading;
  const split = current ? splitAdded(current.hanzi, current.added) : null;
  const showBloom = atLatest && animateRef.current;

  const primaryAction = () => {
    if (!atLatest) { setCursor(c => Math.min(steps.length - 1, c + 1)); return; }
    if (steps.length < MAX_STEPS) callExpand(seed, steps);
  };
  const primaryLabel = !atLatest ? 'Show longer →'
    : steps.length >= MAX_STEPS ? 'Fully bloomed'
    : steps.length === 0 ? 'Begin' : 'Expand ✦';

  return (
    <div className="mn-enter" style={wrap(isDesktop)}>
      <Header isDesktop={isDesktop} onExit={onExit}
        seed={seed}
        showPinyin={showPinyin} setShowPinyin={setShowPinyin}
        showEn={showEn} setShowEn={setShowEn}
      />

      {/* Progress dots */}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', padding: '4px 0 10px' }}>
        {Array.from({ length: MAX_STEPS }).map((_, i) => (
          <span key={i} style={{
            width: i === cursor ? 20 : 7, height: 7, borderRadius: 99,
            background: i < steps.length
              ? (i === cursor ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-tint) 38%, transparent)')
              : 'color-mix(in oklab, var(--mn-text) 12%, transparent)',
            transition: 'width 220ms cubic-bezier(.2,.7,.2,1), background 220ms ease',
          }} />
        ))}
      </div>

      {/* Sentence stage */}
      <div style={{
        flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column',
        justifyContent: 'center', padding: isDesktop ? '8px 4px' : '8px 24px',
      }}>
        {current && (
          <div style={{ textAlign: 'center' }}>
            <div className="mn-caption" style={{ marginBottom: 12 }}>
              Level {cursor + 1} of {MAX_STEPS}
            </div>
            <button
              onClick={() => speak(current.hanzi)}
              aria-label="Play sentence"
              className="mn-hanzi"
              style={{
                background: 'transparent', display: 'block', width: '100%',
                fontSize: isDesktop ? 34 : 27, lineHeight: 1.55, fontWeight: 400,
                letterSpacing: '0.01em', textAlign: 'center',
              }}
            >
              {split && (<>
                {split.before}
                {split.mid && (
                  <span key={bloomKey} className={showBloom ? 'mn-bloom-new' : undefined}>{split.mid}</span>
                )}
                {split.after}
              </>)}
            </button>

            {showPinyin && current.pinyin && (
              <div className="mn-mono" style={{ marginTop: 14, fontSize: 15, color: 'var(--mn-text-2)' }}>
                {current.pinyin}
              </div>
            )}
            {showEn && current.english && (
              <div className="mn-body" style={{ marginTop: 8, fontSize: 15, color: 'var(--mn-text-3)' }}>
                {current.english}
              </div>
            )}

            {Array.isArray(current.newWords) && current.newWords.length > 0 && (
              <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                {current.newWords.map((w, i) => (
                  <span key={i} className="mn-pill" style={{
                    fontSize: 11, padding: '0 9px', height: 22,
                    background: 'color-mix(in oklab, var(--mn-skill-recall) 14%, transparent)',
                    color: 'var(--mn-skill-recall)',
                  }}>
                    <span className="mn-hanzi">{w.zh}</span>&nbsp;{w.en}
                  </span>
                ))}
              </div>
            )}

            {/* Say-it-aloud nudge */}
            {atLatest && !loading && (
              <div className="mn-caption" style={{ marginTop: 22, fontSize: 12 }}>
                🎙 Your turn — say it aloud, then grow it
              </div>
            )}
          </div>
        )}

        {loading && !current && (
          <div style={{ textAlign: 'center', color: 'var(--mn-text-3)' }}>
            <div className="mn-hanzi" style={{ fontSize: 40, opacity: 0.5 }}>{seed.hanzi}</div>
            <div className="mn-caption" style={{ marginTop: 12 }}>Planting a sentence…</div>
          </div>
        )}

        {error && (
          <div style={{
            margin: '16px auto 0', maxWidth: 420,
            padding: 12, borderRadius: 10,
            background: 'color-mix(in oklab, var(--mn-danger) 12%, transparent)',
            color: 'var(--mn-danger)', fontSize: 13, textAlign: 'center',
          }}>
            {error}
            <div style={{ marginTop: 8 }}>
              <button className="mn-pill" onClick={() => callExpand(seed, steps)} style={{ height: 30 }}>
                Retry
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      <div style={{
        flexShrink: 0, padding: isDesktop ? '14px 4px 6px' : '12px 20px 16px',
        borderTop: '0.5px solid var(--mn-divider)',
        display: 'flex', alignItems: 'center', gap: 10,
        maxWidth: 560, margin: '0 auto', width: '100%',
      }}>
        <button
          onClick={() => setCursor(c => Math.max(0, c - 1))}
          disabled={cursor === 0 || loading}
          className="mn-pill"
          aria-label="Shorter"
          style={{ height: 44, minWidth: 44, opacity: cursor === 0 ? 0.4 : 1 }}
        >←</button>

        <button
          onClick={() => current && speak(current.hanzi)}
          disabled={!current}
          className="mn-pill"
          aria-label="Hear sentence"
          style={{ height: 44, minWidth: 44 }}
        >🔊</button>

        <button
          onClick={primaryAction}
          disabled={(atLatest && steps.length >= MAX_STEPS) || loading}
          className="mn-cta"
          style={{ flex: 1, height: 44, margin: 0, opacity: ((atLatest && steps.length >= MAX_STEPS) || loading) ? 0.6 : 1 }}
        >
          {loading ? 'Growing…' : primaryLabel}
        </button>

        <button onClick={reset} className="mn-pill" style={{ height: 44, padding: '0 14px', fontSize: 13 }}>
          New word
        </button>
      </div>
    </div>
  );
}

// ── helpers ──────────────────────────────────────────────────────────────────

function wrap(isDesktop) {
  return {
    display: 'flex', flexDirection: 'column',
    height: isDesktop ? 'calc(100vh - 64px)' : 'calc(100dvh - 76px)',
    width: '100%', maxWidth: isDesktop ? 720 : undefined,
    margin: isDesktop ? '0 auto' : undefined,
  };
}

// Split a sentence around its newly-added span so the UI can animate only the
// growth. lastIndexOf handles the common "appended to the end" case cleanly.
function splitAdded(hanzi, added) {
  if (!added || added === hanzi || !hanzi.includes(added)) {
    return { before: '', mid: hanzi, after: '' };
  }
  const idx = hanzi.lastIndexOf(added);
  return { before: hanzi.slice(0, idx), mid: added, after: hanzi.slice(idx + added.length) };
}

function Header({ isDesktop, onExit, seed, showPinyin, setShowPinyin, showEn, setShowEn }) {
  return (
    <div style={{
      padding: isDesktop ? '4px 0 12px' : '12px 20px 8px',
      display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexShrink: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button onClick={onExit} aria-label="Close" className="mn-pill" style={{ height: 32, minWidth: 32 }}>✕</button>
        <div>
          <div className="mn-caption" style={{ fontSize: 13 }}>Sentence Bloom</div>
          <div className="mn-display" style={{ fontSize: 22 }}>
            {seed ? <>生长 · <span className="mn-hanzi">{seed.hanzi}</span></> : '生长'}
          </div>
        </div>
      </div>
      {seed && (
        <div style={{ display: 'flex', gap: 6 }}>
          <button className="mn-pill" onClick={() => setShowPinyin(p => !p)}
            style={showPinyin ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' } : {}}>
            Pinyin
          </button>
          <button className="mn-pill" onClick={() => setShowEn(p => !p)}
            style={showEn ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' } : {}}>
            English
          </button>
        </div>
      )}
    </div>
  );
}
