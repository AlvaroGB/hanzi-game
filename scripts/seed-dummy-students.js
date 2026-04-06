/**
 * Seed script: populate Firestore with demo class + students for TeacherDashboard dev.
 *
 * Prerequisites:
 *   npm install firebase-admin --save-dev
 *   export GOOGLE_APPLICATION_CREDENTIALS=/path/to/serviceAccountKey.json
 *   OR set FIREBASE_PROJECT_ID + FIREBASE_PRIVATE_KEY + FIREBASE_CLIENT_EMAIL env vars.
 *
 * Run:
 *   node scripts/seed-dummy-students.js
 *
 * What it creates:
 *   - 3 dummy users in `users` collection (role: 'student')
 *   - 1 class in `classes` collection (owned by alvaro.mieres@gmail.com)
 *   - 3 `classMemberships` linking dummy students to the class
 *   - Realistic srsData for ~30 words per student
 */

import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

// ── Firebase Admin init ──────────────────────────────────────────────────────
function initAdmin() {
  if (getApps().length > 0) return;

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credPath) {
    initializeApp({ credential: cert(credPath) });
    return;
  }

  // Try env vars (useful in CI / Vercel env)
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n');
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;

  if (projectId && privateKey && clientEmail) {
    initializeApp({ credential: cert({ projectId, privateKey, clientEmail }) });
    return;
  }

  console.error('❌ No Firebase credentials found.');
  console.error('   Set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID / FIREBASE_PRIVATE_KEY / FIREBASE_CLIENT_EMAIL');
  process.exit(1);
}

initAdmin();
const db = getFirestore();

// ── Dummy student definitions ────────────────────────────────────────────────
const DUMMY_USERS = [
  {
    uid: 'seed-student-001',
    displayName: 'Li Wei',
    email: 'liwei@demo.example',
    role: 'student',
    profile: 'learning',   // 8 strong words, rest learning
  },
  {
    uid: 'seed-student-002',
    displayName: 'Maria Santos',
    email: 'maria@demo.example',
    role: 'student',
    profile: 'good',       // mostly good, some strong
  },
  {
    uid: 'seed-student-003',
    displayName: 'James Park',
    email: 'james@demo.example',
    role: 'student',
    profile: 'new',        // just started
  },
];

// 30 common HSK-1 words to seed with
const SEED_WORDS = [
  '你好', '谢谢', '对不起', '没关系', '再见',
  '我', '你', '他', '她', '们',
  '是', '不是', '有', '没有', '在',
  '去', '来', '吃', '喝', '看',
  '大', '小', '好', '多', '少',
  '今天', '明天', '昨天', '现在', '时候',
];

const SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];

function makeSkillCard(interval, reps, ease, daysAgo) {
  const now = Date.now();
  const day = 86400000;
  return {
    interval,
    repetitions: reps,
    easeFactor: ease,
    nextReview: now + interval * day,
    lastSeen: now - daysAgo * day,
  };
}

