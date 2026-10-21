/* @vitest-environment jsdom */
// Regression guard for the "card advances on its own" bug.
//
// The Study runner derives its card pool with pickPool(), which is intentionally
// random (shuffle + fresh/studied split). The parent re-pushes a fresh `snapshot`
// prop — with a NEW srsMap object reference — DURING a session (markSeen/rateWord
// auto-sync to the cloud, the entitlement Firestore listener calls refresh(), a
// second tab fires a `storage` event). If the pool reacted to that, pickPool would
// re-run and the word at the current index would silently change — the card
// appearing to advance with no input. The pool (and introducedAtStart) must be
// frozen from the session-start snapshot. This test re-renders Study with a new
// srsMap reference and asserts the visible card does not change.
// Must precede the Study import: installs the `React` global the classic-runtime
// JSX transform expects (see the module's comment). Import order matters.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

// Silence the audio/side-effect leaves so the runner mounts cleanly in jsdom.
vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
  assignStoryVoices: vi.fn(),
  voiceForSpeaker: vi.fn(),
  whenSentenceIdle: (fn) => { fn(); return () => {}; },
  prefetchSentence: vi.fn(),
  cancelSentencePrefetch: vi.fn(),
}));
// markSeen / rateWord persist to localStorage; no-op them so a mount doesn't write.
vi.mock('./data.js', async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, markSeen: vi.fn(), rateWord: vi.fn() };
});

import Study from './Study.jsx';
import vocabAll from '../hsk-vocabulary.json';

const vocab = vocabAll.filter((v) => v.hsk >= 1 && v.hsk <= 3);

// Build a snapshot whose srsMap marks a batch of HSK-1 words as introduced +
// studied, so the pool is populated with graded cards (not just teach cards).
function makeSnapshot() {
  const now = Date.now();
  const srsMap = {};
  for (const w of vocab.filter((v) => v.hsk === 1).slice(0, 40)) {
    srsMap[w.id] = {
      introduced: true,
      lastSeen: now,
      recall: { repetitions: 2, interval: 1, easeFactor: 2.5, nextReview: now - 1000 },
    };
  }
  return { hsk: [1], srsMap };
}

function cardSignature(container) {
  // The big hanzi the card shows — stable identity of the current card.
  const hero = container.querySelector('.mn-hanzi-hero, .mn-hanzi');
  return (hero?.textContent || container.textContent || '').trim();
}

describe('Study session pool is frozen at mount', () => {
  let root, host;
  afterEach(() => {
    act(() => root?.unmount());
    host?.remove();
  });

  it('does not change the current card when the parent re-pushes a new snapshot reference', () => {
    const snap = makeSnapshot();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    act(() => {
      root.render(
        <Study snapshot={snap} onExit={() => {}} isDesktop focusSkill="recall" />
      );
    });
    const before = cardSignature(host);
    expect(before.length).toBeGreaterThan(0);

    // Re-push the SAME data behind a brand-new srsMap object reference — exactly
    // what loadSnapshot() produces on a mid-session storage/entitlement refresh.
    for (let i = 0; i < 5; i += 1) {
      const fresh = { hsk: [...snap.hsk], srsMap: { ...snap.srsMap } };
      act(() => {
        root.render(
          <Study snapshot={fresh} onExit={() => {}} isDesktop focusSkill="recall" />
        );
      });
    }
    expect(cardSignature(host)).toBe(before);
  });
});
