// ── Daily Session planner ────────────────────────────────────────────────────
// Composes one "do this next" run from pieces that already exist:
//   1. Meanings (Smart Mix / due-first Study)
//   2. Ear (focused Tone Gym if a reinforce suggestion exists, else free gym
//      while the Sound Map is still unfinished)
// Payoff (a real example sentence) lives on the Study Results screen — not a
// separate phase — so it always fires after meanings without extra navigation.
//
// Pure planner: no I/O. MinimalApp owns the run state machine.

import { masterySummary, takeSuggestions } from './phoneticsLedger.js';
import { dueCount, getSessionLength } from './data.js';

/**
 * @param {{ srsMap?: object, due?: number, sessionLen?: number }} input
 * @returns {{ id: string, phases: Array<{ kind: 'study'|'tones', pathKey: string, label: string, opts?: object }> }}
 */
export function planDailySession(input = {}) {
  const srsMap = input.srsMap || {};
  const due = input.due != null ? input.due : dueCount(srsMap);
  const sessionLen = input.sessionLen || getSessionLength();
  let suggestion = null;
  let gym = { mastered: false };
  try {
    const list = takeSuggestions();
    suggestion = list?.length ? list[list.length - 1] : null;
  } catch { /* ledger unavailable */ }
  try {
    gym = masterySummary() || gym;
  } catch { /* */ }

  const phases = [];

  // 1. Meanings first — due-prioritised Smart Mix (existing pickPool behaviour).
  phases.push({
    kind: 'study',
    pathKey: 'smart-mix',
    label: due > 0 ? 'Due meanings' : 'Study meanings',
    opts: {},
  });

  // 2. Ear — only when there's something useful to do (weak element or unfinished gym).
  if (suggestion?.key) {
    phases.push({
      kind: 'tones',
      pathKey: 'reinforce',
      label: 'Train ear',
      opts: { focus: suggestion.key },
    });
  } else if (!gym.mastered) {
    phases.push({
      kind: 'tones',
      pathKey: 'tone-gym',
      label: 'Tone Gym',
      opts: {},
    });
  }

  return {
    id: `daily-${Date.now()}`,
    phases,
    sessionLen,
    due,
  };
}

/** Human label for the active phase (Results eyebrow / progress chip). */
export function phaseLabel(run) {
  if (!run?.phases?.length) return null;
  const i = run.index || 0;
  const phase = run.phases[i];
  if (!phase) return null;
  const n = run.phases.length;
  if (n <= 1) return phase.label;
  return `${phase.label} · ${i + 1}/${n}`;
}

export function currentPhase(run) {
  if (!run?.phases?.length) return null;
  return run.phases[run.index || 0] || null;
}

export function advanceRun(run) {
  if (!run) return null;
  const next = (run.index || 0) + 1;
  if (next >= run.phases.length) return null;
  return { ...run, index: next };
}
