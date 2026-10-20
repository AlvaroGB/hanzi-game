// Two-browser sync check against the LOCAL Firebase emulators (dev only).
//
//   Terminal 1: npm run emulators        (Auth :9099 + Firestore :8080, project demo-duomian)
//   Terminal 2: npm run dev:emulator     (Vite on http://127.0.0.1:5173, or pass --port)
//   Terminal 3: node scripts/emulator-two-browser.mjs [http://127.0.0.1:5173]
//
// Two isolated browser contexts sign into the SAME emulator Google user (a fake
// account in the Auth emulator, never a real Google account), grade different
// words plus one shared word (each device a different skill, the second device
// holding a stale copy), refresh both, and check everything was kept.
// Grades go through the app's real saveGame() → saveToCloud() path, so the
// Firestore emulator also enforces the repo's firestore.rules on every write.
import { chromium } from '@playwright/test';

const BASE = process.argv[2] || 'http://127.0.0.1:5173';
const host = new URL(BASE).hostname;
if (!['127.0.0.1', 'localhost'].includes(host)) {
  throw new Error(`Refusing to run against non-local URL ${BASE}`);
}
const EMAIL = `tesa.${Date.now()}@example.test`;
const SHARED = '吃饭';
const ONLY_A = ['你们', '学生'];
const ONLY_B = ['睡觉', '汉字'];

const onboard = () => {
  if (localStorage.getItem('hanzi_onboarded')) return;
  localStorage.setItem('hanzi_onboarded', '1');
  localStorage.setItem('hanziSamurai_save_guest', JSON.stringify({
    version: 7, srsMap: {}, stats: { gamesPlayed: 0, timePlayed: 0 }, hskLevels: [1], timestamp: Date.now(),
  }));
};

const signIn = async (page, { create }) => {
  await page.goto(`${BASE}/app/`, { waitUntil: 'domcontentloaded' });
  const btn = page.getByRole('button', { name: /Sign in with Google/i }).first();
  await btn.waitFor({ timeout: 30_000 });
  const [pop] = await Promise.all([page.waitForEvent('popup'), btn.click()]);
  await pop.waitForLoadState('domcontentloaded');
  if (create) {
    await pop.getByText('Add new account').click();
    await pop.locator('#email-input').fill(EMAIL);
    await pop.locator('#display-name-input').fill('Tesa Test');
    await pop.getByRole('button', { name: 'Sign in with Google.com' }).click();
  } else {
    await pop.getByText(EMAIL).click();
  }
  return settle(page);
};

// Signed in and the sign-in cloud merge finished. MinimalApp ends that merge
// with a saveGame() push, and may reload the page once first (merge-reload), so
// wait until "signed in, a push completed, none in flight" has held on the SAME
// page load for 3s. Grading earlier would land in the cloud-load window, where
// saveGame deliberately skips the upload.
const probe = (page) => page.evaluate(async () => {
  const fb = await import('/src/firebase.js');
  const sl = await import('/src/utils/saveLoad.js');
  const uid = fb.auth.currentUser?.uid || null;
  const s = sl.getCloudSyncState();
  return { uid, scoped: !!uid && sl.getActiveSaveKey() === sl.getUserSaveKey(uid), ...s, loadId: (window.__loadId ||= Math.random()) };
}).catch(() => null); // navigation in progress
const settle = async (page, { since = 0 } = {}) => {
  const deadline = Date.now() + 60_000;
  let stable = null;
  while (Date.now() < deadline) {
    const p = await probe(page);
    const ok = p && p.scoped && p.inFlight === 0 && p.lastPushOk !== false && p.lastPushAt > since;
    if (!ok) stable = null;
    else if (!stable || stable.loadId !== p.loadId) stable = { loadId: p.loadId, at: Date.now() };
    else if (Date.now() - stable.at >= 3000) return p.uid;
    await page.waitForTimeout(400);
  }
  throw new Error('page never settled');
};

