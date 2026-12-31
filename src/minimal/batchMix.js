// ============================================================
// SMART MIX MINI-BATCHES
// ------------------------------------------------------------
// Smart Mix used to pick a drill per card and actively avoid repeating the
// previous one, so the task changed almost every card (~8 switches per 20).
// Sessions now run in mini-batches: one drill for about 3–5 cards (default 4),
// then a different drill — never the same drill twice in a row as a batch.
//
// The batch's drill is chosen first (from the drills SRS assigned to the
// remaining cards, scored by how many cards it can hold), then filled:
//   1. cards already assigned that drill,
//   2. cards whose assigned drill trains the SAME skill and that can render it
//      (re-moded: the same skill track is graded, so SRS balance holds),
//   3. only to reach the minimum, cards whose word is due on that drill's
//      skill too (cross-skill, still a due track).
// Deliberately injected or curated drills (writing, phonetics, grammar,
// register, discrimination cameos…) are never re-moded in or out; they form
// their own short batch when they occur.
//
// Pure: the caller supplies each card's re-mode targets (`alts`, already
// filtered by canRenderMode and the unlock ladder) and the skill of a mode.
// ============================================================

export const BATCH_MIN = 3;
export const BATCH_SIZE = 4;
export const BATCH_MAX = 5;

/**
 * Re-skin families: a batch may move a card between modes of the SAME family
 * (and, for the main family, only within the same skill unless topping up to the
 * minimum). Modes in no family are never re-skinned — they were injected on
 * purpose (writing pacing, grammar blend, nemesis look-alikes, curated register…).
 */
export const FLEX_MODES = new Set([
  'recall', 'reading', 'listening', 'production', 'recall-produce', 'char-meaning',
  'cloze', 'context', 'antonym', 'synonym', 'measure-word', 'word-family',
  'char-pick', 'assemble-word', 'listen-sentence', 'listen-choice', 'dictation',
  'sentence-builder', 'speed-reading', 'sentence-shadow', 'collocation', 'component-build',
]);
/** Tone drills swap among themselves (the phonetics budget stays one per card). */
export const TONE_MODES = new Set(['phonetics', 'tone-marks']);

export function reskinFamily(mode) {
  if (FLEX_MODES.has(mode)) return 'flex';
  if (TONE_MODES.has(mode)) return 'tones';
  return null;
}

