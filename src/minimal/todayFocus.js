// Per-day Today focus. A local UI preference only: localStorage
// `hanzi_today_focus_v1_<day>`, same local calendar day as the path.
// Never reads or writes SRS, the cloud save, or any synced key.
//
// A choice keeps steps already finished today and refills only the
// remaining slots, so the path never grows. At 50% done the picker locks.

import { SKILLS } from './data.js';
import { allowedHskLevels } from './plan.js';
import { countDueGrammarPatterns } from './grammarTruth.js';
import {
  DRILLS, getDrill, isDrillFocusUnlocked, drillSkillColor,
} from './drills.js';
import { getPathDone } from './pathProgress.js';
import {
  getTodayPathSteps,
  writeTodayPathSteps,
  PATH_CHARACTERS_TODAY,
  PATH_SOUNDS_TODAY,
} from './todayPath.js';

export const FOCUS_STORAGE_PREFIX = 'hanzi_today_focus_v1_';

export const FOCUS_SKILL_KEYS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

const SKIP_DRILL_IDS = new Set(['grammar', 'grammar-apply', 'next-word', 'tone-gym', 'char-discover', 'radical-recall', 'spot-radical']);

export const FOCUS_DUE_TITLES = {
  recall: 'Recall — due & new',
  reading: 'Reading — due & new',
  listening: 'Listening — due & new',
  production: 'Production — due & new',
  phonetics: 'Phonetics — due & new',
  writing: 'Writing — due & new',
};

export const FOCUS_DUE_BLURB = 'Due reviews first, then new meanings';

function daySuffix() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function focusKey() {
  return `${FOCUS_STORAGE_PREFIX}${daySuffix()}`;
}

function isStep(step) {
  return !!(step
    && typeof step.key === 'string'
    && typeof step.title === 'string'
    && step.launch
    && typeof step.launch.kind === 'string');
}

function isPath(value) {
  return Array.isArray(value) && value.length > 0 && value.every(isStep);
}

function cleanSkills(skills) {
  const out = [];
  for (const key of skills || []) {
    if (!FOCUS_SKILL_KEYS.includes(key) || out.includes(key)) continue;
    out.push(key);
  }
  return out.slice(-2);
}

/** Toggle a skill. A third choice drops the oldest. Balanced clears. */
export function nextFocusSkills(current, key) {
  if (key == null || key === 'balanced') return [];
  if (!FOCUS_SKILL_KEYS.includes(key)) return cleanSkills(current);
  const list = cleanSkills(current);
  if (list.includes(key)) return list.filter((k) => k !== key);
  return [...list, key].slice(-2);
}

/** Locked once at least half of today's steps are done. */
export function focusLocked(steps, doneSet) {
  const list = Array.isArray(steps) ? steps : [];
  const n = list.length;
  if (!n) return { locked: false, finished: false, done: 0, total: 0 };
  let done = 0;
  for (const step of list) if (doneSet?.has?.(step.key)) done += 1;
  return {
    locked: done * 2 >= n,
    finished: done >= n,
    done,
    total: n,
  };
}

/**
 * Keep finished steps, then fill the original length.
 * Chosen skills interleave; Balanced refills from the saved base path.
 * The result is never longer than max(original length, kept steps).
 */
export function buildFocusedPlan({
  base = [],
  current = [],
  doneKeys = [],
  skills = [],
  len = 0,
  skillQueues = {},
} = {}) {
  const done = new Set(doneKeys);
  const source = current.length ? current : base;
  const kept = source.filter((step) => step && done.has(step.key));
  const limit = len > 0 ? len : source.length;
  const cap = Math.max(limit, kept.length);
  const used = new Set(kept.map((step) => step.key));
  const out = kept.slice();
  const chosen = cleanSkills(skills);

  if (!chosen.length) {
    for (const step of base) {
      if (out.length >= cap) break;
      if (!step || used.has(step.key)) continue;
      used.add(step.key);
      out.push(step);
    }
    return out.slice(0, cap);
  }

  const queues = chosen.map((key) => (skillQueues[key] || []).filter((step) => (
    step && !used.has(step.key) && !done.has(step.key)
  )));
  while (out.length < limit && queues.some((q) => q.length)) {
    for (const queue of queues) {
      if (out.length >= limit) break;
      while (queue.length && (used.has(queue[0].key) || done.has(queue[0].key))) queue.shift();
      const step = queue.shift();
      if (!step || used.has(step.key)) continue;
      used.add(step.key);
      out.push(step);
    }
  }
  for (const step of base) {
    if (out.length >= limit) break;
    if (!step || used.has(step.key)) continue;
    used.add(step.key);
    out.push(step);
  }
  return out.slice(0, cap);
}

function skillMeta(key) {
  return SKILLS.find((s) => s.key === key) || { key, label: key, glyph: '练', color: 'var(--mn-tint)' };
}