// Grade through the app's own save path (same module instance the UI uses).
const grade = async (page, grades) => {
  const before = (await probe(page)).lastPushAt;
  await page.evaluate(async (list) => {
  const sl = await import('/src/utils/saveLoad.js');
  const map = { ...(sl.readLocalSaveData()?.srsMap || {}) };
  for (const { id, skill, at } of list) {
    const quiet = { repetitions: 0, interval: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 };
    const tracks = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
    const prev = map[id] || Object.fromEntries(tracks.map((t) => [t, { ...quiet }]));
    map[id] = {
      ...prev,
      [skill]: { repetitions: 1, interval: 1, easeFactor: 2.5, nextReview: at + 86_400_000, lastSeen: at },
      lastSeen: Math.max(prev.lastSeen || 0, at),
      introduced: true,
      everCorrect: true,
    };
  }
  sl.saveGame(map, undefined, undefined);
  }, grades);
  await settle(page, { since: before });
};



const readLocal = (page) => page.evaluate(async () => {
  const sl = await import('/src/utils/saveLoad.js');
  return { srsMap: sl.readLocalSaveData()?.srsMap || {}, sync: sl.getCloudSyncState() };
});

const browser = await chromium.launch();
const ctxA = await browser.newContext();
const ctxB = await browser.newContext();
await ctxA.addInitScript(onboard);
await ctxB.addInitScript(onboard);
const A = await ctxA.newPage();
const B = await ctxB.newPage();

const uidA = await signIn(A, { create: true });
const uidB = await signIn(B, { create: false });
if (uidA !== uidB) throw new Error(`Different users: ${uidA} vs ${uidB}`);

const t0 = Date.now() - 60_000;
// Baseline: A studies the shared word; B refreshes so it holds that (soon stale) copy.
await grade(A, [{ id: SHARED, skill: 'recall', at: t0 }]);
await B.reload(); await settle(B);

// A: two own words + a NEWER recall grade on the shared word.
await grade(A, [...ONLY_A.map((id) => ({ id, skill: 'recall', at: t0 + 10_000 })),
  { id: SHARED, skill: 'recall', at: t0 + 20_000 }]);
// B (not refreshed, stale recall on the shared word): two other words + reading.
await grade(B, [...ONLY_B.map((id) => ({ id, skill: 'recall', at: t0 + 30_000 })),
  { id: SHARED, skill: 'reading', at: t0 + 40_000 }]);

// A brand-new third browser (empty storage) shows what the CLOUD holds, before
// A or B refresh — refreshing alone can hide a cloud clobber, because each
// device re-merges its own local copy on load.
const ctxC = await browser.newContext();
await ctxC.addInitScript(onboard);
const C = await ctxC.newPage();
await signIn(C, { create: false });
await A.reload(); await settle(A);
await B.reload(); await settle(B);
const results = { 'C (fresh, cloud view)': await readLocal(C), A: await readLocal(A), B: await readLocal(B) };
let ok = true;
for (const [name, { srsMap, sync }] of Object.entries(results)) {
  const missing = [...ONLY_A, ...ONLY_B, SHARED].filter((id) => !srsMap[id]);
  const shared = srsMap[SHARED] || {};
  const pass = !missing.length
    && shared.recall?.lastSeen === t0 + 20_000
    && shared.reading?.lastSeen === t0 + 40_000
    && sync.lastPushOk !== false;
  ok &&= pass;
  console.log(`${pass ? 'PASS' : 'FAIL'} browser ${name}: words=${Object.keys(srsMap).length}`
    + ` missing=[${missing}] shared.recall=${shared.recall?.lastSeen - t0}ms`
    + ` shared.reading=${shared.reading?.lastSeen - t0}ms lastPushOk=${sync.lastPushOk}`);
}
await browser.close();
console.log(ok ? 'RESULT: PASS — both browsers kept every grade' : 'RESULT: FAIL');
process.exit(ok ? 0 : 1);
