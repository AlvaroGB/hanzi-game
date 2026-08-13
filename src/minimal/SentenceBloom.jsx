import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { STARTER_WORD_IDS } from '../constants/starterWords.js';
import { buildVocabContext } from '../utils/teaHouseContext.js';
import { loadGame } from '../utils/saveLoad.js';
import { ALL_SKILLS, getSkillCard, getWeakestSkill, isStruggling } from '../utils/srs.js';
import { saveBloom } from '../utils/blooms.js';
import { creditBloomPractice, creditBloomExposure, isStudied } from './data.js';
import {
  isProgressSeen,
  readMeaningOverrides,
  progressMeaningIds,
} from './meaningOverrides.js';
import { recordBeltWin } from './belts.js';
import { segmentSentence, readingStats } from '../utils/segment.js';
import { speak, speakSentence, stopSpeaking } from './audio.js';
import { authHeaders } from '../firebase';
import HelpTip from './HelpTip.jsx';
import DrillHeading from './DrillHeading.jsx';
import DrillIntroCurtain from './DrillIntroCurtain.jsx';
import { getDrill, drillSkillColor } from './drills.js';
import { CheckCircle2, ChevronLeft, ChevronRight, Volume2 } from 'lucide-react';
import { useUiLanguage } from './useUiLanguage.js';

// ── Sentence Bloom ───────────────────────────────────────────────────────────
// A speaking-practice drill: start from a seed word the learner is studying and
// the simplest sentence that uses it, then "bloom" the sentence one increment at
// a time — each tap of Expand grows it by a clause, leaning on already-known
// vocabulary. The newly-added span animates in, and the learner is invited to
// say the whole sentence aloud before growing it further. LLM-driven (DeepSeek
// via /api/expand) so expansions respect the learner's actual known words.

const MAX_STEPS = 5;
const BLOOM_TINT = 'var(--mn-skill-production)';

// When the learner has barely studied yet, seed from sturdy HSK-1 words that
// build sentences nicely. Ids equal the hanzi for single-meaning words. Keep
// this list HSK-1-only so a fresh HSK-1 slate never offers out-of-scope seeds.
const FALLBACK_SEED_IDS = ['我', '茶', '朋友', '老师', '喜欢', '学校', '书', '吃', '水', '家'];

const DAY_MS = 86400000;

function reviewedDueDays(card, now) {
  if (!card || (card.repetitions || 0) <= 0 || !(card.nextReview > 0)) return null;
  return (now - card.nextReview) / DAY_MS;
}

