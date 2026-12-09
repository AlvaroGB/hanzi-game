// Today's "Your drills" row: pure helpers (no storage, no learner state).
import { DRILLS } from './drills.js';
import { SKILLS } from './data.js';

// Drill ids a path step opens, so the row never offers what the path already has.
export function pathStepDrillIds(steps = []) {
  const ids = new Set();
  for (const s of steps) {
    const key = String(s?.key || '');
    if (key.startsWith('drill-')) ids.add(key.slice(6));
    const launch = s?.launch || {};
    const opts = launch.opts || {};
    if (opts.drill) ids.add(opts.drill);
    if (opts.focusDrill) ids.add(opts.focusDrill);
    if (launch.kind === 'tones') ids.add('tone-gym');
    if (launch.kind === 'bloom' || launch.kind === 'notebook') {
      for (const d of DRILLS) if (d.launch === launch.kind) ids.add(d.id);
    }
  }
  return ids;
}

// Unlocked shelf drills that are not already on today's path.
export function todayRowDrills(shelf = [], pathIds = new Set()) {
  return shelf.filter(({ drill, locked }) => !locked && drill && !pathIds.has(drill.id)).map(({ drill }) => drill);
}

// Skill groups (existing SKILLS metadata, primary skill = skills[0]) present in the row, in SKILLS order.
export function rowSkills(drills = []) {
  const present = new Set(drills.map(d => d?.skills?.[0]).filter(Boolean));
  return SKILLS.filter(s => present.has(s.key));
}

export function filterBySkill(drills = [], skill = 'all') {
  if (!skill || skill === 'all') return drills;
  return drills.filter(d => d?.skills?.[0] === skill);
}
