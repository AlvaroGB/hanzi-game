/**
 * Playwright helpers for DuōMiàn guest flows.
 * Prefer role/text selectors over brittle CSS.
 */
import { expect, test } from '@playwright/test';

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

const STUDIED_HSK1_IDS = [
  '中学生', '半年', '看病', '请坐', '记得', '上班', '这儿', '起床', '一点儿', '那里',
  '听到', '回去', '哪里', '西边', '东边', '哪些', '路上', '北边', '车上', '你们',
  '下边', '一起', '帮忙', '下班', '一边', '星期日', '常常', '电视', '女孩儿', '忘记',
  '左边', '前边', '有些', '杯子', '真的', '家里', '新年', '时间', '国家', '外国',
  '坐下', '没什么', '睡觉', '汉字', '南边', '唱歌', '男孩儿', '小朋友', '右边', '学',
  '下次', '关上', '吃饭', '网友', '回到', '走路', '外边', '这边', '好看', '老人',
  '别的', '还有', '身体', '来到', '日期', '女人', '大学', '没关系', '男人', '不用',
  '名字', '本子', '爷爷', '坏', '坏_broken', '本', '六', '在家', '学生', '儿子',
];

/**
 * Skip onboarding with real studied HSK 1 progress. The nested tracks mirror the
 * production multi-skill shape closely enough for unlocks, due queues, and
 * focused drill content gates to behave like a returning learner.
 */
