// Source guard: list-style answer options use the shared `.mn-opt-row` (optRowClass),
// never a hand-centered padded box. Browser-level check: e2e/drill-header.spec.js
// (option rows left-aligned + compact at 390px).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const ROW_DRILLS = ['./drillCards.jsx', './Study.jsx', './MeetCheckCard.jsx', './ToneGym.jsx', './WordChainCard.jsx'];

describe('shared option row', () => {
  it('tokens.css defines a compact, left-aligned .mn-opt-row', () => {
    const css = read('./tokens.css');
    const i = css.indexOf('.mn-opt-row {');
    expect(i).toBeGreaterThan(-1);
    const block = css.slice(i, css.indexOf('}', i));
    expect(block).toMatch(/text-align:\s*left/);
    expect(block).toMatch(/justify-content:\s*flex-start/);
    expect(block).not.toMatch(/(text-align|justify-content):\s*center/);
  });

  it('In context, Opposites-style hanzi picks, Quick check and pinyin pair use it', () => {
    const dc = read('./drillCards.jsx');
    expect(dc).toContain('export function optRowClass');
    expect((dc.match(/className=\{optRowClass\(/g) || []).length).toBeGreaterThanOrEqual(2);
    expect(read('./MeetCheckCard.jsx')).toContain('optRowClass(');
    expect(read('./ToneGym.jsx')).toContain('optRowClass(');
    expect((read('./Study.jsx').match(/optRowClass\(/g) || []).length).toBeGreaterThanOrEqual(2);
  });

  it('a row option never re-centers itself or re-pads inline', () => {
    const offenders = [];
    for (const f of ROW_DRILLS) {
      const src = read(f);
      // every <button …className={optRowClass(…)} … style={{ … }}> block
      for (const m of src.matchAll(/className=\{optRowClass\([^)]*\)\}[\s\S]*?style=\{\{([\s\S]*?)\}\}/g)) {
        // Tone gym alone re-pads for its in-tile reveal (role label / revealed word).
        const padBad = f !== './ToneGym.jsx' && /padding:/.test(m[1]);
        if (/textAlign:\s*'center'|justifyContent:\s*'center'/.test(m[1]) || padBad) offenders.push(`${f}: ${m[1].trim().slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
