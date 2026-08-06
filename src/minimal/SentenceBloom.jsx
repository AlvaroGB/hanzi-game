import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { buildVocabContext } from '../utils/teaHouseContext.js';
import { loadGame } from '../utils/saveLoad.js';
import { isStruggling } from '../utils/srs.js';
import { saveBloom, loadBlooms } from '../utils/blooms.js';
import { creditBloomPractice, creditBloomExposure, isStudied } from './data.js';
import { recordBeltWin } from './belts.js';
import { segmentSentence, readingStats } from '../utils/segment.js';
import { speak, stopSpeaking } from './audio.js';
import { authHeaders } from '../firebase';
import HelpTip from './HelpTip.jsx';
import DrillHeading from './DrillHeading.jsx';
import DrillIntroCurtain from './DrillIntroCurtain.jsx';
import { getDrill, drillSkillColor } from './drills.js';

// ── Sentence Bloom ───────────────────────────────────────────────────────────
// A speaking-practice drill: start from a seed word the learner is studying and
// the simplest sentence that uses it, then "bloom" the sentence one increment at
// a time — each tap of Expand grows it by a clause, leaning on already-known
// vocabulary. The newly-added span animates in, and the learner is invited to
// say the whole sentence aloud before growing it further. LLM-driven (DeepSeek
// via /api/expand) so expansions respect the learner's actual known words.

const MAX_STEPS = 6;

// Never overwhelm the learner with a wall of unfamiliar vocabulary: across the
// WHOLE bloom (every expansion combined) we surface at most this many words as
// "new", so a finished sentence reads as a gentle stretch — meet three new
// words, not ten — rather than a vocabulary dump.
const NEW_WORD_CAP = 3;

// When the learner has barely studied yet, seed from sturdy HSK-1 words that
// build sentences nicely. Ids equal the hanzi for single-meaning words. Keep
// this list HSK-1-only so a fresh HSK-1 slate never offers out-of-scope seeds.
const FALLBACK_SEED_IDS = ['我', '茶', '朋友', '老师', '喜欢', '学校', '书', '吃', '水', '家'];

const SUGGESTED_MAX = 6;

// Short word-type tags. A hanzi can split into several studied meanings (休息
// is both verb "to rest" and noun "rest"); tagging each card with its type lets
// them read as distinct entries the learner can tell apart, instead of looking
// like an accidental duplicate.
const TYPE_ABBR = {
  noun: 'n.', verb: 'v.', adjective: 'adj.', adverb: 'adv.', pronoun: 'pron.',
  'measure word': 'mw.', number: 'num.', preposition: 'prep.', particle: 'part.',
  conjunction: 'conj.', 'modal verb': 'aux.', localizer: 'loc.',
  interjection: 'interj.', phrase: 'phr.',
};
const typeLabel = (v) => TYPE_ABBR[v?.type] || v?.type || '';

// Build the picker's options from the learner's SRS history:
//   • all       — every studied meaning-entry, most-recent first, so any word
//                 they've touched is findable by search. Kept at the meaning
//                 level (not collapsed by hanzi) and disambiguated by type, so
//                 休息's verb and noun show as two clear cards, not a repeat.
//   • suggested — a short shortlist: words studied TODAY first (spaced retrieval
//                 right after drilling is the strongest "this app knows my
//                 journey" moment), then struggling words, then freshest. Deduped
//                 by id and held out of the browse list, so no entry appears twice.
//   • weak      — ids currently struggling, for the "needs work" tag.
//   • isFallback— nothing studied yet; offer sturdy HSK-1 starters instead.
function pickSeeds(srsMap) {
  const studied = [];
  const weak = new Set();
  // Start of the current local day — words touched since are "studied today".
  const dayStart = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); })();
  for (const id in (srsMap || {})) {
    const v = VOCAB_BY_ID[id];
    const e = srsMap[id];
    if (!v || !isStudied(e)) continue;
    const w = isStruggling(e);
    studied.push({ v, lastSeen: e.lastSeen });
    if (w) weak.add(id);
  }
  studied.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));

  if (studied.length === 0) {
    const all = FALLBACK_SEED_IDS
      .map(id => VOCAB_BY_ID[id])
      .filter(v => v?.hanzi && v?.id);
    return { suggested: all.slice(0, SUGGESTED_MAX), all, weak, isFallback: true };
  }

  // Studied-today words first (freshest retrieval, already lastSeen-desc), then
  // weakest, then everything freshest — each id only once.
  const today = studied.filter(s => (s.lastSeen || 0) >= dayStart);
  const suggested = [];
  const taken = new Set();
  for (const s of [...today, ...studied.filter(s => weak.has(s.v.id)), ...studied]) {
    if (taken.has(s.v.id)) continue;
    taken.add(s.v.id);
    suggested.push(s.v);
    if (suggested.length >= SUGGESTED_MAX) break;
  }

  return { suggested, all: studied.map(s => s.v), weak, isFallback: false };
}

