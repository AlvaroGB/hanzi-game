// Pure planner for command-palette actions.
//
// The palette can fire while a full-screen session is already active (Study,
// Bloom, Tone Gym, Notebook, Mock Exam). Those modes are mutually exclusive, and
// each has teardown
// bookkeeping (streak commit, daily-rank celebration, snapshot refresh) that
// MUST run when the mode ends. The bug (bug-hunt #6) was that palette actions
// entered a new mode without first exiting the current one, so:
//   - starting study mid-Bloom left `blooming` true too (both modes "active"),
//     and Bloom's exit bookkeeping never ran; and
//   - re-entering study mid-study re-baselined the session word count, so the
//     streak commit could skip already-rated cards.
//
// This planner keeps that logic pure and testable: given the action key and the
// current mode flags, it returns the ordered list of operations the handler
// should perform. Exiting the old mode always comes first, then entering the new
// one — so the single-mode invariant holds and the old mode's teardown fires
// exactly once.

// Actions that ENTER a full-screen session mode. Re-selecting the mode you're
// already in still exits-then-re-enters, which is the correct clean restart.
// `tones` (Tone Gym) is a standalone full-screen flow like Bloom, so it belongs
// here too. `sounds` (the Library's Sound Map view) is NOT a session — it just
// switches the Library tab — so it stays out of this set (grouped with library/
// tales/teahouse below): a session, if active, is still torn down first.
export const SESSION_ENTER_ACTIONS = new Set(['study', 'weak', 'bloom', 'tones', 'notebook']);

// Actions that switch a background tab / open a panel. These don't enter a
// session mode, but if a session is active they should still tear it down first
// (you're leaving the session to go look at Library/Tales/Tea House/Sound Map/…).

/**
 * Plan the operations for a palette action.
 *
 * @param {string} key   The action key ('study' | 'weak' | 'bloom' | 'tones' | 'sounds' | 'library' | …).
 * @param {{ studying?: boolean, blooming?: boolean, toneGym?: boolean, mockExam?: boolean, notebookCopy?: boolean }} state
 * @returns {{ exit: 'study' | 'bloom' | 'tones' | 'notebook' | 'exam' | null, enter: string }}
 *   `exit`  — which mode's teardown to run first (null if none active).
 *   `enter` — the action key to dispatch afterward (unchanged).
 */
export function planPaletteAction(key, {
  studying = false,
  blooming = false,
  toneGym = false,
  mockExam = false,
  notebookCopy = false,
} = {}) {
  let exit = null;
  // Same precedence as MinimalApp body render: one session owns the shell.
  if (studying) exit = 'study';
  else if (blooming) exit = 'bloom';
  else if (toneGym) exit = 'tones';
  else if (notebookCopy) exit = 'notebook';
  else if (mockExam) exit = 'exam';
  return { exit, enter: key };
}
