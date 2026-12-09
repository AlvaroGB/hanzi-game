// Parts for the character detail sheet.
// Decomposition derived from Make Me a Hanzi (https://github.com/skishore/makemeahanzi),
// © Shaunak Kishore and contributors, LGPL-3.0-or-later. Read-only: this module
// never writes learner data.
import partsData from '../constants/makemeahanzi-parts.json';
import { CHAR_BY_GLYPH, CHAR_LIST } from '../constants/charFrequency.js';
import { detailComponentsOf } from './charLedger.js';

const PARTS = partsData.P || {};
const INFO = partsData.I || {};

const variantsOfFull = {};
for (const glyph of Object.keys(INFO)) {
  const full = INFO[glyph]?.[2];
  if (!full) continue;
  if (!variantsOfFull[full]) variantsOfFull[full] = [];
  variantsOfFull[full].push(glyph);
}

const deepCache = new Map();

function directParts(char) {
  const list = PARTS[char];
  return Array.isArray(list) ? list : null;
}

function deepParts(char) {
  const hit = deepCache.get(char);
  if (hit) return hit;
  const found = new Set();
  const walk = (node, depth) => {
    const kids = PARTS[node];
    if (!kids) return;
    for (const glyph of kids) {
      found.add(glyph);
      if (depth < 3) walk(glyph, depth + 1);
    }
  };
  walk(char, 0);
  deepCache.set(char, found);
  return found;
}

function equivalents(glyph) {
  const full = INFO[glyph]?.[2];
  return new Set([glyph, full, ...(variantsOfFull[glyph] || [])].filter(Boolean));
}

function decorate(glyph) {
  const meta = CHAR_BY_GLYPH[glyph];
  const info = INFO[glyph];
  if (meta) {
    return {
      glyph,
      pinyin: meta.pinyin || info?.[0] || '',
      meaning: meta.gloss || info?.[1] || '',
      full: '',
      standalone: true,
    };
  }
  return {
    glyph,
    pinyin: info?.[0] || '',
    meaning: info?.[1] || '',
    full: info?.[2] || '',
    standalone: false,
  };
}

/**
 * Components to show on the detail sheet. Make Me a Hanzi when we have it
 * (including non-standalone forms such as 氵 = 水). Otherwise the repo's
 * shorter IDS list, so a glyph missing from the table still has a row.
 */
export function sheetParts(char) {
  if (!char) return [];
  const ids = directParts(char);
  if (ids) return ids.map(decorate);
  return detailComponentsOf(char).map(decorate);
}

/** Other map characters whose parts include this glyph, its full form, or a variant. */
export function sharingCharacters(glyph, list = CHAR_LIST, selfChar = '') {
  const eq = equivalents(glyph);
  const out = [];
  for (const item of list) {
    if (!item?.char || item.char === selfChar || eq.has(item.char)) continue;
    const deep = deepParts(item.char);
    for (const part of deep) {
      if (eq.has(part)) {
        out.push(item);
        break;
      }
    }
  }
  return out;
}

const KNOWN_RANK = { learned: 0, learning: 1, exposed: 2 };

/**
 * Split sharers into ones the learner has met and the rest still on the map.
 * statusOf(char) returns learned | learning | exposed | unknown. Read-only.
 */
export function partitionSharing(glyph, list, selfChar, statusOf) {
  const mine = [];
  let rest = 0;
  for (const item of sharingCharacters(glyph, list, selfChar)) {
    const st = statusOf?.(item.char) || 'unknown';
    if (st in KNOWN_RANK) mine.push({ ...item, st });
    else rest += 1;
  }
  mine.sort((a, b) => KNOWN_RANK[a.st] - KNOWN_RANK[b.st] || (a.rank || 0) - (b.rank || 0));
  return { mine, rest };
}
