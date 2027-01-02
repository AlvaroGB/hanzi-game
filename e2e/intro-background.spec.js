import { test, expect } from '@playwright/test';
import { seedStudiedGuest, expectToday, launchFocusedDrill } from './helpers.js';

// Drill intro backdrop: full-screen (no horizontal seam where the curtain ends),
// animated, and never a transformed ancestor of fixed elements. Touch-emulated phones, dark theme.
for (const width of [390, 412]) {
  test(`intro background covers the full viewport, no seam @ ${width}px touch`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'dark',
    });
    const page = await context.newPage();
    await page.addInitScript(() => localStorage.setItem('hanzi_theme', 'dark'));
    await seedStudiedGuest(page, { sessionLength: 8, studiedCount: 50 });
    await page.goto('/app/index.html');
    await expectToday(page);
    await launchFocusedDrill(page, { skill: 'Recall', label: 'Recall word', dismissIntro: false });
    const curtain = page.locator('.mn-discover-curtain');
    await expect(curtain).toBeVisible();
    await page.waitForTimeout(1200);

    const m = await page.evaluate(() => {
      const c = document.querySelector('.mn-discover-curtain');
      const bg = c.querySelector('[data-curtain-bg]');
      const cr = c.getBoundingClientRect();
      const br = bg.getBoundingClientRect();
      const scroller = document.querySelector('.mn-scroll');
      // No animated/transformed/filtered ancestor above the bg layer besides the curtain's own leave animation.
      const bad = [];
      for (let e = bg.parentElement; e && e !== document.documentElement; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (s.transform !== 'none' || s.filter !== 'none' || s.perspective !== 'none' || /transform|filter/.test(s.willChange)) bad.push(e.className);
      }
      const orb = getComputedStyle(bg.querySelector('.mn-curtain-orb'));
      return {
        vh: window.innerHeight, cTop: cr.top, cBottom: cr.bottom, bTop: br.top, bBottom: br.bottom, bLeft: br.left, bRight: br.right,
        vw: window.innerWidth, overflow: scroller.scrollHeight - scroller.clientHeight,
        bad, animated: orb.animationName !== 'none' && orb.animationIterationCount === 'infinite',
      };
    });
    expect(m.cTop).toBeLessThanOrEqual(1);
    expect(m.cBottom).toBeGreaterThanOrEqual(m.vh - 1);
    expect(m.bTop).toBeLessThanOrEqual(1);
    expect(m.bBottom).toBeGreaterThanOrEqual(m.vh - 1);
    expect(m.bLeft).toBeLessThanOrEqual(1);
    expect(m.bRight).toBeGreaterThanOrEqual(m.vw - 1);
    expect(m.overflow).toBeLessThanOrEqual(1); // full-height curtain must not make the phone scroll
    expect(m.bad).toEqual([]);
    expect(m.animated).toBe(true);
    await context.close();
  });
}
