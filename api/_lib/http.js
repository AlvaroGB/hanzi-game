/* eslint-env node */
export function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export async function readJson(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const raw = await readRawBody(req);
  return raw ? JSON.parse(raw) : {};
}

export async function readRawBody(req) {
  if (req.rawBody) {
    return Buffer.isBuffer(req.rawBody) ? req.rawBody.toString('utf8') : String(req.rawBody);
  }

  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function assertMethod(req, res, method) {
  if (req.method !== method) {
    sendJson(res, 405, { error: `Method ${req.method} not allowed` });
    return false;
  }
  return true;
}

export function getBaseUrl(req) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const forwardedHost = req.headers['x-forwarded-host'];
  const host = forwardedHost || req.headers.host || process.env.APP_BASE_URL;

  if (!host) {
    throw new Error('Unable to determine app base URL');
  }

  if (host.startsWith('http://') || host.startsWith('https://')) return host;
  return `${forwardedProto || 'https'}://${host}`;
}
