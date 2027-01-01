/* @vitest-environment jsdom */
// Guard (Álvaro): one rating bar. No drill renders Missed/Tough/Got it/Easy buttons
// itself (regression: Writing drew tiny in-card buttons with no heading question);
// the shared bar always carries its heading question; "Play original again" is gone.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import { RatingBar, RATINGS, ratingQuestion } from './RatingBar.jsx';
import { MODE_LABEL } from './Study.jsx';

const DIR = path.resolve(import.meta.dirname, '.');
const sources = fs.readdirSync(DIR).filter((f) => /\.jsx?$/.test(f) && !/\.(test|guard|spec)\./.test(f) && f !== 'RatingBar.jsx');

describe('static guard: rating buttons live only in RatingBar.jsx', () => {
  it('no other file defines the rating scale or its buttons', () => {
    const offenders = [];
    for (const f of sources) {
      const src = fs.readFileSync(path.join(DIR, f), 'utf8');
      if (/label:\s*'Missed'|label:\s*'Tough'|mn-rate-btn|data-writing-rate/.test(src)) offenders.push(f);
    }
    expect(offenders, 'route rating UI through <RatingBar>').toEqual([]);
  });
  it('Study and Writing render the shared bar', () => {
    expect(fs.readFileSync(path.join(DIR, 'Study.jsx'), 'utf8')).toContain('<RatingBar');
    expect(fs.readFileSync(path.join(DIR, 'WritingCard.jsx'), 'utf8')).toContain('<RatingBar');
  });
  it('"Play original again" is gone from drill sources', () => {
    const hits = sources.filter((f) => /Play original again/.test(fs.readFileSync(path.join(DIR, f), 'utf8')));
    expect(hits).toEqual([]);
  });
});

let host; let root;
afterEach(() => { if (root) act(() => root.unmount()); host?.remove(); host = null; root = null; });

describe('RatingBar', () => {
  it('always shows a heading question above four full rating buttons, for every mode', () => {
    for (const mode of [...Object.keys(MODE_LABEL), '__unknown__']) {
      host = document.createElement('div'); document.body.appendChild(host);
      root = createRoot(host);
      const picked = [];
      act(() => root.render(<RatingBar mode={mode} tint="red" onRate={(k) => picked.push(k)} />));
      const q = host.querySelector('[data-rating-question]');
      expect(q?.textContent.trim(), `${mode}: heading question`).toMatch(/\?$/);
      expect(q.textContent).toBe(ratingQuestion(mode));
      const btns = [...host.querySelectorAll('[data-rate]')];
      expect(btns.map((b) => b.textContent)).toEqual(RATINGS.map((r) => r.label));
      expect(btns.every((b) => b.classList.contains('mn-rate-btn'))).toBe(true);
      act(() => btns[2].click());
      expect(picked).toEqual(['good']);
      act(() => root.unmount()); host.remove(); host = null; root = null;
    }
  });
});
