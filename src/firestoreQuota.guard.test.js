/* global process */
// QUOTA / SAFETY GUARDS (run in CI via `npm test`). Static checks only — nothing
// here contacts Firebase. See AGENTS.md "Firestore quota".
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const root = process.cwd();
const read = (p) => readFileSync(join(root, p), 'utf8');
const walk = (dir, out = []) => {
  if (!existsSync(join(root, dir))) return out;
  for (const name of readdirSync(join(root, dir))) {
    const rel = join(dir, name);
    if (name === 'node_modules' || name.startsWith('.')) continue;
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out); else out.push(rel);
  }
  return out;
};
const FB_KEYS = [
  'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID',
];
const PROD_PROJECT = /hanzi-samurai/i;

describe('e2e / CI / tests never use the real Firebase project', () => {
  it('playwright.config.js builds the e2e bundle with every VITE_FIREBASE_* blanked', () => {
    const cfg = read('playwright.config.js');
    for (const key of FB_KEYS) expect(cfg, key).toMatch(new RegExp(`${key}:\\s*''`));
    expect(cfg).toMatch(/Refusing to run Playwright against non-local base URL/);
  });

  it('firebase-gate config uses fake keys only and specs abort non-local traffic', () => {
    const cfg = read('playwright.firebase-gate.config.js');
    expect(cfg).not.toMatch(PROD_PROJECT);
    expect(cfg).toMatch(/VITE_FIREBASE_PROJECT_ID:\s*'duomian-e2e-fake'/);
    expect(cfg).toMatch(/VITE_FIREBASE_API_KEY:\s*'e2e-fake/);
    for (const f of walk('e2e-firebase').filter((p) => /\.spec\./.test(p))) {
      expect(read(f), f).toMatch(/route\.abort\(\)/);
    }
  });

  it('vitest blanks Firebase env so unit tests can never init the real SDK', () => {
    const cfg = read('vitest.config.js');
    for (const key of FB_KEYS) expect(cfg, key).toMatch(new RegExp(`${key}:\\s*''`));
  });

  it('e2e specs/configs/CI never embed the prod project or key material', () => {
    const files = [
      ...walk('e2e'), ...walk('e2e-firebase'),
      'playwright.config.js', 'playwright.firebase-gate.config.js', '.github/workflows/ci.yml',
    ].filter((p) => /\.(js|mjs|jsx|ya?ml)$/.test(p));
    for (const f of files) {
      const text = read(f);
      expect(text, f).not.toMatch(PROD_PROJECT);
      expect(text, f).not.toMatch(/AIza[0-9A-Za-z_-]{30,}/);
      expect(text, f).not.toMatch(/secrets\.[A-Z_]*(FIREBASE|GOOGLE|SERVICE_ACCOUNT)/i);
      expect(text, f).not.toMatch(/GOOGLE_APPLICATION_CREDENTIALS|FIREBASE_SERVICE_ACCOUNT/);
    }
    const ci = read('.github/workflows/ci.yml');
    expect(ci).not.toMatch(/VITE_FIREBASE_/);
  });

  it('checked-in env files are fake/empty (guest) or demo- emulator projects', () => {
    const guest = read('.env.guest');
    for (const key of FB_KEYS) expect(guest).toMatch(new RegExp(`^${key}=\\s*$`, 'm'));
    expect(read('.env.emulator')).toMatch(/^VITE_FIREBASE_PROJECT_ID=demo-/m);
  });
});

describe('no unbounded / periodic Firestore scans', () => {
  it('only the reviewed sources can read whole saves or scan collections', () => {
    const allowed = new Set([
      'api/_lib/shardedSaves.js', 'api/account.js', 'api/classes/students.js', // server: clear/restore/teacher view
      'src/utils/saveSnapshots.js', // IndexedDB getAll (not Firestore)
    ]);
    const hits = [...walk('api'), ...walk('scripts'), ...walk('src')]
      .filter((p) => /\.(js|mjs|jsx)$/.test(p) && !/\.test\./.test(p))
      .filter((p) => /readStoredSave\(|shardRefsForSave\(|collectionGroup\(|listDocuments\(|\.getAll\(/.test(read(p)))
      .filter((p) => !allowed.has(p.split('\\').join('/')));
    expect(hits, 'new whole-save / collection-scan code needs owner review').toEqual([]);
  });

  it('the full client shard read is called only from the incremental loader', () => {
    const fb = read('src/firebase.js');
    expect(fb.match(/readAllShardDocs\(/g)).toHaveLength(1); // the single call site
    expect(fb).toMatch(/readAllShards:\s*\(\)\s*=>\s*readAllShardDocs\(saveRef\)/);
    expect(fb).not.toMatch(/setInterval|onSnapshot\(doc\(dbInstance,\s*'saves'/);
  });

  it('admin scripts and routines are bounded: no firebase-admin script outside the allowlist', () => {
    const allowed = new Set(['scripts/seed-dummy-students.js']);
    const offenders = walk('scripts')
      .filter((p) => /\.(js|mjs|cjs)$/.test(p) && !allowed.has(p))
      .filter((p) => /firebase-admin|firebaseAdmin|getFirestore\(/.test(read(p)));
    expect(offenders, 'Firestore scripts must read via the manifest/rev protocol and use .limit()').toEqual([]);
  });
});
