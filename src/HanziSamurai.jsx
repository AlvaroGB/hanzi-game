/* global __BUILD_HASH__ */
import React, { useState, useEffect, useRef } from 'react';
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';

// Decorative background characters for the writing drill — never reveals the answer
const _DECO_BG_POOL = ['龙','風','雲','山','水','火','木','金','土','日','月','星','國','字','書','道','學','問','心','力','美','善','真','禪','境','悟','氣'];
function pickDecorativeBgChar(hanzi) {
  const answerChars = new Set((hanzi || '').split(''));
  const pool = _DECO_BG_POOL.filter(c => !answerChars.has(c));
  const src = pool.length > 0 ? pool : _DECO_BG_POOL;
  return src[(hanzi || ' ').charCodeAt(0) % src.length];
}
import { useFirebaseAuth } from './hooks/useFirebaseAuth';
import { useCloudSync } from './hooks/useCloudSync';
import { ALL_VOCAB, HANZI_TO_IDS, VOCAB_BY_ID } from './constants/vocabData.js';
import { BASE_W, BASE_H, H, _isMobileInit, _screenAR } from './constants/gameConfig.js';
import { selectStageSkills } from './utils/srs.js';
import { SAVE_KEY, defaultStats, saveGame, loadGame } from './utils/saveLoad.js';
import { updateStreak, addDailyMinutes } from './utils/streak.js';
// Music assets — imported as Vite assets so they are bundled into dist/assets/
// and cannot be lost from the working tree. Vite returns hashed URLs at build time.
import musicMenuStudy from './assets/music/menu-study.mp3';
import musicGameplay from './assets/music/gameplay.mp3';
import musicGameover from './assets/music/gameover.mp3';
// SFX assets — pre-generated via ElevenLabs Sound Effects API
import sfxJump from './assets/sfx/jump.mp3';
import sfxCollect from './assets/sfx/collect.mp3';
import sfxHit from './assets/sfx/hit.mp3';
import sfxVictory from './assets/sfx/victory.mp3';
import sfxDamage from './assets/sfx/damage.mp3';
import sfxGameover from './assets/sfx/gameover.mp3';
import sfxSkillFire from './assets/sfx/skill_fire.mp3';
import sfxSkillIce from './assets/sfx/skill_ice.mp3';
import sfxSkillLightning from './assets/sfx/skill_lightning.mp3';
import sfxSkillStone from './assets/sfx/skill_stone.mp3';
import sfxShieldBreak from './assets/sfx/shield_break.mp3';
import sfxShieldDeflect from './assets/sfx/shield_deflect.mp3';
import sfxEnemyAttack from './assets/sfx/enemy_attack.mp3';
import sfxKunaiThrow from './assets/sfx/kunai_throw.mp3';
import sfxHeal from './assets/sfx/heal.mp3';
// Ambient environmental loops — subtle background atmosphere
import ambientWind from './assets/ambient/wind.mp3';
import ambientBirds from './assets/ambient/birds.mp3';
import ambientNight from './assets/ambient/night.mp3';

// Mutable canvas width (adapts on resize)
let W = _isMobileInit ? Math.round(H * _screenAR) : BASE_W;