// Rank one automatic Bloom seed from the learner's history. Sentence Bloom is a
// production drill, so it first targets words that are genuinely shaky, then
// words whose production track needs work, then overdue studied words, then the
// freshest studied material. The fallback stays HSK-1-only for brand-new saves.
function pickSeeds(srsMap, skipIds = new Set()) {
  const studied = [];
  const weak = new Set();
  const now = Date.now();
  for (const id in (srsMap || {})) {
    const v = VOCAB_BY_ID[id];
    const e = srsMap[id];
    if (!v || !isStudied(e)) continue;
    const w = isStruggling(e);
    if (w) weak.add(id);
    const production = getSkillCard(e, 'production');
    const productionDueDays = reviewedDueDays(production, now);
    const maxDueDays = Math.max(
      ...ALL_SKILLS.map(skill => reviewedDueDays(getSkillCard(e, skill), now) ?? -Infinity),
    );
    const weakestSkill = getWeakestSkill(id, srsMap);
    const productionUntouched = (production.repetitions || 0) === 0;
    const productionDue = productionDueDays != null && productionDueDays >= 0;
    const anyDue = Number.isFinite(maxDueDays) && maxDueDays >= 0;
    const score =
      (w ? 1_000_000 : 0) +
      (productionDue ? 500_000 : 0) +
      (productionUntouched ? 300_000 : 0) +
      (weakestSkill === 'production' ? 120_000 : 0) +
      (anyDue ? 80_000 : 0) +
      Math.min(60, Math.max(0, productionDueDays || 0)) * 1_000 +
      Math.min(60, Math.max(0, maxDueDays || 0)) * 500 +
      Math.max(0, 30 - (production.interval || 0)) * 100;
    studied.push({ v, score, lastSeen: e.lastSeen || 0 });
  }
  studied.sort((a, b) =>
    (b.score - a.score) ||
    (b.lastSeen - a.lastSeen) ||
    String(a.v.id || '').localeCompare(String(b.v.id || '')));

  if (studied.length === 0) {
    const all = FALLBACK_SEED_IDS
      .map(id => VOCAB_BY_ID[id])
      .filter(v => v?.hanzi && v?.id);
    const queue = all.filter(v => !skipIds.has(v.id));
    return { queue: queue.length ? queue : all, all, weak, isFallback: true, spice: 1 };
  }

  const starterFirst = studied.length < 30
    ? [...studied].sort((a, b) => {
      const as = STARTER_WORD_IDS.includes(a.v.id) ? 0 : 1;
      const bs = STARTER_WORD_IDS.includes(b.v.id) ? 0 : 1;
      return as - bs || (b.score - a.score);
    })
    : studied;
  const all = starterFirst.map(s => s.v);
  const queue = all.filter(v => !skipIds.has(v.id));
  return {
    queue: queue.length ? queue : all,
    all,
    weak,
    isFallback: false,
    spice: studied.length < 30 ? 1 : 2,
  };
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
  const { t } = useUiLanguage();
  const srsMap = snapshot?.srsMap || {};
  const [skippedSeedIds, setSkippedSeedIds] = useState(() => new Set());
  const seeds = useMemo(() => pickSeeds(srsMap, skippedSeedIds), [srsMap, skippedSeedIds]);
  const [initialSeedConsumed, setInitialSeedConsumed] = useState(false);
  const autoSeed = (!initialSeedConsumed && initialSeed?.hanzi)
    ? initialSeed
    : (seeds.queue?.[0] || null);
  // Hanzi the learner can already read — study-derived + manual Meanings marks
  // (Seen / Learning / Learned), so Bloom doesn't paint soft-known words orange.
  const knownSet = useMemo(() => {
    const ledger = readMeaningOverrides();
    const s = new Set();
    for (const id of progressMeaningIds(srsMap, ledger)) {
      const v = VOCAB_BY_ID[id];
      if (v?.hanzi && isProgressSeen(id, srsMap?.[id], ledger)) s.add(v.hanzi);
    }
    // Fallback if overrides helpers unavailable for an id: classic study check.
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
  const introDoneRef = useRef(introDone);
  useEffect(() => { introDoneRef.current = introDone; }, [introDone]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const [bloomKey, setBloomKey] = useState(0);     // remounts the added span to replay its animation
  const [picked, setPicked] = useState(null);      // tapped word → inline gloss (token.start as key)
  const animateRef = useRef(false);                // only the freshly-generated step blooms
  // True while mounted. generateArc's fetch can resolve after the learner leaves
  // Bloom; once unmounted we must not setState or fire TTS over Home/other tabs.
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    // Never let leftover TTS from another screen play under the intro curtain.
    if (!introDoneRef.current) stopSpeaking();
    return () => { mountedRef.current = false; stopSpeaking(); };
  }, []);

  // Path checklist only ticks when a real bloom was grown this visit (same bar as
  // saveBloom: ≥2 revealed steps). Opening Bloom and backing out must not mark
  // done. Track with a ref so "Next word" after a grow still counts.
  const grewThisVisitRef = useRef(false);
  useEffect(() => {
    if (revealed >= 2) grewThisVisitRef.current = true;
  }, [revealed]);
  const leaveBloom = useCallback(() => {
    onExit?.({ completed: grewThisVisitRef.current });
  }, [onExit]);
  const generationRef = useRef(0);

  // Generate the WHOLE arc in one call, then reveal one level per tap with no
  // further latency. The model plans simple→ornate as a deliberate progression
  // instead of six independent guesses, and the single wait reuses the
  // "Planting a sentence…" screen the learner already sees.
  const generateArc = async (chosenSeed) => {
    if (!chosenSeed?.hanzi) return;
    const generation = generationRef.current + 1;
    generationRef.current = generation;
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
          maxSteps: seeds?.spice === 1 ? 2 : MAX_STEPS,
          vocabContext,
        }),
      });
      if (!mountedRef.current || generation !== generationRef.current) return;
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
        try { const j = await resp.json(); if (j.error) m = j.error; } catch { /* non-JSON error body */ }
        throw new Error(m);
      }
      const data = await resp.json();
      // Left Bloom while the request was in flight: drop the result silently —
      // no state writes, no TTS bleeding over the next screen.
      if (!mountedRef.current || generation !== generationRef.current) return;
      if (data.error) throw new Error(data.error);
      // Sanitize — a malformed step (missing hanzi) used to throw mid-render on
      // lastIndexOf / speak and white-screen the drill after auto-start / Expand.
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
      // Auto-play only once the intro curtain is gone — never under the flashy
      // title screen (a race used to start generateArc while intro was still up).
      if (introDoneRef.current && mountedRef.current) {
        speakSentence(arc[0].hanzi);
      }
    } catch (e) {
      if (!mountedRef.current || generation !== generationRef.current) return;
      setError(e.message || 'Could not reach the sentence garden');
    } finally {
      if (mountedRef.current && generation === generationRef.current) setLoading(false);
    }
  };

  const startWith = (chosenSeed) => {
    if (!chosenSeed?.hanzi) return;
    // Don't mount the drill shell empty — paywall first when the expand API
    // can't run.
    if (!user) { onUpgrade?.(); return; }
    setInitialSeedConsumed(true);
    setSeed(chosenSeed);
    setSteps([]);
    setRevealed(0);
    setCursor(0);
    setError(null);
    generateArc(chosenSeed);
  };

  const startedRef = useRef(false);
  // Wait until the intro curtain is dismissed before auto-picking a seed and
  // fetching/playing the first sentence. Otherwise TTS bleeds under the title.
  useEffect(() => {
    if (!introDone) return;
    if (startedRef.current || !autoSeed?.hanzi || !user) return;
    startedRef.current = true;
    startWith(autoSeed);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- start once after intro
  }, [introDone, autoSeed, user]);

  const upgradePromptedRef = useRef(false);
  useEffect(() => {
    if (!introDone || user || !autoSeed?.hanzi || upgradePromptedRef.current) return;
    upgradePromptedRef.current = true;
    onUpgrade?.();
  }, [introDone, user, autoSeed, onUpgrade]);

  const nextSeed = () => {
    const currentId = seed?.id;
    generationRef.current += 1;
    setSkippedSeedIds(prev => {
      if (!currentId || seeds.all.length <= 1) return new Set();
      const next = new Set(prev);
      next.add(currentId);
      if (next.size >= seeds.all.length) return new Set();
      return next;
    });
    startedRef.current = false;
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

  // Persist the growing session so the learner keeps the sentences they grew.
  // Saves on every growth (>=2 steps) — addBloom keeps one entry per session at
  // its deepest reach, so this is cheap and loses nothing on exit / Next word.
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

  if (!introDone) {
    const drill = getDrill('sentence-bloom');
    const tint = drillSkillColor(drill) || 'var(--mn-skill-production)';
    return (
      <div className="mn-discover-shell" style={{ '--mn-stage-tint': tint }}>
        <DrillIntroCurtain
          title={drill?.label ? t(drill.label) : 'Sentence Bloom'}
          sub={t(drill?.blurb || 'Grow one word into a full sentence')}
          tag={t('Drill')}
          glyph={drill?.glyph || '长'}
          tint={tint}
          dismiss="confirm"
          isDesktop={isDesktop}
          ariaLabel="Sentence Bloom — tap or Space to start"
          // Bloom is a single-seed grow arc, not a card queue — no Endless Mode.
          onDone={() => {
            stopSpeaking();
            setIntroDone(true);
          }}
        />
      </div>
    );
  }

  // ── Automatic seed startup ────────────────────────────────────────────────
  if (!seed) {
    return (
      <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': BLOOM_TINT, '--mn-tint': BLOOM_TINT }}>
        <BloomCrest
          isDesktop={isDesktop}
          onExit={leaveBloom}
          progress={0}
          total={MAX_STEPS}
        />
        <div className="mn-stage-card">
          <div className="mn-card-swap-unit" style={{
            width: '100%', maxWidth: isDesktop ? 600 : 560,
            boxSizing: 'border-box',
            display: 'flex', flexDirection: 'column', alignItems: 'center',
          }}>
            <div className="mn-drill-slot">
              <div className="mn-card-lg" style={{
                width: '100%', maxWidth: isDesktop ? 520 : 480,
                boxSizing: 'border-box',
                textAlign: 'center',
                padding: isDesktop ? '44px 28px 36px' : '28px 20px 24px',
              }}>
                <div className="mn-drill-panel-body" style={{ justifyContent: 'center', gap: 10 }}>
                  <div className="mn-hanzi" style={{ fontSize: 46, opacity: 0.5, lineHeight: 1 }}>{autoSeed?.hanzi || '…'}</div>
                  <div className="mn-caption">
                    {user ? 'Choosing a sentence seed…' : 'Sign in to grow sentences'}
                  </div>
                  {!user && (
                    <div className="mn-body" style={{ marginTop: 2, maxWidth: 320, color: 'var(--mn-text-2)', fontSize: 14, lineHeight: 1.5 }}>
                      Sentence Bloom will pick a word that needs practice once your Pro access is ready.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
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
  // Every unknown word in the arc (growth order). Shelf and orange tint share
  // this set — no silent cap that makes "Discovered · 3" lie while the sentence
  // paints a dozen unknowns. The expand prompt still aims for ≤3 new words.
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
    }
    return [...seen.values()];
  })();
  const arcNewSet = new Set(arcNew.map(w => w.zh));
  // Of this drill's new words, the ones that grew in THIS step's span.
  const newThisStep = dedupeNew(tokens.filter(t => t.start >= addedFrom && t.start < addedTo))
    .filter(w => arcNewSet.has(w.zh));
  // Cumulative discoveries unlocked so far (through the deepest revealed level).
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
  const newInSentence = arcNew;

  const primaryAction = () => {
    if (fullyRevealed) {
      nextSeed();
      return;
    }
    // Browsing back through already-revealed levels: just step forward.
    if (!atLatest) { setCursor(c => Math.min(revealed - 1, c + 1)); return; }
    // At the deepest revealed level: unlock the next pre-generated one — instant.
    if (revealed < steps.length) {
      const n = revealed;
      animateRef.current = true;
      setRevealed(n + 1);
      setCursor(n);
      setBloomKey(k => k + 1);
      speakSentence(steps[n].hanzi);
    }
  };
  const primaryLabel = !atLatest ? 'Show longer'
    : fullyRevealed ? 'Different word'
    : 'Expand';
  const footerPillStyle = {
    height: 44,
    minWidth: 44,
    background: 'var(--mn-surface-2)',
    color: 'var(--mn-text-2)',
    boxShadow: 'inset 0 0 0 0.5px color-mix(in oklab, var(--mn-text) 14%, transparent)',
  };
  const footerPrimaryStyle = {
    flex: 1,
    height: 44,
    margin: 0,
    opacity: loading ? 0.6 : 1,
    background: fullyRevealed ? 'var(--mn-text)' : 'color-mix(in oklab, var(--mn-text) 88%, var(--mn-surface))',
    color: 'var(--mn-surface)',
    boxShadow: 'inset 0 1px 0 0 rgba(255,255,255,.14), 0 1px 2px color-mix(in oklab, var(--mn-text) 18%, transparent)',
  };

  return (
    <div className="mn-enter mn-stage" style={{ '--mn-stage-tint': BLOOM_TINT, '--mn-tint': BLOOM_TINT }}>
      <BloomCrest
        isDesktop={isDesktop}
        onExit={leaveBloom}
        seed={seed}
        current={current ? cursor + 1 : 0}
        progress={revealed}
        total={total}
        showPinyin={showPinyin}
        setShowPinyin={setShowPinyin}
        showEn={showEn}
        setShowEn={setShowEn}
      />

      <div className="mn-stage-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: '100%', boxSizing: 'border-box' }}>
        <div className="mn-card-swap-unit" style={{
          width: '100%', maxWidth: isDesktop ? 720 : 560,
          boxSizing: 'border-box',
          display: 'flex', flexDirection: 'column', alignItems: 'center',
        }}>
          <div className="mn-drill-slot">
            <div className="mn-card-lg" style={{
              width: '100%',
              maxWidth: isDesktop ? 680 : 480,
              boxSizing: 'border-box',
              textAlign: 'center',
              padding: isDesktop ? '36px 32px 30px' : '24px 18px 20px',
              maxHeight: isDesktop ? 'calc(100dvh - 190px)' : 'calc(100dvh - 166px)',
              overflowY: 'auto',
            }}>
              <div className="mn-drill-panel-body" style={{ justifyContent: current ? 'flex-start' : 'center' }}>
                {current && (
                  <div style={{ textAlign: 'center', width: '100%' }}>
                    <DrillHeading
                      label="Sentence Bloom"
                      color="var(--mn-tint)"
                      note="Tap words to hear them — say the sentence, then grow it"
                    />
                    <div className="mn-caption" style={{ marginTop: 10, marginBottom: 12 }}>
                      Level {cursor + 1} of {total}
                    </div>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginBottom: 16 }}>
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

                    {/* Word-by-word: each word tinted by what the learner knows, and
                        tappable to hear it + reveal its gloss. The span that grew this
                        step replays the bloom animation. */}
                    <div
                      className="mn-hanzi"
                      style={{
                        width: '100%', fontSize: isDesktop ? 36 : 28, lineHeight: 1.65,
                        fontWeight: 400, textAlign: 'center',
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

                    {cursor === 0 && <Legend />}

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

                    <div style={{ margin: '18px auto 0', maxWidth: 460, width: '100%', textAlign: 'center' }}>
                    {stats.total > 0 && (
                      <div style={{ margin: '0 auto', maxWidth: 300 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                          <span className="mn-eyebrow" style={{ letterSpacing: '0.04em' }}>
                            {stats.known === stats.total ? 'You can read every word' : 'Words you know'}
                          </span>
                          <span className="mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
                            {stats.known} / {stats.total}
                          </span>
                        </div>
                        <div style={{ height: 4, borderRadius: 99, background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)', overflow: 'hidden' }}>
                          <div style={{
                            width: `${stats.pct}%`, height: '100%', borderRadius: 99,
                            background: 'var(--mn-tint)',
                            transition: 'width 460ms cubic-bezier(.2,.7,.2,1)',
                          }} />
                        </div>
                      </div>
                    )}

                    {weakInSentence.length > 0 && (
                      <div style={{ marginTop: 14 }}>
                        <div className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-warn)' }}>
                          Reinforces {weakInSentence.length} shaky word{weakInSentence.length > 1 ? 's' : ''}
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

                    {(discoveredSoFar.length > 0 || (arcNew.length > 0 && revealed >= 1)) && (
                      <DiscoveredWords
                        found={discoveredSoFar}
                        freshZh={new Set(newThisStep.map(w => w.zh))}
                        complete={fullyRevealed && atLatest}
                        onSpeak={speak}
                      />
                    )}

                    {atLatest && !loading && fullyRevealed && (() => {
                      const cjk = (s) => (String(s || '').match(/[一-鿿]/g) || []).length;
                      const firstLen = cjk(steps[0]?.hanzi);
                      const lastLen = cjk(currentHanzi);
                      const met = newInSentence;
                      return (
                        <div className="mn-result-in" style={{ marginTop: 22 }}>
                          <div className="mn-eyebrow" style={{
                            color: 'var(--mn-tint)', marginBottom: 6,
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                          }}>
                            <CheckCircle2 size={14} strokeWidth={2.2} />
                            Bloom complete
                          </div>
                          <div className="mn-display" style={{ fontSize: 22, lineHeight: 1.2, marginBottom: 8 }}>
                            {firstLen} → {lastLen}
                          </div>
                          <div className="mn-body" style={{ fontSize: 14, color: 'var(--mn-text-2)', maxWidth: 340, margin: '0 auto', lineHeight: 1.5 }}>
                            Growing around{' '}
                            <span className="mn-hanzi" style={{ color: 'var(--mn-text)' }}>{seed?.hanzi}</span>
                            {met.length > 0
                              ? <> — {met.length} new word{met.length > 1 ? 's' : ''} collected</>
                              : ' — built from words you already know'}.
                            <span style={{ display: 'block', marginTop: 4 }}>
                              Practice saved. Try a different word next.
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                    </div>

                    {atLatest && !loading && !fullyRevealed && (
                      <div className="mn-caption" style={{ marginTop: 16, fontSize: 12 }}>
                        Say it out loud, then grow it
                      </div>
                    )}
                  </div>
                )}

                {loading && !current && (
                  <div style={{ textAlign: 'center', color: 'var(--mn-text-3)' }}>
                    <div className="mn-hanzi" style={{ fontSize: 46, opacity: 0.5, lineHeight: 1 }}>{seed?.hanzi || '…'}</div>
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
            </div>
          </div>

          <div style={{
            flex: '0 0 auto', padding: isDesktop ? '12px 20px 28px' : '10px 20px 16px',
            minHeight: isDesktop ? 64 : 56, maxWidth: 600, width: '100%',
            boxSizing: 'border-box',
            marginInline: 'auto',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <button
              onClick={() => setCursor(c => Math.max(0, c - 1))}
              disabled={cursor === 0 || loading}
              className="mn-pill"
              aria-label="Shorter"
              style={{ ...footerPillStyle, opacity: cursor === 0 ? 0.4 : 1 }}
            ><ChevronLeft size={18} /></button>

            <button
              onClick={() => current && speakSentence(current.hanzi)}
              disabled={!current}
              className="mn-pill"
              aria-label={t('Hear sentence')}
              style={footerPillStyle}
            ><Volume2 size={18} /></button>

            <button
              onClick={primaryAction}
              disabled={loading}
              className="mn-cta"
              style={footerPrimaryStyle}
            >
              {loading ? 'Growing…' : primaryLabel}
            </button>

            {!fullyRevealed && (
              <button onClick={nextSeed} className="mn-pill" style={{ ...footerPillStyle, padding: '0 14px', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                Different <ChevronRight size={15} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── helpers ──────────────────────────────────────────────────────────────────

/** Shelf of new words met so far — count matches orange words in the sentence. */
function DiscoveredWords({ found, freshZh, complete, onSpeak }) {
  if (!found.length) {
    if (!complete) return null;
    return (
      <div style={{ marginTop: 18 }}>
        <div className="mn-eyebrow" style={{ color: 'var(--mn-tint)' }}>
          No new words — built from what you know
        </div>
      </div>
    );
  }
  return (
    <div style={{ marginTop: 18, textAlign: 'center' }}>
      <div className="mn-eyebrow" style={{
        color: complete ? 'var(--mn-tint)' : 'var(--mn-skill-recall)',
        marginBottom: 10,
      }}>
        Discovered · {found.length}
      </div>
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center',
      }}>
        {found.map((w) => {
          const justMet = freshZh?.has(w.zh);
          return (
            <button
              key={w.zh}
              type="button"
              onClick={() => onSpeak?.(w.zh)}
              className={`mn-card mn-pressable${justMet ? ' mn-bloom-new' : ''}`}
              style={{
                minWidth: 88, padding: '10px 12px', borderRadius: 14, border: 'none',
                cursor: 'pointer', textAlign: 'center',
                background: 'color-mix(in oklab, var(--mn-skill-recall) 10%, var(--mn-surface))',
                boxShadow: justMet
                  ? 'inset 0 0 0 1px color-mix(in oklab, var(--mn-skill-recall) 35%, transparent)'
                  : 'inset 0 0 0 0.5px color-mix(in oklab, var(--mn-text) 8%, transparent)',
              }}
              aria-label={`Hear ${w.zh}${w.en ? `, ${w.en}` : ''}`}
            >
              <div className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1.15, color: 'var(--mn-text)' }}>
                {w.zh}
              </div>
              {w.py ? (
                <div className="mn-mono" style={{ fontSize: 12, marginTop: 3, color: 'var(--mn-text-2)' }}>
                  {w.py}
                </div>
              ) : null}
              {w.en ? (
                <div className="mn-body" style={{ fontSize: 12, marginTop: 2, color: 'var(--mn-text-3)', maxWidth: 110, lineHeight: 1.3 }}>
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
  // Picked = slightly heavier weight + underline wash via text-shadow, not a
  // square pill (those fight the mn-bloom-new glow and read as a hard border).
  return {
    color,
    cursor: 'pointer',
    fontWeight: (status === 'seed' || picked) ? 500 : 400,
    textDecoration: picked ? 'underline' : 'none',
    textDecorationColor: picked
      ? 'color-mix(in oklab, var(--mn-tint) 45%, transparent)'
      : 'transparent',
    textUnderlineOffset: '3px',
    transition: 'font-weight 140ms ease, text-decoration-color 140ms ease',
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

function BloomCrest({
  isDesktop,
  onExit,
  seed,
  current = 0,
  progress = 0,
  total = MAX_STEPS,
  showPinyin,
  setShowPinyin,
  showEn,
  setShowEn,
}) {
  const { t } = useUiLanguage();
  const pct = total > 0 ? (Math.min(Math.max(progress, current), total) / total) * 100 : 0;
  return (
    <div className="mn-session-crest" style={isDesktop ? { zIndex: 2 } : undefined}>
      <div className="mn-session-crest-row" style={{ boxSizing: 'border-box' }}>
        <div className="mn-session-crest-slot is-start">
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit Sentence Bloom"
            className="mn-session-back"
          >
            <svg width="7" height="12" viewBox="0 0 8 14" fill="none" aria-hidden="true"
                 style={{ transform: 'scaleX(-1)', marginRight: 1 }}>
              <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {isDesktop && (
            <span className="mn-caption" style={{ marginLeft: 10, display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--mn-text-3)' }}>
              Sentence Bloom
              <HelpTip title="Sentence Bloom">
                Start from one word you're learning and watch a sentence grow around it, one clause at a time — built almost entirely from words you already know. Saying each stage aloud trains you to produce Chinese, not just recognise it.
              </HelpTip>
            </span>
          )}
        </div>
        <span className="mn-pill mn-mono mn-session-crest-count">
          <span style={{ color: 'var(--mn-text)', fontWeight: 600 }}>{current || 0}</span>
          <span style={{ color: 'var(--mn-text-3)' }}>&thinsp;/&thinsp;{total}</span>
        </span>
        <div className="mn-session-crest-slot is-end" style={{ gap: 6 }}>
          {seed && (
            <>
              {isDesktop && (
                <span className="mn-caption" style={{ color: 'var(--mn-text-3)', marginRight: 4 }}>
                  <span className="mn-hanzi" style={{ color: 'var(--mn-tint)' }}>{seed.hanzi}</span>
                </span>
              )}
              <button className="mn-pill" onClick={() => setShowPinyin(p => !p)}
                style={showPinyin ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' } : {}}>
                {t('Pinyin')}
              </button>
              <button className="mn-pill" onClick={() => setShowEn(p => !p)}
                style={showEn ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' } : {}}>
                {t('English')}
              </button>
            </>
          )}
        </div>
      </div>
      <div className="mn-session-crest-ink">
        <div className="mn-session-crest-ink-fill mn-ink-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
