// ============================================================
// SM-2 SPACED REPETITION — Multi-Dimensional Mastery Tracking
// ============================================================
// lastDrillType is stored per-word in srsMap entries to avoid repeating same drill back-to-back.
const ELEMENTS = [
  { id: 'fire', key: '1', color: '#cc4422', glowColor: 'rgba(204,68,34,0.4)', name: '火' },
  { id: 'ice', key: '2', color: '#6699cc', glowColor: 'rgba(102,153,204,0.4)', name: '冰' },
  { id: 'lightning', key: '3', color: '#cccc44', glowColor: 'rgba(204,204,68,0.4)', name: '雷' },
  { id: 'stone', key: '4', color: '#7a6644', glowColor: 'rgba(122,102,68,0.4)', name: '石' },
];

// ============================================================
// PER-SKILL SM-2 PARAMETERS (SLA-based decay tuning)
// ============================================================
// SLA research shows different retention curves per skill type:
//   Recognition — passive ID is durable, decays slowest
//   Phonetics   — tonal memory stabilizes quickly once acquired
//   Recall      — active retrieval fades faster than recognition
//   Listening   — moderately durable, exposure-dependent
//   Production  — active output is the most fragile skill
//   Writing     — motor/visual memory needs frequent reinforcement
//
// initialInterval: days until first review after a successful rep
// easeFactor:      starting ease multiplier for new cards in this skill
// easeFloor:       minimum ease multiplier (lower → more frequent reviews)
export const SKILL_SRS_PARAMS = {
  recall:      { initialInterval: 1, easeFactor: 2.5, easeFloor: 1.3 },
  recognition: { initialInterval: 2, easeFactor: 2.7, easeFloor: 1.6 }, // slower decay
  listening:   { initialInterval: 1, easeFactor: 2.5, easeFloor: 1.3 },
  production:  { initialInterval: 1, easeFactor: 2.2, easeFloor: 1.1 }, // faster decay
  phonetics:   { initialInterval: 2, easeFactor: 2.6, easeFloor: 1.5 }, // stable once learned
  writing:     { initialInterval: 1, easeFactor: 2.1, easeFloor: 1.1 }, // fast decay
};

// --- Flat SM-2 card (still used internally per skill track) ---
// Pass skill name to seed easeFactor from per-skill params.
export const newSrsCard = (skill = null) => {
  const easeFactor = skill && SKILL_SRS_PARAMS[skill] ? SKILL_SRS_PARAMS[skill].easeFactor : 2.5;
  return { interval: 0, repetitions: 0, easeFactor, nextReview: 0, lastSeen: 0 };
};