function makeSrsEntry(profile, wordIndex) {
  const now = Date.now();
  const day = 86400000;

  let cardsBySkill = {};

  if (profile === 'new') {
    // Just started: 1-3 reps, low interval
    SKILLS.forEach(sk => {
      if (sk === 'writing' || sk === 'production') {
        // New students rarely train these
        if (Math.random() > 0.3) return;
      }
      cardsBySkill[sk] = makeSkillCard(
        Math.floor(Math.random() * 3) + 1,
        Math.floor(Math.random() * 2) + 1,
        2.0 + Math.random() * 0.3,
        Math.floor(Math.random() * 5) + 1,
      );
    });
  } else if (profile === 'learning') {
    // Mix of new and learning
    const strong = wordIndex < 8;
    SKILLS.forEach(sk => {
      if (sk === 'writing' && !strong) return;
      cardsBySkill[sk] = strong
        ? makeSkillCard(
            Math.floor(Math.random() * 20) + 10,
            Math.floor(Math.random() * 3) + 3,
            2.3 + Math.random() * 0.4,
            Math.floor(Math.random() * 10) + 5,
          )
        : makeSkillCard(
            Math.floor(Math.random() * 4) + 2,
            Math.floor(Math.random() * 2) + 1,
            1.9 + Math.random() * 0.4,
            Math.floor(Math.random() * 3) + 1,
          );
    });
  } else if (profile === 'good') {
    // Most words well-learned
    const strong = wordIndex < 20;
    SKILLS.forEach(sk => {
      cardsBySkill[sk] = strong
        ? makeSkillCard(
            Math.floor(Math.random() * 60) + 14,
            Math.floor(Math.random() * 4) + 4,
            2.5 + Math.random() * 0.5,
            Math.floor(Math.random() * 20) + 10,
          )
        : makeSkillCard(
            Math.floor(Math.random() * 8) + 3,
            Math.floor(Math.random() * 2) + 2,
            2.1 + Math.random() * 0.3,
            Math.floor(Math.random() * 5) + 2,
          );
    });
  }

  const lastSeen = Math.max(...Object.values(cardsBySkill).map(c => c.lastSeen || 0), now - 30 * day);

  return {
    ...cardsBySkill,
    context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
    speed: Object.fromEntries(SKILLS.map(sk => [sk, null])),
    confusedWith: {},
    lastSeen,
  };
}

function buildSrsData(profile) {
  const wordsToSeed = profile === 'new' ? 10 : profile === 'learning' ? 22 : 30;
  const srsData = {};
  for (let i = 0; i < wordsToSeed; i++) {
    srsData[SEED_WORDS[i]] = makeSrsEntry(profile, i);
  }
  return srsData;
}

// ── Seed logic ───────────────────────────────────────────────────────────────
async function seed() {
  console.log('🌱 Seeding dummy students...\n');

  // 1. Look up or find teacher UID by email
  const TEACHER_EMAIL = 'alvaro.mieres@gmail.com';
  let teacherUid = null;
  try {
    const auth = getAuth();
    const userRecord = await auth.getUserByEmail(TEACHER_EMAIL);
    teacherUid = userRecord.uid;
    console.log(`✓ Teacher found: ${TEACHER_EMAIL} (${teacherUid})`);
  } catch {
    console.warn(`⚠ Teacher ${TEACHER_EMAIL} not found in Auth — using placeholder UID.`);
    teacherUid = 'teacher-alvaro-placeholder';
  }

  // 2. Create class
  const classRef = db.collection('classes').doc('demo-class-001');
  await classRef.set({
    ownerUid: teacherUid,
    name: 'Demo Class',
    joinCode: 'DEMO01',
    hskLevel: 1,
    createdAt: Timestamp.now(),
  }, { merge: true });
  console.log('✓ Class created: Demo Class (DEMO01)');

  // 3. Create dummy student users + memberships
  for (const student of DUMMY_USERS) {
    // User doc
    const srsData = buildSrsData(student.profile);
    await db.collection('users').doc(student.uid).set({
      uid: student.uid,
      displayName: student.displayName,
      email: student.email,
      role: student.role,
      srsData,
      createdAt: Timestamp.now(),
    }, { merge: true });
    console.log(`✓ User created: ${student.displayName} (${student.uid}) — ${Object.keys(srsData).length} words`);

    // Membership
    const membershipId = `demo-class-001_${student.uid}`;
    await db.collection('classMemberships').doc(membershipId).set({
      classId: 'demo-class-001',
      userId: student.uid,
      joinedAt: Timestamp.now(),
    }, { merge: true });
    console.log(`  └─ Membership created for ${student.displayName}`);
  }

  console.log('\n✅ Seed complete!');
  console.log('   Join code: DEMO01');
  console.log('   Teacher email:', TEACHER_EMAIL);
  console.log('   Students:', DUMMY_USERS.map(s => s.displayName).join(', '));
}

seed().catch(err => {
  console.error('Seed failed:', err);
  process.exit(1);
});
