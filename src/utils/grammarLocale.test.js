import { describe, it, expect, beforeEach } from 'vitest';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import HSK_GRAMMAR_ES from '../constants/hskGrammar.es.js';
import {
  normalizeUiLanguage,
  localizeGrammarRule,
  getUiLanguage,
} from './grammarLocale.js';

describe('grammarLocale', () => {
  beforeEach(() => {
    globalThis.localStorage = {
      store: {},
      getItem(k) { return this.store[k] ?? null; },
      setItem(k, v) { this.store[k] = String(v); },
      removeItem(k) { delete this.store[k]; },
    };
  });

  it('normalizes es / spanish to spanish', () => {
    expect(normalizeUiLanguage('es')).toBe('spanish');
    expect(normalizeUiLanguage('es-ES')).toBe('spanish');
    expect(normalizeUiLanguage('spanish')).toBe('spanish');
    expect(normalizeUiLanguage('en')).toBe('en');
  });

  it('reads hanzi_ui_language from storage', () => {
    localStorage.setItem('hanzi_ui_language', 'spanish');
    expect(getUiLanguage()).toBe('spanish');
  });

  it('localizes tip and example gloss for Spanish', () => {
    const base = HSK_GRAMMAR.find((r) => r.id === 'svo_order');
    const es = localizeGrammarRule(base, 'spanish');
    expect(es.title).toBe(HSK_GRAMMAR_ES.svo_order.title);
    expect(es.tip).toMatch(/español/i);
    expect(es.tip).not.toMatch(/English speakers/i);
    expect(es.examples[0].gloss).toBe(HSK_GRAMMAR_ES.svo_order.examples[0]);
    expect(es.examples[0].zh).toBe(base.examples[0].zh);
  });

  it('keeps English tip when lang is en', () => {
    const base = HSK_GRAMMAR.find((r) => r.id === 'shi_identity');
    const en = localizeGrammarRule(base, 'en');
    expect(en.title).toBe(base.title);
    expect(en.tip).toBe(base.tip);
    expect(en.examples[0].gloss).toBe(base.examples[0].en);
  });

  it('has Castilian Spanish pack for every rule id', () => {
    for (const r of HSK_GRAMMAR) {
      expect(HSK_GRAMMAR_ES[r.id], `missing ES for ${r.id}`).toBeTruthy();
      expect(HSK_GRAMMAR_ES[r.id].examples.length).toBe(r.examples.length);
    }
  });

  it('Spanish tips prefer Spain-oriented wording (móvil, not celular)', () => {
    const bei = localizeGrammarRule(
      HSK_GRAMMAR.find((r) => r.id === 'bei_passive'),
      'spanish',
    );
    expect(bei.examples[0].gloss).toMatch(/móvil/);
    expect(bei.examples[0].gloss).not.toMatch(/celular/);
  });

  it('localizes the one-sentence summary (Spanish for es, English for en)', () => {
    const base = HSK_GRAMMAR.find((r) => r.id === 'ye_also');
    expect(localizeGrammarRule(base, 'es').summary).toBe(HSK_GRAMMAR_ES.ye_also.summary);
    expect(localizeGrammarRule(base, 'es').summary).not.toBe(base.summary);
    expect(localizeGrammarRule(base, 'en').summary).toBe(base.summary);
  });

  it('every rule has a short Spanish summary', () => {
    const bad = HSK_GRAMMAR.filter((r) => {
      const s = String(HSK_GRAMMAR_ES[r.id]?.summary || '').trim();
      return !s || s.length > 110;
    }).map((r) => r.id);
    expect(bad).toEqual([]);
  });
});
