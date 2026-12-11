// ── Tale comprehension questions — pure helpers ──────────────────────────────
// Every story in stories.json carries `questions: [{ q, options, answerIndex }]`.
// Most were authored with the right answer first (answerIndex 0), so options
// MUST be shuffled before they're shown. The shuffle is seeded (story id +
// question index + attempt) so a given attempt is stable across re-renders and
// testable, while a retake gets a fresh order. Nothing here writes SRS.

// FNV-1a → 32-bit seed.
export function hashSeed(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// mulberry32 PRNG: small, fast, good enough for ordering four options.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A usable question: text, ≥2 options, an in-range answerIndex. */
export function isValidQuestion(q) {
  return !!q && typeof q.q === 'string' && q.q.trim() !== ''
    && Array.isArray(q.options) && q.options.length >= 2
    && Number.isInteger(q.answerIndex)
    && q.answerIndex >= 0 && q.answerIndex < q.options.length;
}

/**
 * Fisher–Yates shuffle of one question's options, seeded.
 * @returns {{ q: string, options: string[], answerIndex: number }}
 */
export function shuffleQuestion(question, seed) {
  const next = rng(typeof seed === 'number' ? seed : hashSeed(seed));
  const order = question.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return {
    q: question.q,
    options: order.map((i) => question.options[i]),
    answerIndex: order.indexOf(question.answerIndex),
  };
}

/** The story's valid questions, each with its options shuffled for `attempt`. */
export function quizForStory(story, attempt = 0) {
  const qs = Array.isArray(story?.questions) ? story.questions.filter(isValidQuestion) : [];
  return qs.map((q, i) => shuffleQuestion(q, `${story.id}:${i}:${attempt}`));
}

/** Tally of answers ({ [questionIndex]: pickedOptionIndex }) against a quiz. */
export function scoreQuiz(quiz, answers) {
  let correct = 0;
  quiz.forEach((q, i) => { if (answers?.[i] === q.answerIndex) correct++; });
  return { correct, total: quiz.length };
}
