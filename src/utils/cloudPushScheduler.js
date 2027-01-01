/**
 * Debounce / coalesce / back-off for cloud save pushes. No Firebase imports.
 *
 * Every saveGame() used to start a push immediately (per card: ~3 reads + ~2
 * writes minimum). A save is cumulative (the full local blob), so the newest
 * pending blob supersedes older ones and a burst of grades can go up as ONE
 * push. Local storage is written before this runs, so nothing here can lose
 * progress; a pending push that never flushes (tab killed) is re-derived at the
 * next boot by the normal load-merge-push.
 *
 * - trailing debounce `debounceMs`, forced after `maxWaitMs` of continuous activity
 * - `flush()` pushes now (page hide, sign-out); it still respects back-off
 * - failures back off exponentially (long for quota errors) and the LATEST pending
 *   blob is retried by a timer — never a tight loop, never dropped
 * - all callers coalesced into one push settle together with its outcome, so
 *   `inFlight` / `lastPushOk` bookkeeping in saveLoad.js stays truthful
 */

export const isQuotaError = (err) => {
  const code = String(err?.code || '');
  return code === 'resource-exhausted' || code === 'firestore/resource-exhausted'
    || /quota exceeded|RESOURCE_EXHAUSTED/i.test(String(err?.message || ''));
};

const DEFAULTS = {
  debounceMs: 5_000,
  maxWaitMs: 30_000,
  backoffBaseMs: 30_000,
  backoffCapMs: 10 * 60_000,
  quotaBackoffBaseMs: 10 * 60_000, // the free quota resets daily; hammering is pointless
  quotaBackoffCapMs: 60 * 60_000,
};

export const computeBackoffMs = (failures, err, cfg = DEFAULTS) => {
  const quota = isQuotaError(err);
  const base = quota ? cfg.quotaBackoffBaseMs : cfg.backoffBaseMs;
  const cap = quota ? cfg.quotaBackoffCapMs : cfg.backoffCapMs;
  return Math.min(cap, base * 2 ** Math.max(0, failures - 1));
};

/**
 * @param {object} opts
 * @param {(uid: string, data: object) => Promise<unknown>} opts.push performs one real push
 * @param {(data: object) => boolean} [opts.shouldDrop] true → pending blob is stale, skip it
 * @param {() => void} [opts.onRecovered] a background retry succeeded with nobody waiting
 */
export const createCloudPushScheduler = ({
  push,
  shouldDrop = () => false,
  onRecovered = () => {},
  now = () => Date.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  random = Math.random,
  ...overrides
}) => {
  const cfg = { ...DEFAULTS, ...overrides };
  const states = new Map();

  const stateFor = (uid) => {
    if (!states.has(uid)) {
      states.set(uid, {
        data: null, waiters: [], timer: null, firstAt: 0,
        failures: 0, retryAt: 0, lastError: null, chain: Promise.resolve(),
      });
    }
    return states.get(uid);
  };

  const clearTimerOf = (s) => {
    if (s.timer != null) clearTimer(s.timer);
    s.timer = null;
  };

  const arm = (s, uid, delay) => {
    clearTimerOf(s);
    s.timer = setTimer(() => { s.timer = null; run(uid); }, Math.max(0, delay));
  };

  function run(uid) {
    const s = stateFor(uid);
    clearTimerOf(s);
    if (!s.data) return s.chain;
    const wait = s.retryAt - now();
    if (wait > 0) { arm(s, uid, wait); return s.chain; }
    const data = s.data;
    const waiters = s.waiters;
    s.data = null;
    s.waiters = [];
    s.firstAt = 0;
    // Serialise per account: an older push must never finish after a newer one.
    const job = s.chain.catch(() => {}).then(async () => {
      if (shouldDrop(data)) {
        waiters.forEach((w) => w.resolve({ status: 'stale-epoch' }));
        return;
      }
      try {
        const result = await push(uid, data);
        const recovered = s.failures > 0;
        s.failures = 0;
        s.retryAt = 0;
        s.lastError = null;
        waiters.forEach((w) => w.resolve(result));
        if (recovered && !waiters.length) onRecovered(result);
      } catch (err) {
        s.failures += 1;
        s.lastError = err;
        s.retryAt = now() + computeBackoffMs(s.failures, err, cfg) * (0.85 + random() * 0.3);
        // Keep the newest blob for the retry: a newer schedule() that arrived
        // mid-push already holds richer data and wins.
        if (!s.data) { s.data = data; s.firstAt = now(); }
        arm(s, uid, s.retryAt - now());
        waiters.forEach((w) => w.reject(err));
      }
    });
    s.chain = job;
    return job;
  }

  return {
    /** Queue `data` (the newest full save for `uid`). Resolves/rejects with the push outcome. */
    schedule(uid, data) {
      const s = stateFor(uid);
      // In back-off: keep the newest blob for the timer, and report the last
      // failure right away so sync status stays honest (no push is attempted).
      if (s.retryAt > now() && s.lastError) {
        s.data = data;
        if (s.timer == null) arm(s, uid, s.retryAt - now());
        return Promise.reject(s.lastError);
      }
      s.data = data;
      if (!s.firstAt) s.firstAt = now();
      const promise = new Promise((resolve, reject) => { s.waiters.push({ resolve, reject }); });
      const delay = Math.min(cfg.debounceMs, Math.max(0, s.firstAt + cfg.maxWaitMs - now()));
      arm(s, uid, delay);
      return promise;
    },
    /** Push pending data now (page hide / sign-out). Back-off is still honoured. */
    flush(uid) {
      if (uid) return run(uid);
      return Promise.all([...states.keys()].map(run));
    },
    /** Forget pending data for `uid` (account clear/delete). Waiters resolve as skipped. */
    cancel(uid) {
      const s = states.get(uid);
      if (!s) return;
      clearTimerOf(s);
      s.waiters.forEach((w) => w.resolve({ status: 'cancelled' }));
      s.data = null; s.waiters = []; s.firstAt = 0;
    },
    hasPending: (uid) => !!states.get(uid)?.data,
    _state: (uid) => states.get(uid),
  };
};
