import { useEffect, useMemo, useRef, useState } from 'react';
import vocabAll from '../hsk-vocabulary.json';
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
import sentences from '../example-sentences.json';
import { rateWord } from './data.js';
import { speak } from './audio.js';
import { SKILLS } from './data.js';
import { makeMultiTonePair } from './pinyinTone.js';
import { weakIds, getSessionLength, drillSkillPrefs, getItemsStudied } from './data.js';
import { getDrill, liveModesForSkill, DRILLS, isDrillUnlocked } from './drills.js';
import { allowedHskLevels } from './plan.js';
import DrillHeading from './DrillHeading.jsx';
import HelpTip from './HelpTip.jsx';

// The reading-skill drills whose antonym/synonym variants Smart Mix folds in —
// each must be unlocked before it can surface, so a beginner's Smart Mix sticks
// to plain reading until they've earned the variants.
const VARIANT_DRILL_BY_MODE = {
  antonym: DRILLS.find(d => d.mode === 'antonym'),
  synonym: DRILLS.find(d => d.mode === 'synonym'),
};
import { ANTONYM_MAP, SYNONYM_MAP, VOCAB_BY_ID } from '../constants/vocabData.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import WritingCard from './WritingCard.jsx';
import ProductionCard from './ProductionCard.jsx';

