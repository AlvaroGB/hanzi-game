// ============================================================
// SM-2 SPACED REPETITION — Multi-Dimensional Mastery Tracking
// ============================================================
import { ELEMENTS } from '../constants/gameConfig.js';

// --- Flat SM-2 card (still used internally per skill track) ---
export const newSrsCard = () => ({
  interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0,
});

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

// Per-skill SM-2 parameter tuning
// Recognition decays slower than recall (cognitive science)
// Listening is between recall and recognition
export const SKILL_PARAMS = {
  recall:      { initialIntervals: [1, 3], easeFloor: 1.3, easeBonus: 0 },
  recognition: { initialIntervals: [1, 6], easeFloor: 1.5, easeBonus: 0.15 },
  listening:   { initialIntervals: [1, 4], easeFloor: 1.3, easeBonus: 0.05 },
  production:  { initialIntervals: [1, 2], easeFloor: 1.2, easeBonus: -0.05 },
  phonetics:   { initialIntervals: [1, 3], easeFloor: 1.3, easeBonus: 0.05 },
  writing:     { initialIntervals: [1, 2], easeFloor: 1.2, easeBonus: -0.05 },
};

// SM-2 with per-skill tuning parameters
export const sm2UpdateTuned = (card, quality, params = {}) => {
  const c = { ...(card || newSrsCard()) };
  c.lastSeen = Date.now();
  const { initialIntervals = [1, 3], easeFloor = 1.3, easeBonus = 0 } = params;
  if (quality < 3) {
    c.repetitions = 0; c.interval = 0; c.nextReview = Date.now();
  } else if (quality === 3) {
    // Barely: shorten the interval so the card comes back sooner (shows tomorrow)
    c.interval = 1;
    c.easeFactor = Math.max(easeFloor, c.easeFactor - 0.15);
    c.nextReview = Date.now() + c.interval * 86400000;
  } else {
    if (c.repetitions === 0) c.interval = initialIntervals[0];
    else if (c.repetitions === 1) c.interval = initialIntervals[1];
    else c.interval = Math.round(c.interval * c.easeFactor);
    c.repetitions++;
    c.easeFactor = Math.max(easeFloor,
      c.easeFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)) + easeBonus);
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

