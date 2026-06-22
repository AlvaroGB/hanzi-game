// Client-side admin allow-list — a simple mirror of the server's canonical list
// in api/_lib/access.js (isAdminEmail). Kept tiny on purpose: the server is the
// real gate (every admin endpoint re-checks); this only decides whether to even
// SHOW the admin-only entry points (Teacher mode in the palette + Settings).
//
// One source of truth on the client: MinimalApp's owner bypass and these entry
// points both go through isAdmin(), so the owner email lives in exactly one place.

const ADMIN_EMAILS = ['alvaro.mieres@gmail.com'];

export function isAdmin(user) {
  const email = (user?.email || '').trim().toLowerCase();
  if (!email) return false;
  return ADMIN_EMAILS.includes(email);
}
