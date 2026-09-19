// ============================================================
// PROGRESS GUARD — never let a blank slate overwrite a rich cloud save
// ============================================================
// saveToCloud is a `setDoc` without merge: it REPLACES saves/{uid} wholesale.
// That is correct for a normal study session (the blob is the whole state) and
// catastrophic for a browser that somehow booted with an empty slate — a failed
// cloud load, a device whose localStorage was wiped, an automated session, a
// half-initialised store. One saveGame() from that state uploads an empty
// srsMap over an account's entire study history, and because saveGame always
// stamps a fresh `timestamp` the loss survives every "newer wins" merge.
//
// The epoch fence (progressEpoch.js) does NOT cover this: it only stops writes
// stamped BELOW the account's epoch. An empty save stamped at the CURRENT epoch
// is a perfectly valid write as far as that fence is concerned.
//
// So this module keeps a per-save-scope STUDIED HIGH-WATER MARK and refuses the
// cloud push when the outgoing blob has collapsed relative to it:
//
//   • outgoing studied count is 0 while the mark is > 0                → block
//   • mark >= 25 and outgoing is below 20% of it                       → block
//
// with two deliberate escape hatches, so a real reset is never mistaken for a
// regression:
//
//   • the epoch ADVANCED past the mark's epoch → this is the post-clear write
//     the user asked for. Always allowed (and the mark resets to it).
//   • the mark is 0 (a fresh account / new device) → nothing to protect.
//
// A blocked push still writes localStorage: the device keeps working offline and
// the next non-degenerate save syncs normally. The Firestore rules carry the
// same invariant server-side (see firestore.rules, notAProgressWipe) so a stale
// bundle without this guard can't wipe an account either.

export const PROGRESS_HWM_KEY = 'hanzi_progress_hwm';

// A mark below this is too small to reason about proportionally — a learner with
// 8 studied words legitimately looks "collapsed" all the time. Below it only the
// zero-progress rule applies.
export const SHRINK_MIN_HWM = 25;
// Outgoing/mark ratio under which a non-zero blob still counts as a collapse.
export const SHRINK_RATIO = 0.2;

// Per-save-scope so two accounts on one device never share a mark. Matches the
// `${base}__${saveKey}` convention used by getScopedStorageKey in saveLoad.js.
export const hwmStorageKey = (saveKey) => `${PROGRESS_HWM_KEY}__${saveKey}`;

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export const readProgressMark = (saveKey) => {
  try {
    const raw = localStorage.getItem(hwmStorageKey(saveKey));
    if (!raw) return { studied: 0, epoch: 0 };
    const parsed = JSON.parse(raw);
    return { studied: Math.max(0, num(parsed?.studied)), epoch: Math.max(0, num(parsed?.epoch)) };
  } catch {
    return { studied: 0, epoch: 0 };
  }
};

// Monotonic WITHIN an epoch: the mark only ever climbs, so a temporarily
// degraded in-memory state can't lower the bar it is being judged against. A
// higher epoch means an intentional account-wide clear happened, which resets
// the mark to the post-clear reality.
export const nextProgressMark = (mark, { studied, epoch }) => {
  const s = Math.max(0, num(studied));
  const e = Math.max(0, num(epoch));
  const prev = { studied: Math.max(0, num(mark?.studied)), epoch: Math.max(0, num(mark?.epoch)) };
  if (e > prev.epoch) return { studied: s, epoch: e };
  return { studied: Math.max(prev.studied, s), epoch: prev.epoch };
};

export const writeProgressMark = (saveKey, { studied, epoch }) => {
  const next = nextProgressMark(readProgressMark(saveKey), { studied, epoch });
  try {
    localStorage.setItem(hwmStorageKey(saveKey), JSON.stringify(next));
  } catch { /* storage full / disabled — the guard degrades to "allow" */ }
  return next;
};

// The pure decision. Returns null when the push is fine, or a reason object
// describing the collapse (used for the block + the telemetry payload).
/** Studied-like srsMap entries (card or nested-skill lastSeen>0). Keep in sync with saveLoad.countStudiedMeanings. */
export const countStudiedSrsEntries = (srsMap = {}) => {
  if (!srsMap || typeof srsMap !== 'object') return 0;
  let n = 0;
  for (const entry of Object.values(srsMap)) {
    if (!entry || typeof entry !== 'object') continue;
    if (Number(entry.lastSeen) > 0) { n += 1; continue; }
    const nested = Object.values(entry).some(
      (sk) => sk && typeof sk === 'object' && Number(sk.lastSeen) > 0,
    );
    if (nested) n += 1;
  }
  return n;
};

/**
 * Last-line check for writeShardedSave: saveGame stamps studiedHighWater on the
 * blob. An empty/collapsed srsMap against that mark is a wipe even if the
 * device's localStorage high-water mark is gone. Matches firestore.rules
 * notAProgressWipe in spirit (empty vs rich, epoch bump is the escape hatch).
 */
