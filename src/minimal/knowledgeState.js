// ── Shared knowledge state ──────────────────────────────────────────────────
// Knowledge, review need, and long-term mastery are deliberately separate.
// A learner keeps an earned "Learned" milestone after a lapse; the review
// overlay tells Today what needs care without making HSK progress feel punitive.

export const KNOWLEDGE_LEVELS = ['unseen', 'seen', 'learning', 'learned'];
export const REVIEW_STATES = ['none', 'due', 'refresh'];
export const MEANING_PROOF_SKILLS = ['recall', 'reading', 'listening', 'production'];

export const KNOWLEDGE_EVIDENCE_VERSION = 1;
export const PROOF_WINDOW_SIZE = 5;
export const LEARNED_SKILL_COUNT = 3;
export const LEARNED_PASSES_PER_SKILL = 2;
export const MASTERY_PASSES_PER_SKILL = 3;
export const MASTERY_SKILL_COUNT = 2;
export const MASTERY_MIN_SPAN_MS = 7 * 24 * 60 * 60 * 1000;
export const MASTERY_MIN_INTERVAL_DAYS = 7;

const isObject = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

export function freshKnowledgeEvidence() {
  return { version: KNOWLEDGE_EVIDENCE_VERSION, skills: {} };
}

function normalizeTrack(raw) {
  const outcomes = Array.isArray(raw?.outcomes)
    ? raw.outcomes.filter((v) => v === 0 || v === 1).slice(-PROOF_WINDOW_SIZE)
    : [];
  const strongPasses = Math.max(0, Number(raw?.strongPasses) || outcomes.filter(Boolean).length);
  return {
    outcomes,
    strongPasses,
    firstStrongAt: Number(raw?.firstStrongAt) || 0,
    lastStrongAt: Number(raw?.lastStrongAt) || 0,
    lastMissAt: Number(raw?.lastMissAt) || 0,
  };
}

export function normalizeKnowledgeEvidence(raw) {
  if (!isObject(raw)) return null;
  const skills = {};
  for (const skill of MEANING_PROOF_SKILLS) {
    if (isObject(raw.skills?.[skill])) skills[skill] = normalizeTrack(raw.skills[skill]);
  }
  return {
    version: KNOWLEDGE_EVIDENCE_VERSION,
    skills,
    ...(Number(raw.learnedAt) > 0 ? { learnedAt: Number(raw.learnedAt) } : {}),
    ...(Number(raw.everMasteredAt) > 0 ? { everMasteredAt: Number(raw.everMasteredAt) } : {}),
  };
}

export function proofTrackIsReliable(track) {
  const t = normalizeTrack(track);
  if (t.outcomes.length < LEARNED_PASSES_PER_SKILL) return false;
  const passed = t.outcomes.reduce((sum, value) => sum + value, 0);
  return passed >= LEARNED_PASSES_PER_SKILL && passed / t.outcomes.length >= 0.8;
}

function hasSrsSkill(card, skill) {
  return (card?.[skill]?.repetitions || 0) > 0;
}

// Legacy saves have no per-interaction proof provenance. Treat three core tracks
// with two live reps as conservative evidence, while preserving all old green
// words through the stronger legacy-mastery fallback below.
export function legacyLearned(card) {
  if (!card || normalizeKnowledgeEvidence(card.knowledgeEvidence)) return false;
  return MEANING_PROOF_SKILLS.filter((skill) => (card?.[skill]?.repetitions || 0) >= 2).length >= LEARNED_SKILL_COUNT;
}

export function legacyMastered(card) {
  if (!card || !isObject(card)) return false;
  let sum = 0;
  let denominator = 0;
  for (const skill of [...MEANING_PROOF_SKILLS, 'phonetics', 'writing']) {
    const repetitions = card[skill]?.repetitions || 0;
    if (repetitions > 0) {
      sum += Math.min(1, repetitions / 7);
      denominator += 1;
    }
  }
  return denominator > 0 && (card.recall?.repetitions || 0) > 0 && sum / denominator >= 0.8;
}

export function qualifyingMeaningProofSkills(card) {
  const evidence = normalizeKnowledgeEvidence(card?.knowledgeEvidence);
  if (!evidence) {
    return legacyLearned(card)
      ? MEANING_PROOF_SKILLS.filter((skill) => (card?.[skill]?.repetitions || 0) >= 2)
      : [];
  }
  return MEANING_PROOF_SKILLS.filter((skill) => proofTrackIsReliable(evidence.skills[skill]));
}

