/* @vitest-environment jsdom */
// Interaction guard for the Match-twins card: tap a label, tap the slot under a
// character, and once the last slot is filled the grid grades all-or-nothing.
//
// The two things worth pinning are the grade itself (one wrong tab must sink the
// whole grid — that's what makes the drill a discrimination test rather than a
// coin flip) and the confused-with signal a miss reports, which feeds the same
// confusion map Look-alikes grows.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('./audio.js', () => ({
  speak: vi.fn(),
  speakSentence: vi.fn(),
  speakPhoneticsFoil: vi.fn(),
  hasPhoneticsFoil: () => false,
}));

const { LookAlikeMatchCard } = await import('./drillCards.jsx');
const { lookAlikeMatchSet } = await import('./Study.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;

const WORD = vocabAll.find(v => v.hanzi === '买');

let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (onDone) => act(() => root.render(<LookAlikeMatchCard word={WORD} onDone={onDone} />));
const click = (el) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
const buttonsWith = (text) => [...container.querySelectorAll('button')].filter((b) => {
  const t = b.textContent.replace(/\s+/g, ' ').trim();
  return t === text || t.endsWith(` ${text}`) || t.endsWith(text);
});

// The card picks its variant at random and shuffles both rows, so read the
// rendered grid back rather than assuming an order.
function readGrid() {
  const columns = [...container.querySelectorAll('[aria-label^="Label slot for "]')]
    .map(slot => ({ char: slot.getAttribute('aria-label').replace('Label slot for ', ''), slot }));
  const chars = columns.map(c => c.char);
  // Whichever variant's label set matches the rack is the one on screen.
  const variant = ['pinyin', 'meaning'].find(v => {
    const set = lookAlikeMatchSet(WORD, v);
    return set && set.chars.length === chars.length
      && set.chars.every(c => chars.includes(c.char))
      && set.chars.every(c => buttonsWith(c.label).length > 0);
  });
  const set = lookAlikeMatchSet(WORD, variant);
  const labelFor = Object.fromEntries(set.chars.map(c => [c.char, c.label]));
  // The rack is every label button that isn't one of the slots.
  const rackButton = (label) => [...container.querySelectorAll('button[data-n]')].find(
    (b) => b.textContent.includes(label),
  );
  return { columns, labelFor, rackButton };
}

function press(key) {
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('LookAlikeMatchCard', () => {
  it('grades correct when every character gets its own label', () => {
    const onDone = vi.fn();
    render(onDone);
    const { columns, labelFor, rackButton } = readGrid();
    expect(columns.length).toBeGreaterThanOrEqual(2);

    for (const col of columns) {
      click(rackButton(labelFor[col.char]));
      click(col.slot);
    }
    expect(onDone).not.toHaveBeenCalled(); // waits for an explicit Continue

    click(buttonsWith('Continue')[0]);
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('one swapped pair sinks the whole grid and reports the mix-up', () => {
    const onDone = vi.fn();
    render(onDone);
    const { columns, labelFor, rackButton } = readGrid();
    const target = columns.find(c => c.char === '买');
    const other = columns.find(c => c.char !== '买');
    const rest = columns.filter(c => c !== target && c !== other);

    // Swap the headword's label with a neighbour's; everything else is right.
    click(rackButton(labelFor[other.char]));
    click(target.slot);
    click(rackButton(labelFor[target.char]));
    click(other.slot);
    for (const col of rest) {
      click(rackButton(labelFor[col.char]));
      click(col.slot);
    }

    click(buttonsWith('Continue')[0]);
    expect(onDone).toHaveBeenCalledTimes(1);
    const [correct, opts] = onDone.mock.calls[0];
    expect(correct).toBe(false);
    // 卖 is real single-char vocab, so the miss carries its id through to rateWord.
    if (other.char === '卖') expect(opts.confusedWithId).toBeTruthy();
  });

  it('number keys pick a rack label then a character slot', () => {
    const onDone = vi.fn();
    render(onDone);
    const { columns, labelFor, rackButton } = readGrid();
    const col = columns[0];
    const label = labelFor[col.char];
    const rackIdx = [...container.querySelectorAll('button[data-n]')].findIndex(
      (b) => b.textContent.includes(label),
    );
    expect(rackIdx).toBeGreaterThanOrEqual(0);

    press(String(rackIdx + 1));
    // Second press is a slot index. If the label was also key 1, another 1
    // would deselect — place on a different column instead.
    const slotKey = rackIdx === 0 ? '2' : '1';
    const slotCol = rackIdx === 0 ? columns[1] : columns[0];
    press(slotKey);
    expect(slotCol.slot.textContent).toContain(label);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a filled slot pops its label back to the rack while the grid is unsolved', () => {
    const onDone = vi.fn();
    render(onDone);
    const { columns, labelFor, rackButton } = readGrid();
    const col = columns[0];
    const label = labelFor[col.char];

    click(rackButton(label));
    click(col.slot);
    expect(col.slot.textContent.trim()).toBe(label);

    click(col.slot);
    expect(col.slot.textContent.trim()).toBe('');
    expect(rackButton(label).disabled).toBe(false);
    expect(onDone).not.toHaveBeenCalled();
  });
});
