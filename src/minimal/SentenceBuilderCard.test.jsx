/* @vitest-environment jsdom */
// Sentence builder: tap-to-place still works; pointer-drag can target a chosen
// empty slot (additive path, same ghost pattern as lookalike-match).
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

const sentenceBuilderSample = vi.fn();
vi.mock('./Study.jsx', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    sentenceBuilderSample: (...args) => sentenceBuilderSample(...args),
  };
});

const { SentenceBuilderCard } = await import('./drillCards.jsx');
const { speak, speakSentence } = await import('./audio.js');

const SAMPLE = {
  tiles: ['我', '喜欢', '你'],
  trailing: '。',
  sample: { zh: '我喜欢你。', py: 'wǒ xǐhuān nǐ', en: 'I like you.' },
};

let container;
let root;

beforeEach(() => {
  vi.clearAllMocks();
  sentenceBuilderSample.mockReturnValue({ ...SAMPLE });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const word = { id: 'sb-test', hanzi: '喜欢', pinyin: 'xǐhuān', meanings: [{ en: 'like' }] };

function render(onDone = vi.fn()) {
  act(() => root.render(<SentenceBuilderCard word={word} studiedIds={new Set()} onDone={onDone} />));
  return onDone;
}

function rackButtons(tiles = SAMPLE.tiles) {
  return [...container.querySelectorAll('button')].filter((b) => {
    const label = b.getAttribute('aria-label') || '';
    return !label.startsWith('Slot') && !label.includes('Play') && b.textContent.trim()
      && !b.textContent.includes('Continue')
      && tiles.includes(b.textContent.trim());
  });
}

function slotButtons() {
  return [...container.querySelectorAll('button[aria-label^="Slot "]')];
}

function firePointer(el, type, clientX, clientY, pointerId = 1) {
  el.dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerId, clientX, clientY, button: 0,
  }));
}

describe('SentenceBuilderCard', () => {
  it('places via tap into the next empty slot and grades on full fill', () => {
    const onDone = render();
    expect(container.textContent).toMatch(/Tap or drag/);

    // Place in correct order by reading rack labels
    for (const tile of SAMPLE.tiles) {
      const btn = rackButtons().find((b) => b.textContent.trim() === tile && !b.disabled);
      expect(btn).toBeTruthy();
      act(() => btn.click());
    }
    expect(container.textContent).toMatch(/Correct order/);
    expect(speakSentence).toHaveBeenCalledWith(SAMPLE.sample.zh);
    expect(speak).toHaveBeenCalled();
    act(() => {
      [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Continue')?.click();
    });
    expect(onDone).toHaveBeenCalledWith(true);
  });

  it('drag-drops a rack tile onto a chosen empty slot', () => {
    render();
    const rack = rackButtons();
    const slots = slotButtons();
    expect(slots.length).toBe(3);

    const tile = rack[0];
    const target = slots[2]; // drop onto the last empty slot, not the first
    const tileText = tile.textContent.trim();

    const tr = tile.getBoundingClientRect();
    const sr = target.getBoundingClientRect();
    // jsdom rects are often 0×0 — stub hit-testing via mocked getBoundingClientRect
    vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({
      left: 200, right: 260, top: 100, bottom: 148, width: 60, height: 48,
      x: 200, y: 100, toJSON() {},
    });

    act(() => {
      firePointer(tile, 'pointerdown', tr.left || 10, tr.top || 10);
      firePointer(tile, 'pointermove', 20, 20); // under threshold
      firePointer(tile, 'pointermove', 220, 120); // drag + over slot 3
      firePointer(tile, 'pointerup', 220, 120);
    });

    expect(target.textContent.trim()).toBe(tileText);
    // First two slots still empty
    expect(slots[0].textContent.trim()).toBe('');
    expect(slots[1].textContent.trim()).toBe('');
    void sr;
  });

  // Chinese word order is flexible in places, so a sentence can carry reviewed
  // alternate orders. Matching one is CORRECT — but the debrief still teaches the
  // canonical sentence, because its pinyin/translation/audio are tied to that
  // exact string and can't be re-rendered in the learner's order.
  describe('reviewed alternate orders', () => {
    const ALT_SAMPLE = {
      tiles: ['他', '每天', '学习'],
      trailing: '。',
      alternates: [['每天', '他', '学习']],
      sample: { zh: '他每天学习。', py: 'tā měitiān xuéxí', en: 'He studies every day.' },
    };
    const place = (order) => {
      for (const tile of order) {
        const btn = rackButtons(ALT_SAMPLE.tiles).find((b) => b.textContent.trim() === tile && !b.disabled);
        expect(btn).toBeTruthy();
        act(() => btn.click());
      }
    };

    beforeEach(() => {
      speakSentence.mockClear();
      sentenceBuilderSample.mockReturnValue({ ...ALT_SAMPLE });
    });

    it('credits an alternate order and still shows the canonical sentence', () => {
      const onDone = render();
      place(['每天', '他', '学习']);

      expect(container.textContent).toMatch(/That order is also correct/);
      expect(container.textContent).not.toMatch(/One correct order/);
      // The canonical form is still taught, labelled as the more natural phrasing.
      expect(container.textContent).toMatch(/More natural/);
      const play = container.querySelector('button[aria-label="Play sentence"]');
      expect(play.textContent.replace(/\s/g, '')).toBe('他每天学习。');
      expect(container.textContent).toMatch(/tā měitiān xuéxí/);
      expect(container.textContent).toMatch(/He studies every day\./);
      // …and the audio still plays the canonical string, not the learner's order.
      act(() => play.click());
      expect(speakSentence).toHaveBeenCalledWith('他每天学习。');

      act(() => {
        [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Continue')?.click();
      });
      expect(onDone).toHaveBeenCalledWith(true);
    });

    it('keeps the canonical order correct with its own copy', () => {
      render();
      place(['他', '每天', '学习']);
      expect(container.textContent).toMatch(/Correct order/);
      expect(container.textContent).not.toMatch(/also correct/);
      expect(container.textContent).not.toMatch(/More natural/);
    });

    it('still marks a genuinely wrong order wrong', () => {
      const onDone = render();
      place(['学习', '他', '每天']);
      expect(container.textContent).toMatch(/One correct order/);
      expect(container.textContent).not.toMatch(/also correct/);
      act(() => {
        [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Continue')?.click();
      });
      expect(onDone).toHaveBeenCalledWith(false);
    });
  });
});
