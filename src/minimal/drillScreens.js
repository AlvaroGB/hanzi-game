// Drill surfaces are lazy so Today stays light. These are the same import()
// calls React.lazy uses, so warming them here fills the module cache and a
// later tap does not suspend on a spinner.

export const loadStudy = () => import('./Study.jsx');
export const loadSentenceBloom = () => import('./SentenceBloom.jsx');
export const loadToneGym = () => import('./ToneGym.jsx');
export const loadNotebookCopy = () => import('./NotebookCopy.jsx');
export const loadMockExam = () => import('./MockExam.jsx');
export const loadSessionResults = () => import('./SessionResults.jsx');

let warming = null;

/** Start (or join) the download of every drill surface. Safe to call often. */
export function prefetchDrillScreens() {
  if (!warming) {
    warming = Promise.all([
      loadStudy(),
      loadSentenceBloom(),
      loadToneGym(),
      loadNotebookCopy(),
      loadMockExam(),
      loadSessionResults(),
    ]).then(() => {});
  }
  return warming;
}