export const outgoingCloudSaveLooksLikeWipe = (data) => {
  if (!data || typeof data !== 'object') return null;
  return evaluateProgressShrink({
    studied: countStudiedSrsEntries(data.srsMap),
    epoch: Math.max(0, Number(data.progressEpoch) || 0),
    mark: {
      studied: Math.max(0, Number(data.studiedHighWater) || 0),
      epoch: Math.max(0, Number(data.studiedHighWaterEpoch) || 0),
    },
  });
};

/** False → writeShardedSave must not run (empty/collapsed srsMap). */
export const mayWriteShardedSave = (data) => !outgoingCloudSaveLooksLikeWipe(data);

export const evaluateProgressShrink = ({ studied, epoch, mark } = {}) => {
  const hwm = Math.max(0, num(mark?.studied));
  if (hwm <= 0) return null;                                  // fresh account
  const markEpoch = Math.max(0, num(mark?.epoch));
  const outgoingEpoch = Math.max(0, num(epoch));
  if (outgoingEpoch > markEpoch) return null;                  // post-clear write
  const outgoing = Math.max(0, num(studied));
  if (outgoing === 0) return { reason: 'zero', studied: 0, hwm, epoch: outgoingEpoch, markEpoch };
  if (hwm >= SHRINK_MIN_HWM && outgoing < hwm * SHRINK_RATIO) {
    return { reason: 'shrink', studied: outgoing, hwm, epoch: outgoingEpoch, markEpoch };
  }
  return null;
};

// Fire-and-forget telemetry. Imported lazily and optionally so this module stays
// dependency-free (saveLoad.js already imports ../firebase; a static import here
// would also force every existing test mock of that module to grow a logEvent).
const reportBlocked = (payload) => {
  try {
    import('../firebase')
      .then((m) => m.logEvent?.('progress_shrink_blocked', payload))
      .catch(() => {});
  } catch { /* bundler without dynamic import support */ }
};

// The saveGame integration point: decide whether this blob may go to the cloud,
// and keep the mark up to date when it may. Never throws — on any unexpected
// failure it returns "allowed", because silently dropping every cloud push
// would be a worse failure mode than the one we're guarding against.
export const guardCloudPush = ({ saveKey, studied, epoch } = {}) => {
  try {
    const mark = readProgressMark(saveKey);
    const shrink = evaluateProgressShrink({ studied, epoch, mark });
    if (shrink) {
      console.warn(
        `Cloud push blocked: outgoing save has ${shrink.studied} studied words vs a high-water mark of ${shrink.hwm}.`,
      );
      reportBlocked({ ...shrink, saveKey: String(saveKey || '') });
      return { allowed: false, ...shrink };
    }
    writeProgressMark(saveKey, { studied, epoch });
    return { allowed: true, hwm: Math.max(mark.studied, Math.max(0, num(studied))) };
  } catch {
    return { allowed: true };
  }
};

// ── Automation guard for destructive progress ops ───────────────────────────
// The incident that motivated this module was a wipe run by an automated
// browser session against a real signed-in production account. No agent, test
// harness or crawler has any business clearing a live account's progress, and
// Playwright/Puppeteer/Selenium all advertise themselves via navigator.webdriver.
// Best-effort by nature (the flag is spoofable), and deliberately scoped to
// NON-localhost origins so local QA against a dev server keeps working.
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]', '']);

export const isLocalHostname = (hostname) => {
  const h = String(hostname || '').toLowerCase();
  return LOCAL_HOSTNAMES.has(h) || h.endsWith('.local') || h.endsWith('.localhost');
};

export const isAutomatedDestructiveBlocked = ({ webdriver, hostname } = {}) => (
  !!webdriver && !isLocalHostname(hostname)
);

// Throwing wrapper for the live call sites (clearProgressServer, account delete).
export const assertDestructiveAllowed = (label = 'this destructive action') => {
  let webdriver = false;
  let hostname = '';
  try { webdriver = !!navigator?.webdriver; } catch { /* no navigator */ }
  try { hostname = location?.hostname || ''; } catch { /* no location */ }
  if (isAutomatedDestructiveBlocked({ webdriver, hostname })) {
    throw new Error(`Refusing to run ${label} from an automated browser session on ${hostname}.`);
  }
};

// Context for the progress_cleared telemetry event — who ran the wipe and from
// where, so a future incident can be traced instead of guessed at.
export const destructiveContext = () => {
  const ctx = { origin: '', ua: '', webdriver: false };
  try { ctx.origin = location?.origin || ''; } catch { /* */ }
  try { ctx.ua = String(navigator?.userAgent || '').slice(0, 180); } catch { /* */ }
  try { ctx.webdriver = !!navigator?.webdriver; } catch { /* */ }
  return ctx;
};
