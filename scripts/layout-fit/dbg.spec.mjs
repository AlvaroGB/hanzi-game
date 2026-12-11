// Single-card screenshot helper for the fit sweep (not part of the sweep).
// DBG_W/DBG_H/DBG_MOBILE, DBG_SKILL/DBG_LABEL, DBG_NEED=<selector that must be
// on the revealed card>, DBG_SHOT=<png>, DBG_FRONT=<png for the front>.
import { test } from '@playwright/test';
import { seedStudiedGuest, expectToday, launchFocusedDrill, waitCardInteractive } from '../../e2e/helpers.js';

const env = process.env;
test('dbg', async ({ browser }) => {
  const mobile = !!env.DBG_MOBILE;
  const ctx = await browser.newContext({
    viewport: { width: Number(env.DBG_W || 1366), height: Number(env.DBG_H || 768) },
    ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}),
    colorScheme: env.DBG_SCHEME || 'dark',
  });
  const page = await ctx.newPage();
  await page.route(/fonts\.googleapis|fonts\.gstatic|accounts\.google|jsdelivr/, (r) => r.abort());
  await seedStudiedGuest(page, { sessionLength: 12, studiedCount: 80 });
  await page.addInitScript(() => localStorage.setItem('hanzi_words_studied', '1200'));
  await page.goto('/app/index.html');
  await expectToday(page);
  await launchFocusedDrill(page, { skill: env.DBG_SKILL || 'Recall', label: env.DBG_LABEL || 'Recall word' });
  for (let i = 0; i < Number(env.DBG_TRIES || 10); i++) {
    await page.waitForTimeout(500);
    if (env.DBG_FRONT) await page.screenshot({ path: env.DBG_FRONT });
    const show = page.getByRole('button', { name: 'Show answer' });
    if (await show.isVisible().catch(() => false)) await show.click();
    else await page.locator('.mn-stage .mn-opt').first().click().catch(() => {});
    await page.waitForTimeout(900);
    if (!env.DBG_NEED || await page.locator(env.DBG_NEED).first().isVisible().catch(() => false)) break;
    const next = page.getByRole('button', { name: /^(Got it|Continue)$/ }).first();
    await next.click().catch(() => {});
    await waitCardInteractive(page);
  }
  await page.screenshot({ path: env.DBG_SHOT || '/tmp/dbg.png' });
  await ctx.close();
});
