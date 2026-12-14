/* @vitest-environment jsdom */
// One action pattern on all four Knowledge lenses: the primary practises the
// selected item, "I know this"/"Undo" round-trips, a Sounds tile opens its
// detail instead of a session, and each tab has exactly one tab-level action.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';

vi.mock('../firebase', () => ({ logEvent: vi.fn() }));
vi.mock('./audio.js', () => ({
  speak: vi.fn(), speakSentence: vi.fn(), speakSyllable: vi.fn(() => Promise.resolve(true)),
}));

import Library from './Library.jsx';
import Characters from './Characters.jsx';
import Sounds from './Sounds.jsx';
import GrammarRules from './GrammarRules.jsx';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { CHAR_LIST } from '../constants/charFrequency.js';
import { CHAR_LEDGER_KEY, charStatus } from './charLedger.js';
import { MEANING_OVERRIDES_KEY, effectiveMeaningStatus } from './meaningOverrides.js';

let container;
beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
  const root = document.createElement('div');
  root.className = 'mn-root';
  document.body.appendChild(root);
});
afterEach(() => {
  if (container) { container.remove(); container = null; }
  document.querySelectorAll('.mn-root').forEach((el) => el.remove());
});

function mount(node) {
  container = document.createElement('div');
  document.body.appendChild(container);
  const r = createRoot(container);
  act(() => { r.render(node); });
  return { c: container, root: r };
}

const q = (sel) => document.querySelector(sel);
const qa = (sel) => document.querySelectorAll(sel);
const emptySnap = { srsMap: {}, hsk: [1], studiedEverCount: 0, itemsStudied: 0 };
const hsk1Word = () => Object.values(VOCAB_BY_ID).find((w) => w.hsk === 1 && w.id && w.hanzi);

describe('Meanings', () => {
  it('has one tab-level action that studies new words', () => {
    const onStudyNewWords = vi.fn();
    mount(<Library snapshot={emptySnap} isDesktop onStudyWord={vi.fn()} onStudyNewWords={onStudyNewWords} onSelectLens={vi.fn()} />);
    const btns = qa('[data-testid="knowledge-tab-action"]');
    expect(btns).toHaveLength(1);
    expect(btns[0].textContent).toBe('Study new meanings');
    act(() => { btns[0].click(); });
    expect(onStudyNewWords).toHaveBeenCalledTimes(1);
  });

  it('primary "Practise this word" launches the focused session for that word', () => {
    const word = hsk1Word();
    const onStudyWord = vi.fn();
    mount(<Library snapshot={emptySnap} isDesktop={false} preselect={word} onConsumePreselect={vi.fn()} onStudyWord={onStudyWord} />);
    const primary = q('[data-testid="word-practise"]');
    expect(primary).toBeTruthy();
    expect(primary.textContent).toBe('Practise this word');
    expect(qa('.mn-kd-primary')).toHaveLength(1);
    act(() => { primary.click(); });
    expect(onStudyWord).toHaveBeenCalledWith(expect.objectContaining({ id: word.id }));
    // No fake "Learned in Study" pill, no "Move to Learning".
    expect(document.body.textContent).not.toMatch(/Move to Learning|Learned in Study|Study this word/);
  });

  it('I know this / Undo round-trips through the meaning-overrides ledger only', () => {
    const word = hsk1Word();
    mount(<Library snapshot={emptySnap} isDesktop={false} preselect={word} onConsumePreselect={vi.fn()} onStudyWord={vi.fn()} />);
    expect(q('[data-testid="knowledge-status"]').textContent).toMatch(/Not yet/);
    act(() => { q('[data-testid="knowledge-know"]').click(); });
    expect(q('[data-testid="knowledge-status"]').textContent).toMatch(/Learning/);
    expect(effectiveMeaningStatus(word.id, undefined)).toBe('learning');
    expect(JSON.parse(localStorage.getItem(MEANING_OVERRIDES_KEY)).meanings[word.id].status).toBe('learning');
    act(() => { q('[data-testid="knowledge-undo"]').click(); });
    expect(q('[data-testid="knowledge-status"]').textContent).toMatch(/Not yet/);
    expect(q('[data-testid="knowledge-know"]')).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(MEANING_OVERRIDES_KEY)).meanings[word.id]).toBeUndefined();
  });
});

