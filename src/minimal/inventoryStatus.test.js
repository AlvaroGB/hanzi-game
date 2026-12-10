import { describe, expect, it } from 'vitest';
import { inventoryLegendItems, LEARNED_DEFINITION, INVENTORY_ACCENT } from './inventoryStatus.js';

describe('one status ladder across the Knowledge maps', () => {
  it('gives every map the same four steps, order and colours', () => {
    const ladder = (domain) => inventoryLegendItems(domain).map((i) => [i.key, i.label, i.accent]);
    expect(ladder('meanings')).toEqual([
      ['unseen', 'Not yet', INVENTORY_ACCENT.unseen],
      ['exposed', 'Seen', INVENTORY_ACCENT.exposed],
      ['learning', 'Learning', INVENTORY_ACCENT.learning],
      ['trained', 'Learned', INVENTORY_ACCENT.trained],
    ]);
    expect(ladder('characters')).toEqual(ladder('meanings'));
    // Sounds says "Heard" for the second step; everything else matches.
    expect(ladder('sounds').map(([k, l, a]) => [k, l === 'Heard' ? 'Seen' : l, a])).toEqual(ladder('meanings'));
  });

  it('keeps Parts known out of the legend', () => {
    expect(inventoryLegendItems('characters').map((i) => i.key)).not.toContain('hint');
  });

  it('defines Learned in one line per map', () => {
    for (const domain of ['meanings', 'characters', 'sounds']) {
      expect(LEARNED_DEFINITION[domain].length).toBeGreaterThan(20);
      expect(LEARNED_DEFINITION[domain]).not.toMatch(/\n/);
    }
    expect(LEARNED_DEFINITION.meanings).toMatch(/3 of 4 skills/);
    expect(LEARNED_DEFINITION.sounds).toMatch(/5 right in your last 6/);
  });
});