// Legacy flat SM-2 update (kept for backward compat — use updateSrsSkill for new code)
export const sm2Update = (card, quality) => {
  const c = { ...card };
  c.lastSeen = Date.now();
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else {
    if (c.repetitions === 0) c.interval = 1;
    else if (c.repetitions === 1) c.interval = 3;
    else c.interval = Math.round(c.interval * c.easeFactor);
    c.repetitions++;
    c.easeFactor = Math.max(1.3, c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    c.nextReview = Date.now() + c.interval * 86400000;
  }
  return c;
};

// ============================================================
// MULTI-DIMENSIONAL MASTERY SYSTEM
// ============================================================
// Each word has 3 independent skill tracks: recall, recognition, listening
// Plus enhancement dimensions: context, speed, confusable pairs

// SM-2 with per-skill tuning parameters (see SKILL_SRS_PARAMS above)
// params shape: { initialInterval, easeFloor }
// rep 0 → initialInterval days; rep 1 → initialInterval*3 days; rep n → prev*easeFactor
export const sm2UpdateTuned = (card, quality, params = {}) => {
  const c = { ...(card || newSrsCard()) };
  c.lastSeen = Date.now();
  const { initialInterval = 1, easeFloor = 1.3 } = params;
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else if (quality === 3) {
    // Barely: shorten the interval so the card comes back sooner (shows tomorrow)
    c.interval = 1;
    c.easeFactor = Math.max(easeFloor, c.easeFactor - 0.15);
    c.nextReview = Date.now() + c.interval * 86400000;
  } else {
    if (c.repetitions === 0) c.interval = initialInterval;
    else if (c.repetitions === 1) c.interval = initialInterval * 3;
    else c.interval = Math.round(c.interval * c.easeFactor);
    c.repetitions++;
    c.easeFactor = Math.max(easeFloor,
      c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    c.nextReview = Date.now() + c.interval * 86400000;
  }
  return c;
};

// Check if an entry is the new multi-dimensional format (v7+)
export const isMultiEntry = (entry) =>
  entry != null && typeof entry.recall === 'object' && entry.recall !== null;

// All skill names in the multi-entry
export const ALL_SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics'];

// A word is "struggling" if ANY skill track has easeFactor < 1.5 AND repetitions > 2
// (i.e. has been seen and failed repeatedly, not just new)
export const isStruggling = (entry) => {
  if (!entry || !isMultiEntry(entry)) return false;
  return ALL_SKILLS.some(skill => {
    const card = entry[skill] || newSrsCard();
    return card.easeFactor < 1.5 && card.repetitions > 2;
  });
};

// Create a full multi-dimensional entry (each skill seeded with its own easeFactor)
export const newMultiSrsEntry = () => ({
  recall:      newSrsCard('recall'),
  recognition: newSrsCard('recognition'),
  listening:   newSrsCard('listening'),
  production:  newSrsCard('production'),
  phonetics:   newSrsCard('phonetics'),
  writing:     newSrsCard('writing'),
  context:     { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
  speed:       { recall: null, recognition: null, listening: null, production: null, phonetics: null, writing: null },
  confusedWith: {},
  lastSeen: 0,
  recoveryShown: null, // timestamp of last recovery card shown; cleared when word recovers
  lastDrillType: null, // last drill mode used for this word (avoids back-to-back repetition)
});

// Safe accessor: get a skill sub-card from either v6 flat or v7 multi entry
export const getSkillCard = (entry, skill) => {
  if (!entry) return newSrsCard();
  if (isMultiEntry(entry)) return { ...(entry[skill] || newSrsCard()) };
  // Flat v6 card: return itself as the skill card
  return { ...entry };
};

// Adjust quality based on response time (speed/confidence tracking)
const adjustQualityForSpeed = (quality, responseTimeMs, skill) => {
  if (!responseTimeMs || responseTimeMs <= 0 || quality < 3) return quality;
  const thresholds = {
    recall:      { fast: 3000, slow: 12000 },
    recognition: { fast: 2000, slow: 8000 },
    listening:   { fast: 4000, slow: 15000 },
    production:  { fast: 4000, slow: 15000 },
  };
  const t = thresholds[skill] || thresholds.recall;
  if (responseTimeMs < t.fast && quality < 5) return Math.min(5, quality + 0.5);
  if (responseTimeMs > t.slow && quality > 3) return Math.max(3, quality - 0.5);
  return quality;
};

// Unified SRS update: routes to the correct skill track + tracks context/speed/confusables
// skill: 'recall' | 'recognition' | 'listening'
// options: { isContext?: boolean, responseTimeMs?: number, confusedWithId?: string }
export const updateSrsSkill = (entry, skill, quality, options = {}) => {
  const e = isMultiEntry(entry) ? { ...entry,
    recall: { ...entry.recall }, recognition: { ...entry.recognition }, listening: { ...entry.listening },
    production: { ...(entry.production || newSrsCard('production')) },
    phonetics: { ...(entry.phonetics || newSrsCard('phonetics')) },
    writing: { ...(entry.writing || newSrsCard('writing')) },
    context: { ...entry.context }, speed: { ...entry.speed },
    confusedWith: { ...(entry.confusedWith || {}) },
  } : newMultiSrsEntry();

  // 1. Apply speed adjustment to quality
  const adjustedQuality = adjustQualityForSpeed(quality, options.responseTimeMs, skill);

  // 2. Update the specific skill card via tuned SM-2
  const params = SKILL_SRS_PARAMS[skill] || {};
  e[skill] = sm2UpdateTuned(e[skill], adjustedQuality, params);

  // 3. Update top-level lastSeen (max across core vocab skills — phonetics intentionally excluded
  //    so phonetics-only encounters don't count a word as "studied" for the main vocab flow)
  e.lastSeen = Math.max(e.recall.lastSeen, e.recognition.lastSeen, e.listening.lastSeen, e.production.lastSeen);

  // 4. Context vs isolation tracking
  if (options.isContext !== undefined) {
    if (options.isContext) {
      if (quality >= 3) e.context.contextHits++;
      else e.context.contextMisses++;
    } else {
      if (quality >= 3) e.context.isolationHits++;
      else e.context.isolationMisses++;
    }
  }

  // 5. Speed tracking (exponential moving average)
  if (options.responseTimeMs && options.responseTimeMs > 0) {
    const prev = e.speed[skill];
    e.speed[skill] = prev === null
      ? options.responseTimeMs
      : Math.round(prev * 0.7 + options.responseTimeMs * 0.3);
  }

  // 6. Confusable pair tracking
  if (options.confusedWithId && quality < 3) {
    e.confusedWith[options.confusedWithId] = (e.confusedWith[options.confusedWithId] || 0) + 1;
  }

  // 7. Clear recoveryShown when word has recovered above struggling threshold
  if (e.recoveryShown && !isStruggling(e)) {
    e.recoveryShown = null;
  }

  return e;
};

// Shared SRS update for multi-meaning words (same hanzi, different meanings).
// For recognition: apply same update to ALL siblings (same hanzi).
// For listening: apply same update to siblings with identical pinyin (skip polyphonics).
// recall and production are meaning-specific — NOT shared.
// allVocab: array of all vocab objects; hanziToIds: { hanzi → [id, ...] }
export const updateSrsSkillWithSiblings = (srsMap, vocabId, skill, quality, options = {}, allVocab, hanziToIds) => {
  const updated = { ...srsMap };
  // Update primary entry
  updated[vocabId] = updateSrsSkill(updated[vocabId], skill, quality, options);

  if (!allVocab || !hanziToIds) return updated;
  const vocab = allVocab.find(v => v.id === vocabId);
  if (!vocab) return updated;

  const siblingIds = (hanziToIds[vocab.hanzi] || []).filter(id => id !== vocabId);
  for (const sibId of siblingIds) {
    if (!updated[sibId] || !(updated[sibId].lastSeen > 0)) continue; // only update studied entries
    if (skill === 'recognition') {
      updated[sibId] = updateSrsSkill(updated[sibId], skill, quality, options);
    } else if (skill === 'listening') {
      const sibVocab = allVocab.find(v => v.id === sibId);
      if (sibVocab && sibVocab.pinyin === vocab.pinyin) {
        updated[sibId] = updateSrsSkill(updated[sibId], skill, quality, options);
      }
    } else if (skill === 'phonetics') {
      // Phonetics shared across homophones (same pinyin = same sound patterns)
      const sibVocab = allVocab.find(v => v.id === sibId);
      if (sibVocab && sibVocab.pinyin === vocab.pinyin) {
        updated[sibId] = updateSrsSkill(updated[sibId], skill, quality, options);
      }
    }
    // recall and production are NOT shared
  }
  return updated;
};

// Get composite mastery level (0-5) for display purposes
export const getDisplayMastery = (entry) => {
  if (!entry) return 0;
  if (isMultiEntry(entry)) {
    // Mastery = average of core vocab skills + phonetics (if tested)
    const prodReps = (entry.production || newSrsCard()).repetitions;
    const phonTested = entry.phonetics && entry.phonetics.lastSeen > 0;
    const phonReps = phonTested ? entry.phonetics.repetitions : null;
    const divisor = phonReps !== null ? 5 : 4;
    const reps = Math.round((entry.recall.repetitions + entry.recognition.repetitions + entry.listening.repetitions + prodReps + (phonReps || 0)) / divisor);
    return Math.min(5, Math.floor(reps / 2));
  }
  // Flat v6 card
  return Math.min(5, Math.floor((entry.repetitions || 0) / 2));
};

// ── Cross-word skill gap inference — learner profile ────────────────────────
// Aggregates per-word skill data into a normalized profile.
// Memoized on srsMap identity — O(1) on repeated calls with the same map.

const PROFILE_SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];
const PROFILE_MAX_INTERVAL = 14; // 2-week mastery ceiling for normalization

let _profileCacheKey = null;
let _profileCacheData = null;

export const computeSkillProfile = (srsMap) => {
  if (_profileCacheKey === srsMap && _profileCacheData) return _profileCacheData;

  const sums = Object.fromEntries(PROFILE_SKILLS.map(s => [s, 0]));
  const counts = Object.fromEntries(PROFILE_SKILLS.map(s => [s, 0]));

  for (const entry of Object.values(srsMap)) {
    if (!entry || !isMultiEntry(entry) || !(entry.lastSeen > 0)) continue;
    for (const skill of PROFILE_SKILLS) {
      const card = entry[skill];
      if (!card || !(card.lastSeen > 0)) continue;
      sums[skill] += Math.min(card.interval / PROFILE_MAX_INTERVAL, 1);
      counts[skill]++;
    }
  }

  const scores = {};
  for (const skill of PROFILE_SKILLS) {
    scores[skill] = counts[skill] > 0 ? +(sums[skill] / counts[skill]).toFixed(3) : 0;
  }

  const tested = PROFILE_SKILLS.filter(s => counts[s] > 0);
  const weakestSkill = tested.length > 0 ? tested.reduce((a, b) => scores[a] <= scores[b] ? a : b) : null;
  const strongestSkill = tested.length > 0 ? tested.reduce((a, b) => scores[a] >= scores[b] ? a : b) : null;

  const result = { ...scores, weakestSkill, strongestSkill };
  _profileCacheKey = srsMap;
  _profileCacheData = result;
  return result;
};

// ── Module-level memoisation caches ─────────────────────────────────────────
// These avoid re-scanning the full vocabulary array on back-to-back calls that
// receive the same object references (e.g. multiple selectVisionsCardsMulti
// calls while the mode-picker is open, or repeated selectStageSkills calls
// during a session before any SRS rating has occurred).
//
// _getVocabStatic   keyed on allVocab identity — rebuilt once per vocab list.
//   Provides byHsk (Map<hsk, word[]>) for O(1) HSK-level look-ups.
//
// _getSrsIndex      keyed on (allVocab, srsMap) identity — rebuilt whenever
//   srsMap is replaced with a new object (i.e. after every card rating).
//   Provides: studied (words with lastSeen > 0), unseen (others),
//             unseenByHsk (Map<hsk, word[]> of unseen words only).

let _vocabStaticRef = null;
let _vocabStaticData = null;

const _getVocabStatic = (allVocab) => {
  if (_vocabStaticRef === allVocab && _vocabStaticData) return _vocabStaticData;
  const byHsk = new Map();
  for (const v of allVocab) {
    if (!byHsk.has(v.hsk)) byHsk.set(v.hsk, []);
    byHsk.get(v.hsk).push(v);
  }
  _vocabStaticRef = allVocab;
  _vocabStaticData = { byHsk };
  return _vocabStaticData;
};

let _srsIndexKey = null; // [allVocab, srsMap] tuple (compared by identity)
let _srsIndexData = null;

const _getSrsIndex = (allVocab, srsMap) => {
  if (_srsIndexKey && _srsIndexKey[0] === allVocab && _srsIndexKey[1] === srsMap && _srsIndexData) {
    return _srsIndexData;
  }
  const studied = [];
  const unseen = [];
  const unseenByHsk = new Map();
  for (const v of allVocab) {
    const entry = srsMap[v.id];
    if (entry && entry.lastSeen > 0) {
      studied.push(v);
    } else {
      unseen.push(v);
      if (!unseenByHsk.has(v.hsk)) unseenByHsk.set(v.hsk, []);
      unseenByHsk.get(v.hsk).push(v);
    }
  }
  _srsIndexKey = [allVocab, srsMap];
  _srsIndexData = { studied, unseen, unseenByHsk };
  return _srsIndexData;
};

// ── Visions Smart Mix — session composition constants ──
// Core drills always appear; bonus drills are selected by which skill has the most overdue cards.
const CORE_RECALL_CAP      = 20;
const CORE_RECOGNITION_CAP = 15;
const CORE_LISTENING_CAP   = 12;
const BONUS_PRIMARY_CAP    = 8;
const BONUS_SECONDARY_CAP  = 6;
const MIN_BONUS_ELIGIBLE   = 3;

// ── Skill → preferred drill type mapping ──
// Used to bias card ordering so words with a given weakest skill surface first
// in the drill slot that exercises that skill.
export const drillTypeForSkill = {
  recall:      'activeRecall',
  recognition: 'recognition',
  listening:   'listening',
  production:  'production',
  writing:     'writing',
  phonetics:   'phonetics',
};

// Returns the skill name with the lowest SRS interval among studied skills,
// or null if the word has no SRS entry or hasn't been studied yet.
// A skill is "studied" when it has at least one repetition recorded.
export const getWeakestSkill = (wordId, srsMap) => {
  const entry = srsMap[wordId];
  if (!entry) return null;
  const skills = Object.keys(drillTypeForSkill);
  let weakest = null;
  let lowestInterval = Infinity;
  for (const skill of skills) {
    const card = entry[skill];
    if (!card || (card.repetitions || 0) === 0) continue;
    if (card.interval < lowestInterval) {
      lowestInterval = card.interval;
      weakest = skill;
    }
  }
  return weakest;
};

// Build one bonus batch for the given drill type.
// The card pool is sorted most-overdue-first for srsMap-backed skills.
// Returns { skill, mode, cards } or null if not enough eligible cards.
const buildBonusBatch = (type, studied, srsMap, coreIds, now, drillData, allVocab, cap) => {
  switch (type) {
    case 'writing': {
      const complexityScore = (v) => v.hanzi.length * 20 + (v.hsk || 5);
      const radicalKeys = drillData?.radicalDefs ? new Set(
        Object.values(drillData.radicalDefs).map(d => d.form || d.hz).filter(Boolean)
      ) : new Set();
      const isEligible = (v, entry) => {
        if (!entry || entry.lastSeen === 0) return false;
        const len = v.hanzi.length;
        if (len === 1) return true;
        return (entry.recall?.repetitions || 0) >= len;
      };
      // Unique hanzi pool — aim for cap/3 characters so varied sub-types fill the session
      const uniqueCap = Math.max(8, Math.ceil(cap / 3));
      const rawPool = studied
        .filter(v => !coreIds.has(v.id) && isEligible(v, srsMap[v.id]))
        .map(v => {
          const wCard = getSkillCard(srsMap[v.id], 'writing');
          const overdueDays = wCard.lastSeen === 0 ? 9999 : (now - (wCard.nextReview || 0)) / 86400000;
          const isRadical = radicalKeys.has(v.hanzi);
          const weakSkillBonus = getWeakestSkill(v.id, srsMap) === 'writing' ? 1 : 0;
          return { v, complexity: complexityScore(v) - (isRadical ? 5 : 0), overdueDays, weakSkillBonus };
        })
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (a.complexity !== b.complexity ? a.complexity - b.complexity : b.overdueDays - a.overdueDays));

      // Deduplicate by hanzi
      const hanziSeen = new Map();
      for (const item of rawPool) {
        if (!hanziSeen.has(item.v.hanzi)) hanziSeen.set(item.v.hanzi, item);
        if (hanziSeen.size >= uniqueCap) break;
      }
      if (hanziSeen.size === 0) return null;

      const allRadNames = drillData?.radicalDefs ? Object.keys(drillData.radicalDefs) : [];
      const cards = [];

      for (const item of hanziSeen.values()) {
        const allIds = studied.filter(v => v.hanzi === item.v.hanzi).map(v => v.id);
        const base = { ...item.v, _drillType: 'writing', _allIds: allIds };

        // ── 1. Animate — always included ──────────────────────────────────────
        cards.push({ ...base, _writingSubtype: 'animate' });

        // ── 2. charPick — meaning/pinyin → tap correct hanzi ─────────────────
        {
          const hsk = item.v.hsk || 1;
          const distractors = [];
          // Prefer visually confusable chars
          if (drillData?.confusableMap) {
            for (const ch of item.v.hanzi) {
              const confSet = drillData.confusableMap.get(ch);
              if (confSet) {
                for (const cf of confSet) {
                  const match = studied.find(v => v.hanzi === cf);
                  if (match && match.id !== item.v.id && !distractors.some(d => d.id === match.id)) distractors.push(match);
                  if (distractors.length >= 3) break;
                }
              }
              if (distractors.length >= 3) break;
            }
          }
          // Fill remainder with same-length same-HSK studied words
          if (distractors.length < 3) {
            const fill = studied
              .filter(v => v.id !== item.v.id && v.hanzi.length === item.v.hanzi.length && Math.abs((v.hsk || 1) - hsk) <= 1 && !distractors.some(d => d.id === v.id))
              .sort(() => Math.random() - 0.5);
            for (const p of fill) { distractors.push(p); if (distractors.length >= 3) break; }
          }
          if (distractors.length >= 3) {
            cards.push({ ...base, _writingSubtype: 'charPick', _distractors: distractors.slice(0, 3) });
          }
        }

        // ── 3. radicalSpot — hanzi shown → pick its radical component ─────────
        if (drillData?.getRadicalsForChar && drillData?.radicalDefs) {
          const radNames = drillData.getRadicalsForChar(item.v.hanzi[0]);
          if (radNames?.length > 0) {
            const targetName = radNames[Math.floor(Math.random() * radNames.length)];
            const targetDef = drillData.radicalDefs[targetName];
            if (targetDef) {
              const wrongOpts = allRadNames
                .filter(n => !radNames.includes(n))
                .map(n => drillData.radicalDefs[n])
                .filter(r => r && (r.form || r.hz))
                .sort(() => Math.random() - 0.5)
                .slice(0, 3)
                .map(r => ({ ...r, _isCorrect: false }));
              if (wrongOpts.length >= 3) {
                const radicalOptions = [{ ...targetDef, _isCorrect: true }, ...wrongOpts].sort(() => Math.random() - 0.5);
                cards.push({ ...base, _writingSubtype: 'radicalSpot', _radicalOptions: radicalOptions });
              }
            }
          }
        }

        // ── 4. componentBuild — tap shuffled tiles to assemble the word ───────
        {
          let components = null;
          // Multi-char words → constituent characters from WORD_BREAKDOWN
          if (item.v.hanzi.length > 1 && drillData?.wordBreakdown?.[item.v.hanzi]) {
            const wb = drillData.wordBreakdown[item.v.hanzi];
            if (wb.length >= 2) components = wb.map(c => ({ char: c.char, meaning: c.meaning }));
          }
          // Single chars → radical components (need ≥2)
          if (!components && item.v.hanzi.length === 1 && drillData?.getRadicalsForChar && drillData?.radicalDefs) {
            const rn = drillData.getRadicalsForChar(item.v.hanzi[0]);
            if (rn?.length >= 2) {
              const comps = rn.map(n => drillData.radicalDefs[n]).filter(r => r && (r.form || r.hz)).map(r => ({ char: r.form || r.hz, meaning: r.meaning }));
              if (comps.length >= 2) components = comps;
            }
          }
          if (components) {
            const correctSet = new Set(components.map(c => c.char));
            // Build 2 decoys from radicals or studied single-char vocab
            const decoys = [];
            for (const rk of allRadNames.sort(() => Math.random() - 0.5)) {
              const rd = drillData.radicalDefs[rk];
              const ch = rd?.form || rd?.hz;
              if (ch && !correctSet.has(ch) && !decoys.some(d => d.char === ch)) { decoys.push({ char: ch, meaning: rd.meaning, _isCorrect: false }); }
              if (decoys.length >= 2) break;
            }
            if (decoys.length < 2) {
              for (const sc of studied.filter(v => v.hanzi.length === 1 && !correctSet.has(v.hanzi)).sort(() => Math.random() - 0.5)) {
                decoys.push({ char: sc.hanzi, meaning: sc.english?.split(/[,;]/)[0] || '', _isCorrect: false });
                if (decoys.length >= 2) break;
              }
            }
            const componentOptions = [...components.map(c => ({ ...c, _isCorrect: true })), ...decoys].sort(() => Math.random() - 0.5);
            cards.push({ ...base, _writingSubtype: 'componentBuild', _components: components, _componentOptions: componentOptions });
          }
        }
      }

      // Shuffle and cap
      const finalCards = cards.sort(() => Math.random() - 0.5).slice(0, cap);
      return { skill: 'writing', mode: 'writing', cards: finalCards };
    }

    case 'phonetics': {
      if (!drillData?.phoneticsUnlocked) return null;
      if (!drillData?.tonePairs?.length && !drillData?.soundConfusionPairs?.length) return null;
      const phonCards = [];
      if (drillData.tonePairs?.length) {
        const shuffled = [...drillData.tonePairs].sort(() => Math.random() - 0.5);
        for (const pair of shuffled) {
          if (phonCards.length >= Math.floor(cap / 2)) break;
          const words = [...pair.words].sort(() => Math.random() - 0.5);
          const [wordA, wordB] = words;
          const targetId = Math.random() < 0.5 ? 'wordA' : 'wordB';
          phonCards.push({
            id: wordA.id, hanzi: wordA.hanzi, english: wordA.english, pinyin: wordA.pinyin,
            hsk: wordA.hsk || 0, _drillType: 'phonetics',
            _phonCard: { type: 'toneDiscrim', wordA, wordB, targetId, typeLabel: `${wordA.hanzi} (${wordA.pinyin}) vs ${wordB.hanzi} (${wordB.pinyin})` },
            _secondaryId: wordB.id,
          });
        }
      }
      if (drillData.soundConfusionPairs?.length) {
        const shuffled = [...drillData.soundConfusionPairs].sort(() => Math.random() - 0.5);
        for (const pair of shuffled) {
          if (phonCards.length >= cap) break;
          const { wordA, wordB, typeLabel, tip } = pair;
          const targetId = Math.random() < 0.5 ? 'wordA' : 'wordB';
          phonCards.push({
            id: wordA.id, hanzi: wordA.hanzi, english: wordA.english, pinyin: wordA.pinyin,
            hsk: wordA.hsk || 0, _drillType: 'phonetics',
            _phonCard: { type: 'soundConfusion', wordA, wordB, targetId, typeLabel, tip },
            _secondaryId: wordB.id,
          });
        }
      }
      if (drillData.sandhiUnlocked && drillData.sandhiPairs?.length > 0) {
        const pair = drillData.sandhiPairs[Math.floor(Math.random() * drillData.sandhiPairs.length)];
        phonCards.push({ id: pair.id, hanzi: pair.hanzi, english: pair.english, pinyin: pair.writtenPinyin, hsk: 0, _drillType: 'phonetics', _phonCard: pair });
      }
      if (drillData.sandhiUnlocked && drillData.sandhiRules?.length > 0) {
        const rule = drillData.sandhiRules[Math.floor(Math.random() * drillData.sandhiRules.length)];
        phonCards.push({ id: rule.id, hanzi: rule.combinedHanzi, english: rule.contextEnglish, pinyin: rule.writtenPinyin, hsk: 0, _drillType: 'phonetics', _phonCard: rule });
      }
      if (phonCards.length === 0) return null;
      return { skill: 'phonetics', mode: 'phonetics', cards: phonCards };
    }

    case 'production': {
      const pool = studied
        .filter(v => !coreIds.has(v.id))
        .map(v => {
          const card = getSkillCard(srsMap[v.id], 'production');
          return { v, overdueDays: (now - (card.nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'production' ? 1 : 0 };
        })
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      return { skill: 'production', mode: 'activeRecall', cards: pool.map(s => s.v).sort(() => Math.random() - 0.5) };
    }

    case 'cloze': {
      if (!drillData?.exampleSentences) return null;
      const { exampleSentences } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && exampleSentences[v.id]?.some(s => s.zh.includes(v.hanzi) && s.zh.length >= 4))
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'recall').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'recall' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      const cards = pool.map(s => {
        const sents = exampleSentences[s.v.id].filter(st => st.zh.includes(s.v.hanzi) && st.zh.length >= 4);
        const sorted = [...sents].sort((a, b) => {
          const aCount = a.zh.split(s.v.hanzi).length - 1;
          const bCount = b.zh.split(s.v.hanzi).length - 1;
          if (aCount === 1 && bCount !== 1) return -1;
          if (bCount === 1 && aCount !== 1) return 1;
          return a.zh.length - b.zh.length;
        });
        return { ...s.v, _drillType: 'cloze', _sentence: sorted[0] };
      });
      return { skill: 'recall', mode: 'cloze', cards };
    }

    case 'charMeaning': {
      if (!drillData?.wordBreakdown) return null;
      const { wordBreakdown } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && v.hanzi.length >= 2 && wordBreakdown[v.hanzi]?.length >= 2)
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'recognition').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'recognition' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      const cards = pool.map(s => {
        const bd = wordBreakdown[s.v.hanzi];
        const targetIdx = Math.floor(Math.random() * bd.length);
        return { ...s.v, _drillType: 'charMeaning', _breakdown: bd, _targetChar: bd[targetIdx], _targetIdx: targetIdx };
      });
      return { skill: 'recognition', mode: 'charMeaning', cards };
    }

    case 'antonym': {
      if (!drillData?.antonymMap || !drillData?.vocabById) return null;
      const { antonymMap, vocabById } = drillData;
      const pool = studied
        .filter(v => !coreIds.has(v.id) && antonymMap.has(v.id) && antonymMap.get(v.id).some(id => srsMap[id]?.lastSeen > 0))
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'recognition').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'recognition' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      const cards = pool.map(s => {
        const antIds = antonymMap.get(s.v.id);
        const studiedAnt = antIds.map(id => vocabById[id]).find(a => a && srsMap[a.id]?.lastSeen > 0);
        return { ...s.v, _drillType: 'antonym', _antonymVocab: studiedAnt || vocabById[antIds[0]] };
      });
      return { skill: 'recognition', mode: 'antonym', cards };
    }

    case 'synonym': {
      // Synonym drill: short ↔ long form pairs (the "Mutant" vocabulary concept).
      // Generates cards in both directions: Long→Short and Short→Long.
      // Requires both forms to be studied (in srsMap).
      if (!drillData?.synonymMap || !drillData?.vocabById) return null;
      const { synonymMap, vocabById } = drillData;
      const cards = [];
      const seenPairs = new Set(); // avoid duplicating the same pair in both directions
      const eligible = studied.filter(v =>
        !coreIds.has(v.id) &&
        synonymMap.has(v.id) &&
        synonymMap.get(v.id).some(id => srsMap[id]?.lastSeen > 0)
      );
      // Sort by how overdue recognition is
      eligible.sort((a, b) => {
        const aOverdue = (now - (getSkillCard(srsMap[a.id], 'recognition').nextReview || 0)) / 86400000;
        const bOverdue = (now - (getSkillCard(srsMap[b.id], 'recognition').nextReview || 0)) / 86400000;
        return bOverdue - aOverdue;
      });
      for (const v of eligible) {
        if (cards.length >= cap) break;
        const synIds = synonymMap.get(v.id);
        const synVocab = synIds.map(id => vocabById[id]).find(s => s && srsMap[s.id]?.lastSeen > 0);
        if (!synVocab) continue;
        const pairKey = [v.id, synVocab.id].sort().join('|');
        if (seenPairs.has(pairKey)) continue;
        seenPairs.add(pairKey);
        // Determine which is short and which is long
        const isLong = v.hanzi.length > synVocab.hanzi.length;
        const longV  = isLong ? v : synVocab;
        const shortV = isLong ? synVocab : v;
        // Long→Short: show long form, answer short (easier — short is contained in long)
        if (!coreIds.has(longV.id)) {
          cards.push({ ...longV, _drillType: 'synonym', _synonymDir: 'longToShort', _synonymVocab: shortV });
        }
        // Short→Long: show short form, answer long (harder)
        if (cards.length < cap && !coreIds.has(shortV.id)) {
          cards.push({ ...shortV, _drillType: 'synonym', _synonymDir: 'shortToLong', _synonymVocab: longV });
        }
      }
      if (cards.length === 0) return null;
      return { skill: 'recognition', mode: 'synonym', cards };
    }

    case 'measureWord': {
      if (!drillData?.nounMW || !drillData?.mwDefs) return null;
      const { nounMW, mwDefs } = drillData;
      const pool = studied
        .filter(v => {
          if (coreIds.has(v.id)) return false;
          const mwKeys = nounMW[v.hanzi];
          if (!mwKeys?.length) return false;
          if (mwKeys[0] === 'ge' && Math.random() > 0.1) return false;
          return true;
        })
        .map(v => ({ v, overdueDays: (now - (getSkillCard(srsMap[v.id], 'recognition').nextReview || 0)) / 86400000, weakSkillBonus: getWeakestSkill(v.id, srsMap) === 'recognition' ? 1 : 0 }))
        .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.overdueDays - a.overdueDays))
        .slice(0, cap);
      if (pool.length === 0) return null;
      return { skill: 'recognition', mode: 'measureWord', cards: pool.map(s => ({ ...s.v, _drillType: 'measureWord', _mwAnswer: mwDefs[nounMW[s.v.hanzi][0]] })) };
    }

    case 'context': {
      if (!drillData?.exampleSentences || !drillData?.vocabById) return null;
      const { exampleSentences } = drillData;
      const hanziToVocabs = new Map();
      allVocab.forEach(v => { if (!hanziToVocabs.has(v.hanzi)) hanziToVocabs.set(v.hanzi, []); hanziToVocabs.get(v.hanzi).push(v); });
      const pool = studied
        .filter(v => {
          if (coreIds.has(v.id)) return false;
          const entry = srsMap[v.id];
          if (!isMultiEntry(entry)) return false;
          if ((getSkillCard(entry, 'recognition').repetitions || 0) < 3) return false;
          if (entry.context.contextHits >= 3) return false;
          return (exampleSentences[v.id] || []).some(s => s.zh.includes(v.hanzi) && s.zh.length <= 14);
        })
        .map(v => {
          const entry = srsMap[v.id];
          return { v, score: getSkillCard(entry, 'recognition').repetitions - (entry.context.contextHits || 0) * 2 };
        })
        .sort((a, b) => b.score - a.score);
      const cards = [];
      for (const { v } of pool) {
        if (cards.length >= cap) break;
        const sents = (exampleSentences[v.id] || []).filter(s => s.zh.includes(v.hanzi) && s.zh.length <= 14);
        if (!sents.length) continue;
        const sentence = sents.sort((a, b) => a.zh.length - b.zh.length)[0];
        const correctMeaning = v.english;
        const siblings = (hanziToVocabs.get(v.hanzi) || []).filter(s => s.id !== v.id && s.english !== correctMeaning);
        const distractorPool = siblings.length >= 1
          ? siblings.map(s => s.english)
          : allVocab.filter(x => x.id !== v.id && x.english !== correctMeaning).sort(() => Math.random() - 0.5).slice(0, 8).map(x => x.english);
        const distractors = [...new Set(distractorPool)].slice(0, 2);
        if (distractors.length < 2) continue;
        cards.push({ ...v, _drillType: 'context', _sentence: sentence, _correctMeaning: correctMeaning, _choices: [correctMeaning, ...distractors].sort(() => Math.random() - 0.5) });
      }
      if (cards.length === 0) return null;
      return { skill: 'recognition', mode: 'context', cards };
    }

    case 'collocation': {
      if (!drillData?.collocationPairs || !drillData?.vocabById) return null;
      const { collocationPairs } = drillData;
      const hanziToVocab = new Map();
      for (const v of studied) { if (!hanziToVocab.has(v.hanzi)) hanziToVocab.set(v.hanzi, v); }
      const eligible = [];
      for (const pair of collocationPairs) {
        const correctVocab = hanziToVocab.get(pair.correctHanzi);
        const foilVocab = hanziToVocab.get(pair.foilHanzi);
        if (!correctVocab || !foilVocab) continue;
        if ((getSkillCard(srsMap[correctVocab.id], 'recognition').repetitions || 0) < 2) continue;
        if ((getSkillCard(srsMap[foilVocab.id], 'recognition').repetitions || 0) < 2) continue;
        eligible.push({ pair, correctVocab, foilVocab });
      }
      const cards = [];
      for (const { pair, correctVocab, foilVocab } of eligible.sort(() => Math.random() - 0.5)) {
        if (cards.length >= cap) break;
        if (coreIds.has(correctVocab.id)) continue;
        const options = [{ hanzi: pair.correctHanzi, english: correctVocab.english }, { hanzi: pair.foilHanzi, english: foilVocab.english }].sort(() => Math.random() - 0.5);
        cards.push({ ...correctVocab, _drillType: 'collocation', _sentence: { zh: pair.sentence.replace('\uff3f\uff3f', pair.correctHanzi), py: pair.pinyin, en: pair.english }, _blankSentence: pair.sentence, _correctHanzi: pair.correctHanzi, _correctMeaning: correctVocab.english, _note: pair.note, _options: options });
      }
      if (cards.length === 0) return null;
      return { skill: 'recall', mode: 'collocation', cards };
    }

    case 'charDisc': {
      if (!drillData?.confusableMap) return null;
      const { confusableMap } = drillData;
      const hanziToFirstVocab = new Map();
      allVocab.forEach(v => { if (!hanziToFirstVocab.has(v.hanzi)) hanziToFirstVocab.set(v.hanzi, v); });
      const pool = studied
        .filter(v => !coreIds.has(v.id) && confusableMap.get(v.hanzi)?.size > 0)
        .map(v => {
          const entry = srsMap[v.id];
          const overdueDays = (now - (getSkillCard(entry, 'recognition').nextReview || 0)) / 86400000;
          const confusedBonus = (isMultiEntry(entry) && Object.values(entry.confusedWith || {}).some(c => c >= 1)) ? 4 : 0;
          const weakSkillBonus = getWeakestSkill(v.id, srsMap) === 'recognition' ? 1 : 0;
          return { v, score: overdueDays + confusedBonus + weakSkillBonus };
        })
        .sort((a, b) => b.score - a.score);
      const cards = [];
      for (const { v } of pool) {
        if (cards.length >= cap) break;
        const confSet = confusableMap.get(v.hanzi);
        if (!confSet?.size) continue;
        const foilChars = [...confSet];
        const inVocabFoils = foilChars.filter(fc => hanziToFirstVocab.has(fc));
        const foilChar = inVocabFoils.length > 0 ? inVocabFoils[Math.floor(Math.random() * inVocabFoils.length)] : foilChars[Math.floor(Math.random() * foilChars.length)];
        cards.push({ ...v, _drillType: 'charDisc', _foilChar: foilChar, _foilVocab: hanziToFirstVocab.get(foilChar) || null, _targetOnLeft: Math.random() < 0.5 });
      }
      if (cards.length === 0) return null;
      return { skill: 'recognition', mode: 'charDisc', cards };
    }

    case 'radicalQuiz': {
      if (!drillData?.radicalDefs || !drillData?.getRadicalsForChar) return null;
      const { radicalDefs, getRadicalsForChar: getRadicals } = drillData;
      const radicalVocab = new Map();
      studied.forEach(v => { getRadicals(v.hanzi).forEach(k => { if (!radicalVocab.has(k)) radicalVocab.set(k, []); radicalVocab.get(k).push(v); }); });
      const eligible = [...radicalVocab.entries()].filter(([k, vList]) => vList.length >= 3 && radicalDefs[k]).sort(() => Math.random() - 0.5);
      const cards = [];
      for (const [radKey, vocabList] of eligible.slice(0, cap)) {
        const def = radicalDefs[radKey];
        const rep = vocabList.filter(v => !coreIds.has(v.id)).sort((a, b) => (getSkillCard(srsMap[a.id], 'recognition').nextReview || 0) - (getSkillCard(srsMap[b.id], 'recognition').nextReview || 0))[0];
        if (rep) cards.push({ ...rep, _drillType: 'radicalQuiz', _radicalKey: radKey, _radicalDef: def, _studiedWithRadical: vocabList.slice().sort((a, b) => (a.hsk || 0) - (b.hsk || 0)) });
      }
      if (cards.length === 0) return null;
      return { skill: 'recognition', mode: 'radicalQuiz', cards };
    }

    case 'wordFamily': {
      if (!drillData?.familyDefs || !drillData?.vocabById) return null;
      const { familyDefs, vocabById } = drillData;

      // Build a map: family id → { fam, studiedMembers[] }
      const eligibleFamilies = [];
      for (const fam of familyDefs) {
        const studiedMembers = fam.members
          .map(id => vocabById[id])
          .filter(v => v && srsMap[v.id]?.lastSeen > 0);
        if (studiedMembers.length >= 3) {
          eligibleFamilies.push({ fam, studiedMembers });
        }
      }
      if (eligibleFamilies.length === 0) return null;

      // Shuffle and cap
      const selected = eligibleFamilies.sort(() => Math.random() - 0.5).slice(0, cap);
      const cards = [];

      for (const { fam, studiedMembers } of selected) {
        // Pick up to 4 family members, most overdue recognition first
        const sortedMembers = [...studiedMembers].sort((a, b) => {
          const ao = (now - (getSkillCard(srsMap[a.id], 'recognition').nextReview || 0)) / 86400000;
          const bo = (now - (getSkillCard(srsMap[b.id], 'recognition').nextReview || 0)) / 86400000;
          return bo - ao;
        });
        const familyMembers = sortedMembers.slice(0, 4);
        const familyMemberIds = new Set(fam.members); // use full member list to exclude

        // Build intruder pool: studied words NOT in this family
        // Prefer words sharing a character with a family member (harder distractors)
        const familyChars = new Set(familyMembers.flatMap(v => v.hanzi.split('')));
        const nonFamily = studied.filter(v => !familyMemberIds.has(v.id) && !coreIds.has(v.id));
        const withShared    = nonFamily.filter(v => v.hanzi.split('').some(c => familyChars.has(c)));
        const withoutShared = nonFamily.filter(v => !v.hanzi.split('').some(c => familyChars.has(c)));
        const intruderPool  = [
          ...withShared.sort(() => Math.random() - 0.5),
          ...withoutShared.sort(() => Math.random() - 0.5),
        ];
        const intruderCount = familyMembers.length >= 4 ? 3 : 2;
        const intruders = intruderPool.slice(0, intruderCount);
        if (intruders.length < 2) continue;

        const allItems = [...familyMembers, ...intruders].sort(() => Math.random() - 0.5);
        const anchor   = familyMembers[0]; // anchor for SRS — most overdue recognition word

        cards.push({
          ...anchor,
          _drillType:     'wordFamily',
          _familyDef:     fam,
          _familyMembers: familyMembers,
          _intruders:     intruders,
          _allItems:      allItems,
        });
      }
      if (cards.length === 0) return null;
      return { skill: 'recognition', mode: 'wordFamily', cards };
    }

    default:
      return null;
  }
};

