// Source guard: the session header icons live in SessionCrest's `end` slot.
// Absolutely-positioned header buttons (the old owner-only audio flag) once sat
// on top of the Send-feedback icon. The Playwright guard (e2e/drill-header.spec.js)
// covers layout; this covers the owner-only button a guest can't reach.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';

describe('shared drill header', () => {
  const study = fs.readFileSync(new URL('./Study.jsx', import.meta.url), 'utf8');
  it('renders AdminAudioFlag inside the SessionCrest end slot, not an absolute wrapper', () => {
    const crest = study.slice(study.indexOf('<SessionCrest'), study.indexOf('</SessionCrest>'));
    expect(crest).toContain('<AdminAudioFlag');
    const before = study.slice(0, study.indexOf('<SessionCrest'));
    expect(before.slice(-400)).not.toMatch(/position:\s*'absolute'[^]*<AdminAudioFlag/);
  });
});
