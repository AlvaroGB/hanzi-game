/* @vitest-environment jsdom */
// Settings IA: everyday prefs are compact labeled rows (theme / language / HSK /
// session). Rare groups stay folded. Danger stays type-to-confirm gated.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({
  firebaseConfigured: true,
  auth: { currentUser: null },
  deleteUserData: vi.fn(),
  restoreProgressServer: vi.fn(),
  getMyClasses: vi.fn(async () => []),
  updateUserProfilePreferences: vi.fn(async () => {}),
  saveToCloud: vi.fn(),
  loadFromCloud: vi.fn(),
}));

import Settings from './Settings.jsx';

let container;
afterEach(() => {
  if (container) { container.remove(); container = null; }
  try { localStorage.clear(); } catch { /* */ }
});

const USER = { uid: 'u1', email: 'learner@example.com', displayName: 'Learner' };

function renderSettings(props = {}) {
  container = document.createElement('div');
  container.className = 'mn-root';
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(<Settings onClose={vi.fn()} onChanged={vi.fn()} {...props} />);
  });
  return root;
}

const heads = () => [...container.querySelectorAll('.mn-set-head-btn')]
  .map((b) => b.textContent.trim());

const headBtn = (label) => [...container.querySelectorAll('.mn-set-head-btn')]
  .find((b) => b.textContent.trim() === label);

describe('Settings sections', () => {
  it('keeps only the rare groups behind foldable headers', () => {
    const root = renderSettings({ user: USER });
    expect(heads()).toEqual(expect.arrayContaining([
      'Class', 'Tea House · Yun', 'Help & about', 'Danger zone',
    ]));
    expect(heads()).not.toEqual(expect.arrayContaining([
      'Appearance', 'Language', 'Study',
    ]));
    act(() => root.unmount());
  });

  it('opens on compact toggles and folds the rest away', () => {
    const root = renderSettings({ user: USER });
    expect(container.textContent).toMatch(/Preferences/);
    expect(container.textContent).toMatch(/Appearance/);
    expect(container.textContent).toMatch(/Language/);
    expect(container.textContent).toMatch(/HSK level/);
    expect(container.querySelector('.mn-pref-row')).toBeTruthy();

    const expanded = (label) => headBtn(label).getAttribute('aria-expanded');
    expect(expanded('Tea House · Yun')).toBe('false');
    expect(expanded('Help & about')).toBe('false');
    expect(expanded('Class')).toBe('false');
    expect(expanded('Danger zone')).toBe('false');
    act(() => root.unmount());
  });

  it('keeps a folded section reachable in one tap', () => {
    const root = renderSettings({ user: USER });
    expect(container.textContent).not.toMatch(/Interests she can lean on/);
    act(() => { headBtn('Tea House · Yun').click(); });
    expect(container.textContent).toMatch(/Interests she can lean on/);
    act(() => root.unmount());
  });

  it('hides the wipe controls behind a folded danger zone', () => {
    const root = renderSettings({ user: USER });
    expect(container.querySelector('#mn-clear-confirm')).toBe(null);
    expect(headBtn('Danger zone').closest('.mn-set-group').className).toMatch(/is-danger/);

    act(() => { headBtn('Danger zone').click(); });
    const input = container.querySelector('#mn-clear-confirm');
    expect(input).toBeTruthy();
    const clearBtn = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Clear all progress');
    expect(clearBtn.disabled).toBe(true);
    act(() => root.unmount());
  });

  it('shows theme, language and study dials without unfolding', () => {
    const root = renderSettings({ user: USER, theme: 'dark' });
    expect(container.textContent).toMatch(/Auto/);
    expect(container.textContent).toMatch(/HSK level/);
    expect(container.querySelector('[aria-label="HSK 1"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="HSK 2"]')).toBeTruthy();
    expect(container.querySelector('[aria-label="HSK 3"]')).toBeTruthy();
    expect(container.textContent).toMatch(/Cards per day/);
    expect(container.textContent).toMatch(/Cards per session/);
    expect(container.textContent).toMatch(/Manual status marks/);
    act(() => root.unmount());
  });

  it('lets the learner move HSK focus without wiping studied words', async () => {
    const { saveGame, loadGame, defaultStats } = await import('../utils/saveLoad.js');
    const { newMultiSrsEntry } = await import('../utils/srs.js');
    const vocab = (await import('../hsk-vocabulary.json')).default;
    const id = vocab.find((w) => w.hsk === 1)?.id;
    const card = newMultiSrsEntry();
    card.everCorrect = true;
    card.recall.repetitions = 5;
    saveGame({ [id]: card }, defaultStats(), [1], { hskFocusLevel: 1 });

    const root = renderSettings({ user: USER });
    const hsk2 = [...container.querySelectorAll('[role="radio"]')]
      .find((b) => b.getAttribute('aria-label') === 'HSK 2');
    expect(hsk2).toBeTruthy();
    act(() => { hsk2.click(); });
    const save = loadGame();
    expect(save.hskFocusLevel).toBe(2);
    expect(save.srsMap[id].recall.repetitions).toBe(5);
    act(() => root.unmount());
  });

  it('folds the rank ladder behind a disclosure', () => {
    const root = renderSettings({ user: USER });
    expect(container.textContent).not.toMatch(/climb a ladder of ranks/);
    const toggle = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Show rank ladder');
    act(() => { toggle.click(); });
    expect(container.textContent).toMatch(/climb a ladder of ranks/);
    act(() => root.unmount());
  });

  it('surfaces cloud sync state for signed-in learners only', () => {
    const root = renderSettings({ user: USER });
    expect(container.textContent).toMatch(/Nothing new to save yet/);
    act(() => root.unmount());

    const guest = renderSettings({ user: null });
    expect(container.textContent).not.toMatch(/Nothing new to save yet/);
    act(() => guest.unmount());
  });
});