// ============================================================
// AUDIO — single pooled AudioContext
// ============================================================
let _audioCtx = null;
const getAudioCtx = () => {
  if (!_audioCtx) {
    try { _audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
  return _audioCtx;
};

// ── SFX buffer system — pre-generated MP3s decoded into AudioBuffers ──
const SFX_URLS = {
  jump: sfxJump, collect: sfxCollect, hit: sfxHit, victory: sfxVictory,
  damage: sfxDamage, gameover: sfxGameover, skill_fire: sfxSkillFire,
  skill_ice: sfxSkillIce, skill_lightning: sfxSkillLightning,
  skill_stone: sfxSkillStone, shield_break: sfxShieldBreak,
  shield_deflect: sfxShieldDeflect, enemy_attack: sfxEnemyAttack,
  kunai_throw: sfxKunaiThrow, heal: sfxHeal,
};
const _sfxBuffers = new Map(); // name → AudioBuffer
let _sfxLoaded = false;

const loadSfxBuffers = async () => {
  if (_sfxLoaded) return;
  _sfxLoaded = true;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const entries = Object.entries(SFX_URLS);
  const results = await Promise.allSettled(entries.map(async ([name, url]) => {
    const resp = await fetch(url);
    const arrayBuf = await resp.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    _sfxBuffers.set(name, audioBuf);
  }));
  const ok = results.filter(r => r.status === 'fulfilled').length;
  if (ok < entries.length) console.warn(`SFX: loaded ${ok}/${entries.length} buffers`);
};

const playSound = (t) => {
  // scroll_collect reuses collect
  const name = t === 'scroll_collect' ? 'collect' : t;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const buf = _sfxBuffers.get(name);
  if (!buf) return; // buffer not loaded yet — skip silently
  try {
    const source = ctx.createBufferSource();
    source.buffer = buf;
    const sfxDest = musicEngine.initialized ? musicEngine.getSfxGain() : ctx.destination;
    source.connect(sfxDest);
    source.start(0);
  } catch (_) {}
};

// ============================================================
// CHINESE SPEECH — Pre-generated MP3 (ElevenLabs) with Web Speech API fallback
// ============================================================

// ── Audio manifest & cache for pre-generated MP3 files ──
let _audioManifest = null;
const _audioCache = new Map(); // LRU cache of HTMLAudioElement instances
const AUDIO_CACHE_MAX = 50;
const AUDIO_BASE = '/audio/';
let _currentAudio = null; // track currently playing audio for cancel
let _speechVolScale = 1.0; // synced from component's sfxVolume state

const loadAudioManifest = async () => {
  try {
    const resp = await fetch('/audio/manifest.json');
    if (resp.ok) _audioManifest = await resp.json();
  } catch (_) { /* manifest not available — will use Web Speech fallback */ }
};
if (typeof window !== 'undefined') loadAudioManifest();

const playPregenAudio = (text, category = 'words', vocabId) => {
  if (!_audioManifest) return false;

  // Check readings section first for multi-reading disambiguation (keyed by vocab id)
  let audioPath = null;
  if (vocabId && _audioManifest.readings?.[vocabId]) {
    audioPath = AUDIO_BASE + _audioManifest.readings[vocabId];
  }

  if (!audioPath) {
    const cats = category === 'cries' ? ['cries'] : ['words', 'sentences'];
    for (const cat of cats) {
      if (_audioManifest[cat]?.[text]) {
        audioPath = AUDIO_BASE + _audioManifest[cat][text];
        break;
      }
    }
  }
  if (!audioPath) return false;

  // Stop any currently playing audio
  if (_currentAudio) {
    _currentAudio.pause();
    _currentAudio.currentTime = 0;
  }
  // Also cancel any Web Speech that might be playing
  if (window.speechSynthesis) window.speechSynthesis.cancel();

  // Get or create Audio element (LRU cache)
  let audio = _audioCache.get(audioPath);
  if (!audio) {
    audio = new Audio(audioPath);
    audio.preload = 'auto';
    // LRU eviction
    if (_audioCache.size >= AUDIO_CACHE_MAX) {
      const oldest = _audioCache.keys().next().value;
      _audioCache.delete(oldest);
    }
    _audioCache.set(audioPath, audio);
  }

  audio.currentTime = 0;
  audio.volume = _speechVolScale;
  _currentAudio = audio;
  audio.play().catch(() => {
    // File failed to load/play — fall through to TTS so the user always hears something
    speakChineseFallback(text);
  });
  return true;
};

// Preload audio for a list of vocab items (called at stage start / review open)
const preloadStageAudio = (vocabList) => {
  if (!_audioManifest) return;
  for (const v of vocabList) {
    const hanzi = typeof v === 'string' ? v : v.hanzi;
    const id = typeof v === 'string' ? null : v.id;
    // Preload reading-specific audio if available
    const readingPath = id && _audioManifest.readings?.[id];
    const path = readingPath || _audioManifest.words?.[hanzi];
    if (path && !_audioCache.has(AUDIO_BASE + path)) {
      const a = new Audio(AUDIO_BASE + path);
      a.preload = 'auto';
    }
  }
};

// ── Web Speech API fallback (used when no pre-generated audio) ──
let _chineseVoicePool = [];
let _voicePoolReady = false;
let _voiceRotationIdx = 0;

const buildChineseVoicePool = () => {
  const voices = window.speechSynthesis.getVoices();
  const chinese = voices.filter(v => v.lang.startsWith('zh') && v.lang.includes('CN'));
  if (chinese.length === 0) {
    const anyChinese = voices.filter(v => v.lang.startsWith('zh'));
    if (anyChinese.length > 0) { _chineseVoicePool = anyChinese; return; }
    return;
  }

  const naturalKeywords = ['natural', 'premium', 'enhanced', 'neural', 'online'];
  const preferredNames = ['tingting', 'lili', 'meijia', 'sinji', 'tian-tian', 'yue'];

  const scored = chinese.map(v => {
    const nameLower = v.name.toLowerCase();
    let score = 0;
    if (naturalKeywords.some(k => nameLower.includes(k))) score += 100;
    if (preferredNames.some(k => nameLower.includes(k))) score += 50;
    if (!nameLower.includes('google')) score += 20;
    if (!v.localService) score += 5;
    return { voice: v, score };
  });

  scored.sort((a, b) => b.score - a.score);
  _chineseVoicePool = scored.map(s => s.voice);
};

if (typeof window !== 'undefined' && window.speechSynthesis) {
  const cacheVoices = () => {
    buildChineseVoicePool();
    _voicePoolReady = true;
  };
  window.speechSynthesis.addEventListener?.('voiceschanged', cacheVoices);
  cacheVoices();
}

const speakChineseFallback = (text) => {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.9;
  utterance.volume = _speechVolScale;

  if (!_voicePoolReady) { buildChineseVoicePool(); _voicePoolReady = true; }

  if (_chineseVoicePool.length > 0) {
    const voice = _chineseVoicePool[_voiceRotationIdx % _chineseVoicePool.length];
    utterance.voice = voice;
    utterance.pitch = 0.95 + (_voiceRotationIdx % 3) * 0.05;
    _voiceRotationIdx++;
  } else {
    utterance.pitch = 1.05;
  }

  window.speechSynthesis.speak(utterance);
};

const speakChineseMaleFallback = (text) => {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'zh-CN';
  utterance.rate = 0.75;
  utterance.pitch = 0.6;
  utterance.volume = _speechVolScale;

  if (!_voicePoolReady) { buildChineseVoicePool(); _voicePoolReady = true; }

  if (_chineseVoicePool.length > 0) {
    const maleKeywords = ['male', 'man', 'yun', 'kangkang', 'zhiyu', 'yunyang', 'yunxi', 'yunze'];
    const maleVoice = _chineseVoicePool.find(v =>
      maleKeywords.some(k => v.name.toLowerCase().includes(k))
    );
    utterance.voice = maleVoice || _chineseVoicePool[_chineseVoicePool.length - 1];
    utterance.pitch = 0.55 + Math.random() * 0.15;
    utterance.rate = 0.7 + Math.random() * 0.15;
  } else {
    utterance.pitch = 0.6;
  }

  window.speechSynthesis.speak(utterance);
};

// ── Public API — tries pre-generated MP3 first, falls back to Web Speech ──
const speakChinese = (text, vocabId) => {
  if (!text) return;
  if (playPregenAudio(text, 'words', vocabId)) return;
  speakChineseFallback(text);
};

const speakChineseMale = (text) => {
  if (!text) return;
  if (playPregenAudio(text, 'cries')) return;
  speakChineseMaleFallback(text);
};

// ============================================================
// PROCEDURAL MUSIC ENGINE — pentatonic melodies via Web Audio API
// ============================================================
// MP3 music track pool — multiple tracks per category for variety
const MUSIC_TRACKS = {
  // Menu / study pool (gentle ambient, looping)
  // Existing tracks use Vite asset imports (bundled into dist, never lost)
  'menu-study':   { file: musicMenuStudy,                  loop: true, pool: 'menu' },
  'menu-study-2': { file: '/audio/music/menu-study-2.mp3', loop: true, pool: 'menu' },
  'menu-study-3': { file: '/audio/music/menu-study-3.mp3', loop: true, pool: 'menu' },
  'menu-study-4': { file: '/audio/music/menu-study-4.mp3', loop: true, pool: 'menu' },
  // Gameplay pool (action, looping)
  'gameplay':   { file: musicGameplay,                   loop: true, pool: 'gameplay' },
  'gameplay-2': { file: '/audio/music/gameplay-2.mp3', loop: true, pool: 'gameplay' },
  'gameplay-3': { file: '/audio/music/gameplay-3.mp3', loop: true, pool: 'gameplay' },
  'gameplay-4': { file: '/audio/music/gameplay-4.mp3', loop: true, pool: 'gameplay' },
  'gameplay-5': { file: '/audio/music/gameplay-5.mp3', loop: true, pool: 'gameplay' },
  // Special one-shot tracks
  'gameover': { file: musicGameover,                 loop: false, pool: 'gameover' },
  'victory':  { file: '/audio/music/victory.mp3',  loop: false, pool: 'victory' },
  'master':   { file: '/audio/music/master.mp3',   loop: false, pool: 'master' },
};
// Map game states → pool name
const STATE_TO_POOL = {
  menu: 'menu', hskSelect: 'menu', intro: 'menu', skillSelect: 'menu',
  review: 'menu', vocabulary: 'menu', stats: 'menu', voiceChat: 'menu', forgeSpiceSelect: 'menu', visions: 'menu',
  playing: 'gameplay',
  gameover: 'gameover',
};

class MusicEngine {
  constructor() {
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.initialized = false;
    this.playing = false;
    this.currentState = null;
    this.currentTheme = -1;
    this.volume = 0.5;
    this._musicVol = 0.35;
    this._sfxVol = 1.0;
    this._fadingOut = false;
    // MP3 multi-track support
    this._mp3Buffers = {};        // trackName → decoded AudioBuffer
    this._mp3Source = null;        // current AudioBufferSourceNode
    this._mp3Gain = null;          // gain node for MP3 playback
    this._mp3CurrentTrack = null;  // which track is currently playing
    this._currentPool = null;      // which pool is active ('menu', 'gameplay', etc.)
    this._lastPlayed = {};         // pool → last track name (avoid immediate repeats)
    // Ambient environmental sounds
    this.ambientGain = null;
    this._ambientBuffers = {};      // trackName → decoded AudioBuffer
    this._ambientSources = {};      // trackName → { source, gain } (currently playing)
    this._ambientTarget = [];       // target ambient layers for current state
  }

  init() {
    const ctx = getAudioCtx();
    if (!ctx || this.initialized) return;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;
    this.masterGain.connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this._musicVol;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this._sfxVol;
    this.sfxGain.connect(this.masterGain);

    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = this._musicVol; // ambient follows music volume
    this.ambientGain.connect(this.masterGain);

    this.initialized = true;

    // When the AudioContext transitions from 'suspended' to 'running'
    // (i.e. after a user gesture resumes it), auto-start music if we
    // were supposed to be playing but had no live audio yet.
    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'running') this._tryStartPending();
    });

    // Load all MP3 music tracks asynchronously (non-blocking)
    this._loadAllMp3s();
    this._loadAmbient();
  }

  // Attempt to start music if we're in a "want to play" state but
  // nothing is actually sounding yet (buffers weren't ready, or
  // AudioContext was suspended). Called from _loadAllMp3s and statechange.
  _tryStartPending() {
    if (!this.playing || this._mp3Source || !this.currentState) return;
    const ctx = getAudioCtx();
    if (!ctx || ctx.state !== 'running') return;
    const pool = STATE_TO_POOL[this.currentState];
    if (!pool) return;
    const trackName = this._pickFromPool(pool);
    if (trackName) {
      this._playMp3(trackName);
      this._currentPool = pool;
    }
  }

  async _loadAllMp3s() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    // Load all tracks in parallel
    await Promise.allSettled(
      Object.entries(MUSIC_TRACKS).map(async ([name, { file }]) => {
        try {
          const resp = await fetch(file);
          if (!resp.ok) return;
          const arrayBuf = await resp.arrayBuffer();
          this._mp3Buffers[name] = await ctx.decodeAudioData(arrayBuf);
        } catch (_) { /* track unavailable — silently skip */ }
      })
    );
    const loaded = Object.keys(this._mp3Buffers).length;
    const total = Object.keys(MUSIC_TRACKS).length;
    if (loaded === 0) console.warn('[MusicEngine] No music tracks loaded — check asset imports');
    else if (loaded === total) console.debug(`[MusicEngine] All ${total} tracks loaded`);
    // Buffers are now ready — start music if we were waiting
    this._tryStartPending();
  }

  // Play an MP3 track by name through musicGain
  _playMp3(trackName) {
    const ctx = this._getCtx();
    const buffer = this._mp3Buffers[trackName];
    if (!ctx || !buffer) return false;
    const trackDef = MUSIC_TRACKS[trackName];
    try {
      this._stopMp3();
      this._mp3Source = ctx.createBufferSource();
      this._mp3Source.buffer = buffer;
      this._mp3Source.loop = !!trackDef?.loop;
      this._mp3Gain = ctx.createGain();
      this._mp3Gain.gain.value = 1.0;
      this._mp3Source.connect(this._mp3Gain);
      this._mp3Gain.connect(this.musicGain);
      // Looping tracks start at a random offset for variety
      const offset = trackDef?.loop ? Math.random() * buffer.duration : 0;
      this._mp3Source.start(0, offset);
      this._mp3CurrentTrack = trackName;
      return true;
    } catch (_) {
      return false;
    }
  }

  _stopMp3() {
    try { if (this._mp3Source) { this._mp3Source.stop(); this._mp3Source.disconnect(); } } catch (_) {}
    try { if (this._mp3Gain) this._mp3Gain.disconnect(); } catch (_) {}
    this._mp3Source = null;
    this._mp3Gain = null;
    this._mp3CurrentTrack = null;
  }

  _getCtx() {
    const ctx = getAudioCtx();
    if (!this.initialized && ctx) this.init();
    return ctx;
  }

  // Start playing music for a game state + theme
  play(gameState, themeIdx) {
    const ctx = this._getCtx();
    if (!ctx) return;

    this.stop();
    this.currentState = gameState;
    this.currentTheme = themeIdx;
    this.playing = true;
    this._fadingOut = false;

    // Look up which pool this game state uses, then pick a random track
    const pool = STATE_TO_POOL[gameState];
    if (pool) {
      const trackName = this._pickFromPool(pool);
      if (trackName) {
        this._playMp3(trackName);
        this._currentPool = pool;
      }
    }
    // No MP3 available for this state — silence (tracks load async)
  }

  // Play a specific named track (for master encounter, victory, etc.)
  playTrack(trackName) {
    const ctx = this._getCtx();
    if (!ctx) return;
    this.stop();
    this.playing = true;
    this._fadingOut = false;
    if (this._mp3Buffers[trackName]) {
      this._playMp3(trackName);
      this._currentPool = MUSIC_TRACKS[trackName]?.pool || null;
    }
  }

  // Pick a random track from a pool, avoiding immediate repeats
  _pickFromPool(pool) {
    const candidates = Object.entries(MUSIC_TRACKS)
      .filter(([name, t]) => t.pool === pool && this._mp3Buffers[name])
      .map(([name]) => name);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];
    // Avoid repeating the last track played from this pool
    const last = this._lastPlayed[pool];
    const filtered = candidates.filter(n => n !== last);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] || candidates[0];
    this._lastPlayed[pool] = pick;
    return pick;
  }

  // Stop all current music
  stop() {
    this.playing = false;
    this._stopMp3();
  }

  // Crossfade to new state/theme over ~1.5s
  crossfadeTo(gameState, themeIdx) {
    // Skip if we're already playing from the same pool (e.g. menu → hskSelect)
    const newPool = STATE_TO_POOL[gameState];
    if (this._currentPool && this._currentPool === newPool && this.playing) {
      this.currentState = gameState;
      this.currentTheme = themeIdx;
      return;
    }
    if (this.currentState === gameState && this.currentTheme === themeIdx) return;
    const ctx = this._getCtx();
    if (!ctx) return;

    if (!this.playing) {
      this.play(gameState, themeIdx);
      return;
    }

    // Fade out current music over 1s, then start new track
    this._fadingOut = true;
    const now = ctx.currentTime;
    try {
      if (this.musicGain) {
        this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
        this.musicGain.gain.linearRampToValueAtTime(0, now + 1.0);
      }
    } catch (_) {}

    setTimeout(() => {
      this.stop();
      try {
        if (this.musicGain) this.musicGain.gain.value = this._musicVol;
      } catch (_) {}
      this.play(gameState, themeIdx);
    }, 1100);
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    try { if (this.masterGain) this.masterGain.gain.value = this.volume; } catch (_) {}
  }

  getSfxGain() {
    if (!this.initialized) this.init();
    return this.sfxGain;
  }

  setMusicVolume(v) {
    this._musicVol = Math.max(0, Math.min(1, v));
    try { if (this.musicGain) this.musicGain.gain.value = this._musicVol; } catch (_) {}
    try { if (this.ambientGain) this.ambientGain.gain.value = this._musicVol; } catch (_) {}
  }

  setSfxVolume(v) {
    this._sfxVol = Math.max(0, Math.min(1, v));
    try { if (this.sfxGain) this.sfxGain.gain.value = this._sfxVol; } catch (_) {}
  }

  setMuted(muted) {
    try {
      if (this.masterGain) this.masterGain.gain.value = muted ? 0 : this.volume;
    } catch (_) {}
  }

  // ── Ambient environmental sounds ──────────────────────────
  async _loadAmbient() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    await Promise.allSettled(
      Object.entries(AMBIENT_TRACKS).map(async ([name, { file }]) => {
        try {
          const resp = await fetch(file);
          if (!resp.ok) return;
          const buf = await resp.arrayBuffer();
          this._ambientBuffers[name] = await ctx.decodeAudioData(buf);
        } catch (_) {}
      })
    );
    // If we already have a target state, start ambient now
    if (this._ambientTarget.length > 0) this._applyAmbient();
  }

  // Set which ambient layers should play (with crossfade)
  setAmbient(layers) {
    // layers = [{ track: 'wind', gain: 0.10 }, ...]
    this._ambientTarget = layers || [];
    this._applyAmbient();
  }

  _applyAmbient() {
    const ctx = getAudioCtx();
    if (!ctx || !this.ambientGain) return;
    const now = ctx.currentTime;
    const targetNames = new Set(this._ambientTarget.map(l => l.track));
    const targetGains = {};
    for (const l of this._ambientTarget) targetGains[l.track] = l.gain;

    // Fade out layers no longer needed
    for (const [name, s] of Object.entries(this._ambientSources)) {
      if (!targetNames.has(name)) {
        try {
          s.gain.gain.setValueAtTime(s.gain.gain.value, now);
          s.gain.gain.linearRampToValueAtTime(0, now + 2.0);
        } catch (_) {}
        const src = s.source;
        const gn = s.gain;
        setTimeout(() => { try { src.stop(); src.disconnect(); gn.disconnect(); } catch (_) {} }, 2500);
        delete this._ambientSources[name];
      }
    }

    // Start or adjust layers
    for (const l of this._ambientTarget) {
      const buf = this._ambientBuffers[l.track];
      if (!buf) continue;
      if (this._ambientSources[l.track]) {
        // Already playing — just adjust gain
        try {
          const g = this._ambientSources[l.track].gain;
          g.gain.setValueAtTime(g.gain.value, now);
          g.gain.linearRampToValueAtTime(l.gain, now + 1.5);
        } catch (_) {}
      } else {
        // Start new ambient layer with fade-in
        try {
          const source = ctx.createBufferSource();
          source.buffer = buf;
          source.loop = true;
          source.start(0, Math.random() * buf.duration); // random offset
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(l.gain, now + 3.0); // 3s fade in
          source.connect(gain);
          gain.connect(this.ambientGain);
          this._ambientSources[l.track] = { source, gain };
        } catch (_) {}
      }
    }
  }

  stopAmbient() {
    this._ambientTarget = [];
    this._applyAmbient();
  }
}

