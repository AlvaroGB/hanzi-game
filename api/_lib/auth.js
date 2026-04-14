/* eslint-env node */
import { adminAuth, adminDb } from './firebaseAdmin.js';

export async function requireUser(req) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : null;

  if (!token) {
    const error = new Error('Missing bearer token');
    error.statusCode = 401;
    throw error;
  }

  const decoded = await adminAuth.verifyIdToken(token);
  const userRecord = await adminAuth.getUser(decoded.uid);
  const userSnap = await adminDb.collection('users').doc(decoded.uid).get();

  return {
    decoded,
    userRecord,
    userProfile: userSnap.exists ? userSnap.data() : null,
    userRef: adminDb.collection('users').doc(decoded.uid),
  };
}