// hanzi → {py, en} gloss for every HSK 1–3 word, built once. Powers word-level
// segmentation, tap-to-gloss, and the "how much can you read" stat. First entry
// wins for split-meaning hanzi — enough for a quick in-sentence gloss.
let GLOSS_DICT = null;
function glossDict() {
  if (GLOSS_DICT) return GLOSS_DICT;
  const m = new Map();
  for (const id in VOCAB_BY_ID) {
    const v = VOCAB_BY_ID[id];
    if (v?.hanzi && !m.has(v.hanzi)) m.set(v.hanzi, { py: v.pinyin, en: v.english });
  }
  GLOSS_DICT = m;
  return m;
}

export default function SentenceBloom({ snapshot, onExit, isDesktop, initialSeed = null, user = null, onUpgrade }) {
  const srsMap = snapshot?.srsMap || {};
  const seeds = useMemo(() => pickSeeds(srsMap), [srsMap]);
  // The set of hanzi the learner has actually studied — used to tint words they
  // already own and to score how much of each grown sentence they can read.
  const knownSet = useMemo(() => {
    const s = new Set();
    for (const id in srsMap) {
      const v = VOCAB_BY_ID[id];
      if (v?.hanzi && isStudied(srsMap[id])) s.add(v.hanzi);
    }
    return s;
  }, [srsMap]);
  // Hanzi the learner is currently shaky on (studied but struggling). When one
  // turns up inside a grown sentence, the drill is quietly doubling as review —
  // worth surfacing, so the practice reads as purposeful, not random.
  const weakSet = useMemo(() => {
    const s = new Set();
    for (const id in srsMap) {
      const v = VOCAB_BY_ID[id];
      const e = srsMap[id];
      if (v?.hanzi && isStudied(e) && isStruggling(e)) s.add(v.hanzi);
    }
    return s;
  }, [srsMap]);

  const [seed, setSeed] = useState(null);          // chosen vocab word
  const [steps, setSteps] = useState([]);          // the WHOLE arc, generated once
  const [revealed, setRevealed] = useState(0);     // how many levels the learner has unlocked
  const [cursor, setCursor] = useState(0);         // which revealed level is on screen
  // Deep-link ("Grow another" from Library) skips the onboard curtain — the
  // learner already chose the word. Fresh visits still get the confirm beat.
  const [introDone, setIntroDone] = useState(() => Boolean(initialSeed?.hanzi));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const [query, setQuery] = useState('');          // seed-picker search
  const [bloomKey, setBloomKey] = useState(0);     // remounts the added span to replay its animation
  const [picked, setPicked] = useState(null);      // tapped word → inline gloss (token.start as key)
  const animateRef = useRef(false);                // only the freshly-generated step blooms
  // True while mounted. generateArc's fetch can resolve after the learner leaves
  // Bloom; once unmounted we must not setState or fire TTS over Home/other tabs.
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; stopSpeaking(); }, []);

  // Path checklist only ticks when a real bloom was grown this visit (same bar as
  // saveBloom: ≥2 revealed steps). Opening the picker and backing out must not
  // mark done. Track with a ref so "new word" after a grow still counts.
  const grewThisVisitRef = useRef(false);
  useEffect(() => {
    if (revealed >= 2) grewThisVisitRef.current = true;
  }, [revealed]);
  const leaveBloom = useCallback(() => {
    onExit?.({ completed: grewThisVisitRef.current });
  }, [onExit]);

  // Generate the WHOLE arc in one call, then reveal one level per tap with no
  // further latency. The model plans simple→ornate as a deliberate progression
  // instead of six independent guesses, and the single wait reuses the
  // "Planting a sentence…" screen the learner already sees.
  const generateArc = async (chosenSeed) => {
    if (!chosenSeed?.hanzi) return;
    // Signed-out learners can't hit the Pro-gated /api/expand endpoint (it 401s
    // server-side). Route them to the paywall/sign-in flow up front rather than
    // firing a doomed request and surfacing a raw error bubble.
    if (!user) { onUpgrade?.(); return; }
    setLoading(true);
    setError(null);
    setSteps([]);
    setRevealed(0);
    setCursor(0);
    // Build the vocab context fresh from the current save so words learned during
    // this session (or just before opening Bloom) are reflected in what Yun knows.
    const vocabContext = buildVocabContext((loadGame() || {}).srsMap || {});
    try {
      const resp = await fetch('/api/expand', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({
          seed: {
            hanzi: chosenSeed.hanzi,
            pinyin: chosenSeed.pinyin || '',
            english: chosenSeed.english || '',
          },
          mode: 'sequence',
          maxSteps: MAX_STEPS,
          vocabContext,
        }),
      });
      if (!resp.ok) {
        // 401 (not signed in) / 402 (signed in, not entitled) are the Pro gate.
        // Don't surface the raw server string — show an on-brand nudge and open
        // the paywall, which offers sign-in + the free trial.
        if (resp.status === 401 || resp.status === 402) {
          if (mountedRef.current) {
            setError('Sentence Bloom is a Pro feature — sign in and start your free trial to grow sentences.');
          }
          onUpgrade?.();
          return;
        }
        let m = `API ${resp.status}`;
        try { const j = await resp.json(); if (j.error) m = j.error; } catch {}
        throw new Error(m);
      }
      const data = await resp.json();
      // Left Bloom while the request was in flight: drop the result silently —
      // no state writes, no TTS bleeding over the next screen.
      if (!mountedRef.current) return;
      if (data.error) throw new Error(data.error);
      // Sanitize — a malformed step (missing hanzi) used to throw mid-render on
      // lastIndexOf / speak and white-screen the drill after Surprise me / Expand.
      const arc = (Array.isArray(data.steps) ? data.steps : [])
        .filter(s => s && typeof s.hanzi === 'string' && s.hanzi.trim())
        .map(s => ({
          hanzi: s.hanzi,
          pinyin: typeof s.pinyin === 'string' ? s.pinyin : '',
          english: typeof s.english === 'string' ? s.english : '',
          added: typeof s.added === 'string' && s.added ? s.added : s.hanzi,
          newWords: Array.isArray(s.newWords) ? s.newWords : [],
        }));
      if (arc.length === 0) throw new Error('The garden came back empty — try again');
      animateRef.current = true;
      setSteps(arc);
      setRevealed(1);          // level 1 is on screen; the rest unlock on tap
      setCursor(0);
      setBloomKey(k => k + 1);
      // Auto-play the seed sentence so the learner hears the target.
      speak(arc[0].hanzi);
    } catch (e) {
      if (!mountedRef.current) return;
      setError(e.message || 'Could not reach the sentence garden');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  };

  const startWith = (chosenSeed) => {
    if (!chosenSeed?.hanzi) return;
    // Don't mount the drill shell empty — paywall first when the expand API
    // can't run (Surprise me used to set seed then bail, leaving a blank stage).
    if (!user) { onUpgrade?.(); return; }
    setSeed(chosenSeed);
    setSteps([]);
    setRevealed(0);
    setCursor(0);
    setError(null);
    generateArc(chosenSeed);
  };

  const surpriseMe = () => {
    const pool = (seeds.suggested || []).filter(v => v?.hanzi);
    if (!pool.length) return;
    startWith(pool[Math.floor(Math.random() * pool.length)]);
  };

  const reset = () => {
    setSeed(null);
    setSteps([]);
    setRevealed(0);
    setCursor(0);
    setError(null);
  };

  // Tap a word to hear just that word and toggle its inline gloss.
  const onWordTap = (t) => {
    speak(t.text);
    setPicked(p => (p === t.start ? null : t.start));
  };

  // Deep-link entry: when launched with a seed (e.g. "Grow another" from the
  // Library), skip the picker after the onboard curtain and start growing.
  const startedRef = useRef(false);
  useEffect(() => {
    if (!introDone || !initialSeed || startedRef.current) return;
    startedRef.current = true;
    startWith(initialSeed);
  }, [initialSeed, introDone]);

  // Persist the growing session so the learner keeps the sentences they grew.
  // Saves on every growth (>=2 steps) — addBloom keeps one entry per session at
  // its deepest reach, so this is cheap and loses nothing on exit / New word.
  // The first time a seed crosses into a real (grown) bloom, also bank one
  // production rep for it (see creditBloomPractice) so a word you practise here
  // actually becomes "studied" in the Library. Credited once per seed per mount.
  // Persist only the levels the learner has actually revealed/practised — the
  // unrevealed tail of the arc isn't theirs yet, so it stays out of the Library.
  const creditedRef = useRef(new Set());
  const exposedRef = useRef(new Set()); // incidental words already exposure-credited this session
  useEffect(() => {
    if (seed && revealed >= 2) {
      saveBloom(seed.id, steps.slice(0, revealed));
      if (!creditedRef.current.has(seed.id)) {
        creditedRef.current.add(seed.id);
        creditBloomPractice(seed.id);
        // Belt credit — Bloom grades outside Study's rate(), so without this its
        // tile would sit at white belt no matter how much you grew. One win per
        // seed actually grown (the creditedRef dedupe), not per reveal, so the
        // belt can't be farmed by re-revealing the same arc.
        try { recordBeltWin('sentence-bloom'); } catch { /* storage unavailable */ }
      }
      // Light passive-exposure credit for the KNOWN incidental words in the
      // deepest sentence grown so far — once per word per session (exposedRef
      // dedupe caps session farming), seed excluded (it gets the stronger
      // production credit above).
      const deepest = steps[revealed - 1]?.hanzi;
      if (deepest) {
        const credited = creditBloomExposure(deepest, new Set([seed.id, ...exposedRef.current]));
        for (const id of credited) exposedRef.current.add(id);
      }
    }
  }, [seed, revealed, steps]);

  // A tapped-word gloss belongs to one sentence; drop it whenever the sentence
  // on screen changes (navigating levels, growing, or starting a new word).
  useEffect(() => { setPicked(null); }, [cursor, steps.length, seed]);

  // ── Seed picker ────────────────────────────────────────────────────────────
  if (!seed) {
    const { suggested, all, weak, isFallback } = seeds;
    // What the learner has grown so far — read fresh each time the picker shows
    // (cheap), so the count reflects the bloom they just finished. Reframes the
    // entry screen as a garden they're tending, not a blank start every time.
    const garden = (() => {
      const store = loadBlooms();
      let sentences = 0, deepest = 0;
      const grownIds = Object.keys(store).filter(id => Array.isArray(store[id]) && store[id].length > 0);
      for (const id of grownIds) for (const b of store[id]) {
        sentences += 1;
        deepest = Math.max(deepest, b.steps?.length || 0);
      }
      return { words: grownIds.length, sentences, deepest };
    })();
    const q = query.trim();
    const ql = q.toLowerCase();
    // Search spans every studied entry, so nothing is hidden behind the
    // Suggested / All split.
    const filtered = q
      ? all.filter(v =>
          v.hanzi.includes(q) ||
          (v.pinyin || '').toLowerCase().includes(ql) ||
          (v.english || '').toLowerCase().includes(ql))
      : null;
    const chip = (v) => (
      <button
        key={v.id}
        onClick={() => startWith(v)}
        className="mn-card mn-row-tap"
        style={{
          padding: '12px 16px', textAlign: 'left',
          display: 'flex', flexDirection: 'column', gap: 2, minWidth: 104,
          position: 'relative',
        }}
      >
        <span className="mn-hanzi" style={{ fontSize: 26, fontWeight: 400, lineHeight: 1.1 }}>{v.hanzi}</span>
        <span className="mn-mono" style={{ fontSize: 13, color: 'var(--mn-text-2)' }}>{v.pinyin}</span>
        <span className="mn-body" style={{ fontSize: 13, color: 'var(--mn-text-3)', lineHeight: 1.35 }}>
          {typeLabel(v) && (
            <span style={{ color: 'var(--mn-text-2)', fontStyle: 'italic', marginRight: 5 }}>{typeLabel(v)}</span>
          )}
          {v.english}
        </span>
        {weak.has(v.id) && (
          <span className="mn-mono" style={{
            position: 'absolute', top: 8, right: 10, fontSize: 12, letterSpacing: '0.04em',
            textTransform: 'uppercase', color: 'var(--mn-warn)',
          }}>needs work</span>
        )}
      </button>
    );
    const grid = (list) => (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>{list.map(chip)}</div>
    );

    if (!introDone) {
      const drill = getDrill('sentence-bloom');
      const tint = drillSkillColor(drill) || 'var(--mn-skill-production)';
      return (
        <div className="mn-discover-shell" style={{ '--mn-stage-tint': tint }}>
          <DrillIntroCurtain
            title={drill?.label || 'Sentence Bloom'}
            sub={drill?.blurb || 'Grow one word into a full sentence'}
            tag="Drill"
            glyph={drill?.glyph || '长'}
            tint={tint}
            dismiss="confirm"
            isDesktop={isDesktop}
            ariaLabel="Sentence Bloom — tap or Space to start"
            onDone={() => setIntroDone(true)}
          />
        </div>
      );
    }

    return (
      <div className="mn-enter" style={wrap(isDesktop)}>
        <Header isDesktop={isDesktop} onExit={leaveBloom} />
        <div style={{ flex: 1, overflowY: 'auto', padding: isDesktop ? '8px 4px' : '8px 20px 20px' }}>
          <div className="mn-title-2" style={{ marginBottom: 4 }}>Pick a word to grow</div>
          <div className="mn-body" style={{ color: 'var(--mn-text-2)', fontSize: 14, marginBottom: 16 }}>
            Start from one word, then watch a sentence bloom around it — simple at first, then richer with every tap. Say each one aloud before you grow it.
          </div>

          {/* Sentence garden — accumulated accomplishment, so re-entering reads as
              tending a garden rather than starting from scratch each time. */}
          {garden.sentences > 0 && (
            <div style={{
              marginBottom: 16, padding: '10px 14px', borderRadius: 10,
              background: 'color-mix(in oklab, var(--mn-tint) 8%, transparent)',
              display: 'flex', alignItems: 'center', gap: 9,
              ...(isDesktop ? { maxWidth: 460 } : {}),
            }}>
              <span style={{ fontSize: 16 }}>🌸</span>
              <span className="mn-body" style={{ fontSize: 13, color: 'var(--mn-text-2)' }}>
                Your garden — <b style={{ color: 'var(--mn-text)' }}>{garden.sentences}</b> sentence{garden.sentences > 1 ? 's' : ''} grown across <b style={{ color: 'var(--mn-text)' }}>{garden.words}</b> word{garden.words > 1 ? 's' : ''}
                {garden.deepest >= MAX_STEPS && <span style={{ color: 'var(--mn-tint)' }}> · one fully bloomed</span>}
              </span>
            </div>
          )}

          {!isFallback && all.length > 0 && (
            <div className="mn-search" style={{ marginBottom: 16, ...(isDesktop ? { maxWidth: 460 } : {}) }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
                <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
                <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              <input
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Find any word you've studied"
                style={{ flex: 1, height: 36 }}
              />
              {q && <button onClick={() => setQuery('')} style={{ color: 'var(--mn-text-3)', fontSize: 14 }}>✕</button>}
            </div>
          )}

          {filtered ? (
            filtered.length > 0 ? grid(filtered) : (
              <div className="mn-body" style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>
                No studied word matches “{q}”.
              </div>
            )
          ) : isFallback ? (
            <>
              <div className="mn-caption" style={{ marginBottom: 10, fontSize: 12 }}>Start here</div>
              {grid(all)}
            </>
          ) : (
            <>
              {suggested.length > 0 && (
                <>
                  <div className="mn-caption" style={{ marginBottom: 10, fontSize: 12 }}>Suggested for you</div>
                  {grid(suggested)}
                </>
              )}
              {/* The full list could be hundreds of cards, so we never dump it —
                  the search field above finds any studied word on demand. */}
              {all.length > suggested.length && (
                <div className="mn-body" style={{ marginTop: 18, fontSize: 13, color: 'var(--mn-text-3)' }}>
                  Want a different word? Search any of your {all.length} studied words above.
                </div>
              )}
            </>
          )}

          {!filtered && suggested.length > 0 && (
            <button
              type="button"
              onClick={surpriseMe}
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
  // The arc is generated up front but revealed one level at a time. The learner
  // is "at latest" when sitting on the deepest level they've unlocked so far.
  const total = steps.length || MAX_STEPS;     // arc may be shorter than MAX_STEPS
  const atLatest = revealed === 0 || cursor === revealed - 1;
  const fullyRevealed = steps.length > 0 && revealed >= steps.length;
  const showBloom = atLatest && animateRef.current;

  // Segment the current sentence into typed words: tint the learner's own
  // vocabulary, gloss any word on tap, and score how much of it they can read.
  // (Plain consts, not memos — we're past the seed-picker early return.)
  const tokens = current ? segmentSentence(current.hanzi, {
    dict: glossDict(), known: knownSet, seed: seed?.hanzi, newWords: current.newWords,
  }) : [];
  const stats = readingStats(tokens);
  // Words in this sentence the learner has been struggling with — growing the
  // sentence quietly rehearses them, which is worth pointing out.
  const weakInSentence = [...new Set(
    tokens.filter(t => t.kind === 'word' && weakSet.has(t.text)).map(t => t.text)
  )];
  // Char range that grew this step, so only those words replay the bloom.
  const currentHanzi = typeof current?.hanzi === 'string' ? current.hanzi : '';
  const wholeIsNew = !current?.added || current.added === currentHanzi;
  const addedFrom = !current || !currentHanzi ? -1
    : wholeIsNew ? 0
    : currentHanzi.lastIndexOf(current.added);
  const addedTo = !current || !currentHanzi ? -1
    : wholeIsNew ? currentHanzi.length
    : (addedFrom < 0 ? currentHanzi.length : addedFrom + current.added.length);

  // The words we light up as new ARE the words the learner doesn't yet know
  // (status 'new' from the segmenter). Derive the chips from that same set so
  // the pills always match the highlighting — never the model's shorter, often
  // incomplete newWords list. Deduped, carrying whatever gloss we have.
  const dedupeNew = (toks) => {
    const seen = new Map();
    for (const t of toks) {
      if (t.kind === 'word' && t.status === 'new' && !seen.has(t.text)) {
        seen.set(t.text, { zh: t.text, py: t.gloss?.py || '', en: t.gloss?.en || '' });
      }
    }
    return [...seen.values()];
  };
  // The (at most three) new words this WHOLE bloom instance surfaces, fixed once
  // for the arc in growth order. Capping per step would let a fresh trio appear
  // at every level — a dozen-plus across a six-step bloom; the learner should
  // meet at most three genuinely new words across the ENTIRE drill, so we pick
  // the first three across all steps and only ever surface those (per step and
  // in the final summary). Cheap: segments at most a few short sentences.
  const arcNew = (() => {
    const seen = new Map();
    for (const st of steps) {
      const toks = segmentSentence(st.hanzi, {
        dict: glossDict(), known: knownSet, seed: seed?.hanzi, newWords: st.newWords,
      });
      for (const t of toks) {
        if (t.kind === 'word' && t.status === 'new' && !seen.has(t.text)) {
          seen.set(t.text, { zh: t.text, py: t.gloss?.py || '', en: t.gloss?.en || '' });
        }
      }
      if (seen.size >= NEW_WORD_CAP) break;
    }
    return [...seen.values()].slice(0, NEW_WORD_CAP);
  })();
  const arcNewSet = new Set(arcNew.map(w => w.zh));
  // Of this drill's ≤3 new words, the ones that grew in THIS step's span.
  const newThisStep = dedupeNew(tokens.filter(t => t.start >= addedFrom && t.start < addedTo))
    .filter(w => arcNewSet.has(w.zh));
  // Cumulative discoveries unlocked so far (through the deepest revealed level),
  // in arc order — powers the discovered-words shelf under the sentence.
  const discoveredSoFar = (() => {
    if (!arcNew.length || revealed < 1) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < Math.min(revealed, steps.length); i++) {
      const st = steps[i];
      if (!st?.hanzi) continue;
      const toks = segmentSentence(st.hanzi, {
        dict: glossDict(), known: knownSet, seed: seed?.hanzi, newWords: st.newWords,
      });
      for (const t of toks) {
        if (t.kind === 'word' && t.status === 'new' && arcNewSet.has(t.text) && !seen.has(t.text)) {
          seen.add(t.text);
          const meta = arcNew.find(w => w.zh === t.text);
          out.push(meta || { zh: t.text, py: t.gloss?.py || '', en: t.gloss?.en || '' });
        }
      }
    }
    return out;
  })();
  // The cumulative haul shown on the fully-bloomed payoff — the same ≤3 set.
  const newInSentence = arcNew;

  const primaryAction = () => {
    // Browsing back through already-revealed levels: just step forward.
    if (!atLatest) { setCursor(c => Math.min(revealed - 1, c + 1)); return; }
    // At the deepest revealed level: unlock the next pre-generated one — instant.
    if (revealed < steps.length) {
      const n = revealed;
      animateRef.current = true;
      setRevealed(n + 1);
      setCursor(n);
      setBloomKey(k => k + 1);
      speak(steps[n].hanzi);
    }
  };
  const primaryLabel = !atLatest ? 'Show longer →'
    : fullyRevealed ? 'Fully bloomed'
    : 'Expand ✦';

  return (
    <div className="mn-enter" style={wrap(isDesktop)}>
      <Header isDesktop={isDesktop} onExit={leaveBloom}
        seed={seed}
        showPinyin={showPinyin} setShowPinyin={setShowPinyin}
        showEn={showEn} setShowEn={setShowEn}
      />

      {/* Progress dots */}
      <div style={{ display: 'flex', gap: 6, justifyContent: 'center', padding: '4px 0 10px' }}>
        {Array.from({ length: total }).map((_, i) => (
          <span key={i} style={{
            width: i === cursor ? 20 : 7, height: 7, borderRadius: 99,
            background: i < revealed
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
            {/* Title + instructions first, exactly like every other drill. */}
            <DrillHeading
              label="Sentence Bloom"
              color="var(--mn-tint)"
              note="Tap any word to hear it — say each sentence aloud, then grow it"
            />
            <div className="mn-caption" style={{ marginTop: 10, marginBottom: 14 }}>
              Level {cursor + 1} of {total}
            </div>
            {/* Word-by-word: each word tinted by what the learner knows, and
                tappable to hear it + reveal its gloss. The span that grew this
                step replays the bloom animation. */}
            <div
              className="mn-hanzi"
              style={{
                width: '100%', fontSize: isDesktop ? 34 : 27, lineHeight: 1.7,
                fontWeight: 400, letterSpacing: '0.01em', textAlign: 'center',
              }}
            >
              {tokens.map((t, i) => {
                if (t.kind !== 'word') {
                  return <span key={i} style={{ color: 'var(--mn-text-3)' }}>{t.text}</span>;
                }
                const isNew = t.start >= addedFrom && t.start < addedTo;
                return (
                  <span
                    key={`${bloomKey}-${i}`}
                    onClick={() => onWordTap(t)}
                    className={isNew && showBloom ? 'mn-bloom-new' : undefined}
                    style={wordStyle(t.status, picked === t.start)}
                  >{t.text}</span>
                );
              })}
            </div>

            {/* Colour key — only at level 1, as a one-time read-the-colours cue. */}
            {cursor === 0 && <Legend />}

            {/* Tapped word's gloss — shown only when a word is actually tapped,
                so by default the hanzi flows straight into pinyin → english with
                nothing wedged between them. (The tap hint now lives in the
                instruction line above.) */}
            {(() => {
              const tok = picked != null ? tokens.find(t => t.start === picked && t.kind === 'word') : null;
              if (!tok) return null;
              return (
                <div style={{ marginTop: 10 }}>
                  <span className="mn-body" style={{ fontSize: 14 }}>
                    <span className="mn-hanzi" style={{ color: 'var(--mn-text)' }}>{tok.text}</span>
                    {tok.gloss?.py && <span className="mn-mono" style={{ color: 'var(--mn-text-2)', marginLeft: 8 }}>{tok.gloss.py}</span>}
                    {tok.gloss?.en
                      ? <span style={{ color: 'var(--mn-text-3)', marginLeft: 8 }}>{tok.gloss.en}</span>
                      : <span style={{ color: 'var(--mn-text-3)', marginLeft: 8 }}>not in your word list yet</span>}
                  </span>
                </div>
              );
            })()}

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

            {/* Everything past the sentence itself is gathered into one boxed
                panel underneath: reading progress, reinforced words, and the
                new words this step (or the fully-bloomed payoff). */}
            <div style={panelStyle()}>
            {/* Reading-comprehension stat — reframes each bloom as proof of how
                much the learner can already read, not just a longer string. */}
            {stats.total > 0 && (
              <div style={{ margin: '18px auto 0', maxWidth: 300 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                  <span className="mn-caption" style={{ fontSize: 12 }}>
                    {stats.known === stats.total ? 'You can read every word' : 'Words you already know'}
                  </span>
                  <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
                    {stats.known} / {stats.total}
                  </span>
                </div>
                <div style={{ height: 5, borderRadius: 99, background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)', overflow: 'hidden' }}>
                  <div style={{
                    width: `${stats.pct}%`, height: '100%', borderRadius: 99,
                    background: 'var(--mn-tint)',
                    transition: 'width 460ms cubic-bezier(.2,.7,.2,1)',
                  }} />
                </div>
              </div>
            )}

            {/* Reinforcement signal — this sentence rehearses words the learner
                has been shaky on, so the drill reads as purposeful review. */}
            {weakInSentence.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <div className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-warn)' }}>
                  ↻ Reinforces {weakInSentence.length} word{weakInSentence.length > 1 ? 's' : ''} you've been shaky on
                </div>
                <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'center' }}>
                  {weakInSentence.map((w, i) => (
                    <span key={i} className="mn-pill mn-hanzi" onClick={() => speak(w)} style={{
                      fontSize: 13, padding: '0 9px', height: 22, cursor: 'pointer',
                      background: 'color-mix(in oklab, var(--mn-warn) 13%, transparent)',
                      color: 'var(--mn-warn)',
                    }}>{w}</span>
                  ))}
                </div>
              </div>
            )}

            {/* Discovered words — a growing shelf of the ≤3 new words this bloom
                surfaces. Fills as levels unlock so the haul is always visible,
                not a flash of pills that disappear on the next Expand. */}
            {(discoveredSoFar.length > 0 || (arcNew.length > 0 && revealed >= 1)) && (
              <DiscoveredWords
                found={discoveredSoFar}
                total={Math.max(arcNew.length, discoveredSoFar.length)}
                freshZh={new Set(newThisStep.map(w => w.zh))}
                complete={fullyRevealed && atLatest}
                onSpeak={speak}
              />
            )}

            {/* Fully-bloomed payoff — how far the seed grew. Discovered words
                stay in the shelf above; this is just the closing beat. */}
            {atLatest && !loading && fullyRevealed && (() => {
              const cjk = (s) => (String(s || '').match(/[一-鿿]/g) || []).length;
              const firstLen = cjk(steps[0]?.hanzi);
              const lastLen = cjk(currentHanzi);
              const met = newInSentence;
              return (
                <div style={{ marginTop: 20 }}>
                  <div className="mn-display" style={{ fontSize: 17, color: 'var(--mn-tint)', marginBottom: 6 }}>🌸 Fully bloomed</div>
                  <div className="mn-body" style={{ fontSize: 14, color: 'var(--mn-text-2)', maxWidth: 360, margin: '0 auto', lineHeight: 1.5 }}>
                    From {firstLen} characters to {lastLen}, all growing around{' '}
                    <span className="mn-hanzi" style={{ color: 'var(--mn-text)' }}>{seed?.hanzi}</span>
                    {met.length > 0 && <> — {met.length} new word{met.length > 1 ? 's' : ''} collected above</>}.
                  </div>
                  <button
                    type="button"
                    className="mn-pill"
                    onClick={() => generateArc(seed)}
                    style={{ marginTop: 18, height: 32, padding: '0 14px', fontSize: 12 }}
                  >
                    ↻ Grow <span className="mn-hanzi">{seed?.hanzi}</span> again
                  </button>
                </div>
              );
            })()}
            </div>

            {/* Say-it-aloud nudge sits below the panel — and only while there's
                still more to grow. The fully-bloomed view drops it entirely,
                since there's no next word to grow toward. */}
            {atLatest && !loading && !fullyRevealed && (
              <div className="mn-caption" style={{ marginTop: 18, fontSize: 12 }}>
                🎙 Your turn — say it aloud, then grow it
              </div>
            )}
          </div>
        )}

        {loading && !current && (
          <div style={{ textAlign: 'center', color: 'var(--mn-text-3)' }}>
            <div className="mn-hanzi" style={{ fontSize: 40, opacity: 0.5 }}>{seed?.hanzi || '…'}</div>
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
              <button className="mn-pill" onClick={() => generateArc(seed)} style={{ height: 30 }}>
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
          disabled={(atLatest && fullyRevealed) || loading}
          className="mn-cta"
          style={{ flex: 1, height: 44, margin: 0, opacity: ((atLatest && fullyRevealed) || loading) ? 0.6 : 1 }}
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

/** Growing shelf of new words met during this bloom (≤ NEW_WORD_CAP). */
function DiscoveredWords({ found, total, freshZh, complete, onSpeak }) {
  const slots = Math.max(total || 0, found.length, 1);
  const caption = complete
    ? (found.length ? `Discovered · ${found.length}` : 'No new words — built from what you know')
    : `Discovered · ${found.length} / ${slots}`;
  return (
    <div style={{ marginTop: 16, textAlign: 'center' }}>
      <div className="mn-caption" style={{
        fontSize: 12,
        color: complete ? 'var(--mn-tint)' : 'var(--mn-skill-recall)',
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        marginBottom: 10,
      }}>
        {caption}
      </div>
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center',
      }}>
        {Array.from({ length: slots }).map((_, i) => {
          const w = found[i];
          if (!w) {
            return (
              <div
                key={`empty-${i}`}
                aria-hidden="true"
                style={{
                  minWidth: 72, minHeight: 68, borderRadius: 12,
                  border: '1px dashed color-mix(in oklab, var(--mn-text) 16%, transparent)',
                  background: 'color-mix(in oklab, var(--mn-text) 2%, transparent)',
                }}
              />
            );
          }
          const justMet = freshZh?.has(w.zh);
          return (
            <button
              key={w.zh}
              type="button"
              onClick={() => onSpeak?.(w.zh)}
              className={justMet ? 'mn-bloom-new' : undefined}
              style={{
                minWidth: 88, padding: '10px 12px', borderRadius: 12, border: 'none',
                cursor: 'pointer', textAlign: 'center',
                background: 'color-mix(in oklab, var(--mn-skill-recall) 12%, transparent)',
                color: 'var(--mn-skill-recall)',
                boxShadow: justMet
                  ? 'inset 0 0 0 1px color-mix(in oklab, var(--mn-skill-recall) 35%, transparent)'
                  : 'none',
              }}
              aria-label={`Hear ${w.zh}${w.en ? `, ${w.en}` : ''}`}
            >
              <div className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1.15, color: 'var(--mn-text)' }}>
                {w.zh}
              </div>
              {w.py ? (
                <div className="mn-mono" style={{ fontSize: 13, marginTop: 4, color: 'var(--mn-text-2)' }}>
                  {w.py}
                </div>
              ) : null}
              {w.en ? (
                <div className="mn-body" style={{ fontSize: 13, marginTop: 2, color: 'var(--mn-text-3)', maxWidth: 110, lineHeight: 1.3 }}>
                  {w.en}
                </div>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Tint a word by what the learner knows: the seed glows in the accent tint,
// words they don't know yet in the "new" recall colour, and studied words in
// full-strength ink. (segmentSentence only emits seed/known/new now; the last
// fallback is just defensive.) A picked word gets a soft tint wash.
function wordStyle(status, picked) {
  const color = status === 'seed' ? 'var(--mn-tint)'
    : status === 'new' ? 'var(--mn-skill-recall)'
    : status === 'known' ? 'var(--mn-text)'
    : 'var(--mn-text-3)';
  return {
    color,
    cursor: 'pointer',
    borderRadius: 6,
    padding: '0 1px',
    background: picked ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)' : 'transparent',
    transition: 'background 140ms ease',
    fontWeight: status === 'seed' ? 500 : 400,
  };
}

// A whisper-quiet key for the word colours, shown once at level 1 so the learner
// can read the highlighting, then it gets out of the way on deeper levels. Dot
// colours mirror wordStyle exactly: seed = tint, known = ink, new = recall.
function Legend() {
  const item = (color, label) => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 7, height: 7, borderRadius: 99, background: color, display: 'inline-block' }} />
      {label}
    </span>
  );
  return (
    <div className="mn-caption" style={{ marginTop: 12, display: 'flex', gap: 14, justifyContent: 'center', flexWrap: 'wrap', fontSize: 12, opacity: 0.85 }}>
      {item('var(--mn-tint)', 'growing')}
      {item('var(--mn-text)', 'you know')}
      {item('var(--mn-skill-recall)', 'new')}
    </div>
  );
}

// The boxed panel that holds everything below the sentence (reading progress,
// reinforced words, new-word chips / fully-bloomed payoff) — keeps the sentence
// itself clean and corrals the supporting detail into one quiet card.
function panelStyle() {
  return {
    margin: '20px auto 0', maxWidth: 420, padding: '16px 18px',
    borderRadius: 14, border: '0.5px solid var(--mn-divider)',
    background: 'color-mix(in oklab, var(--mn-text) 3%, transparent)',
    textAlign: 'center',
  };
}

function wrap(isDesktop) {
  return {
    display: 'flex', flexDirection: 'column',
    height: isDesktop ? 'calc(100vh - 64px)' : 'calc(100dvh - 76px)',
    width: '100%', maxWidth: isDesktop ? 720 : undefined,
    margin: isDesktop ? '0 auto' : undefined,
  };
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
          <div className="mn-caption" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Sentence Bloom
            <HelpTip title="Sentence Bloom">
              Start from one word you're learning and watch a sentence grow around it, one clause at a time — built almost entirely from words you already know. Saying each stage aloud trains you to produce Chinese, not just recognise it, which is the hardest leap and the one most apps skip.
            </HelpTip>
          </div>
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
