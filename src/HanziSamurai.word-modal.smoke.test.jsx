/* @vitest-environment jsdom */
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./firebase', () => ({
  auth: { currentUser: null },
  saveToCloud: vi.fn(() => Promise.resolve()),
  deleteCloudSave: vi.fn(() => Promise.resolve()),
  signInWithGoogle: vi.fn(() => Promise.resolve()),
  signOutUser: vi.fn(() => Promise.resolve()),
  deleteUserData: vi.fn(() => Promise.resolve()),
  submitFeedback: vi.fn(() => Promise.resolve()),
}));

vi.mock('./hooks/useFirebaseAuth', () => ({
  useFirebaseAuth: () => ({ user: null, authLoading: false }),
}));

vi.mock('./hooks/useAccessState', () => ({
  useAccessState: () => ({
    profile: null,
    accessLabel: 'Free',
    hasPaidAccess: false,
    hasTeacherAccess: false,
    smartTrainingGate: null,
    recordSmartTrainingStart: vi.fn(),
    beginCheckout: vi.fn(),
    openCustomerPortal: vi.fn(),
    requestMarketingDoubleOptIn: vi.fn(),
    unsubscribeMarketing: vi.fn(),
  }),
}));

vi.mock('./hooks/useCloudSync', () => ({
  useCloudSync: () => ({
    loadFromCloud: vi.fn(() => Promise.resolve(null)),
  }),
}));

vi.mock('./systems/AudioSystem.js', () => ({
  default: {
    destroy: vi.fn(),
    init: vi.fn(),
    playMusic: vi.fn(),
    playSound: vi.fn(),
    preloadStageAudio: vi.fn(),
    resume: vi.fn(),
    setAmbientForState: vi.fn(),
    setMuted: vi.fn(),
    setVolume: vi.fn(),
    setSpeechVolume: vi.fn(),
    speak: vi.fn(() => Promise.resolve(true)),
    speakMale: vi.fn(() => Promise.resolve(true)),
    speakSentence: vi.fn(() => Promise.resolve(true)),
    stopSpeech: vi.fn(),
  },
}));

vi.mock('./components/MainMenu.jsx', () => ({
  default: function MockMainMenu({ setGameState }) {
    return (
      <button data-testid="open-vocabulary" onClick={() => setGameState('vocabulary')}>
        Open Vocabulary
      </button>
    );
  },
}));

import HanziSamurai from './HanziSamurai.jsx';
import { ALL_VOCAB } from './constants/vocabData.js';
import { GUEST_SAVE_KEY } from './utils/saveLoad.js';

const now = 1_714_000_000_000;

const createSkillCard = () => ({
  interval: 3,
  repetitions: 2,
  easeFactor: 2.5,
  nextReview: now + 86_400_000,
  lastSeen: now,
});

const createStudiedEntry = () => ({
  recall: createSkillCard(),
  reading: createSkillCard(),
  listening: createSkillCard(),
  production: createSkillCard(),
  phonetics: createSkillCard(),
  writing: createSkillCard(),
  context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
  speed: { recall: null, reading: null, listening: null, production: null, phonetics: null, writing: null },
  confusedWith: {},
  lastSeen: now,
  recoveryShown: null,
  lastDrillType: null,
});

const seedGuestSave = (studiedWords = ALL_VOCAB) => {
  const srsMap = Object.fromEntries(studiedWords.map((word) => [word.id, createStudiedEntry()]));
  localStorage.setItem('hanzi_seen_intro', '1');
  localStorage.setItem('hanzi_vocab_tip_seen', '1');
  localStorage.setItem('hanzi_ui_language', 'en');
  localStorage.setItem(GUEST_SAVE_KEY, JSON.stringify({
    version: 8,
    firstSmartTrainingCompleted: true,
    srsMap,
    stats: { gamesPlayed: 0, timePlayed: 0 },
    grammarMap: {},
    hskLevels: null,
    timestamp: now,
  }));
};

