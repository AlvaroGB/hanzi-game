import { describe, it, expect, vi } from 'vitest';
import { createReloadGuard } from './swReloadGuard.js';

describe('createReloadGuard', () => {
  it('reloads right away when idle', () => {
    const reload = vi.fn();
    createReloadGuard(reload).onControllerChange();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('defers while in a sitting and applies on the next return to Today', () => {
    const reload = vi.fn();
    const g = createReloadGuard(reload);
    g.setIdle(false);
    g.onControllerChange();
    expect(reload).not.toHaveBeenCalled();
    expect(g.isPending()).toBe(true);
    g.setIdle(false); // still mid-sitting (e.g. results screen)
    expect(reload).not.toHaveBeenCalled();
    g.setIdle(true);
    expect(reload).toHaveBeenCalledTimes(1);
    g.setIdle(true);
    g.onControllerChange();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing on navigation when no update is pending', () => {
    const reload = vi.fn();
    const g = createReloadGuard(reload);
    g.setIdle(false);
    g.setIdle(true);
    expect(reload).not.toHaveBeenCalled();
  });
});