function pickWeighted(items, weight, rng) {
  const ws = items.map((x) => Math.max(0, weight(x)));
  const sum = ws.reduce((a, b) => a + b, 0);
  if (sum <= 0) return items[0];
  let r = rng() * sum;
  for (let i = 0; i < items.length; i++) {
    r -= ws[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

/**
 * @param {Array<{ card:{word,mode}, alts:string[], dueSkills?:string[] }>} items graded cards, serve order
 * @param {{ skillOf:(mode)=>string, rng?:()=>number, size?:number, min?:number, max?:number }} opts
 * @returns {Array<object>} cards (new objects) with `mode` possibly re-skinned and
 *   `batchStart` / `batchSize` on each batch's first card.
 */
export function planBatches(items, { skillOf, rng = Math.random, size = BATCH_SIZE, min = BATCH_MIN, max = BATCH_MAX, crossSkill = true, prev: startPrev = null } = {}) {
  if (!Array.isArray(items) || !items.length) return [];
  const skill = (m) => (skillOf ? skillOf(m) : m);
  let rem = items.map((it, i) => ({ ...it, i, alts: it.alts || [] }));
  const canFill = (r, M) => {
    const fam = reskinFamily(r.card.mode);
    return !!fam && fam === reskinFamily(M) && r.alts.includes(M);
  };
  const sameSkillFill = (r, M) => r.card.mode !== M && canFill(r, M) && skill(r.card.mode) === skill(M);
  const crossFill = (r, M) => r.card.mode !== M && canFill(r, M) && skill(r.card.mode) !== skill(M)
    && (!r.dueSkills || r.dueSkills.includes(skill(M)));
  const batches = [];
  let prev = startPrev;

  while (rem.length) {
    let modes = [...new Set(rem.map((r) => r.card.mode))].filter((m) => m !== prev);
    if (!modes.length) {
      // Only the previous batch's drill is left: re-skin into another drill if
      // the cards allow it, else extend that batch (never two batches of one drill).
      // A re-skinned batch must itself reach the minimum; a short tail just
      // extends the previous batch instead of becoming a 1–2 card "new task".
      const alt = rem.length < min ? [] : [...new Set(rem.flatMap((r) => r.alts))].filter((m) => m !== prev
        && rem.filter((r) => canFill(r, m)).length >= min);
      if (alt.length) modes = alt;
      else if (!batches.length) modes = [...new Set(rem.map((r) => r.card.mode))];
      else {
        const last = batches[batches.length - 1];
        last.push(...rem.map((r) => ({ ...r.card, __src: r })));
        rem = [];
        break;
      }
    }
    const cap = (M) => {
      const same = rem.filter((r) => r.card.mode === M).length;
      const fill = rem.filter((r) => sameSkillFill(r, M)).length;
      return { same, fill, total: same + fill };
    };
    const scored = modes.map((M) => ({ M, ...cap(M) }));
    const roomy = scored.filter((s) => s.total >= min);
    const choice = pickWeighted(roomy.length ? roomy : scored, (s) => (s.same + 0.6 * s.fill + 0.1) ** 2, rng);
    const M = choice.M;

    const roll = rng();
    let target = Math.min(max, Math.max(min, size + (roll < 1 / 3 ? -1 : roll < 2 / 3 ? 0 : 1)));
    const taken = new Set();
    const take = (pred, limit) => {
      for (const r of rem) {
        if (taken.size >= limit) break;
        if (!taken.has(r.i) && pred(r)) taken.add(r.i);
      }
    };
    take((r) => r.card.mode === M, target);
    take((r) => sameSkillFill(r, M), target);
    if (crossSkill) take((r) => crossFill(r, M), Math.min(target, min));
    // Don't strand 1–2 cards of this drill for a later tiny batch: absorb them.
    const strand = rem.filter((r) => !taken.has(r.i) && r.card.mode === M).length;
    if (strand > 0 && strand <= 2 && taken.size + strand <= max) {
      take((r) => r.card.mode === M, taken.size + strand);
      target = taken.size;
    }
    const batch = rem.filter((r) => taken.has(r.i)).map((r) => ({ ...r.card, mode: M, __src: r }));
    batches.push(batch);
    rem = rem.filter((r) => !taken.has(r.i));
    prev = M;
  }

  // Tidy short batches: a card stranded in a batch below the minimum moves into
  // another batch that can host it (room left, drill renderable for the word),
  // then empty batches drop out and neighbours of one drill merge.
  for (let bi = 0; bi < batches.length; bi++) {
    const b = batches[bi];
    if (b.length >= min) continue;
    for (let k = b.length - 1; k >= 0; k--) {
      const c = b[k];
      const src = c.__src;
      if (!src || !reskinFamily(src.card.mode)) continue;
      const host = batches.find((o, oi) => oi !== bi && o.length >= min && o.length < max
        && (o[0].mode === src.card.mode || canFill(src, o[0].mode))
        && (o[0].mode === src.card.mode || skill(o[0].mode) === skill(src.card.mode)));
      if (!host) continue;
      host.push({ ...c, mode: host[0].mode });
      b.splice(k, 1);
    }
  }
  const merged = [];
  for (const b of batches) {
    if (!b.length) continue;
    const last = merged[merged.length - 1];
    if (last && last[0].mode === b[0].mode) last.push(...b);
    else merged.push(b);
  }

  const out = [];
  for (const b of merged) {
    b.forEach((c, j) => {
      const card = { ...c };
      delete card.batchStart;
      delete card.batchSize;
      delete card.__src;
      if (j === 0) { card.batchStart = true; card.batchSize = b.length; }
      out.push(card);
    });
  }
  return out;
}

/**
 * Batch a session while teach cards (new words) and other fixed cards keep
 * their own rhythm: they are lifted out, the rest is batched, and each fixed
 * card goes back in at the batch boundary nearest its original position.
 *
 * @param {Array<{word,mode}>} cards
 * @param {{ isFixed:(card)=>boolean, altsFor:(card)=>string[], dueSkillsFor?:(card)=>string[], skillOf:(m)=>string, rng?:()=>number }} opts
 */
export function batchSession(cards, { isFixed, altsFor, dueSkillsFor, skillOf, rng = Math.random } = {}) {
  if (!Array.isArray(cards) || cards.length < 2) return cards || [];
  const fixed = [];
  const items = [];
  cards.forEach((c, i) => {
    if (isFixed && isFixed(c)) fixed.push({ c, at: i / cards.length });
    else items.push({ card: c, alts: altsFor ? altsFor(c) : [], dueSkills: dueSkillsFor ? dueSkillsFor(c) : undefined });
  });
  const graded = planBatches(items, { skillOf, rng });
  if (!fixed.length) return graded;
  // Re-insert fixed cards at batch boundaries (never inside a batch).
  const out = [];
  let f = 0;
  const total = cards.length;
  graded.forEach((c, i) => {
    if (c.batchStart) {
      while (f < fixed.length && fixed[f].at <= (out.length) / total) out.push(fixed[f++].c);
    }
    out.push(c);
    void i;
  });
  while (f < fixed.length) out.push(fixed[f++].c);
  return out;
}

// Endless blocks are a little longer than the opening batches: the learner is
// settled in and a refill can see a wide window of unseen cards.
export const ENDLESS_BATCH = { min: 4, size: 5, max: 6 };
/** Unseen cards kept queued (Endless, mixed sittings) so a whole block can form. */
export const ENDLESS_HEADROOM_MIXED = 8;

/**
 * Regroup the UNSEEN part of an Endless queue (cards at index >= `from`) into
 * same-drill blocks, continuing the block the seen part ends on.
 *
 * Only cards that are safe to move take part: first showings of a word that were
 * annotated by pickPool (`endlessAlts`) and are not teach/new-word cards
 * (`endlessFixed`), not Sentence Bloom cameos, and not duplicated elsewhere in the
 * queue (so a missed word's one return keeps its scheduled position). Every other
 * card stays exactly where it is; movable cards only trade places among the
 * movable slots, and are re-skinned only within the `endlessAlts` pickPool allowed
 * (renderable, unlocked, due on that skill). Card count and word set are unchanged.
 */
export function regroupUnseen(pool, from, { skillOf, rng = Math.random } = {}) {
  if (!Array.isArray(pool) || from >= pool.length) return pool;
  const seenIds = new Map();
  pool.forEach((c) => { const id = c?.word?.id; if (id != null) seenIds.set(id, (seenIds.get(id) || 0) + 1); });
  const slots = [];
  for (let i = Math.max(0, from); i < pool.length; i++) {
    const c = pool[i];
    if (c && c.endlessAlts && !c.endlessFixed && c.mode !== 'bloom-taste' && seenIds.get(c.word?.id) === 1) slots.push(i);
  }
  if (slots.length < 2) return pool;
  const tail = endlessTailOf(pool.slice(0, Math.max(0, from)));
  const { min, max } = ENDLESS_BATCH;
  // 1) cards that can carry on the block the seen part ends on.
  let mode = tail?.mode ?? null;
  let run = tail?.run ?? 0;
  const target = Math.max(tail?.target ?? 0, min);
  const lead = [];
  const rest = [];
  for (const i of slots) {
    const c = pool[i];
    const fam = reskinFamily(c.mode);
    if (mode && run < target && run < max && (c.mode === mode || (fam && fam === reskinFamily(mode) && c.endlessAlts.includes(mode)))) {
      lead.push(c.mode === mode ? c : { ...c, mode });
      run += 1;
    } else rest.push(c);
  }
  // 2) the rest into fresh blocks that start on a different drill.
  const items = rest.map((c) => ({ card: c, alts: c.endlessAlts, dueSkills: undefined }));
  const planned = planBatches(items, { skillOf, rng, prev: lead.length ? mode : (tail?.mode ?? null), ...ENDLESS_BATCH, crossSkill: false });
  const moved = [...lead, ...planned];
  const out = pool.slice();
  // Header flags (batchStart/batchSize) belong to the opening pool only.
  const cleaned = moved.map((c) => { const o = { ...c }; delete o.batchStart; delete o.batchSize; return o; });
  slots.forEach((slot, n) => { out[slot] = cleaned[n]; });
  return out;
}

export function endlessTailOf(pool) {
  const cards = (pool || []).filter((c) => c && c.mode && c.mode !== 'bloom-taste');
  if (!cards.length) return null;
  const mode = cards[cards.length - 1].mode;
  let i = cards.length - 1;
  while (i > 0 && cards[i - 1].mode === mode) i--;
  return { mode, run: cards.length - i, target: ENDLESS_BATCH.size };
}
