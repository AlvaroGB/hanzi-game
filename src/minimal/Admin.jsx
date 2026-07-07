import { useCallback, useEffect, useMemo, useState } from 'react';
import { postApi } from '../services/apiClient.js';
import { useViewport } from './useViewport.js';

// Owner-only admin dashboard. Reached from Settings ("Admin dashboard" row) and
// the command palette ("Admin dashboard" action) — both gated by isAdmin(user)
// in MinimalApp, which also decides whether this screen renders at all. The
// server re-checks admin on every /api/admin/access call, so the gating here is
// purely to keep the entry points and this view invisible to non-owners.
//
// Data contract (backend adds `action: 'list'` in parallel):
//   POST /api/admin/access { action: 'list' }
//     → { ok, users: [...], count, truncated }
//   Each user: { uid, email, displayName, role, accessTier, grantSource,
//                accessPlan, accessStatus, accessLabel, trialEndsAt,
//                lastActiveAt, createdAt }.
//   accessLabel is a ready-to-display string ("Pro", "Trial: 3 days left",
//   "Gift", "Free", "Billing issue"). Epoch-ms timestamps are numbers or null.

const GENERIC_ERROR = 'Something went wrong. Please try again.';

// Award a free Pro (gift) license, or revoke a gift back to free. Hardcoded
// individual/gift per the admin flow — the same shape the legacy MainMenu admin
// tool posts (normalizeAccessAssignment would resolve these unchanged).
const GRANT_PRO = { role: 'customer', accessTier: 'individual', grantSource: 'gift' };
const REVOKE_FREE = { role: 'customer', accessTier: 'free', grantSource: 'free' };

// Duration choices for a Pro grant. `months: null` = Forever (no expiry, the
// default); a positive integer sends `durationMonths` for a time-boxed grant.
const DURATION_OPTIONS = [
  { months: null, label: 'Forever' },
  { months: 1, label: '1 month' },
  { months: 3, label: '3 months' },
  { months: 6, label: '6 months' },
  { months: 12, label: '12 months' },
];

// Human label for a grant duration (null → "no expiry").
function durationLabel(months) {
  if (!months) return 'no expiry';
  return months === 1 ? '1 month' : `${months} months`;
}

