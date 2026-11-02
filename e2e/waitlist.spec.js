import { test, expect } from '@playwright/test';

// Waitlist page served at / in production (vercel.json rewrite → /waitlist.html).
// /api/waitlist is mocked here: no request ever reaches Firestore.
test.describe('waitlist page', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('renders copy, validates, and shows success', async ({ page }) => {
    let posted = null;
    await page.route('**/youtube-nocookie.com/**', (r) => r.abort());
    await page.route('**/api/waitlist', async (route) => {
      posted = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/waitlist.html');
    await expect(page.locator('h1')).toContainText('Start reading them');
    await expect(page.locator('#follow a[href="https://www.youtube.com/@duomian"]')).toBeVisible();
    await expect(page.locator('#follow a[href="https://www.linkedin.com/company/146927234/"]')).toBeVisible();
    await expect(page.locator('#shorts')).toHaveAttribute('src', /videoseries\?list=UUSHy61UXXrm-0nYnDPBxiD5hw/);
    await expect(page.locator('#priv')).toContainText('hello@duomian.app');

    const form = page.locator('#join');
    const button = form.locator('button[type=submit]');
    expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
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
    const scrollW = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollW).toBeLessThanOrEqual(390);
  });
});
