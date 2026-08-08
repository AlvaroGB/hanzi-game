/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { sendJson, assertMethod, readJson } from '../_lib/http.js';
import { adminDb } from '../_lib/firebaseAdmin.js';
import { readStoredSave } from '../_lib/shardedSaves.js';

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord } = await requireUser(req);
    const body = await readJson(req);
    const classId = body.classId;
    if (!classId) {
      return sendJson(res, 400, { error: 'Missing classId' });
    }

    const classRef = adminDb.collection('classes').doc(classId);
    const classSnap = await classRef.get();
    if (!classSnap.exists) {
      return sendJson(res, 404, { error: 'Class not found' });
    }
    const classData = classSnap.data();
    if (classData.ownerId !== userRecord.uid) {
      return sendJson(res, 403, { error: 'Forbidden' });
    }

    const membersSnap = await adminDb.collection('classMemberships')
      .where('classId', '==', classId)
      .get();

    const students = await Promise.all(membersSnap.docs.map(async (memberDoc) => {
      const member = memberDoc.data();
      const save = await readStoredSave(adminDb.collection('saves').doc(member.userId));
      return {
        uid: member.userId,
        displayName: member.displayName || 'Unknown',
        email: member.email || '',
        joinedAt: member.joinedAt || null,
        srsData: save?.srsMap || null,
      };
    }));

    sendJson(res, 200, { ok: true, students });
  } catch (error) {
    console.error('/api/classes/students failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Failed to load students' });
  }
}
