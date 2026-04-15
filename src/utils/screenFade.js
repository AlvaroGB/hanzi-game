// src/utils/screenFade.js
// Shared screen-fade overlay and fullscreen helper — extracted from HanziSamurai.jsx

export const screenFade = {
  alpha: 0,
  targetAlpha: 0,
  speed: 0.04,
  color: '#000',
  callback: null,
  update() {
    if (this.alpha !== this.targetAlpha) {
      this.alpha += (this.targetAlpha - this.alpha) * this.speed;
      if (Math.abs(this.alpha - this.targetAlpha) < 0.01) {
        this.alpha = this.targetAlpha;
        if (this.callback) { const cb = this.callback; this.callback = null; cb(); }
      }
    }
  },
  draw(ctx, w, h) {
    if (this.alpha > 0.005) {
      ctx.save();
      ctx.fillStyle = this.color;
      ctx.globalAlpha = Math.min(1, this.alpha);
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      ctx.restore();
    }
  },
  fadeIn(speed = 0.04, color = '#000', cb = null) {
    this.targetAlpha = 1; this.speed = speed; this.color = color; this.callback = cb;
  },
  fadeOut(speed = 0.04) { this.targetAlpha = 0; this.speed = speed; this.callback = null; },
  reset() { this.alpha = 0; this.targetAlpha = 0; this.callback = null; },
};

export const isStandaloneShell = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  try {
    if (window.matchMedia?.('(display-mode: fullscreen)').matches) return true;
    if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  } catch {}

  if (window.navigator?.standalone === true) return true;
  return document.referrer.includes('android-app://');
};

export const tryFullscreen = () => {
  // Only request fullscreen on mobile/TWA — desktop browsers should stay windowed
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return;
  if (!/Mobi|Android/i.test(navigator.userAgent)) return;
  if (document.fullscreenElement) return;
  const el = document.documentElement;
  const requestFullscreen = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  if (!requestFullscreen) return;

  try {
    const result = requestFullscreen.call(el, { navigationUI: 'hide' });
    result?.catch?.(() => requestFullscreen.call(el));
  } catch {
    try { requestFullscreen.call(el); } catch {}
  }
};

export const scheduleFullscreenRecovery = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!isStandaloneShell()) return;

  [0, 120, 360, 900].forEach((delay) => {
    window.setTimeout(() => {
      if (document.visibilityState === 'hidden') return;
      tryFullscreen();
    }, delay);
  });
};