function drillStep(drill) {
  let launch;
  if (drill.launch === 'bloom') launch = { kind: 'bloom', opts: { pathKey: `drill-${drill.id}` } };
  else if (drill.launch === 'tones') launch = { kind: 'tones', opts: { pathKey: `drill-${drill.id}` } };
  else if (drill.launch === 'notebook') launch = { kind: 'notebook', opts: { pathKey: `drill-${drill.id}` } };
  else launch = { kind: 'study', opts: { drill: drill.id, pathKey: `drill-${drill.id}` } };
  return {
    key: `drill-${drill.id}`,
    glyph: drill.glyph || '练',
    color: drillSkillColor(drill),
    title: drill.label,
    blurb: drill.blurb,
    launch,
  };
}

/** Steps that train one skill, in a stable order. Does not touch storage. */
export function stepsForSkill(skill, snapshot = {}) {
  const meta = skillMeta(skill);
  const items = snapshot.itemsStudied || snapshot.studiedEverCount || 0;
  const out = [{
    key: `focus-${skill}`,
    glyph: meta.glyph,
    color: meta.color,
    title: FOCUS_DUE_TITLES[skill] || `${meta.label} — due & new`,
    blurb: FOCUS_DUE_BLURB,
    launch: { kind: 'study', opts: { focusSkill: skill, pathKey: `focus-${skill}` } },
  }];

  if (skill === 'phonetics') {
    const gym = getDrill('tone-gym');
    out.push({
      key: PATH_SOUNDS_TODAY,
      glyph: gym?.glyph || '耳',
      color: 'var(--mn-skill-phonetics)',
      title: gym?.label || 'Tone gym',
      blurb: gym?.blurb || 'Train your ear to tell tones and sounds apart',
      launch: { kind: 'tones', opts: {} },
    });
  }

  if (skill === 'writing') {
    const discover = getDrill('char-discover');
    if (discover && isDrillFocusUnlocked(discover, items)) {
      out.push({
        key: PATH_CHARACTERS_TODAY,
        glyph: discover.glyph || '新',
        color: 'var(--mn-skill-writing)',
        title: discover.label || 'Next characters',
        blurb: discover.blurb,
        launch: { kind: 'study', opts: { focusDrill: 'char-discover', pathKey: PATH_CHARACTERS_TODAY } },
      });
    }
  }

  if (skill === 'reading') {
    let grammarDue = 0;
    try {
      grammarDue = countDueGrammarPatterns(items, allowedHskLevels(snapshot?.hsk));
    } catch { /* grammar ledger unavailable */ }
    const grammar = getDrill('grammar');
    if (grammarDue > 0 && grammar && isDrillFocusUnlocked(grammar, items)) {
      out.push({
        key: 'grammar-due',
        glyph: grammar.glyph || '法',
        color: 'var(--mn-skill-reading)',
        title: 'Grammar patterns',
        blurb: 'Practise the sentence patterns you have met',
        launch: { kind: 'study', opts: { focusDrill: 'grammar', pathKey: 'grammar-due' } },
      });
    }
  }

  for (const drill of DRILLS) {
    if (drill.status !== 'live') continue;
    if (drill.skills?.[0] !== skill) continue;
    if (SKIP_DRILL_IDS.has(drill.id)) continue;
    if (!isDrillFocusUnlocked(drill, items)) continue;
    out.push(drillStep(drill));
  }
  return out;
}

function readRecord() {
  try {
    const parsed = JSON.parse(localStorage.getItem(focusKey()) || 'null');
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeRecord(record) {
  const key = focusKey();
  try {
    localStorage.setItem(key, JSON.stringify(record));
  } catch { /* private mode */ }
  try {
    const stale = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(FOCUS_STORAGE_PREFIX) && k !== key) stale.push(k);
    }
    stale.forEach((k) => localStorage.removeItem(k));
  } catch { /* private mode */ }
}

export function readFocusSkills() {
  return cleanSkills(readRecord()?.skills);
}

/**
 * Store the choice and rewrite today's local path plan.
 * Returns false when the path is already at least half done.
 */
export function applyTodayFocus(skills, snapshot) {
  const chosen = cleanSkills(skills);
  const current = getTodayPathSteps({ snapshot });
  const done = getPathDone();
  const lock = focusLocked(current, done);
  if (lock.locked) return false;
  const prev = readRecord();
  const base = isPath(prev?.base) ? prev.base : current;
  const len = Number.isFinite(prev?.len) && prev.len > 0 ? prev.len : (base.length || current.length);
  const queues = {};
  for (const key of chosen) queues[key] = stepsForSkill(key, snapshot);
  const plan = buildFocusedPlan({
    base,
    current,
    doneKeys: [...done],
    skills: chosen,
    len,
    skillQueues: queues,
  });
  if (isPath(plan)) writeTodayPathSteps(plan);
  writeRecord({ skills: chosen, len, base });
  return true;
}
