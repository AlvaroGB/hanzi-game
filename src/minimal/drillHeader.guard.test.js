// Source guards for the shared drill header.
//  1. The e2e drill list must cover every LIVE drill (or list it as unreachable with a reason).
//  2. AdminAudioFlag stays inside SessionCrest's end slot — never an absolute wrapper.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { DRILLS } from './drills.js';
import { HEADER_DRILLS, UNREACHABLE_DRILLS } from '../../e2e/drillHeaderDrills.js';

describe('shared drill header', () => {
  it('e2e header sweep covers every live drill', () => {
    const known = new Set([...HEADER_DRILLS.map((d) => d.id), ...Object.keys(UNREACHABLE_DRILLS)]);
    expect(DRILLS.map((d) => d.id).filter((id) => !known.has(id))).toEqual([]);
    for (const id of Object.keys(UNREACHABLE_DRILLS)) expect(DRILLS.map((d) => d.id)).toContain(id);
  });

  it('renders AdminAudioFlag inside the SessionCrest end slot, not an absolute wrapper', () => {
    const study = fs.readFileSync(new URL('./Study.jsx', import.meta.url), 'utf8');
    const crest = study.slice(study.indexOf('<SessionCrest'), study.indexOf('</SessionCrest>'));
    expect(crest).toContain('<AdminAudioFlag');
    const before = study.slice(0, study.indexOf('<SessionCrest'));
    expect(before.slice(-400)).not.toMatch(/position:\s*'absolute'[^]*<AdminAudioFlag/);
  });
});