// Smart card selection for Visions: 3 core SRS drills + 1-2 bonus drills targeting
// the skills with the most overdue cards. Caps sessions at 4-5 drill types to reduce
// cognitive load vs the previous 14-type grab-bag approach.
// Optional drillData: { nounMW, mwDefs, antonymMap, vocabById, ... } for bonus types.
export const selectVisionsCardsMulti = (allVocab, srsMap, count = 45, preferredSkill = null, drillData = null) => {
  const now = Date.now();
  const { studied } = _getSrsIndex(allVocab, srsMap);
  if (studied.length === 0) return { cards: [], recommendedMode: 'activeRecall', skillBreakdown: { recall: 0, recognition: 0, listening: 0 } };

  // Per-skill urgency: overdue time + mastery weakness + jitter
  const skillUrgency = (entry, skill) => {
    const card = getSkillCard(entry, skill);
    return (now - (card.nextReview || 0)) / 86400000 + (1 / (card.easeFactor || 2.5)) + Math.random() * 0.5;
  };

  // ── 1. Core batches: activeRecall → recognition → listening ──
  const coreDefs = [
    { skill: 'recall',      mode: 'activeRecall', cap: Math.min(CORE_RECALL_CAP,      count) },
    { skill: 'recognition', mode: 'recognition',  cap: Math.min(CORE_RECOGNITION_CAP, count) },
    { skill: 'listening',   mode: 'listening',    cap: Math.min(CORE_LISTENING_CAP,   count) },
  ];

  const batches = [];
  const coreIds = new Set();

  for (const { skill, mode, cap } of coreDefs) {
    if (cap <= 0) continue;
    const cards = studied
      .map(v => ({
        v,
        score: skillUrgency(srsMap[v.id], skill),
        // Boost words whose weakest skill maps to this drill type so they surface first
        weakSkillBonus: getWeakestSkill(v.id, srsMap) === skill ? 1 : 0,
      }))
      .sort((a, b) => (b.weakSkillBonus - a.weakSkillBonus) || (b.score - a.score))
      .slice(0, cap)
      .map(s => s.v)
      .sort(() => Math.random() - 0.5);
    cards.forEach(v => coreIds.add(v.id));
    if (cards.length > 0) batches.push({ skill, mode, cards });
  }

  // ── 2. Rank bonus drill types by total overdue score for that skill ──
  // More total overdue days → higher urgency → selected first as bonus.
  // This targets the specific skill where cards are most urgently needed,
  // not just a vague aggregate weakness.
  const overdueScore = (skill) => studied.reduce((sum, v) => {
    const card = srsMap[v.id]?.[skill];
    if (!card) return sum;
    if (card.nextReview === 0) return sum + 1; // never practiced counts as slightly overdue
    return sum + Math.max(0, (now - card.nextReview) / 86400000);
  }, 0);

  const bonusCandidates = [
    { type: 'writing',    score: overdueScore('writing') },
    { type: 'phonetics',  score: overdueScore('phonetics') },
    { type: 'production', score: overdueScore('production') },
  ];

  if (drillData) {
    // Data-driven types inherit the overdue score of their primary associated skill
    const recallScore = overdueScore('recall');
    const recScore    = overdueScore('recognition');
    if (drillData.exampleSentences)                            bonusCandidates.push({ type: 'cloze',       score: recallScore });
    if (drillData.wordBreakdown)                               bonusCandidates.push({ type: 'charMeaning', score: recScore });
    if (drillData.antonymMap && drillData.vocabById)           bonusCandidates.push({ type: 'antonym',     score: recScore });
    if (drillData.synonymMap && drillData.vocabById)           bonusCandidates.push({ type: 'synonym',     score: recScore });
    if (drillData.nounMW && drillData.mwDefs)                  bonusCandidates.push({ type: 'measureWord', score: recScore });
    if (drillData.exampleSentences && drillData.vocabById)     bonusCandidates.push({ type: 'context',     score: recScore });
    if (drillData.collocationPairs && drillData.vocabById)     bonusCandidates.push({ type: 'collocation', score: recallScore });
    if (drillData.confusableMap)                               bonusCandidates.push({ type: 'charDisc',    score: recScore });
    if (drillData.radicalDefs && drillData.getRadicalsForChar) bonusCandidates.push({ type: 'radicalQuiz', score: recScore });
    if (drillData.familyDefs && drillData.vocabById)           bonusCandidates.push({ type: 'wordFamily',  score: recScore });
  }

  bonusCandidates.sort((a, b) => b.score - a.score); // highest overdue score first

  // ── 3. Build up to 2 bonus batches from the top-ranked candidates ──
  let bonusCount = 0;
  for (const { type } of bonusCandidates) {
    if (bonusCount >= 2) break;
    const cap = bonusCount === 0 ? BONUS_PRIMARY_CAP : BONUS_SECONDARY_CAP;
    // Relax minimum only when there are no core batches (e.g. count=0 in tests)
    const minEligible = (batches.length === 0 && bonusCount === 0) ? 1 : MIN_BONUS_ELIGIBLE;
    const batch = buildBonusBatch(type, studied, srsMap, coreIds, now, drillData, allVocab, cap);
    if (batch && batch.cards.length >= minEligible) {
      batch.cards.forEach(c => coreIds.add(c.id));
      batches.push(batch);
      bonusCount++;
    }
  }

  // ── 4. Assemble result ──
  const allCards = [];
  for (const b of batches) allCards.push(...b.cards);

  const skillBreakdown = { recall: 0, recognition: 0, listening: 0 };
  batches.forEach(b => { if (b.skill in skillBreakdown) skillBreakdown[b.skill] += b.cards.length; });

  return {
    cards: allCards,
    batches,
    recommendedMode: 'activeRecall',
    skillBreakdown,
  };
};