describe('Characters', () => {
  const item = CHAR_LIST.find((c) => c.singleIds?.length);
  const openTile = () => {
    const tile = [...qa('[role="listitem"]')].find((el) => (el.textContent || '').includes(item.char));
    expect(tile).toBeTruthy();
    act(() => { tile.click(); });
  };

  it('has one tab-level action: Learn new characters (not repeated in the rail)', () => {
    const onDiscoverChars = vi.fn();
    mount(<Characters snapshot={emptySnap} isDesktop onStudyWord={vi.fn()} onDiscoverChars={onDiscoverChars} onSelectLens={vi.fn()} />);
    const btns = qa('[data-testid="knowledge-tab-action"]');
    expect(btns).toHaveLength(1);
    expect(btns[0].textContent).toBe('Learn new characters');
    expect([...qa('button')].filter((b) => b.textContent === 'Learn new characters')).toHaveLength(1);
    act(() => { btns[0].click(); });
    expect(onDiscoverChars).toHaveBeenCalledTimes(1);
  });

  it('primary "Practise this character" studies its own one-character meaning', () => {
    const onStudyWord = vi.fn();
    mount(<Characters snapshot={emptySnap} isDesktop={false} onStudyWord={onStudyWord} />);
    openTile();
    const primary = q('[data-testid="char-practise"]');
    expect(primary.textContent).toBe('Practise this character');
    act(() => { primary.click(); });
    expect(onStudyWord).toHaveBeenCalledTimes(1);
    expect(onStudyWord.mock.calls[0][0].hanzi).toBe(item.char);
    expect(document.body.textContent).not.toMatch(/Study this meaning|Move to Learning/);
  });

  it('I know this / Undo round-trips through the char ledger', () => {
    mount(<Characters snapshot={emptySnap} isDesktop={false} onStudyWord={vi.fn()} />);
    openTile();
    expect(charStatus(item.char, {})).toBe('unknown');
    act(() => { q('[data-testid="knowledge-know"]').click(); });
    expect(charStatus(item.char, {})).toBe('learning');
    expect(JSON.parse(localStorage.getItem(CHAR_LEDGER_KEY)).chars[item.char])
      .toMatchObject({ status: 'learning', source: 'manual' });
    act(() => { q('[data-testid="knowledge-undo"]').click(); });
    expect(charStatus(item.char, {})).toBe('unknown');
    expect(JSON.parse(localStorage.getItem(CHAR_LEDGER_KEY)).chars[item.char]).toBeUndefined();
    expect(q('[data-testid="knowledge-know"]')).toBeTruthy();
  });

  it('Write it opens the stroke-order panel', () => {
    mount(<Characters snapshot={emptySnap} isDesktop={false} onStudyWord={vi.fn()} />);
    openTile();
    act(() => { q('[data-testid="char-write"]').click(); });
    expect(q('[data-testid="char-write-panel"]')).toBeTruthy();
  });
});

