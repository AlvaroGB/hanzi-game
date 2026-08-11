/**
 * Playwright helpers for Hanzi Samurai guest flows.
 * Prefer role/text selectors over brittle CSS.
 */
import { expect } from '@playwright/test';

/** Fresh guest: clear storage so onboarding appears. */
export async function freshGuest(page) {
  await page.addInitScript(() => {
    try {
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
  });
}

/** Skip onboarding; land on Today with HSK 1 selected and short sessions. */
export async function seedOnboarded(page, { sessionLength = 8 } = {}) {
  await page.addInitScript(({ sessionLength: len }) => {
    try {
      localStorage.clear();
      localStorage.setItem('hanzi_onboarded', '1');
      localStorage.setItem('hanzi_session_length', String(len));
      localStorage.setItem('hanzi_daily_word_goal', '20');
      // Guest scope key (saveLoad GUEST_SAVE_KEY) + legacy key for safety.
      const save = JSON.stringify({
        version: 7,
        srsMap: {},
        stats: { gamesPlayed: 0, timePlayed: 0 },
        hskLevels: [1],
        timestamp: Date.now(),
      });
      localStorage.setItem('hanziSamurai_save_guest', save);
      localStorage.setItem('hanziSamurai_save', save);
    } catch {}
  }, { sessionLength });
}

/** Complete guest onboarding (Welcome → Skills → Maps → Begin → Sync skip). */
export async function completeOnboarding(page) {
  await page.goto('/');
  await expectHanziBrand(page);
  // Step 0 Welcome
  await page.getByRole('button', { name: 'Continue' }).click();
  // Step 1 Skills
  await expect(page.getByText('Six skills')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  // Step 2 Maps
  await expect(page.getByText('Three maps')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  // Step 3 Begin (default: Start studying)
  await expect(page.getByText('Where to begin')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  // Step 4 Sync — guest
  await expect(page.getByText(/Save your progress/i)).toBeVisible();
  await page.getByRole('button', { name: 'Skip for now' }).click();
  await expectToday(page);
}

/** Today screen is ready (page h1, not the nav tab or notification groups). */
export async function expectToday(page) {
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible({ timeout: 15_000 });
}

export async function expectHanziBrand(page) {
  await expect(page.getByText('Hanzi Samurai').first()).toBeVisible({ timeout: 15_000 });
}

/** Nav label aliases (product renames the tab; e2e still accepts old names). */
const TAB_ALIASES = {
  Library: 'Meanings',
  Words: 'Meanings',
};

export async function goTab(page, label) {
  const name = TAB_ALIASES[label] || label;
  // Prefix match so "Tea House HSK 1+" (lock tag) still hits the Tea House tab.
  const nameRe = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

  // Prefer role=tab (sidebar / bottom nav). Scroll into view — desktop sidebar
  // can clip lower items (Tea House) on short viewports.
  const tab = page.getByRole('tab', { name: nameRe }).first();
  if (await tab.count() > 0) {
    await tab.scrollIntoViewIfNeeded().catch(() => {});
    if (await tab.isVisible().catch(() => false)) {
      await tab.click();
      return;
    }
  }

  // Mobile bottom bar: Tales / Tea House / Progress live under More.
  const more = page.getByRole('tab', { name: 'More' }).first();
  if (await more.isVisible().catch(() => false)) {
    await more.click();
    const dialog = page.getByRole('dialog', { name: 'More' });
    await expect(dialog).toBeVisible({ timeout: 8_000 });
    // hasText survives lock icons / extra labels inside the row button.
    const sheetItem = dialog.locator('button').filter({ hasText: name }).first();
    await expect(sheetItem).toBeVisible({ timeout: 8_000 });
    await sheetItem.click();
    return;
  }

  // Last resort: wait for the primary tab and force it on-screen.
  await expect(tab).toBeVisible({ timeout: 10_000 });
  await tab.scrollIntoViewIfNeeded();
  await tab.click();
}

export async function openSettings(page) {
  await page.getByRole('button', { name: 'Settings' }).click();
  // Settings is a list of FOLDABLE sections (`.mn-set-head`, see the Section
  // component in Settings.jsx). The old `.mn-section-head` / "About" selector
  // predates that revamp and matched nothing. Section heads render whether or
  // not the section is expanded, so one is the stable "Settings is open" signal
  // — "Help & about" is rendered unconditionally (no auth/paywall gating).
  await expect(page.locator('.mn-set-head', { hasText: 'Help & about' })).toBeVisible({ timeout: 8_000 });
}

/**
 * Expand a foldable Settings section by its title. No-op when already open.
 * Several sections ship collapsed (defaultOpen={false}) — notably
 * "Help & about", which holds the Terms/Privacy links — so their CONTENT is
 * genuinely not visible until the head is clicked.
 */
export async function openSettingsSection(page, title) {
  const head = page.locator('.mn-set-head-btn', { hasText: title }).first();
  await expect(head).toBeVisible({ timeout: 8_000 });
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}

/** True when the study Results screen is showing (mood titles vary). */
export async function isStudyResults(page) {
  // Primary dismiss can be "Done" or "Back to Today" when a path-continue is offered.
  const dismiss = page.getByRole('button', { name: /^(Done|Back to Today)$/ });
  if (!(await dismiss.isVisible().catch(() => false))) return false;
  // Results always mentions first-try accuracy, daily rank, or the Study again CTA.
  return page.getByText(/cards right|first try|daily rank|right first try|Sharp session|Solid session|Good work|Keep going|Nice session|Study again/i)
    .first()
    .isVisible()
    .catch(() => false);
}

/** Wait until card chrome is interactive (not leave/hold fade). Soft: never throws. */
export async function waitCardInteractive(page) {
  // During leave/hold, CardSwap sets data-card-phase and pointer-events:none.
  // Prefer idle/enter; if Results / no stage / timeout, continue so grind can't hang.
  if (await isStudyResults(page)) return;
  if (!(await page.locator('.mn-stage').first().isVisible().catch(() => false))) return;

  const deadline = Date.now() + 4_000;
  while (Date.now() < deadline) {
    if (await isStudyResults(page)) return;
    const phase = page.locator('[data-card-phase]').first();
    if ((await phase.count()) === 0) return;
    const p = await phase.getAttribute('data-card-phase').catch(() => null);
    if (p === 'idle' || p === 'enter' || p == null) {
      await page.waitForTimeout(60);
      return;
    }
    await page.waitForTimeout(50);
  }
}

/** Open primary study path from Today (handles Tone Gym hero + More collapse). */
/**
 * Dismiss the DrillIntroCurtain flash screen if one is showing. Since
 * sessionWantsDrillIntro() started returning true unconditionally ("every
 * scored Study sitting gets an onboard curtain… whether it is Smart Mix or a
 * named drill" — see DrillIntroCurtain.jsx), EVERY session entry now opens on
 * this curtain first, not just aimed/focused drills. No-ops if nothing is
 * showing, so it's safe to call after any entry point unconditionally.
 * Mirrors the same tap-to-dismiss handling advanceStudyCard() already does
 * mid-session (Final-trial curtain) — kept in one place so both call sites
 * can't drift on how a curtain is detected/dismissed.
 */
export async function dismissDrillIntroCurtain(page) {
  // A single instantaneous `.isVisible()` right after the click that opens the
  // session can run before React has even mounted the curtain (it has its own
  // entrance animation — burst rings, floating glyphs), so it sees nothing and
  // returns false while the curtain shows up a beat later. `.waitFor()` polls
  // instead of checking once, giving that mount time without a fixed sleep on
  // the (more common) path where no curtain appears at all.
  const curtain = page.locator('.mn-discover-curtain').filter({ hasNot: page.locator('.is-leaving') }).first();
  const appeared = await curtain.waitFor({ state: 'visible', timeout: 2_000 }).then(() => true).catch(() => false);
  if (appeared) {
    await curtain.click({ force: true }).catch(() => {});
    await page.waitForTimeout(650);
    return true;
  }
  const curtainDialog = page.getByRole('dialog', { name: /Final trial|tap or Space|Tap to start/i }).first();
  const dialogAppeared = await curtainDialog.waitFor({ state: 'visible', timeout: 500 }).then(() => true).catch(() => false);
  if (dialogAppeared) {
    await curtainDialog.click({ force: true }).catch(() => {});
    await page.waitForTimeout(650);
    return true;
  }
  return false;
}

export async function startSmartMix(page) {
  // Hero CTA on Today card (daily session or free practice)
  const heroCta = page.getByRole('button', {
    name: /Continue studying|Review|Free practice|Start today's session|Continue today's session|Start session/i,
  }).first();
  if (await heroCta.isVisible().catch(() => false)) {
    await heroCta.click();
    await dismissDrillIntroCurtain(page);
    return;
  }
  // Path hero: Smart Mix Continue
  const pathMix = page.getByRole('button', { name: /Smart Mix/i }).first();
  if (await pathMix.isVisible().catch(() => false)) {
    await pathMix.click();
    await dismissDrillIntroCurtain(page);
    return;
  }
  // Tone Gym owns hero — use Smart Mix row under it
  const mixRow = page.locator('button', { hasText: /Smart Mix/ }).filter({ hasText: /vocab|due|skills/i }).first();
  if (await mixRow.isVisible().catch(() => false)) {
    await mixRow.click();
    await dismissDrillIntroCurtain(page);
    return;
  }
  throw new Error('Could not find a Smart Mix / study entry point on Today');
}

/** Grade button (new human labels + legacy SRS names for safety). */
function gradeButton(page, which = 'good') {
  if (which === 'good') {
    return page.getByRole('button', { name: /^(Got it|Good)$/ }).first();
  }
  return page.getByRole('button', { name: new RegExp(`^(${which})$`, 'i') }).first();
}

/**
 * Advance one study card. Handles intro / reveal-rate / self-graded MC-ish UIs,
 * plus Smart Mix Sentence Discovery (Final trial) and drill-intro curtains.
 * Returns true if a card was advanced, false if session ended.
 */
export async function advanceStudyCard(page) {
  if (await isStudyResults(page)) return false;

  await waitCardInteractive(page);

  // Drill intro / Final-trial curtain — tap (or Space) to dismiss.
  if (await dismissDrillIntroCurtain(page)) return true;

  // Teach card OR Final-trial reveal
  const showMeaning = page.getByRole('button', { name: 'Show meaning' });
  if (await showMeaning.isVisible().catch(() => false)) {
    await showMeaning.click();
    // Teach cards: Continue. Final trial: Got it / Missed.
    const continueBtn = page.getByRole('button', { name: 'Continue' });
    if (await continueBtn.isVisible({ timeout: 2_000 }).catch(() => false)) {
      await continueBtn.click();
    } else {
      const gotIt = gradeButton(page, 'good');
      await expect(gotIt).toBeVisible({ timeout: 5_000 });
      await gotIt.click();
    }
    await waitCardInteractive(page);
    return true;
  }

  // Reveal + rate
  const showAnswer = page.getByRole('button', { name: 'Show answer' });
  if (await showAnswer.isVisible().catch(() => false)) {
    await showAnswer.click();
    const good = gradeButton(page, 'good');
    await expect(good).toBeVisible({ timeout: 5_000 });
    await good.click();
    await waitCardInteractive(page);
    return true;
  }

  // Already graded — Continue
  const continueBtn = page.getByRole('button', { name: 'Continue' });
  if (await continueBtn.isVisible().catch(() => false)) {
    await continueBtn.click();
    await waitCardInteractive(page);
    return true;
  }

  // Grade row already visible (edge) — Got it / Good
  const goodVisible = gradeButton(page, 'good');
  if (await goodVisible.isVisible().catch(() => false)) {
    await goodVisible.click();
    await waitCardInteractive(page);
    return true;
  }

  // Self-graded MC: click an option tile — NOT the hero/speak controls.
  // Options use mn-row-tap or are full-width choice buttons; exclude Play * labels.
  const stage = page.locator('.mn-stage');
  const option = stage
    .locator('button.mn-row-tap, button.mn-pressable')
    .filter({
      hasNotText: /Exit|Show|Continue|Missed|Tough|Got it|Easy|Again|Hard|Good|‹|Play|word|slow|sentence|Tap to/i,
    })
    .filter({ hasNot: page.locator('[aria-label*="Play" i]') })
    .first();

  if (await option.isVisible().catch(() => false)) {
    await option.click({ force: false, timeout: 5_000 }).catch(async () => {
      // During residual animation, force is safer than hanging.
      await option.click({ force: true });
    });
    const cont = page.getByRole('button', { name: 'Continue' });
    if (await cont.isVisible({ timeout: 3_000 }).catch(() => false)) {
      await cont.click();
    } else {
      // Some cards auto-advance after grade; others need Got it
      const g = gradeButton(page, 'good');
      if (await g.isVisible({ timeout: 800 }).catch(() => false)) await g.click();
    }
    await waitCardInteractive(page);
    return true;
  }

  // Last resort: keyboard reveal + Got it
  await page.keyboard.press('Space');
  const goodKb = gradeButton(page, 'good');
  if (await goodKb.isVisible({ timeout: 1_500 }).catch(() => false)) {
    await goodKb.click();
    await waitCardInteractive(page);
    return true;
  }

  return false;
}

/** Run up to `maxCards` through a Smart Mix / study session. */
export async function grindStudySession(page, { maxCards = 12 } = {}) {
  let advanced = 0;
  for (let i = 0; i < maxCards; i++) {
    if (await isStudyResults(page)) break;
    const ok = await advanceStudyCard(page);
    if (!ok) break;
    advanced += 1;
    await page.waitForTimeout(150);
  }
  return advanced;
}