// ============================================================
// FOCUSED SKILL SESSION — builds drills exclusively for one skill
// ============================================================
// Used by the skill-tap path on the home radar. Unlike selectVisionsCardsMulti
// which generates a broad mix, this targets a single skill and fills the
// session with the most relevant drill types for that skill only.
//
// Skill → drill types:
//   recall      → activeRecall + cloze
//   recognition → recognition + charMeaning, antonym, measureWord,
//                 charDisc, radicalQuiz, context (recognition-adjacent)
//   listening   → listening
//   phonetics   → phonetics (tone discrimination, sound confusion, sandhi)
//   writing     → writing (stroke-order practice, complexity-sorted)
// ============================================================

export const selectFocusedSession = (skill, allVocab, srsMap, count = 45, drillData = null) => {
  const now = Date.now();
  const { studied } = _getSrsIndex(allVocab, srsMap);
  if (studied.length === 0) return { batches: [] };

  const urgency = (entry, s) => {
    const card = getSkillCard(entry, s);
    return (now - (card.nextReview || 0)) / 86400000
      + (1 / (card.easeFactor || 2.5))
      + Math.random() * 0.3;
  };

  const corePool = (s, mode, cap) => {
    const cards = studied
      .map(v => ({
        v,
        score: urgency(srsMap[v.id], s),
        weakBonus: getWeakestSkill(v.id, srsMap) === s ? 1 : 0,
      }))
      .sort((a, b) => (b.weakBonus - a.weakBonus) || (b.score - a.score))
      .slice(0, cap)
      .map(x => x.v)
      .sort(() => Math.random() - 0.5);
    return cards.length > 0 ? { skill: s, mode, cards } : null;
  };

  const batches = [];
  const usedIds = new Set();

  const addBonus = (type, cap, minCards = 3) => {
    const b = buildBonusBatch(type, studied, srsMap, usedIds, now, drillData, allVocab, cap);
    if (b && b.cards.length >= minCards) {
      b.cards.forEach(c => usedIds.add(c.id));
      batches.push(b);
      return true;
    }
    return false;
  };

  switch (skill) {
    case 'recall': {
      const primary = corePool('recall', 'activeRecall', Math.floor(count * 0.7));
      if (primary) { batches.push(primary); primary.cards.forEach(v => usedIds.add(v.id)); }
      if (drillData?.exampleSentences) addBonus('cloze', Math.floor(count * 0.3));
      break;
    }
    case 'recognition': {
      const primary = corePool('recognition', 'recognition', Math.floor(count * 0.5));
      if (primary) { batches.push(primary); primary.cards.forEach(v => usedIds.add(v.id)); }
      // Fill remaining slots with recognition-adjacent drills, ordered by urgency
      const recTypes = ['charMeaning', 'antonym', 'synonym', 'measureWord', 'charDisc', 'radicalQuiz', 'context'];
      let added = 0;
      for (const type of recTypes) {
        if (added >= 2) break;
        if (addBonus(type, Math.floor(count * 0.25))) added++;
      }
      break;
    }
    case 'listening': {
      const primary = corePool('listening', 'listening', count);
      if (primary) batches.push(primary);
      break;
    }
    case 'phonetics': {
      addBonus('phonetics', count, 1);
      break;
    }
    case 'writing': {
      addBonus('writing', count, 1);
      break;
    }
    default:
      break;
  }

  return { batches };
};