// Create a full multi-dimensional entry
export const newMultiSrsEntry = () => ({
  recall:      newSrsCard(),
  recognition: newSrsCard(),
  listening:   newSrsCard(),
  production:  newSrsCard(),
  phonetics:   newSrsCard(),
  writing:     newSrsCard(),
  context:     { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
  speed:       { recall: null, recognition: null, listening: null, production: null, phonetics: null, writing: null },
  confusedWith: {},
  lastSeen: 0,
  recoveryShown: null, // timestamp of last recovery card shown; cleared when word recovers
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
    production: { ...(entry.production || newSrsCard()) },
    phonetics: { ...(entry.phonetics || newSrsCard()) },
    writing: { ...(entry.writing || newSrsCard()) },
    context: { ...entry.context }, speed: { ...entry.speed },
    confusedWith: { ...(entry.confusedWith || {}) },
  } : newMultiSrsEntry();

  // 1. Apply speed adjustment to quality
  const adjustedQuality = adjustQualityForSpeed(quality, options.responseTimeMs, skill);

  // 2. Update the specific skill card via tuned SM-2
  const params = SKILL_PARAMS[skill] || {};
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

// Find the weakest skill dimension for a word (most needing review)
export const getWeakestSkill = (entry) => {
  if (!entry || !isMultiEntry(entry)) return 'recall';
  const now = Date.now();
  const skillScore = (card) => {
    if (!card || card.lastSeen === 0) return Infinity; // never tested = most urgent
    const overdue = (now - (card.nextReview || 0)) / 86400000;
    const strength = (card.easeFactor || 2.5) * Math.max(0.5, card.repetitions || 0.5);
    return overdue / strength;
  };
  const scores = {
    recall:      skillScore(entry.recall),
    recognition: skillScore(entry.recognition),
    listening:   skillScore(entry.listening),
    production:  skillScore(entry.production || newSrsCard()),
  };
  // Include phonetics only if it has been tested (avoids flooding batches with phonetics-as-weakest for all words)
  if (entry.phonetics && entry.phonetics.lastSeen > 0) {
    scores.phonetics = skillScore(entry.phonetics);
  }
  // Writing is intentionally excluded here: writing cards have their own bonus-card
  // mechanism (selectVisionsCardsMulti lines 435-503) that sets _drillType:'writing'
  // and uses the WritingCard component. Including writing in getWeakestSkill caused
  // core-batch cards to land in a 'writing' batch without _drillType set, making them
  // render as listening-style flip-cards while the top bar showed "Writing".
  return Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0];
};

// Smart card selection for Visions: prioritizes weakest skill dimension per word
// Optional drillData: { nounMW, mwDefs, antonymMap, vocabById } for MW/antonym bonus cards
export const selectVisionsCardsMulti = (allVocab, srsMap, count = 45, preferredSkill = null, drillData = null) => {
  const now = Date.now();
  const studied = allVocab.filter(v => srsMap[v.id]?.lastSeen > 0);
  if (studied.length === 0) return { cards: [], recommendedMode: 'activeRecall', skillBreakdown: { recall: 0, recognition: 0, listening: 0 } };

  const scored = studied.map(v => {
    const entry = srsMap[v.id];
    const weakest = getWeakestSkill(entry);
    const weakCard = getSkillCard(entry, weakest);

    const overdueDays = (now - (weakCard.nextReview || 0)) / 86400000;
    const masteryPenalty = 1 / (weakCard.easeFactor || 2.5);

    // Context gap bonus: strong in isolation but weak in context
    let contextBonus = 0;
    if (isMultiEntry(entry) && entry.context) {
      const isoTotal = entry.context.isolationHits + entry.context.isolationMisses;
      const ctxTotal = entry.context.contextHits + entry.context.contextMisses;
      if (isoTotal >= 2 && ctxTotal >= 1) {
        const isoRate = entry.context.isolationHits / isoTotal;
        const ctxRate = entry.context.contextHits / ctxTotal;
        if (isoRate > 0.7 && ctxRate < 0.5) contextBonus = 2;
      }
    }

    // Preferred skill filter: boost words where preferredSkill is the weakest
    const skillMatchBonus = (preferredSkill && weakest === preferredSkill) ? 3 : 0;

    // Confusable boost: words with confusion partners get priority
    const confusableBonus = (isMultiEntry(entry) && entry.confusedWith && Object.keys(entry.confusedWith).length > 0) ? 1.5 : 0;

    return {
      v, weakest,
      score: overdueDays + masteryPenalty + contextBonus + skillMatchBonus + confusableBonus + Math.random() * 0.5,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  const result = scored.slice(0, count);
  const coreIds = new Set(result.map(s => s.v.id));
  const skillCounts = { recall: 0, recognition: 0, listening: 0, production: 0, phonetics: 0, writing: 0 };
  result.forEach(s => skillCounts[s.weakest]++);

  // Recommended mode: the skill that most cards are weakest in
  const modeMap = { recall: 'activeRecall', recognition: 'recognition', listening: 'listening', production: 'activeRecall', phonetics: 'phonetics', writing: 'writing' };
  const topSkill = Object.entries(skillCounts).sort((a, b) => b[1] - a[1])[0][0];

  // Build batches: group cards by weakest skill, sorted largest batch first
  const groups = {};
  result.forEach(s => {
    if (!groups[s.weakest]) groups[s.weakest] = [];
    groups[s.weakest].push(s.v);
  });
  const batches = Object.entries(groups)
    .sort((a, b) => b[1].length - a[1].length)
    .map(([skill, cards]) => ({
      skill,
      mode: modeMap[skill],
      cards: cards.sort(() => Math.random() - 0.5),
    }));

  // ── Bonus drill cards (order: cloze → charMeaning → antonym → MW) ──
  if (drillData) {
    const { nounMW, mwDefs, antonymMap, vocabById, exampleSentences, wordBreakdown } = drillData;

    // Sentence Cloze bonus: fill-in-the-blank with example sentences
    if (exampleSentences) {
      const clozePool = studied.filter(v => {
        if (coreIds.has(v.id)) return false;
        const sents = exampleSentences[v.id];
        if (!sents || !sents.length) return false;
        return sents.some(s => s.zh.includes(v.hanzi) && s.zh.length >= 4);
      });
      const clozeScored = clozePool.map(v => {
        const entry = srsMap[v.id];
        const recCard = getSkillCard(entry, 'recall');
        const overdueDays = (now - (recCard.nextReview || 0)) / 86400000;
        return { v, score: overdueDays + Math.random() * 0.5 };
      }).sort((a, b) => b.score - a.score);
      const clozeCards = clozeScored.slice(0, 12).map(s => {
        const sents = exampleSentences[s.v.id].filter(st => st.zh.includes(s.v.hanzi) && st.zh.length >= 4);
        // Prefer shortest sentence where hanzi appears exactly once
        const sorted = [...sents].sort((a, b) => {
          const aCount = a.zh.split(s.v.hanzi).length - 1;
          const bCount = b.zh.split(s.v.hanzi).length - 1;
          if (aCount === 1 && bCount !== 1) return -1;
          if (bCount === 1 && aCount !== 1) return 1;
          return a.zh.length - b.zh.length;
        });
        return { ...s.v, _drillType: 'cloze', _sentence: sorted[0] };
      });
      if (clozeCards.length > 0) {
        clozeCards.forEach(c => coreIds.add(c.id));
        batches.push({ skill: 'recall', mode: 'cloze', cards: clozeCards });
      }
    }

    // Character Meaning bonus: what does a character mean inside a compound word?
    if (wordBreakdown) {
      const charPool = studied.filter(v => {
        if (coreIds.has(v.id)) return false;
        if (v.hanzi.length < 2) return false;
        const bd = wordBreakdown[v.hanzi];
        return bd && bd.length >= 2;
      });
      const charScored = charPool.map(v => {
        const entry = srsMap[v.id];
        const recCard = getSkillCard(entry, 'recognition');
        const overdueDays = (now - (recCard.nextReview || 0)) / 86400000;
        return { v, score: overdueDays + Math.random() * 0.5 };
      }).sort((a, b) => b.score - a.score);
      const charCards = charScored.slice(0, 9).map(s => {
        const bd = wordBreakdown[s.v.hanzi];
        const targetIdx = Math.floor(Math.random() * bd.length);
        return { ...s.v, _drillType: 'charMeaning', _breakdown: bd, _targetChar: bd[targetIdx], _targetIdx: targetIdx };
      });
      if (charCards.length > 0) {
        charCards.forEach(c => coreIds.add(c.id));
        batches.push({ skill: 'recognition', mode: 'charMeaning', cards: charCards });
      }
    }

    // Antonym bonus: studied words where at least one antonym is also studied
    if (antonymMap && vocabById) {
      const antPool = studied.filter(v => {
        if (coreIds.has(v.id)) return false;
        if (!antonymMap.has(v.id)) return false;
        const antIds = antonymMap.get(v.id);
        return antIds.some(id => srsMap[id]?.lastSeen > 0);
      });
      const antScored = antPool.map(v => {
        const entry = srsMap[v.id];
        const recCard = getSkillCard(entry, 'recognition');
        const overdueDays = (now - (recCard.nextReview || 0)) / 86400000;
        return { v, score: overdueDays + Math.random() * 0.5 };
      }).sort((a, b) => b.score - a.score);
      const antCards = antScored.slice(0, 9).map(s => {
        const antIds = antonymMap.get(s.v.id);
        const studiedAnt = antIds.map(id => vocabById[id]).find(a => a && srsMap[a.id]?.lastSeen > 0);
        return { ...s.v, _drillType: 'antonym', _antonymVocab: studiedAnt || vocabById[antIds[0]] };
      });
      if (antCards.length > 0) {
        batches.push({ skill: 'recognition', mode: 'antonym', cards: antCards });
      }
    }

    // MW bonus: studied nouns with measure words (prefer non-个)
    if (nounMW && mwDefs) {
      const mwPool = studied.filter(v => {
        if (coreIds.has(v.id)) return false;
        const mwKeys = nounMW[v.hanzi];
        if (!mwKeys || !mwKeys.length) return false;
        if (mwKeys[0] === 'ge' && Math.random() > 0.1) return false;
        return true;
      });
      const mwScored = mwPool.map(v => {
        const entry = srsMap[v.id];
        const recCard = getSkillCard(entry, 'recognition');
        const overdueDays = (now - (recCard.nextReview || 0)) / 86400000;
        return { v, score: overdueDays + Math.random() * 0.5 };
      }).sort((a, b) => b.score - a.score);
      const mwCards = mwScored.slice(0, 9).map(s => {
        const mwKey = nounMW[s.v.hanzi][0];
        return { ...s.v, _drillType: 'measureWord', _mwAnswer: mwDefs[mwKey] };
      });
      if (mwCards.length > 0) {
        mwCards.forEach(c => coreIds.add(c.id));
        batches.push({ skill: 'recognition', mode: 'measureWord', cards: mwCards });
      }
    }

    // ── Writing bonus: stroke-order practice ──
    //
    // Always includes at least 1 writing card per session.
    // Eligibility gate (complexity-based):
    //   - 1-char words: any studied word (lastSeen > 0)
    //   - 2-char words: recall.repetitions >= 2
    //   - 3+ char words: recall.repetitions >= 3
    //
    // Ordering priority:
    //   1. Simplicity: single-char before multi, lower HSK before higher
    //   2. Radical-like chars (from radicalDefs if available) get a small bonus
    //   3. Never-practised writing > overdue > not yet due
    //
    // Cap: 3 guaranteed + up to 6 more if overdue. Max 9 per session.
    {
      // Complexity score — lower = simpler / higher priority
      const complexityScore = (v) => v.hanzi.length * 20 + (v.hsk || 5);

      // Check if char is itself a known radical/component (bonus: radical chars first)
      const radicalKeys = drillData?.radicalDefs ? new Set(
        Object.values(drillData.radicalDefs).map(d => d.form || d.hz).filter(Boolean)
      ) : new Set();

      const isEligible = (v, entry) => {
        if (!entry || entry.lastSeen === 0) return false;
        const len = v.hanzi.length;
        if (len === 1) return true;
        return (entry.recall?.repetitions || 0) >= len;
      };

      const writingPool = studied
        .filter(v => !coreIds.has(v.id) && isEligible(v, srsMap[v.id]))
        .map(v => {
          const entry  = srsMap[v.id];
          const wCard  = getSkillCard(entry, 'writing');
          const overdueDays = wCard.lastSeen === 0
            ? 9999  // never practised → highest urgency
            : (now - (wCard.nextReview || 0)) / 86400000;
          const isRadical = radicalKeys.has(v.hanzi);
          return {
            v,
            complexity: complexityScore(v) - (isRadical ? 5 : 0), // radical chars rank higher
            overdueDays,
          };
        })
        .sort((a, b) => {
          // Primary: simplicity (low complexity first)
          if (a.complexity !== b.complexity) return a.complexity - b.complexity;
          // Secondary: most overdue first
          return b.overdueDays - a.overdueDays;
        });

      if (writingPool.length > 0) {
        const writingCards = [];

        // Always include the 3 simplest / most-due cards (guaranteed 3 per session)
        for (const item of writingPool.slice(0, 3)) {
          if (coreIds.has(item.v.id)) continue;
          writingCards.push({ ...item.v, _drillType: 'writing' });
          coreIds.add(item.v.id);
        }

        // Add up to 6 more if they are overdue or never practised
        for (const item of writingPool.slice(3)) {
          if (writingCards.length >= 9) break;
          if (item.overdueDays > 0 && !coreIds.has(item.v.id)) {
            writingCards.push({ ...item.v, _drillType: 'writing' });
            coreIds.add(item.v.id);
          }
        }

        batches.push({ skill: 'writing', mode: 'writing', cards: writingCards });
      }
    }

    // ── Phonetics bonus: tone discrimination (Format C) + sound confusion (Format D) ──
    // Cards use all HSK vocab (not just studied) — see phoneticPairs.js.
    // Gated by drillData.phoneticsUnlocked — caller must pass true after first stage cleared.
    if (drillData.phoneticsUnlocked && (drillData.tonePairs?.length || drillData.soundConfusionPairs?.length)) {
      const phonCards = [];
      const maxPhon = 12;

      // Format C — tone discrimination (2 pairs max)
      if (drillData.tonePairs?.length > 0) {
        const shuffled = [...drillData.tonePairs].sort(() => Math.random() - 0.5);
        for (const pair of shuffled) {
          if (phonCards.length >= Math.floor(maxPhon / 2)) break;
          const words = [...pair.words].sort(() => Math.random() - 0.5);
          const [wordA, wordB] = words;
          const targetId = Math.random() < 0.5 ? 'wordA' : 'wordB';
          phonCards.push({
            id: wordA.id,
            hanzi: wordA.hanzi,
            english: wordA.english,
            pinyin: wordA.pinyin,
            hsk: wordA.hsk || 0,
            _drillType: 'phonetics',
            _phonCard: { type: 'toneDiscrim', wordA, wordB, targetId, typeLabel: `${wordA.hanzi} (${wordA.pinyin}) vs ${wordB.hanzi} (${wordB.pinyin})` },
            _secondaryId: wordB.id,
          });
        }
      }

      // Format D — sound confusion (2 pairs max)
      if (drillData.soundConfusionPairs?.length > 0) {
        const shuffled = [...drillData.soundConfusionPairs].sort(() => Math.random() - 0.5);
        for (const pair of shuffled) {
          if (phonCards.length >= maxPhon) break;
          const { wordA, wordB, typeLabel, tip } = pair;
          const targetId = Math.random() < 0.5 ? 'wordA' : 'wordB';
          phonCards.push({
            id: wordA.id,
            hanzi: wordA.hanzi,
            english: wordA.english,
            pinyin: wordA.pinyin,
            hsk: wordA.hsk || 0,
            _drillType: 'phonetics',
            _phonCard: { type: 'soundConfusion', wordA, wordB, targetId, typeLabel, tip },
            _secondaryId: wordB.id,
          });
        }
      }

      // Format E — Tone Sandhi pairs (1 card, gated by sandhiUnlocked)
      if (drillData.sandhiUnlocked && drillData.sandhiPairs?.length > 0) {
        const pair = drillData.sandhiPairs[Math.floor(Math.random() * drillData.sandhiPairs.length)];
        phonCards.push({
          id: pair.id,
          hanzi: pair.hanzi,
          english: pair.english,
          pinyin: pair.writtenPinyin,
          hsk: 0,
          _drillType: 'phonetics',
          _phonCard: pair,
        });
      }

      // Format F — 一/不 sandhi rules (1 card, gated by sandhiUnlocked)
      if (drillData.sandhiUnlocked && drillData.sandhiRules?.length > 0) {
        const rule = drillData.sandhiRules[Math.floor(Math.random() * drillData.sandhiRules.length)];
        phonCards.push({
          id: rule.id,
          hanzi: rule.combinedHanzi,
          english: rule.contextEnglish,
          pinyin: rule.writtenPinyin,
          hsk: 0,
          _drillType: 'phonetics',
          _phonCard: rule,
        });
      }

      if (phonCards.length > 0) {
        batches.push({ skill: 'phonetics', mode: 'phonetics', cards: phonCards });
      }
    }

    // ── Character Discrimination bonus: target word vs visual look-alike ──
    // Triggered when confusedWith data exists OR statically via confusableMap.
    // Max 1 card per session so it doesn't crowd out core drills.
    if (drillData.confusableMap) {
      const { confusableMap } = drillData;

      // Build hanzi → first vocab lookup from allVocab (in-scope parameter)
      const hanziToFirstVocab = new Map();
      allVocab.forEach(v => { if (!hanziToFirstVocab.has(v.hanzi)) hanziToFirstVocab.set(v.hanzi, v); });

      const discPool = studied.filter(v => {
        if (coreIds.has(v.id)) return false;
        const confSet = confusableMap.get(v.hanzi);
        return confSet && confSet.size > 0;
      });

      const discScored = discPool.map(v => {
        const entry = srsMap[v.id];
        const recCard = getSkillCard(entry, 'recognition');
        const overdueDays = (now - (recCard.nextReview || 0)) / 86400000;
        // Priority boost when the learner has actually confused this word with something
        const confusedBonus = (isMultiEntry(entry) && entry.confusedWith &&
          Object.values(entry.confusedWith).some(c => c >= 1)) ? 4 : 0;
        return { v, score: overdueDays + confusedBonus + Math.random() * 0.3 };
      }).sort((a, b) => b.score - a.score);

      const discCards = [];
      for (const { v } of discScored) {
        if (discCards.length >= 9) break;
        const confSet = confusableMap.get(v.hanzi);
        if (!confSet || confSet.size === 0) continue;
        const foilChars = [...confSet];
        // Prefer in-vocab foils (richer teaching moment)
        const inVocabFoils = foilChars.filter(fc => hanziToFirstVocab.has(fc));
        const foilChar = inVocabFoils.length > 0
          ? inVocabFoils[Math.floor(Math.random() * inVocabFoils.length)]
          : foilChars[Math.floor(Math.random() * foilChars.length)];
        const foilVocab = hanziToFirstVocab.get(foilChar) || null;
        discCards.push({
          ...v,
          _drillType: 'charDisc',
          _foilChar: foilChar,
          _foilVocab: foilVocab,
          _targetOnLeft: Math.random() < 0.5,
        });
        coreIds.add(v.id);
      }

      if (discCards.length > 0) {
        batches.push({ skill: 'recognition', mode: 'charDisc', cards: discCards });
      }
    }

    // ── Radical Quiz bonus: "Think of a hanzi with this component" ──
    // Shows the radical on front; back reveals all studied vocab that share it.
    // Gated at 3+ studied words per radical.  Max 1 per session.
    if (drillData.radicalDefs && drillData.getRadicalsForChar) {
      const { radicalDefs, getRadicalsForChar: getRadicals } = drillData;

      // Tally studied vocab per radical key
      const radicalVocab = new Map(); // radicalKey → [vocab, ...]
      studied.forEach(v => {
        getRadicals(v.hanzi).forEach(k => {
          if (!radicalVocab.has(k)) radicalVocab.set(k, []);
          radicalVocab.get(k).push(v);
        });
      });

      // Eligible radicals: 3+ studied chars AND defined in radicalDefs
      const eligible = [...radicalVocab.entries()]
        .filter(([k, vList]) => vList.length >= 3 && radicalDefs[k])
        .sort(() => Math.random() - 0.5);

      const radCards = [];
      for (const [radKey, vocabList] of eligible.slice(0, 3)) {
        const def = radicalDefs[radKey];

        // Representative vocab: most-overdue recognition, not already a core card
        const rep = vocabList
          .filter(v => !coreIds.has(v.id))
          .sort((a, b) => {
            const aNext = getSkillCard(srsMap[a.id], 'recognition').nextReview || 0;
            const bNext = getSkillCard(srsMap[b.id], 'recognition').nextReview || 0;
            return aNext - bNext;
          })[0];

        if (rep) {
          radCards.push({
            ...rep,
            _drillType: 'radicalQuiz',
            _radicalKey: radKey,
            _radicalDef: def,
            // All studied vocab that share this radical — shown on the back
            _studiedWithRadical: vocabList.slice().sort((a, b) => (a.hsk || 0) - (b.hsk || 0)),
          });
          coreIds.add(rep.id);
        }
      }
      if (radCards.length > 0) {
        batches.push({ skill: 'recognition', mode: 'radicalQuiz', cards: radCards });
      }
    }

    // ── Reading in Context bonus: sentence card for polysemous / context-weak words ──
    // Trigger: recognition repetitions >= 3 (known in isolation) + contextHits < 3.
    // Max 2 cards per session. Requires exampleSentences + vocabById in drillData.
    if (drillData.exampleSentences && drillData.vocabById) {
      const { exampleSentences, vocabById } = drillData;

      // Build hanziToVocabs for distractor lookup
      const hanziToVocabs = new Map();
      allVocab.forEach(v => {
        if (!hanziToVocabs.has(v.hanzi)) hanziToVocabs.set(v.hanzi, []);
        hanziToVocabs.get(v.hanzi).push(v);
      });

      const contextPool = studied.filter(v => {
        if (coreIds.has(v.id)) return false;
        const entry = srsMap[v.id];
        if (!isMultiEntry(entry)) return false;
        const recCard = getSkillCard(entry, 'recognition');
        if ((recCard.repetitions || 0) < 3) return false; // not solid enough in isolation
        if (entry.context.contextHits >= 3) return false;  // already has context data
        const sents = exampleSentences[v.id] || [];
        // Need a short sentence (≤ 14 chars) that actually contains the hanzi
        return sents.some(s => s.zh.includes(v.hanzi) && s.zh.length <= 14);
      });

      // Score: more overdue context → higher priority
      const contextScored = contextPool.map(v => {
        const entry = srsMap[v.id];
        const ctxHits = entry.context.contextHits || 0;
        const recReps = getSkillCard(entry, 'recognition').repetitions || 0;
        return { v, score: recReps - ctxHits * 2 + Math.random() * 0.5 };
      }).sort((a, b) => b.score - a.score);

      const contextCards = [];
      for (const { v } of contextScored) {
        if (contextCards.length >= 12) break;

        // Pick best sentence (prefer short, contains hanzi exactly once)
        const sents = (exampleSentences[v.id] || [])
          .filter(s => s.zh.includes(v.hanzi) && s.zh.length <= 14);
        if (sents.length === 0) continue;
        const sentence = sents.sort((a, b) => a.zh.length - b.zh.length)[0];

        // Build 3 choices: correct + 2 distractors
        const correctMeaning = v.english;
        // Prefer sibling meanings (same hanzi, different vocab entry)
        const siblings = (hanziToVocabs.get(v.hanzi) || [])
          .filter(s => s.id !== v.id && s.english !== correctMeaning);
        const distractorPool = siblings.length >= 1
          ? siblings.map(s => s.english)
          : allVocab.filter(x => x.id !== v.id && x.english !== correctMeaning)
              .sort(() => Math.random() - 0.5)
              .slice(0, 8)
              .map(x => x.english);
        const distractors = [...new Set(distractorPool)].slice(0, 2);
        if (distractors.length < 2) continue; // can't make a valid question

        const choices = [correctMeaning, ...distractors].sort(() => Math.random() - 0.5);

        contextCards.push({
          ...v,
          _drillType: 'context',
          _sentence: sentence,
          _correctMeaning: correctMeaning,
          _choices: choices,
        });
        coreIds.add(v.id);
      }

      if (contextCards.length > 0) {
        batches.push({ skill: 'recognition', mode: 'context', cards: contextCards });
      }
    }

    // ── Collocation bonus: curated pair → "which word fits?" ─────────────
    // Trigger: both words in a curated pair have recognition repetitions >= 2.
    // Requires collocationPairs + vocabById in drillData.  Max 1 card/session.
    if (drillData.collocationPairs && drillData.vocabById) {
      const { collocationPairs } = drillData;

      // Build hanzi → vocab entry from studied words
      const hanziToVocab = new Map();
      for (const v of studied) {
        if (!hanziToVocab.has(v.hanzi)) hanziToVocab.set(v.hanzi, v);
      }

      // Find eligible pairs: both words studied with recognition reps >= 2
      const eligible = [];
      for (const pair of collocationPairs) {
        const correctVocab = hanziToVocab.get(pair.correctHanzi);
        const foilVocab = hanziToVocab.get(pair.foilHanzi);
        if (!correctVocab || !foilVocab) continue;

        const correctRec = getSkillCard(srsMap[correctVocab.id], 'recognition');
        const foilRec = getSkillCard(srsMap[foilVocab.id], 'recognition');
        if ((correctRec.repetitions || 0) < 2) continue;
        if ((foilRec.repetitions || 0) < 2) continue;

        eligible.push({ pair, correctVocab, foilVocab });
      }

      if (eligible.length > 0) {
        // Pick up to 3 collocation cards from different eligible pairs
        const shuffledEligible = eligible.sort(() => Math.random() - 0.5);
        const colCards = [];
        for (const { pair, correctVocab, foilVocab } of shuffledEligible) {
          if (colCards.length >= 3) break;
          if (coreIds.has(correctVocab.id)) continue;

          const options = [
            { hanzi: pair.correctHanzi, english: correctVocab.english },
            { hanzi: pair.foilHanzi,    english: foilVocab.english },
          ].sort(() => Math.random() - 0.5);

          colCards.push({
            ...correctVocab,
            _drillType: 'collocation',
            _sentence: {
              zh: pair.sentence.replace('＿＿', pair.correctHanzi),
              py: pair.pinyin,
              en: pair.english,
            },
            _blankSentence: pair.sentence,
            _correctHanzi:  pair.correctHanzi,
            _correctMeaning: correctVocab.english,
            _note: pair.note,
            _options: options,
          });
          coreIds.add(correctVocab.id);
        }
        if (colCards.length > 0) {
          batches.push({ skill: 'recall', mode: 'collocation', cards: colCards });
        }
      }
    }
  }

  // ── Post-processing: merge same-mode batches, enforce minimum size ──
  const MIN_BATCH_SIZE = 3;

  // 1. Merge batches with the same mode (no duplicate drill types)
  const mergedMap = new Map();
  for (const b of batches) {
    if (mergedMap.has(b.mode)) {
      mergedMap.get(b.mode).cards.push(...b.cards);
    } else {
      mergedMap.set(b.mode, { skill: b.skill, mode: b.mode, cards: [...b.cards] });
    }
  }

  // 2. Remove batches below minimum size (unless it's the only batch)
  let finalBatches = [...mergedMap.values()];
  if (finalBatches.length > 1) {
    finalBatches = finalBatches.filter(b => b.cards.length >= MIN_BATCH_SIZE);
  }
  // If everything got filtered out, keep the largest original batch
  if (finalBatches.length === 0 && mergedMap.size > 0) {
    finalBatches = [[...mergedMap.values()].sort((a, b) => b.cards.length - a.cards.length)[0]];
  }

  // 3. Sort batches: largest first (core skills before short bonus drills)
  finalBatches.sort((a, b) => b.cards.length - a.cards.length);

  const allCards = [];
  for (const b of finalBatches) allCards.push(...b.cards);

  return {
    cards: allCards,
    batches: finalBatches,
    recommendedMode: modeMap[topSkill],
    skillBreakdown: skillCounts,
  };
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

  // Get unseen words from enabled HSK levels
  let unseen = allVocab
    .filter(v => enabled.has(v.hsk) && (!srsMap[v.id] || srsMap[v.id].lastSeen === 0));

  // If not enough unseen in enabled levels, expand to all levels (auto-unlock)
  if (unseen.length < count) {
    unseen = allVocab
      .filter(v => (!srsMap[v.id] || srsMap[v.id].lastSeen === 0));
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
  const available = allVocab.filter(v => enabled.has(v.hsk));
  // Review pool: ANY previously studied word regardless of HSK level toggle
  const studied = allVocab.filter(v => srsMap[v.id]?.lastSeen > 0);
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
