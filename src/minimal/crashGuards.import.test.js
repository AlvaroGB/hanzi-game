/**
 * Crash fences — static import graph.
 *
 * Prod white-screens when Sounds/ear-core synchronously evaluates Study
 * (via notifications → drillContentReady → Study.jsx). These tests read source
 * so a regression can't land without failing unit CI — even before a build.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)));

function src(rel) {
  return readFileSync(join(root, rel), 'utf8');
}

/** Strip block + line comments so commented-out imports don't false-positive. */
function codeOnly(text) {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
}

function staticImports(text) {
  const code = codeOnly(text);
  const out = [];
  for (const m of code.matchAll(/\bimport\s+(?:[^'"\n]+from\s+)?['"]([^'"]+)['"]/g)) {
    out.push(m[1]);
  }
  return out;
}

function dynamicImports(text) {
  const code = codeOnly(text);
  const out = [];
  for (const m of code.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    out.push(m[1]);
  }
  return out;
}

const FORBIDDEN_IN_EAR = [
  './Study.jsx',
  '../Study.jsx',
  './drillContentReady.js',
  './notifications.js',
  './learnerTruth.js',
  './mockExam.js',
];

describe('crash fences: ear / Sounds import graph', () => {
  it('phoneticsLedger never statically imports Study / notifications / drillContentReady', () => {
    const imps = staticImports(src('phoneticsLedger.js'));
    for (const bad of FORBIDDEN_IN_EAR) {
      expect(imps, `static import of ${bad}`).not.toContain(bad);
    }
  });

  it('phoneticsLedger milestones load earMilestones, not notifications', () => {
    const dyn = dynamicImports(src('phoneticsLedger.js'));
    expect(dyn).toContain('./earMilestones.js');
    expect(dyn).not.toContain('./notifications.js');
  });

  it('earMilestones stays free of Study / drills / notifications', () => {
    const imps = staticImports(src('earMilestones.js'));
    expect(imps).toEqual([]);
    const body = codeOnly(src('earMilestones.js'));
    for (const bad of ['Study.jsx', 'drillContentReady', 'notifications', 'drills.js', 'mockExam']) {
      expect(body.includes(bad), `earMilestones mentions ${bad}`).toBe(false);
    }
  });

  it('Sounds / SoundMap / SyllableChart do not statically import Study', () => {
    for (const file of ['Sounds.jsx', 'SoundMap.jsx', 'SyllableChart.jsx']) {
      const imps = staticImports(src(file));
      expect(imps.filter((p) => /Study\.jsx|drillContentReady|learnerTruth|notifications/.test(p))).toEqual([]);
    }
  });

  it('drillContentReady loads Study only dynamically (no static Study import)', () => {
    const imps = staticImports(src('drillContentReady.js'));
    expect(imps).not.toContain('./Study.jsx');
    expect(dynamicImports(src('drillContentReady.js'))).toContain('./Study.jsx');
  });

  it('vite ear-core manualChunks still isolates phonetics + earMilestones', () => {
    const vite = readFileSync(join(root, '../../vite.config.js'), 'utf8');
    expect(vite).toMatch(/phoneticsLedger\.js/);
    expect(vite).toMatch(/earMilestones\.js/);
    expect(vite).toMatch(/return 'ear-core'/);
  });
});
