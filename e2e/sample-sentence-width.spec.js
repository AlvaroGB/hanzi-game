// The shared sample-sentence box fills the drill card's content width after the
// reveal — the same look in Sentence shadow, Sentence listening and Reading
// (regression: it shrink-wrapped to ~45% of the card). Localhost + isolated guest only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

for (const width of [360, 390]) {
  for (const id of ['sentence-shadow', 'listen-sentence', 'read-context', 'say-it']) {
    test.describe(`${id} @ ${width}`, () => {
      test.use({ viewport: { width, height: 800 } });
      test('sample sentence box spans the card width', async ({ page, baseURL }) => {
        expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
        await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
        await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '2000'));
        await page.goto('/app/index.html');
        await expectToday(page);
        await launchFocusedDrill(page, HEADER_DRILLS.find((d) => d.id === id));
        await page.getByRole('button', { name: 'Show answer' }).click();
        // Say it out loud only shows a sample when one adds context; move to a card that has one.
        if (id === 'say-it') {
          for (let n = 0; n < 12; n++) {
            await page.waitForTimeout(700);
            if (await page.locator('[data-testid="sample-sentence"]').isVisible().catch(() => false)) break;
            await page.getByRole('button', { name: 'Got it' }).click();
            await page.getByRole('button', { name: 'Show answer' }).click();
          }
        }
        const box = page.locator('[data-testid="sample-sentence"]');
        await expect(box).toBeVisible({ timeout: 8000 });
        await page.waitForTimeout(900);
        const m = await page.evaluate(() => {
          const b = document.querySelector('[data-testid="sample-sentence"]');
          const body = document.querySelector('.mn-drill-panel-body');
          const cs = getComputedStyle(body);
          return { box: b.getBoundingClientRect().width, inner: body.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
        });
        expect(m.box / m.inner, `${id}: sample box ${m.box}px of ${m.inner}px`).toBeGreaterThanOrEqual(0.9);
      });
    });
  }
}
