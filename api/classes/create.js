/* eslint-env node */
import { requireUser } from '../_lib/auth.js';
import { ensureUserProfileServer, ensureOrganizationForTeacher, isAdminEmail } from '../_lib/access.js';
import { sendJson, assertMethod, readJson } from '../_lib/http.js';
import { hasTeacherAccess } from '../../src/utils/access.js';
import { adminDb } from '../_lib/firebaseAdmin.js';

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord, userProfile } = await requireUser(req);
    const body = await readJson(req);
    const { profile } = await ensureUserProfileServer({
      uid: userRecord.uid,
      email: userRecord.email || null,
      displayName: userRecord.displayName || null,
      preferredLanguage: userProfile?.preferredLanguage || 'en',
    });

    // Admin (owner) accounts bypass the teacher-tier / role gate so they can use
    // the classes feature without holding a paid teacher subscription. The org is
    // still created normally below, so admin-created classes are well-formed.
    const isAdmin = isAdminEmail(userRecord.email);
    if (!isAdmin && (!hasTeacherAccess(profile) || profile.role !== 'teacher')) {
      return sendJson(res, 403, { error: 'Teacher access required' });
    }

    const organization = await ensureOrganizationForTeacher({
      ownerUid: userRecord.uid,
      profile,
      name: `${profile.displayName || 'Teacher'} Studio`,
    });

    const classRef = adminDb.collection('classes').doc();
    const classDoc = {
      ownerId: userRecord.uid,
      organizationId: organization.id,
      name: String(body.name || 'My Class').trim() || 'My Class',
      joinCode: generateJoinCode(),
      hskLevel: body.hskLevel == null ? null : Number(body.hskLevel) || null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await classRef.set(classDoc);
    sendJson(res, 200, {
      ok: true,
      classId: classRef.id,
      className: classDoc.name,
      joinCode: classDoc.joinCode,
      hskLevel: classDoc.hskLevel,
      organizationId: organization.id,
    });
  } catch (error) {
    console.error('/api/classes/create failed:', error);
    sendJson(res, error.statusCode || 500, { error: error.message || 'Class creation failed' });
  }
}