// Words this word has a resolvable opposite for — gates the antonym drill.
function antonymsFor(word) {
  return (ANTONYM_MAP.get(word.id) || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
}

// The single character the char-meaning drill quizzes, and its gloss. A
// single-character word IS its own character (meaning = the word's primary
// gloss); a multi-character word uses its first curated component (from
// WORD_BREAKDOWN). Null when neither applies — that gates the drill.
function charMeaningTarget(word) {
  const h = word.hanzi || '';
  if (h.length === 1) {
    return { char: h, meaning: (word.english || '').split(/[,;(]/)[0].trim(), parts: null };
  }
  const parts = WORD_BREAKDOWN[h];
  if (parts && parts.length) return { char: parts[0].char, meaning: parts[0].meaning, parts };
  return null;
}

// Variant forms with the same meaning (the "also written as" pairs) — gates the
// synonym drill.
function synonymsFor(word) {
  return (SYNONYM_MAP.get(word.id) || []).map(id => VOCAB_BY_ID[id]).filter(Boolean);
}

// Pool selection mirrors the real app's Smart Mix at minimal scale.
// Priority is overdue cards, then any due, then fresh-but-studied, then new.
// Focusing (optional, mutually exclusive) narrows the card modes:
//   `focusDrill` — a drill id; forces every card to that one drill's mode.
//   `focusSkill` — a skill key; blends the live drills tagged to that skill
//                  (e.g. Reading mixes 'reading' and 'antonym'), so "Mixed
//                  Reading" still trains the whole skill, not just one drill.
// Either way, words where none of the focus modes can render are dropped.
// `weakOnly` (optional) restricts the pool to struggling words (isStruggling).
// `singleWordId` (optional) builds a short multi-skill mini-drill on one word.
function pickPool(hskLevels, srsMap, count = 12, focusSkill = null, weakOnly = false, singleWordId = null, focusDrill = null) {
  // Single-word focus: drill one word across its lightweight renderable skills
  // (recall always, + reading if it has a sentence, + listening, + phonetics if
  // a tone pair is possible). Heavier Writing/Production are left out to keep
  // the mini-session snappy.
  // Levels the user may actually study, honouring HSK selection + paywall.
  const allowed = allowedHskLevels(hskLevels);

  if (singleWordId) {
    const w = vocab.find(v => v.id === singleWordId);
    if (!w) return [];
    // "Study this word" must respect level selection / paywall, just like the
    // main pool — otherwise Library becomes a backdoor into locked HSK levels.
    if (!allowed.includes(w.hsk)) return [];
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    const modes = ['recall'];
    if (sample) modes.push('reading');
    modes.push('listening');
    if (makeMultiTonePair(w.pinyin)) modes.push('phonetics');
    return modes.map(mode => ({ word: w, mode }));
  }

  const levels = new Set(allowed);
  let all = vocab.filter(v => levels.has(v.hsk));
  if (weakOnly) {
    const weak = new Set(weakIds(srsMap));
    all = all.filter(v => weak.has(v.id));
  }

  // Can this word render as the given drill mode? Reading needs a sample
  // sentence; the opposite/antonym drill needs a resolvable antonym; the
  // synonym drill a same-meaning variant; phonetics a usable tone pair; writing
  // a hanzi. recall/listening/production render for every word.
  const canRenderMode = (w, mode, sample) =>
    mode === 'reading'   ? !!sample :
    mode === 'antonym'   ? antonymsFor(w).length > 0 :
    mode === 'synonym'   ? synonymsFor(w).length > 0 :
    mode === 'phonetics' ? !!makeMultiTonePair(w.pinyin) :
    mode === 'writing'   ? !!(w.hanzi && w.hanzi.length > 0) :
    mode === 'char-meaning' ? !!charMeaningTarget(w) :
    true;

  // Smart-mix renderability is keyed by the SKILL that surfaced a card; reading
  // there folds in the antonym/synonym variants (reassigned to those modes below).
  const canRender = (w, skill, sample) =>
    skill === 'reading' ? (!!sample || antonymsFor(w).length > 0 || synonymsFor(w).length > 0)
                        : canRenderMode(w, skill, sample);

  // Cumulative items studied drives which drills the learner has unlocked, so
  // neither a Mixed session nor Smart Mix surfaces a drill they haven't earned.
  const itemsStudied = getItemsStudied(srsMap);

  // Resolve the focus into a concrete set of allowed card modes. A specific
  // drill → just its mode; a skill → all of its UNLOCKED drill modes blended.
  const focusModes = focusDrill
    ? (getDrill(focusDrill)?.mode ? [getDrill(focusDrill).mode] : null)
    : focusSkill
      ? (liveModesForSkill(focusSkill, itemsStudied).length ? liveModesForSkill(focusSkill, itemsStudied) : [focusSkill])
      : null;

  // For a focused session, restrict the candidate pool to words at least one
  // focus mode can render BEFORE sampling — otherwise a rare drill (synonyms,
  // opposites) filtered out of a 12-word sample yields a 1-card session.
  if (focusModes) {
    all = all.filter(w => {
      const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
      return focusModes.some(m => canRenderMode(w, m, sample));
    });
  }

  function dueScore(w) {
    const card = srsMap[w.id];
    if (!card) return null;
    // Lowest nextReview wins (most overdue first).  Skip skills the user hasn't started.
    let minNext = Infinity;
    for (const s of SKILLS) {
      const sk = card[s.key];
      if (sk && sk.repetitions > 0 && sk.nextReview) {
        if (sk.nextReview < minNext) minNext = sk.nextReview;
      }
    }
    return Number.isFinite(minNext) ? minNext : null;
  }

  const studiedWithDue = all
    .map(w => ({ w, due: dueScore(w) }))
    .filter(x => x.due !== null)
    .sort((a, b) => a.due - b.due); // most overdue first

  const fresh = all
    .filter(w => !srsMap[w.id])
    .sort(() => Math.random() - 0.5);

  // 70% studied (due-first), 30% fresh
  const studyTarget = Math.ceil(count * 0.7);
  const studiedPart = studiedWithDue.slice(0, studyTarget).map(x => x.w);
  const remainingSlots = count - studiedPart.length;
  const freshPart = fresh.slice(0, Math.max(0, remainingSlots));

  const merged = [...studiedPart, ...freshPart].slice(0, count);
  // Light shuffle so we don't always lead with the most overdue
  const shuffled = [...merged].sort(() => Math.random() - 0.5);

  // For focused sessions, keep only words at least one focus mode can render.
  // (The candidate pool was already pre-filtered above; this guards the sample.)
  const filteredForFocus = focusModes
    ? shuffled.filter(w => {
        const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
        return focusModes.some(m => canRenderMode(w, m, sample));
      })
    : shuffled;

  // Drive the drill from the skill that's actually DUE for each word (see
  // drillSkillPrefs), not a random split — so reviewing a word advances and
  // clears the skill that surfaced it. Interleave to avoid repeating a mode
  // back-to-back when the word offers another due/weak skill, but never demote
  // a due skill to recall just to break a streak (that was the old bug).
  const now = Date.now();
  let prev = null;
  return filteredForFocus.map((w) => {
    const sample = sentences[w.id]?.[0] || sentences[w.hanzi]?.[0];
    // Focused session: pick a renderable mode from the focus set. With a single
    // drill that's its one mode; with a blended skill, rotate so the same drill
    // doesn't repeat back-to-back when another renders for this word.
    if (focusModes) {
      const renderable = focusModes.filter(m => canRenderMode(w, m, sample));
      let mode = renderable[0] || 'recall';
      if (mode === prev && renderable.length > 1) mode = renderable[1];
      prev = mode;
      return { word: w, mode };
    }
    const prefs = drillSkillPrefs(srsMap[w.id], now).filter(s => canRender(w, s, sample));
    const renderable = prefs.length ? prefs : ['recall'];
    let mode = renderable[0];
    if (mode === prev && renderable.length > 1) mode = renderable[1];
    // Reading-skill review on a word with an opposite or a same-meaning variant
    // becomes the antonym/synonym drill: always when there's no sentence to read,
    // and half the time when there is, so the variants stay in rotation — but only
    // once the learner has unlocked that variant drill.
    if (mode === 'reading') {
      const variants = [];
      if (antonymsFor(w).length > 0 && isDrillUnlocked(VARIANT_DRILL_BY_MODE.antonym, itemsStudied)) variants.push('antonym');
      if (synonymsFor(w).length > 0 && isDrillUnlocked(VARIANT_DRILL_BY_MODE.synonym, itemsStudied)) variants.push('synonym');
      if (variants.length && (!sample || Math.random() < 0.5)) {
        mode = variants[Math.floor(Math.random() * variants.length)];
      }
    }
    prev = (mode === 'antonym' || mode === 'synonym') ? 'reading' : mode;
    return { word: w, mode };
  });
}

const RATINGS = [
  { key: 'again', label: 'Again',  color: 'var(--mn-danger)',  hint: 'In ~1 min' },
  { key: 'hard',  label: 'Hard',   color: 'var(--mn-warn)',    hint: '6 min' },
  { key: 'good',  label: 'Good',   color: 'var(--mn-success)', hint: '1 day' },
  { key: 'easy',  label: 'Easy',   color: 'var(--mn-tint)',    hint: '4 days' },
];

const MODE_LABEL = {
  recall:     { eyebrow: 'Recall',     tint: 'var(--mn-skill-recall)' },
  listening:  { eyebrow: 'Listening',  tint: 'var(--mn-skill-listening)' },
  reading:    { eyebrow: 'Reading',    tint: 'var(--mn-skill-reading)' },
  antonym:    { eyebrow: 'Opposite',   tint: 'var(--mn-skill-reading)' },
  synonym:    { eyebrow: 'Same meaning', tint: 'var(--mn-skill-reading)' },
  phonetics:  { eyebrow: 'Phonetics',  tint: 'var(--mn-skill-phonetics)' },
  writing:    { eyebrow: 'Writing',    tint: 'var(--mn-skill-writing)' },
  production: { eyebrow: 'Production', tint: 'var(--mn-skill-production)' },
  'char-meaning': { eyebrow: 'Character', tint: 'var(--mn-skill-recall)' },
};

function SpeakerGlyph({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
      <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
      <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6"
        stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Reveal({ word, sample, listening = false, hideSample = false }) {
  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      {listening && (
        <button onClick={() => speak(word.hanzi)} className="mn-hanzi"
                style={{ fontSize: 88, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
          {word.hanzi}
        </button>
      )}
      <button
        onClick={() => speak(word.hanzi)}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
          color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500 }}
        className="mn-mono"
      >
        <SpeakerGlyph />
        {word.pinyin}
      </button>
      <div className="mn-title-2">{word.english}</div>
      {sample && !hideSample && (
        <div style={{ marginTop: 18, padding: '14px 16px', borderRadius: 12,
          background: 'var(--mn-surface-2)', width: '100%', textAlign: 'left' }}>
          <div className="mn-hanzi" style={{ fontSize: 18, marginBottom: 4 }}>{sample.zh}</div>
          <div className="mn-mono mn-caption" style={{ marginBottom: 4 }}>{sample.py}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{sample.en}</div>
        </div>
      )}
    </div>
  );
}

function RecallCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={`Recall · ${word.type || 'word'}`} color="var(--mn-skill-recall)"
        note="Recall the meaning, then tap to reveal" />
      <button
        className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        onClick={() => speak(word.hanzi)}
        aria-label={`Play pronunciation of ${word.hanzi}`}
        style={{ background: 'transparent' }}
      >
        {word.hanzi}
      </button>
      {revealed && <Reveal word={word} sample={sample} />}
    </div>
  );
}

// Character-meaning drill: one character, "what does it mean?". For a multi-char
// word the target is its first curated component, and the reveal also shows the
// whole word so the learner connects the part to the compound it builds.
function CharMeaningCard({ word, revealed }) {
  const t = charMeaningTarget(word);
  if (!t) return <RecallCard word={word} revealed={revealed} />; // safety: shouldn't be picked
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Character" color="var(--mn-skill-recall)"
        note="What does this character mean?" />
      <button
        className="mn-hanzi-hero mn-hanzi-hero-1"
        onClick={() => speak(t.char)}
        aria-label={`Play pronunciation of ${t.char}`}
        style={{ background: 'transparent' }}
      >
        {t.char}
      </button>
      {revealed && (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div className="mn-title-2" style={{ color: 'var(--mn-skill-recall)' }}>{t.meaning}</div>
          {!t.parts && (
            <button onClick={() => speak(t.char)} className="mn-mono"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500 }}>
              <SpeakerGlyph />{word.pinyin}
            </button>
          )}
          {t.parts && (
            <div style={{ marginTop: 12, padding: '14px 16px', borderRadius: 12,
              background: 'var(--mn-surface-2)', width: '100%', textAlign: 'center' }}>
              <div className="mn-hanzi" style={{ fontSize: 24 }}>
                {t.parts.map((p, i) => (
                  <span key={i} style={{ color: i === 0 ? 'var(--mn-skill-recall)' : 'var(--mn-text-2)' }}>{p.char}</span>
                ))}
              </div>
              <div className="mn-mono mn-caption" style={{ marginTop: 4 }}>{word.pinyin}</div>
              <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginTop: 2 }}>{word.english}</div>
              <div className="mn-caption" style={{ marginTop: 8, color: 'var(--mn-text-3)' }}>
                {t.parts.map(p => `${p.char} ${p.meaning}`).join('  ·  ')}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ListeningCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), 220);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Listening" color="var(--mn-skill-listening)"
        note="Listen, then choose what it means" />
      <button
        onClick={() => speak(word.hanzi)}
        aria-label="Play audio"
        style={{
          width: 132, height: 132, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={56} />
      </button>
      {!revealed ? (
        <>
          <button
            onClick={() => speak(word.hanzi, { rate: 0.6 })}
            className="mn-pill"
            style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                     color: 'var(--mn-skill-listening)' }}
          >
            Slow ½×
          </button>
        </>
      ) : (
        <Reveal word={word} sample={sample} listening />
      )}
    </div>
  );
}