// Tiny local relative-time formatter (no dependency). Epoch-ms → "3d ago".
function relativeTime(ts) {
  if (!ts || typeof ts !== 'number') return '—';
  const diff = Date.now() - ts;
  if (diff < 0) return 'just now';
  const s = Math.floor(diff / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

// Remaining-time label for a time-boxed grant. Epoch-ms in the future →
// "expires in 23d" / "expires in 4mo"; past or null → null (nothing to show —
// the backend has already resolved an expired grant back to Free).
function expiresLabel(ts) {
  if (!ts || typeof ts !== 'number') return null;
  const diff = ts - Date.now();
  if (diff <= 0) return null;
  const d = Math.ceil(diff / 86400000);
  if (d < 60) return `expires in ${d}d`;
  return `expires in ${Math.round(d / 30)}mo`;
}

// A row's license is "gift or paid" when a Grant Pro action would be redundant
// or would clobber a real billing entitlement — in both cases we hide Grant Pro.
function isGiftOrPaid(u) {
  if (u.grantSource === 'gift' || u.grantSource === 'billing') return true;
  const entitled = u.accessStatus === 'active' || u.accessStatus === 'trialing' || u.accessStatus === 'past_due';
  return entitled && u.accessTier && u.accessTier !== 'free';
}

// Map a user's license to a badge accent. Gift + Pro read as the primary tint;
// Teacher/Business get distinct hues; a billing problem warns; trials are
// success-tinted; plain free stays muted.
function badgeAccent(u) {
  if (u.accessStatus === 'past_due' || u.accessLabel === 'Billing issue') return 'var(--mn-warn)';
  if (u.grantSource === 'gift') return 'var(--mn-tint)';
  if (u.accessTier === 'teacher') return 'var(--mn-skill-reading)';
  if (u.accessTier === 'business') return 'var(--mn-skill-phonetics)';
  if (u.accessStatus === 'trialing') return 'var(--mn-success)';
  if (u.accessTier === 'individual' && (u.accessStatus === 'active' || u.accessStatus === 'past_due')) return 'var(--mn-tint)';
  return null; // free → muted (neutral pill)
}

function LicenseBadge({ user }) {
  const accent = badgeAccent(user);
  const label = user.accessLabel || 'Free';
  if (!accent) {
    return (
      <span className="mn-pill" style={{ height: 22, fontSize: 12, fontWeight: 600 }}>{label}</span>
    );
  }
  return (
    <span
      className="mn-pill"
      style={{
        height: 22, fontSize: 12, fontWeight: 600,
        background: `color-mix(in oklab, ${accent} 14%, transparent)`,
        color: accent,
      }}
    >
      {label}
    </span>
  );
}

export default function Admin({ user, onClose }) {
  const { isDesktop } = useViewport();

  // The signed-in owner's own email — used to suppress self-grant/revoke actions
  // on their own row (you don't gift or demote yourself here).
  const selfEmail = (user?.email || '').trim().toLowerCase();

  const [users, setUsers] = useState([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(k => k + 1), []);

  const [query, setQuery] = useState('');

  // Per-row request state, keyed by the user's email (the stable identifier).
  const [rowBusy, setRowBusy] = useState({});      // email → bool
  const [rowError, setRowError] = useState({});    // email → string

  // Top "Grant by email" box — covers awarding Pro to someone not yet signed in.
  const [grantEmail, setGrantEmail] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);
  const [grantError, setGrantError] = useState(null);
  const [grantNotice, setGrantNotice] = useState(null);
  // Selected grant duration in months; null = Forever (default). Shared by the
  // top box AND every per-row Grant Pro action so a row grant uses this choice.
  const [grantMonths, setGrantMonths] = useState(null);

  // ── Load the user list ─────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    postApi('/api/admin/access', { action: 'list' })
      .then(res => {
        if (cancelled) return;
        setUsers(Array.isArray(res.users) ? res.users : []);
        setTruncated(!!res.truncated);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
        setUsers([]);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  // ── Client-side search (substring, case-insensitive) ───────────────────────
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u =>
      (u.email || '').toLowerCase().includes(q)
      || (u.displayName || '').toLowerCase().includes(q)
    );
  }, [users, query]);

  // ── Header summary counts (from the full list, not the filtered view) ──────
  const counts = useMemo(() => {
    let free = 0, pro = 0, teacher = 0;
    for (const u of users) {
      if (u.accessTier === 'teacher' || u.accessTier === 'business') teacher += 1;
      else if (isGiftOrPaid(u)) pro += 1;
      else free += 1;
    }
    return { total: users.length, free, pro, teacher };
  }, [users]);

  // ── Assign / revoke a license for an existing row ──────────────────────────
  const runRowAction = async (target, assignment) => {
    const email = target.email;
    if (!email) return;
    setRowBusy(prev => ({ ...prev, [email]: true }));
    setRowError(prev => ({ ...prev, [email]: null }));
    try {
      const res = await postApi('/api/admin/access', { action: 'assign', email, ...assignment });
      const updated = res.target;
      if (updated && updated.email) {
        // Merge the server's authoritative row back in (matched by email).
        setUsers(prev => prev.map(u => (u.email === email ? { ...u, ...updated } : u)));
      } else {
        reload();
      }
    } catch (e) {
      setRowError(prev => ({ ...prev, [email]: e?.message || GENERIC_ERROR }));
    } finally {
      setRowBusy(prev => ({ ...prev, [email]: false }));
    }
  };

  // ── Grant Pro by email (may target someone not yet signed in → pending) ────
  const handleGrantByEmail = async () => {
    const email = grantEmail.trim();
    if (!email || grantBusy) {
      if (!email) setGrantError('Enter an email address first.');
      return;
    }
    setGrantBusy(true);
    setGrantError(null);
    setGrantNotice(null);
    try {
      const res = await postApi('/api/admin/access', { action: 'assign', email, ...GRANT_PRO, durationMonths: grantMonths });
      const forWindow = grantMonths ? ` for ${durationLabel(grantMonths)}` : ' (no expiry)';
      setGrantNotice(res.pending
        ? `Pro saved for that email${forWindow}. It applies on their first login.`
        : `Pro granted${forWindow}.`);
      setGrantEmail('');
      // Pull the list back in so a now-granted existing user reflects the change.
      reload();
    } catch (e) {
      setGrantError(e?.message || GENERIC_ERROR);
    } finally {
      setGrantBusy(false);
    }
  };

  return (
    <div style={{ paddingBottom: isDesktop ? 0 : 24 }}>
      {/* Header: title + back-to-home + summary */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
        <button
          onClick={onClose}
          aria-label="Back to home"
          className="mn-pill mn-pressable"
          style={{ background: 'var(--mn-surface-2)', height: 32, paddingLeft: 8 }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back
        </button>
        <div className="mn-title-1" style={{ flex: 1 }}>Admin</div>
      </div>
      <div className="mn-caption" style={{ marginBottom: 20 }}>
        Manage user licenses. {counts.total} user{counts.total === 1 ? '' : 's'}
        {truncated && ' · showing first 1000'}
      </div>

      {/* Summary counts */}
      {!loading && !loadError && users.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
          <SummaryTile label="Free" value={counts.free} />
          <SummaryTile label="Pro + Gift" value={counts.pro} accent="var(--mn-tint)" />
          <SummaryTile label="Teacher" value={counts.teacher} accent="var(--mn-skill-reading)" />
        </div>
      )}

      {/* Grant by email — award Pro even to someone who hasn't signed in yet */}
      <div className="mn-card" style={{ padding: isDesktop ? 18 : 16, marginBottom: 20 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 10 }}>Grant Pro by email</div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            value={grantEmail}
            onChange={e => setGrantEmail(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleGrantByEmail(); }}
            placeholder="name@example.com"
            type="email"
            autoComplete="off"
            aria-label="Email to grant Pro"
            style={{
              flex: 1, minWidth: 180, height: 40, padding: '0 12px',
              fontSize: 15, borderRadius: 10,
              background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
            }}
          />
          <select
            value={grantMonths == null ? '' : String(grantMonths)}
            onChange={e => setGrantMonths(e.target.value === '' ? null : Number(e.target.value))}
            aria-label="Grant duration"
            style={{
              height: 40, padding: '0 10px', fontSize: 15, borderRadius: 10,
              color: 'var(--mn-text)',
              background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
            }}
          >
            {DURATION_OPTIONS.map(o => (
              <option key={o.label} value={o.months == null ? '' : String(o.months)}>{o.label}</option>
            ))}
          </select>
          <button
            onClick={handleGrantByEmail}
            disabled={grantBusy || !grantEmail.trim()}
            className="mn-pill mn-pressable"
            style={{
              height: 40, padding: '0 16px', fontWeight: 600,
              background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
              color: 'var(--mn-tint)',
              opacity: grantBusy || !grantEmail.trim() ? 0.55 : 1,
            }}
          >
            {grantBusy ? 'Granting…' : 'Grant Pro'}
          </button>
        </div>
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)', marginTop: 8 }}>
          {grantMonths
            ? `Grants expire after ${durationLabel(grantMonths)}. Row “Grant Pro” buttons use this duration too.`
            : 'Grants never expire. Row “Grant Pro” buttons use this duration too.'}
        </div>
        {grantNotice && (
          <div className="mn-caption" style={{ color: 'var(--mn-success)', marginTop: 10 }}>{grantNotice}</div>
        )}
        {grantError && (
          <div className="mn-caption" style={{ color: 'var(--mn-danger)', marginTop: 10 }}>{grantError}</div>
        )}
      </div>

      {/* Search */}
      <div className="mn-search" style={{ marginBottom: 16 }}>
        <svg width="16" height="16" viewBox="0 0 14 14" fill="none" style={{ color: 'var(--mn-text-3)', flexShrink: 0 }} aria-hidden="true">
          <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
          <path d="M9.5 9.5L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search by name or email"
          aria-label="Search users"
          style={{ flex: 1 }}
        />
      </div>

      {/* Body: loading / error / empty / table|cards */}
      {loading ? (
        <div className="mn-card" style={{ padding: 32, textAlign: 'center' }}>
          <div className="mn-caption">Loading users…</div>
        </div>
      ) : loadError ? (
        <div className="mn-card" style={{ padding: '32px 24px', textAlign: 'center' }}>
          <div className="mn-callout" style={{ marginBottom: 10 }}>{GENERIC_ERROR}</div>
          <button onClick={reload} className="mn-pill mn-pressable" style={{ background: 'var(--mn-surface-2)', height: 32 }}>
            Try again
          </button>
        </div>
      ) : users.length === 0 ? (
        <div className="mn-card" style={{ padding: '40px 24px', textAlign: 'center' }}>
          <div className="mn-title-3" style={{ marginBottom: 6 }}>No users yet</div>
          <div className="mn-caption">Users appear here once accounts exist.</div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="mn-card" style={{ padding: '32px 24px', textAlign: 'center' }}>
          <div className="mn-caption">No users match &ldquo;{query.trim()}&rdquo;.</div>
        </div>
      ) : isDesktop ? (
        <UsersTable
          users={filtered}
          selfEmail={selfEmail}
          rowBusy={rowBusy}
          rowError={rowError}
          onGrant={u => runRowAction(u, { ...GRANT_PRO, durationMonths: grantMonths })}
          onRevoke={u => runRowAction(u, REVOKE_FREE)}
        />
      ) : (
        <UsersCards
          users={filtered}
          selfEmail={selfEmail}
          rowBusy={rowBusy}
          rowError={rowError}
          onGrant={u => runRowAction(u, { ...GRANT_PRO, durationMonths: grantMonths })}
          onRevoke={u => runRowAction(u, REVOKE_FREE)}
        />
      )}
    </div>
  );
}

// ── Header summary tile ──────────────────────────────────────────────────────
function SummaryTile({ label, value, accent }) {
  return (
    <div className="mn-card" style={{ padding: '12px 16px', minWidth: 96 }}>
      <div className="mn-mono" style={{ fontSize: 22, fontWeight: 700, color: accent || 'var(--mn-text)' }}>
        {value}
      </div>
      <div className="mn-caption" style={{ marginTop: 2 }}>{label}</div>
    </div>
  );
}

// ── Per-row action controls (shared by table + cards) ────────────────────────
function RowActions({ user, isSelf, busy, error, onGrant, onRevoke }) {
  const showGrant = !isSelf && !isGiftOrPaid(user);
  const showRevoke = !isSelf && user.grantSource === 'gift';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        {showGrant && (
          <button
            onClick={onGrant}
            disabled={busy}
            className="mn-pill mn-pressable"
            style={{
              height: 30, padding: '0 12px', fontWeight: 600,
              background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)',
              color: 'var(--mn-tint)',
              opacity: busy ? 0.55 : 1,
            }}
          >
            {busy ? <Spinner /> : 'Grant Pro'}
          </button>
        )}
        {showRevoke && (
          <button
            onClick={onRevoke}
            disabled={busy}
            className="mn-pill mn-pressable"
            style={{
              height: 30, padding: '0 12px', fontWeight: 600,
              background: 'color-mix(in oklab, var(--mn-danger) 12%, transparent)',
              color: 'var(--mn-danger)',
              opacity: busy ? 0.55 : 1,
            }}
          >
            {busy ? <Spinner tone="var(--mn-danger)" /> : 'Revoke'}
          </button>
        )}
        {!showGrant && !showRevoke && (
          <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>—</span>
        )}
      </div>
      {error && (
        <span className="mn-caption" style={{ color: 'var(--mn-danger)', textAlign: 'right', maxWidth: 200 }}>{error}</span>
      )}
    </div>
  );
}

