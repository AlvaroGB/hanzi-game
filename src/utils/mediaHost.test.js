import { describe, it, expect, vi } from 'vitest';
import {
  MEDIA_SHA, MEDIA_BASE_PRIMARY, MEDIA_BASE_FALLBACK, isRemoteMedia,
  mediaUrl, mediaFallbackUrl, mediaFetch, createMediaAudio, retryImageOnFallback,
} from './mediaHost.js';

describe('mediaHost', () => {
  it('pins both hosts to the same full commit SHA', () => {
    expect(MEDIA_SHA).toMatch(/^[0-9a-f]{40}$/);
    expect(MEDIA_BASE_PRIMARY).toBe(`https://cdn.jsdelivr.net/gh/AlvaroGB/hanzi-game@${MEDIA_SHA}/public`);
    expect(MEDIA_BASE_FALLBACK).toBe(`https://raw.githubusercontent.com/AlvaroGB/hanzi-game/${MEDIA_SHA}/public`);
  });

  it('is disabled under vitest (same-origin paths unchanged)', () => {
    expect(isRemoteMedia()).toBe(false);
    expect(mediaUrl('/audio/x.mp3')).toBe('/audio/x.mp3');
    expect(mediaFallbackUrl('/audio/x.mp3')).toBeNull();
  });

  it('maps audio and tales paths (keeping query) when remote', () => {
    expect(mediaUrl('/audio/syllables/bang4.mp3', true)).toBe(`${MEDIA_BASE_PRIMARY}/audio/syllables/bang4.mp3`);
    expect(mediaUrl('/tales/a.webp?v=8', true)).toBe(`${MEDIA_BASE_PRIMARY}/tales/a.webp?v=8`);
    expect(mediaFallbackUrl('/audio/manifest.json', true)).toBe(`${MEDIA_BASE_FALLBACK}/audio/manifest.json`);
  });

  it('leaves non-media paths alone even when remote', () => {
    expect(mediaUrl('/api/tts', true)).toBe('/api/tts');
    expect(mediaUrl('blob:abc', true)).toBe('blob:abc');
    expect(mediaUrl('/assets/a.mp3', true)).toBe('/assets/a.mp3');
  });

  it('mediaFetch: disabled mode is a plain same-origin fetch', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true });
    await mediaFetch('/audio/manifest.json', undefined, false, f);
    expect(f).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledWith('/audio/manifest.json', undefined);
  });

  it('mediaFetch: uses primary, falls back on non-OK or network error', async () => {
    const ok = { ok: true };
    let f = vi.fn().mockResolvedValue(ok);
    expect(await mediaFetch('/audio/a.mp3', undefined, true, f)).toBe(ok);
    expect(f).toHaveBeenCalledTimes(1);

    f = vi.fn().mockResolvedValueOnce({ ok: false, status: 500 }).mockResolvedValueOnce(ok);
    expect(await mediaFetch('/audio/a.mp3', undefined, true, f)).toBe(ok);
    expect(f.mock.calls[1][0]).toBe(`${MEDIA_BASE_FALLBACK}/audio/a.mp3`);

    f = vi.fn().mockRejectedValueOnce(new TypeError('net')).mockResolvedValueOnce(ok);
    expect(await mediaFetch('/audio/a.mp3', undefined, true, f)).toBe(ok);
    expect(f.mock.calls[1][0]).toBe(`${MEDIA_BASE_FALLBACK}/audio/a.mp3`);
  });

  function FakeAudio(failFirst) {
    return class {
      constructor(src) { this.src = src; this.plays = []; }
      play() {
        this.plays.push(this.src);
        if (failFirst && this.plays.length === 1) {
          const e = new Error('no source'); e.name = 'NotSupportedError';
          return Promise.reject(e);
        }
        return Promise.resolve();
      }
    };
  }

  it('createMediaAudio: disabled mode is a bare Audio at the same-origin path', () => {
    const a = createMediaAudio('/audio/a.mp3', false, FakeAudio(true));
    expect(a.src).toBe('/audio/a.mp3');
  });

  it('createMediaAudio: retries once on the fallback host after a load failure', async () => {
    const a = createMediaAudio('/audio/a.mp3', true, FakeAudio(true));
    expect(a.src).toBe(`${MEDIA_BASE_PRIMARY}/audio/a.mp3`);
    await a.play();
    expect(a.plays).toEqual([`${MEDIA_BASE_PRIMARY}/audio/a.mp3`, `${MEDIA_BASE_FALLBACK}/audio/a.mp3`]);
  });

  it('createMediaAudio: does not retry autoplay blocks or repeated failures', async () => {
    const Blocked = class { constructor(s) { this.src = s; } play() { const e = new Error('x'); e.name = 'NotAllowedError'; return Promise.reject(e); } };
    await expect(createMediaAudio('/audio/a.mp3', true, Blocked).play()).rejects.toThrow('x');
    const Always = class { constructor(s) { this.src = s; this.n = 0; } play() { this.n++; const e = new Error('y'); e.name = 'NotSupportedError'; return Promise.reject(e); } };
    const a = createMediaAudio('/audio/a.mp3', true, Always);
    await expect(a.play()).rejects.toThrow('y');
    expect(a.n).toBe(2);
  });

  it('retryImageOnFallback: switches host once, then lets the caller reject', () => {
    const img = { dataset: {}, src: '' };
    expect(retryImageOnFallback(img, '/tales/a.webp?v=8', true)).toBe(true);
    expect(img.src).toBe(`${MEDIA_BASE_FALLBACK}/tales/a.webp?v=8`);
    expect(retryImageOnFallback(img, '/tales/a.webp?v=8', true)).toBe(false);
    expect(retryImageOnFallback({ dataset: {} }, '/tales/a.webp', false)).toBe(false);
  });
});
