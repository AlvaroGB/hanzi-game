// Objectively-graded multiple-choice / tile-assembly drill cards, extracted from
// Study.jsx so the Mock Exam screen can reuse them without pulling in the whole
// study runner. Behaviour is identical to when these lived in Study.jsx; the
// shared item/foil builders and reveal-card fallbacks (RecallCard / ListeningCard
// / ReadingCard) and audio/UI primitives still live in Study.jsx and are imported
// back here. Study.jsx re-imports the card components from this module. The
// Study <-> drillCards import cycle is safe: every cross-module reference is used
// at render/call time only (never at module-evaluation time), and all imported
// Study symbols are hoisted function declarations.
import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { playGradeSfx } from './uiSfx.js';
import { ALL_VOCAB as vocabAll } from '../constants/vocabData.js';
const vocab = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);
import { speak, speakSentence, speakPhoneticsFoil, hasPhoneticsFoil, SLOW_RATE } from './audio.js';
import { makeMultiTonePairSeeded } from './pinyinTone.js';
import { TONE_ARROW, patternArrows } from '../constants/toneDrills.js';
import DrillHeading from './DrillHeading.jsx';
import WordMeta from './WordMeta.jsx';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { MW_DEFS } from '../constants/measureWords.js';
import RADICAL_DEFS, { getRadicalsForChar } from '../constants/radicals.js';
import CONFUSABLE_TIPS from '../constants/confusable-tips.json';
import { bankDistractors, bankReasonFor, isComponentOverlap } from '../utils/srs.js';
import { fetchCoachLine } from '../utils/microCoach.js';
import { generateNumberTimeItem } from '../utils/numberDictation.js';
import { highlightWordInSentence } from '../utils/highlightWord.js';
import { CARD_AUTOPLAY_MS } from './cardTiming.js';
import { buildCollocationOptions } from './collocationOptions.js';
import {
  antonymsFor, synonymsFor, confusableVocabDistractor, confusableFoilFor,
  lookAlikeMatchSet, LOOKALIKE_MATCH_VARIANTS, primaryGloss, meaningFoilAllowed,
  measureWordKeys, collocationPairsFor, pickCharDistractors, isAmbiguousCharPickFoil, isNearSynonymGloss, buildWordParts,
  assembleWordChars, dictationChars, sentenceBuilderSample, gradeSentenceBuilder, soundAlikeFoils,
  wordFamilyFor, registerSample, radicalForWord, clozeSample, toneMarkSyllables,
  HanziHero, PinyinLabel, SpeakerGlyph, ContinueButton, useCardAudio,
  RecallCard, ListeningCard, ReadingCard,
} from './Study.jsx';
import { useViewport } from './useViewport.js';
import { useUiLanguage } from './useUiLanguage.js';


