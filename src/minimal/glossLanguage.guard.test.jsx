/* @vitest-environment jsdom */
// Shift-left guard (AGENTS.md rule): a drill's gloss/hint text resolves to the
// learner's meaning language only. Never fall back to another language; show
// nothing when the translation is missing. Regression: Match twins printed the
// Spanish gloss ("izquierda", "derecha") under English answers.
import './__testReactGlobal.js';
import React, { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import { glossForLang } from '../utils/glossLang.js';
import { resultWords } from './sessionResultsData.js';
import { shortGloss } from './toneGymWords.js';

vi.mock('./audio.js', () => ({
  speak: vi.fn(), speakSentence: vi.fn(), speakPhoneticsFoil: vi.fn(), hasPhoneticsFoil: () => false,
}));

const { LookAlikeMatchCard } = await import('./drillCards.jsx');
const { lookAlikeMatchSet } = await import('./Study.jsx');
const vocabAll = (await import('../hsk-vocabulary.json')).default;

describe('glossForLang: no cross-language fallback', () => {
  it('returns only the requested language, else empty', () => {
    expect(glossForLang({ english: 'left', spanish: 'izquierda' }, 'en')).toBe('left');
    expect(glossForLang({ english: 'left', spanish: 'izquierda' }, 'spanish')).toBe('izquierda');
    expect(glossForLang({ english: 'stone' }, 'spanish')).toBe('');
    expect(glossForLang({ spanish: 'piedra' }, 'en')).toBe('');
    expect(glossForLang(null, 'en')).toBe('');
  });

  it('Tone Gym / session-results glosses never borrow another language', () => {
    expect(shortGloss({ english: 'stone' }, 'spanish')).toBe('');
    expect(shortGloss({ english: 'left', spanish: 'izquierda' }, 'en')).toBe('left');
    const [en] = resultWords([{ hanzi: '左' }], { lang: 'en' });
    expect(en.gloss).not.toMatch(/izquierda/i);
  });
});


// ── Static scan: the whole active app ───────────────────────────────────────
// Drills must never read a language-specific gloss field (.spanish / .es) or
// build a cross-language fallback by hand. The ONE place that may pick a
// language is glossForLang (src/utils/glossLang.js). UI-chrome files that only
// switch interface strings (not glosses) are allow-listed explicitly.
const MINIMAL_DIR = path.resolve(import.meta.dirname, '.');
const GLOSS_HELPER = path.resolve(import.meta.dirname, '../utils/glossLang.js');
const UI_CHROME_ALLOWLIST = new Set(['useUiLanguage.js', 'Settings.jsx', 'GrammarRules.jsx']);
const LEGACY_FALLBACK_HELPERS = /\b(getWordTranslation|getShortWordTranslation|getSentenceTranslation)\b/;
const GLOSS_FIELD = /(?:\.|\?\.)(?:spanish|es)\b(?![.\w])|\[\s*['"](?:spanish|es)['"]\s*\]|\bspanish\s*:/;
const FALLBACK = /(?:\.(?:spanish|es)|\bspanish)\s*(?:\|\||\?\?)|(?:\|\||\?\?)\s*[\w.?]*\.(?:spanish|es)\b|['"]spanish['"]\s*&&|&&\s*[\w.?]*\.spanish\b/;

function activeSources() {
  const out = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) { walk(full); continue; }
      if (!/\.(jsx?|mjs)$/.test(ent.name)) continue;
      if (/\.(test|spec|guard)\.[jt]sx?$/.test(ent.name)) continue;
      out.push(full);
    }
  };
  walk(MINIMAL_DIR);
  out.push(GLOSS_HELPER);
  return out;
}

// Strip comments so prose like "the Spanish gloss" can't trip the scan.
const stripComments = (src) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('static guard: no language-specific gloss reads outside glossForLang', () => {
  const files = activeSources();

  it('scans the whole active app (not an empty list)', () => {
    expect(files.length).toBeGreaterThan(50);
    expect(files).toContain(GLOSS_HELPER);
    expect(files.some((f) => f.endsWith('drillCards.jsx'))).toBe(true);
    expect(files.some((f) => f.endsWith('Study.jsx'))).toBe(true);
  });

  it('no drill reads .spanish/.es directly or falls back across languages', () => {
    const offenders = [];
    for (const f of files) {
      const base = path.basename(f);
      if (f === GLOSS_HELPER) continue; // the one allowed reader — checked below
      if (UI_CHROME_ALLOWLIST.has(base)) continue;
      const lines = stripComments(fs.readFileSync(f, 'utf8')).split('\n');
      lines.forEach((line, i) => {
        if (GLOSS_FIELD.test(line) || FALLBACK.test(line) || LEGACY_FALLBACK_HELPERS.test(line)) {
          offenders.push(`${path.relative(MINIMAL_DIR, f)}:${i + 1}: ${line.trim()}`);
        }
      });
    }
    expect(offenders, `use glossForLang(entry, lang) instead:\n${offenders.join('\n')}`).toEqual([]);
  });

  it('allow-listed UI-chrome files never mix a gloss field with a language switch', () => {
    for (const base of UI_CHROME_ALLOWLIST) {
      const f = files.find((x) => path.basename(x) === base);
      expect(f, `${base} exists`).toBeTruthy();
      const src = stripComments(fs.readFileSync(f, 'utf8'));
      expect(src, `${base} must not read gloss fields`).not.toMatch(/\.(spanish|es)\b(?![.\w])/);
      expect(src).not.toMatch(LEGACY_FALLBACK_HELPERS);
    }
  });

  it('glossForLang itself has no cross-language fallback', () => {
    const src = stripComments(fs.readFileSync(GLOSS_HELPER, 'utf8'));
    expect(src).not.toMatch(/\|\||\?\?/);
  });

  it('the scan really catches the patterns it guards (self-test)', () => {
    for (const bad of [
      "const g = entry.spanish || entry.english;",
      "const g = (lang === 'spanish' && w.spanish) || w.english;",
      "const g = w.es ?? w.english;",
      "x = sentence['spanish'];",
      "return getWordTranslation(w, lang);",
    ]) {
      expect(GLOSS_FIELD.test(bad) || FALLBACK.test(bad) || LEGACY_FALLBACK_HELPERS.test(bad), bad).toBe(true);
    }
    for (const ok of ["const g = glossForLang(entry, lang);", "import x from './hskGrammar.es.js';", "// the Spanish gloss"]) {
      expect(GLOSS_FIELD.test(stripComments(ok)) || FALLBACK.test(stripComments(ok)), ok).toBe(false);
    }
  });
});

describe('Match twins gloss language (rendered, answered state)', () => {
  let container; let root;
  const setLang = (l) => localStorage.setItem('hanzi_ui_language', l);
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); vi.restoreAllMocks(); localStorage.clear(); });

  const click = (el) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  const hasContinue = () => [...container.querySelectorAll('button')].some((b) => /Continu(e|ar)/.test(b.textContent));

  // Renders the card, fills every slot correctly, and returns what happened so
  // callers can assert it REALLY reached the answered state (no silent skips).
  function play(hanzi, pick) {
    const word = vocabAll.find(v => v.hanzi === hanzi);
    expect(word, `${hanzi} exists in vocab`).toBeTruthy();
    vi.spyOn(Math, 'random').mockReturnValue(pick); // 0.1 → pinyin variant, 0.9 → meaning
    act(() => root.render(<LookAlikeMatchCard word={word} onDone={() => {}} />));
    const cols = [...container.querySelectorAll('[aria-label^="Label slot for "]')];
    if (!cols.length) return { rendered: false, answered: false, set: [] };
    const set = ['pinyin', 'meaning'].map(v => lookAlikeMatchSet(word, v)).filter(Boolean);
    const rack = () => [...container.querySelectorAll('button[data-n]')];
    const chars = cols.map(c => c.getAttribute('aria-label').replace('Label slot for ', ''));
    const shown = set.find(x => x.chars.length === chars.length
      && x.chars.every(c => chars.includes(c.char) && rack().some(b => b.textContent.includes(c.label))));
    expect(shown, `${hanzi}: could not match the rendered rack to a variant`).toBeTruthy();
    for (const col of cols) {
      const ch = col.getAttribute('aria-label').replace('Label slot for ', '');
      const label = shown.chars.find(c => c.char === ch).label;
      click(rack().find(b => b.textContent.includes(label)));
      click(col);
    }
    return { rendered: true, answered: hasContinue(), set, text: container.textContent };
  }

  const spanishOf = (c) => {
    const entry = vocabAll.find(v => v.id === c.id) || vocabAll.find(v => v.hanzi === c.char);
    const es = (entry?.spanish || '').trim();
    return es && es.toLowerCase() !== (entry.english || '').toLowerCase() ? es : '';
  };

  // The reported case (左 / 右) MUST render and reach the answered state.
  for (const hanzi of ['左', '右']) {
    for (const pick of [0.1, 0.9]) {
      it(`English: ${hanzi} (rand ${pick}) renders, is answered, and shows no Spanish`, () => {
        setLang('en');
        const r = play(hanzi, pick);
        expect(r.rendered, `${hanzi} Match twins must render a cluster`).toBe(true);
        expect(r.answered, `${hanzi} must reach the answered state (Continue shown)`).toBe(true);
        const spanish = r.set.flatMap(x => x.chars).map(spanishOf).filter(Boolean);
        expect(spanish.length, 'test must have Spanish strings to look for').toBeGreaterThan(0);
        for (const es of spanish) expect(r.text.toLowerCase()).not.toContain(es.toLowerCase());
      });
    }
  }

  it('English: other clusters also show no Spanish when answered', () => {
    setLang('en');
    let answered = 0;
    for (const hanzi of ['买', '卖', '日']) {
      for (const pick of [0.1, 0.9]) {
        const r = play(hanzi, pick);
        if (r.answered) answered += 1;
        for (const es of r.set.flatMap(x => x.chars).map(spanishOf).filter(Boolean)) {
          expect((r.text || '').toLowerCase()).not.toContain(es.toLowerCase());
        }
        act(() => root.render(null));
      }
    }
    expect(answered, 'at least one extra cluster actually answered').toBeGreaterThan(0);
  });

  it('Spanish positive control: 左 meaning variant DOES show "izquierda" (the check can fail)', () => {
    setLang('spanish');
    const r = play('左', 0.9);
    expect(r.answered).toBe(true);
    expect(r.text.toLowerCase()).toContain('izquierda');
  });
});
