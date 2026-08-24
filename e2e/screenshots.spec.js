import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { seedOnboarded, expectToday, startSmartMix } from './helpers.js';

const ART_DIR = '/opt/cursor/artifacts/screenshots';

async function ensureArtifactsDir() {
  try {
    fs.mkdirSync(ART_DIR, { recursive: true });
  } catch {}
}

test.describe('Mobile screenshots (390x844)', () => {
  test.beforeAll(async () => {
    await ensureArtifactsDir();
  });

  test('Today with floating icon-only pill visible', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/app/index.html', { waitUntil: 'networkidle' });
    await expectToday(page);
    // Wait for the pill to appear on mobile.
    const pill = page.locator('.mn-tabbar-pill');
    await expect(pill).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: path.join(ART_DIR, 'today-pill.png'), fullPage: false });
  });

  test('A drill with the pill hidden during Study', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedOnboarded(page);
    await page.goto('/app/index.html', { waitUntil: 'networkidle' });
    await expectToday(page);
    // Enter Study via Smart Mix (handles different hero/path layouts).
    await startSmartMix(page, { dismissIntro: true });
    // Nav should be hidden while studying.
    const tabbar = page.locator('.mn-tabbar');
    await expect(tabbar).toBeHidden({ timeout: 15000 });
    await page.screenshot({ path: path.join(ART_DIR, 'drill-pill-hidden.png'), fullPage: false });
  });
});

