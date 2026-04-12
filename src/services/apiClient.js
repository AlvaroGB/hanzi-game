import { auth } from '../firebase.js';

async function buildHeaders() {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (auth.currentUser) {
    const token = await auth.currentUser.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }

  return headers;
}

export async function postApi(path, body = {}) {
  const response = await fetch(path, {
    method: 'POST',
    headers: await buildHeaders(),
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error || 'Request failed');
    error.status = response.status;
    error.payload = payload;
    throw error;
  }
  return payload;
}
