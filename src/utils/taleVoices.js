// Tales — per-speaker voice assignment (pure, no browser/Firebase deps).
//
// Shared by the client reader (src/minimal/audio.js) and the build-time
// generator (scripts/generate-tale-audio.mjs) so both agree on which xAI voice
// each character gets — the prerecorded filename is keyed by `voiceId::text`, so
// the two MUST compute identical voices or the client would miss the cache.
//
// A dialogue reads far less robotically when each character has their own voice
// and, above all, the right gender — 爸爸 should sound like a man. xAI ships only
// three native zh-CN voices (one male, two female), so we widen each gender pool
// with multilingual voices that still speak Mandarin acceptably.

export const MALE_VOICES = [
  'jpi39icg', // Jian — native zh-CN, young  (preferred for young males)
  'rex', 'sal', 'leo', // multilingual males (used for additional / older males)
];
export const FEMALE_VOICES = [
  'd18jlf6v', // Hao — native zh-CN, young
  '33g9t0jl', // Xia — native zh-CN, middle-aged
  'ara',      // multilingual female (third distinct female)
];

// Substring cues on the speaker label. Matching is "any substring present".
// Roles with no gender cue fall back to a stable hash so an unnamed "顾客" still
// keeps one consistent voice within a story.
const FEMALE_CUES = ['妈', '母', '女', '妹', '姐', '奶', '姑', '阿姨', '婶', '婆', '太太', '女士', '小姐'];
const MALE_CUES   = ['爸', '父', '儿', '哥', '弟', '爷', '叔', '伯', '先生', '男', '老板'];
// Younger-sounding roles prefer the young voice in each pool.
const YOUNG_CUES  = ['儿', '女儿', '妹', '弟', '哥', '姐', '学生', '同学', '孩', '小', '宝'];

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function genderOf(label) {
  const has = (cues) => cues.some(c => label.includes(c));
  if (has(FEMALE_CUES)) return 'f';
  if (has(MALE_CUES)) return 'm';
  return hashStr(label) % 2 === 0 ? 'f' : 'm'; // stable coin-flip for neutral roles
}

const isYoung = (label) => YOUNG_CUES.some(c => label.includes(c));

// Build speaker → voiceId for one story's sentences. Distinct speakers of the
// same gender get distinct voices where the pool allows; young roles take the
// front (native) voice of their pool first.
export function assignStoryVoices(sentences = []) {
  const order = [];
  const seen = new Set();
  for (const s of sentences) {
    const sp = (s.speaker || '').trim();
    if (sp && !seen.has(sp)) { seen.add(sp); order.push(sp); }
  }
  const usedM = new Set();
  const usedF = new Set();
  const map = {};
  for (const sp of order) {
    const pool = genderOf(sp) === 'f' ? FEMALE_VOICES : MALE_VOICES;
    const used = pool === FEMALE_VOICES ? usedF : usedM;
    // Prefer an unused voice; young roles take pool[0], others scan from the back
    // (multilingual / older) so the native young voice is reserved for the kids.
    const ranked = isYoung(sp) ? pool : [...pool.slice(1), pool[0]];
    const pick = ranked.find(v => !used.has(v)) || ranked[0];
    used.add(pick);
    map[sp] = pick;
  }
  return map;
}

// Resolve a single speaker label to a voice without story context. Falls back to
// a deterministic pick.
// Distinct card tints per speaker (CSS vars so they follow light/dark).
export const SPEAKER_TINTS = [
  'var(--mn-tint)',
  'var(--mn-skill-reading)',
  'var(--mn-skill-listening)',
  'var(--mn-gold)',
  'var(--mn-skill-production)',
  'var(--mn-skill-writing)',
  'var(--mn-skill-phonetics)',
  'var(--mn-success)',
];

/** speaker label → CSS color. Stable in first-appearance order. */
export function assignStorySpeakerTints(sentences = []) {
  const map = {};
  let n = 0;
  for (const s of sentences) {
    const sp = (s.speaker || '').trim();
    if (!sp || map[sp]) continue;
    map[sp] = SPEAKER_TINTS[n % SPEAKER_TINTS.length];
    n += 1;
  }
  return map;
}

export function voiceForSpeaker(label) {
  const sp = (label || '').trim();
  if (!sp) return undefined;
  const pool = genderOf(sp) === 'f' ? FEMALE_VOICES : MALE_VOICES;
  return isYoung(sp) ? pool[0] : pool[Math.min(1, pool.length - 1)];
}
