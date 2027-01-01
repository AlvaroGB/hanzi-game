import { describe, expect, it, vi } from 'vitest';
import { createCloudPushScheduler, computeBackoffMs, isQuotaError } from './cloudPushScheduler.js';

const harness = (pushImpl, extra = {}) => {
  let now = 0; const timers = [];
  const sched = createCloudPushScheduler({
    push: pushImpl,
    now: () => now,
    random: () => 0.5,
    setTimer: (fn, ms) => { const t = { fn, at: now + ms, live: true }; timers.push(t); return t; },
    clearTimer: (t) => { if (t) t.live = false; },
    ...extra,
  });
  const advance = async (ms) => {
    now += ms;
    for (const t of timers.filter((x) => x.live && x.at <= now)) { t.live = false; t.fn(); }
    await new Promise((r) => setTimeout(r, 0));
  };
  return { sched, advance, setNow: (n) => { now = n; } };
};

describe('cloud push scheduler', () => {
  it('coalesces a burst of saves into one push with the newest data', async () => {
    const push = vi.fn(async () => ({ status: 'written' }));
    const { sched, advance } = harness(push);
    const ps = [1, 2, 3, 4, 5].map((n) => sched.schedule('u', { n }));
    expect(push).not.toHaveBeenCalled();
    await advance(5_000);
    await Promise.all(ps);
    expect(push).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('u', { n: 5 });
  });

  it('flush pushes immediately (page hide)', async () => {
    const push = vi.fn(async () => ({ status: 'written' }));
    const { sched } = harness(push);
    const p = sched.schedule('u', { n: 1 });
    await sched.flush();
    await p;
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('backs off after failure, keeps newest data, retries once — no tight loop', async () => {
    const push = vi.fn()
      .mockRejectedValueOnce(Object.assign(new Error('Quota exceeded'), { code: 'resource-exhausted' }))
      .mockResolvedValue({ status: 'written' });
    const onRecovered = vi.fn();
    const { sched, advance } = harness(push, { onRecovered });
    const p1 = sched.schedule('u', { n: 1 });
    p1.catch(() => {});
    await advance(5_000);
    await expect(p1).rejects.toMatchObject({ code: 'resource-exhausted' });
    // Further saves during back-off do NOT hit the network.
    await expect(sched.schedule('u', { n: 2 })).rejects.toBeTruthy();
    await expect(sched.schedule('u', { n: 3 })).rejects.toBeTruthy();
    await advance(60_000);
    expect(push).toHaveBeenCalledTimes(1);
    await advance(11 * 60_000);
    expect(push).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenLastCalledWith('u', { n: 3 });
    expect(onRecovered).toHaveBeenCalled();
  });

  it('drops stale-epoch data and cancel() forgets pending data', async () => {
    const push = vi.fn(async () => ({ status: 'written' }));
    const { sched, advance } = harness(push, { shouldDrop: (d) => d.stale });
    const p = sched.schedule('u', { stale: true });
    await advance(5_000);
    expect(await p).toEqual({ status: 'stale-epoch' });
    const q = sched.schedule('u', { n: 1 });
    sched.cancel('u');
    expect(await q).toEqual({ status: 'cancelled' });
    await advance(60_000);
    expect(push).not.toHaveBeenCalled();
  });

  it('quota errors back off longer than ordinary errors; backoff is capped', () => {
    const quota = { code: 'resource-exhausted' };
    expect(isQuotaError(quota)).toBe(true);
    expect(computeBackoffMs(1, quota)).toBeGreaterThan(computeBackoffMs(1, new Error('x')));
    expect(computeBackoffMs(20, quota)).toBeLessThanOrEqual(60 * 60_000);
  });
});
