import { describe, expect, it } from 'vitest';
import { buildSpeechPostprocessFilter } from '../../scripts/audio-postprocess.mjs';

describe('speech postprocess filter', () => {
  it('adds end pad and fades so the last syllable is not chopped', () => {
    const f = buildSpeechPostprocessFilter({ inputDurationSec: 0.64 });
    expect(f).toMatch(/apad=pad_dur=/);
    expect(f).toMatch(/afade=t=in/);
    expect(f).toMatch(/afade=t=out/);
    expect(f).toMatch(/adelay=/);
  });
});