function Spinner({ tone = 'var(--mn-tint)' }) {
  return (
    <span
      aria-label="Working"
      style={{
        display: 'inline-block', width: 13, height: 13,
        border: `2px solid color-mix(in oklab, ${tone} 30%, transparent)`,
        borderTopColor: tone, borderRadius: '50%',
        animation: 'mn-spin 700ms linear infinite',
      }}
    />
  );
}

// ── Desktop table ────────────────────────────────────────────────────────────
function UsersTable({ users, selfEmail, rowBusy, rowError, onGrant, onRevoke }) {
  return (
    <div className="mn-card" style={{ padding: '6px 4px', overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, minWidth: 640 }}>
        <thead>
          <tr>
            {['User', 'License', 'Status', 'Source', 'Last active', ''].map((h, i) => (
              <th key={h || `sp${i}`} style={{
                textAlign: i === 5 ? 'right' : 'left', padding: '10px 16px',
                fontSize: 12, fontWeight: 600, color: 'var(--mn-text-3)', whiteSpace: 'nowrap',
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {users.map(u => (
            <tr key={u.email || u.uid} style={{ borderTop: '0.5px solid var(--mn-divider)' }}>
              <td style={{ padding: '12px 16px', minWidth: 200 }}>
                <div style={{ fontWeight: 500 }}>{u.displayName || '—'}</div>
                {u.email && <div className="mn-caption" style={{ marginTop: 2 }}>{u.email}</div>}
              </td>
              <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                <LicenseBadge user={u} />
                {expiresLabel(u.accessExpiresAt) && (
                  <div className="mn-caption" style={{ color: 'var(--mn-text-3)', marginTop: 3 }}>
                    {expiresLabel(u.accessExpiresAt)}
                  </div>
                )}
              </td>
              <td style={{ padding: '12px 16px', color: 'var(--mn-text-2)', fontSize: 13, whiteSpace: 'nowrap' }}>
                {u.accessStatus || '—'}
              </td>
              <td style={{ padding: '12px 16px', color: 'var(--mn-text-2)', fontSize: 13, whiteSpace: 'nowrap' }}>
                {u.grantSource || '—'}
              </td>
              <td style={{ padding: '12px 16px', color: 'var(--mn-text-2)', fontSize: 13, whiteSpace: 'nowrap' }}>
                {relativeTime(u.lastActiveAt)}
              </td>
              <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                <RowActions
                  user={u}
                  isSelf={!!selfEmail && (u.email || '').toLowerCase() === selfEmail}
                  busy={!!rowBusy[u.email]}
                  error={rowError[u.email]}
                  onGrant={() => onGrant(u)}
                  onRevoke={() => onRevoke(u)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Mobile stacked cards ─────────────────────────────────────────────────────
function UsersCards({ users, selfEmail, rowBusy, rowError, onGrant, onRevoke }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {users.map(u => (
        <div key={u.email || u.uid} className="mn-card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 16, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {u.displayName || '—'}
              </div>
              {u.email && (
                <div className="mn-caption" style={{ marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {u.email}
                </div>
              )}
            </div>
            <LicenseBadge user={u} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{u.accessStatus || '—'}</span>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>·</span>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{u.grantSource || '—'}</span>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>·</span>
            <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{relativeTime(u.lastActiveAt)}</span>
            {expiresLabel(u.accessExpiresAt) && (
              <>
                <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>·</span>
                <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{expiresLabel(u.accessExpiresAt)}</span>
              </>
            )}
          </div>
          <div style={{ marginTop: 14 }}>
            <RowActions
              user={u}
              isSelf={!!selfEmail && (u.email || '').toLowerCase() === selfEmail}
              busy={!!rowBusy[u.email]}
              error={rowError[u.email]}
              onGrant={() => onGrant(u)}
              onRevoke={() => onRevoke(u)}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
