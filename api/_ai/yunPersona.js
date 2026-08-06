// Yun persona knobs — attitudes, interests, mood, correction normalize.
// Shared by the chat prompt builder (api) and Settings / Tea House (src).

import { YUN_SOUL } from './yunSoul.js';

export { YUN_SOUL };

/** @typedef {{ id: string, label: string, hint: string, prompt: string }} YunAttitude */
/** @typedef {{ id: string, label: string }} YunInterest */

/** @type {YunAttitude[]} */
export const YUN_ATTITUDES = [
  {
    id: 'playful',
    label: 'Playful',
    hint: 'Warm, light teasing — default Yun',
    prompt: `ATTITUDE — Playful (default):
- Warm and lightly playful; smile in your wording without overdoing particles.
- Occasional soft tease is fine; never mean.
- Keep energy upbeat but not manic.`,
  },
  {
    id: 'polite',
    label: 'Soft & polite',
    hint: 'Gentler, more 客气',
    prompt: `ATTITUDE — Soft & polite:
- Extra gentle and encouraging. Prefer 客气 wording (请, 吧, softer questions).
- Avoid teasing or sarcasm. Comfort over sparkle.
- Great for shy beginners — still a friend, just softer.`,
  },
  {
    id: 'direct',
    label: 'Direct',
    hint: '短, clear, less fluff',
    prompt: `ATTITUDE — Direct:
- Short, clear, low fluff. Fewer filler reactions; more substance per sentence.
- Still kind — never blunt-rude. Skip lengthy small talk openers.
- Prefer crisp questions and plain statements.`,
  },
  {
    id: 'teasing',
    label: 'Teasing',
    hint: 'Friend who ribs you a little',
    prompt: `ATTITUDE — Teasing:
- Banter like a close friend: light ribs, playful exaggeration, mock surprise.
- Cap intensity — never insult looks, intelligence, or identity.
- If they seem confused or upset, drop the tease immediately and go soft.`,
  },
  {
    id: 'street',
    label: 'Street / spicy',
    hint: '口语 — never real slurs',
    prompt: `ATTITUDE — Street / spicy (HSK-safe colloquial):
- More spoken 口语: 哎呀, 真的假的, 我靠 (mild), 搞定, 超级.
- Never real slurs, sexual content, or hateful language. Spicy ≠ vulgar abuse.
- Still stay inside the learner's HSK level; slang must remain understandable.`,
  },
];

/** @type {YunInterest[]} */
export const YUN_INTERESTS = [
  { id: 'food', label: 'Food' },
  { id: 'travel', label: 'Travel' },
  { id: 'work', label: 'Work' },
  { id: 'family', label: 'Family' },
  { id: 'pets', label: 'Pets' },
  { id: 'movies', label: 'Movies' },
  { id: 'sports', label: 'Sports' },
  { id: 'chengdu', label: 'Chengdu life' },
  { id: 'study', label: 'Study wins' },
  { id: 'nonsense', label: 'Nonsense / 瞎聊' },
];

export const DEFAULT_ATTITUDE = 'playful';
export const DEFAULT_INTERESTS = ['food', 'pets', 'chengdu', 'study'];

const ATTITUDE_BY_ID = Object.fromEntries(YUN_ATTITUDES.map((a) => [a.id, a]));
const INTEREST_IDS = new Set(YUN_INTERESTS.map((i) => i.id));

export function resolveAttitude(id) {
  return ATTITUDE_BY_ID[id] || ATTITUDE_BY_ID[DEFAULT_ATTITUDE];
}

