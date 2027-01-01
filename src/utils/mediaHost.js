// Single source of truth for where large media (public/audio, public/tales) is
// served from. Vercel Hobby has a 10 GB Deployment Storage cap, so on Vercel
// builds dist/audio + dist/tales are stripped (vite.config.js) and the app loads
// them from jsDelivr over the public GitHub repo, pinned to a commit SHA.
//
// When clips/images change: push a commit containing them, then set MEDIA_SHA to
// that commit. `npm run check:deploy-size` fails if the pin is stale.

export const MEDIA_SHA = '4d04bdb004e176f603c910f8695cce28ab24838a';
export const MEDIA_BASE_PRIMARY = `https://cdn.jsdelivr.net/gh/AlvaroGB/hanzi-game@${MEDIA_SHA}/public`;
export const MEDIA_BASE_FALLBACK = `https://raw.githubusercontent.com/AlvaroGB/hanzi-game/${MEDIA_SHA}/public`;

// Set by vite.config.js (`define`): true when the build strips media from dist
// (VERCEL / STRIP_DEPLOY_MEDIA=1) or VITE_REMOTE_MEDIA=1 is set. Never true in
// vitest, local dev, or a plain local/CI build.
/* global __REMOTE_MEDIA__ */
const REMOTE = typeof __REMOTE_MEDIA__ !== 'undefined' && !!__REMOTE_MEDIA__;

export function isRemoteMedia() { return REMOTE; }

function isAppMediaPath(p) {
  return typeof p === 'string' && (p.startsWith('/audio/') || p.startsWith('/tales/'));
}

// `remote` is injectable for tests; defaults to the build-time decision.
export function mediaUrl(p, remote = REMOTE) {
  return remote && isAppMediaPath(p) ? MEDIA_BASE_PRIMARY + p : p;
}

// Fallback-host URL for an app path, or null when not applicable.
export function mediaFallbackUrl(p, remote = REMOTE) {
  return remote && isAppMediaPath(p) ? MEDIA_BASE_FALLBACK + p : null;
}

// fetch() that retries once on the fallback host (network error or non-OK).
export async function mediaFetch(p, init, remote = REMOTE, fetchImpl) {
  const f = fetchImpl || ((...a) => fetch(...a));
  const fb = mediaFallbackUrl(p, remote);
  if (!fb) return f(p, init);
  try {
    const res = await f(mediaUrl(p, remote), init);
    if (res && res.ok) return res;
  } catch { /* fall through to fallback */ }
  return f(fb, init);
}

// new Audio() for an app media path. If play() fails because the primary source
// could not be loaded (NotSupportedError), switch to the fallback host once and
// retry. Other errors (autoplay block, abort from stop/fade) pass through.
export function createMediaAudio(p, remote = REMOTE, AudioImpl) {
  const Ctor = AudioImpl || Audio;
  const audio = new Ctor(mediaUrl(p, remote));
  const fb = mediaFallbackUrl(p, remote);
  if (!fb || typeof audio.play !== 'function') return audio;
  const origPlay = audio.play.bind(audio);
  let retried = false;
  audio.play = async (...args) => {
    try {
      return await origPlay(...args);
    } catch (err) {
      if (retried || err?.name !== 'NotSupportedError') throw err;
      retried = true;
      audio.src = fb;
      return origPlay(...args);
    }
  };
  return audio;
}

// <img onError> helper: switch src to the fallback host once; returns true if it
// did (caller then skips its own failure handling).
export function retryImageOnFallback(img, p, remote = REMOTE) {
  const fb = mediaFallbackUrl(p, remote);
  if (!fb || !img || img.dataset?.mediaFallback === '1') return false;
  img.dataset.mediaFallback = '1';
  img.src = fb;
  return true;
}