// ── Ambient environmental sound definitions ──
const AMBIENT_TRACKS = {
  wind:  { file: ambientWind,  loop: true },
  birds: { file: ambientBirds, loop: true },
  night: { file: ambientNight, loop: true },
};
// Map game states (+ optional theme index) → which ambient layers to play
// Each entry is an array of { track, gain } — multiple can layer
const STATE_TO_AMBIENT = {
  menu:        [{ track: 'wind', gain: 0.10 }, { track: 'birds', gain: 0.06 }],
  hskSelect:   [{ track: 'wind', gain: 0.08 }],
  playing:     [{ track: 'wind', gain: 0.08 }, { track: 'birds', gain: 0.05 }],
  gameover:    [{ track: 'wind', gain: 0.12 }],
  voiceChat:   [{ track: 'wind', gain: 0.04 }],
};
// Night theme override — swap birds for night crickets
const NIGHT_AMBIENT = [{ track: 'wind', gain: 0.06 }, { track: 'night', gain: 0.10 }];

const musicEngine = new MusicEngine();

// ============================================================
// CHINESE SPEECH RECOGNITION (Web Speech API) - Voice Shield Breaking
// ============================================================
// Strip tone marks from pinyin for search matching
const stripTones = (pinyin) =>
  pinyin.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ü/g, 'v').toLowerCase();

let speechRecognition = null;
let lastRecognizedWord = null;
let lastRecognizedAlternatives = [];
let recognitionActive = false;
let voiceModeEnabled = false; // true while push-to-talk key/button is held
let voiceHeldSetter = null; // React state setter, assigned by component
let _handleEnemyKillRef = null; // Set by component, used by module-level spawnElementSkill
let _playerPosRef = null; // Updated each frame so draw functions can position shields toward player