export async function seedStudiedGuest(page, { sessionLength = 4, studiedCount = 50, dueSkills = null } = {}) {
  await page.addInitScript(({ sessionLength: len, studiedCount: rawCount, ids, dueSkills: rawDueSkills }) => {
    const today = () => {
      const d = new Date();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${d.getFullYear()}-${m}-${day}`;
    };
    const scopedKey = (base) => `${base}__hanziSamurai_save_guest`;
    const dueSet = Array.isArray(rawDueSkills) && rawDueSkills.length
      ? new Set(rawDueSkills)
      : new Set(['recall', 'reading', 'listening', 'production', 'phonetics', 'writing']);
    const dueTrack = (now, offset = 0) => ({
      repetitions: 3,
      interval: 3,
      easeFactor: 2.5,
      nextReview: now - 60 * 60 * 1000 - offset,
      lastSeen: now - 24 * 60 * 60 * 1000 - offset,
    });
    const quietTrack = () => ({
      repetitions: 0,
      interval: 0,
      easeFactor: 2.5,
      nextReview: 0,
      lastSeen: 0,
    });
    const track = (skill, now, offset = 0) => (
      dueSet.has(skill) ? dueTrack(now, offset) : quietTrack()
    );
    const entry = (now, index) => ({
      introduced: true,
      everCorrect: true,
      lastSeen: now - 24 * 60 * 60 * 1000 - index,
      recall: track('recall', now, index * 11),
      reading: track('reading', now, index * 13),
      listening: track('listening', now, index * 17),
      production: track('production', now, index * 19),
      phonetics: track('phonetics', now, index * 23),
      writing: track('writing', now, index * 29),
      context: { attempts: 2, correct: 2, lastSeen: now - 24 * 60 * 60 * 1000 - index },
      speed: { attempts: 0, bestMs: null, lastSeen: 0 },
      confusedWith: {},
      recoveryShown: null,
      lastDrillType: dueSet.values().next().value || 'recall',
    });

    try {
      localStorage.clear();
      const count = Math.max(1, Math.min(ids.length, Number(rawCount) || 1));
      const now = Date.now();
      const selected = ids.slice(0, count);
      const srsMap = Object.fromEntries(selected.map((id, index) => [id, entry(now, index)]));
      const save = JSON.stringify({
        version: 7,
        srsMap,
        stats: { gamesPlayed: 3, timePlayed: 900 },
        hskLevels: [1],
        timestamp: now,
        firstSmartTrainingCompleted: true,
      });
      localStorage.setItem('hanzi_onboarded', '1');
      localStorage.setItem('hanzi_session_length', String(len));
      localStorage.setItem('hanzi_daily_word_goal', '20');
      localStorage.setItem('hanzi_words_studied', String(count));
      localStorage.setItem('hanziSamurai_save_guest', save);
      localStorage.setItem('hanziSamurai_save', save);
      localStorage.setItem(scopedKey('hanziSamurai_daily_words'), JSON.stringify({ date: today(), count: 0 }));
      localStorage.setItem(scopedKey('hanziSamurai_studyActivity'), JSON.stringify({ [today()]: 0 }));
    } catch {}
  }, { sessionLength, studiedCount, ids: STUDIED_HSK1_IDS, dueSkills });
}

export async function readDailyCardCount(page) {
  return page.evaluate(() => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const today = `${d.getFullYear()}-${m}-${day}`;
    const keys = [
      'hanziSamurai_daily_words__hanziSamurai_save_guest',
      'hanziSamurai_daily_words',
    ];
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (parsed?.date === today) return Number(parsed.count) || 0;
      } catch {}
    }
    return 0;
  });
}

export async function readPathDone(page) {
  return page.evaluate(() => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const key = `hanzi_path_done_${d.getFullYear()}-${m}-${day}`;
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
}

/** Complete guest onboarding (Welcome → Continue → skip tour → Today). */
export async function completeOnboarding(page) {
  await page.goto('/app/index.html');
  await expectHanziBrand(page);
  await expect(page.getByText('你')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();
  const skipTour = page.getByRole('button', { name: /^(Skip|Finish)$/ }).first();
  if (await skipTour.isVisible({ timeout: 4_000 }).catch(() => false)) {
    await skipTour.click();
  }
  await expectToday(page);
}

/** Today screen is ready (page h1, not the nav tab or notification groups). */
export async function expectToday(page) {
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible({ timeout: 15_000 });
}

export async function expectHanziBrand(page) {
  await expect(page.getByText('DuōMiàn').first()).toBeVisible({ timeout: 15_000 });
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
  // Today folds Settings into its top-right menu; other screens may still
  // expose a direct Settings button (desktop sidebar, More sheet).
  const direct = page.getByRole('button', { name: 'Settings' });
  if (!(await direct.first().isVisible().catch(() => false))) {
    await page.getByRole('button', { name: 'Menu' }).first().click();
  }
  await page.getByRole('button', { name: 'Settings' }).first().click();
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

/**
 * Drill launches cross-fade into the intro curtain with
 * document.startViewTransition (MinimalApp beginHandoff). While a view
 * transition runs, Chromium hit-tests every pointer event to <html>, so a tap
 * on the curtain is swallowed. Wait for the cross-fade to end before tapping.
 */
async function waitForViewTransition(page) {
  await page.waitForFunction(() => {
    try { return !document.documentElement.matches(':active-view-transition'); }
    catch { return true; }
  }, null, { timeout: 5_000 }).catch(() => {});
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
    await waitForViewTransition(page);
    await curtain.click({ force: true }).catch(() => {});
    // Space only if the click missed — otherwise it leaks into the first card
    // and auto-reveals (Show answer / ratings) before the layout assertion.
    if (await curtain.isVisible().catch(() => false)) {
      await page.keyboard.press('Space').catch(() => {});
    }
    await page.waitForTimeout(650);
    return true;
  }
  const curtainDialog = page.getByRole('dialog', { name: /Final trial|tap or Space|Tap to start/i }).first();
  const dialogAppeared = await curtainDialog.waitFor({ state: 'visible', timeout: 500 }).then(() => true).catch(() => false);
  if (dialogAppeared) {
    await waitForViewTransition(page);
    await curtainDialog.click({ force: true }).catch(() => {});
    if (await curtainDialog.isVisible().catch(() => false)) {
      await page.keyboard.press('Space').catch(() => {});
    }
    await page.waitForTimeout(650);
    return true;
  }
  return false;
}

export async function startSmartMix(page, { dismissIntro = true } = {}) {
  // Hero CTA on Today card (daily session or free practice)
  const heroCta = page.getByRole('button', {
    name: /^Continue$|Take today's path|Continue studying|Review|Free practice|Start today's session|Continue today's session|Start session/i,
  }).first();
  if (await heroCta.isVisible().catch(() => false)) {
    await heroCta.click();
    if (dismissIntro) await dismissDrillIntroCurtain(page);
    return;
  }
  // Path hero: Smart Mix Continue
  const pathMix = page.getByRole('button', { name: /Smart Mix|^Study\b|Meet your first meanings/i }).first();
  if (await pathMix.isVisible().catch(() => false)) {
    await pathMix.click();
    if (dismissIntro) await dismissDrillIntroCurtain(page);
    return;
  }
  // Tone Gym owns hero — use Smart Mix row under it
  const mixRow = page.locator('button', { hasText: /Smart Mix/ }).filter({ hasText: /vocab|due|skills/i }).first();
  if (await mixRow.isVisible().catch(() => false)) {
    await mixRow.click();
    if (dismissIntro) await dismissDrillIntroCurtain(page);
    return;
  }
  throw new Error('Could not find a Smart Mix / study entry point on Today');
}

export async function openAllDrills(page) {
  const allDrills = page.getByRole('button', { name: /All drills/i }).first();
  if (!(await allDrills.isVisible().catch(() => false))) {
    const more = page.getByRole('button', { name: /More practice/i }).first();
    if (await more.isVisible().catch(() => false)) await more.click();
  }
  const drills = page.getByRole('button', { name: /All drills/i }).first();
  if (!(await drills.isVisible().catch(() => false))) {
    await drills.scrollIntoViewIfNeeded().catch(() => {});
  }
  if (!(await drills.isVisible().catch(() => false))) {
    test.skip(true, 'All drills entry not visible on this layout');
  }
  await drills.click();
  await expect(page.getByRole('dialog', { name: 'Choose a drill' })).toBeVisible({ timeout: 8_000 });
}

/**
 * Launch one named study drill from All drills (mobile accordion or desktop rail).
 * Dismisses the intro curtain so the first card is interactive, unless
 * `dismissIntro` is false — same opt-out as startSmartMix, so the caller can
 * toggle Endless on the curtain before it goes away.
 */
export async function launchFocusedDrill(page, { skill, label, dismissIntro = true } = {}) {
  const skipTour = page.getByRole('button', { name: /^(Skip|Finish)$/ });
  if (await skipTour.isVisible({ timeout: 800 }).catch(() => false)) {
    await skipTour.click();
  }

  await openAllDrills(page);
  const dialog = page.getByRole('dialog', { name: 'Choose a drill' });

  const skillToggle = dialog.locator('button[aria-expanded]').filter({ hasText: skill }).first();
  if (await skillToggle.count()) {
    await skillToggle.scrollIntoViewIfNeeded();
    if ((await skillToggle.getAttribute('aria-expanded')) !== 'true') {
      await skillToggle.click();
    }
  } else {
    const rail = dialog.locator('.mn-drill-picker-rail-item').filter({ hasText: skill }).first();
    await expect(rail).toBeVisible({ timeout: 8_000 });
    await rail.click();
  }

  const tile = dialog.locator('button.mn-drill-tile').filter({ hasText: label }).first();
  await expect(tile).toBeVisible({ timeout: 8_000 });
  await expect(tile).toBeEnabled();
  await tile.click();

  if (!dismissIntro) return;

  await dismissDrillIntroCurtain(page);
  await expect(page.getByLabel('Exit session')).toBeVisible({ timeout: 10_000 });
  await waitCardInteractive(page);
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
 * plus Smart Mix Sentence Discovery (Final-trial curtain) and drill-intro curtains.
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