export function isMeaningLearned(card) {
  const evidence = normalizeKnowledgeEvidence(card?.knowledgeEvidence);
  return !!evidence?.learnedAt || qualifyingMeaningProofSkills(card).length >= LEARNED_SKILL_COUNT;
}

// ── Learning-stock governor (docs/LEARNING_FUNNEL.md) ─────────────────────────
// Learning is a pipeline, not a landfill. When too many meanings sit in Learning
// without multi-skill Learned, Smart Mix must cut brand-new intake and deepen
// near-Learned words. Thresholds are product knobs — not the proof bar itself.

/** Healthy pipeline ceiling for "elevated" fresh caps (~1–2 weeks of intake). */
export const LEARNING_STOCK_ELEVATED = 40;
/** Hard digestion mode — at most 0–1 brand-new per sitting. */
export const LEARNING_STOCK_OVERLOAD = 80;

/**
 * How many of the four proof skills already qualify toward Learned (0–4).
 * Higher = closer to the milestone; used to prefer consolidation over random review.
 */
export function nearLearnedScore(card) {
  if (!card || isMeaningLearned(card)) return 0;
  return qualifyingMeaningProofSkills(card).length;
}

/**
 * Funnel stock for meanings (study-earned; no manual override inflation of Learned).
 * @param {object} srsMap
 * @param {{ isEverStudied?: (card) => boolean, isSeen?: (card) => boolean }} [opts]
 *   Optional predicates so callers can reuse everCorrect / lastSeen without circular imports.
 *   Defaults: everCorrect / lastSeen on the card.
 */
export function learningStockStats(srsMap, opts = {}) {
  const isEver = opts.isEverStudied
    || ((card) => !!(card && (card.everCorrect === true
      || ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']
        .some((k) => (card[k]?.repetitions || 0) > 0))));
  const isSeen = opts.isSeen
    || ((card) => !!(card && ((card.lastSeen || 0) > 0 || card.introduced === true || isEver(card))));

  let learning = 0;
  let learned = 0;
  let seenOnly = 0;
  if (!srsMap || typeof srsMap !== 'object') {
    return {
      learning: 0, learned: 0, seenOnly: 0,
      level: 'healthy', maxFreshFraction: 0.3, maxFreshAbsolute: null,
    };
  }
  for (const card of Object.values(srsMap)) {
    if (!card || typeof card !== 'object') continue;
    if (isMeaningLearned(card)) {
      learned += 1;
      continue;
    }
    if (isEver(card)) {
      learning += 1;
      continue;
    }
    if (isSeen(card)) seenOnly += 1;
  }

  let level = 'healthy';
  let maxFreshFraction = 0.3;
  let maxFreshAbsolute = null;
  if (learning >= LEARNING_STOCK_OVERLOAD) {
    level = 'overload';
    maxFreshFraction = 0.08; // ~1 of 12
    maxFreshAbsolute = 1;
  } else if (learning >= LEARNING_STOCK_ELEVATED) {
    level = 'elevated';
    maxFreshFraction = 0.15;
    maxFreshAbsolute = 2;
  }

  return {
    learning,
    learned,
    seenOnly,
    level,
    maxFreshFraction,
    maxFreshAbsolute,
    /** Learned / (Learning + Learned); low + high Learning ⇒ digestion needed. */
    solidRatio: (learning + learned) > 0 ? learned / (learning + learned) : 1,
  };
}

/**
 * Cap brand-new introductions for a session of `count` cards given Learning stock.
 * Newcomer hard caps still win when stricter. consolidateOnly → 0.
 */
