export function notebookDailyCardCount(summary) {
  if (!summary || typeof summary !== 'object') return 0;
  return Math.max(0, Math.floor(Number(summary.writing) || 0))
    + Math.max(0, Math.floor(Number(summary.missed) || 0));
}
