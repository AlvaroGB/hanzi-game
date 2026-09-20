import { test, expect } from '@playwright/test';
import {
  freshGuest,
  expectToday,
  dismissDrillIntroCurtain,
  startSmartMix,
} from './helpers.js';

test.describe('onboarding', () => {
  test.beforeEach(async ({ page }) => {
    await freshGuest(page);
  });

  test('welcome shows brand and a first spoken word', async ({ page }) => {
    await page.goto('/app/index.html');
    await expect(page.getByText('DuōMiàn').first()).toBeVisible({ timeout: 15_000 });
    // BrandMark SVG also paints 多面 (aria-hidden); the visible caption is the callout.
    await expect(page.locator('.mn-callout', { hasText: '多面' })).toBeVisible();
    await expect(page.getByText('你')).toBeVisible();
    await expect(page.getByText(/nǐ/i)).toBeVisible();
    // First tap should play one word — exercise the pronunciation button.
    const playBtn = page.getByRole('button', { name: /Play pronunciation: 你/i }).first();
    await expect(playBtn).toBeVisible();
    await playBtn.click();
    await expect(page.getByText('Six skills')).toHaveCount(0);
  });

  test('guest Continue lands on Home + App Tour (no auto study)', async ({ page }) => {
    await page.goto('/app/index.html');
    await expect(page.getByText('DuōMiàn').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('你')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('This is today').first()).toBeVisible({ timeout: 12_000 });
    await expect(page.getByRole('button', { name: /Show the character/i })).toHaveCount(0);
    const closeTour = page.getByRole('button', { name: /^(Skip|Finish)$/ }).first();
    await closeTour.click();
    await expectToday(page);
    await expect(page.getByRole('button', { name: /Show the character/i })).toHaveCount(0);
  });

  test('phone 390: Continue is tappable and the first study card does not clip', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/app/index.html');
    await expect(page.getByText('DuōMiàn').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('你')).toBeVisible();

    const cont = page.getByRole('button', { name: 'Continue' });
    await expect(cont).toBeVisible();
    await expect(cont).toBeInViewport();
    const contBox = await cont.boundingBox();
    expect(contBox, 'Continue bar should paint').toBeTruthy();
    expect(contBox.height).toBeGreaterThanOrEqual(44);
    expect(contBox.y + contBox.height).toBeLessThanOrEqual(844 + 1);
    const ni = page.getByText('你').first();
    const niBox = await ni.boundingBox();
    expect(niBox, 'first word should paint').toBeTruthy();
    expect(niBox.y + niBox.height).toBeLessThan(contBox.y + 1);
    await cont.click({ trial: true });
    await cont.click();

    await expect(page.getByText('This is today').first()).toBeVisible({ timeout: 12_000 });
    const skip = page.getByRole('button', { name: /^(Skip|Finish)$/ }).first();
    await expect(skip).toBeVisible();
    await expect(skip).toBeInViewport();
    const skipBox = await skip.boundingBox();
    expect(skipBox.y + skipBox.height).toBeLessThanOrEqual(844 - 56);
    await skip.click();
    await expectToday(page);

    await startSmartMix(page, { dismissIntro: true });
    await dismissDrillIntroCurtain(page).catch(() => {});

    const measures = await page.evaluate(() => {
      const card = document.querySelector('.mn-drill-slot .mn-card-lg')
        || document.querySelector('.mn-stage .mn-card-lg');
      const hero = document.querySelector('.mn-hanzi-hero');
      const size = (el) => (el ? {
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      } : null);
      return {
        card: size(card),
        hero: hero ? hero.getBoundingClientRect().toJSON() : null,
        pageScrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        innerHeight: window.innerHeight,
      };
    });
    expect(measures.card, 'first study card should be mounted').toBeTruthy();
    expect(measures.card.scrollWidth).toBeLessThanOrEqual(measures.card.clientWidth + 1);
    expect(measures.pageScrollWidth).toBeLessThanOrEqual(measures.innerWidth + 1);
    if (measures.hero) {
      expect(measures.hero.top).toBeGreaterThanOrEqual(-1);
      expect(measures.hero.bottom).toBeLessThanOrEqual(measures.innerHeight + 1);
    }

    const action = page.getByRole('button', { name: /Show the character|Show meaning|Show answer/i }).first();
    await expect(action).toBeVisible({ timeout: 10_000 });
    await expect(action).toBeInViewport();
    await action.click({ trial: true });
  });

  test('returning guest with onboarded flag skips intro', async ({ page }) => {
    await page.addInitScript(() => {
      const save = JSON.stringify({
        version: 7, srsMap: {}, stats: {}, hskLevels: [1], timestamp: Date.now(),
      });
      localStorage.setItem('hanzi_onboarded', '1');
      localStorage.setItem('hanziSamurai_save_guest', save);
      localStorage.setItem('hanziSamurai_save', save);
    });
    await page.goto('/app/index.html');
    await expectToday(page);
  });
});
