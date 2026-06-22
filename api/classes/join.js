/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { claimOrganizationSeat, ensureUserProfileServer } from '../_lib/access.js';
import { sendJson, assertMethod, readJson } from '../_lib/http.js';
import { adminDb } from '../_lib/firebaseAdmin.js';

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord, userProfile } = await requireUser(req);
    const body = await readJson(req);
    const normalizedCode = String(body.code || '').trim().toUpperCase();
    if (!normalizedCode || normalizedCode.length !== 6) {
      return sendJson(res, 400, { error: 'invalid_code' });
    }

    await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage: userProfile?.preferredLanguage || 'en',
    });

    const classSnap = await adminDb.collection('classes')
      .where('joinCode', '==', normalizedCode)
      .limit(1)
      .get();

    if (classSnap.empty) {
      return sendJson(res, 404, { error: 'not_found' });
    }

    const classDoc = classSnap.docs[0];
    const classData = classDoc.data();

    const membershipRef = adminDb.collection('classMemberships').doc(`${classDoc.id}_${userRecord.uid}`);
    const membershipSnap = await membershipRef.get();
    if (membershipSnap.exists) {
      return sendJson(res, 200, {
        ok: true,
        classId: classDoc.id,
        className: classData.name || 'Class',
        hskLevel: classData.hskLevel ?? null,
        alreadyEnrolled: true,
      });
    }

    if (classData.organizationId) {
      await claimOrganizationSeat({
        organizationId: classData.organizationId,
        userId: userRecord.uid,
      });
    }

    await membershipRef.set({
      classId: classDoc.id,
      organizationId: classData.organizationId || null,
      userId: userRecord.uid,
      displayName: userRecord.displayName || null,
      email: userRecord.email || '',
      joinedAt: Date.now(),
    }, { merge: true });

    await adminDb.collection('users').doc(userRecord.uid).set({
      role: 'student',
      organizationId: classData.organizationId || null,
    }, { merge: true });

    sendJson(res, 200, {
      ok: true,
      classId: classDoc.id,
      className: classData.name || 'Class',
      hskLevel: classData.hskLevel ?? null,
    });
  } catch (error) {
    console.error('/api/classes/join failed:', error);
    const statusCode = error.code === 'seat_limit_reached' ? 409 : (error.statusCode || 500);
    const code = error.code === 'seat_limit_reached' ? 'seat_limit_reached' : undefined;
    sendJson(res, statusCode, { error: code || error.message || 'Class join failed' });
  }
}
