/**
 * Soft study UI sound effects — Web Audio procedural (no combat AudioSystem).
 * Gated by useSettingsStore.sfxEnabled. Decorative whooshes respect reduced-motion;
 * grade ticks still play when SFX is on (they're feedback, not decoration).
 *
 * Baked MP3s (card_leave, card_enter, reveal, grade_good, grade_miss, curtain,
 * finale) can be generated later via scripts/generate-sfx.mjs and layered in here.
 */

import useSettingsStore from '../store/useSettingsStore.js';

const VOLUME = 0.22;
/** Slightly fuller for the Final trial curtain — still under TTS. */
const FINALE_VOLUME = 0.28;

/** @type {AudioContext | null} */
let ctx = null;

const DECORATIVE = new Set(['card_leave', 'card_enter', 'curtain', 'finale']);

function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') {
    try { void ctx.resume(); } catch { /* autoplay policy */ }
  }
  return ctx;
}

function noiseBuffer(ac, seconds) {
  const len = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * 0.9;
  return buf;
}

/** Soft band-pass whoosh (paper / air). */
function synthWhoosh(ac, { dir = 1, gain = VOLUME * 0.85 } = {}) {
  const dur = 0.22;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, dur);
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.7;
  filter.frequency.setValueAtTime(dir > 0 ? 900 : 1400, ac.currentTime);
  filter.frequency.exponentialRampToValueAtTime(dir > 0 ? 400 : 700, ac.currentTime + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.001, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start();
  src.stop(ac.currentTime + dur + 0.02);
}

/** Soft unfold — short filtered noise + gentle high sine. */
function synthReveal(ac) {
  synthWhoosh(ac, { dir: 1, gain: VOLUME * 0.55 });
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(660, t);
  osc.frequency.exponentialRampToValueAtTime(880, t + 0.12);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(VOLUME * 0.35, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.18);
}

/** Quiet ascending chime. */
function synthGradeGood(ac) {
  const t = ac.currentTime;
  const notes = [523.25, 659.25, 783.99]; // C5 E5 G5
  notes.forEach((freq, i) => {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ac.createGain();
    const start = t + i * 0.045;
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(VOLUME * 0.4, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(start);
    osc.stop(start + 0.24);
  });
}

/** Soft low wood tap. */
function synthGradeMiss(ac) {
  const t = ac.currentTime;
  const osc = ac.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(180, t);
  osc.frequency.exponentialRampToValueAtTime(90, t + 0.1);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(VOLUME * 0.45, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t);
  osc.stop(t + 0.16);
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac, 0.04);
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 800;
  const ng = ac.createGain();
  ng.gain.setValueAtTime(VOLUME * 0.25, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  src.connect(f);
  f.connect(ng);
  ng.connect(ac.destination);
  src.start(t);
  src.stop(t + 0.05);
}

/** Curtain confirm — soft shimmer pulse (focused drills). */
function synthCurtain(ac) {
  const t = ac.currentTime;
  [392, 523.25].forEach((freq, i) => {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ac.createGain();
    const start = t + i * 0.03;
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(VOLUME * 0.38, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(start);
    osc.stop(start + 0.3);
  });
}

/**
 * Final trial flash — ominous low drone + descending minor tones.
 * Dark, brief, no combat crunch.
 */
function synthFinale(ac) {
  const t = ac.currentTime;
  const dur = 1.35;

  // Low drone
  const drone = ac.createOscillator();
  drone.type = 'sine';
  drone.frequency.setValueAtTime(73.4, t); // D2
  drone.frequency.exponentialRampToValueAtTime(55, t + dur);
  const dg = ac.createGain();
  dg.gain.setValueAtTime(0.001, t);
  dg.gain.exponentialRampToValueAtTime(FINALE_VOLUME * 0.55, t + 0.12);
  dg.gain.exponentialRampToValueAtTime(0.001, t + dur);
  drone.connect(dg);
  dg.connect(ac.destination);
  drone.start(t);
  drone.stop(t + dur + 0.02);

  // Soft sub rumble (filtered noise)
  const rumble = ac.createBufferSource();
  rumble.buffer = noiseBuffer(ac, dur);
  const lf = ac.createBiquadFilter();
  lf.type = 'lowpass';
  lf.frequency.setValueAtTime(180, t);
  lf.frequency.exponentialRampToValueAtTime(90, t + dur);
  const rg = ac.createGain();
  rg.gain.setValueAtTime(0.001, t);
  rg.gain.exponentialRampToValueAtTime(FINALE_VOLUME * 0.35, t + 0.08);
  rg.gain.exponentialRampToValueAtTime(0.001, t + dur);
  rumble.connect(lf);
  lf.connect(rg);
  rg.connect(ac.destination);
  rumble.start(t);
  rumble.stop(t + dur + 0.02);

  // Descending minor plucks — tense, not cheerful
  [146.8, 110, 87.3].forEach((freq, i) => { // D3 A2 F2
    const osc = ac.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ac.createGain();
    const start = t + 0.18 + i * 0.16;
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(FINALE_VOLUME * 0.42, start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

function synth(name, ac) {
  switch (name) {
    case 'card_leave': synthWhoosh(ac, { dir: -1 }); break;
    case 'card_enter': synthWhoosh(ac, { dir: 1, gain: VOLUME * 0.7 }); break;
    case 'reveal': synthReveal(ac); break;
    case 'grade_good': synthGradeGood(ac); break;
    case 'grade_miss': synthGradeMiss(ac); break;
    case 'curtain': synthCurtain(ac); break;
    case 'finale': synthFinale(ac); break;
    default: break;
  }
}

/**
 * Play a named study UI sound. Safe to call from any interaction handler.
 * @param {'card_leave'|'card_enter'|'reveal'|'grade_good'|'grade_miss'|'curtain'|'finale'} name
 */
export function playUiSfx(name) {
  try {
    if (!useSettingsStore.getState().sfxEnabled) return;
    if (DECORATIVE.has(name) && prefersReducedMotion()) return;
    const ac = getCtx();
    if (!ac) return;
    synth(name, ac);
  } catch { /* never break study flow for SFX */ }
}

/** Map SRS / MC outcomes to grade SFX. */
export function playGradeSfx(ok) {
  playUiSfx(ok ? 'grade_good' : 'grade_miss');
}
