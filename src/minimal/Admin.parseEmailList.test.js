import { describe, it, expect } from 'vitest';
import { parseEmailList } from './Admin.jsx';

describe('parseEmailList', () => {
  it('splits on newlines, commas, and spaces', () => {
    expect(parseEmailList('a@x.com\nb@y.com, c@z.com;d@w.com')).toEqual([
      'a@x.com', 'b@y.com', 'c@z.com', 'd@w.com',
    ]);
  });

  it('dedupes case-insensitively and keeps first casing', () => {
    expect(parseEmailList('Alice@Acme.com alice@acme.com')).toEqual(['Alice@Acme.com']);
  });

  it('skips tokens without @', () => {
    expect(parseEmailList('nope Alice@Acme.com')).toEqual(['Alice@Acme.com']);
  });

  it('returns empty for blank input', () => {
    expect(parseEmailList('  \n  ')).toEqual([]);
  });
});