// Highlight the target hanzi inside a sample sentence so the learner sees
// the word in real context.  Falls back to bold weight if substring not found.
function highlight(zh, target) {
  const i = zh.indexOf(target);
  if (i < 0) return [{ text: zh }];
  return [
    { text: zh.slice(0, i) },
    { text: target, hit: true },
    { text: zh.slice(i + target.length) },
  ];
}

function ReadingCard({ word, revealed }) {
  const sample = (sentences[word.id] || sentences[word.hanzi] || [])[0];
  // No sample fallback handled by mode reassignment, but be defensive
  if (!sample) return <RecallCard word={word} revealed={revealed} />;
  const parts = highlight(sample.zh, word.hanzi);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Reading" color="var(--mn-skill-reading)"
        note="Work out the highlighted word in the sentence" />
      <div className="mn-hanzi" style={{
        fontSize: 26, lineHeight: 1.5, fontWeight: 400,
        textAlign: 'center', maxWidth: 380, padding: '8px 0',
      }}>
        {parts.map((p, i) => p.hit ? (
          <span
            key={i}
            style={{
              color: 'var(--mn-skill-reading)',
              background: 'color-mix(in oklab, var(--mn-skill-reading) 12%, transparent)',
              borderRadius: 6, padding: '0 6px',
            }}
          >{p.text}</span>
        ) : <span key={i}>{p.text}</span>)}
      </div>
      <button
        onClick={() => speak(sample.zh)}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-reading) 12%, transparent)',
                 color: 'var(--mn-skill-reading)' }}
      >
        <SpeakerGlyph /> Play sentence
      </button>
      {!revealed ? null : (
        <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, marginTop: 6 }}>
          <button
            onClick={() => speak(word.hanzi)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
              color: 'var(--mn-text-2)', fontSize: 18, fontWeight: 500 }}
            className="mn-mono"
          >
            <SpeakerGlyph />
            {word.pinyin}
          </button>
          <div className="mn-title-2">{word.english}</div>
          <div className="mn-mono mn-caption" style={{ marginTop: 12 }}>{sample.py}</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{sample.en}</div>
        </div>
      )}
    </div>
  );
}