// ============================================================
// DAILY QUEUE BUILDER — Due reviews + new word intake
// ============================================================
// Replaces the arbitrary-count Smart Mix for daily sessions.
// Returns batches in the same format as selectVisionsCardsMulti so existing
// rendering / session-plan logic works without changes.
//
// Drill assignment by SRS interval:
//   0–1 day  → activeRecall or listening  (intro / recent)
//   2–7 days → recognition, listening, or activeRecall  (building)
//   7+ days  → activeRecall or production  (harder recall)
//
// Avoids repeating the same mode as lastDrillType stored on the entry.

export const buildDailyQueue = (allVocab, srsMap, newWordsPerDay = 5) => {
  const now = Date.now();
  const CORE_SKILLS = ['recall', 'recognition', 'listening', 'production'];

  const assignMode = (interval, lastDrillType) => {
    let pool;
    if (interval <= 1) {
      pool = ['activeRecall', 'listening'];
    } else if (interval <= 7) {
      pool = ['recognition', 'listening', 'activeRecall'];
    } else {
      pool = ['activeRecall', 'production'];
    }
    const filtered = pool.filter(m => m !== lastDrillType);
    const candidates = filtered.length > 0 ? filtered : pool;
    return candidates[Math.floor(Math.random() * candidates.length)];
  };

  // --- 1. Due cards: nextReview <= now for any core skill ---
  const seenIds = new Set();
  const dueItems = [];

  for (const vocab of allVocab) {
    const entry = srsMap[vocab.id];
    if (!entry || !isMultiEntry(entry) || !entry.lastSeen || entry.lastSeen === 0) continue;
    let bestSkill = null;
    let bestOverdue = -Infinity;
    for (const skill of CORE_SKILLS) {
      const c = entry[skill];
      if (!c || !c.lastSeen || c.lastSeen === 0) continue;
      if (!c.nextReview || c.nextReview === 0) continue;
      if (c.nextReview <= now) {
        const od = now - c.nextReview;
        if (od > bestOverdue) { bestOverdue = od; bestSkill = skill; }
      }
    }
    if (bestSkill && !seenIds.has(vocab.id)) {
      dueItems.push({
        vocab,
        skill: bestSkill,
        interval: entry[bestSkill].interval || 0,
        overdue: bestOverdue,
        lastDrillType: entry.lastDrillType || null,
      });
      seenIds.add(vocab.id);
    }
  }
  dueItems.sort((a, b) => b.overdue - a.overdue); // most overdue first

  // --- 2. New words: up to newWordsPerDay minus today's already-introduced count ---
  const today = new Date().toDateString();
  let dailyNewRecord = { date: '', count: 0 };
  try {
    const raw = localStorage.getItem('hanzi_daily_new');
    if (raw) { const p = JSON.parse(raw); if (p.date === today) dailyNewRecord = p; }
  } catch {}
  const newWordsRemaining = Math.max(0, newWordsPerDay - dailyNewRecord.count);

  const newItems = [];
  if (newWordsRemaining > 0) {
    for (const vocab of allVocab) {
      if (newItems.length >= newWordsRemaining) break;
      if (seenIds.has(vocab.id)) continue;
      const entry = srsMap[vocab.id];
      if (entry && entry.lastSeen > 0) continue;
      newItems.push({ vocab, skill: 'recall', interval: 0, overdue: 0, lastDrillType: null, isNew: true });
      seenIds.add(vocab.id);
    }
  }

  // --- 3. Assign modes, group into batches ---
  const BATCH_ORDER = ['activeRecall', 'recognition', 'listening', 'production'];
  const batchMap = {};
  for (const m of BATCH_ORDER) batchMap[m] = [];

  for (const item of dueItems) {
    const mode = assignMode(item.interval, item.lastDrillType);
    batchMap[mode].push({ ...item.vocab, _skill: item.skill });
  }
  for (const item of newItems) {
    const mode = assignMode(0, item.lastDrillType);
    batchMap[mode].push({ ...item.vocab, _skill: item.skill, _isNew: true });
  }

  const batches = [];
  for (const mode of BATCH_ORDER) {
    const cards = batchMap[mode];
    if (cards.length === 0) continue;
    const skill = mode === 'production' ? 'production'
      : mode === 'listening'    ? 'listening'
      : mode === 'recognition'  ? 'recognition'
      : 'recall';
    batches.push({ skill, mode, cards });
  }

  return { batches, dueCount: dueItems.length, newCount: newItems.length };
};

