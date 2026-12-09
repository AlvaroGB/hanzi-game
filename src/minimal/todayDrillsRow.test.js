import { describe, it, expect } from 'vitest';
import { pathStepDrillIds, todayRowDrills, rowSkills, filterBySkill } from './todayDrillsRow.js';
import { getDrill } from './drills.js';

const shelf = ['recall', 'listening', 'tone-gym', 'say-it', 'read-context']
  .map(id => ({ drill: getDrill(id), locked: false }))
  .filter(x => x.drill);

describe('Today drills row', () => {
  it('collects drill ids from path steps (drill-*, focusDrill, tones)', () => {
    const ids = pathStepDrillIds([
      { key: 'smart-mix', launch: { kind: 'daily' } },
      { key: 'sounds', launch: { kind: 'tones', opts: {} } },
      { key: 'drill-listening', launch: { kind: 'study', opts: { focusDrill: 'listening' } } },
      { key: 'drill-recall', launch: { kind: 'study', opts: { drill: 'recall' } } },
    ]);
    expect([...ids].sort()).toEqual(['listening', 'recall', 'tone-gym']);
  });

  it('drops locked drills and drills already on the path', () => {
    const withLocked = [...shelf, { drill: getDrill('read-context'), locked: true }];
    const row = todayRowDrills(withLocked, new Set(['recall', 'tone-gym']));
    const ids = row.map(d => d.id);
    expect(ids).not.toContain('recall');
    expect(ids).not.toContain('tone-gym');
    expect(ids).toContain('listening');
  });

  it('returns an empty row when everything is on the path', () => {
    const all = new Set(shelf.map(x => x.drill.id));
    expect(todayRowDrills(shelf, all)).toEqual([]);
  });

  it('lists only skills left in the row, and filters by primary skill', () => {
    const row = todayRowDrills(shelf, new Set(['recall']));
    const skills = rowSkills(row).map(s => s.key);
    expect(skills).not.toContain('recall');
    expect(skills).toContain('listening');
    const listening = filterBySkill(row, 'listening');
    expect(listening.length).toBeGreaterThan(0);
    expect(listening.every(d => d.skills[0] === 'listening')).toBe(true);
    expect(filterBySkill(row, 'all')).toEqual(row);
  });
});
