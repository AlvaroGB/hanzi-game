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

  it('wrong pick mirrors the green check: red disc + white cross in the number key slot', () => {
    const css = fs.readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');
    const block = (sel) => {
      const i = css.indexOf(`${sel} {`);
      expect(i, `${sel} rule exists`).toBeGreaterThan(-1);
      return css.slice(i, css.indexOf('}', i));
    };
    const ok = block('.mn-opt-correct .mn-opt-key');
    const bad = block('.mn-opt-wrong .mn-opt-key');
    expect(css).toContain('.mn-opt[data-n].mn-opt-wrong::before');
    // Same geometry as the check: size, radius, glyph size, animation.
    for (const prop of ['min-width: 22px', 'width: 22px', 'border-radius: 50%', 'background-size: 14px 14px', 'font-size: 0', 'padding: 0']) {
      expect(ok).toContain(prop);
      expect(bad, `wrong badge ${prop}`).toContain(prop);
    }
    expect(bad).toContain('background-color: var(--mn-danger)');
    expect(bad).toMatch(/stroke='white'[^]*M7 7l10 10M17 7L7 17/); // × path
    // Wrong tiles never get the corner check.
    expect(css).not.toMatch(/\.mn-opt-wrong::after\s*\{/);
  });
});