// Phonetics card has its OWN grading model — tap-to-pick instead of show-then-rate.
// `onDone(correct)` advances; the parent maps correct→"good", wrong→"again" so
// the SRS path stays unified.
function PhoneticsCard({ word, onDone }) {
  const pair = useMemo(() => makeMultiTonePair(word.pinyin), [word.pinyin]);
  const [picked, setPicked] = useState(null); // 'correct' | 'wrong' | null
  // Randomise option order once per mount (the card is keyed by word id, so it
  // remounts per word). A lazy useState initializer is the purity-safe place
  // for the coin flip — keeping Math.random out of render.
  const [options] = useState(() => {
    if (!pair) return [];
    return Math.random() < 0.5
      ? [{ key: 'correct', text: pair.correct }, { key: 'wrong', text: pair.wrong }]
      : [{ key: 'wrong', text: pair.wrong }, { key: 'correct', text: pair.correct }];
  });

  // Auto-play once
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), 220);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []); // cancel pending grade on exit

  if (!pair) return null; // shouldn't happen — pool filtering guarantees this

  const pick = (key) => {
    if (picked) return; // already answered
    setPicked(key);
    // Hold the feedback for a beat so the user sees the right vs wrong colour
    timerRef.current = setTimeout(() => onDone(key === 'correct'), 900);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label="Phonetics" color="var(--mn-skill-phonetics)"
        note="Listen, then pick the tones you hear" />
      <button
        onClick={() => speak(word.hanzi)}
        aria-label="Play audio"
        style={{
          width: 108, height: 108, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-phonetics) 14%, transparent)',
          color: 'var(--mn-skill-phonetics)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={44} />
      </button>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {options.map(opt => {
          // Determine border / background depending on picked state
          const showCorrect = picked && opt.key === 'correct';
          const showWrong = picked === 'wrong' && opt.key === 'wrong';
          const border = showCorrect ? 'var(--mn-success)'
                       : showWrong ? 'var(--mn-danger)'
                       : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.key + opt.text}
              onClick={() => pick(opt.key)}
              disabled={!!picked}
              className="mn-mono"
              style={{
                padding: '18px 16px',
                borderRadius: 14,
                background: bg,
                border: `2px solid ${border}`,
                fontSize: 22,
                fontWeight: 600,
                color: 'var(--mn-text)',
                textAlign: 'center',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked ? 'default' : 'pointer',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="mn-enter mn-body" style={{ marginTop: 4, color: 'var(--mn-text-2)' }}>
          {word.hanzi} · {word.english}
        </div>
      )}
    </div>
  );
}

// Antonym drill — "which is the opposite?" Self-grading multiple choice, same
// interaction model as PhoneticsCard. Graded on the reading skill (an opposite
// is a meaning relationship surfaced through reading), matching the live app.
function AntonymCard({ word, onDone }) {
  const built = useMemo(() => {
    const answers = antonymsFor(word);
    if (!answers.length) return null;
    const correct = answers[0];
    const correctIds = new Set(answers.map(a => a.id)); // any linked opposite grades correct
    // Distractors: prefer same word-type, never the answer/word itself or any of
    // its own opposites, so no option is also "correct".
    const exclude = new Set([word.id, ...answers.map(a => a.id)]);
    const sameType = vocab.filter(v => !exclude.has(v.id) && v.type && v.type === word.type);
    const pool = (sameType.length >= 2 ? sameType : vocab.filter(v => !exclude.has(v.id)));
    const distractors = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);
    const options = [correct, ...distractors]
      .map(o => ({ word: o, correct: correctIds.has(o.id) }))
      .sort(() => Math.random() - 0.5);
    return { correct, options };
  }, [word.id]);

  const [picked, setPicked] = useState(null); // option index | null
  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []); // cancel pending grade on exit

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => {
    if (picked != null) return;
    setPicked(i);
    const ok = built.options[i].correct;
    timerRef.current = setTimeout(() => onDone(ok), 950);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Opposite" color="var(--mn-skill-reading)"
        note="Pick the word that means the opposite" />
      <button onClick={() => speak(word.hanzi)} className="mn-hanzi"
              style={{ fontSize: 64, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {word.hanzi}
      </button>
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16 }}>
        <SpeakerGlyph /> {word.pinyin}
      </button>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{word.english}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, lineHeight: 1, fontWeight: 400 }}>{opt.word.hanzi}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.word.pinyin}</span>
                {picked != null && (
                  <span className="mn-caption mn-enter" style={{ display: 'block' }}>{opt.word.english}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Synonym drill — "which means the same?" Same self-grading MC model as the
// antonym card. The pairs are same-meaning variant forms (short/long, e.g.
// 记 ↔ 记得), so the correct option almost always shares a character with the
// focus word. That overlap would give the answer away for free — so when it
// holds, we require the distractors to also share a character, hiding the tell.
// Graded on the reading skill, like the antonym drill.
function SynonymCard({ word, onDone }) {
  const built = useMemo(() => {
    const answers = synonymsFor(word);
    if (!answers.length) return null;
    const correct = answers[0];
    const correctIds = new Set(answers.map(a => a.id)); // any linked synonym grades correct
    // Distractors must not be the word, the answer, or any other synonym of it.
    const exclude = new Set([word.id, ...answers.map(a => a.id)]);
    // Also bar any entry written identically to the word or answer — multi-meaning
    // characters (e.g. 分 "minute" vs 分 "to divide") would otherwise surface a
    // decoy that looks/sounds exactly like the prompt or the right answer.
    const excludeHanzi = new Set([word.hanzi, ...answers.map(a => a.hanzi)]);
    const wordChars = new Set([...word.hanzi]);
    const sharesChar = (v) => [...v.hanzi].some(c => wordChars.has(c));
    // Only enforce the overlap when the correct answer itself overlaps — that's
    // the case where "shares a hanzi" leaks the answer (short/long variants).
    const answerShares = sharesChar(correct);

    const eligible = vocab.filter(v => !exclude.has(v.id) && !excludeHanzi.has(v.hanzi));
    const sameType = (list) => list.filter(v => v.type && v.type === word.type);
    // First candidate pool with at least 2 options; broadest list as final fallback.
    const firstUsable = (...lists) => lists.find(l => l.length >= 2) || lists[lists.length - 1];

    const pool = answerShares
      // Prefer overlapping + same-type, then any overlapping, then same-type, then anything.
      ? firstUsable(sameType(eligible).filter(sharesChar), eligible.filter(sharesChar), sameType(eligible), eligible)
      : firstUsable(sameType(eligible), eligible);

    const distractors = [...pool].sort(() => Math.random() - 0.5).slice(0, 2);
    const options = [correct, ...distractors]
      .map(o => ({ word: o, correct: correctIds.has(o.id) }))
      .sort(() => Math.random() - 0.5);
    return { correct, options };
  }, [word.id]);

  const [picked, setPicked] = useState(null);
  const timerRef = useRef(null);
  useEffect(() => () => clearTimeout(timerRef.current), []); // cancel pending grade on exit

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => {
    if (picked != null) return;
    setPicked(i);
    const ok = built.options[i].correct;
    timerRef.current = setTimeout(() => onDone(ok), 950);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label="Same meaning" color="var(--mn-skill-reading)"
        note="Pick the word that means the same" />
      <button onClick={() => speak(word.hanzi)} className="mn-hanzi"
              style={{ fontSize: 64, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {word.hanzi}
      </button>
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16 }}>
        <SpeakerGlyph /> {word.pinyin}
      </button>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{word.english}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, lineHeight: 1, fontWeight: 400 }}>{opt.word.hanzi}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.word.pinyin}</span>
                {picked != null && (
                  <span className="mn-caption mn-enter" style={{ display: 'block' }}>{opt.word.english}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Results({ stats, onExit }) {
  const total = stats.recall + stats.reading + stats.listening + (stats.phonetics || 0) + (stats.writing || 0) + (stats.production || 0);
  const correct = stats.correct;
  return (
    <div className="mn-enter" style={{ padding: 32, textAlign: 'center', minHeight: '80vh',
      display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: 480, margin: '0 auto' }}>
      <div style={{ fontSize: 64, lineHeight: 1, marginBottom: 12 }}>✓</div>
      <div className="mn-display" style={{ marginBottom: 6 }}>Nice session</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 28 }}>
        {correct}/{total} cards · {Math.round((correct / Math.max(1, total)) * 100)}% on the first try
      </div>

      <div className="mn-card-lg" style={{ padding: 20, marginBottom: 18 }}>
        <div className="mn-eyebrow">By skill</div>
        <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 14, flexWrap: 'wrap', gap: 12 }}>
          {[
            { label: 'Recall',    n: stats.recall,    color: 'var(--mn-skill-recall)' },
            { label: 'Reading',   n: stats.reading,   color: 'var(--mn-skill-reading)' },
            { label: 'Listening', n: stats.listening, color: 'var(--mn-skill-listening)' },
            { label: 'Phonetics', n: stats.phonetics || 0, color: 'var(--mn-skill-phonetics)' },
            { label: 'Writing',    n: stats.writing    || 0, color: 'var(--mn-skill-writing)' },
            { label: 'Production', n: stats.production || 0, color: 'var(--mn-skill-production)' },
          ].filter(b => b.n > 0).map(b => (
            <div key={b.label} style={{ textAlign: 'center' }}>
              <div className="mn-mono" style={{ fontSize: 24, fontWeight: 700, color: b.color }}>{b.n}</div>
              <div className="mn-caption" style={{ fontSize: 11 }}>{b.label}</div>
            </div>
          ))}
        </div>
      </div>

      <button className="mn-cta" onClick={onExit}>Done</button>
    </div>
  );
}