describe('Sounds', () => {
  it('a tile tap opens the detail panel, not a session; Practise launches Tone gym on it', () => {
    const onToneGym = vi.fn();
    mount(<Sounds isDesktop onToneGym={onToneGym} onSelectLens={vi.fn()} />);
    const tile = q('[aria-label="b"][aria-haspopup="dialog"]');
    expect(tile).toBeTruthy();
    act(() => { tile.click(); });
    expect(onToneGym).not.toHaveBeenCalled();
    const panel = q('[data-testid="sound-detail"]');
    expect(panel).toBeTruthy();
    expect(panel.textContent).toMatch(/no Tone gym tries yet/);
    const primary = q('[data-testid="sound-practise"]');
    expect(primary.textContent).toBe('Practise this sound');
    act(() => { primary.click(); });
    expect(onToneGym).toHaveBeenCalledWith({ focus: 'c:b-p' });
    expect(q('[data-testid="sound-detail"]')).toBeNull();
  });

  it('Confused with… lists minimal pairs', () => {
    mount(<Sounds isDesktop={false} onToneGym={vi.fn()} onSelectLens={vi.fn()} />);
    act(() => { q('[aria-label="b"][aria-haspopup="dialog"]').click(); });
    act(() => { q('[data-testid="sound-pairs-btn"]').click(); });
    expect(q('[data-testid="sound-pairs"]').textContent).toMatch(/bā.*pā/);
  });

  it('has one tab-level action: Continue Tone gym', () => {
    const onToneGym = vi.fn();
    mount(<Sounds isDesktop onToneGym={onToneGym} onSelectLens={vi.fn()} />);
    const btns = qa('[data-testid="knowledge-tab-action"]');
    expect(btns).toHaveLength(1);
    expect(btns[0].textContent).toBe('Continue Tone gym');
    act(() => { btns[0].click(); });
    expect(onToneGym).toHaveBeenCalledWith();
  });
});

describe('Grammar', () => {
  const snap = { srsMap: {}, hsk: [1, 2, 3] };

  it('has one tab-level action: Practise next pattern', () => {
    const onPracticeGrammar = vi.fn();
    mount(<GrammarRules snapshot={snap} isDesktop onPracticeGrammar={onPracticeGrammar} onSelectLens={vi.fn()} />);
    const btns = qa('[data-testid="knowledge-tab-action"]');
    expect(btns).toHaveLength(1);
    expect(btns[0].textContent).toBe('Practise next pattern');
    act(() => { btns[0].click(); });
    expect(onPracticeGrammar).toHaveBeenCalledTimes(1);
  });

  it('primary "Practise this pattern" sits above the reference and names the rule', () => {
    const onPracticeGrammar = vi.fn();
    mount(<GrammarRules snapshot={snap} isDesktop onPracticeGrammar={onPracticeGrammar} onSelectLens={vi.fn()} />);
    const chip = [...qa('.mn-grammar-list button')].find((b) => !b.disabled && !/Opens|Se abre/.test(b.textContent || '') && b.querySelector('.mn-grammar-status:not(.is-locked)'));
    expect(chip).toBeTruthy();
    act(() => { chip.click(); });
    const primary = q('[data-testid="grammar-practise"]');
    expect(primary.textContent).toBe('Practise this pattern');
    // Above the fold: the primary comes before the reference prose.
    const prose = q('.mn-grammar-detail-prose');
    expect(primary.compareDocumentPosition(prose) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => { primary.click(); });
    expect(onPracticeGrammar).toHaveBeenCalledWith(expect.objectContaining({ ruleId: expect.anything() }));
    expect(document.body.textContent).not.toMatch(/Practice patterns/);
  });
});

