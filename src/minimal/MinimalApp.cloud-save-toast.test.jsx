/* @vitest-environment jsdom */
import './__testReactGlobal.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLOUD_SAVE_ERROR_TOAST,
  bindCloudSaveErrorToast,
} from './MinimalApp.jsx';

describe('cloud-save-error toast', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is a non-blocking toast, not a sticky authError', () => {
    const show = vi.fn();
    const unsub = bindCloudSaveErrorToast(show);
    window.dispatchEvent(new CustomEvent('cloud-save-error'));
    expect(show).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledWith(CLOUD_SAVE_ERROR_TOAST);
    expect(CLOUD_SAVE_ERROR_TOAST.toLowerCase()).toMatch(/cloud sync failed/);
    unsub();
    window.dispatchEvent(new CustomEvent('cloud-save-error'));
    expect(show).toHaveBeenCalledTimes(1);
  });
});