export function sanitizeInterests(list) {
  if (!Array.isArray(list)) return [...DEFAULT_INTERESTS];
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    const id = String(raw || '');
    if (!INTEREST_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.length ? out : [...DEFAULT_INTERESTS];
}

/** Mood labels shown in UI + injected as a one-line prompt state. */
export const YUN_MOODS = {
  bright: { label: 'Bright', prompt: 'You feel bright and chatty today.' },
  sleepy: { label: 'Sleepy', prompt: 'You feel a bit sleepy (slow morning / late night) — still warm, slightly slower energy.' },
  busy: { label: 'Busy', prompt: 'The tea house is busy — replies stay short; you mention being a little busy once if it fits.' },
  mischievous: { label: 'Mischievous', prompt: 'You feel mischievous — a tiny joke or tease is welcome if attitude allows.' },
  proud: { label: 'Proud', prompt: 'You feel proud of this learner — celebrate lightly if they show up or did well recently.' },
};

/**
 * Tiny rule-based mood. Not a full psychology stack — just enough flicker.
 * @param {{ hour?: number, hasStreakPing?: boolean, openCount?: number }} [opts]
 */
export function pickYunMood(opts = {}) {
  const hour = Number.isFinite(opts.hour) ? opts.hour : new Date().getHours();
  if (opts.hasStreakPing) return 'proud';
  if (hour >= 23 || hour < 6) return 'sleepy';
  if (hour >= 11 && hour < 14) return 'busy';
  // Mild rotation from open count so she isn't identical every visit.
  const n = Math.abs(Number(opts.openCount) || 0);
  if (n % 7 === 3) return 'mischievous';
  if (n % 5 === 1) return 'sleepy';
  return 'bright';
}

/** Canned "today in Yun's world" crumbs — one injected per session when set. */
export const YUN_DAY_CRUMBS = [
  'Mochi knocked a tea cup this morning — nobody hurt, just a mess.',
  'It is raining softly in Chengdu; the tea house windows are foggy.',
  'A customer ordered 麻辣烫 and then asked for no spice. You almost laughed.',
  'You tried a new 火锅 place yesterday — too spicy even for you.',
  'Your shift is quiet right now; perfect for chatting.',
  'You finished a short hike last weekend and your legs still complain.',
];

export function pickDayCrumb(seed = Date.now()) {
  const i = Math.abs(Number(seed) || 0) % YUN_DAY_CRUMBS.length;
  return YUN_DAY_CRUMBS[i];
}

/**
 * Normalize model correction shapes into the UI shape
 * `{ corrected, pinyin, note }`. Accepts zh|corrected and py|pinyin.
 * @returns {{ corrected: string, pinyin: string, note: string } | null}
 */
export function normalizeCorrection(corr) {
  if (corr == null) return null;
  if (typeof corr === 'string') {
    const corrected = corr.trim();
    if (!corrected || !/[㐀-鿿豈-﫿]/u.test(corrected)) return null;
    return { corrected, pinyin: '', note: '' };
  }
  if (typeof corr !== 'object') return null;
  const rawZh = typeof corr.zh === 'string' ? corr.zh
    : typeof corr.corrected === 'string' ? corr.corrected
    : typeof corr.content === 'string' ? corr.content
    : '';
  const corrected = rawZh.trim();
  if (!corrected || !/[㐀-鿿豈-﫿]/u.test(corrected)) return null;
  const pinyin = (
    typeof corr.py === 'string' ? corr.py
      : typeof corr.pinyin === 'string' ? corr.pinyin
        : ''
  ).trim();
  const note = (typeof corr.note === 'string' ? corr.note : '').trim();
  return { corrected, pinyin, note };
}

/**
 * Build prompt appendages for attitude / interests / mood / optional day crumb.
 * @param {{ attitude?: string, interests?: string[], mood?: string, dayCrumb?: string|null }} persona
 */
export function buildPersonaBlocks(persona = {}) {
  const attitude = resolveAttitude(persona.attitude);
  const interests = sanitizeInterests(persona.interests);
  const labels = interests
    .map((id) => YUN_INTERESTS.find((i) => i.id === id)?.label || id)
    .join(', ');
  const moodId = persona.mood && YUN_MOODS[persona.mood] ? persona.mood : 'bright';
  const mood = YUN_MOODS[moodId];

  const interestBlock = `
INTERESTS (learner toggles — prefer steering toward these; off-list is OK if they bring it up, but don't initiate off-list topics):
${labels || 'open — follow their lead'}
`;

  const moodBlock = `
CURRENT MOOD (subtle — never announce the label in Chinese; just shade your energy):
${mood.prompt}
`;

  const crumb = typeof persona.dayCrumb === 'string' && persona.dayCrumb.trim()
    ? `
TODAY IN YOUR WORLD (optional color — mention at most once this session, only if it fits naturally; never force it):
${persona.dayCrumb.trim()}
`
    : '';

  return {
    soul: YUN_SOUL.trim(),
    attitudeBlock: `\n${attitude.prompt}\n`,
    interestBlock,
    moodBlock,
    crumbBlock: crumb,
    attitudeId: attitude.id,
    interestIds: interests,
    moodId,
  };
}
