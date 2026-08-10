import { describe, it, expect, beforeEach } from 'vitest';
import {
  mergeFacts, loadFacts, removeFact,
  saveHistory, loadHistory, clearHistory,
  noteYunEvent, noteHskBeaten, noteStreakMilestone, takePendingYunEvents,
} from './yunMemory.js';
import { saveGame, loadGame } from '../utils/saveLoad.js';

// In-memory localStorage (vitest runs in node). auth.currentUser is null when
// Firebase isn't configured, so all keys resolve to the 'local' user.
beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
});

describe('facts', () => {
  it('merges, dedupes (case/space-insensitive), and skips junk', () => {
    expect(mergeFacts(['has a cat', 'lives in Madrid'])).toEqual(['has a cat', 'lives in Madrid']);
    // Duplicate (different casing/spacing) is ignored; a genuinely new one appends.
    const after = mergeFacts(['HAS  a cat', 'likes spicy food']);
    expect(after).toEqual(['has a cat', 'lives in Madrid', 'likes spicy food']);
    // Empties and runaway sentences are dropped.
    expect(mergeFacts(['', '   ', 'x'.repeat(200)])).toEqual(after);
  });

  it('removeFact drops a fact (case/space-insensitive) and leaves the rest', () => {
    mergeFacts(['has a cat', 'lives in Madrid', 'likes spicy food']);
    expect(removeFact('LIVES in  Madrid')).toEqual(['has a cat', 'likes spicy food']);
    expect(loadFacts()).toEqual(['has a cat', 'likes spicy food']);
  });

  it('caps the stored facts at the newest 60', () => {
    const many = Array.from({ length: 80 }, (_, i) => `fact ${i}`);
    mergeFacts(many);
    const stored = loadFacts();
    expect(stored.length).toBe(60);
    expect(stored[stored.length - 1]).toBe('fact 79'); // newest kept
    expect(stored[0]).toBe('fact 20');                 // oldest 20 dropped
  });
});

describe('facts ride the synced save when one exists', () => {
  it('writes facts into the save blob (so they cloud-sync) instead of the local key', () => {
    saveGame({}, undefined, null);            // a real (empty) save now exists
    mergeFacts(['has a dog', 'plays guitar']);
    // Stored on the save blob → will ride the existing cloud sync.
    expect(loadGame().yunFacts).toEqual(['has a dog', 'plays guitar']);
    // And reads back through the same path.
    expect(loadFacts()).toEqual(['has a dog', 'plays guitar']);
    expect(removeFact('has a dog')).toEqual(['plays guitar']);
    expect(loadGame().yunFacts).toEqual(['plays guitar']);
  });
});

describe('chat history', () => {
  it('round-trips and caps, and clears', () => {
    const msgs = [{ role: 'assistant', content: '你好' }, { role: 'user', content: '嗨' }];
    saveHistory(msgs);
    expect(loadHistory()).toEqual(msgs);
    saveHistory(Array.from({ length: 300 }, (_, i) => ({ role: 'user', content: String(i) })));
    expect(loadHistory().length).toBe(240); // MAX_HISTORY
    clearHistory();
    expect(loadHistory()).toEqual([]);
  });
});

describe('Yun event queue (ping on major developments)', () => {
  it('queues typed events, dedupes by kind+value, and drains once', () => {
    noteYunEvent('streak', 7);
    noteYunEvent('streak', 7);   // dup → ignored
    noteYunEvent('hsk', 1);
    const taken = takePendingYunEvents();
    expect(taken).toEqual([{ kind: 'streak', value: 7 }, { kind: 'hsk', value: 1 }]);
    expect(takePendingYunEvents()).toEqual([]); // cleared after read
  });

  it('noteHskBeaten queues hsk events AND records accurate readiness facts', () => {
    noteHskBeaten([1, 2]);
    expect(takePendingYunEvents()).toEqual([{ kind: 'hsk', value: 1 }, { kind: 'hsk', value: 2 }]);
    expect(loadFacts()).toContain('ready for HSK 2');
    expect(loadFacts()).toContain('ready for HSK 3');
  });

  it('noteStreakMilestone queues a streak event (no durable fact)', () => {
    noteStreakMilestone(30);
    expect(takePendingYunEvents()).toEqual([{ kind: 'streak', value: 30 }]);
    expect(loadFacts()).toEqual([]);
  });
});
