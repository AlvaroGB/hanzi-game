// Study session top bar (close X, progress, "3 of 12", flag/chat) sits right under the
// status bar / notch: at most ~8px below safe-area-inset-top — never double-padded.
// The bar used to get env(safe-area-inset-top) twice (.mn-scroll AND .mn-session-crest),
// leaving a status-bar-sized gap on notched phones; headless emulation has inset 0 so it
// was invisible. This guard mocks a real inset through CDP (Emulation.setSafeAreaInsetsOverride).
// Localhost + isolated guest contexts only.
import { test, expect } from '@playwright/test';
import { seedStudiedGuest, launchFocusedDrill, expectToday } from './helpers.js';
import { HEADER_DRILLS } from './drillHeaderDrills.js';

const VIEWPORTS = [{ width: 390, height: 844 }, { width: 412, height: 915 }];
const INSETS = [0, 48]; // no notch, and an Android-style status bar / cutout
const SLACK = 16;       // header top ≤ inset + 16 (design: inset + ~8)

for (const vp of VIEWPORTS) {
  for (const inset of INSETS) {
    test.describe(`session top bar @ ${vp.width}x${vp.height}, safe-area top ${inset}`, () => {
      test.use({ viewport: vp, hasTouch: true, isMobile: true, colorScheme: 'dark' });
      test('header hugs the status bar', async ({ page, baseURL }) => {
        expect(new URL(baseURL).hostname).toMatch(/^(localhost|127\.0\.0\.1)$/);
        await seedStudiedGuest(page, { sessionLength: 4, studiedCount: 80 });
        await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '2000'));
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: inset, left: 0, bottom: 0, right: 0 } });
        await page.goto('/app/index.html');
        await expectToday(page);
        await launchFocusedDrill(page, HEADER_DRILLS.find((x) => x.id === 'recall'));
        await page.waitForTimeout(600);
        if (process.env.SHOT_PATH && inset === 48 && vp.width === 390) await page.screenshot({ path: process.env.SHOT_PATH });
        const m = await page.evaluate(() => {
          const h = document.querySelector('[data-drill-header]').getBoundingClientRect();
          const row = document.querySelector('.mn-session-crest-row')?.getBoundingClientRect();
          return { top: h.top, rowTop: row?.top ?? h.top };
        });
        // The visible bar (X / progress / count / icons) is the crest's first row.
        expect(m.rowTop, `top bar row at ${m.rowTop}px vs safe-area ${inset}`).toBeLessThanOrEqual(inset + SLACK);
        expect(m.rowTop).toBeGreaterThanOrEqual(inset - 1); // never under the status bar
        expect(m.top).toBeLessThanOrEqual(inset + SLACK);
      });
    });
  }
}