// Call after a session to persist new-word intake count for today.
export const recordDailyNewWords = (count) => {
  if (count <= 0) return;
  const today = new Date().toDateString();
  try {
    let rec = { date: today, count: 0 };
    const raw = localStorage.getItem('hanzi_daily_new');
    if (raw) { const p = JSON.parse(raw); if (p.date === today) rec = p; }
    rec.count += count;
    localStorage.setItem('hanzi_daily_new', JSON.stringify(rec));
  } catch {}
};

// ============================================================
// FREE PRACTICE SESSION — uncapped, random order, no SRS urgency
// ============================================================
// Used when user taps a skill vertex. Cards are randomly ordered
// (no urgency scoring) and the cap is high — user trains until
// they quit. Does NOT count toward daily minutes goal.
// ============================================================
export const selectFreePractice = (skill, allVocab, srsMap, count = 100) => {
  const { studied } = _getSrsIndex(allVocab, srsMap);
  if (studied.length === 0) return { batches: [] };
  const shuffled = [...studied].sort(() => Math.random() - 0.5).slice(0, count);
  const mode = skill === 'recall' ? 'activeRecall' : skill === 'listening' ? 'listening' : 'recognition';
  return { batches: [{ skill, mode, cards: shuffled }] };
};

// ============================================================
// MEMORY MOMENT — "You learned X N days ago. You still know it."
// ============================================================
// Returns a special non-drill card for 1-in-20 sessions. Picks
// a genuinely mastered word that was last seen 30+ days ago.
// ============================================================
export const findMemoryMomentCard = (allVocab, srsMap) => {
  const now = Date.now();
  const OLD_ENOUGH_MS = 30 * 86400000; // 30+ days since last seen
  const candidates = allVocab.filter(v => {
    const e = srsMap[v.id];
    if (!e || e.lastSeen <= 0) return false;
    if (now - e.lastSeen < OLD_ENOUGH_MS) return false;
    const rec = e.recognition;
    return rec && (rec.repetitions || 0) >= 3; // genuinely learned
  });
  if (candidates.length === 0) return null;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  const daysSince = Math.floor((now - srsMap[pick.id].lastSeen) / 86400000);
  return { ...pick, _drillType: 'memoryMoment', _daysSince: daysSince };
};