// Fuzzy voice matching: checks all recognition alternatives against target hanzi
const matchesVoiceInput = (alternatives, targetHanzi) => {
  for (const spoken of alternatives) {
    if (spoken === targetHanzi) return true;
    if (spoken.includes(targetHanzi)) return true;
    if (targetHanzi.includes(spoken) && spoken.length >= 1) return true;
  }
  return false;
};

const initSpeechRecognition = () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    console.debug('Speech Recognition not supported in this browser');
    return null;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'zh-CN';
  recognition.continuous = false; // Single utterance per session — prevents history accumulation
  recognition.interimResults = true;
  recognition.maxAlternatives = 5;

  let errorRetries = 0;

  recognition.onresult = (event) => {
    errorRetries = 0; // reset on successful recognition
    // Only use the latest result from this session
    const last = event.results[event.results.length - 1];
    const alternatives = [];
    for (let i = 0; i < last.length; i++) {
      const transcript = last[i].transcript.trim();
      if (transcript) alternatives.push(transcript);
    }
    if (alternatives.length > 0) {
      lastRecognizedWord = alternatives[0];
      lastRecognizedAlternatives = alternatives;
    }
  };

  recognition.onerror = (event) => {
    if (event.error === 'no-speech' || event.error === 'audio-capture') {
      errorRetries++;
      if (errorRetries >= 5) {
        recognitionActive = false;
        voiceModeEnabled = false;
        return;
      }
      if (recognitionActive && voiceModeEnabled) {
        try { recognition.start(); } catch (e) {}
      }
    }
  };

  recognition.onend = () => {
    if (recognitionActive && voiceModeEnabled) {
      try { recognition.start(); } catch (e) {}
    }
  };

  return recognition;
};

const startVoiceRecognition = () => {
  if (!speechRecognition) {
    speechRecognition = initSpeechRecognition();
  }
  if (speechRecognition) {
    // Clear previous results on each new press
    lastRecognizedWord = null;
    lastRecognizedAlternatives = [];
    // Stop any existing session to get a clean start (no history)
    if (recognitionActive) {
      try { speechRecognition.abort(); } catch (_) {}
      recognitionActive = false;
    }
    try {
      speechRecognition.start();
      recognitionActive = true;
    } catch (e) {}
    voiceModeEnabled = true;
    if (voiceHeldSetter) voiceHeldSetter(true);
  }
};

const stopVoiceRecognition = () => {
  voiceModeEnabled = false;
  if (voiceHeldSetter) voiceHeldSetter(false);
  if (speechRecognition && recognitionActive) {
    try {
      speechRecognition.stop();
      recognitionActive = false;
    } catch (e) {}
  }
};


