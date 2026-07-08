import { describe, expect, it } from 'vitest';
import { SHORTCUTS, SHORTCUT_GROUPS, isTextTarget, isModifierChord } from './shortcuts.js';

describe('SHORTCUTS registry', () => {
  it('every entry has an id, non-empty keys, a label, and a known context', () => {
    const contexts = new Set(SHORTCUT_GROUPS.map(g => g.context));
    for (const s of SHORTCUTS) {
      expect(s.id, JSON.stringify(s)).toBeTruthy();
      expect(Array.isArray(s.keys) && s.keys.length > 0, s.id).toBe(true);
      expect(typeof s.label === 'string' && s.label.length > 0, s.id).toBe(true);
      expect(contexts.has(s.context), `${s.id} → ${s.context}`).toBe(true);
    }
  });

  it('has no duplicate ids', () => {
    const ids = SHORTCUTS.map(s => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('documents the drill keys the overlay must display', () => {
    const drill = SHORTCUTS.filter(s => s.context === 'drill').map(s => s.id);
    for (const id of ['drill-reveal', 'drill-rate', 'drill-word', 'drill-sentence', 'drill-slow', 'drill-exit']) {
      expect(drill, id).toContain(id);
    }
  });

  it('covers every group with at least one entry', () => {
    for (const g of SHORTCUT_GROUPS) {
      expect(SHORTCUTS.some(s => s.context === g.context), g.context).toBe(true);
    }
  });
});

describe('isTextTarget', () => {
  it('is true for input / textarea / select / contentEditable', () => {
    expect(isTextTarget({ tagName: 'INPUT' })).toBe(true);
    expect(isTextTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isTextTarget({ tagName: 'SELECT' })).toBe(true);
    expect(isTextTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true);
  });
  it('is false for buttons, other elements, and nullish targets', () => {
    expect(isTextTarget({ tagName: 'BUTTON' })).toBe(false);
    expect(isTextTarget({ tagName: 'DIV' })).toBe(false);
    expect(isTextTarget(null)).toBe(false);
    expect(isTextTarget(undefined)).toBe(false);
  });
});

describe('isModifierChord', () => {
  it('trips on ⌘/Ctrl/Alt but never on Shift alone', () => {
    expect(isModifierChord({ metaKey: true })).toBe(true);
    expect(isModifierChord({ ctrlKey: true })).toBe(true);
    expect(isModifierChord({ altKey: true })).toBe(true);
    expect(isModifierChord({ shiftKey: true })).toBe(false);
    expect(isModifierChord({})).toBe(false);
  });
});