// ============================================================
// VARIETY ENFORCEMENT — no same drill type more than N in a row
// ============================================================
export const enforceVariety = (cards, maxInRow = 3) => {
  if (cards.length <= maxInRow) return cards;
  const result = [...cards];
  const typeOf = c => c._drillType || 'standard';
  for (let i = maxInRow; i < result.length; i++) {
    const currentType = typeOf(result[i]);
    const prevSame = result.slice(i - maxInRow, i).every(c => typeOf(c) === currentType);
    if (prevSame) {
      for (let j = i + 1; j < result.length; j++) {
        if (typeOf(result[j]) !== currentType) {
          [result[i], result[j]] = [result[j], result[i]];
          break;
        }
      }
    }
  }
  return result;
};

// Cross-word relationship bonus: nudge related words' review schedule 10% earlier
export const applyCrossWordBonus = (srsMap, vocabId, quality, antonymMap, synonymMap, familyMap) => {
  if (quality < 3) return srsMap; // only on successful review

  const bonusIds = new Set();
  (antonymMap?.get(vocabId) || []).forEach(id => bonusIds.add(id));
  (synonymMap?.get(vocabId) || []).forEach(id => bonusIds.add(id));
  const families = familyMap?.get(vocabId) || [];
  families.forEach(fam => { if (fam.members) fam.members.forEach(m => { if (m !== vocabId) bonusIds.add(m); }); });

  if (bonusIds.size === 0) return srsMap;

  const updated = { ...srsMap };
  const now = Date.now();
  for (const relId of bonusIds) {
    const rel = updated[relId];
    if (!rel || !rel.lastSeen || rel.lastSeen === 0) continue;
    if (!isMultiEntry(rel)) continue;
    const nudged = { ...rel,
      recall: { ...rel.recall }, recognition: { ...rel.recognition }, listening: { ...rel.listening },
      production: { ...(rel.production || newSrsCard()) },
    };
    ['recall', 'recognition', 'listening', 'production'].forEach(skill => {
      if (nudged[skill].nextReview > now) {
        const remaining = nudged[skill].nextReview - now;
        nudged[skill].nextReview = now + Math.round(remaining * 0.9);
      }
    });
    updated[relId] = nudged;
  }
  return updated;
};

// HSK level gating: unlock vocabulary progressively by stage
// HSK1 (497 words / 7 scrolls ≈ 71 stages) → HSK2 (748 words ≈ 107 more) → HSK3 (949 words ≈ 136 more)
export const getMaxHsk = (stageNum) => stageNum <= 72 ? 1 : stageNum <= 182 ? 2 : 3;

// Resolve effective HSK filter: custom override or auto-progression
// hskLevels: null = auto, [true,true,false] = HSK1+2 only, etc.
export const getEnabledHskLevels = (stageNum, hskLevels) => {
  if (hskLevels && Array.isArray(hskLevels)) {
    // Custom override — return set of enabled levels (1-indexed)
    const enabled = new Set();
    for (let i = 0; i < 3; i++) if (hskLevels[i]) enabled.add(i + 1);
    // Safety: if nothing enabled, fall back to auto
    if (enabled.size === 0) return new Set([1, 2, 3].filter(l => l <= getMaxHsk(stageNum)));
    return enabled;
  }
  // Auto: all levels up to current progression
  const maxHsk = getMaxHsk(stageNum);
  return new Set([1, 2, 3].filter(l => l <= maxHsk));
};

