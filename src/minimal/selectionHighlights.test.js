import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function ruleFor(selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`, 'm'));
  return match?.[1] ?? '';
}

describe('selection highlight chrome', () => {
  it('defines shared blue selection tokens for filled hover and active states', () => {
    expect(css).toContain('--mn-selection-bg:');
    expect(css).toContain('--mn-selection-border:');
  });

  it('keeps row hover feedback shadowless with the shared blue fill and border', () => {
    const rule = ruleFor('.mn-app.is-desktop .mn-row-tap:hover');
    expect(rule).toContain('background: var(--mn-selection-bg);');
    expect(rule).toContain('border-color: var(--mn-selection-border);');
    expect(rule).toContain('box-shadow: none;');
  });

  it('keeps drill picker selections on the same shadowless treatment', () => {
    const activeRail = ruleFor('.mn-drill-picker-rail-item.is-active');
    const highlightedTile = ruleFor('.mn-drill-tile.is-highlight');
    for (const rule of [activeRail, highlightedTile]) {
      expect(rule).toContain('background: var(--mn-selection-bg);');
      expect(rule).toContain('border-color: var(--mn-selection-border);');
      expect(rule).toContain('box-shadow: none;');
    }
  });
});