// ============================================================
// MAIN COMPONENT
// ============================================================
export default function HanziSamurai() {
  // ── Password gate ──

  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const canvasWrapperRef = useRef(null);
  const [gameState, setGameState] = useState('menu');
  const sRef = useRef(null);
  const keysRef = useRef({});
  const [reviewData, setReviewData] = useState([]);
  const [srsMap, setSrsMap] = useState({});
  const srsMapRef = useRef(srsMap);
  srsMapRef.current = srsMap; // keep ref in sync for game loop reads without re-mounting effect
  const [grammarMap, setGrammarMap] = useState({});
  // Sync grammarMap to localStorage whenever it changes (avoids modifying all saveGame call sites)
  useEffect(() => {
    if (Object.keys(grammarMap).length === 0) return; // skip initial empty
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        data.grammarMap = grammarMap;
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      }
    } catch (e) {}
  }, [grammarMap]);
  // vocabulary state removed — vocabulary screen reads directly from ALL_VOCAB + srsMap
  const [saveWarning, setSaveWarning] = useState(null);
  const [showNewGameConfirm, setShowNewGameConfirm] = useState(false);
  const [eraseConfirmText, setEraseConfirmText] = useState('');
  const [showExternalLinkConfirm, setShowExternalLinkConfirm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [feedbackSource, setFeedbackSource] = useState('menu'); // 'menu' | 'vocab' — tracks where feedback was triggered
  const [feedbackCardCtx, setFeedbackCardCtx] = useState(null); // hidden card context appended on submit only
  const [showNews, setShowNews] = useState(false);
  const [screenShakeEnabled, setScreenShakeEnabled] = useState(true);
  const [slowMoEnabled, setSlowMoEnabled] = useState(true);
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(() => {
    try { const v = parseInt(localStorage.getItem('hanzi_daily_goal_minutes'), 10); return isNaN(v) ? 10 : v; } catch { return 10; }
  });
  // ── Institutional role system ─────────────────────────────────────────────
  // userRole: null (customer) | 'student' | 'teacher'
  // classId: null | string (Firestore class document ID)
  const [userRole, setUserRole] = useState(() => {
    try { return localStorage.getItem('hanzi_user_role') || null; } catch { return null; }
  });
  const [classId, setClassId] = useState(() => {
    try { return localStorage.getItem('hanzi_class_id') || null; } catch { return null; }
  });
  const handleSetUserRole = (role) => {
    setUserRole(role);
    try {
      if (role) localStorage.setItem('hanzi_user_role', role);
      else localStorage.removeItem('hanzi_user_role');
    } catch {}
    // Changing away from student clears classId (fresh enrollment needed)
    if (role !== 'student') {
      setClassId(null);
      try { localStorage.removeItem('hanzi_class_id'); } catch {}
    }
  };
  const handleSetClassId = (id) => {
    setClassId(id);
    try {
      if (id) localStorage.setItem('hanzi_class_id', id);
      else localStorage.removeItem('hanzi_class_id');
    } catch {}
  };
  // HSK level toggles: null = auto (linear progression), [bool,bool,bool] = custom override
  const [hskLevels, setHskLevels] = useState(null);
  const hskLevelsRef = useRef(hskLevels);
  hskLevelsRef.current = hskLevels;
  const tutorialShown = useRef({}); // tracks which hints were already shown this session
  const masterUsedThisGame = useRef(false); // Chinese Master: once per game (across all stages)
  const [vocabDetail, setVocabDetail] = useState(null); // null or vocab object {hanzi,pinyin,english,hsk}
  const [vocabDetailOrigin, setVocabDetailOrigin] = useState(null); // tracks the word initially tapped from grid
  const [selectedWord, setSelectedWord] = useState(null); // null or vocab object — quick-look bottom sheet
  const [lockedWordPopup, setLockedWordPopup] = useState(null); // null or vocab object — unlock confirmation
  const [vocabLockFilter, setVocabLockFilter] = useState('unlocked'); // 'all' | 'unlocked' | 'locked'
  const [breakdownOpen, setBreakdownOpen] = useState(false); // character breakdown toggle in vocab modal
  const [vocabDetailTab, setVocabDetailTab] = useState('use'); // 'use' | 'build' | 'link' | 'track'
  const [fontReady, setFontReady] = useState(false);
  const forgeExerciseStartRef = useRef(0);  // timestamp when current forge exercise was shown
  const [vocabSearch, setVocabSearch] = useState('');
  const [vocabHskFilter, setVocabHskFilter] = useState(0); // 0=All, 1/2/3=specific HSK level
  const [voiceHeld, setVoiceHeld] = useState(false);
  voiceHeldSetter = setVoiceHeld; // expose to module-level speech functions
  const [masterVolume, setMasterVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_master')); return isNaN(v) ? 0.5 : v; } catch { return 0.5; } });
  const [musicVolume, setMusicVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_music')); return isNaN(v) ? 0.35 : v; } catch { return 0.35; } }); // music sub-mix (0–1)
  const [sfxVolume, setSfxVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_sfx')); return isNaN(v) ? 1.0 : v; } catch { return 1.0; } });      // sfx sub-mix: game sound effects (0–1)
  const [voiceVolume, setVoiceVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_voice')); return isNaN(v) ? 1.0 : v; } catch { return 1.0; } });  // voice sub-mix: spoken Chinese audio/TTS (0–1)
  const [musicMuted, setMusicMuted] = useState(false);
  const [swipeAnim, setSwipeAnim] = useState(null);     // null | 'exit-left' | 'exit-right' | 'enter-left' | 'enter-right'
  const swipeHintShown = useRef(false);
  const { user, authLoading } = useFirebaseAuth();
  const { loadFromCloud } = useCloudSync();
  const [isGuest, setIsGuest] = useState(() => {
    // Auto-skip login when installed as PWA / TWA (Google Play)
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) return true;
    // Also detect TWA via document.referrer
    if (document.referrer.includes('android-app://')) return true;
    return false;
  });
  const [gameStats, setGameStats] = useState(defaultStats);
  const gameStatsRef = useRef(defaultStats());
  const playTimeRef = useRef({ lastTick: 0 }); // for tracking timePlayed
  const encounteredDialoguesRef = useRef(new Set());
  const [vocabTab, setVocabTab] = useState('words'); // 'words' | 'cries' | 'grammar'
  const [grammarFilter, setGrammarFilter] = useState('all'); // 'all' | 'topics' | 'particles' | 'prepositions'
  const [grammarHskFilter, setGrammarHskFilter] = useState(0); // 0 = all, 1/2/3 = specific HSK level
  const [grammarExpandedKey, setGrammarExpandedKey] = useState(null); // which grammar card is expanded
  const [vocabSort, setVocabSort] = useState('default'); // 'default' | 'alpha' | 'alpha-desc' | 'mastery' | 'mastery-desc'
  const [vocabTypeFilter, setVocabTypeFilter] = useState(''); // '' = all, 'noun' / 'verb' / etc.
  const [vocabTopicFilter, setVocabTopicFilter] = useState(''); // '' = all, or a topic id like 'food'
  const [grammarTipOpen, setGrammarTipOpen] = useState(null); // null or string key (e.g., 'separable')
  const [sepVerbExpanded, setSepVerbExpanded] = useState(false); // expanded state for separable verb examples
  const [particleGrammarOpen, setParticleGrammarOpen] = useState(false); // collapsible particle grammar in modal
  const [prepGrammarOpen, setPrepGrammarOpen] = useState(false); // collapsible preposition grammar in modal
  const [vtGrammarTip, setVtGrammarTip] = useState(false); // "What's an object?" grammar overlay
  const [expandedFamilies, setExpandedFamilies] = useState(new Set()); // expanded lexical family IDs in vocab detail modal
  const [vocabConfusExpanded, setVocabConfusExpanded] = useState(false); // expanded confusables in vocab detail modal
  // ── One-time onboarding UI flags ──
  const [showIntroSplash, setShowIntroSplash] = useState(() => !localStorage.getItem('hanzi_seen_intro'));
  const [showVocabTooltip, setShowVocabTooltip] = useState(() => !localStorage.getItem('hanzi_vocab_tip_seen'));
  const listeningPlayedRef = useRef(-1); // track which listening exercise index was auto-played
  // ── Voice Chat state ──
  const [chatMessages, setChatMessages] = useState([]); // { role, content, pinyin, english, newWords, audioBlob, timestamp }
  const [chatLoading, setChatLoading] = useState(false);
  const [chatRecording, setChatRecording] = useState(false);
  const [chatTranscript, setChatTranscript] = useState('');
  const [chatSlowMode, setChatSlowMode] = useState(false);
  const [chatShowPinyin, setChatShowPinyin] = useState(false);
  const [chatRevealedMsgs, setChatRevealedMsgs] = useState(new Set());
  const [chatAutoSend, setChatAutoSend] = useState(false);
  const [chatPlayingIdx, setChatPlayingIdx] = useState(-1);
  const [chatError, setChatError] = useState(null);
  const [chatTappedWord, setChatTappedWord] = useState(null); // { word, msgIdx } for new word popup
  const [chatInput, setChatInput] = useState(''); // keyboard text input
  const chatScrollRef = useRef(null);
  const chatAudioRef = useRef(null);
  const chatRecognitionRef = useRef(null); // separate STT instance for chat
  const [chatStudentFacts, setChatStudentFacts] = useState(() => {
    try { return JSON.parse(localStorage.getItem('hanzi_yun_memory') || '[]'); } catch { return []; }
  });
  const [chatStats, setChatStats] = useState({ messagesExchanged: 0, sessionsStarted: 0 });
  const [chatGameMode, setChatGameMode] = useState(null); // null | 'wordChain' | 'echo' | 'finishSentence' | 'whatAmI' | 'twoTruths' | 'expandIt' | 'opposites'
  const [chatGameData, setChatGameData] = useState(null); // null | { score, round }
  const [chatGamePicker, setChatGamePicker] = useState(false);
  const [howToPlayStep, setHowToPlayStep] = useState(null); // null=hidden, 0+=current slide index
  const rafRef = useRef(null);
  const uiFadeRef = useRef(null); // DOM ref for UI fade overlay
  const scrollBannersRef = useRef([]);
  const dialogueTimeoutRef = useRef(null);
  const gameStateRef = useRef('menu');
  const vocabLongPress = useRef({ timer: null, fired: false });
  const stageDataRef = useRef(null);
  const skillsRef = useRef([]);

  // Mobile/responsive state
  const [isMobile, setIsMobile] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const isMobileRef = useRef(false);
  const isTabletRef = useRef(false);
  // CSS pixel offset for "below HUD" — computed from canvas→screen scale
  const [hudCssBottom, setHudCssBottom] = useState(48);
  const [desktopCanvasSize, setDesktopCanvasSize] = useState({ w: BASE_W, h: BASE_H });
  const touchRef = useRef({ left: false, right: false, jump: false, skills: [false, false, false, false] });
  const joystickRef = useRef({ active: false, startX: 0, startY: 0, currentX: 0, currentY: 0, jumpTriggered: false });
  // Safe area insets (in canvas-space pixels) for HUD positioning
  const safeAreaRef = useRef({ top: 0, right: 0, bottom: 0, left: 0 });
  const desktopScaleRef = useRef(1); // extra canvas scale for crisp desktop rendering
  const canvasCtxRef = useRef(null); // canvas 2d context — stored so ResizeObserver can update setTransform
  // Flat vocab list ref for keyboard navigation in vocab detail modal
  const flatVocabListRef = useRef([]);

  // Save error listener — show warning when localStorage is full
  useEffect(() => {
    const handler = () => {
      setSaveWarning('Storage full — progress may not be saved');
      setTimeout(() => setSaveWarning(null), 6000);
    };
    window.addEventListener('save-error', handler);
    return () => window.removeEventListener('save-error', handler);
  }, []);

  // Cloud save error listener — show warning when Firestore sync fails
  useEffect(() => {
    const handler = () => {
      setSaveWarning('Saved locally — will sync when online');
      setTimeout(() => setSaveWarning(null), 6000);
    };
    window.addEventListener('cloud-save-error', handler);
    return () => window.removeEventListener('cloud-save-error', handler);
  }, []);

  // Load cloud save once per session when auth resolves
  const hasLoadedSave = useRef(false);
  useEffect(() => {
    if (!user) {
      hasLoadedSave.current = false;
      return;
    }
    if (hasLoadedSave.current) return;
    hasLoadedSave.current = true;
    loadFromCloud(user.uid).then(cloudData => {
          if (cloudData && cloudData.srsMap) {
            // Migrate cloud data v2 → v3 if needed
            if (!cloudData.version || cloudData.version < 3) {
              const newSrs = {};
              for (const [key, card] of Object.entries(cloudData.srsMap)) {
                const ids = HANZI_TO_IDS[key];
                if (ids && ids.length > 1) {
                  ids.forEach(id => { newSrs[id] = { ...card }; });
                } else if (ids) {
                  newSrs[ids[0]] = card;
                } else {
                  newSrs[key] = card;
                }
              }
              cloudData.srsMap = newSrs;
              cloudData.version = 3;
            }
            // Migrate cloud data v3 → v4 if needed (type-split entries)
            if (cloudData.version < 4) {
              const newSrs4 = {};
              for (const [key, card] of Object.entries(cloudData.srsMap)) {
                if (VOCAB_BY_ID[key]) {
                  newSrs4[key] = card;
                } else {
                  const baseHanzi = key.replace(/_.*/, '');
                  const ids = HANZI_TO_IDS[baseHanzi];
                  if (ids && ids.length > 0) {
                    ids.forEach(id => { if (!newSrs4[id]) newSrs4[id] = { ...card }; });
                  } else {
                    newSrs4[key] = card;
                  }
                }
              }
              cloudData.srsMap = newSrs4;
              cloudData.version = 4;
            }
            // Migrate cloud data v4 → v5: add sentenceStats
            if (cloudData.version < 5) {
              if (!cloudData.sentenceStats) cloudData.sentenceStats = { attempted: 0, correct: 0, streak: 0 };
              cloudData.version = 5;
            }
            // Migrate cloud data v5 → v6: add chatStats
            if (cloudData.version < 6) {
              if (!cloudData.chatStats) cloudData.chatStats = { messagesExchanged: 0, sessionsStarted: 0 };
              cloudData.version = 6;
            }
            // Migrate cloud data v6 → v7: flat SRS cards → multi-dimensional per-skill cards
            if (cloudData.version < 7) {
              const newSrs7 = {};
              for (const [id, card] of Object.entries(cloudData.srsMap)) {
                if (card && typeof card === 'object' && !card.recall) {
                  const flat = {
                    interval: card.interval || 0, repetitions: card.repetitions || 0,
                    easeFactor: card.easeFactor || 2.5, nextReview: card.nextReview || 0,
                    lastSeen: card.lastSeen || 0,
                  };
                  newSrs7[id] = {
                    recall: { ...flat }, recognition: { ...flat }, listening: { ...flat },
                    context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
                    speed: { recall: null, recognition: null, listening: null },
                    confusedWith: {},
                    lastSeen: flat.lastSeen,
                  };
                } else {
                  newSrs7[id] = card; // already v7 shape
                }
              }
              cloudData.srsMap = newSrs7;
              if (!cloudData.grammarMap) cloudData.grammarMap = {};
              cloudData.version = 7;
            }
            // Migrate cloud data v7 → v8: rename recognition → reading skill key
            if (cloudData.version < 8) {
              for (const entry of Object.values(cloudData.srsMap)) {
                if (entry && typeof entry === 'object' && entry.recognition) {
                  entry.reading = entry.recognition;
                  delete entry.recognition;
                }
                if (entry?.speed && 'reading' in entry.speed) {
                  entry.speed.reading = entry.speed.recognition;
                  delete entry.speed.recognition;
                }
              }
              cloudData.version = 8;
            }
            setSrsMap(cloudData.srsMap);
            setStageNum(cloudData.stageNum || 1);
            if (cloudData.stats) setGameStats(cloudData.stats);
            if (cloudData.sentenceStats) setSentenceStats(cloudData.sentenceStats);
            if (cloudData.chatStats) setChatStats(cloudData.chatStats);
            if (cloudData.encounteredDialogues) setEncounteredDialogues(cloudData.encounteredDialogues);
            if (cloudData.hskLevels) setHskLevels(cloudData.hskLevels);
            if (cloudData.grammarMap) setGrammarMap(cloudData.grammarMap);
            // Returning user with cloud data — skip onboarding on this device
            if (Object.keys(cloudData.srsMap).length > 0) {
              try { localStorage.setItem('hanzi_seen_intro', '1'); } catch {}
            }
            // Also cache locally
            try { localStorage.setItem(SAVE_KEY, JSON.stringify(cloudData)); } catch (e) {}
          } else {
            // No cloud save — check localStorage fallback
            const local = loadGame();
            if (local) {
              setSrsMap(local.srsMap);
              setStageNum(local.stageNum);
              if (local.stats) setGameStats(local.stats);
              if (local.sentenceStats) setSentenceStats(local.sentenceStats);
              if (local.chatStats) setChatStats(local.chatStats);
              if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues);
              if (local.hskLevels) setHskLevels(local.hskLevels);
              if (local.grammarMap) setGrammarMap(local.grammarMap);
            }
          }
        }).catch(() => {
          // Cloud load failed — fall back to local
          const local = loadGame();
          if (local) {
            setSrsMap(local.srsMap);
            setStageNum(local.stageNum);
            if (local.stats) setGameStats(local.stats);
            if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues);
            if (local.hskLevels) setHskLevels(local.hskLevels);
            if (local.grammarMap) setGrammarMap(local.grammarMap);
          }
        });
  }, [user]);

  // Auto-load local save when entering as guest via PWA/TWA auto-skip
  useEffect(() => {
    if (isGuest && !user && !hasLoadedSave.current) {
      hasLoadedSave.current = true;
      const local = loadGame();
      if (local) { setSrsMap(local.srsMap); setStageNum(local.stageNum); if (local.stats) setGameStats(local.stats); if (local.sentenceStats) setSentenceStats(local.sentenceStats); if (local.chatStats) setChatStats(local.chatStats); if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues); if (local.hskLevels) setHskLevels(local.hskLevels); if (local.grammarMap) setGrammarMap(local.grammarMap); }
    }
  }, [isGuest, user]);

  useEffect(() => { scrollBannersRef.current = scrollBanners; }, [scrollBanners]);
  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { skillsRef.current = stageSkills; }, [stageSkills]);
  useEffect(() => { gameStatsRef.current = gameStats; }, [gameStats]);
  useEffect(() => { encounteredDialoguesRef.current = new Set(encounteredDialogues.map(d => d.hanzi)); }, [encounteredDialogues]);

  // Record the timestamp each time the home screen is opened (used for "last opened today" Visions recommendation)
  useEffect(() => {
    if (gameState === 'menu') {
      try { localStorage.setItem('hanzi_last_open', String(Date.now())); } catch {}
    }
  }, [gameState]);




  // Pause all audio (music, ambient, SFX) when app is minimized / tab hidden
  // Also re-request fullscreen on resume — Android drops fullscreen when the app
  // is backgrounded, causing a black status-bar banner when returning.
  useEffect(() => {
    const onVisChange = () => {
      const ctx = _audioCtx;
      if (document.visibilityState === 'hidden') {
        ctx?.suspend().catch(() => {});
      } else {
        ctx?.resume().catch(() => {});
        tryFullscreen(); // re-acquire fullscreen after returning from background
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  // Android back button — navigate to menu instead of closing the TWA
  useEffect(() => {
    if (gameState === 'menu') return;
    window.history.pushState({ screen: gameState }, '');
    const onPopState = () => {
      if (gameStateRef.current !== 'menu') setGameState('menu');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [gameState]);

  // Music engine — crossfade on game state or theme change
  const currentThemeRef = useRef(0);
  useEffect(() => {
    const themeIdx = sRef.current ? (sRef.current.themeIdx || 0) : 0;
    currentThemeRef.current = themeIdx;
    musicEngine.crossfadeTo(gameState, themeIdx);
    // Ambient environmental sounds — pick layers based on state + theme
    const isNightTheme = themeIdx === 5; // Theme 5 = 月夜清辉 (Moonlit Night)
    if (isNightTheme && (gameState === 'playing' || gameState === 'menu')) {
      musicEngine.setAmbient(NIGHT_AMBIENT);
    } else {
      musicEngine.setAmbient(STATE_TO_AMBIENT[gameState] || []);
    }
  }, [gameState, stageNum]);

  // Browsers require a user gesture to unlock AudioContext.
  // This one-time listener resumes it on the first click/touch.
  // MusicEngine's statechange + _tryStartPending handle the rest.
  useEffect(() => {
    const unlockAudio = () => {
      document.removeEventListener('click', unlockAudio, true);
      document.removeEventListener('touchstart', unlockAudio, true);
      if (!musicEngine.initialized) musicEngine.init();
      const ctx = getAudioCtx();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().then(() => {
          // Context is now running — kick music if it hasn't started yet
          musicEngine._tryStartPending();
        }).catch(() => {});
      } else {
        // Already running — try start immediately
        musicEngine._tryStartPending();
      }
      loadSfxBuffers();
    };
    document.addEventListener('click', unlockAudio, true);
    document.addEventListener('touchstart', unlockAudio, true);
    loadSfxBuffers(); // also try eagerly (works if AudioContext auto-resumes)
    return () => {
      document.removeEventListener('click', unlockAudio, true);
      document.removeEventListener('touchstart', unlockAudio, true);
    };
  }, []);

  // Sync volume — also persist to localStorage so sliders survive page reload
  useEffect(() => { musicEngine.setVolume(masterVolume); try { localStorage.setItem('hanzi_vol_master', masterVolume); } catch {} }, [masterVolume]);
  useEffect(() => { musicEngine.setMusicVolume(musicVolume); try { localStorage.setItem('hanzi_vol_music', musicVolume); } catch {} }, [musicVolume]);
  useEffect(() => { musicEngine.setSfxVolume(sfxVolume); try { localStorage.setItem('hanzi_vol_sfx', sfxVolume); } catch {} }, [sfxVolume]);
  useEffect(() => { _speechVolScale = voiceVolume; try { localStorage.setItem('hanzi_vol_voice', voiceVolume); } catch {} }, [voiceVolume]);
  useEffect(() => { musicEngine.setMuted(musicMuted); }, [musicMuted]);

  // Cleanup music on unmount
  useEffect(() => () => { musicEngine.stop(); }, []);

  // Auto-dismiss vocabulary long-press tooltip after 3 seconds on first visit
  useEffect(() => {
    if (gameState === 'vocabulary' && showVocabTooltip) {
      const timer = setTimeout(() => {
        setShowVocabTooltip(false);
        try { localStorage.setItem('hanzi_vocab_tip_seen', '1'); } catch {}
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [gameState]); // eslint-disable-line react-hooks/exhaustive-deps




  // Streak + daily minutes: run once when a Visions session completes
  useEffect(() => {
    const done = visionsResults.length >= visionsCards.length && visionsCards.length > 0;
    if (done && !streakUpdatedRef.current) {
      streakUpdatedRef.current = true;
      // Only Smart Train sessions count toward streak + daily goal
      if (!visionsIsFreePractice) {
        updateStreak();
        const elapsedMs = visionsSessionStartRef.current > 0 ? Date.now() - visionsSessionStartRef.current : 0;
        if (elapsedMs > 10000) addDailyMinutes(elapsedMs / 60000); // ignore <10s (accidental)
      }
    }
    if (!done) streakUpdatedRef.current = false;
  }, [visionsResults.length, visionsCards.length, visionsIsFreePractice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track session start time and reset correct streak when a new session begins
  useEffect(() => {
    if (visionsResults.length === 0 && visionsCards.length > 0 && gameState === 'visions') {
      visionsSessionStartRef.current = Date.now();
      correctStreakRef.current = 0;
    }
  }, [visionsResults.length, visionsCards.length, gameState]); // eslint-disable-line react-hooks/exhaustive-deps

  // Detect when key fonts are loaded to prevent flash of unstyled text
  useEffect(() => {
    let cancelled = false;
    const done = () => { if (!cancelled) setFontReady(true); };
    // Wait for all three display fonts used on the title screen + review cards
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('1em "Zhi Mang Xing"'),
        document.fonts.load('700 1em "Noto Serif SC"'),
        document.fonts.load('700 1em "Cinzel"'),
      ]).then(done).catch(done);
    }
    // Also listen for all fonts ready
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(done);
    }
    // Hard fallback — always show after 600ms regardless
    const timer = setTimeout(done, 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, []);

  // Sync settings to module-level objects
  useEffect(() => { screenShake.enabled = screenShakeEnabled; }, [screenShakeEnabled]);
  useEffect(() => { _slowMoEnabled = slowMoEnabled; }, [slowMoEnabled]);

  // ── Arrow key navigation for vocab detail modal (desktop) ──
  useEffect(() => {
    if (!vocabDetail || gameState !== 'vocab') return;
    const handleArrowKey = (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const list = flatVocabListRef.current;
      if (!list || list.length === 0) return;
      const idx = list.findIndex(v => v.id === vocabDetail.id);
      if (idx === -1) return;
      let target = null;
      let dir = null;
      if (e.key === 'ArrowLeft' && idx > 0) { target = list[idx - 1]; dir = 'right'; }
      if (e.key === 'ArrowRight' && idx < list.length - 1) { target = list[idx + 1]; dir = 'left'; }
      if (target && dir) {
        swipeHintShown.current = true;
        setSwipeAnim(dir === 'left' ? 'exit-left' : 'exit-right');
        setTimeout(() => {
          setBreakdownOpen(false);
          setSepVerbExpanded(false);
          setParticleGrammarOpen(false);
          setPrepGrammarOpen(false);
          setVocabDetailOrigin(target);
          setVocabDetail(target);
          setSwipeAnim(dir === 'left' ? 'enter-right' : 'enter-left');
          setTimeout(() => setSwipeAnim('done'), 250);
        }, 150);
      }
    };
    window.addEventListener('keydown', handleArrowKey);
    return () => window.removeEventListener('keydown', handleArrowKey);
  }, [vocabDetail, gameState]);

  // ============================================================
  // MOBILE DETECTION & RESPONSIVE SIZING
  // ============================================================
  useEffect(() => {
    const checkMobile = () => {
      // Use media queries for reliable detection — `maxTouchPoints > 0` is
      // true on many desktop Chrome browsers (Windows reports 256 even without
      // a touchscreen), which wrongly triggers mobile mode (touch overlay,
      // no canvas skill bar, no keyboard hints).
      // pointer:coarse + hover:none = true mobile device (phone/tablet).
      // Fallback to width < 768 for edge cases.
      const mobile = (
        window.matchMedia('(pointer: coarse)').matches &&
        !window.matchMedia('(hover: hover)').matches
      ) || window.innerWidth < 768;
      setIsMobile(mobile);
      isMobileRef.current = mobile;
      // Tablet detection: touch device with screen width >= 768 (landscape tablets 1024×600 or 1280×800)
      const tablet = mobile && window.innerWidth >= 768;
      setIsTablet(tablet);
      isTabletRef.current = tablet;
    };
    const recalcDimensions = () => {
      checkMobile();
      const ar = Math.max(window.innerWidth, window.innerHeight) / Math.min(window.innerWidth, window.innerHeight);
      W = isMobileRef.current ? Math.round(H * ar) : BASE_W;
      setIsPortrait(window.innerHeight > window.innerWidth);
      // Compute CSS offset below canvas HUD: (hudY + pillH) scaled to screen, + gap
      if (isMobileRef.current) {
        const tab = isTabletRef.current;
        const canvasHudBottom = (tab ? 12 : 10) + (tab ? 30 : 22); // hudY + pillH
        const cssScale = window.innerHeight / H; // canvas→screen scale
        setHudCssBottom(Math.ceil(canvasHudBottom * cssScale) + (tab ? 10 : 6));
      }
      // Read CSS safe area insets and convert to canvas-space pixels
      if (isMobileRef.current) {
        const cs = getComputedStyle(document.documentElement);
        const cssW = window.innerWidth;
        const cssH = window.innerHeight;
        const scaleX = W / cssW;
        const scaleY = H / cssH;
        const pxVal = (v) => parseFloat(v) || 0;
        safeAreaRef.current = {
          top: pxVal(cs.getPropertyValue('--sai-top')) * scaleY,
          right: pxVal(cs.getPropertyValue('--sai-right')) * scaleX,
          bottom: pxVal(cs.getPropertyValue('--sai-bottom')) * scaleY,
          left: pxVal(cs.getPropertyValue('--sai-left')) * scaleX,
        };
      } else {
        safeAreaRef.current = { top: 0, right: 0, bottom: 0, left: 0 };
        // Desktop: compute scale factor so canvas pixels match CSS display size
        // Leave 72px for skill bar below
        const availH = window.innerHeight - 72;
        const availW = window.innerWidth;
        const fitByW = availW / BASE_W;
        const fitByH = availH / BASE_H;
        const ds = Math.min(fitByW, fitByH);
        desktopScaleRef.current = ds;
        setDesktopCanvasSize({ w: Math.round(BASE_W * ds), h: Math.round(BASE_H * ds) });
      }
    };
    recalcDimensions();
    // orientationchange fires before the browser has updated innerWidth/innerHeight,
    // so delay by one tick to read the correct post-rotation dimensions.
    const handleOrientationChange = () => setTimeout(recalcDimensions, 100);
    window.addEventListener('resize', recalcDimensions);
    window.addEventListener('orientationchange', handleOrientationChange);
    document.addEventListener('fullscreenchange', recalcDimensions);
    document.addEventListener('webkitfullscreenchange', recalcDimensions);
    return () => {
      window.removeEventListener('resize', recalcDimensions);
      window.removeEventListener('orientationchange', handleOrientationChange);
      document.removeEventListener('fullscreenchange', recalcDimensions);
      document.removeEventListener('webkitfullscreenchange', recalcDimensions);
    };
  }, []);



  // ── Tea House hooks (unconditional — before any early returns) ──
  const chatOpenedRef = useRef(false);
  useEffect(() => {
    if (gameState !== 'voiceChat') return;
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gameState === 'voiceChat' && chatMessages.length === 0 && !chatLoading && !chatOpenedRef.current) {
      chatOpenedRef.current = true;
    }
    if (gameState !== 'voiceChat') {
      chatOpenedRef.current = false;
    }
  }, [gameState, chatMessages.length, chatLoading]);

  // Visual viewport height tracking — keyboard-aware layout for Tea House
  const [vvHeight, setVvHeight] = useState(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const onResize = () => setVvHeight(vv.height);
    vv.addEventListener('resize', onResize);
    return () => vv.removeEventListener('resize', onResize);
  }, []);

  // Auto-scroll chat when keyboard opens (viewport shrinks)
  useEffect(() => {
    if (gameState !== 'voiceChat' || !vvHeight) return;
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [vvHeight, gameState]);


  // ============================================================
  // HSK LEVEL SELECTION (shown on new game before intro)
  // ============================================================
  if (gameState === 'hskSelect') {
    const hskData = [
      { level: 1, label: '初', subtitle: 'Beginner', totalWords: 497, color: '#4a8a2e', bgColor: '#1a2e12', borderColor: '#5a9a3e', desc: 'Essential words for daily life' },
      { level: 2, label: '中', subtitle: 'Intermediate', totalWords: 1245, color: '#2e7a9a', bgColor: '#12222e', borderColor: '#3e8aaa', desc: 'HSK 1 + 2 — expand your conversation' },
      { level: 3, label: '高', subtitle: 'Advanced', totalWords: 2194, color: '#9a2e7a', bgColor: '#2e1228', borderColor: '#aa3e8a', desc: 'HSK 1 + 2 + 3 — full vocabulary' },
    ];
    // Determine which level is currently selected (cumulative: selecting N enables 1..N)
    const selectedMax = hskLevels ? (hskLevels[2] ? 3 : hskLevels[1] ? 2 : hskLevels[0] ? 1 : 0) : 0;
    const handleHskPick = (level) => {
      // Cumulative: selecting level N enables HSK 1 through N
      const next = [level >= 1, level >= 2, level >= 3];
      setHskLevels(next);
    };
    const handleHskBegin = (chosenLevels) => {
      // Pre-populate lower HSK levels as unlocked (seen but unmastered) when starting higher
      const preloadSrs = {};
      if (chosenLevels) {
        const maxLevel = chosenLevels[2] ? 3 : chosenLevels[1] ? 2 : 1;
        if (maxLevel >= 2) {
          for (const v of ALL_VOCAB) {
            if (v.hsk < maxLevel) {
              preloadSrs[v.id] = { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: Date.now() };
            }
          }
        }
      }
      const skills = selectStageSkills(ALL_VOCAB, preloadSrs, 1, chosenLevels);
      setStageSkills(skills);
      setIntroLines({ skills });
      if (Object.keys(preloadSrs).length > 0) setSrsMap(preloadSrs);
      setGameState('intro');
    };
    return (
      <div
        className="w-screen h-[100dvh] flex flex-col items-center justify-center select-none overflow-hidden"
        style={{
          background: 'radial-gradient(ellipse at 50% 20%, #1e1610 0%, #120e0a 60%, #0a0806 100%)',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}
      >
        {/* Header — compact in landscape */}
        <div className="text-center" style={{ marginBottom: isPortrait ? '24px' : '12px', animation: 'fadeInUp 0.8s ease-out' }}>
          {isPortrait && <p style={{ fontSize: '10px', color: '#6a5a4a', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '8px' }}>Preparing for</p>}
          <h1 style={{
            fontFamily: '"Noto Serif SC", serif',
            fontSize: isPortrait ? '24px' : '20px',
            color: '#c8a050',
            letterSpacing: '0.08em',
            textShadow: '0 2px 12px rgba(200,160,60,0.2)',
          }}>
            {isPortrait ? '词汇等级' : '词汇等级 — Select Your Target Level'}
          </h1>
          {isPortrait && <p style={{ fontSize: '11px', color: '#7a6a55', marginTop: '4px', letterSpacing: '0.05em' }}>Select the HSK level you're aiming for</p>}
          <div style={{ width: '60px', height: '1px', background: 'linear-gradient(90deg, transparent, #5a4a3a, transparent)', margin: isPortrait ? '12px auto 0' : '8px auto 0' }} />
        </div>

        {/* HSK Level Cards — single-select, cumulative */}
        <div className={`flex ${isPortrait ? 'flex-col' : 'flex-row'} gap-3 lg:gap-4 px-4`} style={{ maxWidth: isPortrait ? '320px' : (typeof window !== 'undefined' && window.innerWidth >= 1024 ? '800px' : '680px'), width: '100%', animation: 'fadeInUp 0.8s ease-out 0.15s both' }}>
          {hskData.map((h, idx) => {
            const isSelected = selectedMax === h.level;
            const isIncluded = h.level <= selectedMax; // levels below selected are implicitly included
            return (
              <button
                key={h.level}
                onClick={() => handleHskPick(h.level)}
                className={`${isPortrait ? 'w-full' : 'flex-1'} rounded-lg transition-all duration-300 text-left relative overflow-hidden`}
                style={{
                  background: isSelected
                    ? `linear-gradient(160deg, ${h.bgColor} 0%, ${h.bgColor}dd 100%)`
                    : isIncluded
                      ? `linear-gradient(160deg, ${h.bgColor}88 0%, ${h.bgColor}44 100%)`
                      : 'linear-gradient(160deg, #1a1410 0%, #140f0b 100%)',
                  border: `1px solid ${isSelected ? h.borderColor : isIncluded ? h.borderColor + '66' : '#2a2018'}`,
                  padding: isPortrait ? '12px 16px' : '10px 14px',
                  boxShadow: isSelected ? `0 0 20px ${h.color}22, inset 0 1px 0 ${h.color}15` : 'none',
                  animationDelay: `${0.15 + idx * 0.1}s`,
                }}
              >
                <div className="flex items-center gap-3" style={{ marginBottom: isPortrait ? '4px' : '2px' }}>
                  <span style={{
                    fontFamily: '"Noto Serif SC", serif',
                    fontSize: isPortrait ? '24px' : '22px',
                    color: isIncluded ? h.color : '#3a3025',
                    transition: 'color 0.3s',
                    lineHeight: 1,
                  }}>{h.label}</span>
                  <div>
                    <span style={{ fontSize: isPortrait ? '13px' : '12px', fontWeight: 'bold', color: isIncluded ? '#e0d8c8' : '#5a4a3a', transition: 'color 0.3s', display: 'block', lineHeight: 1.2 }}>
                      HSK {h.level}
                    </span>
                    <span style={{ fontSize: '10px', color: isIncluded ? '#8a7a6a' : '#3a3025', transition: 'color 0.3s' }}>
                      {h.subtitle} · {h.totalWords} words
                    </span>
                  </div>
                </div>
                {isPortrait && (
                  <p style={{ fontSize: '10px', color: isIncluded ? '#7a6a5a' : '#2a2018', transition: 'color 0.3s' }}>
                    {h.desc}
                  </p>
                )}
                {/* Selected = radio dot, included = subtle check */}
                {isIncluded && (
                  <div style={{
                    position: 'absolute',
                    top: isPortrait ? '8px' : '6px',
                    right: '10px',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    background: isSelected ? h.color : h.color + '55',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '11px',
                    color: '#fff',
                    fontWeight: 'bold',
                    border: isSelected ? `2px solid ${h.borderColor}` : 'none',
                  }}>{isSelected ? '◉' : '✓'}</div>
                )}
              </button>
            );
          })}
        </div>

        {/* Bottom actions — auto-progression + BEGIN */}
        <div className={`flex ${isPortrait ? 'flex-col' : 'flex-row'} items-center gap-3`} style={{ marginTop: isPortrait ? '16px' : '10px', animation: 'fadeInUp 0.8s ease-out 0.5s both' }}>
          <button
            onClick={() => { setHskLevels(null); handleHskBegin(null); }}
            className="transition-all"
            style={{
              background: selectedMax === 0 ? 'linear-gradient(160deg, #2a1e14, #1e1510)' : 'transparent',
              border: selectedMax === 0 ? '1px solid #5a4a3a' : '1px solid transparent',
              borderRadius: '8px',
              padding: isPortrait ? '8px 20px' : '6px 16px',
              color: '#9a8a6a',
              fontSize: '11px',
              letterSpacing: '0.08em',
            }}
          >
            Auto-progression
            <span style={{ display: 'block', fontSize: '9px', color: '#5a4a3a', marginTop: '1px' }}>
              Unlock levels as you advance — recommended
            </span>
          </button>

          {selectedMax > 0 && (
            <button
              onClick={() => handleHskBegin(hskLevels)}
              className="rounded-lg font-bold tracking-wide transition-all"
              style={{
                background: 'linear-gradient(160deg, #a52422, #8a1e1c)',
                color: '#f5e6d0',
                fontSize: '13px',
                padding: isPortrait ? '10px 32px' : '8px 28px',
                border: '1px solid #c43432',
                boxShadow: '0 4px 20px rgba(165,36,34,0.3)',
                letterSpacing: '0.1em',
                animation: 'fadeInUp 0.5s ease-out',
              }}
            >
              BEGIN
            </button>
          )}
        </div>

        {/* Bottom hint */}
        <p style={{
          position: 'absolute',
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          fontSize: '9px',
          color: '#3a3025',
          letterSpacing: '0.1em',
        }}>
          You can change this later in Settings
        </p>

        <style>{`
          @keyframes fadeInUp {
            from { opacity: 0; transform: translateY(12px); }
            to { opacity: 1; transform: translateY(0); }
          }
          @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
          }
          @keyframes fadeOut {
            from { opacity: 1; }
            to { opacity: 0; }
          }
          @keyframes gentlePulse {
            0%, 100% { box-shadow: 0 0 0 0 rgba(200,160,80,0.4); }
            50% { box-shadow: 0 0 12px 4px rgba(200,160,80,0.25); }
          }
        `}</style>
      </div>
    );
  }


  // No matching game state
  return null;
}
