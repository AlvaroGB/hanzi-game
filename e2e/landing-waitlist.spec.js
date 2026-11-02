import { test, expect } from '@playwright/test';

// Landing at / (dist/index.html) while the app is closed: every app/sign-in CTA
// goes to #waitlist and the form posts to /api/waitlist (stubbed: nothing
// reaches Firestore).
test.describe('landing waitlist', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('CTAs point to #waitlist and the form validates', async ({ page }) => {
    let posted = null;
    await page.route('**/api/waitlist', async (route) => {
      posted = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/');
    await expect(page.locator('.hero-cn')).toBeVisible();

    // Nothing on the landing leads into the app or a sign-in.
    const appLinks = await page.locator('a[href^="/app"], link[href^="/app"], a[href*="sign"], a[href*="login"]').count();
    expect(appLinks).toBe(0);
    const ctas = page.locator('a.cta, a.pcta');
    expect(await ctas.count()).toBeGreaterThanOrEqual(2);
    for (const href of await ctas.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) {
      expect(href).toBe('#waitlist');
    }

    // Trial / founding-price promises are hidden while the app is closed.
    const body = await page.locator('body').innerText();
    for (const gone of [
      'Founding-member pricing closes',
      'lock in your rate',
      'No credit card',
      'Cancel anytime',
      'Try everything. Decide later.',
      '7 days of full access, no card required',
      "Founding-member pricing won't last",
    ]) {
      expect(body).not.toContain(gone);
    }
    // Pricing section is gone entirely, with nothing linking to it.
    expect(await page.locator('#pricing, [href="#pricing"], .pcard').count()).toBe(0);
    for (const gone of [/founding/i, /free trial/i, /no card/i]) {
      expect(body).not.toMatch(gone);
    }

    const section = page.locator('section#waitlist');
    await expect(section).toBeVisible();
    await expect(section).toContainText('hello@duomian.app');
    const form = section.locator('form');
    const button = form.locator('button[type=submit]');
    await button.scrollIntoViewIfNeeded();
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    expect((await form.locator('.wl-consent').boundingBox()).height).toBeGreaterThanOrEqual(44);

    await form.locator('input[type=email]').fill('not-an-email');
    await button.click();
    await expect(form.locator('.wl-msg')).toHaveClass(/err/);
    await form.locator('input[type=email]').fill('  Learner@Example.com ');
    await button.click();
    await expect(form.locator('.wl-msg')).toHaveClass(/err/); // consent missing
    expect(posted).toBeNull();
    await form.locator('input[name=consent]').check();
    await button.click();
    await expect(form.locator('.wl-msg')).toHaveClass(/ok/);
    expect(posted).toMatchObject({ email: 'learner@example.com', consent: true, website: '' });

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
