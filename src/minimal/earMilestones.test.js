/* @vitest-environment jsdom */
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { logEarMilestones } from './earMilestones.js';
import { recordTrialResult, masterySummary } from './phoneticsLedger.js';

const root = dirname(fileURLToPath(import.meta.url));

beforeEach(() => {
  try { localStorage.clear(); } catch { /* */ }
});

describe('earMilestones (Sounds-safe)', () => {
  it('writes ear milestones to the shared notif log without needing notifications.js', () => {
    logEarMilestones({ passed: 1, total: 4, mastered: false });
    const log = JSON.parse(localStorage.getItem('hanzi_notif_log') || '[]');
    expect(log.some((e) => e.kind === 'ear-milestone' && e.key === 'ear-milestone:first-unit')).toBe(true);
  });

  it('is idempotent for the same milestone', () => {
    logEarMilestones({ passed: 1, total: 4, mastered: false });
    logEarMilestones({ passed: 1, total: 4, mastered: false });
    const log = JSON.parse(localStorage.getItem('hanzi_notif_log') || '[]');
    expect(log.filter((e) => e.key === 'ear-milestone:first-unit')).toHaveLength(1);
  });

  it('recordTrialResult milestone path does not throw', () => {
    expect(() => {
      for (let i = 0; i < 5; i++) recordTrialResult('tone:1', true);
    }).not.toThrow();
    expect(masterySummary().elementsPassed).toBeGreaterThan(0);
  });

  it('notifications re-exports logEarMilestones from the slim module', () => {
    const notif = readFileSync(join(root, 'notifications.js'), 'utf8');
    expect(notif).toMatch(/export\s*\{\s*logEarMilestones\s*\}\s*from\s*'\.\/earMilestones\.js'/);
  });
});
