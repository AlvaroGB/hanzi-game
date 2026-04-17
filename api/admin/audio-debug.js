/* eslint-env node */
import crypto from 'node:crypto';
import { requireUser } from '../_lib/auth.js';
import { adminDb, FieldValue } from '../_lib/firebaseAdmin.js';
import { assertMethod, readJson, sendJson } from '../_lib/http.js';

const DEFAULT_ADMIN_EMAILS = ['alvaro.mieres@gmail.com'];
const ALLOWED_RECORDING_TYPES = new Set(['word', 'sentence']);

function getAdminEmails() {
  const raw = process.env.ADMIN_EMAILS || process.env.ACCESS_ADMIN_EMAILS || '';
  const parsed = raw
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return parsed.length > 0 ? parsed : DEFAULT_ADMIN_EMAILS;
}

function assertAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || !getAdminEmails().includes(normalized)) {
    const error = new Error('Admin access required');
    error.statusCode = 403;
    throw error;
  }
}

function normalizeString(value, maxLength = 400) {
  const normalized = String(value || '').trim();
  return normalized ? normalized.slice(0, maxLength) : '';
}

function buildSentenceKey(text) {
  return crypto.createHash('sha1').update(normalizeString(text, 2000)).digest('hex').slice(0, 16);
}

function normalizeAudioDebugPayload(body) {
  const recordingType = normalizeString(body.recordingType, 32);
  if (!ALLOWED_RECORDING_TYPES.has(recordingType)) {
    const error = new Error('Unsupported recording type');
    error.statusCode = 400;
    throw error;
  }

  const vocabIdRaw = body.vocabId;
  const vocabId = Number.isInteger(vocabIdRaw)
    ? vocabIdRaw
    : Number.isFinite(Number(vocabIdRaw)) ? Number(vocabIdRaw) : null;
  const hanzi = normalizeString(body.hanzi, 64);
  const pinyin = normalizeString(body.pinyin, 128);
  const english = normalizeString(body.english, 280);
  const sentenceText = recordingType === 'sentence' ? normalizeString(body.sentenceText, 500) : '';
  const uiLocation = normalizeString(body.uiLocation, 80);
  const sourceWordIdRaw = body.sourceWordId;
  const sourceWordId = Number.isInteger(sourceWordIdRaw)
    ? sourceWordIdRaw
    : Number.isFinite(Number(sourceWordIdRaw)) ? Number(sourceWordIdRaw) : null;

  if (recordingType === 'word' && !vocabId && !hanzi) {
    const error = new Error('Word flags require vocabId or hanzi');
    error.statusCode = 400;
    throw error;
  }
  if (recordingType === 'sentence' && !sentenceText) {
    const error = new Error('Sentence flags require sentence text');
    error.statusCode = 400;
    throw error;
  }

  const audioKey = recordingType === 'word'
    ? `word:${vocabId || hanzi}`
    : `sentence:${buildSentenceKey(sentenceText)}`;

  return {
    recordingType,
    audioKey,
    vocabId,
    hanzi,
    pinyin,
    english,
    sentenceText,
    uiLocation,
    sourceWordId,
  };
}

export default async function handler(req, res) {
  if (!assertMethod(req, res, 'POST')) return;

  try {
    const { userRecord } = await requireUser(req);
    assertAdminEmail(userRecord.email);

    const body = await readJson(req);
    if ((body.action || 'flag') !== 'flag') {
      return sendJson(res, 400, { error: 'Unsupported action' });
    }

    const payload = normalizeAudioDebugPayload(body);
    const ref = adminDb.collection('audioDebugQueue').doc(payload.audioKey.replace(/[^a-zA-Z0-9:_-]/g, '_'));
    const existing = await ref.get();
    const actor = userRecord.email || userRecord.uid;

    await ref.set({
      docType: 'audioDebugFlag',
      status: 'flagged',
      recordingType: payload.recordingType,
      audioKey: payload.audioKey,
      vocabId: payload.vocabId,
      hanzi: payload.hanzi || null,
      pinyin: payload.pinyin || null,
      english: payload.english || null,
      sentenceText: payload.sentenceText || null,
      uiLocation: payload.uiLocation || null,
      sourceWordId: payload.sourceWordId || null,
      lastFlaggedAt: FieldValue.serverTimestamp(),
      lastFlaggedBy: actor,
      flagCount: FieldValue.increment(1),
      flaggedBy: FieldValue.arrayUnion(actor),
      ...(existing.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    }, { merge: true });

    return sendJson(res, 200, {
      ok: true,
      queued: true,
      id: ref.id,
      audioKey: payload.audioKey,
    });
  } catch (error) {
    console.error('/api/admin/audio-debug failed:', error);
    return sendJson(res, error.statusCode || 500, { error: error.message || 'Audio debug flag failed' });
  }
}
