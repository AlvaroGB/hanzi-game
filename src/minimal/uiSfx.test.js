/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getState = vi.fn(() => ({ sfxEnabled: true }));
vi.mock('../store/useSettingsStore.js', () => ({
  default: { getState: () => getState() },
}));

import { playUiSfx, playGradeSfx } from './uiSfx.js';

describe('uiSfx', () => {
  let startOsc;
  let startBuf;

  beforeEach(() => {
    getState.mockReturnValue({ sfxEnabled: true });
    startOsc = vi.fn();
    startBuf = vi.fn();
    class FakeOsc {
      constructor() {
        this.frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
        this.type = 'sine';
      }
      connect() { return this; }
      start(...a) { startOsc(...a); }
      stop() {}
    }
    class FakeBufSrc {
      constructor() {
        this.buffer = null;
        this.playbackRate = { value: 1 };
      }
      connect() { return this; }
      start(...a) { startBuf(...a); }
      stop() {}
    }
    class FakeGain {
      constructor() {
        this.gain = {
          value: 1,
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        };
      }
      connect() { return this; }
    }
    class FakeFilter {
      constructor() {
        this.type = 'lowpass';
        this.Q = { value: 1 };
        this.frequency = { value: 0, setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
      }
      connect() { return this; }
    }
    class FakeCtx {
      constructor() {
        this.state = 'running';
        this.currentTime = 0;
        this.sampleRate = 44100;
        this.destination = {};
      }
      resume() { return Promise.resolve(); }
      createOscillator() { return new FakeOsc(); }
      createBufferSource() { return new FakeBufSrc(); }
      createGain() { return new FakeGain(); }
      createBiquadFilter() { return new FakeFilter(); }
      createBuffer(_ch, len) {
        return { getChannelData: () => new Float32Array(len) };
      }
    }
    vi.stubGlobal('AudioContext', FakeCtx);
    vi.stubGlobal('webkitAudioContext', FakeCtx);
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
  });

  it('no-ops when sfx disabled', () => {
    getState.mockReturnValue({ sfxEnabled: false });
    playUiSfx('reveal');
    expect(startOsc).not.toHaveBeenCalled();
    expect(startBuf).not.toHaveBeenCalled();
  });

  it('skips decorative wind under reduced motion', () => {
    vi.stubGlobal('matchMedia', (q) => ({
      matches: String(q).includes('prefers-reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }));
    playUiSfx('card_enter');
    expect(startBuf).not.toHaveBeenCalled();
  });

  it('plays grade ticks even under reduced motion', () => {
    vi.stubGlobal('matchMedia', (q) => ({
      matches: String(q).includes('prefers-reduced-motion'),
      addEventListener() {},
      removeEventListener() {},
    }));
    playGradeSfx(true);
    expect(startOsc).toHaveBeenCalled();
  });

  it('playGradeSfx maps miss', () => {
    playGradeSfx(false);
    expect(startOsc).toHaveBeenCalled();
  });

  it('plays a warm session-complete lift, not the finale sting', () => {
    playUiSfx('session_done');
    expect(startOsc).toHaveBeenCalled();
    expect(startBuf).not.toHaveBeenCalled();
  });

  it('plays ominous finale sting', () => {
    playUiSfx('finale');
    expect(startOsc).toHaveBeenCalled();
    expect(startBuf).toHaveBeenCalled();
  });
});
