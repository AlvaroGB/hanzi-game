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

/**
 * Plain transactional email (no Brevo template). Used for owner notifications
 * such as in-app feedback. Silent no-op when Brevo is unconfigured.
 *
 * @param {{ to: string|string[], subject: string, text?: string, html?: string, replyTo?: string, tags?: string[] }} opts
 */
export async function sendRawEmail({
  to,
  subject,
  text = '',
  html = '',
  replyTo = null,
  tags = [],
  senderName = 'Hanzi Samurai',
} = {}) {
  if (!hasBrevoConfig() || !to || !subject) return null;
  const recipients = (Array.isArray(to) ? to : [to])
    .map((email) => (typeof email === 'string' ? { email } : email))
    .filter((r) => r?.email);
  if (recipients.length === 0) return null;

  const body = {
    sender: {
      name: senderName,
      email: process.env.BREVO_SENDER_EMAIL || process.env.FEEDBACK_FROM_EMAIL || 'noreply@alvaroga.com',
    },
    to: recipients,
    subject: String(subject).slice(0, 200),
    tags,
  };
  if (text) body.textContent = String(text).slice(0, 20000);
  if (html) body.htmlContent = String(html).slice(0, 40000);
  if (!body.textContent && !body.htmlContent) body.textContent = '(empty)';
  if (replyTo) body.replyTo = typeof replyTo === 'string' ? { email: replyTo } : replyTo;

  return brevoFetch('/smtp/email', { body });
}
