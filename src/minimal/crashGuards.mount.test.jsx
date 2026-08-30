/* @vitest-environment jsdom */
/**
 * Crash fences — runtime mount / corrupt state.
 * Catches TDZ / render throws that only show up when opening Sounds or Meanings
 * after Today has already warmed the Study graph.
 */
import './__testReactGlobal.js';
import React, { act, Component } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

class Trap extends Component {
  constructor(props) {
    super(props);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch() {}
  render() {
    if (this.state.err) {
      return <div data-testid="trap">{String(this.state.err?.message || this.state.err)}</div>;
    }
    return this.props.children;
  }
}

let container;
let root;
const consoleErrors = [];

beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  consoleErrors.length = 0;
  vi.spyOn(console, 'error').mockImplementation((...args) => {
    consoleErrors.push(args.map((a) => (a && a.stack ? a.stack : String(a))).join(' '));
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  if (root) {
    act(() => root.unmount());
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  console.error.mockRestore?.();
});

function fatalConsole() {
  return consoleErrors.filter((m) =>
    /Cannot read|Cannot access|before initialization|TypeError|ReferenceError|Minified React|App crashed/i.test(m),
  );
}

function mount(el) {
  expect(() => {
    act(() => {
      root.render(<Trap>{el}</Trap>);
    });
  }).not.toThrow();
  const trap = container.querySelector('[data-testid="trap"]');
  expect(trap, trap?.textContent).toBeNull();
  expect(fatalConsole()).toEqual([]);
}

describe('crash fences: Sounds / ear mount', () => {
  it('imports and mounts Sounds after warming drillContentReady (Today path)', async () => {
    await import('./drillContentReady.js').then((m) => m.warmDrillContentGates());
    const Sounds = (await import('./Sounds.jsx')).default;
    mount(<Sounds isDesktop={false} onToneGym={() => {}} />);
    expect(container.textContent).toMatch(/Sounds/i);
  });

  it('mounts SoundMap with a corrupt phonetics ledger', async () => {
    localStorage.setItem('hanzi_phonetics_ledger', '{not-json');
    const SoundMap = (await import('./SoundMap.jsx')).default;
    mount(<SoundMap onTrain={() => {}} isDesktop compact />);
    expect(container.querySelector('.mn-sound-map')).toBeTruthy();
  });

  it('soundMapModel + masterySummary tolerate corrupt / empty ledger', async () => {
    localStorage.setItem('hanzi_phonetics_ledger', '{"version":1}');
    const { soundMapModel, masterySummary, recordTrialResult } = await import('./phoneticsLedger.js');
    expect(() => soundMapModel()).not.toThrow();
    expect(() => masterySummary()).not.toThrow();
    expect(() => recordTrialResult(null, true)).not.toThrow();
    expect(() => recordTrialResult('tone:2', true)).not.toThrow();
  });

  it('recordTrialResult resolves earMilestones without pulling notifications', async () => {
    const { recordTrialResult } = await import('./phoneticsLedger.js');
    for (let i = 0; i < 5; i++) recordTrialResult('tone:1', true);
    // Allow dynamic import microtask
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fatalConsole()).toEqual([]);
  });
});

describe('crash fences: Library Not yet', () => {
  it('mounts Library and opens Not yet grid without throwing', async () => {
    const Library = (await import('./Library.jsx')).default;
    const { loadSnapshot } = await import('./data.js');
    mount(<Library snapshot={loadSnapshot()} isDesktop onStudyWord={() => {}} />);
    const status = container.querySelector('select[aria-label="Meaning status"]');
    expect(status).toBeTruthy();
    act(() => {
      status.value = 'undiscovered';
      status.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(container.querySelector('[aria-label="Meanings grid"]')).toBeTruthy();
    expect(fatalConsole()).toEqual([]);
  });

  it('tap-to-mark on an undiscovered tile does not crash', async () => {
    const Library = (await import('./Library.jsx')).default;
    const { loadSnapshot, isWordSeen, markKnownMeaning } = await import('./data.js');
    const { VOCAB_BY_ID } = await import('../constants/vocabData.js');
    const id = Object.keys(VOCAB_BY_ID).find((k) => VOCAB_BY_ID[k].hsk === 1);
    expect(id).toBeTruthy();

    mount(<Library snapshot={loadSnapshot()} isDesktop onStudyWord={() => {}} />);
    const status = container.querySelector('select[aria-label="Meaning status"]');
    act(() => {
      status.value = 'undiscovered';
      status.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const tile = container.querySelector(`[aria-label^="Mark known:"]`);
    expect(tile).toBeTruthy();
    act(() => { tile.click(); });
    // Double-click timer: wait past 260ms and fire single-tap mark path
    await act(async () => {
      await new Promise((r) => setTimeout(r, 320));
    });
    expect(fatalConsole()).toEqual([]);

    // Direct API still works (UI may refresh via save event asynchronously)
    markKnownMeaning(id);
    expect(isWordSeen(loadSnapshot().srsMap[id])).toBe(true);
  });

  it('survives a huge / weird srsMap on the shelf', async () => {
    const Library = (await import('./Library.jsx')).default;
    const { loadSnapshot } = await import('./data.js');
    const snap = loadSnapshot();
    snap.srsMap = {
      ...snap.srsMap,
      __bogus: null,
      __weird: { introduced: true },
    };
    mount(<Library snapshot={snap} isDesktop={false} onStudyWord={() => {}} />);
    expect(fatalConsole()).toEqual([]);
  });
});
