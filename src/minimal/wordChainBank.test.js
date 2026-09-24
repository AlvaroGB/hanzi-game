import { describe, expect, it } from 'vitest';
import { WORD_CHAINS, chainForWord, chainStepOptions } from './wordChainBank.js';
import { pickPool } from './Study.jsx';

describe('word chain bank', () => {
  it('gives every step exactly one real continuation and two impossible foils', () => {
    for (const chain of WORD_CHAINS) {
      expect(chain.tokens.length).toBeGreaterThan(1);
      expect(chain.foils).toHaveLength(chain.tokens.length - 1);
      chain.foils.forEach((foils, i) => {
        const answer = chain.tokens[i + 1];
        expect(foils).toHaveLength(2);
        expect(foils).not.toContain(answer);
        expect(new Set(foils).size).toBe(2);
      });
      expect(chain.zh.startsWith(chain.tokens.join(''))).toBe(true);
    }
  });

  it('keeps the same chain and the same choice order for a word', () => {
    const word = { id: 'demo-word', hanzi: '我' };
    const a = chainForWord(word);
    const b = chainForWord(word);
    expect(a.id).toBe(b.id);
    const first = chainStepOptions(a, 0).map((o) => o.text).join('');
    const second = chainStepOptions(a, 0).map((o) => o.text).join('');
    expect(first).toBe(second);
    expect(chainStepOptions(a, 0).filter((o) => o.correct)).toHaveLength(1);
  });

  it('opens as eight chains even with an empty study record', () => {
    const cards = pickPool([1], {}, 12, null, false, null, 'next-word');
    expect(cards).toHaveLength(WORD_CHAINS.length);
    expect(new Set(cards.map((c) => c.chainId)).size).toBe(WORD_CHAINS.length);
    expect(cards.every((c) => c.mode === 'word-chain')).toBe(true);
  });
});