export function maxFreshForSession(count, stock, {
  isNewcomer = false,
  newcomerCap = 5,
  consolidateOnly = false,
  fillNewcomerSession = false,
  postPathExtra = false,
  sessionNewCount = 0,
} = {}) {
  if (consolidateOnly) return 0;
  const n = Math.max(0, count | 0);
  if (postPathExtra) {
    // Extra sitting after Today's path: leftover time, not leftover quota.
    // Newcomers and a full Learning pipe get 0 new; healthy mature get ≤2.
    if (isNewcomer) return 0;
    const learning = (stock?.learning || 0) + Math.max(0, sessionNewCount | 0);
    if (stock?.level && stock.level !== 'healthy') return 0;
    if (learning >= LEARNING_STOCK_ELEVATED) return 0;
    return Math.min(2, n);
  }
  if (fillNewcomerSession) return Math.max(0, count); // legacy long-round fill
  if (isNewcomer && !fillNewcomerSession) {
    // Stock can still tighten a newcomer who somehow accumulated a huge Learning pile.
    const fromStock = stock?.maxFreshAbsolute != null
      ? stock.maxFreshAbsolute
      : Math.ceil(n * (stock?.maxFreshFraction ?? 0.3));
    return Math.min(newcomerCap, fromStock, n);
  }
  if (!stock) return Math.ceil(n * 0.3);
  const fromFrac = Math.ceil(n * (stock.maxFreshFraction ?? 0.3));
  const capped = stock.maxFreshAbsolute != null
    ? Math.min(fromFrac, stock.maxFreshAbsolute)
    : fromFrac;
  return Math.max(0, Math.min(n, capped));
}

function matureSkill(card, evidence, skill) {
  const track = normalizeTrack(evidence?.skills?.[skill]);
  const srs = card?.[skill] || {};
  return track.strongPasses >= MASTERY_PASSES_PER_SKILL
    && track.firstStrongAt > 0
    && track.lastStrongAt - track.firstStrongAt >= MASTERY_MIN_SPAN_MS
    && (srs.repetitions || 0) >= MASTERY_PASSES_PER_SKILL
    && (srs.interval || 0) >= MASTERY_MIN_INTERVAL_DAYS;
}

export function isMeaningMastered(card) {
  const evidence = normalizeKnowledgeEvidence(card?.knowledgeEvidence);
  if (!evidence) return legacyMastered(card);
  if (!isMeaningLearned(card)) return false;
  return qualifyingMeaningProofSkills(card)
    .filter((skill) => matureSkill(card, evidence, skill)).length >= MASTERY_SKILL_COUNT;
}

export function meaningReviewState(card, now = Date.now()) {
  if (!isMeaningLearned(card)) return 'none';
  const evidence = normalizeKnowledgeEvidence(card?.knowledgeEvidence);
  if (evidence && MEANING_PROOF_SKILLS.some((skill) => {
    const track = evidence.skills[skill];
    return track && track.lastMissAt > 0 && track.lastMissAt >= track.lastStrongAt;
  })) return 'refresh';
  const proofSkills = qualifyingMeaningProofSkills(card);
  if (proofSkills.some((skill) => hasSrsSkill(card, skill) && (card[skill]?.nextReview || 0) <= now)) return 'due';
  return 'none';
}

/** Shared Meaning resolver used by Home, inventories and HSK gates. */
export function meaningKnowledgeState(card, { seen = false, learning = false, now = Date.now() } = {}) {
  const learned = isMeaningLearned(card);
  const mastered = isMeaningMastered(card);
  const evidence = normalizeKnowledgeEvidence(card?.knowledgeEvidence);
  const level = learned ? 'learned' : learning ? 'learning' : seen ? 'seen' : 'unseen';
  return {
    level,
    review: meaningReviewState(card, now),
    mastered,
    everMastered: !!evidence?.everMasteredAt || mastered || legacyMastered(card),
    source: evidence ? 'study' : (card ? 'legacy-study' : 'none'),
    proof: { complete: qualifyingMeaningProofSkills(card).length, required: LEARNED_SKILL_COUNT, tracks: qualifyingMeaningProofSkills(card) },
  };
}

/**
 * Attach one direct proof outcome to a completed, centrally-assessed interaction.
 * The caller is intentionally responsible for choosing the one certifying skill;
 * secondary/soft paths never call this function.
 */
