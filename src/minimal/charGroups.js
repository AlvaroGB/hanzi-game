// ── Character browse lenses (groups + components) ────────────────────────────
// Orthogonal to Learning status. Groups are curated semantic sets; components
// come from radicals.js (HSK-relevant radical families).
//
// Goal: help learners prioritise high-leverage parts (口 人 水 …) and study
// related glyphs together instead of only by frequency rank.

import RADICAL_DEFS from '../constants/radicals.js';
import { CHAR_BY_GLYPH, CHAR_LIST } from '../constants/charFrequency.js';

// ── Semantic / functional groups ─────────────────────────────────────────────
// Explicit sets: more reliable than keyword-matching glosses for HSK glyphs.
const GROUP_RAW = [
  {
    key: 'blocks',
    label: 'Building blocks',
    blurb: 'High-leverage components — learn these first to unlock many compounds.',
    // filled from radicals below
    chars: null,
  },
  {
    key: 'known-parts',
    label: 'Parts known',
    blurb: 'Characters whose components are already Learning or Learned.',
    // dynamic — resolved at filter time via knownPartsSet
    dynamic: 'known-parts',
  },
  {
    key: 'numbers',
    label: 'Numbers',
    blurb: 'Digits and quantity words.',
    chars: '一二三四五六七八九十百千万半两零第几',
  },
  {
    key: 'people',
    label: 'People',
    blurb: 'Pronouns, persons, and family.',
    chars: '人你我他她它们谁爸妈子女兄姐弟妹爷奶叔伯舅哥姐朋友',
  },
  {
    key: 'time',
    label: 'Time',
    blurb: 'Days, seasons, and clocks.',
    chars: '年月日时分秒早晚今明昨春夏秋冬星期点刻候期',
  },
  {
    key: 'direction',
    label: 'Direction',
    blurb: 'Space and orientation.',
    chars: '上下左右东西南北中前后里外旁边边远近',
  },
  {
    key: 'body',
    label: 'Body',
    blurb: 'Body parts and senses.',
    chars: '口手心目头足耳鼻脸脚腿脑身发牙嘴背',
  },
  {
    key: 'nature',
    label: 'Nature',
    blurb: 'Elements, weather, and landscape.',
    chars: '水火木土日日月风雨山石田天空气云雪花草树',
  },
  {
    key: 'food',
    label: 'Food',
    blurb: 'Eating and drinking.',
    chars: '米食饭菜鱼肉茶酒水汤果吃喝',
  },
  {
    key: 'place',
    label: 'Place',
    blurb: 'Locations and buildings.',
    chars: '家店校院馆场门国城省市路街房楼园',
  },
  {
    key: 'function',
    label: 'Function',
    blurb: 'Particles and high-frequency glue.',
    chars: '的了是在不也都很就着过吗呢吧啊把被给对和与',
  },
  {
    key: 'size',
    label: 'Size & quality',
    blurb: 'Big/small, more/less, good/bad.',
    chars: '大小多少长短高低新旧好坏快慢远近轻重',
  },
  {
    key: 'colors',
    label: 'Colors',
    blurb: 'Basic colour words.',
    chars: '红黄蓝绿白黑紫粉灰',
  },
];

/** Build set of map glyphs that are radical “standalone” forms (building blocks). */
function buildingBlockChars() {
  const out = new Set();
  for (const def of Object.values(RADICAL_DEFS)) {
    if (def.hz && CHAR_BY_GLYPH[def.hz]) out.add(def.hz);
    // Prefer canonical form when it is on the map (e.g. 手 not only 扌)
  }
  return out;
}

const BLOCKS = buildingBlockChars();

/** @type {{ key: string, label: string, blurb?: string, set?: Set<string>, dynamic?: string }[]} */
export const CHAR_GROUPS = GROUP_RAW.map((g) => {
  if (g.key === 'blocks') {
    return { ...g, set: BLOCKS };
  }
  if (g.dynamic) {
    return { key: g.key, label: g.label, blurb: g.blurb, dynamic: g.dynamic };
  }
  const set = new Set();
  for (const ch of g.chars) {
    if (CHAR_BY_GLYPH[ch]) set.add(ch);
  }
  return { key: g.key, label: g.label, blurb: g.blurb, set };
}).filter((g) => g.dynamic || (g.set && g.set.size > 0));

export const CHAR_GROUP_BY_KEY = Object.fromEntries(CHAR_GROUPS.map((g) => [g.key, g]));

/**
 * Component families for the radical picker, ordered by how many map glyphs
 * they unlock (highest leverage first).
 */
export const CHAR_COMPONENTS = Object.entries(RADICAL_DEFS)
  .map(([key, def]) => {
    const members = (def.chars || []).filter((c) => CHAR_BY_GLYPH[c]);
    const set = new Set(members);
    // Ensure the radical itself is included when it lives on the frequency map
    if (def.hz && CHAR_BY_GLYPH[def.hz]) set.add(def.hz);
    return {
      key,
      hz: def.hz,
      form: def.form || null,
      meaning: (def.meaning || '').split('/')[0].trim(),
      mnemonic: def.mnemonic || '',
      set,
      count: set.size,
    };
  })
  .filter((c) => c.count > 0)
  .sort((a, b) => b.count - a.count || a.hz.localeCompare(b.hz, 'zh'));

export const CHAR_COMPONENT_BY_KEY = Object.fromEntries(
  CHAR_COMPONENTS.map((c) => [c.key, c]),
);

/**
 * Does this frequency-list item pass the group + component lenses?
 * @param {{ char: string }} item
 * @param {{ groupKey?: string|null, radicalKey?: string|null, knownPartsSet?: Set<string>|null }} lenses
 */
export function charPassesLenses(item, lenses = {}) {
  const { groupKey = null, radicalKey = null, knownPartsSet = null } = lenses;
  if (groupKey && groupKey !== 'all') {
    const g = CHAR_GROUP_BY_KEY[groupKey];
    if (g) {
      if (g.dynamic === 'known-parts') {
        if (!knownPartsSet || !knownPartsSet.has(item.char)) return false;
      } else if (g.set && !g.set.has(item.char)) {
        return false;
      }
    }
  }
  if (radicalKey) {
    const c = CHAR_COMPONENT_BY_KEY[radicalKey];
    if (c && !c.set.has(item.char)) return false;
  }
  return true;
}

/** Count how many of CHAR_LIST match a group (ignoring status/range). */
export function groupMemberCount(groupKey, knownPartsSet = null) {
  if (!groupKey || groupKey === 'all') return CHAR_LIST.length;
  const g = CHAR_GROUP_BY_KEY[groupKey];
  if (!g) return 0;
  if (g.dynamic === 'known-parts') return knownPartsSet ? knownPartsSet.size : 0;
  return g.set ? g.set.size : 0;
}