// Once a self-grading drill is answered, Enter/Space advances on desktop —
// mirroring a tap on Continue. Held in a ref so the listener always calls the
// latest advance() without re-subscribing on every render.
export function useAdvanceOnKey(active, advance) {
  const ref = useRef(advance);
  useEffect(() => { ref.current = advance; });
  useEffect(() => {
    if (!active) return;
    const onKey = (e) => {
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ref.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

// A short, feature-detected haptic tap fired the instant a graded MC option is
// locked in — the physical half of the answer-feedback beat (the visual half is
// the .mn-opt-* pop/sink in tokens.css). Silently no-ops where vibration is
// unsupported (desktop, iOS Safari). ~12ms: a single confident tick, not a buzz.
// No settings gate exists yet for haptics; a brief tap is unobtrusive enough to
// run always-on. Purely presentational — never affects grading or advance.
export function hapticTap() {
  try {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(12);
    }
  } catch { /* vibrate can throw in some embedded webviews — ignore */ }
}

// The shared motion class for a graded MC option tile. Every MC drill computes
// showCorrect / showWrong the same way (post-answer: the correct option, or the
// wrong one the learner picked); this maps those booleans to the single shared
// feedback treatment so the pop/sink/check-badge lands ONCE (tokens.css) rather
// than being forked per drill. The colour swap stays in each tile's inline
// style; this only adds the physical beat. `.mn-opt` is always on so the badge
// has a positioning context.
export function optFeedbackClass(showCorrect, showWrong) {
  return 'mn-opt' + (showCorrect ? ' mn-opt-correct' : showWrong ? ' mn-opt-wrong' : '');
}

const GLOSS_STOPWORDS = new Set([
  'a', 'an', 'the', 'to', 'of', 'for', 'with', 'by', 'in', 'on', 'at',
  'as', 'and', 'or', 'one', 'someone', 'something',
]);

function glossTokens(gloss) {
  return String(gloss || '')
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\b(can|could|do|does|did|is|are|was|were|will|would|should|must|need)n['’]?t\b/g, '$1 not')
    .replace(/\bwon['’]?t\b/g, 'will not')
    .replace(/\bshan['’]?t\b/g, 'shall not')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t && !GLOSS_STOPWORDS.has(t));
}

function tokenSubset(a, b) {
  if (!a.length || !b.length || a.length > b.length) return false;
  const bs = new Set(b);
  return a.every((t) => bs.has(t));
}

/**
 * Meaning-comprehension foils must not be near-synonyms of the answer
 * (glad vs happy, don't vs not). Discrimination drills that *teach* a contrast
 * do not call this. Shared near-synonym families live in Study.jsx.
 */
export function isAmbiguousMeaningFoil(correctGloss, foilGloss) {
  const a = glossTokens(correctGloss);
  const b = glossTokens(foilGloss);
  if (!a.length || !b.length) {
    // Still catch family hits when tokenisation is sparse ("glad" / "happy").
    return isNearSynonymGloss(correctGloss, foilGloss);
  }
  if (tokenSubset(a, b) || tokenSubset(b, a)) return true;
  return isNearSynonymGloss(correctGloss, foilGloss);
}

/** Pre-tokenise a block list so each candidate gloss is tokenised once. */
export function compileGlossBlock(glosses) {
  const prepared = (glosses || []).map((gloss) => ({
    gloss,
    tokens: glossTokens(gloss),
  }));
  return (english) => {
    const tokens = glossTokens(english);
    for (const item of prepared) {
      if (!tokens.length || !item.tokens.length) {
        if (isNearSynonymGloss(item.gloss, english)) return true;
        continue;
      }
      if (tokenSubset(item.tokens, tokens) || tokenSubset(tokens, item.tokens)) return true;
      if (isNearSynonymGloss(item.gloss, english)) return true;
    }
    return false;
  };
}

// Shared answer pacing for the self-grading multiple-choice drills. The learner
// taps an option; the answer reveals immediately and STAYS up until they tap
// Continue (or press Enter/Space on desktop). This replaces the old fixed
// auto-advance timer, which moved on before slower readers could read the
// revealed English/answer. `picked` is the chosen option (index or key; null =
// unanswered), `choose` locks it in with its correctness, `advance` reports it.
export function useGradedAdvance(onDone, options) {
  const [picked, setPicked] = useState(null);
  const resultRef = useRef(false);
  const pickedIdRef = useRef(null);
  // Options + answered state via refs so key handlers / advance always see the latest.
  const optsRef = useRef(options); optsRef.current = options;
  const pickedRef = useRef(picked); pickedRef.current = picked;
  const choose = (id, correct) => {
    if (picked != null) return;
    setPicked(id);
    pickedIdRef.current = id;
    resultRef.current = !!correct;
    hapticTap();
    playGradeSfx(!!correct);
  };
  // On a wrong pick, if the option carries a real vocab word, pass its id as
  // confusedWithId so rateWord can grow the learner's confusion map (feeds
  // future confusable foils + Library "mixed-up" pairs).
  const advance = () => {
    const ok = resultRef.current;
    if (!ok) {
      const opts = optsRef.current;
      const pid = pickedIdRef.current;
      if (opts && opts.length && pid != null) {
        const opt = opts.find((o, i) => (o.id != null ? o.id : i) === pid);
        const wrongId = opt?.word?.id || opt?.confusedWithId;
        if (wrongId) {
          onDone(ok, { confusedWithId: wrongId });
          return;
        }
      }
    }
    onDone(ok);
  };
  useAdvanceOnKey(picked != null, advance);

  // Number-key option selection: while the card is unanswered, pressing 1–9
  // picks the Nth option in display order — exactly like tapping that button.
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      if (pickedRef.current != null) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const opts = optsRef.current;
      if (!opts || !opts.length) return;
      if (e.key < '1' || e.key > '9') return;
      const i = e.key.charCodeAt(0) - 49; // '1' → 0
      if (i >= opts.length) return;
      e.preventDefault();
      const opt = opts[i];
      const id = opt.id != null ? opt.id : i;
      pickedRef.current = id; // guard against key-mash before the re-render lands
      pickedIdRef.current = id;
      setPicked(id);
      resultRef.current = !!opt.correct;
      hapticTap();
      playGradeSfx(!!opt.correct);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return { picked, choose, advance };
}

// Keyboard control for the tile-assembly drills (Build-the-word, Dictation):
// press 1–9 to drop the matching rack tile into the next slot, Backspace to pop
// the last placed tile. So they're solvable without touching the rack. Returns
// a ref the card fills each render (after its early return, where the tile data
// exists) with the latest { active, tileCount, place, popLast }.
export function useTileKeys() {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return; // one action per physical tap — ignore key auto-repeat
      const s = ref.current;
      if (!s || !s.active) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Backspace') { e.preventDefault(); s.popLast(); return; }
      if (e.key < '1' || e.key > '9') return;
      const n = e.key.charCodeAt(0) - 49; // '1' → 0
      if (n >= s.tileCount) return;
      e.preventDefault();
      s.place(n);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return ref;
}

// "How to tell them apart" tip for a confusable pair. The tips file is keyed by
// the two characters joined with "|" in sorted (code-point) order, so build that
// key regardless of argument order. Returns the { tip, contrast, etymology }
// object, or null when the pair has no curated tip (e.g. sub-character foils).
export function tipForPair(a, b) {
  if (!a || !b) return null;
  const key = a < b ? `${a}|${b}` : `${b}|${a}`;
  return CONFUSABLE_TIPS[key] || null;
}

// "Why am I wrong?" micro-coach (B1). Rendered in a graded MC card's post-miss
// slot when the learner picked a CONCRETE wrong word and no curated confusable
// tip already covers the pair. Fetches one targeted line cache-first (see
// utils/microCoach.js: guest-gated, world-readable Firestore cache, DeepSeek
// only on a cold miss). Shows NOTHING while loading or on any failure — no
// spinner, never blocks the drill — so it only ever appears as a bonus.
//
// Visual is byte-for-byte the LookAlikes curated-tip box, so a coach line and a
// static tip read identically. Fires exactly once per mount (a fresh miss);
function MicroCoach({ target, wrong, mode, reason, tip }) {
  const { t } = useUiLanguage();
  // Prefer a curated "how to tell them apart" tip when the pair has one — same
  // visual as Look-alikes, and we still pass it into the LLM path as context so
  // cold-miss Yun lines can cite the contrast (P3 confusables).
  const curated = tip
    || tipForPair(target?.hanzi, wrong?.hanzi)
    || null;
  const [line, setLine] = useState(null);
  useEffect(() => {
    // Curated tip already covers the miss — no network, no guest gate.
    if (curated?.tip) return undefined;
    let cancelled = false;
    // Bank reason tag for this exact pair (when predicted) enriches the prompt;
    // callers may also pass an explicit reason/tip. Best-effort — never throws.
    const bankReason = reason || (target?.id && wrong?.id ? bankReasonFor(target.id, wrong.id) : null);
    const tipCtx = curated?.tip || (typeof tip === 'string' ? tip : null);
    fetchCoachLine({ target, wrong, mode, reason: bankReason, tip: tipCtx })
      .then((l) => { if (!cancelled) setLine(l); })
      .catch(() => {});
    return () => { cancelled = true; };
    // One shot per confusion — keyed on the pair so a new miss refetches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id, wrong?.id, mode, curated?.tip]);

  if (curated?.tip) {
    return (
      <div className="mn-enter mn-drill-tip" role="note">
        <div className="mn-drill-tip-body">{curated.tip}</div>
        {curated.contrast && (
          <span className="mn-drill-tip-sub">{curated.contrast}</span>
        )}
      </div>
    );
  }

  if (!line) return null; // loading or failed → render nothing (no empty box)

  return (
    <div className="mn-enter mn-drill-tip" role="note">
      <div className="mn-drill-tip-body">{line}</div>
    </div>
  );
}

/** Shared post-answer teaching line (collocation / register / sandhi). */
export function DrillTip({ children, sub, title = null, color = null }) {
  if (!children) return null;
  return (
    <div
      className="mn-enter mn-drill-tip"
      role="note"
      style={color ? { '--mn-drill-tip-tint': color } : undefined}
    >
      {title ? <div className="mn-drill-tip-title">{title}</div> : null}
      <div className="mn-drill-tip-body">{children}</div>
      {sub ? <span className="mn-drill-tip-sub">{sub}</span> : null}
    </div>
  );
}

// Listening-discrimination drill — "which word did you hear?". Plays the word's
// audio; the learner picks it from sound-confusable foils (segmental minimal
// pairs — never tone-only twins, which would be unsolvable from isolated audio)
// shown as hanzi only, so the choice is made by ear, not by reading pinyin.
// Self-grading MC with an explicit Continue (the current MC
// convention). Reveals each option's pinyin + meaning after answering so the
// learner sees exactly how the sounds differed → graded on listening.
export function ListenChoiceCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const foils = soundAlikeFoils(word).slice(0, 2);
    if (foils.length < 2) return null;
    const options = [{ word, correct: true }, ...foils.map(f => ({ word: f, correct: false }))]
      .sort(() => Math.random() - 0.5);
    return { options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), CARD_AUTOPLAY_MS);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  if (!built) return <ListeningCard word={word} revealed />; // safety: shouldn't be picked

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Which word')} color="var(--mn-skill-listening)"
        note="Listen, then pick the word you heard" />
      <button
        onClick={() => speak(word.hanzi)}
        aria-label={t('Play audio')}
        style={{
          width: 108, height: 108, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={44} />
      </button>
      <button
        onClick={() => speak(word.hanzi, { rate: SLOW_RATE })}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                 color: 'var(--mn-skill-listening)' }}
      >
        {t('Slow')}
      </button>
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
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, lineHeight: 1, fontWeight: 400 }}>{opt.word.hanzi}</span>
              {picked != null && (
                <span style={{ minWidth: 0 }}>
                  <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.word.pinyin}</span>
                  <span className="mn-caption mn-enter" style={{ display: 'block', color: 'var(--mn-text-3)' }}>
                    {(opt.word.english || '').split(/[,;(]/)[0].trim()}
                  </span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {picked != null && !built.options[picked].correct && (
        <MicroCoach target={word} wrong={built.options[picked].word} mode="listen-choice" />
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Phonetics card — a true tone-DISCRIMINATION test. The two options are the real
// word and its one deterministic tone-foil (a non-word, e.g. àiqíng → àiqīng).
// ONE of them is played at random; the learner must pick which they HEARD — so
// they can't reason it out, they have to hear the tone. The real option always
// shows the real word (hanzi + pinyin); the foil shows its pinyin.
//
// The foil needs a pre-baked recording (scripts/generate-phonetics-audio.mjs). If
// it isn't baked yet, the card gracefully degrades to the older "pick the correct
// tones" mode (play the real word, pick its pinyin from text) — never broken.
// `onDone(correct)` advances; the parent maps correct→"good", wrong→"again".
export function PhoneticsCard({ word, onDone }) {
  const { t } = useUiLanguage();
  // Deterministic foil (seeded by word id) so it always matches the baked file.
  const pair = useMemo(() => makeMultiTonePairSeeded(word.pinyin, word.id), [word.id]);

  // Resolve mode + which option is the target, once per mount. `hearing` needs
  // the foil recording; without it we fall back to `reading` (target = real).
  const [plan, setPlan] = useState(null); // { mode, targetKey, order:[key,key] }
  useEffect(() => {
    if (!pair) return undefined;
    let cancelled = false;
    (async () => {
      const foilBaked = await hasPhoneticsFoil(pair.wrong);
      if (cancelled) return;
      const order = Math.random() < 0.5 ? ['real', 'foil'] : ['foil', 'real'];
      const mode = foilBaked ? 'hearing' : 'reading';
      // Hearing: play EITHER option at random. Reading (no foil audio): the real
      // word is the only thing we can voice, so it's always the target.
      const targetKey = mode === 'hearing' ? (Math.random() < 0.5 ? 'real' : 'foil') : 'real';
      setPlan({ mode, targetKey, order });
    })();
    return () => { cancelled = true; };
  }, [pair]);

  const playKey = useCallback((key) => {
    if (key === 'foil') speakPhoneticsFoil(pair.wrong);
    else speak(word.hanzi);
  }, [pair, word.hanzi]);
  // Slow (¾×) replay of whichever target was voiced — mirrors playKey.
  const playKeySlow = useCallback((key) => {
    if (key === 'foil') speakPhoneticsFoil(pair.wrong, { rate: SLOW_RATE, wait: true });
    else speak(word.hanzi, { rate: SLOW_RATE, wait: true });
  }, [pair, word.hanzi]);

  // Hand the runner's Q / W keys a bespoke replay so "hear it again" re-plays the
  // EXACT target this card voiced (which may be the tone-foil, not the real word).
  // Without this, the runner's default Q/W fallback is speak(word.hanzi) — it would
  // play the real word even on a foil trial, contradicting what the learner heard.
  // Registered unconditionally (hooks rule); null until the plan resolves, during
  // which the auto-play hasn't fired yet so the brief fallback is harmless.
  useCardAudio({
    word: plan ? () => playKey(plan.targetKey) : undefined,
    slow: plan ? () => playKeySlow(plan.targetKey) : undefined,
    slowTarget: 'word',
  });

  // Auto-play the target once the plan resolves.
  const playedRef = useRef(false);
  useEffect(() => {
    if (!plan || playedRef.current) return undefined;
    playedRef.current = true;
    const t = setTimeout(() => playKey(plan.targetKey), CARD_AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [plan, playKey]);

  const options = plan ? plan.order.map(key => ({ id: key, correct: key === plan.targetKey })) : [];
  const { picked, choose, advance } = useGradedAdvance(onDone, options);

  if (!pair) return null; // pool filtering guarantees a pair exists
  if (!plan) return <div style={{ minHeight: 260 }} aria-busy="true" />; // brief resolve

  const pick = (key) => choose(key, key === plan.targetKey);
  const note = plan.mode === 'hearing'
    ? 'You heard one of these — tap the one you heard'
    : 'Listen, then pick the tones you heard';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
      <DrillHeading label={t('Phonetics')} color="var(--mn-skill-phonetics)" note={note} />
      <button
        onClick={() => playKey(plan.targetKey)}
        aria-label={t('Replay what you heard')}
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
        {plan.order.map((key, i) => {
          const isReal = key === 'real';
          const isTarget = key === plan.targetKey;
          // The option that actually PLAYED is the correct answer.
          const showCorrect = picked && isTarget;
          const showWrong = picked === key && !isTarget;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
            : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
              : 'var(--mn-surface-2)';
          return (
            <button
              key={key}
              onClick={() => (picked ? playKey(key) : pick(key))}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: 'pointer',
              }}
            >
              {/* ONLY pinyin — never the hanzi. The learner can't tell which option
                  is the real word, so they decide by the tones they heard. The
                  hanzi and meaning show only after answering. The 1–9 mark is
                  the desktop corner chip (data-n), not a second number in the row. */}
              <span className="mn-mono" style={{ fontSize: 22, fontWeight: 600 }}>{isReal ? pair.correct : pair.wrong}</span>
              {/* Once answered, tapping an option replays its own recording so a
                  wrong pick becomes an A/B learning moment (no icon — the tile
                  itself is the tap target). */}
            </button>
          );
        })}
      </div>
      {picked && (
        <div className="mn-enter mn-body" style={{ marginTop: 4, color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {word.hanzi} · {word.pinyin} · {word.english}
        </div>
      )}
      {picked && plan && picked !== plan.targetKey && pair && (
        <div className="mn-enter" style={{
          width: '100%', padding: '12px 14px', borderRadius: 12,
          background: 'var(--mn-surface-2)', textAlign: 'left',
        }}>
          <span className="mn-body" style={{ color: 'var(--mn-text)', fontSize: 15, lineHeight: 1.45 }}>
            {t('Hear the contrast:')} <span className="mn-mono">{pair.correct}</span>
            {' · '}
            <span className="mn-mono">{pair.wrong}</span>
            {' — only the tones differ.'}
          </span>
        </div>
      )}
      {picked && <ContinueButton onClick={advance} />}
    </div>
  );
}

// The four tones the card offers, in citation order. Neutral (0) is deliberately
// absent: toneMarkSyllables gates neutral-tone words out of the pool entirely (the
// corpus marks them inconsistently), so offering a never-correct 5th option would
// only be a tell. Arrows are the canonical TONE_ARROW glyphs — the same marks the
// Sounds map and Tone Gym use, so a contour means one thing across the whole app.
const TONE_MARK_CHOICES = [1, 2, 3, 4];

// Tone marks drill — the word stands on screen in hanzi and the learner gives
// EACH character its tone. Where Tone match (PhoneticsCard) trains the ear
// ("which tones did you just hear?"), this trains recall of a word's tones from
// its written form. The word audio plays as the card appears (or on the first
// tap if the browser blocks autoplay). Tapping a character replays the word.
// The runner does not also auto-play this mode (AUDIO_ALWAYS_GATED_MODES), so
// the card's own play is the only one.
//
// GRADING — all-or-nothing, the rule every other multi-part card here already
// uses (lookalike-match, dictation, sentence-builder, component-build): the card
// grades the instant the last character is answered, and one wrong tone makes the
// whole card 'again'. Partial credit would be dishonest on the phonetics track —
// xué·xi is a mispronounced word, not half of a right one — and nothing is lost
// pedagogically, because the debrief prints every character's true tone, so the
// learner still sees exactly which syllable they missed.
//
// SANDHI — when spoken tone ≠ written tone, only the SPOKEN tone is correct
// (one option per character — see toneMarkSyllables). After grade, a note shows
// Written vs said patterns and names the rule (一/不/3-3). That matches audio
// (`speak()` is keyed on hanzi) and trains the sandhi itself, not citation marks.
//
// Interaction is the shared tile model: tap a tone to assign it, tap that same
// tone again to take it back while unsolved, 1–4 on desktop assigns the next
// unanswered character, Backspace pops the last assignment (TILE_MODES).
export function ToneMarksCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const built = useMemo(() => toneMarkSyllables(word), [word.id]);

  const [picks, setPicks] = useState({});     // character index → tone 1..4
  const [order, setOrder] = useState([]);     // characters in fill order (Backspace)
  const [result, setResult] = useState(null); // null | true | false
  const resultRef = useRef(null);
  resultRef.current = result;
  useAdvanceOnKey(result != null, () => onDone(!!resultRef.current));
  const tileKeys = useTileKeys();

  // The word plays as the card appears. If the browser blocks that, the first
  // tap anywhere starts it. Tapping the hanzi always replays, including after
  // the answer — that click is the only play, so the Hear control is not doubled.
  const autoKey = useRef('');
  useEffect(() => {
    if (!word?.id || autoKey.current === word.id) return undefined;
    autoKey.current = word.id;
    let pending = true;
    let gone = false;
    Promise.resolve()
      .then(() => speak(word.hanzi, { rejectIfBlocked: true }))
      .then(() => { pending = false; })
      .catch((err) => {
        if (gone || err?.name === 'NotAllowedError') return;
        pending = false;
      });
    const onDown = (event) => {
      if (!pending || gone) return;
      pending = false;
      if (event.target?.closest?.('[data-tone-say]')) return;
      speak(word.hanzi);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      gone = true;
      document.removeEventListener('pointerdown', onDown, true);
    };
  }, [word?.id, word?.hanzi]);

  if (!built) return <RecallCard word={word} revealed />; // pool filtering should prevent this

  const solved = result != null;

  const assign = (i, tone) => {
    if (solved || i == null) return;
    const next = { ...picks, [i]: tone };
    setPicks(next);
    setOrder(order.includes(i) ? order : [...order, i]);
    if (Object.keys(next).length === built.length) {
      setResult(built.every((s, k) => s.accepts.includes(next[k])));
    }
  };
  const pop = (i) => {
    if (solved || picks[i] == null) return;
    const next = { ...picks };
    delete next[i];
    setPicks(next);
    setOrder(order.filter(k => k !== i));
  };
  // Tapping the tone a character already holds takes it back; any other tone
  // replaces it. Re-assigning is free until the last character locks the card.
  const tapTone = (i, tone) => {
    if (solved) return;
    if (picks[i] === tone) { pop(i); return; }
    assign(i, tone);
  };

  tileKeys.current = {
    active: !solved,
    tileCount: TONE_MARK_CHOICES.length,
    place: (n) => {
      const i = built.findIndex((_, k) => picks[k] == null);
      if (i >= 0) assign(i, TONE_MARK_CHOICES[n]);
    },
    popLast: () => { if (order.length) pop(order[order.length - 1]); },
  };

  const tint = 'var(--mn-skill-phonetics)';
  const n = built.length;
  const colMax = isDesktop ? Math.min(200, Math.floor(620 / n)) : Math.min(150, Math.floor(340 / n));
  const glyphPx = isDesktop ? Math.min(56, Math.round(colMax * 0.4)) : Math.min(42, Math.round(colMax * 0.38));
  const btnH = isDesktop ? 48 : 46;
  const arrowPx = isDesktop ? 26 : 23;
  const gap = isDesktop ? 14 : 12;
  const tones = built.map(s => s.tone);
  const spokenTones = built.map(s => s.spokenTone);
  // Wherever the word is SAID differently from how it's written, explain the
  // rule after grade — grading already required the spoken tone. One plain
  // line per rule (deduped: a 3-char word can host the same rule twice).
  const sandhiNotes = [];
  for (const s of built) {
    if (s.sandhi === 'yi' || s.sandhi === 'bu') {
      const dir = s.spokenTone === 2 ? 'rises' : 'falls';
      const before = s.spokenTone === 2 ? 'a 4th tone' : 'a 1st, 2nd or 3rd tone';
      const writtenArrow = TONE_ARROW[s.tone] || '';
      const saidArrow = TONE_ARROW[s.spokenTone] || '';
      // No em-dash here: the line is already introduced by one ("said ↗ ↘ — …").
      const line = `${s.char} is written ${writtenArrow} but ${dir} to ${saidArrow} before ${before}.`;
      if (!sandhiNotes.includes(line)) sandhiNotes.push(line);
    } else if (s.sandhi === 'third') {
      const line = 'Two 3rd tones in a row: the first is said rising (↗), not 3rd.';
      if (!sandhiNotes.includes(line)) sandhiNotes.push(line);
    }
  }
  const hasSandhi = sandhiNotes.length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap, width: '100%' }}>
      <DrillHeading label={t('Tone marks')} color={tint} note="Give each character its tone" />

      <div style={{
        // A generous gap BETWEEN characters (wider than the 6px inside each
        // character's own 2×2 grid) so the selectors read as one-per-character
        // rather than a single undifferentiated bank of arrows.
        display: 'flex', gap: isDesktop ? 22 : 16, justifyContent: 'center',
        width: '100%', maxWidth: isDesktop ? 640 : 380,
      }}>
        {built.map((syl, i) => (
          <div key={syl.char + i} style={{
            flex: '1 1 0', maxWidth: colMax, minWidth: 0,
            display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center',
          }}>
            <button
              type="button"
              data-tone-say=""
              className="mn-tone-say"
              onClick={() => speak(word.hanzi)}
              aria-label={t('Play sound')}
              style={{
                width: '100%', minWidth: 44, minHeight: 44,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '2px 0', color: 'var(--mn-text)', cursor: 'pointer',
                background: 'transparent',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: glyphPx, fontWeight: 400, lineHeight: 1.1 }}>
                {syl.char}
              </span>
            </button>

            {/* The tone selector for THIS character. */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, width: '100%' }}>
              {TONE_MARK_CHOICES.map((tone, toneIdx) => {
                const chosen = picks[i] === tone;
                // Exactly one correct tone per syllable (spoken form). Written
                // citation is never co-lit — the sandhi note teaches that contrast.
                const showCorrect = solved && syl.accepts.includes(tone);
                const showWrong = solved && chosen && !syl.accepts.includes(tone);
                const border = showCorrect ? 'var(--mn-success)'
                  : showWrong ? 'var(--mn-danger)'
                  : chosen ? tint : 'transparent';
                const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                  : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                  : chosen ? `color-mix(in oklab, ${tint} 14%, var(--mn-surface-2))`
                  : 'var(--mn-surface-2)';
                return (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => tapTone(i, tone)}
                    disabled={solved}
                    className={optFeedbackClass(showCorrect, showWrong)}
                    data-n={toneIdx + 1}
                    aria-label={`Tone ${tone} for ${syl.char}`}
                    aria-pressed={chosen}
                    style={{
                      minHeight: btnH, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      borderRadius: 12, background: bg, border: `2px solid ${border}`,
                      color: chosen && !solved ? tint : 'var(--mn-text)',
                      cursor: solved ? 'default' : 'pointer',
                      transition: 'border-color 200ms ease, background 200ms ease',
                    }}
                  >
                    <span style={{ fontSize: arrowPx, fontWeight: 600, lineHeight: 1 }}>
                      {TONE_ARROW[tone]}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Debrief: every character's real syllable, right or wrong, so the
                learner leaves with the whole word's tones, not just a verdict.
                A missed syllable is emphasised by WEIGHT and full-strength text,
                never by colour — success-green already means "this tone is
                right" on the buttons directly above, so painting the syllable
                the learner got WRONG green would make one colour mean two
                opposite things in a single card. */}
            {solved && (() => {
              const missed = !syl.accepts.includes(picks[i]);
              return (
                <span className="mn-mono mn-enter" style={{
                  fontSize: isDesktop ? 16 : 15, lineHeight: 1.2, textAlign: 'center',
                  color: missed ? 'var(--mn-text)' : 'var(--mn-text-3)',
                  fontWeight: missed ? 600 : 400,
                  wordBreak: 'break-word',
                }}>
                  {syl.syllable}
                </span>
              );
            })()}
          </div>
        ))}
      </div>

      {solved && (
        <div className="mn-enter mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {word.english}
          {/* The sandhi note below prints written AND said patterns — don't
              repeat the written one here. */}
          {n > 1 && !hasSandhi && (
            <>
              <span style={{ color: 'var(--mn-text-3)' }}> · </span>
              <span style={{ letterSpacing: '0.12em' }}>{patternArrows(tones.join('-'))}</span>
            </>
          )}
        </div>
      )}
      {solved && hasSandhi && (
        <DrillTip
          sub={sandhiNotes.join(' ')}
        >
          <>
            {t('Written')} <span style={{ letterSpacing: '0.12em' }}>{patternArrows(tones.join('-'))}</span>
            {' · said '}
            <span style={{ letterSpacing: '0.12em' }}>{patternArrows(spokenTones.join('-'))}</span>
          </>
        </DrillTip>
      )}
      {solved && <ContinueButton onClick={() => onDone(!!result)} />}
    </div>
  );
}

// Antonym drill — "which is the opposite?" Self-grading multiple choice, same
// interaction model as PhoneticsCard. Graded on the reading skill (an opposite
// is a meaning relationship surfaced through reading), matching the live app.
export function AntonymCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const answers = antonymsFor(word);
    if (!answers.length) return null;
    const correct = answers[0];
    const correctIds = new Set(answers.map(a => a.id)); // any linked opposite grades correct
    // Distractors: prefer same word-type, never the answer/word itself or any of
    // its own opposites, so no option is also "correct".
    const exclude = new Set([word.id, ...answers.map(a => a.id)]);
    // Prefer one look-alike foil (the learner's own confused pair, else a curated
    // confusable) so a wrong option doubles as passive look-alike training. Capped
    // at one — the other slot stays a plain random distractor so difficulty holds.
    const confusable = confusableVocabDistractor(word, exclude);
    if (confusable) exclude.add(confusable.id);
    const need = confusable ? 1 : 2;
    const sameType = vocab.filter(v => !exclude.has(v.id) && v.type && v.type === word.type);
    const pool = (sameType.length >= 2 ? sameType : vocab.filter(v => !exclude.has(v.id)));
    const filler = [...pool].sort(() => Math.random() - 0.5).slice(0, need);
    const distractors = confusable ? [confusable, ...filler] : filler;
    const options = [correct, ...distractors]
      .map(o => ({ word: o, correct: correctIds.has(o.id) }))
      .sort(() => Math.random() - 0.5);
    return { correct, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Opposite')} color="var(--mn-skill-reading)"
        note="Pick the word that means the opposite" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* Standard hero ladder — the focus word must read at the same scale
            as in every other drill (a bespoke 64px here looked shrunken). */}
        <HanziHero
          hanzi={word.hanzi}
          onPlay={() => speak(word.hanzi)}
          className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        />
        <WordMeta word={word} />
      </div>
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} fontSize={16} />
      <div className="mn-gloss">{word.english}</div>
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
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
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
      {/* Missed with a concrete wrong word → micro-coach the meaning contrast. */}
      {picked != null && !built.options[picked].correct && (
        <MicroCoach target={word} wrong={built.options[picked].word} mode="antonym" />
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Synonym drill — "which means the same?" Same self-grading MC model as the
// antonym card. The pairs are same-meaning variant forms (short/long, e.g.
// 记 ↔ 记得), so the correct option almost always shares a character with the
// focus word. That overlap would give the answer away for free — so when it
// holds, we require the distractors to also share a character, hiding the tell.
// Graded on the reading skill, like the antonym drill.
export function SynonymCard({ word, onDone }) {
  const { t } = useUiLanguage();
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

    // One look-alike foil (personal confusion first, else curated) for passive
    // look-alike training — but only when the answer doesn't itself overlap the
    // prompt. In the overlap case the distractors must share a character to hide
    // the tell, and a confusable foil usually won't, so we skip it there to keep
    // the answer hidden. Excludes anything written like the prompt/answer too.
    let confusable = null;
    if (!answerShares) {
      confusable = confusableVocabDistractor(word, exclude);
      // excludeHanzi guards identical-glyph decoys (multi-meaning words written the
      // same as the prompt/answer); confusableVocabDistractor skips foils written
      // like the word/answer too, but enforce the explicit excludeHanzi set as well.
      if (confusable && excludeHanzi.has(confusable.hanzi)) confusable = null;
    }
    const need = confusable ? 1 : 2;
    const filler = [...pool].filter(v => !confusable || v.id !== confusable.id)
      .sort(() => Math.random() - 0.5).slice(0, need);
    const distractors = confusable ? [confusable, ...filler] : filler;
    const options = [correct, ...distractors]
      .map(o => ({ word: o, correct: correctIds.has(o.id) }))
      .sort(() => Math.random() - 0.5);
    return { correct, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Same meaning')} color="var(--mn-skill-reading)"
        note="Pick the word that means the same" />
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
        {/* Standard hero ladder — the focus word must read at the same scale
            as in every other drill (a bespoke 64px here looked shrunken). */}
        <HanziHero
          hanzi={word.hanzi}
          onPlay={() => speak(word.hanzi)}
          className={`mn-hanzi-hero mn-hanzi-hero-${Math.min(5, word.hanzi.length)}`}
        />
        <WordMeta word={word} />
      </div>
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} fontSize={16} />
      <div className="mn-gloss">{word.english}</div>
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
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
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
      {/* Missed with a concrete wrong word → micro-coach the meaning contrast. */}
      {picked != null && !built.options[picked].correct && (
        <MicroCoach target={word} wrong={built.options[picked].word} mode="synonym" />
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Measure-word drill — "which measure word does this noun take?" Self-grading
// multiple choice (same model as the antonym/synonym cards). The options are
// classifiers from MW_DEFS; the correct one(s) come from the noun's NOUN_MW
// entry. Graded on recall (knowing a noun's classifier is lexical knowledge).
export function MeasureWordCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const keys = measureWordKeys(word);
    if (!keys.length) return null;
    const correctKeys = new Set(keys);
    const pool = Object.keys(MW_DEFS).filter(k => !correctKeys.has(k));
    const distractors = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    const options = [keys[0], ...distractors]
      .map(k => ({ key: k, def: MW_DEFS[k], correct: correctKeys.has(k) }))
      .sort(() => Math.random() - 0.5);
    return { options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Measure word')} color="var(--mn-skill-recall)"
        note="Which measure word does this noun take?" />
      <button onClick={() => speak(word.hanzi)} className="mn-hanzi"
              style={{ fontSize: 56, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {word.hanzi}
      </button>
      <div className="mn-gloss">{word.pinyin} · {word.english}</div>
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
              key={opt.key}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left',
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, lineHeight: 1, fontWeight: 400 }}>{opt.def.hz}</span>
              <span style={{ minWidth: 0 }}>
                <span className="mn-mono mn-caption" style={{ display: 'block' }}>{opt.def.py}</span>
                {picked != null && (
                  <span className="mn-caption mn-enter" style={{ display: 'block' }}>{opt.def.en}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// In-context drill — the word inside a sentence, "what does it mean HERE?".
// Self-grading MC: the correct English vs two distractor meanings. Trains
// reading comprehension (working a word's sense out from its context), so it's
// graded on reading. Reuses clozeSample for a sentence that contains the word.
export function InContextCard({ word, onDone, studiedIds = null }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const sample = clozeSample(word, studiedIds);
    if (!sample) return null;
    const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
    const used = new Set([norm(word.english)]);
    const usedMeanings = [word.english];
    const usableMeaningFoil = (english) => meaningFoilAllowed(word, english, used, usedMeanings, norm);
    const distractors = [];
    // Bank-first: pedagogically confusable meanings for this exact word. Each
    // resolves to a real vocab; keep its english as the foil option. Anything
    // sharing the answer's meaning is dropped so no "wrong" option is secretly
    // right; unresolved/absent entries just leave the shortfall to the fallback.
    // `excludeComponentsOf` drops nested-hanzi foils (什么 / 干 against 干什么):
    // this card asks "what does it MEAN here", and a component's gloss is a piece
    // of the compound's own meaning, so it can't be a meaningfully wrong option.
    // (PickCharacterCard below deliberately does NOT pass this — see the helper.)
    for (const d of bankDistractors(word.id, {
      count: 2, exclude: new Set([word.id]), resolve: id => VOCAB_BY_ID[id],
      excludeComponentsOf: word.hanzi,
    })) {
      const k = norm(d.english);
      if (!usableMeaningFoil(d.english)) continue;
      used.add(k); distractors.push(d.english);
      usedMeanings.push(d.english);
      if (distractors.length >= 2) break;
    }
    // Fallback fill: same word-type, then any word — original behaviour, plus the
    // same nested-hanzi guard so a random draw can't reintroduce a component foil.
    if (distractors.length < 2) {
      const ok = v => v.id !== word.id && usableMeaningFoil(v.english) && !isComponentOverlap(word.hanzi, v.hanzi);
      const sameType = vocab.filter(v => ok(v) && v.type === word.type);
      const pool = sameType.length >= 2 ? sameType : vocab.filter(ok);
      for (const v of [...pool].sort(() => Math.random() - 0.5)) {
        const k = norm(v.english);
        if (!usableMeaningFoil(v.english)) continue;
        used.add(k); distractors.push(v.english);
        usedMeanings.push(v.english);
        if (distractors.length >= 2) break;
      }
    }
    if (distractors.length < 2) return null;
    const options = [{ text: word.english, correct: true }, ...distractors.map(t => ({ text: t, correct: false }))]
      .sort(() => Math.random() - 0.5);
    return { sample, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  // The sentence is the subject: E plays it, S slows it; R plays the isolated
  // headword. Hook before the early return to keep hook order stable.
  const bz = built?.sample?.zh;
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: bz ? () => speakSentence(bz, { wait: true }) : null,
    slow: bz ? () => speakSentence(bz, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });

  if (!built) return <RecallCard word={word} revealed />;

  const { sample } = built;
  // Standalone-word highlight so we don't paint 中 inside 中国 (etc.).
  const segs = highlightWordInSentence(sample.zh, word.hanzi);

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('In context')} color="var(--mn-skill-reading)"
        note="What does the highlighted word mean here?" />
      <button onClick={audio.playSentence} className={`mn-hanzi${audio.playing === 'sentence' ? ' mn-speaking' : ''}`}
        style={{ fontSize: 34, lineHeight: 1.5, textAlign: 'center', background: 'transparent' }}>
        {segs.map((seg, i) => (
          seg.highlighted
            ? <span key={i} style={{ color: 'var(--mn-skill-reading)', fontWeight: 500 }}>{seg.text}</span>
            : <span key={i}>{seg.text}</span>
        ))}
      </button>
      <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{sample.py}</div>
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
              key={opt.text + i}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                padding: '14px 16px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                fontSize: 16, fontWeight: 500, textAlign: 'center',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-body" style={{ marginTop: 2, color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {sample.en}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Collocation drill — "which word completes the sentence?" A curated sentence
// with a blank where only ONE of two near-synonyms fits; the foil is the
// plausible wrong choice. Self-grading 2-option MC; the rule note is revealed
// after answering. Production output practice → graded on production.
export function CollocationCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const pairs = collocationPairsFor(word);
    if (!pairs.length) return null;
    const pair = pairs[0];
    const options = buildCollocationOptions(word, pair);
    return { pair, options };
  }, [word]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const { pair } = built;
  const [before, after] = pair.sentence.split('＿＿');
  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Collocation')} color="var(--mn-skill-production)"
        note="Which word completes the sentence?" />
      <div className="mn-hanzi" style={{ fontSize: 34, lineHeight: 1.5, textAlign: 'center' }}>
        {before}
        <span style={{ color: picked != null ? 'var(--mn-skill-production)' : 'var(--mn-text-3)', fontWeight: 500 }}>
          {picked != null ? pair.correctHanzi : '＿＿'}
        </span>
        {after}
      </div>
      <div className="mn-mono mn-caption" style={{ fontSize: 15 }}>{pair.pinyin}</div>
      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                flex: 1, padding: '14px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{opt.hanzi}</span>
              {opt.py && <span className="mn-mono mn-caption">{opt.py}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter" style={{ textAlign: 'center', width: '100%' }}>
          <div className="mn-gloss" style={{ marginBottom: pair.note ? 10 : 0 }}>{pair.english}</div>
          {pair.note ? (
            <DrillTip title={t('Explanation')} color="var(--mn-skill-production)">
              {pair.note}
            </DrillTip>
          ) : null}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Spot-the-radical drill — show a character; pick which radical it contains.
// Self-grading MC. Distractors are other radicals' glyphs, excluding any radical
// the character actually has (so there's exactly one right answer). Reveals the
// radical's meaning. Character-structure awareness → graded on writing.
export function SpotRadicalCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const r = radicalForWord(word);
    if (!r) return null;
    const { char, def } = r;
    const correctGlyph = def.form || def.hz;
    // Glyphs of every radical this char contains — never offer one as a foil.
    const charGlyphs = new Set(
      getRadicalsForChar(char).map(k => RADICAL_DEFS[k]?.form || RADICAL_DEFS[k]?.hz).filter(Boolean)
    );
    const seen = new Set([correctGlyph]);
    const distractors = [];
    for (const d of Object.values(RADICAL_DEFS).sort(() => Math.random() - 0.5)) {
      const g = d.form || d.hz;
      if (charGlyphs.has(g) || seen.has(g)) continue;
      seen.add(g); distractors.push(g);
      if (distractors.length >= 3) break;
    }
    if (distractors.length < 3) return null;
    const options = [correctGlyph, ...distractors]
      .map(g => ({ glyph: g, correct: g === correctGlyph }))
      .sort(() => Math.random() - 0.5);
    return { char, def, options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Spot the radical')} color="var(--mn-skill-writing)"
        note="Which radical does this character contain?" />
      <button onClick={() => speak(built.char)} className="mn-hanzi"
        style={{ fontSize: 80, fontWeight: 300, lineHeight: 1, background: 'transparent' }}>
        {built.char}
      </button>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.glyph + i}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                padding: '14px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 32, fontWeight: 400, lineHeight: 1 }}>{opt.glyph}</span>
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          {built.def.form || built.def.hz} · {built.def.meaning}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Word-family drill — "spot the odd one out". Three members of a curated lexical
// family (Four Seasons, Compass Points, …) plus one intruder; tap the word that
// doesn't belong. Self-grading; the family name is revealed after. Trains the
// semantic grouping that aids reading recall → graded on reading.
export function WordFamilyCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const wf = wordFamilyFor(word);
    if (!wf) return null;
    const { family, members } = wf;
    const memberIds = new Set(members.map(m => m.id));
    const others = members.filter(m => m.id !== word.id).sort(() => Math.random() - 0.5).slice(0, 2);
    if (others.length < 2) return null;
    const fam3 = [word, ...others];
    // Intruder: not in this family, ideally a different type so it reads as a
    // genuine outsider rather than a near-member.
    const pool = vocab.filter(v => !memberIds.has(v.id));
    const diffType = pool.filter(v => v.type && v.type !== word.type);
    const from = diffType.length ? diffType : pool;
    const intruder = from[Math.floor(Math.random() * from.length)];
    if (!intruder) return null;
    const options = [...fam3.map(m => ({ word: m, intruder: false })), { word: intruder, intruder: true }]
      .sort(() => Math.random() - 0.5);
    return { family, options };
  }, [word.id]);

  // Odd-one-out: the "correct" pick is the intruder, so map it onto `correct`
  // for the shared number-key selection.
  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options?.map(o => ({ correct: o.intruder })));

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].intruder);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Word family')} color="var(--mn-skill-reading)"
        note="Which word doesn't belong?" />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          // After answering: the intruder is the right pick → green; a wrong pick
          // (a real family member) → red.
          const showCorrect = picked != null && opt.intruder;
          const showWrong = picked === i && !opt.intruder;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.word.id}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                padding: '16px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, fontWeight: 400, lineHeight: 1 }}>{opt.word.hanzi}</span>
              <span className="mn-mono mn-caption">{opt.word.pinyin}</span>
              {picked != null && <span className="mn-caption mn-enter">{opt.word.english}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && (
        <div className="mn-enter mn-body" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
          Family: {built.family.icon} {built.family.name}
        </div>
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Look-alikes drill — two visually confusable characters; pick the one that
// means the prompt. Self-grading 2-option MC. After answering, both options show
// their pinyin/meaning so the learner sees exactly how the look-alike differs.
// On a wrong pick we also surface the curated "how to tell them apart" tip (when
// one exists) — that's the teaching moment. Visual identification → graded on reading.
export function LookAlikesCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const foil = confusableFoilFor(word);
    if (!foil) return null;
    const meaning = primaryGloss(word.english);
    const options = [
      { hanzi: word.hanzi, py: word.pinyin, en: meaning, correct: true },
      { hanzi: foil.char, py: foil.pinyin, en: foil.english, correct: false },
    ].sort(() => Math.random() - 0.5);
    // Foil's vocab id (or null for a sub-character component with no vocab entry).
    // On a wrong answer this becomes the confusedWith key so the teacher
    // "confused pairs" analytics see this look-alike mix-up. null → record nothing.
    // Curated disambiguation tip for this pair (null for the many sub-character
    // foils absent from the 188-entry tips file) — shown as post-answer feedback.
    return { meaning, options, foilVocabId: foil.id || null, tip: tipForPair(word.hanzi, foil.char) };
  }, [word.id]);

  // Wrap onDone so a WRONG pick carries the foil's vocab id through to grading,
  // matching classic's charDisc confusedWith tracking. A correct pick passes no id.
  const done = (ok) => onDone(ok, !ok && built?.foilVocabId ? { confusedWithId: built.foilVocabId } : undefined);
  const { picked, choose, advance } = useGradedAdvance(done, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Look-alikes')} color="var(--mn-skill-reading)"
        note={`Which character means “${built.meaning}”?`} />
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16 }}>
        {word.pinyin}
      </button>
      <div style={{ display: 'flex', gap: 12, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi + i}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                flex: 1, padding: '20px 12px', borderRadius: 16, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 52, fontWeight: 400, lineHeight: 1 }}>{opt.hanzi}</span>
              {picked != null && (
                <span className="mn-enter" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                  {opt.py && <span className="mn-mono mn-caption">{opt.py}</span>}
                  {opt.en && <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{opt.en}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* After a WRONG pick, surface the curated "how to tell them apart" tip when
          one exists. When it doesn't (the many sub-character / uncurated pairs),
          the micro-coach fills the gap with an LLM line — but only when the foil
          is a concrete vocab word (foilVocabId) so the confusion has a real key.
          Both degrade cleanly to nothing (no tip / not signed in / cold miss). */}
      {picked != null && !built.options[picked].correct && (
        built.tip ? (
          <DrillTip sub={built.tip.contrast || null}>{built.tip.tip}</DrillTip>
        ) : built.foilVocabId ? (
          <MicroCoach
            target={word}
            wrong={{
              id: built.foilVocabId,
              hanzi: built.options[picked].hanzi,
              pinyin: built.options[picked].py,
              english: built.options[picked].en,
            }}
            mode="char-disc"
          />
        ) : null
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Match-twins drill — a whole cluster of look-alike characters at once (2–4),
// each waiting for its own label. The rack holds either every READING or every
// MEANING in the cluster (one variant per card, chosen once per word); tap a
// label then tap the slot under the character it belongs to. Where Look-alikes
// asks one binary question, this forces the learner to separate the whole family
// — you can't get there by elimination when three near-identical glyphs are on
// screen. Graded all-or-nothing on reading; a wrong grid reveals the full
// mapping so the mix-up is corrected on the spot.
function twinMeaningCaption(member, variant) {
  if (!member) return null;
  const entry = (member.id && VOCAB_BY_ID[member.id])
    || vocabAll.find((item) => item.hanzi === member.char)
    || null;
  const spanish = String(entry?.spanish || '').trim();
  const english = String(member.english || entry?.english || '').trim();
  return spanish || (variant === 'meaning' ? null : (english || null));
}

export function LookAlikeMatchCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const built = useMemo(() => {
    // Both the variant choice and the two shuffles happen ONCE per word, here —
    // never during render (purity), so the grid doesn't reshuffle under a tap.
    const viable = LOOKALIKE_MATCH_VARIANTS
      .map(v => lookAlikeMatchSet(word, v))
      .filter(Boolean);
    if (!viable.length) return null;
    const set = viable[Math.floor(Math.random() * viable.length)];
    const tabs = [...set.chars].sort(() => Math.random() - 0.5);
    // Each rack label remembers the tab it belongs to, so grading is a lookup.
    const rack = tabs.map((c, slot) => ({ label: c.label, slot })).sort(() => Math.random() - 0.5);
    return { variant: set.variant, tabs, rack };
  }, [word.id]);

  const [assigned, setAssigned] = useState({});   // slot index → rack index
  const [order, setOrder] = useState([]);         // slots in fill order (Backspace)
  const [selLabel, setSelLabel] = useState(null); // rack index waiting for a slot
  const [activeSlot, setActiveSlot] = useState(null); // slot waiting for a label
  const [result, setResult] = useState(null);     // null | true | false
  // Pointer-drag ghost (not HTML5 DnD — that API is hostile to touch).
  // null | { rackIdx, x, y, dragging, overSlot }
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const dropEls = useRef([]); // whole character columns — generous drop targets
  const suppressLabelClick = useRef(false);
  // Enter/Space must report exactly what Continue reports (including the
  // confused-with id), but that reporter is only definable past the early
  // return — so the key handler calls through a ref the render fills.
  const doneRef = useRef(null);
  useAdvanceOnKey(result != null, () => doneRef.current?.());
  const tileKeys = useTileKeys();

  if (!built) return <RecallCard word={word} revealed />;
  const { tabs, rack, variant } = built;
  const usedRack = new Set(Object.values(assigned));
  const solved = result != null;

  const place = (rackIdx, slot) => {
    if (solved || rackIdx == null || slot == null) return;
    if (usedRack.has(rackIdx) || assigned[slot] != null) return;
    const next = { ...assigned, [slot]: rackIdx };
    setAssigned(next);
    setOrder([...order, slot]);
    setSelLabel(null);
    setActiveSlot(null);
    // All-or-nothing: the grid grades the moment the last slot is filled.
    if (Object.keys(next).length === tabs.length) {
      setResult(tabs.every((_, s) => rack[next[s]].slot === s));
    }
  };
  const pop = (slot) => {
    if (solved || assigned[slot] == null) return;
    const next = { ...assigned };
    delete next[slot];
    setAssigned(next);
    setOrder(order.filter(s => s !== slot));
    setSelLabel(null);
    setActiveSlot(null);
  };
  // Tap-to-slot in either order: label-then-slot, or slot-then-label.
  const tapLabel = (i) => {
    if (solved || usedRack.has(i)) return;
    if (activeSlot != null) { place(i, activeSlot); return; }
    setSelLabel(prev => (prev === i ? null : i));
  };
  const tapSlot = (s) => {
    if (solved) return;
    if (assigned[s] != null) { pop(s); return; }
    if (selLabel != null) { place(selLabel, s); return; }
    setActiveSlot(prev => (prev === s ? null : s));
  };

  const hitSlotAt = (clientX, clientY) => {
    for (let s = 0; s < tabs.length; s++) {
      if (assigned[s] != null) continue;
      const el = dropEls.current[s];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return s;
      }
    }
    return null;
  };

  const onLabelPointerDown = (e, i) => {
    if (solved || usedRack.has(i) || e.button === 2) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
    dragRef.current = {
      rackIdx: i,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      dragging: false,
      overSlot: null,
    };
    setDrag({ ...dragRef.current });
  };

  const onLabelPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.dragging && (dx * dx + dy * dy) >= 64) {
      d.dragging = true;
      suppressLabelClick.current = true;
      setSelLabel(null);
      setActiveSlot(null);
    }
    d.x = e.clientX;
    d.y = e.clientY;
    d.overSlot = d.dragging ? hitSlotAt(e.clientX, e.clientY) : null;
    setDrag({ ...d });
  };

  const onLabelPointerUp = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    if (d.dragging) {
      const slot = d.overSlot ?? hitSlotAt(e.clientX, e.clientY);
      if (slot != null) place(d.rackIdx, slot);
      // Swallow the click that follows a successful/cancelled drag.
      suppressLabelClick.current = true;
    }
  };

  const onLabelClick = (i) => {
    if (suppressLabelClick.current) {
      suppressLabelClick.current = false;
      return;
    }
    tapLabel(i);
  };

  tileKeys.current = {
    active: !solved,
    tileCount: Math.max(rack.length, tabs.length),
    // Same two-step as tap: first number picks a rack label, second picks a
    // character slot. Pressing the selected label again deselects it.
    place: (n) => {
      if (selLabel == null) {
        if (n >= rack.length || usedRack.has(n)) return;
        tapLabel(n);
        return;
      }
      if (n === selLabel) {
        tapLabel(n);
        return;
      }
      if (n < tabs.length) tapSlot(n);
    },
    popLast: () => { if (order.length) pop(order[order.length - 1]); },
  };

  // On a miss, report WHICH character the learner handed the headword's label to
  // — that's a real mix-up, and rateWord grows the confusion map from it (the
  // same signal Look-alikes records). Sub-character foils carry no vocab id, so
  // there's simply nothing to record for those.
  const done = () => {
    if (result) { onDone(true); return; }
    const targetSlot = tabs.findIndex(t => t.id === word.id);
    const gaveTo = targetSlot >= 0 && assigned[targetSlot] != null
      ? tabs[rack[assigned[targetSlot]].slot] : null;
    const confusedWithId = gaveTo && gaveTo.id && gaveTo.id !== word.id ? gaveTo.id : null;
    onDone(false, confusedWithId ? { confusedWithId } : undefined);
  };
  doneRef.current = done;

  const tint = 'var(--mn-skill-reading)';
  const labelClass = variant === 'pinyin' ? 'mn-mono' : 'mn-body';
  const n = Math.max(2, tabs.length);
  const colMax = isDesktop ? Math.min(96, Math.floor(440 / n)) : Math.min(80, Math.floor(320 / n));
  const glyphBox = isDesktop ? 68 : 54;
  const glyphPx = isDesktop ? 44 : 32;
  const slotMinH = isDesktop ? 34 : 32;
  const slotLabelPx = isDesktop ? 13 : 12;
  const rackLabelPx = isDesktop ? 14 : 13;
  const colGap = isDesktop ? 10 : 8;

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      gap: isDesktop ? 14 : 12, width: '100%',
    }}>
      <DrillHeading label={t('Match twins')} color={tint}
        note={variant === 'pinyin'
          ? 'Give each look-alike its own pinyin'
          : 'Give each look-alike its own meaning'} />

      {/* Character tabs, each over its label slot. */}
      <div style={{
        display: 'flex', gap: colGap, justifyContent: 'center',
        width: '100%', maxWidth: isDesktop ? 420 : 320,
      }}>
        {tabs.map((c, s) => {
          const rackIdx = assigned[s];
          const filled = rackIdx != null;
          const slotRight = solved && filled && rack[rackIdx].slot === s;
          const slotWrong = solved && filled && rack[rackIdx].slot !== s;
          const dragOver = !filled && drag?.dragging && drag.overSlot === s;
          const border = slotRight ? 'var(--mn-success)'
            : slotWrong ? 'var(--mn-danger)'
            : dragOver || activeSlot === s ? tint
            : 'var(--mn-text-3)';
          return (
            <div
              key={c.char + s}
              ref={(el) => { dropEls.current[s] = el; }}
              style={{
                flex: '1 1 0', maxWidth: colMax,
                display: 'flex', flexDirection: 'column', gap: isDesktop ? 8 : 6, minWidth: 0,
              }}
            >
              {/* Glyph tab — the Characters-grid tile, hanzi only. Silent while
                  unsolved (in the pinyin variant its reading IS the answer);
                  tap-to-hear comes back once the grid is graded. */}
              <button
                type="button"
                onClick={() => (solved ? speak(c.char) : tapSlot(s))}
                aria-label={`Character ${s + 1}, ${c.char}`}
                style={{
                  width: glyphBox, height: glyphBox, margin: '0 auto',
                  boxSizing: 'border-box',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 12,
                  background: dragOver
                    ? `color-mix(in oklab, ${tint} 10%, var(--mn-surface-2))`
                    : 'var(--mn-surface-2)',
                  border: `0.5px solid color-mix(in oklab, ${tint} ${dragOver ? 55 : 28}%, transparent)`,
                  color: 'var(--mn-text)', cursor: 'pointer', minWidth: 0,
                  position: 'relative',
                }}
              >
                <span className="mn-mono" style={{
                  position: 'absolute', top: 3, left: 5, fontSize: 10, fontWeight: 650,
                  color: selLabel != null ? tint : 'var(--mn-text-3)', lineHeight: 1,
                }}>{s + 1}</span>
                <span className="mn-hanzi" style={{ fontSize: glyphPx, fontWeight: 400, lineHeight: 1 }}>{c.char}</span>
              </button>

              {/* Label slot — drop target for dragged rack labels; tap still works. */}
              <button
                type="button"
                onClick={() => tapSlot(s)}
                disabled={solved && !filled}
                aria-label={`Label slot for ${c.char}`}
                style={{
                  width: '100%', minHeight: slotMinH, boxSizing: 'border-box',
                  padding: isDesktop ? '6px 4px' : '5px 3px',
                  borderRadius: 8,
                  border: `${filled || activeSlot === s || dragOver ? 2 : 1}px ${filled ? 'solid' : 'dashed'} color-mix(in oklab, ${border} ${filled || activeSlot === s || dragOver ? 70 : 34}%, transparent)`,
                  background: slotRight ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                    : slotWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                    : dragOver ? `color-mix(in oklab, ${tint} 12%, var(--mn-surface-2))`
                    : filled ? 'var(--mn-surface-2)' : 'transparent',
                  color: 'var(--mn-text)', cursor: solved ? 'default' : 'pointer',
                  transition: 'border-color 200ms ease, background 200ms ease',
                }}
              >
                <span className={labelClass} style={{ fontSize: slotLabelPx, lineHeight: 1.2, wordBreak: 'break-word' }}>
                  {filled ? rack[rackIdx].label : '\u00a0'}
                </span>
              </button>

              {(() => {
                const caption = twinMeaningCaption(c, variant);
                const show = slotRight && !!caption;
                return (
                  <span
                    className={show ? 'mn-caption mn-enter' : 'mn-caption'}
                    title={show ? caption : undefined}
                    style={{
                      fontSize: isDesktop ? 12 : 11,
                      lineHeight: 1.25,
                      minHeight: '2.5em',
                      textAlign: 'center',
                      color: 'var(--mn-success)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      wordBreak: 'break-word',
                      visibility: show ? 'visible' : 'hidden',
                    }}
                  >
                    {show ? caption : '\u00a0'}
                  </span>
                );
              })()}

              {/* Wrong grid → show every character's real label, so the learner
                  leaves with the whole mapping rather than a red box. */}
              {result === false && (
                <span className={`${labelClass} mn-enter`} style={{
                  fontSize: isDesktop ? 14 : 13, lineHeight: 1.25, textAlign: 'center',
                  color: 'var(--mn-success)', wordBreak: 'break-word',
                }}>
                  {c.label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Label rack */}
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: isDesktop ? 8 : 6,
        justifyContent: 'center', width: '100%', maxWidth: isDesktop ? 420 : 320,
      }}>
        {rack.map((r, i) => {
          const spent = usedRack.has(i);
          const chosen = selLabel === i;
          const lifting = drag?.dragging && drag.rackIdx === i;
          return (
            <button
              type="button"
              key={r.label + i}
              data-n={i + 1}
              onClick={() => onLabelClick(i)}
              onPointerDown={(e) => onLabelPointerDown(e, i)}
              onPointerMove={onLabelPointerMove}
              onPointerUp={onLabelPointerUp}
              onPointerCancel={onLabelPointerUp}
              disabled={spent || solved}
              style={{
                padding: isDesktop ? '7px 12px' : '6px 10px', borderRadius: 10,
                background: chosen || lifting
                  ? `color-mix(in oklab, ${tint} 14%, var(--mn-surface-2))`
                  : 'var(--mn-surface-2)',
                border: `2px solid ${chosen || lifting ? tint : 'transparent'}`,
                color: 'var(--mn-text)',
                opacity: spent ? 0.28 : lifting ? 0.35 : 1,
                cursor: spent || solved ? 'default' : drag?.dragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                userSelect: 'none',
                transition: lifting
                  ? 'none'
                  : 'opacity 160ms ease, border-color 160ms ease, background 160ms ease',
              }}
            >
              <span className={labelClass} style={{ fontSize: rackLabelPx }}>
                <span className="mn-opt-key">{i + 1}</span>
                {r.label}
              </span>
            </button>
          );
        })}
      </div>

      {drag?.dragging && drag.rackIdx != null && rack[drag.rackIdx] && (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            left: drag.x,
            top: drag.y,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            zIndex: 80,
            padding: isDesktop ? '12px 18px' : '10px 14px',
            borderRadius: 12,
            background: `color-mix(in oklab, ${tint} 18%, var(--mn-surface))`,
            border: `2px solid ${tint}`,
            boxShadow: '0 8px 24px color-mix(in oklab, var(--mn-text) 18%, transparent)',
            color: 'var(--mn-text)',
          }}
        >
          <span className={labelClass} style={{ fontSize: rackLabelPx }}>
            {rack[drag.rackIdx].label}
          </span>
        </div>
      )}

      {solved && <ContinueButton onClick={done} />}
    </div>
  );
}

// Pick-the-character drill — meaning (+ pinyin) → choose the right hanzi from
// four. The inverse of Recall (which goes character → meaning); tests that the
// learner can summon a word's WRITTEN form, so it's graded on writing.
export function PickCharacterCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const random = pickCharDistractors(word);
    if (!random) return null; // gate: need 3 meaning-distinct foils
    const norm = s => (s || '').toLowerCase().split(/[,;(]/)[0].trim();
    // Bank-first: pedagogically confusable words make sharper hanzi foils than
    // random ones. Draw up to 3, keeping them meaning-distinct from the answer and
    // from each other; whatever the bank can't supply is filled from the random
    // pool below (so a word with no bank entry behaves exactly as before).
    const usedEn = new Set([norm(word.english)]);
    // Options render as bare hanzi (opt.word.hanzi), so a foil that's a DIFFERENT
    // meaning-entry of the SAME character (distinct id + english, e.g. 钟 "bell"
    // vs 钟 "clock") would show as a second identical glyph — an unanswerable card.
    // Guard every foil on hanzi too, seeded with the answer's own character.
    const usedHanzi = new Set([word.hanzi]);
    const bankFoils = [];
    for (const d of bankDistractors(word.id, { count: 3, exclude: new Set([word.id]), resolve: id => VOCAB_BY_ID[id] })) {
      const k = norm(d.english);
      // Drop 学/学习-style traps: related English + shared glyph with no context.
      if (usedEn.has(k) || usedHanzi.has(d.hanzi) || isAmbiguousCharPickFoil(word, d)) continue;
      usedEn.add(k); usedHanzi.add(d.hanzi); bankFoils.push(d);
    }
    // Merge bank foils + random fill to 3 meaning-distinct foils.
    const merged = [...bankFoils];
    const mergedIds = new Set([word.id, ...merged.map(v => v.id)]);
    for (const v of random) {
      if (merged.length >= 3) break;
      if (mergedIds.has(v.id) || usedEn.has(norm(v.english)) || usedHanzi.has(v.hanzi)
          || isAmbiguousCharPickFoil(word, v)) continue;
      merged.push(v); mergedIds.add(v.id); usedEn.add(norm(v.english)); usedHanzi.add(v.hanzi);
    }
    const baseFoils = merged.slice(0, 3);
    // Swap one foil for a look-alike (personal confusion first, else a curated
    // confusable) so this MC also trains look-alike discrimination. Capped at one;
    // the rest stay meaning-distinct foils so difficulty holds. The confusable is
    // real vocab (id:null sub-character foils are filtered out), never the answer
    // or a duplicate of another option — and never a near-synonym trap.
    const used = new Set([word.id, ...baseFoils.map(v => v.id)]);
    const confusableRaw = confusableVocabDistractor(word, used);
    const confusable = confusableRaw && !isAmbiguousCharPickFoil(word, confusableRaw)
      ? confusableRaw : null;
    const distractors = confusable ? [confusable, ...baseFoils.slice(0, 2)] : baseFoils;
    const options = [word, ...distractors]
      .map(w => ({ word: w, correct: w.id === word.id }))
      .sort(() => Math.random() - 0.5);
    return { options };
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;

  const pick = (i) => choose(i, built.options[i].correct);

  // Single-character headwords often have a multi-char synonym (学 / 学习). When
  // we still have a short gloss, hint the form length so the prompt isn't bare.
  const formHint = [...(word.hanzi || '')].length === 1
    ? 'one character'
    : [...(word.hanzi || '')].length > 1
      ? `${[...word.hanzi].length} characters`
      : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Pick character')} color="var(--mn-skill-writing)"
        note="Choose the Chinese for this meaning — no pinyin cue" />
      <div className="mn-title-2">{word.english}</div>
      {formHint && (
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)', marginTop: -6 }}>
          {formHint}
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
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
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                padding: '16px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 32, fontWeight: 400, lineHeight: 1.1 }}>{opt.word.hanzi}</span>
              {picked != null && <span className="mn-mono mn-caption mn-enter">{opt.word.pinyin}</span>}
            </button>
          );
        })}
      </div>
      {/* Missed with a concrete wrong character → micro-coach the difference. */}
      {picked != null && !built.options[picked].correct && (
        <MicroCoach target={word} wrong={built.options[picked].word} mode="char-pick" />
      )}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}

// Assemble word — English meaning → build the Chinese word from character tiles.
// No pinyin cue (that's the point of the L1→Chinese lane). Multi-char only;
// distractors are other single characters. Self-grading → production.
export function AssembleWordCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const chars = assembleWordChars(word);
    if (!chars) return null;
    const target = word.hanzi;
    const need = new Set(chars);
    const pool = vocab
      .filter(v => [...v.hanzi].length === 1 && !need.has(v.hanzi))
      .map(v => v.hanzi);
    const distractors = [...new Set(pool)].sort(() => Math.random() - 0.5).slice(0, Math.min(3, chars.length + 1));
    const tiles = [...chars, ...distractors].sort(() => Math.random() - 0.5);
    return { chars, tiles, target, slotCount: chars.length };
  }, [word.id]);

  // Sparse answer row (tile index | null) — same model as sentence-builder so a
  // drag can land on any empty slot, not only "next".
  const [slots, setSlots] = useState(() => Array(built?.slotCount || 0).fill(null));
  const [result, setResult] = useState(null);
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const dropEls = useRef([]);
  const suppressRackClick = useRef(false);
  useAdvanceOnKey(result != null, () => onDone(result));
  const tileKeys = useTileKeys();

  if (!built) return <RecallCard word={word} revealed />;
  const { tiles, target, slotCount } = built;
  const tint = 'var(--mn-skill-production)';
  const used = new Set(slots.filter((x) => x != null));
  const solved = result != null;

  const placeIn = (tileIdx, pos) => {
    if (solved || tileIdx == null || pos == null) return;
    if (used.has(tileIdx) || slots[pos] != null) return;
    const next = slots.slice();
    next[pos] = tileIdx;
    setSlots(next);
    if (next.every((x) => x != null)) {
      setResult(next.map((i) => tiles[i]).join('') === target);
    }
  };
  const placeNext = (tileIdx) => {
    const pos = slots.findIndex((x) => x == null);
    if (pos >= 0) placeIn(tileIdx, pos);
  };
  const popAt = (pos) => {
    if (solved || slots[pos] == null) return;
    const next = slots.slice();
    next[pos] = null;
    setSlots(next);
  };

  const hitSlotAt = (clientX, clientY) => {
    for (let pos = 0; pos < slotCount; pos++) {
      if (slots[pos] != null) continue;
      const el = dropEls.current[pos];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return pos;
      }
    }
    return null;
  };

  const onRackPointerDown = (e, i) => {
    if (solved || used.has(i) || e.button === 2) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
    dragRef.current = {
      rackIdx: i,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      dragging: false,
      overSlot: null,
    };
    setDrag({ ...dragRef.current });
  };

  const onRackPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.dragging && (dx * dx + dy * dy) >= 64) {
      d.dragging = true;
      suppressRackClick.current = true;
    }
    d.x = e.clientX;
    d.y = e.clientY;
    d.overSlot = d.dragging ? hitSlotAt(e.clientX, e.clientY) : null;
    setDrag({ ...d });
  };

  const onRackPointerUp = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    if (d.dragging) {
      const pos = d.overSlot ?? hitSlotAt(e.clientX, e.clientY);
      if (pos != null) placeIn(d.rackIdx, pos);
      suppressRackClick.current = true;
    }
  };

  const onRackClick = (i) => {
    if (suppressRackClick.current) {
      suppressRackClick.current = false;
      return;
    }
    placeNext(i);
  };

  tileKeys.current = {
    active: !solved,
    tileCount: tiles.length,
    place: placeNext,
    popLast: () => {
      for (let i = slots.length - 1; i >= 0; i--) {
        if (slots[i] != null) { popAt(i); return; }
      }
    },
  };

  const slotBorder = !solved ? 'var(--mn-text-3)'
    : result ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Assemble')} color="var(--mn-skill-production)"
        note="Tap or drag the characters into order" />
      <div className="mn-title-2" style={{ textAlign: 'center', maxWidth: 360 }}>{word.english}</div>

      <div style={{ display: 'flex', gap: 8 }}>
        {Array.from({ length: slotCount }).map((_, pos) => {
          const tileIdx = slots[pos];
          const filled = tileIdx != null;
          const dragOver = !filled && drag?.dragging && drag.overSlot === pos;
          return (
            <button
              key={pos}
              type="button"
              ref={(el) => { dropEls.current[pos] = el; }}
              onClick={() => filled && popAt(pos)}
              disabled={!filled || solved}
              aria-label={filled ? `Slot ${pos + 1}, remove` : `Slot ${pos + 1}`}
              style={{
                width: 56, height: 56, borderRadius: 12,
                border: `2px ${filled ? 'solid' : 'dashed'} color-mix(in oklab, ${dragOver ? tint : slotBorder} ${filled || dragOver ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)'
                  : dragOver ? `color-mix(in oklab, ${tint} 12%, transparent)`
                  : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && !solved ? 'pointer' : 'default',
                transition: 'border-color 160ms ease, background 160ms ease',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, fontWeight: 400 }}>
                {filled ? tiles[tileIdx] : ''}
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {tiles.map((c, idx) => {
          const spent = used.has(idx);
          const lifting = drag?.dragging && drag.rackIdx === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onRackClick(idx)}
              onPointerDown={(e) => onRackPointerDown(e, idx)}
              onPointerMove={onRackPointerMove}
              onPointerUp={onRackPointerUp}
              onPointerCancel={onRackPointerUp}
              disabled={spent || solved}
              style={{
                minWidth: 52, height: 52, padding: '0 12px', borderRadius: 12,
                background: lifting
                  ? `color-mix(in oklab, ${tint} 14%, var(--mn-surface-2))`
                  : 'var(--mn-surface-2)',
                border: `2px solid ${lifting ? tint : 'transparent'}`,
                color: 'var(--mn-text)',
                opacity: spent ? 0.28 : lifting ? 0.35 : 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: spent || solved ? 'default' : drag?.dragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                userSelect: 'none',
                transition: lifting
                  ? 'none'
                  : 'opacity 160ms ease, border-color 160ms ease, background 160ms ease',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 28, fontWeight: 400 }}>{c}</span>
            </button>
          );
        })}
      </div>

      {drag?.dragging && drag.rackIdx != null && tiles[drag.rackIdx] != null && (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            left: drag.x,
            top: drag.y,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            zIndex: 80,
            minWidth: 52, height: 52, padding: '0 12px', borderRadius: 12,
            background: `color-mix(in oklab, ${tint} 18%, var(--mn-surface))`,
            border: `2px solid ${tint}`,
            boxShadow: '0 8px 24px color-mix(in oklab, var(--mn-text) 18%, transparent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--mn-text)',
          }}
        >
          <span className="mn-hanzi" style={{ fontSize: 28, fontWeight: 400 }}>
            {tiles[drag.rackIdx]}
          </span>
        </div>
      )}

      {result != null && (
        <div className="mn-enter" style={{ textAlign: 'center' }}>
          <div className="mn-hanzi" style={{ fontSize: 28 }}>{word.hanzi}</div>
          <div className="mn-mono mn-caption" style={{ marginTop: 4 }}>{word.pinyin}</div>
        </div>
      )}
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Build-the-word drill — assemble a compound from its component characters in
// order. Given the meaning + pinyin, tap the component tiles (mixed with two
// distractor characters) into the slots; it auto-grades when full. Tapping a
// placed tile pops it back while you're still filling. Self-grading → writing.
export function ComponentBuildCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const parts = buildWordParts(word);
    if (!parts) return null;
    const chars = parts.map(p => p.char);
    const compSet = new Set(chars);
    const pool = vocab.filter(v => [...v.hanzi].length === 1 && !compSet.has(v.hanzi)).map(v => v.hanzi);
    const distractors = [...new Set(pool)].sort(() => Math.random() - 0.5).slice(0, 2);
    const tiles = [...chars, ...distractors].sort(() => Math.random() - 0.5);
    return { parts, chars, tiles, target: word.hanzi };
  }, [word.id]);

  const [placed, setPlaced] = useState([]); // tile indices, in tap order
  const [result, setResult] = useState(null); // null | true | false
  useAdvanceOnKey(result != null, () => onDone(result));
  const tileKeys = useTileKeys();

  if (!built) return <RecallCard word={word} revealed />;
  const { tiles, target } = built;
  const used = new Set(placed);

  const tapTile = (idx) => {
    if (result != null || used.has(idx) || placed.length >= target.length) return;
    const next = [...placed, idx];
    setPlaced(next);
    if (next.length === target.length) {
      const assembled = next.map(i => tiles[i]).join('');
      setResult(assembled === target);
    }
  };
  const popPlaced = (pos) => {
    if (result != null) return; // locked once graded
    setPlaced(placed.filter((_, i) => i !== pos));
  };
  tileKeys.current = {
    active: result == null, tileCount: tiles.length,
    place: tapTile, popLast: () => popPlaced(placed.length - 1),
  };

  const slotBorder = result == null ? 'var(--mn-text-3)'
    : result ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Build the word')} color="var(--mn-skill-writing)"
        note="Tap the characters in order to build the word" />
      <div className="mn-title-2">{word.english}</div>
      <button onClick={() => speak(word.hanzi)} className="mn-mono"
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--mn-text-2)', fontSize: 16, marginTop: -6 }}>
        {word.pinyin}
      </button>

      {/* Answer slots — tap a filled slot to pop it back (while unsolved). */}
      <div style={{ display: 'flex', gap: 8 }}>
        {Array.from({ length: target.length }).map((_, pos) => {
          const tileIdx = placed[pos];
          const filled = tileIdx != null;
          return (
            <button
              key={pos}
              onClick={() => filled && popPlaced(pos)}
              disabled={!filled || result != null}
              style={{
                width: 56, height: 56, borderRadius: 12,
                border: `2px solid color-mix(in oklab, ${slotBorder} ${filled ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && result == null ? 'pointer' : 'default',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, fontWeight: 400 }}>{filled ? tiles[tileIdx] : ''}</span>
            </button>
          );
        })}
      </div>

      {/* Tile rack */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {tiles.map((c, idx) => (
          <button
            key={idx}
            onClick={() => tapTile(idx)}
            disabled={used.has(idx) || result != null}
            style={{
              minWidth: 52, height: 52, padding: '0 12px', borderRadius: 12,
              background: 'var(--mn-surface-2)', border: '2px solid transparent',
              color: 'var(--mn-text)', opacity: used.has(idx) ? 0.28 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: used.has(idx) || result != null ? 'default' : 'pointer',
              transition: 'opacity 160ms ease',
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 28, fontWeight: 400 }}>{c}</span>
          </button>
        ))}
      </div>
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Dictation drill — hear the word with no text on screen, then spell it out by
// tapping its characters (mixed with two distractor chars) into the slots in
// order. The audio-only prompt makes this a listening task that also exercises
// orthography → graded on listening. Reveals the word + pinyin + meaning once
// solved. Multi-character words only (gated by dictationChars).
export function DictationCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const chars = dictationChars(word);
    if (!chars) return null;
    const compSet = new Set(chars);
    const pool = vocab.filter(v => [...v.hanzi].length === 1 && !compSet.has(v.hanzi)).map(v => v.hanzi);
    const distractors = [...new Set(pool)].sort(() => Math.random() - 0.5).slice(0, 2);
    const tiles = [...chars, ...distractors].sort(() => Math.random() - 0.5);
    return { chars, tiles, target: word.hanzi };
  }, [word.id]);

  const [placed, setPlaced] = useState([]); // tile indices, in tap order
  const [result, setResult] = useState(null); // null | true | false
  useAdvanceOnKey(result != null, () => onDone(result));
  const tileKeys = useTileKeys();
  const playedRef = useRef(false);
  useEffect(() => {
    if (!playedRef.current) {
      playedRef.current = true;
      const t = setTimeout(() => speak(word.hanzi), CARD_AUTOPLAY_MS);
      return () => clearTimeout(t);
    }
  }, [word.hanzi]);

  if (!built) return <ListeningCard word={word} revealed />; // safety: shouldn't be picked
  const { tiles, target } = built;
  const used = new Set(placed);

  const tapTile = (idx) => {
    if (result != null || used.has(idx) || placed.length >= target.length) return;
    const next = [...placed, idx];
    setPlaced(next);
    if (next.length === target.length) {
      const assembled = next.map(i => tiles[i]).join('');
      setResult(assembled === target);
    }
  };
  const popPlaced = (pos) => {
    if (result != null) return; // locked once graded
    setPlaced(placed.filter((_, i) => i !== pos));
  };
  tileKeys.current = {
    active: result == null, tileCount: tiles.length,
    place: tapTile, popLast: () => popPlaced(placed.length - 1),
  };

  const slotBorder = result == null ? 'var(--mn-text-3)'
    : result ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Dictation')} color="var(--mn-skill-listening)"
        note="Listen, then spell the word with the tiles" />
      <button
        onClick={() => speak(word.hanzi)}
        aria-label={t('Play audio')}
        style={{
          width: 96, height: 96, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={40} />
      </button>
      <button
        onClick={() => speak(word.hanzi, { rate: SLOW_RATE })}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                 color: 'var(--mn-skill-listening)' }}
      >
        {t('Slow')}
      </button>

      {/* Answer slots — tap a filled slot to pop it back (while unsolved). */}
      <div style={{ display: 'flex', gap: 8 }}>
        {Array.from({ length: target.length }).map((_, pos) => {
          const tileIdx = placed[pos];
          const filled = tileIdx != null;
          return (
            <button
              key={pos}
              onClick={() => filled && popPlaced(pos)}
              disabled={!filled || result != null}
              style={{
                width: 56, height: 56, borderRadius: 12,
                border: `2px solid color-mix(in oklab, ${slotBorder} ${filled ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && result == null ? 'pointer' : 'default',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 30, fontWeight: 400 }}>{filled ? tiles[tileIdx] : ''}</span>
            </button>
          );
        })}
      </div>

      {/* Tile rack */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {tiles.map((c, idx) => (
          <button
            key={idx}
            onClick={() => tapTile(idx)}
            disabled={used.has(idx) || result != null}
            style={{
              minWidth: 52, height: 52, padding: '0 12px', borderRadius: 12,
              background: 'var(--mn-surface-2)', border: '2px solid transparent',
              color: 'var(--mn-text)', opacity: used.has(idx) ? 0.28 : 1,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: used.has(idx) || result != null ? 'default' : 'pointer',
              transition: 'opacity 160ms ease',
            }}
          >
            <span className="mn-hanzi" style={{ fontSize: 28, fontWeight: 400 }}>{c}</span>
          </button>
        ))}
      </div>

      {result != null && (
        <div className="mn-enter" style={{ textAlign: 'center' }}>
          <button onClick={() => speak(word.hanzi)} className="mn-mono" aria-label={t('Play pronunciation')}
            style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--mn-text-2)', fontSize: 16, cursor: 'pointer' }}>
            {word.hanzi} · {word.pinyin}
          </button>
          <div className="mn-gloss" style={{ marginTop: 2 }}>{word.english}</div>
        </div>
      )}
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Numbers & time dictation — hear a spoken number, time, date or price and type
// its normalized digit answer on an on-screen keypad. Audio-only prompt makes it
// a listening task; self-grades on an exact match → graded on listening. The item
// is generated once per word (Math.random kept out of render via useMemo).
export function NumberTimeCard({ word, studiedIds, onDone }) {
  const { t } = useUiLanguage();
  const item = useMemo(() => generateNumberTimeItem(word, studiedIds), [word.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const [input, setInput] = useState('');
  const [result, setResult] = useState(null); // null | true | false
  useAdvanceOnKey(result != null, () => onDone(result));

  // Hearing IS the task, so the audio is the prompt (not a spoiler): E/S replay
  // the generated Chinese; there's no isolated "word" to play.
  const audio = useCardAudio({
    sentence: item?.chineseText ? () => speakSentence(item.chineseText, { wait: true }) : null,
    slow: item?.chineseText ? () => speakSentence(item.chineseText, { rate: SLOW_RATE, wait: true }) : null,
    slowTarget: 'sentence',
  });
  const playedRef = useRef(false);
  useEffect(() => {
    if (!item || playedRef.current) return;
    playedRef.current = true;
    const t = setTimeout(() => audio.ref.current.playSentence?.(), CARD_AUTOPLAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  // Separator keys the answer needs (: for a time, / for a date, . for a price) —
  // shown on the keypad only when the mask contains them.
  const sepKeys = useMemo(() => (item ? [...new Set([...item.display].filter(c => c !== '＿'))] : []), [item]);

  const typeChar = (ch) => {
    if (result != null || !item || input.length >= item.display.length) return;
    const next = input + ch;
    setInput(next);
    if (next.length === item.expected.length) setResult(next === item.expected); // auto-check at mask length
  };
  const backspace = () => { if (result == null) setInput(v => v.slice(0, -1)); };
  const check = () => { if (result == null && input.length) setResult(input === item.expected); };

  // Physical keyboard: digits + the item's separator keys type; Backspace deletes;
  // Enter checks. Post-grade, useAdvanceOnKey owns Enter (advance).
  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (result != null) return; // graded → Enter is advance (useAdvanceOnKey)
      if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
      if (e.key === 'Enter') { e.preventDefault(); check(); return; }
      if (/^[0-9]$/.test(e.key) || sepKeys.includes(e.key)) { e.preventDefault(); typeChar(e.key); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const shown = item ? [...item.display].map((ch, i) => (i < input.length ? input[i] : ch)).join('') : '';
  const boxColor = result == null ? 'var(--mn-text)' : result ? 'var(--mn-success)' : 'var(--mn-danger)';
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ...sepKeys, '0', '⌫'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <DrillHeading label={t('Numbers & time')} color="var(--mn-skill-listening)"
        note="Type the number, time, date, price, year, age or temperature you hear" />
      <button
        onClick={audio.playSentence}
        aria-label={t('Play audio')}
        className={audio.playing === 'sentence' ? 'mn-speaking' : undefined}
        style={{
          width: 96, height: 96, borderRadius: '50%',
          background: 'color-mix(in oklab, var(--mn-skill-listening) 14%, transparent)',
          color: 'var(--mn-skill-listening)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          transition: 'transform 160ms ease',
        }}
        onPointerDown={e => { e.currentTarget.style.transform = 'scale(0.96)'; }}
        onPointerUp={e => { e.currentTarget.style.transform = 'scale(1)'; }}
        onPointerLeave={e => { e.currentTarget.style.transform = 'scale(1)'; }}
      >
        <SpeakerGlyph size={40} />
      </button>
      <button
        onClick={audio.playSlow}
        className="mn-pill"
        style={{ background: 'color-mix(in oklab, var(--mn-skill-listening) 12%, transparent)',
                 color: 'var(--mn-skill-listening)' }}
      >
        {t('Slow')}
      </button>

      {/* Answer display — the mask filled with what's typed so far. */}
      <div className="mn-mono" style={{
        fontSize: 34, letterSpacing: 4, fontWeight: 600, color: boxColor,
        minHeight: 44, display: 'flex', alignItems: 'center',
      }}>
        {shown}
      </div>

      {result == null ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, width: '100%', maxWidth: 260 }}>
            {keys.map((k) => (
              <button
                key={k}
                onClick={() => (k === '⌫' ? backspace() : typeChar(k))}
                className="mn-mono"
                style={{
                  height: 48, borderRadius: 12, background: 'var(--mn-surface-2)',
                  border: '2px solid transparent', color: 'var(--mn-text)', fontSize: 20, fontWeight: 600,
                  cursor: 'pointer',
                  // The global button reset left-aligns text; centre the digit in its key.
                  display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
                }}
              >
                {k}
              </button>
            ))}
          </div>
          <button className="mn-cta" onClick={check} disabled={!input.length} style={{ opacity: input.length ? 1 : 0.5 }}>
            {t('Check')}
          </button>
        </>
      ) : (
        <div className="mn-enter" style={{ textAlign: 'center' }}>
          <button onClick={audio.playSentence} className="mn-hanzi" aria-label={t('Play sentence')}
            style={{ display: 'inline-flex', alignItems: 'center', fontSize: 30, fontWeight: 400, color: 'var(--mn-text)', cursor: 'pointer' }}>
            {item.chineseText}
          </button>
          <div className="mn-mono" style={{ marginTop: 6, fontSize: 18, fontWeight: 600, color: result ? 'var(--mn-success)' : 'var(--mn-danger)' }}>
            {item.expected}
          </div>
          {!result && (
            <div className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)' }}>you typed {input || '—'}</div>
          )}
        </div>
      )}
      {result != null && <ContinueButton onClick={() => onDone(result)} />}
    </div>
  );
}

// Sentence builder — arrange shuffled word tiles into a correct sentence.
// Tap-to-slot (next empty) stays primary; pointer-drag onto a chosen empty slot
// is additive (same ghost pattern as lookalike-match — not HTML5 DnD). Tap a
// filled slot to pop it back. Grades on full placement → reading: the canonical
// order OR any reviewed alternate order for that sentence (sentenceBuilderSample's
// `alternates`), since Chinese word order is flexible in places. An alternate match
// is credited as correct but the debrief still shows the canonical sentence, whose
// pinyin/translation/audio can't be re-rendered in the learner's order.
// Sentence audio is withheld until the reveal (it would leak the order).
export function SentenceBuilderCard({ word, studiedIds, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    const s = sentenceBuilderSample(word, studiedIds);
    if (!s) return null;
    const rack = s.tiles.map((tile, i) => ({ tile, id: i })).sort(() => Math.random() - 0.5);
    return { ...s, rack };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  // Sparse answer row (rack index | null). Parent remounts on word.id, so length
  // from the first built sample is stable for this mount.
  const [slots, setSlots] = useState(() => Array(built?.tiles.length || 0).fill(null));
  const [graded, setGraded] = useState(null); // null | { correct, misplaced }
  // Pointer-drag ghost — null | { rackIdx, x, y, dragging, overSlot }
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  const dropEls = useRef([]);
  const suppressRackClick = useRef(false);
  useAdvanceOnKey(graded != null, () => onDone(graded.correct));
  const tileKeys = useTileKeys();

  if (!built) return <ReadingCard word={word} revealed studiedIds={studiedIds} />;
  const { rack, tiles: correctTiles, trailing, sample, alternates = [] } = built;
  const tint = 'var(--mn-skill-reading)';
  const used = new Set(slots.filter((x) => x != null));
  const solved = graded != null;

  const placeIn = (rackIdx, pos) => {
    if (solved || rackIdx == null || pos == null) return;
    if (used.has(rackIdx) || slots[pos] != null) return;
    const next = slots.slice();
    next[pos] = rackIdx;
    setSlots(next);
    const complete = next.every((x) => x != null);
    // Single tiles while assembling; the full line only after the last tap so
    // order isn't leaked, and the last word isn't the only thing you hear.
    if (complete) {
      setGraded(gradeSentenceBuilder(next.map((i) => rack[i].tile), correctTiles, alternates));
      speakSentence(sample.zh);
    } else {
      speak(rack[rackIdx].tile);
    }
  };
  const placeNext = (rackIdx) => {
    const pos = slots.findIndex((x) => x == null);
    if (pos >= 0) placeIn(rackIdx, pos);
  };
  const popAt = (pos) => {
    if (solved || slots[pos] == null) return;
    const next = slots.slice();
    next[pos] = null;
    setSlots(next);
  };

  const hitSlotAt = (clientX, clientY) => {
    for (let pos = 0; pos < correctTiles.length; pos++) {
      if (slots[pos] != null) continue;
      const el = dropEls.current[pos];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return pos;
      }
    }
    return null;
  };

  const onRackPointerDown = (e, i) => {
    if (solved || used.has(i) || e.button === 2) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* */ }
    dragRef.current = {
      rackIdx: i,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      dragging: false,
      overSlot: null,
    };
    setDrag({ ...dragRef.current });
  };

  const onRackPointerMove = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (!d.dragging && (dx * dx + dy * dy) >= 64) {
      d.dragging = true;
      suppressRackClick.current = true;
    }
    d.x = e.clientX;
    d.y = e.clientY;
    d.overSlot = d.dragging ? hitSlotAt(e.clientX, e.clientY) : null;
    setDrag({ ...d });
  };

  const onRackPointerUp = (e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDrag(null);
    if (d.dragging) {
      const pos = d.overSlot ?? hitSlotAt(e.clientX, e.clientY);
      if (pos != null) placeIn(d.rackIdx, pos);
      suppressRackClick.current = true;
    }
  };

  const onRackClick = (i) => {
    if (suppressRackClick.current) {
      suppressRackClick.current = false;
      return;
    }
    placeNext(i);
  };

  tileKeys.current = {
    active: !solved,
    tileCount: rack.length,
    place: placeNext,
    popLast: () => {
      for (let i = slots.length - 1; i >= 0; i--) {
        if (slots[i] != null) { popAt(i); return; }
      }
    },
  };

  const slotBorder = !solved ? 'var(--mn-text-3)' : graded.correct ? 'var(--mn-success)' : 'var(--mn-danger)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Sentence builder')} color="var(--mn-skill-reading)"
        note="Tap or drag the words into order" />
      <div className="mn-gloss" style={{ textAlign: 'center' }}>{sample.en}</div>

      {/* Answer slots — drop targets + tap-to-pop while unsolved. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
        {correctTiles.map((_, pos) => {
          const tileIdx = slots[pos];
          const filled = tileIdx != null;
          const dragOver = !filled && drag?.dragging && drag.overSlot === pos;
          return (
            <button
              key={pos}
              type="button"
              ref={(el) => { dropEls.current[pos] = el; }}
              onClick={() => filled && popAt(pos)}
              disabled={!filled || solved}
              aria-label={filled ? `Slot ${pos + 1}, remove` : `Slot ${pos + 1}`}
              style={{
                minWidth: 48, height: 48, padding: '0 8px', borderRadius: 10,
                border: `2px ${filled ? 'solid' : 'dashed'} color-mix(in oklab, ${dragOver ? tint : slotBorder} ${filled || dragOver ? 70 : 30}%, transparent)`,
                background: filled ? 'var(--mn-surface-2)'
                  : dragOver ? `color-mix(in oklab, ${tint} 12%, transparent)`
                  : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: filled && !solved ? 'pointer' : 'default',
                transition: 'border-color 160ms ease, background 160ms ease',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>
                {filled ? rack[tileIdx].tile : ''}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tile rack — tap places next empty; drag onto a chosen empty slot. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
        {rack.map((t, idx) => {
          const spent = used.has(idx);
          const lifting = drag?.dragging && drag.rackIdx === idx;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onRackClick(idx)}
              onPointerDown={(e) => onRackPointerDown(e, idx)}
              onPointerMove={onRackPointerMove}
              onPointerUp={onRackPointerUp}
              onPointerCancel={onRackPointerUp}
              disabled={spent || solved}
              style={{
                minWidth: 48, height: 48, padding: '0 12px', borderRadius: 10,
                background: lifting
                  ? `color-mix(in oklab, ${tint} 14%, var(--mn-surface-2))`
                  : 'var(--mn-surface-2)',
                border: `2px solid ${lifting ? tint : 'transparent'}`,
                color: 'var(--mn-text)',
                opacity: spent ? 0.28 : lifting ? 0.35 : 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                cursor: spent || solved ? 'default' : drag?.dragging ? 'grabbing' : 'grab',
                touchAction: 'none',
                userSelect: 'none',
                transition: lifting
                  ? 'none'
                  : 'opacity 160ms ease, border-color 160ms ease, background 160ms ease',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>{t.tile}</span>
            </button>
          );
        })}
      </div>

      {drag?.dragging && drag.rackIdx != null && rack[drag.rackIdx] && (
        <div
          aria-hidden
          style={{
            position: 'fixed',
            left: drag.x,
            top: drag.y,
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
            zIndex: 80,
            minWidth: 48, height: 48, padding: '0 12px', borderRadius: 10,
            background: `color-mix(in oklab, ${tint} 18%, var(--mn-surface))`,
            border: `2px solid ${tint}`,
            boxShadow: '0 8px 24px color-mix(in oklab, var(--mn-text) 18%, transparent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--mn-text)',
          }}
        >
          <span className="mn-hanzi" style={{ fontSize: 24, fontWeight: 400 }}>
            {rack[drag.rackIdx].tile}
          </span>
        </div>
      )}

      {graded != null && (
        <div className="mn-enter" style={{ textAlign: 'center', width: '100%' }}>
          {/* Alternate-correct: credit the learner's order, then still teach the
              canonical one — sample.py / sample.en / the audio are all tied to
              sample.zh specifically and can't be re-rendered in the learner's order. */}
          <div className="mn-caption" style={{ color: graded.correct ? 'var(--mn-success)' : 'var(--mn-text-2)', marginBottom: 6 }}>
            {graded.matched === 'alternate' ? 'That order is also correct'
              : graded.correct ? 'Correct order' : 'One correct order:'}
          </div>
          {graded.matched === 'alternate' && (
            <div className="mn-caption" style={{ color: 'var(--mn-text-2)', marginBottom: 4 }}>
              {t('More natural:')}
            </div>
          )}
          <button type="button" onClick={() => speakSentence(sample.zh)} aria-label={t('Play sentence')}
            className="mn-hanzi" style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center',
              gap: 2, fontSize: 28, fontWeight: 400, color: 'var(--mn-text)', cursor: 'pointer' }}>
            {correctTiles.map((t, i) => (
              <span key={i} style={{ color: graded.misplaced[i] ? 'var(--mn-danger)' : 'var(--mn-text)' }}>{t}</span>
            ))}
            <span>{trailing}</span>
          </button>
          <div className="mn-mono mn-caption" style={{ fontSize: 15, marginTop: 6 }}>{sample.py}</div>
          <div className="mn-gloss" style={{ marginTop: 2 }}>{sample.en}</div>
        </div>
      )}
      {graded != null && <ContinueButton onClick={() => onDone(graded.correct)} />}
    </div>
  );
}

// Register — "which near-synonym fits this situation?". A curated context with a
// blank; the learner picks the word that belongs, then sees the correctness and a
// one-line explanation of the register/usage distinction. Self-grading MC (same
// idiom as Collocation) → graded on production.
export function RegisterCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const built = useMemo(() => {
    // registerSample, not a local Math.random() pick: the pool deduped this session
    // on the item this resolver returns, so the card MUST resolve the same one.
    const item = registerSample(word);
    if (!item) return null;
    const options = item.options
      .map(hz => ({ hanzi: hz, py: vocab.find(v => v.hanzi === hz)?.pinyin || '', correct: hz === item.correctHanzi }))
      .sort(() => Math.random() - 0.5);
    return { item, options };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word.id]);

  const { picked, choose, advance } = useGradedAdvance(onDone, built?.options);

  if (!built) return <RecallCard word={word} revealed />;
  const { item } = built;
  const [before, after] = item.context.split('＿＿');
  const pick = (i) => choose(i, built.options[i].correct);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <DrillHeading label={t('Register')} color="var(--mn-skill-production)"
        note="Which word fits this situation?" />
      <div className="mn-hanzi" style={{ fontSize: 28, lineHeight: 1.6, textAlign: 'center' }}>
        {before}
        <span style={{ color: picked != null ? 'var(--mn-skill-production)' : 'var(--mn-text-3)', fontWeight: 500 }}>
          {picked != null ? item.correctHanzi : '＿＿'}
        </span>
        {after}
      </div>
      <div style={{ display: 'flex', gap: 10, width: '100%' }}>
        {built.options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                   : showWrong ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                   : 'var(--mn-surface-2)';
          return (
            <button
              key={opt.hanzi}
              onClick={() => pick(i)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                flex: 1, padding: '14px 12px', borderRadius: 14, background: bg,
                border: `2px solid ${border}`, color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              <span className="mn-hanzi" style={{ fontSize: 26, fontWeight: 400 }}>{opt.hanzi}</span>
              {opt.py && <span className="mn-mono mn-caption">{opt.py}</span>}
            </button>
          );
        })}
      </div>
      {picked != null && item.note ? <DrillTip>{item.note}</DrillTip> : null}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}
