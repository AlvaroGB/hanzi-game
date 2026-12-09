import { describe, expect, it } from 'vitest';
import {
  effectiveTheme,
  themeAfterToggle,
  themeToggleLabel,
} from './themePreference.js';

describe('hanzi_theme', () => {
  it('follows the system only while the preference is auto', () => {
    expect(effectiveTheme('auto', true)).toBe('dark');
    expect(effectiveTheme('auto', false)).toBe('light');
    expect(effectiveTheme('light', true)).toBe('light');
    expect(effectiveTheme('dark', false)).toBe('dark');
  });

  it('toggles to the opposite of the theme on screen, not through auto', () => {
    expect(themeAfterToggle('auto', true)).toBe('light');
    expect(themeAfterToggle('auto', false)).toBe('dark');
    expect(themeAfterToggle('dark', false)).toBe('light');
    expect(themeAfterToggle('light', true)).toBe('dark');
  });

  it('names the mode the button will switch to', () => {
    expect(themeToggleLabel('dark')).toBe('Switch to day mode');
    expect(themeToggleLabel('light')).toBe('Switch to night mode');
  });
});
