// First-launch curtain copy: what this drill trains, how cards are picked,
// and what the learner will actually do. Repeat launches stay at the blurb.

import { SKILLS } from './data.js';
import { cardJobFor } from './cardJob.js';
import { getDrill } from './drills.js';

const SKILL_BY_KEY = Object.fromEntries(SKILLS.map((s) => [s.key, s]));

export function skillsForDrill(drill) {
  if (!drill?.skills?.length) return [];
  return drill.skills.map((key) => SKILL_BY_KEY[key]).filter(Boolean);
}

export function drillJobLine(drill) {
  if (!drill) return '';
  if (drill.launch === 'tones') return 'You will tell tones and sound pairs apart.';
  if (drill.launch === 'bloom') return 'You will grow one word into a longer sentence.';
  if (drill.launch === 'notebook') return 'You will copy Learning characters by hand.';
  if (drill.id === 'next-word') return 'You will pick the only word that can come next.';
  const job = cardJobFor(drill.mode);
  return `You will ${job.verb}.`;
}

export function drillPickLine(drill) {
  if (!drill) return 'Due skills first, then meanings that need care.';
  switch (drill.id) {
    case 'tone-gym':
      return 'No vocabulary — just tones and sound pairs.';
    case 'sentence-bloom':
      return 'Grown from a word you already met.';
    case 'char-discover':
      return 'High-frequency characters you have not trained yet.';
    case 'notebook-copy':
      return 'Characters currently in Learning on your map.';
    case 'next-word':
      return 'A short sentence, one next word at a time. Open from the first session.';
    case 'say-it':
    case 'listening':
    case 'recall':
    case 'tone-match':
      return 'A word from this sitting — one you just met, or a starter.';
    default:
      return 'Meanings you already met that this drill can actually use.';
  }
}

/**
 * Rich first-launch payload. `first` false → no extra lines (blurb only).
 */
export function drillIntroDetails(drill, { first = false } = {}) {
  if (!first || !drill) return { skills: [], lines: [] };
  return {
    skills: skillsForDrill(drill),
    lines: [drillJobLine(drill), drillPickLine(drill)].filter(Boolean),
  };
}

export function drillForFocus(focusDrill) {
  return focusDrill ? getDrill(focusDrill) : null;
}