const click = async (element) => {
  await act(async () => {
    element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

const waitFor = async (predicate, timeoutMs = 15_000) => {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate()) return;
    await act(async () => {
      await Promise.resolve();
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  throw new Error('Timed out waiting for condition');
};

const createStorage = () => {
  const store = new Map();
  return {
    getItem: (key) => store.has(key) ? store.get(key) : null,
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
    clear: () => { store.clear(); },
    key: (index) => Array.from(store.keys())[index] ?? null,
    get length() { return store.size; },
  };
};

// Heavy legacy-app smoke test: mounts the whole HanziSamurai monolith once per
// vocab word (~1500×), minutes-long under jsdom. Skipped in the fast suite / CI
// gate; run on demand with `npm run test:smoke` (sets RUN_SMOKE=1). Retire it
// with the legacy app once the minimal UI becomes the default.
const describeSmoke = process.env.RUN_SMOKE === '1' ? describe : describe.skip;

describeSmoke('Mind map word modal', () => {
  let container;
  let consoleErrorMock;

  beforeEach(() => {
    const storage = createStorage();
    Object.defineProperty(window, 'localStorage', { writable: true, configurable: true, value: storage });
    Object.defineProperty(globalThis, 'localStorage', { writable: true, configurable: true, value: storage });

    consoleErrorMock = vi.spyOn(console, 'error').mockImplementation(() => {});

    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn((query) => ({
        matches: query === '(display-mode: standalone)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    Object.defineProperty(window, 'visualViewport', {
      writable: true,
      value: {
        height: 900,
        width: 1440,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      },
    });

    Object.defineProperty(document, 'fonts', {
      writable: true,
      value: {
        load: vi.fn(() => Promise.resolve([])),
        ready: Promise.resolve(),
      },
    });

    window.requestAnimationFrame = (cb) => setTimeout(() => cb(0), 0);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
    window.scrollTo = vi.fn();
    window.fetch = vi.fn(() => Promise.resolve({ ok: true, json: async () => ({}) }));
    window.speechSynthesis = {
      cancel: vi.fn(),
      speak: vi.fn(),
      getVoices: vi.fn(() => []),
    };
    window.AudioContext = class MockAudioContext {
      constructor() {
        this.state = 'running';
        this.destination = {};
      }
      resume() { return Promise.resolve(); }
      addEventListener() {}
      removeEventListener() {}
      createGain() { return { connect() {}, gain: { value: 1 } }; }
      createBufferSource() {
        return { connect() {}, start() {}, stop() {}, addEventListener() {}, buffer: null };
      }
      decodeAudioData() { return Promise.resolve({}); }
    };
    window.webkitAudioContext = window.AudioContext;

    container = document.createElement('div');
    document.body.innerHTML = '';
    document.body.appendChild(container);
  });

  afterEach(async () => {
    consoleErrorMock?.mockRestore();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('opens every studied word tile without crashing or falling back', async () => {
    for (const [index, word] of ALL_VOCAB.entries()) {
      localStorage.clear();
      seedGuestSave([word]);
      container.innerHTML = '';
      const root = createRoot(container);

      if ((index + 1) % 250 === 0) {
        console.log(`Verified ${index + 1}/${ALL_VOCAB.length} word modals`);
      }

      await act(async () => {
        root.render(<HanziSamurai />);
      });

      await waitFor(() => container.querySelector('[data-testid="open-vocabulary"]'));
      await click(container.querySelector('[data-testid="open-vocabulary"]'));
      await waitFor(() => container.querySelectorAll('[data-testid="vocab-tile"]').length === 1);

      const tile = container.querySelector('[data-testid="vocab-tile"]');
      expect(tile, `Missing tile for ${word.id}`).toBeTruthy();
      await click(tile);

      expect(
        container.querySelector('[data-testid="vocab-detail-fallback"]'),
        `Fallback rendered for ${word.id} at position ${index + 1}/${ALL_VOCAB.length}`,
      ).toBeNull();

      const modal = container.querySelector('[data-testid="vocab-detail-modal"]');
      expect(modal, `Modal did not open for ${word.id}`).toBeTruthy();

      const closeButton = container.querySelector('[data-testid="vocab-detail-close"]');
      expect(closeButton, `Close button missing for ${word.id}`).toBeTruthy();
      await click(closeButton);

      expect(
        container.querySelector('[data-testid="vocab-detail-modal"]'),
        `Modal did not close cleanly for ${word.id}`,
      ).toBeNull();

      await act(async () => {
        root.unmount();
      });
    }

    const modalErrors = consoleErrorMock.mock.calls.filter(([firstArg]) =>
      String(firstArg).includes('[word modal] failed to render modal:')
    );
    expect(modalErrors).toEqual([]);
  }, 300_000);
});
