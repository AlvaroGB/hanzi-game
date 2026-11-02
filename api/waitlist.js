/* eslint-env node */
// POST /api/waitlist — the only API left open while the app is closed.
// Create-only write to Firestore `waitlist` via the Admin SDK (no reads, no echo).
import { createWaitlistHandler } from './_lib/waitlist.js';

export default createWaitlistHandler(async () => {
  // Lazy import: invalid requests never load firebase-admin.
  const { adminDb, FieldValue } = await import('./_lib/firebaseAdmin.js');
  return { add: (doc) => adminDb.collection('waitlist').add({ ...doc, createdAt: FieldValue.serverTimestamp() }) };
});