describe('Shared detail container (KnowledgeDetailShell)', () => {
  const snap = { srsMap: {}, hsk: [1, 2, 3] };
  const firstTile = () => qa('[data-testid="char-grid"] [role="listitem"]')[0];

  it('desktop: every lens shows its detail as a side pane, never a modal', () => {
    // Characters: the pane takes the rail's column; ✕ brings the rail back.
    const a = mount(<Characters snapshot={emptySnap} isDesktop onStudyWord={vi.fn()} onSelectLens={vi.fn()} />);
    expect(q('.mn-inv-rail')).toBeTruthy();
    act(() => { firstTile().click(); });
    const pane = q('.mn-kd-pane[data-testid="char-detail"]');
    expect(pane).toBeTruthy();
    expect(pane.closest('.mn-inv-body.mn-kd-split')).toBeTruthy();
    expect(q('[role="dialog"]')).toBeNull();
    expect(q('.mn-inv-rail')).toBeNull();
    act(() => { q('[data-testid="knowledge-close"]').click(); });
    expect(q('[data-testid="char-detail"]')).toBeNull();
    expect(q('.mn-inv-rail')).toBeTruthy();
    act(() => a.root.unmount());
    container.remove(); container = null;

    // Sounds: same pane in the Your-ear rail's column.
    const b = mount(<Sounds isDesktop onToneGym={vi.fn()} onSelectLens={vi.fn()} />);
    act(() => { q('[aria-label="b"][aria-haspopup="dialog"]').click(); });
    expect(q('.mn-kd-pane[data-testid="sound-detail"]')).toBeTruthy();
    expect(q('.mn-inv-rail')).toBeNull();
    // Only the tapped tile is ringed, even though b and p share a pair key.
    expect(q('[aria-label="b"][aria-haspopup="dialog"]').getAttribute('aria-current')).toBe('true');
    expect(q('[aria-label="p"][aria-haspopup="dialog"]').getAttribute('aria-current')).toBeNull();
    act(() => b.root.unmount());
    container.remove(); container = null;

    // Grammar + Meanings: always a selection on desktop, in the same pane.
    const c = mount(<GrammarRules snapshot={snap} isDesktop onPracticeGrammar={vi.fn()} onSelectLens={vi.fn()} />);
    expect(q('.mn-kd-pane[data-testid="grammar-detail"]')).toBeTruthy();
    act(() => c.root.unmount());
    container.remove(); container = null;

    mount(<Library snapshot={emptySnap} isDesktop preselect={hsk1Word()} onConsumePreselect={vi.fn()} onStudyWord={vi.fn()} onSelectLens={vi.fn()} />);
    expect(q('.mn-kd-pane[data-testid="word-detail"]')).toBeTruthy();
    expect(q('[role="dialog"]')).toBeNull();
  });

  it('phone: every lens opens the same bottom sheet with eyebrow and ✕', () => {
    const word = hsk1Word();
    const a = mount(<Library snapshot={emptySnap} isDesktop={false} preselect={word} onConsumePreselect={vi.fn()} onStudyWord={vi.fn()} />);
    expect(q('.mn-kd-sheet[data-testid="word-detail"]')).toBeTruthy();
    act(() => a.root.unmount());
    container.remove(); container = null;

    const b = mount(<GrammarRules snapshot={snap} isDesktop={false} onPracticeGrammar={vi.fn()} />);
    expect(q('[data-testid="grammar-detail"]')).toBeNull();
    const chip = [...qa('.mn-grammar-list button.mn-grammar-chip')].find((el) => !el.classList.contains('is-locked'));
    act(() => { chip.click(); });
    const sheet = q('.mn-kd-sheet[data-testid="grammar-detail"]');
    expect(sheet).toBeTruthy();
    expect(sheet.getAttribute('role')).toBe('dialog');
    expect(sheet.querySelector('.mn-kd-shell-eyebrow').textContent).toMatch(/HSK/);
    act(() => { q('[data-testid="knowledge-close"]').click(); });
    expect(q('[data-testid="grammar-detail"]')).toBeNull();
    act(() => b.root.unmount());
  });

  it('an unstudied character shows one quiet line instead of 0 / 0 / 0 tiles', () => {
    mount(<Characters snapshot={emptySnap} isDesktop onStudyWord={vi.fn()} onSelectLens={vi.fn()} />);
    act(() => { firstTile().click(); });
    expect(q('[data-testid="char-not-studied"]').textContent).toBe('Not studied yet');
    expect(q('[data-testid="char-exposure"]')).toBeNull();
  });

  it('Esc closes the pane without reaching the app shell', () => {
    const shellEsc = vi.fn();
    window.addEventListener('keydown', shellEsc);
    mount(<Characters snapshot={emptySnap} isDesktop onStudyWord={vi.fn()} onSelectLens={vi.fn()} />);
    act(() => { firstTile().click(); });
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(q('[data-testid="char-detail"]')).toBeNull();
    expect(shellEsc).not.toHaveBeenCalled();
    window.removeEventListener('keydown', shellEsc);
  });
});
