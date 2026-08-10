/* @vitest-environment jsdom */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

import ChineseTargetLengthHint from './ChineseTargetLengthHint.jsx';
import {
  chineseTargetLength,
  chineseTargetLengthLabel,
} from './chineseTargetLength.js';

describe('ChineseTargetLengthHint', () => {
  it('counts Chinese target characters and pluralizes the hint', () => {
    expect(chineseTargetLength('吃')).toBe(1);
    expect(chineseTargetLength('吃饭')).toBe(2);
    expect(chineseTargetLengthLabel('吃')).toBe('Chinese target: 1 character');
    expect(chineseTargetLengthLabel('吃饭')).toBe('Chinese target: 2 characters');
  });

  it('renders the visible prompt hint', () => {
    expect(renderToStaticMarkup(<ChineseTargetLengthHint hanzi="吃饭" />))
      .toContain('Chinese target: 2 characters');
  });
});
