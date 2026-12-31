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
export function planBatches(items, { skillOf, rng = Math.random, size = BATCH_SIZE, min = BATCH_MIN, max = BATCH_MAX, crossSkill = true } = {}) {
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
  let prev = null;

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

/**
 * Endless top-ups arrive a few cards at a time, so batching can't see the whole
 * session. This describes the run the queue currently ends on so the next top-up
 * can continue it (see extendBatches).
 * @param {Array<{mode:string, batchStart?:boolean, batchSize?:number, batchTarget?:number}>} pool
 * @returns {{mode:string, run:number, target:number}|null}
 */
export function endlessTailOf(pool) {
  const cards = (pool || []).filter((c) => c && c.mode && c.mode !== 'bloom-taste');
  if (!cards.length) return null;
  const mode = cards[cards.length - 1].mode;
  let i = cards.length - 1;
  while (i > 0 && cards[i - 1].mode === mode) i--;
  const head = cards[i];
  const target = head.batchTarget || head.batchSize || BATCH_SIZE;
  return { mode, run: cards.length - i, target: Math.min(BATCH_MAX, Math.max(BATCH_MIN, target)) };
}

/**
 * Batch a freshly drawn Endless chunk onto the end of a running session, IN PLACE:
 * the chunk's order is the Endless schedule (miss returns, cooldowns, new-word
 * trickle), so cards are only re-skinned, never moved. The current drill carries
 * on until its run reaches its target; then a new batch starts on the drill the
 * most remaining cards of the chunk can also do. Fixed cards (teach / new-word)
 * keep their place and don't break a run. Re-skinning follows planBatches' rules
 * (`altsFor` = renderable, unlocked, due on that skill; same reskin family).
 */
export function extendBatches(cards, tail, { isFixed, altsFor, rng = Math.random } = {}) {
  if (!Array.isArray(cards) || !cards.length) return cards || [];
  const altsOf = cards.map((c) => (isFixed && isFixed(c) ? [] : (altsFor ? altsFor(c) : [])));
  const can = (i, m) => {
    const c = cards[i];
    if (isFixed && isFixed(c)) return false;
    if (c.mode === m) return true;
    const fam = reskinFamily(c.mode);
    return !!fam && fam === reskinFamily(m) && altsOf[i].includes(m);
  };
  let mode = tail?.mode ?? null;
  let run = tail?.run ?? 0;
  let target = tail?.target ?? BATCH_SIZE;
  return cards.map((c, i) => {
    if (isFixed && isFixed(c)) return c;
    if (mode && run < target && can(i, mode)) {
      run += 1;
      return c.mode === mode ? c : { ...c, mode };
    }
    // New batch: the drill (other than the one just finished) the most of the
    // rest of this chunk can also run; ties keep the card's own drill.
    const fam = reskinFamily(c.mode);
    const opts = [c.mode, ...(fam ? altsOf[i].filter((m) => reskinFamily(m) === fam) : [])]
      .filter((m, k, a) => a.indexOf(m) === k && m !== mode);
    if (!opts.length) { run += 1; return c; }
    let best = opts[0];
    let bestN = -1;
    for (const m of opts) {
      let n = 0;
      for (let j = i; j < cards.length && n < BATCH_MAX; j++) if (can(j, m)) n += 1;
      if (n > bestN) { best = m; bestN = n; }
    }
    const roll = rng();
    target = Math.min(BATCH_MAX, Math.max(BATCH_MIN, BATCH_SIZE + (roll < 1 / 3 ? -1 : roll < 2 / 3 ? 0 : 1)));
    mode = best;
    run = 1;
    return { ...c, mode: best, batchTarget: target };
  });
}
