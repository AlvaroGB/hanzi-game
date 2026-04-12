/* eslint-env node */
const BREVO_BASE_URL = 'https://api.brevo.com/v3';

function hasBrevoConfig() {
  return Boolean(process.env.BREVO_API_KEY);
}

async function brevoFetch(path, options = {}) {
  if (!hasBrevoConfig()) {
    throw new Error('Missing BREVO_API_KEY');
  }

  const response = await fetch(`${BREVO_BASE_URL}${path}`, {
    method: options.method || 'POST',
    headers: {
      'Content-Type': 'application/json',
      'api-key': process.env.BREVO_API_KEY,
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Brevo request failed (${response.status}): ${text}`);
  }

  if (response.status === 204) return null;
  return response.json().catch(() => ({}));
}

export function brevoEnabled() {
  return hasBrevoConfig();
}

export async function upsertBrevoContact({
  email,
  attributes = {},
  listIds = [],
  emailBlacklisted,
  smsBlacklisted,
}) {
  if (!hasBrevoConfig() || !email) return null;

  return brevoFetch('/contacts', {
    body: {
      email,
      attributes,
      listIds,
      emailBlacklisted,
      smsBlacklisted,
      updateEnabled: true,
    },
  });
}

export async function createDoubleOptInContact({
  email,
  attributes = {},
  includeListIds = [],
  templateId,
  redirectionUrl,
}) {
  if (!hasBrevoConfig() || !email || !templateId || includeListIds.length === 0 || !redirectionUrl) return null;

  return brevoFetch('/contacts/doubleOptinConfirmation', {
    body: {
      email,
      attributes,
      includeListIds,
      templateId,
      redirectionUrl,
    },
  });
}

export async function sendTransactionalTemplate({
  to,
  templateId,
  params = {},
  tags = [],
}) {
  if (!hasBrevoConfig() || !templateId || !to?.email) return null;

  return brevoFetch('/smtp/email', {
    body: {
      to: [to],
      templateId,
      params,
      tags,
    },
  });
}
