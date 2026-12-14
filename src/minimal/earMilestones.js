// Tone Gym / ear milestones for the Today notification log.
// Kept OUT of notifications.js on purpose: that module pulls drillContentReady →
// Study. phoneticsLedger must never import that graph (Sounds / ear-core crash).

const EAR_ANNOUNCED_KEY = 'hanzi_ear_milestones_announced';
const LOG_KEY = 'hanzi_notif_log';
const LOG_CAP = 60;

function readArr(key) {
  try {
    const a = JSON.parse(localStorage.getItem(key));
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}

function writeArr(key, arr) {
  try { localStorage.setItem(key, JSON.stringify(arr)); } catch { /* storage unavailable */ }
}

function pushLog(entries) {
  if (!entries || entries.length === 0) return;
  const log = readArr(LOG_KEY);
  const have = new Set(log.map((e) => e.key));
  const ts = Date.now();
  let added = false;
  for (const e of entries) {
    if (have.has(e.key)) continue;
    log.push({ ...e, ts, read: false });
    have.add(e.key);
    added = true;
  }
  if (added) writeArr(LOG_KEY, log.slice(-LOG_CAP));
}

/**
 * @param {{ passed: number, total: number, mastered?: boolean }} summary  masterySummary()
 */
export function logEarMilestones(summary) {
  if (!summary || !summary.total) return;
  const announced = new Set(readArr(EAR_ANNOUNCED_KEY));
  const fresh = [];
  const passed = summary.passed || 0;
  const total = summary.total || 0;
  const keys = [];
  if (passed >= 1) {
    keys.push({
      id: 'first-unit',
      title: 'First ear unit passed',
      body: 'Tone gym progress is on the board — keep training weak contrasts.',
    });
  }
  if (total > 0 && passed >= Math.ceil(total / 2)) {
    keys.push({
      id: 'half-units',
      title: 'Halfway through ear training',
      body: `${passed} of ${total} curriculum units passed.`,
    });
  }
  if (summary.mastered) {
    keys.push({
      id: 'all-units',
      title: 'Ear training complete',
      body: 'All Tone gym curriculum units passed. Keep your ear sharp in Tone gym.',
    });
  }
  for (const k of keys) {
    if (announced.has(k.id)) continue;
    announced.add(k.id);
    fresh.push({
      key: `ear-milestone:${k.id}`,
      kind: 'ear-milestone',
      glyph: '耳',
      glyphHanzi: true,
      accent: 'var(--mn-skill-phonetics)',
      title: k.title,
      body: k.body,
      nav: { type: 'sounds' },
    });
  }
  if (!fresh.length) return;
  writeArr(EAR_ANNOUNCED_KEY, [...announced]);
  pushLog(fresh);
}
