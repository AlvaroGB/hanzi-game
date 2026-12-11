// ── Sound detail data (read-only) ───────────────────────────────────────────
// Examples, minimal pairs and recent accuracy for one Sound Map tile. Reads the
// Tone gym bank and the phonetics ledger; never writes progress.

import { SOUND_SETS, SYLLABLES, TONE_PAIRS } from '../constants/toneDrills.js';
import { parseSyllable } from './pinyinTone.js';

const PHONETICS_LEDGER_KEY = 'hanzi_phonetics_ledger';

export function playSoundId(id) {
  if (!id) return;
  import('./audio.js').then((m) => m.speakSyllable?.(id)).catch(() => {});
}

/** Element keys whose Tone gym trials count toward this tile. */
export function elementKeysFor(sel) {
  if (!sel) return [];
  if (sel.kind === 'tone' && sel.tone === 0) return ['1-0', '2-0', '3-0', '4-0'].map((p) => `pair:${p}`);
  if (sel.kind === 'initial') return sel.contrasts || [];
  return sel.key ? [sel.key] : [];
}

/** Recent Tone gym accuracy across the tile's elements (read-only). */
export function soundAccuracy(keys) {
  let right = 0;
  let tries = 0;
  try {
    const led = JSON.parse(localStorage.getItem(PHONETICS_LEDGER_KEY));
    const els = led && typeof led.elements === 'object' ? led.elements : {};
    for (const k of keys) {
      const w = Array.isArray(els[k]?.window) ? els[k].window : [];
      tries += w.length;
      right += w.filter(Boolean).length;
    }
  } catch { /* no ledger yet */ }
  return { right, tries };
}

function syllableChip(id) {
  const syl = SYLLABLES[id];
  if (!syl) return null;
  return { key: id, hanzi: syl.hanzi, pinyin: syl.pinyin, playId: id };
}

function pairChip(p) {
  return { key: p.id, hanzi: p.hanzi, pinyin: p.pinyin, playId: `pair-${p.id}` };
}

/** 2–3 example words / syllables for the tile, from the Tone gym bank only. */
export function soundExamples(sel) {
  if (!sel) return [];
  if (sel.kind === 'tone') {
    const match = sel.tone === 0
      ? (p) => /-0$/.test(p.pattern)
      : (p) => p.pattern.startsWith(`${sel.tone}-`);
    return TONE_PAIRS.filter(match).slice(0, 3).map(pairChip);
  }
  if (sel.kind === 'pair') {
    return TONE_PAIRS.filter((p) => p.pattern === sel.pattern).slice(0, 3).map(pairChip);
  }
  const ids = [];
  const sets = sel.kind === 'initial'
    ? (sel.contrasts || []).map((k) => SOUND_SETS.find((s) => s.id === k.slice(2))).filter(Boolean)
    : [SOUND_SETS.find((s) => s.id === sel.setId)].filter(Boolean);
  for (const set of sets) {
    for (const frame of set.frames || [set.options]) {
      for (const id of frame) {
        const syl = SYLLABLES[id];
        if (!syl || ids.includes(id)) continue;
        if (sel.kind === 'initial' && parseSyllable(syl.pinyin).initial !== sel.initial) continue;
        ids.push(id);
      }
    }
  }
  return ids.slice(0, 3).map(syllableChip).filter(Boolean);
}

/** Minimal pairs: what this sound gets confused with (A vs B rows). */
export function soundMinimalPairs(sel) {
  if (!sel) return [];
  if (sel.kind === 'tone') {
    if (sel.tone === 0) return [];
    return [1, 2, 3, 4]
      .filter((n) => n !== sel.tone)
      .map((n) => ({ key: `ma${n}`, a: syllableChip(`ma${sel.tone}`), b: syllableChip(`ma${n}`) }))
      .filter((r) => r.a && r.b);
  }
  if (sel.kind === 'initial') {
    return (sel.contrasts || []).slice(0, 3).map((k) => {
      const set = SOUND_SETS.find((s) => s.id === k.slice(2));
      const frame = (set?.frames || [set?.options || []])[0] || [];
      const mine = frame.find((id) => SYLLABLES[id] && parseSyllable(SYLLABLES[id].pinyin).initial === sel.initial);
      const other = frame.find((id) => id !== mine);
      return { key: k, a: syllableChip(mine), b: syllableChip(other) };
    }).filter((r) => r.a && r.b);
  }
  if (sel.kind === 'final') {
    const set = SOUND_SETS.find((s) => s.id === sel.setId);
    return (set?.frames || [set?.options || []]).slice(0, 3)
      .map((f, i) => ({ key: `${sel.setId}-${i}`, a: syllableChip(f[0]), b: syllableChip(f[1]) }))
      .filter((r) => r.a && r.b);
  }
  return [];
}