// Single source of truth: which SRS skill track a card mode rates. Used by both
// the click path (rate) and the desktop keyboard path so they can never diverge.
function modeToSkill(mode) {
  if (mode === 'listening') return 'listening';
  if (mode === 'reading' || mode === 'antonym' || mode === 'synonym') return 'reading';
  if (mode === 'phonetics') return 'phonetics';
  if (mode === 'writing') return 'writing';
  if (mode === 'production') return 'production';
  // char-meaning grades 'recall' (its primary skill) — falls through to default.
  return 'recall';
}

export default function Study({ snapshot, onExit, isDesktop, focusSkill, weakOnly = false, wordId = null, focusDrill = null }) {
  const pool = useMemo(
    () => pickPool(snapshot.hsk, snapshot.srsMap, getSessionLength(), focusSkill, weakOnly, wordId, focusDrill),
    [snapshot.hsk, snapshot.srsMap, focusSkill, weakOnly, wordId, focusDrill]
  );
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const statsRef = useRef({ recall: 0, reading: 0, listening: 0, phonetics: 0, writing: 0, production: 0, correct: 0 });

  useEffect(() => { setRevealed(false); }, [idx]);

  // Desktop keyboard shortcuts. Space → reveal; 1-4 → rate; R → replay audio; Esc → exit.
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape') { e.preventDefault(); onExit?.(); return; }
      if (idx >= pool.length) return;
      const card = pool[idx];
      const mode = card?.mode;
      if (e.key === 'r' || e.key === 'R') { e.preventDefault(); speak(card.word.hanzi); return; }
      // Phonetics & antonym cards self-grade via tap — no reveal/rate keys
      if (mode === 'phonetics' || mode === 'antonym' || mode === 'synonym') return;
      if (e.key === ' ') {
        if (!revealed) { e.preventDefault(); setRevealed(true); }
        return;
      }
      if (revealed && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const key = RATINGS[parseInt(e.key, 10) - 1]?.key;
        if (key) {
          const skill = modeToSkill(mode);
          try { rateWord(card.word.id, skill, key); } catch { /* non-fatal: keep advancing */ }
          statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
          if (key === 'good' || key === 'easy') statsRef.current.correct += 1;
          setIdx(i => i + 1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, idx, revealed, pool, onExit]);

  if (!pool.length) {
    return (
      <div className="mn-enter" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>{weakOnly ? '✓' : '字'}</div>
        <div className="mn-title-2" style={{ marginBottom: 8 }}>
          {weakOnly ? 'No words need work' : 'No words to study yet'}
        </div>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24 }}>
          {weakOnly
            ? 'Nothing is struggling right now — keep it up.'
            : 'Pick at least one HSK level to start.'}
        </div>
        <button className="mn-cta" onClick={onExit}>Back</button>
      </div>
    );
  }

  if (idx >= pool.length) {
    return <Results stats={statsRef.current} onExit={onExit} />;
  }

  const card = pool[idx];
  const word = card.word;
  const mode = card.mode;

  const rate = (ratingKey) => {
    const skill = modeToSkill(mode);
    try { rateWord(word.id, skill, ratingKey); } catch (e) { console.warn('rate failed', e); }
    statsRef.current[skill] = (statsRef.current[skill] || 0) + 1;
    if (ratingKey === 'good' || ratingKey === 'easy') statsRef.current.correct += 1;
    setIdx(i => i + 1);
  };

  const modeInfo = MODE_LABEL[mode] || MODE_LABEL.recall;

  let cardBody;
  if (mode === 'listening')       cardBody = <ListeningCard  key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'reading')    cardBody = <ReadingCard    key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'phonetics')  cardBody = <PhoneticsCard  key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'antonym')    cardBody = <AntonymCard    key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'synonym')    cardBody = <SynonymCard    key={word.id} word={word} onDone={(ok) => rate(ok ? 'good' : 'again')} />;
  else if (mode === 'writing')    cardBody = <WritingCard    key={word.id} word={word} revealed={revealed} />;
  else if (mode === 'production') cardBody = <ProductionCard key={word.id} word={word} revealed={revealed} onAutoGrade={rate} />;
  else if (mode === 'char-meaning') cardBody = <CharMeaningCard key={word.id} word={word} revealed={revealed} />;
  else                             cardBody = <RecallCard     key={word.id} word={word} revealed={revealed} />;

  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column', minHeight: '90vh' }}>
      {/* Top bar */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px', maxWidth: 720, width: '100%', margin: '0 auto' }}>
        <button className="mn-pill" onClick={onExit}>‹ Exit</button>
        <div className="mn-mono mn-caption" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          {idx + 1} / {pool.length}
          <HelpTip title="Rate yourself honestly" size={13}>
            After each card, say how it felt — Again, Hard, Good, or Easy. That answer sets when you'll see the word next: struggles come back in minutes, easy ones in days. Rating honestly is what lets spaced repetition schedule each word for the exact moment you're about to forget it.
          </HelpTip>
        </div>
        <div className="mn-pill" style={{
          background: `color-mix(in oklab, ${modeInfo.tint} 14%, transparent)`,
          color: modeInfo.tint,
        }}>HSK {word.hsk}</div>
      </div>

      {/* Progress hairline */}
      <div style={{ height: 2, background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)', margin: '0 auto', maxWidth: 720, width: 'calc(100% - 40px)', borderRadius: 999 }}>
        <div style={{
          height: 2, background: modeInfo.tint,
          width: `${((idx + 1) / pool.length) * 100}%`,
          borderRadius: 999, transition: 'width 320ms cubic-bezier(.2,.7,.2,1), background 320ms ease',
        }} />
      </div>

      {/* Card */}
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px 20px' }}>
        <div className="mn-card-lg" style={{
          padding: '40px 24px 28px', width: '100%', maxWidth: 480, textAlign: 'center',
        }}>
          {cardBody}
        </div>
      </div>

      {/* Action footer — phonetics grades itself via tap */}
      <div style={{ padding: '0 20px 28px', minHeight: 64, maxWidth: 560, width: '100%', margin: '0 auto' }}>
        {mode === 'phonetics' || mode === 'antonym' || mode === 'synonym' ? null : !revealed ? (
          <button className="mn-cta" onClick={() => setRevealed(true)}>Show answer</button>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
            {RATINGS.map(r => (
              <button
                key={r.key}
                className="mn-cta mn-cta-tonal"
                onClick={() => rate(r.key)}
                style={{ flexDirection: 'column', height: 64, '--mn-rate': r.color, transition: 'transform 100ms ease' }}
                onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
                onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
                onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <span style={{ color: r.color, fontSize: 14, fontWeight: 600 }}>{r.label}</span>
                <span className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)' }}>{r.hint}</span>
              </button>
            ))}
          </div>
        )}
        {isDesktop && (
          <div className="mn-caption" style={{
            display: 'flex', justifyContent: 'center', gap: 18, marginTop: 12,
            fontSize: 11, color: 'var(--mn-text-3)',
          }}>
            <span><Kbd>Space</Kbd> reveal</span>
            <span><Kbd>1</Kbd><Kbd>2</Kbd><Kbd>3</Kbd><Kbd>4</Kbd> rate</span>
            <span><Kbd>R</Kbd> replay</span>
            <span><Kbd>Esc</Kbd> exit</span>
          </div>
        )}
      </div>
    </div>
  );
}

function Kbd({ children }) {
  return (
    <kbd style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      minWidth: 16, height: 16, padding: '0 4px', marginRight: 4,
      borderRadius: 4,
      background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
      fontFamily: 'var(--mn-font-mono)', fontSize: 10, color: 'var(--mn-text-2)',
    }}>{children}</kbd>
  );
}
