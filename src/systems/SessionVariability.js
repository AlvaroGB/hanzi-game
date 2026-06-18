// ============================================================
// SESSION VARIABILITY — reduces drill monotony without
// changing SRS urgency ordering.
// ============================================================
// Only affects: drill TYPE presentation order and session feel.
// SRS-driven urgency → which cards are selected and in what
// priority remains fully intact.

export const DRILL_TYPES = ['activeRecall', 'reading', 'listening', 'writing', 'production', 'phonetics'];

// ── Session personality types ─────────────────────────────────
// Shifts drill emphasis without overriding SRS.
// Does NOT change which drill types appear — only their order
// and relative emphasis within the session.

export const SESSION_PERSONALITIES = {
  balanced: null, // normal balanced mix
  // Heavy on production/writing — good for active learners
  productive: { production: 1.5, writing: 1.3, recall: 0.8 },
  // Heavy on listening — commutes, passive sessions
  listening: { listening: 1.8, reading: 0.9 },
  // Light review — new words emphasis, good for daily catch-up
  discovery: { recall: 0.6, reading: 0.8, listening: 0.8, production: 1.5, writing: 1.2 },
  // Writing-focused — practice hanzi writing
  writing: { writing: 2.0, production: 1.2 },
  // Phonetics-heavy — tone and sound discrimination focus
  phonetics: { phonetics: 2.0, listening: 1.3 },
};

// ── Pick personality based on time of day and streak ──────────
// Morning (6-10): discovery (new words, lighter)
// Evening (18-22): productive or writing
// Late night (22+): listening (passive)
// Streak > 30: productive boost
// Streak < 3: discovery (build habit)
export const pickSessionPersonality = (studiedCount, streakDays = 0) => {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 10) return SESSION_PERSONALITIES.discovery;
  if (hour >= 18 && hour < 22) {
    return streakDays > 30
      ? SESSION_PERSONALITIES.productive
      : SESSION_PERSONALITIES.writing;
  }
  if (hour >= 22 || hour < 6) return SESSION_PERSONALITIES.listening;
  return SESSION_PERSONALITIES.balanced;
};

// ── Skill urgency score from a batch object ──────────────────
// Used to group batches by urgency so only same-urgency batches
// are shuffled together (preserves SRS priority ordering).
const batchUrgencyScore = (batch, srsMap) => {
  if (!batch.cards || batch.cards.length === 0) return 0;
  // Average overdue days across this batch's cards
  let total = 0;
  for (const card of batch.cards) {
    const entry = srsMap[card.id];
    if (!entry) { total += 0; continue; }
    const skillCard = entry[batch.skill];
    if (!skillCard || !skillCard.nextReview) { total += 99; continue; }
    total += Math.max(0, (Date.now() - skillCard.nextReview) / 86400000);
  }
  return total / batch.cards.length;
};

// ── Apply personality to reorder batches ─────────────────────
// Shuffles batches that are "tied" in urgency (same priority tier).
// Personality skews the effective urgency scores so that
// personality-preferred drills tend to come earlier in the session.
// Returns a new reordered batches array (does not mutate input).
export const reorderBatchesByPersonality = (batches, personality, srsMap) => {
  if (!batches || batches.length <= 1) return batches;
  if (!personality) return batches;

  // Assign each batch a tie-breaking key that personality can skew
  const withUrgency = batches.map((b, idx) => ({
    batch: b,
    urgency: batchUrgencyScore(b, srsMap),
    personalityBias: personality[b.skill] || 1.0,
    originalIndex: idx,
  }));

  // Sort by: urgency desc, then by personality-biased score desc,
  // then by originalIndex asc (stable for same-urgency batches)
  const sorted = [...withUrgency].sort((a, b) => {
    if (b.urgency !== a.urgency) return b.urgency - a.urgency;
    const scoreA = a.urgency * a.personalityBias;
    const scoreB = b.urgency * b.personalityBias;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return a.originalIndex - b.originalIndex;
  });

  return sorted.map(s => s.batch);
};

// ── Apply personality bias to card scoring within batches ─────
// Called when building the study session to bias which cards
// get selected first when urgencies are nearly equal.
// Does NOT change the SRS ordering — only tiebreaking.
export const applyPersonalityBias = (cardScores, personality) => {
  if (!personality) return cardScores;
  return cardScores.map(cs => ({
    ...cs,
    score: cs.score * (personality[cs.drillType] || 1.0),
  }));
};

// ── Drill type shuffle with personality weighting ────────────
// Returns a shuffled ordering of drill types, biased by personality.
// Used for the mode picker ordering when user hasn't chosen yet.
export const getShuffledDrillTypes = (personality = null) => {
  const types = [...DRILL_TYPES];
  // Fisher-Yates with personality-weighted swap probability
  for (let i = types.length - 1; i > 0; i--) {
    const weight = personality ? (personality[types[i]] || 1.0) : 1.0;
    // Higher weight → more likely to end up in earlier positions
    // Use weight to widen the random range (higher weight = more positions eligible for swap)
    const maxJ = Math.max(1, Math.floor((i + 1) * Math.min(weight, 2.0)));
    const j = Math.floor(Math.random() * maxJ);
    [types[i], types[j]] = [types[j], types[i]];
  }
  return types;
};

// ── Describe the session personality ─────────────────────────
export const getPersonalityLabel = (personality) => {
  if (!personality) return 'Balanced';
  const entries = Object.entries(SESSION_PERSONALITIES);
  for (const [name, p] of entries) {
    if (p === personality) {
      const labels = {
        balanced: 'Balanced',
        productive: 'Productive',
        listening: 'Listening',
        discovery: 'Discovery',
        writing: 'Writing',
        phonetics: 'Phonetics',
      };
      return labels[name] || name;
    }
  }
  return 'Balanced';
};