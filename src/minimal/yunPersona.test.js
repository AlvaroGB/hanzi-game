import { describe, it, expect } from 'vitest';
import {
  normalizeCorrection,
  buildPersonaBlocks,
  pickYunMood,
  sanitizeInterests,
  YUN_SOUL,
} from '../../api/_ai/yunPersona.js';
import { buildSystemPrompt } from '../../api/_ai/chat.js';

describe('normalizeCorrection — Better way field aliases', () => {
  it('accepts canonical zh / py / note', () => {
    expect(normalizeCorrection({
      zh: '我昨天在家',
      py: 'Wǒ zuótiān zài jiā',
      note: 'Time before place.',
    })).toEqual({
      corrected: '我昨天在家',
      pinyin: 'Wǒ zuótiān zài jiā',
      note: 'Time before place.',
    });
  });

  it('accepts corrected / pinyin aliases the model often emits', () => {
    // This was the silent drop: server required corr.zh only, so Better way never showed.
    expect(normalizeCorrection({
      corrected: '我想喝茶',
      pinyin: 'Wǒ xiǎng hē chá',
      note: 'Use 想 for want.',
    })).toEqual({
      corrected: '我想喝茶',
      pinyin: 'Wǒ xiǎng hē chá',
      note: 'Use 想 for want.',
    });
  });

  it('accepts a bare Chinese string', () => {
    expect(normalizeCorrection('你好吗')).toEqual({
      corrected: '你好吗',
      pinyin: '',
      note: '',
    });
  });

  it('drops empty / non-Chinese', () => {
    expect(normalizeCorrection(null)).toBeNull();
    expect(normalizeCorrection({ zh: 'hello' })).toBeNull();
    expect(normalizeCorrection({ corrected: '' })).toBeNull();
  });
});

describe('buildPersonaBlocks', () => {
  it('embeds soul, attitude, interests, and mood', () => {
    const blocks = buildPersonaBlocks({
      attitude: 'teasing',
      interests: ['food', 'pets'],
      mood: 'mischievous',
      dayCrumb: 'Mochi is sleeping.',
    });
    expect(blocks.soul).toContain('Yun');
    expect(blocks.attitudeBlock).toMatch(/Teasing/i);
    expect(blocks.interestBlock).toContain('Food');
    expect(blocks.interestBlock).toContain('Pets');
    expect(blocks.moodBlock).toMatch(/mischievous/i);
    expect(blocks.crumbBlock).toContain('Mochi');
  });

  it('uses runtime soul override when provided', () => {
    const blocks = buildPersonaBlocks({
      attitude: 'unchained',
      soul: '# Custom soul\n\nYou are extra spicy.',
    });
    expect(blocks.soul).toContain('extra spicy');
    expect(blocks.soul).not.toContain(YUN_SOUL.trim().slice(0, 30));
  });

  it('falls back to defaults for unknown attitude', () => {
    const blocks = buildPersonaBlocks({ attitude: 'nope' });
    expect(blocks.attitudeId).toBe('unchained');
  });
});

describe('pickYunMood', () => {
  it('is proud after a streak ping', () => {
    expect(pickYunMood({ hasStreakPing: true, hour: 12 })).toBe('proud');
  });

  it('is sleepy late at night', () => {
    expect(pickYunMood({ hour: 2, openCount: 0 })).toBe('sleepy');
  });
});

describe('sanitizeInterests', () => {
  it('filters unknowns and dedupes', () => {
    expect(sanitizeInterests(['food', 'food', 'aliens', 'pets'])).toEqual(['food', 'pets']);
  });
});

describe('buildSystemPrompt — persona injection', () => {
  const baseCtx = {
    hskLevel: 1,
    studiedCount: 5,
    knownWords: ['我', '好'],
    weakWords: [],
    recentWords: ['我'],
    todaysWords: [],
    productionReady: [],
    recognizeNotProduce: [],
    listeningLabel: 'developing',
    studentFacts: [],
  };

  it('includes soul text and attitude block', () => {
    const prompt = buildSystemPrompt({
      ...baseCtx,
      yunPersona: {
        attitude: 'unchained',
        interests: ['chengdu'],
        mood: 'bright',
        dayCrumb: 'Rainy Chengdu.',
      },
    }, null);
    expect(prompt).toContain(YUN_SOUL.trim().slice(0, 40));
    expect(prompt).toMatch(/Unchained/i);
    expect(prompt).toContain('Chengdu life');
    expect(prompt).toContain('Rainy Chengdu');
    expect(prompt).toMatch(/Swear freely|foul-mouthed|Unchained/i);
  });
});
