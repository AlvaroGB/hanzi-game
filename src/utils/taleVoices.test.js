import { describe, expect, it } from 'vitest';
import { assignStorySpeakerTints, assignStoryVoices, SPEAKER_TINTS } from './taleVoices.js';

describe('assignStorySpeakerTints', () => {
  it('gives each first-seen speaker a distinct tint', () => {
    const tints = assignStorySpeakerTints([
      { speaker: '妈妈', zh: 'a' },
      { speaker: '儿子', zh: 'b' },
      { speaker: '妈妈', zh: 'c' },
    ]);
    expect(Object.keys(tints)).toEqual(['妈妈', '儿子']);
    expect(tints['妈妈']).toBe(SPEAKER_TINTS[0]);
    expect(tints['儿子']).toBe(SPEAKER_TINTS[1]);
    expect(tints['妈妈']).not.toBe(tints['儿子']);
  });

  it('skips blank speakers', () => {
    expect(assignStorySpeakerTints([{ speaker: '', zh: 'x' }, { zh: 'y' }])).toEqual({});
  });
});

describe('assignStoryVoices', () => {
  it('still assigns a voice per speaker', () => {
    const voices = assignStoryVoices([
      { speaker: '妈妈', zh: 'a' },
      { speaker: '爸爸', zh: 'b' },
    ]);
    expect(voices['妈妈']).toBeTruthy();
    expect(voices['爸爸']).toBeTruthy();
    expect(voices['妈妈']).not.toBe(voices['爸爸']);
  });
});