// Select vocabulary for SCROLLS - ALWAYS new/unseen terms for learning
// Scrolls are strictly for discovering NEW words. Review is handled by skills/shields only.
// If current HSK level is exhausted, unlock the next level early to keep feeding new content.
// Diversity filter: no two scroll words should share first character, pinyin root, or core meaning.
// hskLevels: null = auto-progression, [bool,bool,bool] = custom HSK level toggle
export const selectStageHanzi = (allVocab, srsMap, stageNum, count = 5, hskLevels = null) => {
  const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);
  const enabled = getEnabledHskLevels(stageNum, hskLevels);

  // Get unseen words from enabled HSK levels (O(k) over unseen subset, not O(n) over all vocab)
  const { unseen: allUnseen, unseenByHsk } = _getSrsIndex(allVocab, srsMap);
  let unseen = [...enabled].flatMap(h => unseenByHsk.get(h) || []);

  // If not enough unseen in enabled levels, expand to all levels (auto-unlock)
  if (unseen.length < count) {
    unseen = allUnseen;
  }

  // Prioritize lower HSK levels first, then shuffle within each level for variety
  const byLevel = new Map();
  for (const w of unseen) {
    if (!byLevel.has(w.hsk)) byLevel.set(w.hsk, []);
    byLevel.get(w.hsk).push(w);
  }
  const pool = [];
  for (const lvl of [1, 2, 3]) {
    if (byLevel.has(lvl)) pool.push(...shuffle(byLevel.get(lvl)));
  }

  // Diversity-aware selection: reject words too similar to already-picked scrolls
  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9]/g, '').trim();
  const pRoot = s => { const p = stripTones(s); return p.length >= 2 ? p.slice(0, 2) : p; };
  const mKey = s => {
    const words = s.toLowerCase().replace(/[()]/g, '').split(/[\s,;/]+/);
    const skip = new Set(['a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'at', 'for', 'not']);
    return words.find(w => w.length > 0 && !skip.has(w)) || words[0] || '';
  };

  const picked = [];
  const usedChar = new Set();
  const usedPinyin = new Set();
  const usedPinyinRoot = new Set();
  const usedMeaning = new Set();

  for (const v of pool) {
    if (picked.length >= count) break;
    const fc = v.hanzi[0];
    const pf = stripTones(v.pinyin);
    const pr = pRoot(v.pinyin);
    const mk = mKey(v.english);
    if (usedChar.has(fc) || usedPinyin.has(pf) || usedPinyinRoot.has(pr) || usedMeaning.has(mk)) continue;
    picked.push(v);
    usedChar.add(fc);
    usedPinyin.add(pf);
    usedPinyinRoot.add(pr);
    usedMeaning.add(mk);
  }

  // Relaxed fallback: drop pinyin-root check if we still need more words
  if (picked.length < count) {
    for (const v of pool) {
      if (picked.length >= count) break;
      if (picked.some(p => p.id === v.id)) continue;
      const fc = v.hanzi[0];
      const pf = stripTones(v.pinyin);
      const mk = mKey(v.english);
      if (usedChar.has(fc) || usedPinyin.has(pf) || usedMeaning.has(mk)) continue;
      picked.push(v);
      usedChar.add(fc);
      usedPinyin.add(pf);
      usedMeaning.add(mk);
    }
  }

  // Last resort: fill with anything unique
  if (picked.length < count) {
    for (const v of pool) {
      if (picked.length >= count) break;
      if (!picked.some(p => p.id === v.id)) picked.push(v);
    }
  }

  return shuffle(picked);
};

// Select 4 skills for the stage - ONLY from ALREADY STUDIED vocabulary (review)
// (Scrolls are for learning NEW words, skills are for REVIEWING known words)
// IMPORTANT: Never select words with identical pinyin (homophones) to avoid confusion
// Element vocab entries for the very first stage (pinyin of each element)
export const ELEMENT_VOCAB = [
  { hanzi: '火', pinyin: 'huǒ', english: 'fire', hsk: 1 },
  { hanzi: '冰', pinyin: 'bīng', english: 'ice', hsk: 1 },
  { hanzi: '雷', pinyin: 'léi', english: 'lightning', hsk: 1 },
  { hanzi: '石', pinyin: 'shí', english: 'stone', hsk: 1 },
];

export const selectStageSkills = (allVocab, srsMap, stageNum, hskLevels = null) => {
  const enabled = getEnabledHskLevels(stageNum, hskLevels);
  // Review pool: ANY previously studied word regardless of HSK level toggle (cached)
  const { studied } = _getSrsIndex(allVocab, srsMap);
  // Fallback pool for beginners: vocab in enabled HSK levels (uses static vocab index)
  const { byHsk } = _getVocabStatic(allVocab);
  const available = [...enabled].flatMap(h => byHsk.get(h) || []);
  const shuffle = arr => [...arr].sort(() => Math.random() - 0.5);

  // Stage 1 ALWAYS uses element names as skills — no shields to break,
  // and we want to teach the player how the four elements differ.
  if (stageNum === 1) {
    return ELEMENT_VOCAB.map((v, i) => ({
      element: ELEMENTS[i],
      vocab: v,
      key: String(i + 1),
      cooldown: 0,
    }));
  }

  // Prioritize words that are due for review (SRS-aware) and recently learned.
  // This makes skills complementary to scroll learning — reinforcing fresh vocabulary.
  // Uses recognition skill (since skills test hanzi reading in combat) or composite for v6 entries.
  const now = Date.now();
  const scored = studied.map(v => {
    const entry = srsMap[v.id];
    // Use recognition track for combat skills, or fall back to flat entry
    const srs = isMultiEntry(entry) ? entry.recognition : entry;
    const interval = (srs.interval || 1) * 86400000; // days → ms
    const elapsed = now - (srs.lastSeen || 0);
    // Higher score = more urgently needs review
    // Due/overdue words score highest, recently-learned (low interval) score next
    const dueScore = elapsed >= interval ? 2 : elapsed / interval;
    const freshnessBonus = srs.interval <= 3 ? 0.5 : 0; // boost freshly learned words
    return { v, score: dueScore + freshnessBonus + Math.random() * 0.3 };
  });
  scored.sort((a, b) => b.score - a.score);
  let pool = scored.map(s => s.v);

  // If not enough studied words yet, pad with basic HSK1 words for beginners
  if (pool.length < 4) {
    const basics = available.slice(0, 30).filter(v => !pool.some(p => p.id === v.id));
    pool = [...pool, ...shuffle(basics)];
  }

  // --- Diversity-aware skill selection ---
  // Goal: pick 4 words that are distinct enough to be memorable, not confusable.
  // Reject candidates that are too similar to already-selected words:
  //  1. Same first character (哪里/哪些/哪儿 all start with 哪)
  //  2. Same pinyin root (first 2 toneless chars: na/na/na)
  //  3. Same core English meaning (where/where, which/which)
  //  4. Exact same pinyin (homophones)

  const stripTones = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[0-9]/g, '').trim();
  const pinyinRoot = s => { const p = stripTones(s); return p.length >= 2 ? p.slice(0, 2) : p; };
  // Extract core English meaning: first word, stripped of articles/prepositions
  const meaningKey = s => {
    const words = s.toLowerCase().replace(/[()]/g, '').split(/[\s,;/]+/);
    const skip = new Set(['a', 'an', 'the', 'to', 'be', 'of', 'in', 'on', 'at', 'for', 'not']);
    return words.find(w => w.length > 0 && !skip.has(w)) || words[0] || '';
  };

  // Synonym groups: prevent confusable English meanings as skills (critical for reverse stages)
  const SYNONYM_GROUPS = [
    ['big', 'large', 'huge', 'great'], ['small', 'little', 'tiny'],
    ['happy', 'glad', 'joyful', 'pleased'], ['sad', 'unhappy', 'upset'],
    ['fast', 'quick', 'rapid'], ['slow', 'sluggish'],
    ['pretty', 'beautiful', 'lovely', 'gorgeous', 'handsome', 'good-looking'],
    ['like', 'love', 'enjoy', 'fond'], ['hate', 'dislike'],
    ['want', 'wish', 'desire', 'hope'], ['need', 'require'],
    ['go', 'leave', 'depart'], ['come', 'arrive', 'reach'],
    ['look', 'see', 'watch', 'view'], ['listen', 'hear'],
    ['say', 'speak', 'talk', 'tell', 'chat'], ['ask', 'question', 'inquire'],
    ['eat', 'dine'], ['drink', 'sip'],
    ['buy', 'purchase'], ['sell', 'sale'],
    ['correct', 'right'], ['wrong', 'incorrect', 'mistake'],
    ['many', 'much', 'lot'], ['few', 'less', 'little'],
    ['good', 'nice', 'fine', 'well'], ['bad', 'poor'],
    ['new', 'fresh'], ['old', 'ancient', 'former'],
    ['long', 'lengthy'], ['short', 'brief'],
    ['hot', 'warm'], ['cold', 'cool', 'chilly'],
  ];
  const synonymLookup = new Map();
  SYNONYM_GROUPS.forEach(group => {
    const key = group[0];
    group.forEach(w => synonymLookup.set(w, key));
  });
  const meaningGroup = s => {
    const mk = meaningKey(s);
    return synonymLookup.get(mk) || mk;
  };

  const selected = [];
  const usedFirstChar = new Set();
  const usedPinyinFull = new Set();
  const usedPinyinRoot = new Set();
  const usedMeaning = new Set();

  for (const v of pool) {
    if (selected.length >= 4) break;

    const fc = v.hanzi[0];
    const pFull = stripTones(v.pinyin);
    const pRoot = pinyinRoot(v.pinyin);
    const mk = meaningGroup(v.english);

    // Reject if too similar to any already-selected word
    if (usedFirstChar.has(fc)) continue;
    if (usedPinyinFull.has(pFull)) continue;
    if (usedPinyinRoot.has(pRoot)) continue;
    if (usedMeaning.has(mk)) continue;

    selected.push(v);
    usedFirstChar.add(fc);
    usedPinyinFull.add(pFull);
    usedPinyinRoot.add(pRoot);
    usedMeaning.add(mk);
  }

  // Relaxed fallback: if strict rules couldn't find 4, relax pinyin-root check
  if (selected.length < 4) {
    for (const v of pool) {
      if (selected.length >= 4) break;
      if (selected.some(s => s.id === v.id)) continue;
      const fc = v.hanzi[0];
      const pFull = stripTones(v.pinyin);
      if (usedFirstChar.has(fc)) continue;
      if (usedPinyinFull.has(pFull)) continue;
      selected.push(v);
      usedFirstChar.add(fc);
      usedPinyinFull.add(pFull);
    }
  }

  // Last resort: just fill remaining slots with anything unique
  if (selected.length < 4) {
    for (const v of pool) {
      if (selected.length >= 4) break;
      if (!selected.some(s => s.id === v.id)) selected.push(v);
    }
  }
  // Final safety: if still < 4 (very few vocab available), duplicate to fill slots
  const baseLen = selected.length;
  while (selected.length < 4 && baseLen > 0) {
    selected.push({ ...selected[selected.length % baseLen] });
  }

  return selected.slice(0, 4).map((v, i) => ({
    element: ELEMENTS[i],
    vocab: v,
    key: String(i + 1),
    cooldown: 0,
  }));
};