export function recordMeaningProof(card, skill, quality, now = Date.now()) {
  if (!MEANING_PROOF_SKILLS.includes(skill) || !card || typeof card !== 'object') return card;
  const evidence = normalizeKnowledgeEvidence(card.knowledgeEvidence) || freshKnowledgeEvidence();
  const prior = normalizeTrack(evidence.skills[skill]);
  // Good/Easy are strong proof; Again is a miss; Hard is honest practice but
  // deliberately neither a strong proof nor a penalty to the reliability window.
  const outcome = quality >= 4 ? 1 : (quality < 3 ? 0 : null);
  if (outcome != null) prior.outcomes = [...prior.outcomes, outcome].slice(-PROOF_WINDOW_SIZE);
  if (outcome === 1) {
    prior.strongPasses += 1;
    if (!prior.firstStrongAt) prior.firstStrongAt = now;
    prior.lastStrongAt = now;
  } else if (outcome === 0) {
    prior.lastMissAt = now;
  }
  const nextEvidence = { ...evidence, skills: { ...evidence.skills, [skill]: prior } };
  const next = { ...card, knowledgeEvidence: nextEvidence };
  if (!nextEvidence.learnedAt && qualifyingMeaningProofSkills(next).length >= LEARNED_SKILL_COUNT) {
    next.knowledgeEvidence = { ...nextEvidence, learnedAt: now };
  }
  if (isMeaningMastered(next) && !next.knowledgeEvidence.everMasteredAt) {
    next.knowledgeEvidence = { ...next.knowledgeEvidence, everMasteredAt: now };
  }
  return next;
}

/** Additive load migration: preserve existing green achievements. */
export function backfillKnowledgeEvidence(card, now = Date.now()) {
  if (!card || typeof card !== 'object' || normalizeKnowledgeEvidence(card.knowledgeEvidence)) return card;
  if (!legacyMastered(card)) return card;
  return {
    ...card,
    knowledgeEvidence: {
      ...freshKnowledgeEvidence(),
      learnedAt: now,
      everMasteredAt: now,
    },
  };
}

/** Monotonic cloud/local union for compact proof records. */
export function mergeKnowledgeEvidence(a, b) {
  const A = normalizeKnowledgeEvidence(a);
  const B = normalizeKnowledgeEvidence(b);
  if (!A) return B;
  if (!B) return A;
  const skills = {};
  for (const skill of MEANING_PROOF_SKILLS) {
    const x = normalizeTrack(A.skills[skill]);
    const y = normalizeTrack(B.skills[skill]);
    const xPass = x.outcomes.reduce((sum, value) => sum + value, 0);
    const yPass = y.outcomes.reduce((sum, value) => sum + value, 0);
    const preferred = (y.strongPasses > x.strongPasses
      || (y.strongPasses === x.strongPasses && yPass > xPass)
      || (y.strongPasses === x.strongPasses && yPass === xPass && y.lastStrongAt > x.lastStrongAt)) ? y : x;
    if (x.outcomes.length || y.outcomes.length || x.strongPasses || y.strongPasses) {
      skills[skill] = {
        ...preferred,
        strongPasses: Math.max(x.strongPasses, y.strongPasses),
        firstStrongAt: [x.firstStrongAt, y.firstStrongAt].filter(Boolean).sort((m, n) => m - n)[0] || 0,
        lastStrongAt: Math.max(x.lastStrongAt, y.lastStrongAt),
        lastMissAt: Math.max(x.lastMissAt, y.lastMissAt),
      };
    }
  }
  const earliest = (...values) => values.filter(Boolean).sort((m, n) => m - n)[0] || 0;
  return {
    version: KNOWLEDGE_EVIDENCE_VERSION,
    skills,
    ...(earliest(A.learnedAt, B.learnedAt) ? { learnedAt: earliest(A.learnedAt, B.learnedAt) } : {}),
    ...(earliest(A.everMasteredAt, B.everMasteredAt) ? { everMasteredAt: earliest(A.everMasteredAt, B.everMasteredAt) } : {}),
  };
}

function soundBaseLevel(status) {
  if (status === 'passed') return 'learned';
  if (status === 'learning' || status === 'weak') return 'learning';
  if (status === 'heard') return 'seen';
  return 'unseen';
}

/** Map ear-ledger status to the shared state without inventing pronunciation data. */
export function soundKnowledgeState(status, { unitMastered = false } = {}) {
  const level = soundBaseLevel(status);
  return {
    level,
    review: status === 'weak' ? 'refresh' : 'none',
    mastered: !!unitMastered,
    everMastered: !!unitMastered,
    source: 'ear-training',
    proof: null,
  };
}

export function soundDisplayLabel(level) {
  return ({ unseen: 'Unheard', seen: 'Heard', learning: 'Learning', learned: 'Learned' })[level] || 'Unheard';
}
