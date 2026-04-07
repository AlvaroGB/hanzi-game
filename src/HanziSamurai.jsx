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
import { signInWithGoogle, signOutUser, deleteUserData, submitFeedback } from './firebase';
import MainMenu from './components/MainMenu.jsx';
import { useFirebaseAuth } from './hooks/useFirebaseAuth';
import { useCloudSync } from './hooks/useCloudSync';
import { ALL_VOCAB, HANZI_TO_IDS, MULTI_MEANING, VOCAB_BY_ID, SYNONYM_MAP, ANTONYM_MAP, EXAMPLE_SENTENCES, TOPIC_DEFS, TOPIC_MAP, FAMILY_MAP, FAMILY_DEFS } from './constants/vocabData.js';
import PARTICLE_GRAMMAR from './constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from './constants/prepositionGrammar.js';
import HSK_GRAMMAR from './constants/hskGrammar.js';
import { MW_DEFS, NOUN_MW } from './constants/measureWords.js';
import WORD_BREAKDOWN from './constants/wordBreakdown.js';
import { BASE_W, BASE_H, H, _isMobileInit, _screenAR } from './constants/gameConfig.js';
import { getMaxHsk, getEnabledHskLevels, selectStageSkills, newMultiSrsEntry, isMultiEntry } from './utils/srs.js';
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

const tryFullscreen = () => {
  if (!/Mobi|Android/i.test(navigator.userAgent)) return;
  if (document.fullscreenElement) return;
  const el = document.documentElement;
  (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen)?.call(el)?.catch(() => {});
};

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
  const [stageNum, setStageNum] = useState(1);
  const [stageSkills, setStageSkills] = useState([]);
  const [isEndless, setIsEndless] = useState(false);
  const [sentenceStats, setSentenceStats] = useState({ attempted: 0, correct: 0, streak: 0 });
  const [encounteredDialogues, setEncounteredDialogues] = useState([]);
  // ── Visions (drill session) state — lightweight state vars for session runner ──
  const [visionsMode, setVisionsMode] = useState(null);
  const [visionsCards, setVisionsCards] = useState([]);
  const [visionsIndex, setVisionsIndex] = useState(0);
  const [visionsFlipped, setVisionsFlipped] = useState(false);
  const [visionsTransitioning, setVisionsTransitioning] = useState(false);
  const [visionsResults, setVisionsResults] = useState([]);
  const visionsAutoPlayRef = useRef(-1);
  const visionsCardStartRef = useRef(0);
  const [visionsSmartMix, setVisionsSmartMix] = useState(false);
  const [visionsBatches, setVisionsBatches] = useState([]);
  const [visionsBatchIndex, setVisionsBatchIndex] = useState(0);
  const [visionsDrillIntro, setVisionsDrillIntro] = useState(null);
  const [visionsSessionPlan, setVisionsSessionPlan] = useState(false);
  const [visionsFamilyExpanded, setVisionsFamilyExpanded] = useState(false);
  const [visionsConfusExpanded, setVisionsConfusExpanded] = useState(false);
  const [visionsUnlockAnim, setVisionsUnlockAnim] = useState(null);
  const [visionsIsFreePractice, setVisionsIsFreePractice] = useState(false);
  // ── Sentence Forge state ──
  const [sentenceExercises, setSentenceExercises] = useState([]);
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [sentenceResults, setSentenceResults] = useState([]);
  const [sentenceForgeMode, setSentenceForgeMode] = useState(null);
  const [sentenceAnswer, setSentenceAnswer] = useState(null);
  const [sentenceFeedback, setSentenceFeedback] = useState(null);
  const [orderingPlaced, setOrderingPlaced] = useState([]);
  const [extensionStep, setExtensionStep] = useState(0);
  const [extensionStepFeedback, setExtensionStepFeedback] = useState(null);
  const [extensionHadError, setExtensionHadError] = useState(false);
  const [transformPlaced, setTransformPlaced] = useState([]);
  const [forgeCheckpoint, setForgeCheckpoint] = useState(false);
  const visionsSessionStartRef = useRef(0);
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
                    recall: { ...flat }, reading: { ...flat }, listening: { ...flat },
                    context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
                    speed: { recall: null, reading: null, listening: null },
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

  if (gameState === 'menu') {
    return (
      <>
      <MainMenu
        srsMap={srsMap}
        stageNum={stageNum}
        isEndless={isEndless}
        hskLevels={hskLevels}
        user={user}
        isGuest={isGuest}
        showSettings={showSettings}
        setShowSettings={setShowSettings}
        showNews={showNews}
        setShowNews={setShowNews}
        isMobile={isMobile}
        isPortrait={isPortrait}
        isTablet={isTablet}
        fontReady={fontReady}
        gameStats={gameStats}
        showExternalLinkConfirm={showExternalLinkConfirm}
        setShowExternalLinkConfirm={setShowExternalLinkConfirm}
        howToPlayStep={howToPlayStep}
        setHowToPlayStep={setHowToPlayStep}
        showNewGameConfirm={showNewGameConfirm}
        setShowNewGameConfirm={setShowNewGameConfirm}
        eraseConfirmText={eraseConfirmText}
        setEraseConfirmText={setEraseConfirmText}
        musicMuted={musicMuted}
        setMusicMuted={setMusicMuted}
        musicVolume={musicVolume}
        setMusicVolume={setMusicVolume}
        sfxVolume={sfxVolume}
        setSfxVolume={setSfxVolume}
        voiceVolume={voiceVolume}
        setVoiceVolume={setVoiceVolume}
        screenShakeEnabled={screenShakeEnabled}
        setScreenShakeEnabled={setScreenShakeEnabled}
        slowMoEnabled={slowMoEnabled}
        setSlowMoEnabled={setSlowMoEnabled}
        setGameState={setGameState}
        setIsEndless={setIsEndless}
        setSrsMap={setSrsMap}
        setStageNum={setStageNum}
        setHskLevels={setHskLevels}
        setStageSkills={setStageSkills}
        masterUsedThisGame={masterUsedThisGame}
        setFeedbackSource={setFeedbackSource}
        setFeedbackCardCtx={setFeedbackCardCtx}
        setShowFeedback={setShowFeedback}
        setFeedbackText={setFeedbackText}
        setFeedbackSent={setFeedbackSent}
        setIsGuest={setIsGuest}
        setGameStats={setGameStats}
        tryFullscreen={tryFullscreen}
        signInWithGoogle={signInWithGoogle}
        signOutUser={signOutUser}
        deleteUserData={deleteUserData}
        NOUN_MW={NOUN_MW}
        MW_DEFS={MW_DEFS}
        ANTONYM_MAP={ANTONYM_MAP}
        VOCAB_BY_ID={VOCAB_BY_ID}
        WORD_BREAKDOWN={WORD_BREAKDOWN}
        EXAMPLE_SENTENCES={EXAMPLE_SENTENCES}
        setVisionsMode={setVisionsMode}
        setVisionsCards={setVisionsCards}
        setVisionsIndex={setVisionsIndex}
        setVisionsFlipped={setVisionsFlipped}
        setVisionsTransitioning={setVisionsTransitioning}
        setVisionsResults={setVisionsResults}
        visionsAutoPlayRef={visionsAutoPlayRef}
        visionsCardStartRef={visionsCardStartRef}
        setVisionsSmartMix={setVisionsSmartMix}
        setVisionsBatches={setVisionsBatches}
        setVisionsBatchIndex={setVisionsBatchIndex}
        setVisionsDrillIntro={setVisionsDrillIntro}
        setVisionsSessionPlan={setVisionsSessionPlan}
        setVisionsFamilyExpanded={setVisionsFamilyExpanded}
        setVisionsConfusExpanded={setVisionsConfusExpanded}
        setVisionsUnlockAnim={setVisionsUnlockAnim}
        setVisionsIsFreePractice={setVisionsIsFreePractice}
        setSentenceExercises={setSentenceExercises}
        setSentenceIndex={setSentenceIndex}
        setSentenceResults={setSentenceResults}
        setSentenceForgeMode={setSentenceForgeMode}
        setSentenceAnswer={setSentenceAnswer}
        setSentenceFeedback={setSentenceFeedback}
        setOrderingPlaced={setOrderingPlaced}
        setExtensionStep={setExtensionStep}
        setExtensionStepFeedback={setExtensionStepFeedback}
        setExtensionHadError={setExtensionHadError}
        setTransformPlaced={setTransformPlaced}
        setForgeCheckpoint={setForgeCheckpoint}
        forgeExerciseStartRef={forgeExerciseStartRef}
        dailyGoalMinutes={dailyGoalMinutes}
        setDailyGoalMinutes={(v) => { setDailyGoalMinutes(v); try { localStorage.setItem('hanzi_daily_goal_minutes', String(v)); } catch {} }}
        userRole={userRole}
        onRoleChange={handleSetUserRole}
        classId={classId}
        onClassIdSet={handleSetClassId}
      />
      {/* Feedback modal — must render at menu level since MainMenu returns early */}
      {showFeedback && (
        <div className="fixed inset-0 flex items-center justify-center z-[200]" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowFeedback(false)}>
          <div className="rounded-xl p-5 w-80 max-w-[90vw]" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>Send Feedback</h3>
              <button onClick={() => setShowFeedback(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
            </div>
            {feedbackSent ? (
              <div className="text-center py-4">
                <p style={{ fontSize: '24px', marginBottom: '8px' }}>🙏</p>
                <p style={{ fontSize: '12px', color: '#a0d0b0', marginBottom: '4px' }}>Thanks for your feedback!</p>
                <p style={{ fontSize: '10px', color: '#6a5a4a' }}>Your message has been sent.</p>
                <button onClick={() => setShowFeedback(false)} className="mt-4 px-4 py-1.5 rounded text-xs font-bold" style={{ background: '#3a2a1a', color: '#c8a050', border: '1px solid #4a3a2a' }}>Close</button>
              </div>
            ) : (
              <>
                <p style={{ fontSize: '10px', color: '#7a6a55', marginBottom: '10px', lineHeight: 1.5 }}>Bug reports, ideas, or anything on your mind — we read every message.</p>
                <textarea
                  value={feedbackText} onChange={e => setFeedbackText(e.target.value)}
                  placeholder="Write your feedback here..." rows={4}
                  className="w-full rounded-lg text-xs resize-none focus:outline-none"
                  style={{ background: '#1a120c', color: '#d4c4a0', border: '1px solid #3a2a1a', padding: '10px 12px', fontFamily: 'inherit', lineHeight: 1.6 }}
                  autoFocus autoComplete="off" data-lpignore="true" data-form-type="other"
                />
                <div className="flex items-center justify-between mt-3">
                  <span style={{ fontSize: '9px', color: '#4a3a2a' }}>{feedbackText.length}/1000</span>
                  <button
                    onClick={() => {
                      if (!feedbackText.trim() || feedbackText.length > 1000) return;
                      submitFeedback({
                        uid: user?.uid ?? null, text: feedbackText.trim(), appVersion: BUILD_HASH,
                        source: feedbackSource, stage: stageNum,
                        words: Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length,
                        hsk: hskLevels ? hskLevels.map((on, i) => on ? i + 1 : null).filter(Boolean).join('+') : 'auto',
                        platform: isMobile ? 'mobile' : 'desktop',
                        displayName: user?.displayName || (isGuest ? 'guest' : 'anon'),
                      }).then(() => setFeedbackSent(true)).catch(err => { console.error('Feedback submit failed:', err); alert('Failed to send. Please try again.'); });
                    }}
                    disabled={!feedbackText.trim() || feedbackText.length > 1000}
                    className="px-5 py-1.5 rounded text-xs font-bold transition-all"
                    style={{ background: feedbackText.trim() && feedbackText.length <= 1000 ? '#a52422' : '#2a1a12', color: feedbackText.trim() && feedbackText.length <= 1000 ? '#f5e6d0' : '#5a4a3a', border: 'none', cursor: feedbackText.trim() && feedbackText.length <= 1000 ? 'pointer' : 'not-allowed' }}
                  >Send</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      </>
    );
  }

  // VOCABULARY SCREEN — Only studied words, grouped by HSK level
  // ============================================================
  if (gameState === 'vocabulary') {
    const searchLower = vocabSearch.toLowerCase().trim();
    const searchNorm = stripTones(vocabSearch.trim());
    const isStudied = (v) => srsMap[v.id]?.lastSeen > 0;
    const totalStudied = ALL_VOCAB.filter(isStudied).length;

    // Filter vocab: show ALL words (locked ones are dimmed + tappable to unlock)
    let filtered = ALL_VOCAB.slice();
    if (vocabLockFilter === 'unlocked') filtered = filtered.filter(isStudied);
    if (vocabLockFilter === 'locked') filtered = filtered.filter(v => !isStudied(v));
    if (vocabHskFilter === -1) filtered = filtered.filter(v => v.hsk === 0);
    else if (vocabHskFilter > 0) filtered = filtered.filter(v => v.hsk === vocabHskFilter);
    if (vocabTypeFilter) filtered = filtered.filter(v => v.type === vocabTypeFilter);
    if (vocabTopicFilter) filtered = filtered.filter(v => v.topics && v.topics.includes(vocabTopicFilter));
    if (searchLower) {
      filtered = filtered.filter(v =>
        v.hanzi.includes(searchLower) ||
        v.english.toLowerCase().includes(searchLower) ||
        stripTones(v.pinyin).includes(searchNorm)
      );
    }

    // Sort within each level (or globally if sorting is active)
    // Granular sort score: composite of all 3 skill tracks
    const getSortScore = (v) => {
      const entry = srsMap[v.id];
      if (!entry) return 0;
      if (isMultiEntry(entry)) {
        const r = entry.recall, g = entry.reading, l = entry.listening;
        return ((r.repetitions + g.repetitions + l.repetitions) / 3) * 1000
          + ((r.easeFactor + g.easeFactor + l.easeFactor) / 3) * 100
          + ((r.interval + g.interval + l.interval) / 3);
      }
      return (entry.repetitions || 0) * 1000 + (entry.easeFactor || 2.5) * 100 + (entry.interval || 0);
    };
    if (vocabSort === 'alpha') filtered.sort((a, b) => a.pinyin.localeCompare(b.pinyin));
    else if (vocabSort === 'alpha-desc') filtered.sort((a, b) => b.pinyin.localeCompare(a.pinyin));
    else if (vocabSort === 'mastery') filtered.sort((a, b) => getSortScore(a) - getSortScore(b) || a.pinyin.localeCompare(b.pinyin));
    else if (vocabSort === 'mastery-desc') filtered.sort((a, b) => getSortScore(b) - getSortScore(a) || a.pinyin.localeCompare(b.pinyin));

    // Group by HSK level (0 = off-HSK "Extra" words)
    const byLevel = {};
    for (const v of filtered) {
      const lvl = v.hsk ?? 1;
      if (!byLevel[lvl]) byLevel[lvl] = [];
      byLevel[lvl].push(v);
    }
    const levels = Object.keys(byLevel).sort((a, b) => (a === '0' ? 99 : a) - (b === '0' ? 99 : b));

    // Flat ordered list for modal swipe navigation (respects current sort + filters)
    const flatVocabList = levels.flatMap(lvl => byLevel[lvl]);
    flatVocabListRef.current = flatVocabList;

    // HSK level totals for progress bars
    const hskTotals = {};
    for (const v of ALL_VOCAB) {
      const lvl = v.hsk ?? 1;
      hskTotals[lvl] = (hskTotals[lvl] || 0) + 1;
    }
    const hskStudied = {};
    for (const v of ALL_VOCAB) {
      if (isStudied(v)) {
        const lvl = v.hsk ?? 1;
        hskStudied[lvl] = (hskStudied[lvl] || 0) + 1;
      }
    }

    const levelColors = {
      0: { bg: 'bg-stone-800/40', border: 'border-stone-600/60', badge: 'bg-stone-600 text-stone-200', bar: 'bg-stone-400', text: 'text-stone-400' },
      1: { bg: 'bg-emerald-900/40', border: 'border-emerald-700/60', badge: 'bg-emerald-700 text-emerald-100', bar: 'bg-emerald-500', text: 'text-emerald-400' },
      2: { bg: 'bg-sky-900/40', border: 'border-sky-700/60', badge: 'bg-sky-700 text-sky-100', bar: 'bg-sky-500', text: 'text-sky-400' },
      3: { bg: 'bg-violet-900/40', border: 'border-violet-700/60', badge: 'bg-violet-700 text-violet-100', bar: 'bg-violet-500', text: 'text-violet-400' },
    };

    return (
      <div className="w-screen h-[100dvh] bg-gradient-to-b from-stone-950 to-stone-900 flex flex-col overflow-hidden relative" style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {/* ═══ HEADER — Three-zone layout ═══ */}
        <div className="px-3 md:px-6 lg:px-8 pt-2.5 md:pt-4 lg:pt-5 pb-2 md:pb-3 lg:pb-4 shrink-0 max-w-7xl lg:max-w-[1100px] mx-auto w-full space-y-2 md:space-y-3 lg:space-y-4">

          {/* ── Zone 1: Navigation bar ── */}
          <div className="flex items-center gap-2 md:gap-3 lg:gap-4">
            {/* Back arrow */}
            <button onClick={() => { setGameState('menu'); setVocabSearch(''); setVocabHskFilter(0); setVocabTypeFilter(''); setVocabTopicFilter(''); setVocabSort('default'); setVocabLockFilter('unlocked'); setVocabTab('words'); setVocabDetail(null); setVocabDetailOrigin(null); setGrammarFilter('all'); setGrammarExpandedKey(null); }} className="p-1.5 md:p-2 lg:p-2.5 -ml-1.5 rounded-lg text-stone-500 hover:text-stone-200 hover:bg-stone-800/60 transition-all" aria-label="Back to menu">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 md:w-5 md:h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M17 10a.75.75 0 01-.75.75H5.612l4.158 3.96a.75.75 0 11-1.04 1.08l-5.5-5.25a.75.75 0 010-1.08l5.5-5.25a.75.75 0 111.04 1.08L5.612 9.25H16.25A.75.75 0 0117 10z" clipRule="evenodd" /></svg>
            </button>

            {/* Segmented tab control */}
            <div className="flex bg-stone-800/80 rounded-full p-0.5 md:p-1 lg:p-1.5 gap-0.5">
              <button onClick={() => setVocabTab('words')} className={`px-3 md:px-4 lg:px-5 py-1 md:py-1.5 lg:py-2 rounded-full text-xs md:text-sm lg:text-base font-semibold transition-all duration-150 ${vocabTab === 'words' ? 'bg-stone-700 text-amber-400 shadow-sm' : 'text-stone-500 hover:text-stone-300'}`}>Words</button>
              <button onClick={() => setVocabTab('grammar')} className={`px-3 md:px-4 lg:px-5 py-1 md:py-1.5 lg:py-2 rounded-full text-xs md:text-sm lg:text-base font-semibold transition-all duration-150 ${vocabTab === 'grammar' ? 'bg-stone-700 text-violet-400 shadow-sm' : 'text-stone-500 hover:text-stone-300'}`}>Grammar</button>
              {/* BATTLE CRIES TAB DISABLED — remove comment to restore
              <button onClick={() => setVocabTab('cries')} className={`px-3 md:px-4 lg:px-5 py-1 md:py-1.5 lg:py-2 rounded-full text-xs md:text-sm lg:text-base font-semibold transition-all duration-150 ${vocabTab === 'cries' ? 'bg-stone-700 text-red-400 shadow-sm' : 'text-stone-500 hover:text-stone-300'}`}>Battle Cries</button>
              */}
            </div>

            {/* Word count — pushed right */}
            <div className="ml-auto">
              {vocabTab === 'words' && (
                <span className="text-stone-500 text-xs md:text-sm lg:text-base tabular-nums">{totalStudied}<span className="text-stone-700 mx-0.5">/</span>{ALL_VOCAB.length}</span>
              )}
              {vocabTab === 'grammar' && (() => {
                const totalGrammar = Object.keys(PARTICLE_GRAMMAR).length + Object.keys(PREPOSITION_GRAMMAR).length + HSK_GRAMMAR.length;
                const unlockedWords = [...Object.keys(PARTICLE_GRAMMAR), ...Object.keys(PREPOSITION_GRAMMAR)].filter(h => {
                  const ids = HANZI_TO_IDS[h];
                  return ids ? ids.some(id => srsMap[id]?.lastSeen > 0) : srsMap[h]?.lastSeen > 0;
                }).length;
                const unlockedTopics = HSK_GRAMMAR.filter(t => totalStudied >= t.wordsRequired).length;
                return <span className="text-stone-500 text-xs md:text-sm lg:text-base tabular-nums">{unlockedWords + unlockedTopics}<span className="text-stone-700 mx-0.5">/</span>{totalGrammar}</span>;
              })()}
              {/* BATTLE CRIES COUNT DISABLED — remove comment to restore
              {vocabTab === 'cries' && (
                <span className="text-stone-500 text-xs md:text-sm lg:text-base tabular-nums">{encounteredDialogues.length}<span className="text-stone-700 mx-0.5">/</span>{ENEMY_DIALOGUES.length}</span>
              )}
              */}
            </div>
          </div>

          {/* ── Zone 2: Search + inline HSK/Type filters (mobile) ── */}
          {vocabTab === 'words' && (
            <div className="flex items-center gap-1.5 md:block">
              <div className="relative flex-1 min-w-0 md:flex-initial">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="absolute left-2.5 md:left-3 lg:left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 lg:w-5 lg:h-5 text-stone-600 pointer-events-none"><path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" /></svg>
                <input
                  type="search"
                  placeholder="Search"
                  value={vocabSearch}
                  onChange={(e) => setVocabSearch(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  data-lpignore="true"
                  data-form-type="other"
                  className="w-full bg-stone-800/50 border border-stone-700/30 rounded-lg pl-8 md:pl-10 lg:pl-12 pr-8 py-1.5 md:py-2.5 lg:py-3 text-stone-200 text-xs md:text-base lg:text-lg placeholder-stone-600 focus:outline-none focus:border-amber-500/50 focus:ring-1 focus:ring-amber-500/20 transition-all"
                />
                {vocabSearch && (
                  <button onClick={() => setVocabSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-300 transition-colors p-0.5">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5 md:w-4 md:h-4"><path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" /></svg>
                  </button>
                )}
              </div>
              {/* HSK pill — inline on mobile, hidden on md+ */}
              <div className="relative shrink-0 md:hidden">
                <div className={`pointer-events-none flex items-center gap-0.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-all duration-150 ${vocabHskFilter !== 0 ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`}>
                  {vocabHskFilter === -1 ? 'Extra' : vocabHskFilter > 0 ? `HSK ${vocabHskFilter}` : 'HSK'}<span className="text-[8px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabHskFilter} onChange={(e) => setVocabHskFilter(Number(e.target.value))} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value={0}>All HSK</option>
                  <option value={1}>HSK 1</option>
                  <option value={2}>HSK 2</option>
                  <option value={3}>HSK 3</option>
                  <option value={-1}>Extra</option>
                </select>
              </div>
              {/* Type pill — inline on mobile, hidden on md+ */}
              {(() => {
                const studiedTypes = [...new Set(ALL_VOCAB.filter(isStudied).map(v => v.type).filter(Boolean))];
                const typeCounts = {};
                ALL_VOCAB.filter(isStudied).forEach(v => { if (v.type) typeCounts[v.type] = (typeCounts[v.type] || 0) + 1; });
                studiedTypes.sort((a, b) => (typeCounts[b] || 0) - (typeCounts[a] || 0));
                if (studiedTypes.length === 0) return null;
                const activeAccent = vocabTypeFilter && TYPE_STYLES[vocabTypeFilter]?.accent;
                return (
                  <div className="relative shrink-0 md:hidden">
                    <div className={`pointer-events-none flex items-center gap-0.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-all duration-150 ${vocabTypeFilter ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`} style={activeAccent ? { borderColor: activeAccent + '60', color: activeAccent, backgroundColor: activeAccent + '15' } : undefined}>
                      {vocabTypeFilter ? (TYPE_STYLES[vocabTypeFilter]?.label.split(' ').slice(1).join(' ') || vocabTypeFilter) : 'Type'}<span className="text-[8px] ml-0.5 opacity-60">▾</span>
                    </div>
                    <select value={vocabTypeFilter} onChange={(e) => setVocabTypeFilter(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                      <option value="">All Types</option>
                      {studiedTypes.map(t => (
                        <option key={t} value={t}>{(TYPE_STYLES[t]?.label.split(' ').slice(1).join(' ') || t)} ({typeCounts[t]})</option>
                      ))}
                    </select>
                  </div>
                );
              })()}
            </div>
          )}

          {/* ── Zone 3: Filter strip (words tab only) ── */}
          {vocabTab === 'words' && (
            <div className="flex items-center gap-1.5 md:gap-2 lg:gap-3 overflow-x-auto scrollbar-hide -mx-3 px-3 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
              {/* HSK level pill — desktop only (mobile has it inline with search) */}
              <div className="relative shrink-0 hidden md:block">
                <div className={`pointer-events-none flex items-center gap-1 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabHskFilter !== 0 ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`}>
                  {vocabHskFilter === -1 ? 'Extra' : vocabHskFilter > 0 ? `HSK ${vocabHskFilter}` : 'All HSK'}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabHskFilter} onChange={(e) => setVocabHskFilter(Number(e.target.value))} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value={0}>All HSK</option>
                  <option value={1}>HSK 1</option>
                  <option value={2}>HSK 2</option>
                  <option value={3}>HSK 3</option>
                  <option value={-1}>Extra</option>
                </select>
              </div>

              {/* Type filter pill — desktop only (mobile has it inline with search) */}
              {(() => {
                const studiedTypes = [...new Set(ALL_VOCAB.filter(isStudied).map(v => v.type).filter(Boolean))];
                const typeCounts = {};
                ALL_VOCAB.filter(isStudied).forEach(v => { if (v.type) typeCounts[v.type] = (typeCounts[v.type] || 0) + 1; });
                studiedTypes.sort((a, b) => (typeCounts[b] || 0) - (typeCounts[a] || 0));
                if (studiedTypes.length === 0) return null;
                const activeAccent = vocabTypeFilter && TYPE_STYLES[vocabTypeFilter]?.accent;
                return (
                  <div className="relative shrink-0 hidden md:block">
                    <div className={`pointer-events-none flex items-center gap-1 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabTypeFilter ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`} style={activeAccent ? { borderColor: activeAccent + '60', color: activeAccent, backgroundColor: activeAccent + '15' } : undefined}>
                      {vocabTypeFilter ? (TYPE_STYLES[vocabTypeFilter]?.label.split(' ').slice(1).join(' ') || vocabTypeFilter) : 'All Types'}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                    </div>
                    <select value={vocabTypeFilter} onChange={(e) => setVocabTypeFilter(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                      <option value="">All Types</option>
                      {studiedTypes.map(t => (
                        <option key={t} value={t}>{(TYPE_STYLES[t]?.label.split(' ').slice(1).join(' ') || t)} ({typeCounts[t]})</option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              {/* Topic filter pill */}
              <div className="relative shrink-0">
                <div className={`pointer-events-none flex items-center gap-1 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabTopicFilter ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`}>
                  {vocabTopicFilter ? `${TOPIC_DEFS[vocabTopicFilter]?.icon || ''} ${TOPIC_DEFS[vocabTopicFilter]?.name || vocabTopicFilter}` : 'All Topics'}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabTopicFilter} onChange={(e) => setVocabTopicFilter(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value="">All Topics</option>
                  {Object.entries(TOPIC_DEFS)
                    .sort((a, b) => (TOPIC_MAP[b[0]]?.length || 0) - (TOPIC_MAP[a[0]]?.length || 0))
                    .map(([id, def]) => (
                    <option key={id} value={id}>{def.icon} {def.name} ({TOPIC_MAP[id]?.length || 0})</option>
                  ))}
                </select>
              </div>

              {/* Sort pill */}
              <div className="relative shrink-0">
                <div className={`pointer-events-none flex items-center gap-1 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabSort !== 'default' ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`}>
                  {{ default: 'Unsorted', alpha: 'A → Z', 'alpha-desc': 'Z → A', 'mastery-desc': 'Best ↓', mastery: 'Weak ↓' }[vocabSort]}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabSort} onChange={(e) => setVocabSort(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value="default">Unsorted</option>
                  <option value="alpha">A → Z</option>
                  <option value="alpha-desc">Z → A</option>
                  <option value="mastery-desc">Best ↓</option>
                  <option value="mastery">Weak ↓</option>
                </select>
              </div>

              {/* Lock toggle pill */}
              <button
                onClick={() => setVocabLockFilter(f => f === 'unlocked' ? 'locked' : f === 'locked' ? 'all' : 'unlocked')}
                className={`shrink-0 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabLockFilter === 'all' ? 'bg-stone-800/60 border-stone-700/30 text-stone-500 hover:text-stone-300' : vocabLockFilter === 'unlocked' ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-700/40 border-stone-500/40 text-stone-300'}`}
                title={vocabLockFilter === 'all' ? 'Showing all words' : vocabLockFilter === 'unlocked' ? 'Showing unlocked only' : 'Showing locked only'}
              >{vocabLockFilter === 'all' ? '🌐 All' : vocabLockFilter === 'unlocked' ? '🔓 Unlocked' : '🔒 Locked'}</button>

              {/* Clear + results count (when filters active) */}
              {(vocabSearch || vocabHskFilter > 0 || vocabTypeFilter || vocabTopicFilter) && (
                <button
                  onClick={() => { setVocabSearch(''); setVocabHskFilter(0); setVocabTypeFilter(''); setVocabTopicFilter(''); setVocabSort('default'); setVocabLockFilter('unlocked'); }}
                  className="shrink-0 text-stone-500 hover:text-stone-300 text-[11px] md:text-xs lg:text-sm transition-colors whitespace-nowrap order-first"
                >Clear</button>
              )}
              {(vocabSearch || vocabHskFilter > 0 || vocabTypeFilter || vocabTopicFilter) && (
                <span className="text-stone-600 text-[11px] md:text-xs lg:text-sm tabular-nums whitespace-nowrap ml-auto shrink-0">{filtered.length} 🔍</span>
              )}
            </div>
          )}
        </div>

        {/* Separator — gradient fade */}
        <div className="h-px bg-gradient-to-r from-transparent via-stone-700/30 to-transparent" />

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-2 md:px-6 lg:px-8 pb-2 md:pb-4 lg:pb-6">
          {vocabTab === 'grammar' ? (
            /* ===== GRAMMAR TAB — HSK-grouped, matches Words tab ===== */
            (() => {
              // Unlock helpers
              const isWordUnlocked = (hanzi) => {
                const ids = HANZI_TO_IDS[hanzi];
                return ids ? ids.some(id => srsMap[id]?.lastSeen > 0) : srsMap[hanzi]?.lastSeen > 0;
              };
              const isTopicUnlocked = (t) => totalStudied >= t.wordsRequired;

              // HSK-level themes — explicit class strings for Tailwind static analysis
              const HSK_THEMES = {
                1: {
                  borderTop: 'border-t border-emerald-800/30', label: 'text-emerald-300/80',
                  btn: 'bg-emerald-800/40 hover:bg-emerald-700/50 text-emerald-300',
                  py: 'text-emerald-300/60', title: 'text-emerald-300',
                  card: 'bg-emerald-950/30 border border-emerald-800/40',
                  hoverCard: 'hover:border-emerald-700/50',
                },
                2: {
                  borderTop: 'border-t border-sky-800/30', label: 'text-sky-300/80',
                  btn: 'bg-sky-800/40 hover:bg-sky-700/50 text-sky-300',
                  py: 'text-sky-300/60', title: 'text-sky-300',
                  card: 'bg-sky-950/30 border border-sky-800/40',
                  hoverCard: 'hover:border-sky-700/50',
                },
                3: {
                  borderTop: 'border-t border-violet-800/30', label: 'text-violet-300/80',
                  btn: 'bg-violet-800/40 hover:bg-violet-700/50 text-violet-300',
                  py: 'text-violet-300/60', title: 'text-violet-300',
                  card: 'bg-violet-950/30 border border-violet-800/40',
                  hoverCard: 'hover:border-violet-700/50',
                },
              };

              // Type badge styles
              const TYPE_BADGES = {
                topic: { label: 'Pattern', cls: 'bg-amber-800/40 text-amber-300/80' },
                particle: { label: '助词', cls: 'bg-rose-800/40 text-rose-300/80' },
                preposition: { label: '介词', cls: 'bg-cyan-800/40 text-cyan-300/80' },
              };

              // Build unified grammar list
              const allGrammar = [
                ...Object.entries(PARTICLE_GRAMMAR).map(([hanzi, g]) => ({ kind: 'particle', hanzi, hsk: g.hsk || 1, data: g })),
                ...Object.entries(PREPOSITION_GRAMMAR).map(([hanzi, g]) => ({ kind: 'preposition', hanzi, hsk: g.hsk || 1, data: g })),
                ...HSK_GRAMMAR.map(t => ({ kind: 'topic', hanzi: null, hsk: t.hsk || 1, data: t })),
              ];

              // Apply filters
              const filtered = allGrammar.filter(item => {
                if (grammarHskFilter > 0 && item.hsk !== grammarHskFilter) return false;
                if (grammarFilter === 'topics' && item.kind !== 'topic') return false;
                if (grammarFilter === 'particles' && item.kind !== 'particle') return false;
                if (grammarFilter === 'prepositions' && item.kind !== 'preposition') return false;
                return true;
              });

              // Group by HSK level
              const byHsk = {};
              filtered.forEach(item => {
                if (!byHsk[item.hsk]) byHsk[item.hsk] = [];
                byHsk[item.hsk].push(item);
              });
              const hskLevels = Object.keys(byHsk).map(Number).sort();

              // Sort within each level: unlocked first, then locked
              hskLevels.forEach(lvl => {
                byHsk[lvl].sort((a, b) => {
                  const aUnlocked = a.kind === 'topic' ? isTopicUnlocked(a.data) : isWordUnlocked(a.hanzi);
                  const bUnlocked = b.kind === 'topic' ? isTopicUnlocked(b.data) : isWordUnlocked(b.hanzi);
                  if (aUnlocked && !bUnlocked) return -1;
                  if (!aUnlocked && bUnlocked) return 1;
                  // Within same unlock status: topics first, then particles, then prepositions
                  const kindOrder = { topic: 0, particle: 1, preposition: 2 };
                  return (kindOrder[a.kind] || 0) - (kindOrder[b.kind] || 0);
                });
              });

              // Progress per HSK level (from all grammar, not just filtered)
              const hskProgress = {};
              [1, 2, 3].forEach(lvl => {
                const itemsInLevel = allGrammar.filter(item => item.hsk === lvl);
                const unlockedInLevel = itemsInLevel.filter(item =>
                  item.kind === 'topic' ? isTopicUnlocked(item.data) : isWordUnlocked(item.hanzi)
                );
                hskProgress[lvl] = { unlocked: unlockedInLevel.length, total: itemsInLevel.length };
              });

              // Shared expanded content renderer
              const renderExpanded = (g, theme) => (
                <div className={`px-3 md:px-4 lg:px-5 pb-3 md:pb-4 lg:pb-5 pt-0 space-y-2 md:space-y-3 lg:space-y-4 ${theme.borderTop}`}>
                  <div className="pt-2">
                    <div className={`${theme.label} text-[10px] md:text-xs lg:text-sm font-bold mb-1`}>Pattern</div>
                    <div className="text-stone-300 text-xs md:text-sm lg:text-base font-medium" style={{ fontFamily: "'Cinzel', serif" }}>{g.pattern}</div>
                  </div>
                  <div>
                    <div className={`${theme.label} text-[10px] md:text-xs lg:text-sm font-bold mb-1`}>Tip</div>
                    <div className="text-stone-400 text-[10px] md:text-sm lg:text-base leading-relaxed">{g.tip}</div>
                  </div>
                  {g.examples?.length > 0 && (
                    <div>
                      <div className={`${theme.label} text-[10px] md:text-xs lg:text-sm font-bold mb-1`}>Examples</div>
                      <div className="space-y-1.5 md:space-y-2 lg:space-y-3">
                        {g.examples.map((ex, i) => (
                          <div key={i} className="bg-stone-900/50 rounded-md px-2.5 md:px-3 lg:px-4 py-1.5 md:py-2 lg:py-3 flex items-start gap-2 lg:gap-3">
                            <button
                              onClick={(e) => { e.stopPropagation(); speakChineseMale(ex.zh); }}
                              className={`shrink-0 w-6 h-6 md:w-8 md:h-8 lg:w-10 lg:h-10 rounded-full ${theme.btn} flex items-center justify-center text-[10px] md:text-sm lg:text-base mt-0.5 transition-colors`}
                            ><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 md:w-4 md:h-4 lg:w-5 lg:h-5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                            <div className="min-w-0">
                              <div className="text-white text-sm md:text-base lg:text-lg font-medium" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ex.zh}</div>
                              <div className={`${theme.py} text-[10px] md:text-xs lg:text-sm`}>{ex.py}</div>
                              <div className="text-stone-500 text-[10px] md:text-xs lg:text-sm">{ex.en}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );

              // Render a single grammar item card
              const renderGrammarCard = (item) => {
                const theme = HSK_THEMES[item.hsk] || HSK_THEMES[1];
                const badge = TYPE_BADGES[item.kind];

                if (item.kind === 'topic') {
                  const topic = item.data;
                  const unlocked = isTopicUnlocked(topic);
                  const key = `t_${topic.id}`;
                  const isExpanded = grammarExpandedKey === key;
                  const remaining = topic.wordsRequired - totalStudied;
                  return (
                    <div
                      key={key}
                      className={`${theme.card} rounded-lg md:rounded-xl overflow-hidden transition-all ${unlocked ? `cursor-pointer ${theme.hoverCard}` : 'opacity-40'}`}
                      onClick={unlocked ? () => setGrammarExpandedKey(isExpanded ? null : key) : undefined}
                    >
                      <div className="px-3 md:px-4 lg:px-5 py-2 md:py-3 lg:py-4 flex items-center gap-2 md:gap-3 lg:gap-4">
                        <span className={`text-[8px] md:text-[10px] lg:text-xs font-bold px-1.5 lg:px-2 py-0.5 lg:py-1 rounded shrink-0 ${badge.cls}`}>{badge.label}</span>
                        <div className="flex-1 min-w-0">
                          <div className={`${theme.title} text-xs md:text-sm lg:text-base font-medium`}>{topic.title}</div>
                          {unlocked
                            ? <div className="text-stone-500 text-[10px] md:text-xs lg:text-sm truncate">{topic.pattern}</div>
                            : <div className="text-stone-700 text-[10px] md:text-xs lg:text-sm">Study {remaining} more word{remaining !== 1 ? 's' : ''} to unlock</div>
                          }
                        </div>
                        {unlocked
                          ? <span className={`text-stone-600 text-xs md:text-base lg:text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▾</span>
                          : <span className="text-stone-700 text-xs lg:text-sm">🔒</span>
                        }
                      </div>
                      {isExpanded && unlocked && renderExpanded(topic, theme)}
                    </div>
                  );
                }

                // Particle or preposition card
                const { hanzi, data: g } = item;
                const unlocked = isWordUnlocked(hanzi);
                const key = `${item.kind[0]}_${hanzi}`;
                const isExpanded = grammarExpandedKey === key;
                return (
                  <div
                    key={key}
                    className={`${theme.card} rounded-lg md:rounded-xl overflow-hidden transition-all ${unlocked ? `cursor-pointer ${theme.hoverCard}` : 'opacity-40'}`}
                    onClick={unlocked ? () => setGrammarExpandedKey(isExpanded ? null : key) : undefined}
                  >
                    <div className="px-3 md:px-4 lg:px-5 py-2 md:py-3 lg:py-4 flex items-center gap-2 md:gap-3 lg:gap-4">
                      <span className="text-xl md:text-3xl lg:text-4xl font-bold text-white shrink-0" style={{ fontFamily: "'Noto Serif SC', serif" }}>{hanzi}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[8px] md:text-[10px] lg:text-xs font-bold px-1.5 lg:px-2 py-0.5 lg:py-1 rounded shrink-0 ${badge.cls}`}>{badge.label}</span>
                          <span className={`${theme.title} text-xs md:text-sm lg:text-base font-medium`}>{g.function}</span>
                        </div>
                        {unlocked
                          ? <div className="text-stone-500 text-[10px] md:text-xs lg:text-sm truncate">{g.pattern}</div>
                          : <div className="text-stone-700 text-[10px] md:text-xs lg:text-sm">Study this word to unlock</div>
                        }
                      </div>
                      {unlocked
                        ? <span className={`text-stone-600 text-xs md:text-base lg:text-lg transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▾</span>
                        : <span className="text-stone-700 text-xs lg:text-sm">🔒</span>
                      }
                    </div>
                    {isExpanded && unlocked && renderExpanded(g, theme)}
                  </div>
                );
              };

              return (
                <div className="mt-2 max-w-7xl lg:max-w-[1100px] mx-auto space-y-3 lg:space-y-4">
                  {/* Filter dropdowns — matching Words tab style */}
                  <div className="flex items-center gap-1.5 md:gap-2 lg:gap-3">
                    <select
                      value={grammarHskFilter}
                      onChange={(e) => setGrammarHskFilter(Number(e.target.value))}
                      className="bg-stone-800/60 border border-stone-700/40 rounded-md px-1.5 md:px-3 lg:px-4 py-0.5 md:py-1.5 lg:py-2 text-[10px] md:text-sm lg:text-base text-stone-400 focus:outline-none focus:border-amber-500/40 transition-colors cursor-pointer"
                    >
                      <option value={0}>All HSK</option>
                      <option value={1}>HSK 1</option>
                      <option value={2}>HSK 2</option>
                      <option value={3}>HSK 3</option>
                    </select>
                    <select
                      value={grammarFilter}
                      onChange={(e) => setGrammarFilter(e.target.value)}
                      className="bg-stone-800/60 border border-stone-700/40 rounded-md px-1.5 md:px-3 lg:px-4 py-0.5 md:py-1.5 lg:py-2 text-[10px] md:text-sm lg:text-base text-stone-400 focus:outline-none focus:border-amber-500/40 transition-colors cursor-pointer"
                    >
                      <option value="all">All Types</option>
                      <option value="topics">Patterns</option>
                      <option value="particles">Particles</option>
                      <option value="prepositions">Prepositions</option>
                    </select>
                    {(grammarHskFilter > 0 || grammarFilter !== 'all') && (
                      <button
                        onClick={() => { setGrammarHskFilter(0); setGrammarFilter('all'); }}
                        className="text-stone-600 hover:text-stone-400 text-[9px] md:text-sm lg:text-base transition-colors ml-auto"
                      >Clear</button>
                    )}
                  </div>

                  {/* HSK-level groups with sticky headers + progress bars */}
                  {hskLevels.map(lvl => {
                    const items = byHsk[lvl];
                    const progress = hskProgress[lvl];
                    const pct = progress.total > 0 ? Math.round((progress.unlocked / progress.total) * 100) : 0;
                    const c = levelColors[lvl] || levelColors[1];
                    const theme = HSK_THEMES[lvl] || HSK_THEMES[1];

                    return (
                      <div key={lvl} className="mb-3 lg:mb-5">
                        <div className="flex items-center gap-2 md:gap-3 lg:gap-4 mb-1.5 md:mb-2 lg:mb-3 sticky top-0 bg-stone-950 py-1.5 md:py-2 lg:py-3 px-1 md:px-2 lg:px-3 z-10">
                          <span className={`${c.badge} text-[10px] md:text-sm lg:text-base font-bold px-2 md:px-3 lg:px-4 py-0.5 md:py-1 lg:py-1.5 rounded`}>{lvl === '0' ? 'Extra' : `HSK ${lvl}`}</span>
                          <div className="flex-1 h-1.5 md:h-3 lg:h-4 bg-stone-800 rounded-full overflow-hidden">
                            <div className={`h-full ${c.bar} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-stone-500 text-[10px] md:text-sm lg:text-base">{progress.unlocked}/{progress.total}</span>
                        </div>
                        <div className="space-y-1.5 md:space-y-2 lg:space-y-3">
                          {items.map(item => renderGrammarCard(item))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()
          ) : /* BATTLE CRIES DISABLED — change 'false &&' to restore */ (false && vocabTab === 'cries') ? (
            /* ===== BATTLE CRIES TAB ===== */
            encounteredDialogues.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-stone-500">
                <p className="text-2xl lg:text-3xl mb-2">⚔️</p>
                <p className="text-sm lg:text-base">No battle cries collected yet</p>
                <p className="text-[10px] lg:text-sm mt-1">Defeat enemies to discover their battle cries!</p>
              </div>
            ) : (
              <div className={`grid gap-1.5 md:gap-2 lg:gap-3 mt-2 max-w-7xl lg:max-w-[1100px] mx-auto ${isPortrait ? 'grid-cols-1' : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'}`}>
                {encounteredDialogues.map((d, i) => (
                  <div
                    key={i}
                    className="bg-red-950/30 border border-red-800/40 rounded md:rounded-lg lg:rounded-xl px-2.5 md:px-4 lg:px-5 py-1.5 md:py-2.5 lg:py-3.5 flex items-center gap-2 md:gap-3 lg:gap-4"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-base md:text-2xl lg:text-3xl font-bold text-white leading-tight">{d.hanzi}</div>
                      <div className="text-[10px] md:text-base lg:text-lg text-red-300 leading-tight">{d.pinyin}</div>
                      <div className="text-[9px] md:text-sm lg:text-base text-stone-400 leading-tight truncate">{d.english}</div>
                    </div>
                    <button
                      onClick={() => speakChineseMale(d.hanzi)}
                      className="shrink-0 w-7 h-7 md:w-11 md:h-11 lg:w-12 lg:h-12 rounded-full bg-red-800/50 hover:bg-red-700/60 flex items-center justify-center text-red-200 text-sm md:text-lg lg:text-xl transition-colors"
                    ><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 md:w-5 md:h-5 lg:w-6 lg:h-6"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                  </div>
                ))}
              </div>
            )
          ) : (
            /* ===== WORDS TAB ===== */
            filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-stone-500">
                <p className="text-sm">{searchLower ? 'No words match your search' : 'Play stages to discover new words!'}</p>
              </div>
            ) : (
              <>
                {levels.map(lvl => {
                const words = byLevel[lvl];
                const studiedInLevel = hskStudied[lvl] || 0;
                const total = hskTotals[lvl] || words.length;
                const pct = Math.round((studiedInLevel / total) * 100);
                const c = levelColors[lvl] || levelColors[1];

                return (
                  <div key={lvl} className="mb-3 lg:mb-5">
                    <div className="flex items-center gap-2 md:gap-3 lg:gap-4 mb-1.5 md:mb-2 lg:mb-3 sticky top-0 bg-stone-950 py-1.5 md:py-2 lg:py-3 px-1 md:px-2 lg:px-3 z-10">
                      <span className={`${c.badge} text-[10px] md:text-sm lg:text-base font-bold px-2 md:px-3 lg:px-4 py-0.5 md:py-1 lg:py-1.5 rounded`}>{lvl === '0' ? 'Extra' : `HSK ${lvl}`}</span>
                      <div className="flex-1 h-1.5 md:h-3 lg:h-4 bg-stone-800 rounded-full overflow-hidden">
                        <div className={`h-full ${c.bar} rounded-full transition-all`} style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-stone-500 text-[10px] md:text-sm lg:text-base">{studiedInLevel}/{total}</span>
                    </div>

                    <div className={`grid gap-1 md:gap-2.5 lg:gap-3 ${isPortrait ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-3 sm:grid-cols-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6'}`}>
                      {words.map((v, i) => {
                        const studied = isStudied(v);
                        const mastery = getDisplayMastery(srsMap[v.id]);

                        return (
                          <div
                            key={i}
                            onTouchStart={(e) => {
                              if (!studied) return;
                              vocabLongPress.current.fired = false;
                              vocabLongPress.current.startX = e.touches[0].clientX;
                              vocabLongPress.current.startY = e.touches[0].clientY;
                              e.preventDefault();
                              vocabLongPress.current.timer = setTimeout(() => {
                                vocabLongPress.current.fired = true;
                                setBreakdownOpen(false); setVocabDetailOrigin(v); setVocabDetail(v);
                              }, 500);
                            }}
                            onTouchMove={(e) => {
                              const dx = e.touches[0].clientX - (vocabLongPress.current.startX || 0);
                              const dy = e.touches[0].clientY - (vocabLongPress.current.startY || 0);
                              if (Math.abs(dx) > 10 || Math.abs(dy) > 10) clearTimeout(vocabLongPress.current.timer);
                            }}
                            onTouchEnd={() => clearTimeout(vocabLongPress.current.timer)}
                            onClick={() => {
                              if (!studied) { setLockedWordPopup(v); return; }
                              if (vocabLongPress.current.fired) { vocabLongPress.current.fired = false; return; }
                              clearTimeout(vocabLongPress.current.timer);
                              setBreakdownOpen(false);
                              setVocabDetailOrigin(v);
                              setVocabDetail(v);
                            }}
                            className={`relative ${studied ? c.bg : 'bg-stone-900/40'} border ${studied ? c.border : 'border-stone-700/30'} rounded md:rounded-xl px-1.5 md:px-3.5 lg:px-4 py-1 md:py-3 lg:py-4 text-center cursor-pointer active:scale-95 transition-transform ${!studied ? 'opacity-50' : ''}`}
                            style={studied && v.type && TYPE_STYLES[v.type]?.accent ? { borderLeftWidth: '3px', borderLeftColor: TYPE_STYLES[v.type].accent + '80' } : undefined}
                          >
                            {!studied && <span className="absolute top-0.5 left-1 text-[8px] md:text-xs lg:text-sm opacity-60">🔒</span>}
                            {MULTI_MEANING.has(v.hanzi) && (() => {
                              const allIds = HANZI_TO_IDS[v.hanzi];
                              const unlockedCount = allIds.filter(id => srsMap[id]?.lastSeen > 0).length;
                              if (unlockedCount < 2) return null;
                              const thisIdx = allIds.indexOf(v.id);
                              const unlockedBefore = allIds.slice(0, thisIdx + 1).filter(id => srsMap[id]?.lastSeen > 0).length;
                              return <span className="absolute top-0.5 right-1 text-[7px] md:text-xs lg:text-sm text-amber-500/70 font-mono">{unlockedBefore}/{unlockedCount}</span>;
                            })()}
                            <div className={`font-bold leading-tight ${studied ? 'text-white' : 'text-stone-500'} ${v.hanzi.length <= 2 ? 'text-xl md:text-3xl lg:text-4xl xl:text-5xl' : v.hanzi.length === 3 ? 'text-base md:text-2xl lg:text-3xl xl:text-4xl' : 'text-sm md:text-xl lg:text-2xl xl:text-3xl'}`} style={{ fontFamily: "'Noto Serif SC', serif" }}>{v.hanzi}</div>
                            <div className={`text-xs md:text-base lg:text-lg xl:text-xl leading-tight truncate ${studied ? 'text-amber-300' : 'text-stone-600'}`}>{v.pinyin}</div>
                            <div className={`text-xs md:text-sm lg:text-base xl:text-lg leading-tight truncate ${studied ? 'text-stone-400' : 'text-stone-600'}`}>{v.english}</div>
                            {!studied && (
                              <div className="text-stone-600 text-[7px] md:text-xs lg:text-sm mt-0.5">tap to unlock</div>
                            )}
                            {/* Desktop mastery button — pointer:fine devices only */}
                            {studied && (
                              <button
                                className="absolute bottom-1 right-1 hidden [@media(hover:hover)]:flex items-center justify-center text-stone-600 hover:text-stone-400 transition-colors"
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.65rem', lineHeight: 1, padding: '2px' }}
                                onClick={(e) => { e.stopPropagation(); setBreakdownOpen(false); setVocabDetailOrigin(v); setVocabDetail(v); }}
                                title="View mastery details"
                              >◎</button>
                            )}
                            {/* Type + annotation indicators */}
                            <div className="flex justify-center items-center gap-1 mt-0.5 md:mt-1.5 lg:mt-2 flex-wrap">
                              {v.type && TYPE_STYLES[v.type] && (
                                <span className={`text-[7px] md:text-xs lg:text-sm px-1 md:px-2 lg:px-2.5 py-px md:py-0.5 rounded ${TYPE_STYLES[v.type].bg}`}>
                                  {TYPE_STYLES[v.type].label.split(' ').slice(1).join(' ')}
                                </span>
                              )}
                              {SEPARABLE_VERBS.has(v.hanzi) && <span className="text-[7px] md:text-xs lg:text-sm text-violet-400/80 font-medium" title="Separable verb">Separable</span>}
                              {SYNONYM_MAP.has(v.id) && <span className="text-[7px] md:text-xs lg:text-sm text-amber-500/70 font-medium" title="Has alternate form">Mutant</span>}
                            </div>
                            {/* Weakest skill badge removed */}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
                })}
              </>
            )
          )}
        </div>

        {/* ===== WORD DETAIL MODAL ===== */}

        {/* ===== GRAMMAR TIPS MODAL ===== */}
        {grammarTipOpen === 'separable' && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
            onClick={(e) => { if (e.target === e.currentTarget) setGrammarTipOpen(null); }}
          >
            <div className="bg-stone-950 border border-violet-700/40 rounded-2xl w-[92%] max-w-sm md:max-w-xl max-h-[80vh] overflow-y-auto shadow-2xl" style={{ animation: 'fadeInUp 0.25s ease-out' }}>
              <div className="px-4 md:px-6 pt-3 md:pt-4 pb-2 md:pb-3 flex items-center justify-between border-b border-stone-800/50">
                <div className="flex items-center gap-2 md:gap-3">
                  <span className="text-violet-300 font-bold text-sm md:text-lg">💡 Grammar Tip</span>
                  <span className="text-violet-400/60 text-xs md:text-sm">离合词</span>
                </div>
                <button onClick={() => setGrammarTipOpen(null)} className="text-stone-600 hover:text-stone-400 text-xs md:text-base transition-colors">✕</button>
              </div>
              <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4 text-stone-300 text-xs md:text-sm leading-relaxed">
                <div>
                  <h3 className="text-violet-300 font-bold text-sm md:text-lg mb-1 md:mb-2">Separable Verbs (离合词)</h3>
                  <p className="text-stone-400">These are verb-object compounds that <em>look</em> like single words but can be split apart in certain grammar patterns. The verb and object separate when other elements need to go between them.</p>
                </div>
                <div>
                  <h4 className="text-violet-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">Common Split Patterns</h4>
                  <div className="space-y-1.5 md:space-y-2">
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + 了 + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">Past tense: 吃了饭 (ate), 见了面 (met)</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + 过 + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">Experience: 见过面 (have met), 结过婚 (been married)</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + 不/不了 + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">Inability: 睡不着觉 (can't sleep), 帮不了忙 (can't help)</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + modifier + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">Insert quantity/adjective: 唱一首歌 (sing a song), 生他的气 (angry at him)</p>
                    </div>
                  </div>
                </div>
                <div>
                  <h4 className="text-violet-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">Key Rule</h4>
                  <p className="text-stone-400">You <strong className="text-stone-300">cannot</strong> put 了 <em>after</em> the whole word. Say 吃了饭, not 吃饭了. The aspect marker goes <em>between</em> the verb and object.</p>
                </div>
                <div className="bg-violet-950/40 border border-violet-500/20 rounded px-2.5 md:px-4 py-2 md:py-3">
                  <p className="text-violet-300/70 text-xs md:text-sm">Tip: When you see a Separable badge on a word, try making sentences where you split it — this is key to sounding natural in Chinese!</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===== WORD VARIANTS GRAMMAR TIP MODAL ===== */}
        {grammarTipOpen === 'synonym' && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
            onClick={(e) => { if (e.target === e.currentTarget) setGrammarTipOpen(null); }}
          >
            <div className="bg-stone-950 border border-amber-700/40 rounded-2xl w-[92%] max-w-sm md:max-w-xl max-h-[80vh] overflow-y-auto shadow-2xl" style={{ animation: 'fadeInUp 0.25s ease-out' }}>
              <div className="px-4 md:px-6 pt-3 md:pt-4 pb-2 md:pb-3 flex items-center justify-between border-b border-stone-800/50">
                <div className="flex items-center gap-2 md:gap-3">
                  <span className="text-amber-300 font-bold text-sm md:text-lg">💡 Grammar Tip</span>
                  <span className="text-amber-400/60 text-xs md:text-sm">词语变体</span>
                </div>
                <button onClick={() => setGrammarTipOpen(null)} className="text-stone-600 hover:text-stone-400 text-xs md:text-base transition-colors">✕</button>
              </div>
              <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4 text-stone-300 text-xs md:text-sm leading-relaxed">
                <div>
                  <h3 className="text-amber-300 font-bold text-sm md:text-lg mb-1 md:mb-2">Word Variants (词语变体)</h3>
                  <p className="text-stone-400">Chinese words often exist in <strong className="text-stone-300">short and long forms</strong>. Both are correct — the short form tends to be more casual and spoken, while the long form is clearer and more common in writing.</p>
                </div>
                <div>
                  <h4 className="text-amber-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">Common Patterns</h4>
                  <div className="space-y-1.5 md:space-y-2">
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-amber-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>Dropping a character</p>
                      <p className="text-stone-500 text-xs md:text-sm">记得→记 (remember), 觉得→觉 (feel), 认识→识 (know)</p>
                      <p className="text-stone-600 text-[11px] md:text-xs mt-0.5 italic">The shorter form is more informal and often used in fast speech.</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-amber-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>Adding a complement</p>
                      <p className="text-stone-500 text-xs md:text-sm">看→看见 (see/spot), 听→听见 (hear), 找→找到 (find)</p>
                      <p className="text-stone-600 text-[11px] md:text-xs mt-0.5 italic">The longer form adds a result complement emphasizing completion.</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-amber-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>Formal ↔ casual register</p>
                      <p className="text-stone-500 text-xs md:text-sm">牛奶→奶 (milk), 妈妈→妈 (mom), 爸爸→爸 (dad)</p>
                      <p className="text-stone-600 text-[11px] md:text-xs mt-0.5 italic">Shortened forms are intimate or colloquial; full forms are neutral.</p>
                    </div>
                  </div>
                </div>
                <div>
                  <h4 className="text-amber-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">What's NOT a variant</h4>
                  <p className="text-stone-400">Adding <strong className="text-stone-300">子/儿/们</strong> usually changes the word's meaning or register, so these are tracked as separate entries rather than variants.</p>
                </div>
                <div className="bg-amber-950/40 border border-amber-500/20 rounded px-2.5 md:px-4 py-2 md:py-3">
                  <p className="text-amber-300/70 text-xs md:text-sm">Tip: Both forms appear as separate study cards. Learning to recognize and use both makes you sound natural — short forms in conversation, long forms in writing.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===== LOCKED WORD UNLOCK POPUP ===== */}
        {lockedWordPopup && (() => {
          const w = lockedWordPopup;
          const wLvl = w.hsk ?? 1;
          const wC = levelColors[wLvl] ?? levelColors[1];
          return (
            <div className="fixed inset-0 z-[60] flex items-center justify-center"
                 style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)' }}
                 onClick={(e) => { if (e.target === e.currentTarget) setLockedWordPopup(null); }}>
              <div className="bg-stone-950 border border-stone-700/50 rounded-2xl w-[80%] max-w-xs p-5 text-center"
                   style={{ animation: 'fadeInUp 0.25s ease-out' }}>
                <span className={`${wC.badge} text-[10px] md:text-sm font-bold px-2 md:px-3 py-0.5 md:py-1 rounded`}>{wLvl === 0 ? 'Extra' : `HSK ${wLvl}`}</span>
                <div className="text-4xl md:text-5xl font-bold text-white mt-3">{w.hanzi}</div>
                <div className="text-amber-300 text-sm md:text-base mt-1">{w.pinyin}</div>
                <div className="text-stone-400 text-sm md:text-base mt-0.5">{w.english}</div>
                {w.type && TYPE_STYLES[w.type] && (
                  <span className={`inline-block text-[10px] md:text-xs px-2 py-0.5 rounded mt-2 ${TYPE_STYLES[w.type].bg}`}>
                    {TYPE_STYLES[w.type].label}
                  </span>
                )}
                <p className="text-stone-500 text-[10px] md:text-xs mt-3">Unlock this word to add it to your review deck</p>
                <div className="flex gap-2 mt-4">
                  <button onClick={() => setLockedWordPopup(null)}
                          className="flex-1 py-2 md:py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-400 text-sm md:text-base transition-colors">
                    Cancel
                  </button>
                  <button onClick={() => {
                            const id = w.id;
                            setSrsMap(prev => {
                              const fresh = newMultiSrsEntry();
                              fresh.recall.lastSeen = Date.now();
                              fresh.reading.lastSeen = Date.now();
                              fresh.listening.lastSeen = Date.now();
                              fresh.lastSeen = Date.now();
                              const next = { ...prev, [id]: fresh };
                              srsMapRef.current = next;
                              saveGame(stageNum, next);
                              return next;
                            });
                            setLockedWordPopup(null);
                          }}
                          className={`flex-1 py-2 md:py-2.5 rounded-lg ${wC.badge} text-sm md:text-base font-bold transition-colors hover:brightness-110`}>
                    Unlock
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ===== VOCAB DETAIL MODAL ===== */}
        {vocabDetail && (() => {
          const dv = vocabDetail;
          const dvExamples = EXAMPLE_SENTENCES[dv.id] || [];
          const dvMastery = getDisplayMastery(srsMap[dv.id]);
          const dvLvl = dv.hsk ?? 1;
          const dvC = levelColors[dvLvl] ?? levelColors[1];
          // Swipe navigation: find current index in the flat ordered list
          const dvIdx = flatVocabList.findIndex(v => v.id === dv.id);
          const dvPrev = dvIdx > 0 ? flatVocabList[dvIdx - 1] : null;
          const dvNext = dvIdx < flatVocabList.length - 1 ? flatVocabList[dvIdx + 1] : null;
          const navSwipe = (target, dir) => {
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
          };

          // Pick the right animation
          // null = first open (fade in), 'done' = post-swipe (no animation)
          const cardStyle = swipeAnim === 'exit-left'
            ? { animation: 'swipeExitLeft 0.15s ease-in forwards' }
            : swipeAnim === 'exit-right'
            ? { animation: 'swipeExitRight 0.15s ease-in forwards' }
            : swipeAnim === 'enter-left'
            ? { animation: 'swipeEnterLeft 0.25s ease-out both' }
            : swipeAnim === 'enter-right'
            ? { animation: 'swipeEnterRight 0.25s ease-out both' }
            : swipeAnim === 'done'
            ? {}
            : { animation: 'fadeInUp 0.2s ease-out' };

          {/* ===== OBJECT GRAMMAR OVERLAY (global) ===== */}
          {vtGrammarTip && (
            <div
              className="fixed inset-0 z-[60] flex items-center justify-center"
              style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }}
              onClick={() => setVtGrammarTip(false)}
            >
              <div className="rounded-xl p-5 w-80 max-w-[90vw]" style={{ background: 'linear-gradient(160deg, #1a1c24 0%, #14161e 100%)', border: '1px solid #2a3a4a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold tracking-wide text-cyan-300" style={{ fontFamily: 'Cinzel, serif' }}>What's an Object?</h3>
                  <button onClick={() => setVtGrammarTip(false)} className="text-sm text-stone-500 hover:text-stone-300 transition-colors" style={{ padding: 0, background: 'none', border: 'none' }}>✕</button>
                </div>
                <div className="space-y-2.5 text-[11px] md:text-xs leading-relaxed text-stone-300">
                  <p>The <span className="text-cyan-300 font-medium">object</span> is the thing or person that receives the action of the verb.</p>
                  <div className="bg-stone-900/60 rounded-lg px-3 py-2 space-y-1.5 border border-stone-800/40">
                    <p className="text-white">我 <span className="text-amber-300 font-bold">吃</span> <span className="text-cyan-300 font-medium">苹果</span>。</p>
                    <p className="text-stone-500">I <span className="text-amber-300/70">eat</span> <span className="text-cyan-300/70">an apple</span>.</p>
                    <p className="text-stone-600 text-[10px]">Subject + <span className="text-amber-300/50">Verb</span> + <span className="text-cyan-300/50">Object</span></p>
                  </div>
                  <p>Some verbs can work <span className="font-medium text-amber-300/80">with</span> an object (transitive) or <span className="font-medium text-sky-300/80">without</span> one (intransitive):</p>
                  <div className="bg-stone-900/60 rounded-lg px-3 py-2 space-y-1.5 border border-stone-800/40">
                    <div>
                      <p className="text-white">她 <span className="text-amber-300 font-bold">唱</span> <span className="text-cyan-300 font-medium">歌</span>。</p>
                      <p className="text-stone-500 text-[10px]">She <span className="text-amber-300/70">sings</span> <span className="text-cyan-300/70">a song</span>. (transitive)</p>
                    </div>
                    <div className="border-t border-stone-800/40 pt-1.5">
                      <p className="text-white">她 <span className="text-amber-300 font-bold">唱</span> 得很好。</p>
                      <p className="text-stone-500 text-[10px]">She <span className="text-amber-300/70">sings</span> very well. (intransitive)</p>
                    </div>
                  </div>
                  <p className="text-stone-500 text-[10px]">In these examples, the <span className="text-amber-300/60">verb</span> is in gold and the <span className="text-cyan-300/60">object</span> is in blue.</p>
                </div>
                <button onClick={() => setVtGrammarTip(false)} className="mt-4 w-full py-1.5 rounded text-xs font-bold text-cyan-200 transition-all" style={{ background: '#1a2a3a', border: '1px solid #2a3a4a' }}>Got it</button>
              </div>
            </div>
          )}
          // ── Reusable section renderers (used in different panes for portrait vs landscape) ──
          const renderSynonyms = () => {
            if (!SYNONYM_MAP.has(dv.id)) return null;
            const allSynonyms = SYNONYM_MAP.get(dv.id).map(id => VOCAB_BY_ID[id]).filter(Boolean);
            const studiedSyns = allSynonyms.filter(sib => srsMap[sib.id]?.lastSeen > 0);
            const unstudiedSyns = allSynonyms.filter(sib => !srsMap[sib.id]?.lastSeen);
            if (studiedSyns.length === 0 && unstudiedSyns.length === 0) return null;
            return (
              <div className="mx-3 md:mx-4 mb-1.5 md:mb-2 px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg bg-amber-950/40 border border-amber-600/20">
                <div className="flex items-center justify-between mb-1 md:mb-1.5">
                  <p className="text-amber-500/70 text-[11px] md:text-sm uppercase tracking-wider font-bold">Also appears as</p>
                  <button onClick={(e) => { e.stopPropagation(); setGrammarTipOpen('synonym'); }} className="text-amber-400/50 hover:text-amber-300 text-[11px] md:text-sm transition-colors">Tap for grammar</button>
                </div>
                <div className="space-y-1.5 md:space-y-2">
                  {studiedSyns.map(sib => {
                    const sibCard = srsMap[sib.id];
                    const sibMastery = getDisplayMastery(sibCard);
                    return (
                      <div key={sib.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(false); setVocabDetailTab('use'); setVocabDetail(sib); }} className="bg-amber-900/20 border border-amber-700/15 rounded-lg px-2.5 md:px-3.5 py-1.5 md:py-2 cursor-pointer hover:bg-amber-900/30 active:scale-[0.98] transition-all">
                        <div className="flex items-center gap-2 md:gap-3">
                          <span className="text-white text-sm md:text-xl font-bold shrink-0" style={{ fontFamily: "'Noto Serif SC', serif" }}>{sib.hanzi}</span>
                          <div className="flex-1 min-w-0">
                            <div className="text-amber-400/70 text-xs md:text-sm">{sib.pinyin}</div>
                            <div className="text-amber-300/40 text-[11px] md:text-xs truncate">{sib.english}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 mt-1 md:mt-1.5">
                          {sib.type && TYPE_STYLES[sib.type] && <span className={`text-[10px] md:text-xs px-1 md:px-1.5 py-px rounded ${TYPE_STYLES[sib.type].bg}`}>{TYPE_STYLES[sib.type].label}</span>}
                          <div className="flex gap-0.5 md:gap-1">{[...Array(5)].map((_, s) => <div key={s} className={`w-1 h-1 md:w-1.5 md:h-1.5 rounded-full ${s < sibMastery ? 'bg-amber-500' : 'bg-stone-700'}`} />)}</div>
                        </div>
                      </div>
                    );
                  })}
                  {unstudiedSyns.length > 0 && <div className="text-stone-600 text-[11px] md:text-xs flex items-center gap-1 px-1"><span>🔒</span><span>{unstudiedSyns.length} more variant{unstudiedSyns.length > 1 ? 's' : ''} to discover</span></div>}
                </div>
              </div>
            );
          };

          const renderAntonyms = () => {
            if (!ANTONYM_MAP.has(dv.id)) return null;
            const antonyms = ANTONYM_MAP.get(dv.id).map(id => VOCAB_BY_ID[id]).filter(Boolean);
            if (antonyms.length === 0) return null;
            const studiedAnts = antonyms.filter(ant => srsMap[ant.id]?.lastSeen > 0);
            const unstudiedAnts = antonyms.filter(ant => !srsMap[ant.id]?.lastSeen);
            if (studiedAnts.length === 0 && unstudiedAnts.length === 0) return null;
            return (
              <div className="mx-3 md:mx-4 mb-1.5 md:mb-2 px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg bg-rose-950/40 border border-rose-600/20">
                <p className="text-rose-500/70 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-1 md:mb-1.5">Antonym</p>
                {studiedAnts.length > 0 ? (
                  <div className="space-y-1.5 md:space-y-2">
                    {studiedAnts.map(ant => {
                      const antCard = srsMap[ant.id];
                      const antMastery = getDisplayMastery(antCard);
                      return (
                        <div key={ant.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(false); setVocabDetailTab('use'); setVocabDetail(ant); }} className="bg-rose-900/20 border border-rose-700/15 rounded-lg px-2.5 md:px-3.5 py-1.5 md:py-2 cursor-pointer hover:bg-rose-900/30 active:scale-[0.98] transition-all">
                          <div className="flex items-center gap-2 md:gap-3">
                            <span className="text-white text-sm md:text-xl font-bold shrink-0" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ant.hanzi}</span>
                            <div className="flex-1 min-w-0">
                              <div className="text-rose-400/70 text-xs md:text-sm">{ant.pinyin}</div>
                              <div className="text-rose-300/40 text-[11px] md:text-xs truncate">{ant.english}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 mt-1 md:mt-1.5">
                            <div className="flex gap-0.5 md:gap-1">{[...Array(5)].map((_, s) => <div key={s} className={`w-1 h-1 md:w-1.5 md:h-1.5 rounded-full ${s < antMastery ? 'bg-rose-500' : 'bg-stone-700'}`} />)}</div>
                          </div>
                        </div>
                      );
                    })}
                    {unstudiedAnts.length > 0 && <p className="text-rose-400/30 text-[11px] md:text-xs mt-1">🔒 {unstudiedAnts.length} more antonym{unstudiedAnts.length > 1 ? 's' : ''} to discover</p>}
                  </div>
                ) : (
                  <p className="text-rose-400/30 text-[11px] md:text-xs">🔒 {unstudiedAnts.length} antonym{unstudiedAnts.length > 1 ? 's' : ''} to discover</p>
                )}
              </div>
            );
          };

          const renderNumbers = () => {
            if (dv.type !== 'number') return null;
            const numOrder = { '零': 0, '一': 1, '二': 2, '两': 3, '三': 4, '四': 5, '五': 6, '六': 7, '七': 8, '八': 9, '九': 10, '十': 11, '百': 12, '千': 13, '万': 14, '亿': 15, '半': 90, '双': 91, '第': 92 };
            const allNums = ALL_VOCAB.filter(v => v.type === 'number' && v.id !== dv.id).sort((a, b) => (numOrder[a.hanzi] ?? 80) - (numOrder[b.hanzi] ?? 80));
            const studiedNums = allNums.filter(v => srsMap[v.id]?.lastSeen > 0);
            const unstudiedNums = allNums.filter(v => !srsMap[v.id]?.lastSeen);
            if (studiedNums.length === 0 && unstudiedNums.length === 0) return null;
            return (
              <div className="mx-3 md:mx-4 mb-1.5 md:mb-2 px-2.5 md:px-3 py-1.5 md:py-2 rounded-lg bg-indigo-950/40 border border-indigo-600/20">
                <p className="text-indigo-400/70 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-1 md:mb-1.5">Related Quantity Words</p>
                {studiedNums.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 md:gap-2">
                    {studiedNums.map(num => {
                      const numCard = srsMap[num.id];
                      const numMastery = getDisplayMastery(numCard);
                      return (
                        <div key={num.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(false); setVocabDetailTab('use'); setVocabDetail(num); }} className="bg-indigo-900/20 border border-indigo-700/15 rounded-lg px-2 md:px-3 py-1 md:py-1.5 cursor-pointer hover:bg-indigo-900/30 active:scale-[0.98] transition-all text-center min-w-[40px] md:min-w-[52px]">
                          <div className="text-white text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{num.hanzi}</div>
                          <div className="text-indigo-400/60 text-[10px] md:text-xs">{num.english}</div>
                          <div className="flex gap-0.5 md:gap-1 justify-center mt-0.5">{[...Array(5)].map((_, s) => <div key={s} className={`w-1 h-1 md:w-1.5 md:h-1.5 rounded-full ${s < numMastery ? 'bg-indigo-500' : 'bg-stone-700'}`} />)}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {unstudiedNums.length > 0 && <p className={`text-indigo-400/30 text-[11px] md:text-xs ${studiedNums.length > 0 ? 'mt-1.5' : ''}`}>🔒 {unstudiedNums.length} more to discover</p>}
              </div>
            );
          };

          const renderFamilies = () => {
            if (!FAMILY_MAP.has(dv.id)) return null;
            const families = FAMILY_MAP.get(dv.id);
            const sections = families.map(fam => {
              const studied = fam.members
                .filter(id => id !== dv.id)
                .map(id => VOCAB_BY_ID[id])
                .filter(v => v && srsMap[v.id]?.lastSeen > 0);
              if (studied.length === 0) return null;
              return { fam, studied };
            }).filter(Boolean);
            if (sections.length === 0) return null;
            return sections.map(({ fam, studied }) => {
              const isExpanded = expandedFamilies.has(fam.id);
              return (
                <div key={fam.id} className="mx-3 md:mx-4 mb-1.5 md:mb-2 rounded-lg bg-teal-950/40 border border-teal-600/20">
                  <button onClick={() => setExpandedFamilies(prev => { const next = new Set(prev); if (next.has(fam.id)) next.delete(fam.id); else next.add(fam.id); return next; })} className="w-full flex items-center justify-between px-2.5 md:px-3 py-1.5 md:py-2 cursor-pointer hover:bg-teal-900/20 rounded-lg transition-colors">
                    <span className="text-teal-500/70 text-[11px] md:text-sm uppercase tracking-wider font-bold">{fam.icon} {fam.name}</span>
                    <span className="flex items-center gap-1.5">
                      <span className="text-teal-500/40 text-[11px] md:text-xs">{studied.length}</span>
                      <span className={`text-teal-500/40 text-[11px] md:text-xs transition-transform ${isExpanded ? 'rotate-180' : ''}`}>▼</span>
                    </span>
                  </button>
                  {isExpanded && (
                    <div className="px-2.5 md:px-3 pb-1.5 md:pb-2">
                      <div className="flex flex-wrap gap-1.5 md:gap-2">
                        {studied.map(v => {
                          const card = srsMap[v.id];
                          const mastery = getDisplayMastery(card);
                          return (
                            <div key={v.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(false); setVocabDetailTab('use'); setVocabDetail(v); }} className="bg-teal-900/20 border border-teal-700/15 rounded-lg px-2 md:px-3 py-1 md:py-1.5 cursor-pointer hover:bg-teal-900/30 active:scale-[0.98] transition-all text-center min-w-[40px] md:min-w-[52px]">
                              <div className="text-white text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{v.hanzi}</div>
                              <div className="text-teal-400/60 text-[10px] md:text-xs">{v.english}</div>
                              <div className="flex gap-0.5 md:gap-1 justify-center mt-0.5">{[...Array(5)].map((_, s) => <div key={s} className={`w-1 h-1 md:w-1.5 md:h-1.5 rounded-full ${s < mastery ? 'bg-teal-500' : 'bg-stone-700'}`} />)}</div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            });
          };

          const renderOtherMeanings = () => {
            if (!MULTI_MEANING.has(dv.hanzi)) return null;
            const siblings = HANZI_TO_IDS[dv.hanzi].filter(id => id !== dv.id).map(id => VOCAB_BY_ID[id]).filter(Boolean);
            const studiedSibs = siblings.filter(sib => srsMap[sib.id]?.lastSeen > 0);
            const unstudiedSibs = siblings.filter(sib => !srsMap[sib.id]?.lastSeen);
            if (studiedSibs.length === 0 && unstudiedSibs.length === 0) return null;
            return (
              <div className="px-3 md:px-4 pb-2 md:pb-3">
                <div className="pt-1">
                  <p className="text-stone-600 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-1 md:mb-1.5">Other meanings of {dv.hanzi}</p>
                  <div className="space-y-1.5 md:space-y-2">
                    {studiedSibs.map(sib => {
                      const sibCard = srsMap[sib.id];
                      const sibMastery = getDisplayMastery(sibCard);
                      return (
                        <div key={sib.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(false); setVocabDetailTab('use'); setVocabDetail(sib); }} className="bg-stone-800/40 border border-stone-700/30 rounded-lg px-2.5 md:px-3.5 py-1.5 md:py-2 cursor-pointer hover:bg-stone-800/60 active:scale-[0.98] transition-all" style={sib.type && TYPE_STYLES[sib.type]?.accent ? { borderLeftWidth: '3px', borderLeftColor: TYPE_STYLES[sib.type].accent + '60' } : undefined}>
                          <div className="flex items-center gap-2 md:gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="text-white text-xs md:text-base font-medium">{sib.english}</div>
                              <div className="text-stone-500 text-[11px] md:text-sm">{sib.pinyin}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 md:mt-1">
                            {sib.type && TYPE_STYLES[sib.type] && <span className={`text-[10px] md:text-xs px-1 md:px-1.5 py-px rounded ${TYPE_STYLES[sib.type].bg}`}>{TYPE_STYLES[sib.type].label}</span>}
                            <div className="flex gap-0.5 md:gap-1">{[...Array(5)].map((_, s) => <div key={s} className={`w-1 h-1 md:w-1.5 md:h-1.5 rounded-full ${s < sibMastery ? dvC.bar : 'bg-stone-700'}`} />)}</div>
                          </div>
                        </div>
                      );
                    })}
                    {unstudiedSibs.length > 0 && <div className="text-stone-600 text-[11px] md:text-xs flex items-center gap-1 px-1"><span>🔒</span><span>{unstudiedSibs.length} more meaning{unstudiedSibs.length > 1 ? 's' : ''} to discover</span></div>}
                  </div>
                </div>
              </div>
            );
          };

          // Confusables renderer for vocab modal
          const renderConfusables = () => {
            const confusData = getConfusablesForWord(dv.hanzi, VOCAB_BY_ID);
            if (!confusData || confusData.length === 0) return null;
            return (
              <div className="mx-3 md:mx-4 mb-1.5 md:mb-2 rounded-lg bg-amber-950/30 border border-amber-600/20 overflow-hidden">
                <button onClick={() => setVocabConfusExpanded(prev => !prev)} className="w-full flex items-center justify-between px-2.5 md:px-3 py-1.5 md:py-2 cursor-pointer hover:bg-amber-900/20 transition-colors">
                  <span className="text-amber-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">Looks like</span>
                  <span className={`text-amber-500/40 text-[11px] md:text-xs transition-transform ${vocabConfusExpanded ? 'rotate-180' : ''}`}>▼</span>
                </button>
                {vocabConfusExpanded && (
                  <div className="px-3 md:px-4 pb-2 md:pb-3">
                    <div className="space-y-2">
                      {confusData.map((c, ci) => (
                        <div key={ci} className="space-y-1">
                          {c.confusables.slice(0, 4).map((cf, fi) => {
                            const cfChar = cf.char || cf;
                            const cfPinyin = cf.pinyin || null;
                            const cfEnglish = cf.english || null;
                            return (
                              <div key={fi} className="flex items-center gap-2 md:gap-3 bg-amber-900/15 border border-amber-700/15 rounded-lg px-3 md:px-4 py-1.5 md:py-2">
                                <span className="text-white text-2xl md:text-3xl font-bold shrink-0 w-9 md:w-11 text-center" style={{ fontFamily: "'Noto Serif SC', serif" }}>{c.char}</span>
                                <span className="text-amber-500/40 text-sm md:text-base shrink-0">vs</span>
                                <span className="text-amber-200 text-2xl md:text-3xl font-bold shrink-0 w-9 md:w-11 text-center" style={{ fontFamily: "'Noto Serif SC', serif" }}>{cfChar}</span>
                                <div className="min-w-0 flex-1">
                                  {cfPinyin && <p className="text-amber-300/90 text-xs md:text-sm leading-tight">{cfPinyin}</p>}
                                  {cfEnglish && <p className="text-stone-300 text-[10px] md:text-xs leading-tight truncate">{cfEnglish}</p>}
                                  {!cfPinyin && !cfEnglish && <p className="text-stone-400 text-[10px] md:text-xs italic">rare / non-HSK</p>}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          };

          // Check if there are any expanded knowledge sections (grammar/sep verb)
          const hasGrammarSections = SEPARABLE_VERBS.has(dv.hanzi) || (dv.type === 'particle' && PARTICLE_GRAMMAR[dv.hanzi]) || (dv.type === 'preposition' && PREPOSITION_GRAMMAR[dv.hanzi]);
          // Check if there are relationship sections
          const hasRelationships = SYNONYM_MAP.has(dv.id) || ANTONYM_MAP.has(dv.id) || dv.type === 'number' || MULTI_MEANING.has(dv.hanzi) || FAMILY_MAP.has(dv.id);
          const hasUseContent = dvExamples.length > 0 || !!NOUN_MW[dv.id] || (dv.topics && dv.topics.length > 0);
          const hasBuildContent = !!WORD_BREAKDOWN[dv.hanzi] || hasGrammarSections;
          const hasLinkContent = hasRelationships || !!getConfusablesForWord(dv.hanzi, VOCAB_BY_ID)?.length;
          const hasTrackContent = true; // always show Track
          const tabAvailable = { use: hasUseContent, build: hasBuildContent, link: hasLinkContent, track: hasTrackContent };
          const availableTabs = ['use', 'build', 'link', 'track'].filter(t => tabAvailable[t]);
          const activeTab = tabAvailable[vocabDetailTab] ? vocabDetailTab : (availableTabs[0] || 'use');

          return (
            <div
              className="absolute inset-0 z-50 flex items-center justify-center"
              style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', animation: 'fadeIn 0.15s ease-out' }}
              onClick={(e) => { if (e.target === e.currentTarget) { setSwipeAnim(null); setVocabDetail(null); setVocabDetailOrigin(null); } }}
            >
              <div className={`flex flex-col items-center w-[92%] ${isPortrait ? 'max-w-sm md:max-w-xl' : 'max-w-2xl md:max-w-4xl lg:max-w-5xl'}`}>
              {/* Back button — visible when navigated away from origin word */}
              {vocabDetailOrigin && vocabDetail && vocabDetailOrigin.id !== vocabDetail.id && (
                <button
                  onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(false); setVocabDetailTab('use'); setVocabDetail(vocabDetailOrigin); }}
                  className="mb-2 px-3 md:px-4 py-1 md:py-1.5 text-xs md:text-sm text-stone-400 hover:text-stone-200 transition-colors flex items-center gap-1"
                >
                  <span>‹</span> Back to {vocabDetailOrigin.hanzi}
                </button>
              )}
              <div
                className={`bg-stone-950 border border-stone-700/50 rounded-2xl w-full shadow-2xl flex flex-col max-h-[92dvh]`}
                style={cardStyle}
                onTouchStart={(e) => { e.currentTarget._swipeX = e.touches[0].clientX; e.currentTarget._swipeY = e.touches[0].clientY; }}
                onTouchEnd={(e) => {
                  const dx = e.changedTouches[0].clientX - (e.currentTarget._swipeX || 0);
                  const dy = e.changedTouches[0].clientY - (e.currentTarget._swipeY || 0);
                  if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
                    if (dx < 0 && dvNext) navSwipe(dvNext, 'left');
                    else if (dx > 0 && dvPrev) navSwipe(dvPrev, 'right');
                  }
                }}
              >
                {/* ── FIXED HEADER ── */}
                <div className="shrink-0 border-b border-stone-700/40 px-3 md:px-4 lg:px-5 py-2 md:py-3">
                  {/* Header row: hanzi + info + close */}
                  <div className="flex items-center gap-2 md:gap-3 lg:gap-3 mb-2 md:mb-2.5">
                    {fontReady && <div className={`text-white font-bold leading-none shrink-0 ${dv.hanzi.length <= 2 ? 'text-3xl md:text-5xl lg:text-6xl xl:text-7xl' : 'text-2xl md:text-4xl lg:text-5xl xl:text-6xl'}`} style={{ fontFamily: "'Noto Serif SC', serif" }}>{dv.hanzi}</div>}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm md:text-xl lg:text-2xl xl:text-3xl text-amber-300 font-medium leading-tight">{dv.pinyin}</div>
                      <div className="text-xs md:text-base lg:text-lg xl:text-xl text-stone-400 leading-tight">{dv.english}</div>
                    </div>
                    <button onClick={() => speakChinese(dv.hanzi, dv.id)} className="shrink-0 w-6 h-6 md:w-9 md:h-9 lg:w-11 lg:h-11 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-xs md:text-base lg:text-lg transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 md:w-4 md:h-4 lg:w-5 lg:h-5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                    <button onClick={() => { setFeedbackSource('vocab'); setFeedbackCardCtx(`[${dv.id}] ${dv.hanzi} — ${dv.english}`); setFeedbackText(''); setFeedbackSent(false); setShowFeedback(true); }} className="shrink-0 w-6 h-6 md:w-9 md:h-9 lg:w-11 lg:h-11 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-[10px] md:text-sm lg:text-base transition-colors" title="Report issue with this word">💬</button>
                    <button onClick={() => { setSwipeAnim(null); setVocabDetail(null); setVocabDetailOrigin(null); }} className="shrink-0 text-stone-600 hover:text-stone-400 text-xs md:text-base lg:text-lg transition-colors">✕</button>
                  </div>
                  {/* Badges row */}
                  <div className="flex items-center gap-1.5 md:gap-2 mb-2.5 md:mb-3 flex-wrap">
                    <span className={`${dvC.badge} text-[11px] md:text-sm font-bold px-1.5 md:px-2 py-0.5 rounded`}>{dvLvl === 0 ? 'Extra' : `HSK ${dvLvl}`}</span>
                    {dv.type && TYPE_STYLES[dv.type] && <span className={`px-1.5 md:px-2 py-0.5 rounded text-[11px] md:text-sm font-bold ${TYPE_STYLES[dv.type].bg}`}>{TYPE_STYLES[dv.type].label}</span>}
                    {dv.register && dv.register !== 'informal' && <span className={`px-1.5 md:px-2 py-0.5 rounded text-[11px] md:text-sm font-bold ${dv.register === 'literary' ? 'bg-violet-900/60 text-violet-300' : 'bg-sky-900/60 text-sky-300'}`}>{dv.register}</span>}
                    <div className="flex items-center gap-1 md:gap-1.5">
                      <span className="text-stone-600 text-[11px] md:text-sm">Mastery</span>
                      <div className="flex gap-0.5 md:gap-1">{[...Array(5)].map((_, s) => <div key={s} className={`w-1.5 h-1.5 md:w-2 md:h-2 rounded-full ${s < dvMastery ? dvC.bar : 'bg-stone-700'}`} />)}</div>
                    </div>
                  </div>
                  {/* Tab bar — always show all 4 tabs full-width */}
                  <div className="flex border-t border-stone-700/40 pt-2 md:pt-2.5">
                    {[
                      { id: 'use', label: 'Use', available: hasUseContent },
                      { id: 'build', label: 'Build', available: hasBuildContent },
                      { id: 'link', label: 'Link', available: hasLinkContent },
                      { id: 'track', label: 'Track', available: hasTrackContent },
                    ].map(({ id, label, available }) => {
                      const isActive = activeTab === id;
                      return (
                        <button
                          key={id}
                          onClick={() => available && setVocabDetailTab(id)}
                          className={`flex-1 py-1 md:py-1.5 rounded text-xs md:text-sm font-medium transition-colors mx-0.5
                            ${isActive ? 'bg-amber-700 text-amber-50' :
                              available ? 'bg-stone-800/40 text-stone-400 hover:bg-stone-800/60 hover:text-stone-200' :
                              'bg-stone-800/20 text-stone-600 cursor-default'}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* ── SCROLLABLE TAB CONTENT ── */}
                <div className="flex-1 overflow-y-auto min-h-[18rem] md:min-h-[22rem]">

                {/* ═══ USE TAB ═══ */}
                {activeTab === 'use' && (<>
                  {/* Topic tags */}
                  {dv.topics && dv.topics.length > 0 && (
                    <div className="flex items-center gap-1 md:gap-1.5 px-4 md:px-6 pt-3 pb-1 flex-wrap">
                      {dv.topics.map(t => TOPIC_DEFS[t] && (
                        <button key={t} onClick={() => { setVocabDetail(null); setVocabDetailOrigin(null); setVocabTopicFilter(t); }} className="px-1.5 md:px-2 py-0.5 rounded-full bg-stone-800/60 border border-stone-700/30 text-[11px] md:text-xs text-stone-400 hover:text-stone-200 hover:border-stone-600 transition-colors cursor-pointer">
                          {TOPIC_DEFS[t].icon} {TOPIC_DEFS[t].name}
                        </button>
                      ))}
                    </div>
                  )}
                  {/* Measure word */}
                  {NOUN_MW[dv.id] && (() => {
                    const mwKeys = NOUN_MW[dv.id];
                    const primaryMw = MW_DEFS[mwKeys[0]];
                    if (!primaryMw) return null;
                    const altMws = mwKeys.slice(1).map(k => MW_DEFS[k]).filter(Boolean);
                    return (
                      <div className="flex items-center gap-2 md:gap-3 px-4 md:px-6 pt-2 pb-1">
                        <span className="text-teal-500/60 text-[11px] md:text-sm">Measure word</span>
                        <div className="flex items-center gap-1.5 md:gap-2 bg-teal-950/40 border border-teal-600/20 rounded-lg px-2 md:px-3 py-0.5 md:py-1">
                          <span className="text-teal-200 text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{primaryMw.hz}</span>
                          <span className="text-teal-400/60 text-[11px] md:text-sm">{primaryMw.py}</span>
                        </div>
                        {altMws.length > 0 && <span className="text-stone-600 text-[10px] md:text-xs">also: {altMws.map(m => m.hz + ' ' + m.py).join(', ')}</span>}
                      </div>
                    );
                  })()}
                  {/* Example sentences */}
                  {dvExamples.length > 0 ? (
                    <div className="px-4 md:px-6 py-2.5 md:py-4 space-y-1.5 md:space-y-2.5">
                      <p className="text-stone-600 text-[11px] md:text-sm uppercase tracking-wider font-bold">Examples</p>
                      {(() => {
                        const hasVtVi = dv.transitivity === 'vt/vi' && dvExamples.some(ex => ex.usage);
                        const highlightWithObject = (zh, verb) => {
                          const vIdx = findWordIndex(zh, verb);
                          if (vIdx === -1) return zh;
                          const before = zh.slice(0, vIdx);
                          const after = zh.slice(vIdx + verb.length);
                          let rest = after;
                          const stopIdx = rest.search(/[，。？！；：]/);
                          if (stopIdx !== -1) rest = rest.slice(0, stopIdx);
                          rest = rest.replace(/^[了过着]+/, '');
                          if (/^[得在到向从]/.test(rest)) {
                            return <>{before}<span className="text-amber-300 font-bold">{verb}</span>{after}</>;
                          }
                          const compIdx = rest.search(/[得在到]/);
                          if (compIdx > 0) rest = rest.slice(0, compIdx);
                          rest = rest.replace(/[吧呢吗啊啦嘛了的]+$/, '');
                          rest = rest.trim();
                          if (rest.length > 0) {
                            const objStart = after.indexOf(rest);
                            return <>{before}<span className="text-amber-300 font-bold">{verb}</span>{after.slice(0, objStart)}<span className="text-cyan-300 font-medium">{rest}</span>{after.slice(objStart + rest.length)}</>;
                          }
                          return <>{before}<span className="text-amber-300 font-bold">{verb}</span>{after}</>;
                        };
                        if (hasVtVi) {
                          const vtExs = dvExamples.filter(ex => ex.usage === 'vt');
                          const viExs = dvExamples.filter(ex => ex.usage === 'vi');
                          const otherExs = dvExamples.filter(ex => !ex.usage);
                          const renderVtEx = (ex, i) => (
                            <div key={i} className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-2.5 md:px-4 py-1.5 md:py-2.5">
                              <div className="flex items-start justify-between gap-1.5 md:gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs md:text-base text-white leading-snug">{highlightWithObject(ex.zh, dv.hanzi)}</div>
                                  <div className="text-[11px] md:text-sm text-amber-400/60 leading-snug">{ex.py}</div>
                                  <div className="text-[11px] md:text-sm text-stone-500 leading-snug">{ex.en}</div>
                                </div>
                                <button onClick={() => speakChinese(ex.zh)} className="shrink-0 mt-0.5 w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                              </div>
                            </div>
                          );
                          const renderViEx = (ex, i) => (
                            <div key={i} className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-2.5 md:px-4 py-1.5 md:py-2.5">
                              <div className="flex items-start justify-between gap-1.5 md:gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs md:text-base text-white leading-snug">{highlightWordInSentence(ex.zh, dv.hanzi).map((seg, si) => seg.highlighted ? <span key={si} className="text-amber-300 font-bold">{seg.text}</span> : <span key={si}>{seg.text}</span>)}</div>
                                  <div className="text-[11px] md:text-sm text-amber-400/60 leading-snug">{ex.py}</div>
                                  <div className="text-[11px] md:text-sm text-stone-500 leading-snug">{ex.en}</div>
                                </div>
                                <button onClick={() => speakChinese(ex.zh)} className="shrink-0 mt-0.5 w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                              </div>
                            </div>
                          );
                          return (
                            <>
                              {vtExs.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">With object <span className="text-cyan-400/60">(highlighted)</span></p>
                                    <button onClick={(e) => { e.stopPropagation(); setVtGrammarTip(true); }} className="text-[9px] md:text-[11px] text-stone-500 hover:text-stone-300 transition-colors underline decoration-dotted underline-offset-2">What's an object?</button>
                                  </div>
                                  {vtExs.map(renderVtEx)}
                                </div>
                              )}
                              {viExs.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="flex items-center">
                                    <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">Without object</p>
                                  </div>
                                  {viExs.map(renderViEx)}
                                </div>
                              )}
                              {otherExs.map(renderViEx)}
                            </>
                          );
                        }
                        return dvExamples.map((ex, i) => (
                          <div key={i} className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-2.5 md:px-4 py-1.5 md:py-2.5">
                            <div className="flex items-start justify-between gap-1.5 md:gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="text-xs md:text-base text-white leading-snug">{highlightWordInSentence(ex.zh, dv.hanzi).map((seg, si) => seg.highlighted ? <span key={si} className="text-amber-300 font-bold">{seg.text}</span> : <span key={si}>{seg.text}</span>)}</div>
                                <div className="text-[11px] md:text-sm text-amber-400/60 leading-snug">{ex.py}</div>
                                <div className="text-[11px] md:text-sm text-stone-500 leading-snug">{ex.en}</div>
                              </div>
                              <button onClick={() => speakChinese(ex.zh)} className="shrink-0 mt-0.5 w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  ) : (
                    <div className="px-4 md:px-6 py-3 md:py-4 text-center">
                      <p className="text-stone-600 text-xs md:text-base">No examples available yet</p>
                    </div>
                  )}
                </>)}

                {/* ═══ BUILD TAB ═══ */}
                {activeTab === 'build' && (<>
                  {/* Character breakdown — shown expanded (no toggle needed in dedicated tab) */}
                  {WORD_BREAKDOWN[dv.hanzi] && (
                    <div className="px-4 md:px-6 pt-3 pb-2">
                      <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">Character Breakdown</p>
                      <div className="flex items-center gap-1 md:gap-2" style={{ animation: 'fadeInUp 0.15s ease-out' }}>
                        {WORD_BREAKDOWN[dv.hanzi].map((part, i) => (
                          <React.Fragment key={i}>
                            {i > 0 && <span className="text-stone-600 text-xs md:text-base leading-none">+</span>}
                            <div className="bg-stone-900/60 border border-stone-800/40 rounded-lg px-2 md:px-3 py-1 md:py-1.5 text-center min-w-[36px] md:min-w-[48px]">
                              <div className="text-white text-sm md:text-lg font-bold">{part.char}</div>
                              <div className="text-stone-500 text-[10px] md:text-xs leading-tight">{part.meaning}</div>
                            </div>
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Separable verb (离合词) */}
                  {SEPARABLE_VERBS.has(dv.hanzi) && (() => {
                    const exList = SEPARABLE_EXAMPLES[dv.hanzi] || [];
                    const chars = [...dv.hanzi];
                    const verbPart = chars.length >= 2 ? chars[0] : dv.hanzi;
                    const objPart = chars.length >= 2 ? chars.slice(1).join('') : '';
                    return (
                      <div className="mx-3 md:mx-5 mb-2 md:mb-3 rounded-lg bg-violet-950/60 border border-violet-500/30 overflow-hidden">
                        <div className="flex items-center gap-2 md:gap-3 px-3 md:px-4 pt-2 md:pt-3 pb-1 md:pb-2">
                          <span className="text-violet-300 font-bold text-xs md:text-base">Separable Verb</span>
                          <span className="text-violet-400/50 text-xs md:text-sm">离合词</span>
                        </div>
                        {chars.length >= 2 && (
                          <div className="flex items-center justify-center gap-2 md:gap-3 px-3 md:px-4 py-1.5 md:py-2">
                            <span className="text-violet-200 text-lg md:text-2xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{verbPart}</span>
                            <span className="text-violet-500/60 text-xs md:text-sm">···</span>
                            <span className="text-violet-200 text-lg md:text-2xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{objPart}</span>
                            <span className="text-violet-500/40 text-[11px] md:text-sm ml-1">V + insert + O</span>
                          </div>
                        )}
                        {exList.length > 0 && (
                          <div className="px-3 md:px-4 pb-2 md:pb-3 space-y-1 md:space-y-2">
                            {exList.map((ex, j) => (
                              <div key={j} className="bg-violet-900/30 rounded px-2 md:px-3 py-1 md:py-1.5">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="text-violet-200/90 font-medium text-xs md:text-base" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ex.zh}</span>
                                  <span className="text-violet-400/50 text-[11px] md:text-sm">{ex.py}</span>
                                </div>
                                <div className="text-violet-300/40 text-[11px] md:text-sm italic">{ex.en}</div>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="px-3 md:px-4 py-1.5 md:py-2 bg-violet-900/20 border-t border-violet-500/15">
                          <div className="flex items-center justify-between">
                            <p className="text-violet-400/50 text-[11px] md:text-sm leading-relaxed">
                              <span className="text-violet-300/60 font-medium">Tip:</span> Insert 了/过/modifier between verb and object —
                              {verbPart && objPart ? <> e.g. <span className="text-violet-300/70">{verbPart}了{objPart}</span></> : ' e.g. V了O'}
                            </p>
                            <button onClick={(e) => { e.stopPropagation(); setGrammarTipOpen('separable'); }} className="text-violet-400/50 hover:text-violet-300 text-[11px] md:text-sm transition-colors shrink-0 ml-2">Tap for grammar</button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                  {/* Particle grammar (助词) */}
                  {dv.type === 'particle' && PARTICLE_GRAMMAR[dv.hanzi] && (() => {
                    const pg = PARTICLE_GRAMMAR[dv.hanzi];
                    return (
                      <div className="mx-3 md:mx-5 mb-2 md:mb-3 rounded-lg bg-stone-800/60 border border-stone-600/30 overflow-hidden">
                        <div className="flex items-center gap-2 md:gap-3 px-3 md:px-4 pt-2 md:pt-3 pb-1 md:pb-2">
                          <span className="text-stone-300 font-bold text-xs md:text-base">助词</span>
                          <span className="text-stone-400/70 text-xs md:text-sm">{pg.function}</span>
                        </div>
                        <div className="flex items-center justify-center px-3 md:px-4 py-1.5 md:py-2">
                          <span className="text-stone-200 text-sm md:text-lg font-mono tracking-wide bg-stone-700/40 px-3 md:px-4 py-1 md:py-1.5 rounded">{pg.pattern}</span>
                        </div>
                        <div className="px-3 md:px-4 pb-1.5 md:pb-2">
                          <p className="text-stone-400/80 text-xs md:text-sm leading-relaxed">{pg.tip}</p>
                        </div>
                        {pg.examples.length > 0 && (
                          <div className="px-3 md:px-4 pb-2 md:pb-3 space-y-1 md:space-y-2">
                            {pg.examples.map((ex, j) => (
                              <div key={j} className="bg-stone-700/25 rounded px-2 md:px-3 py-1 md:py-1.5">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="text-stone-200/90 font-medium text-xs md:text-base" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                                    {highlightWordInSentence(ex.zh, dv.hanzi).map((seg, si) => seg.highlighted ? <span key={si} className="text-amber-300 font-bold">{seg.text}</span> : <span key={si}>{seg.text}</span>)}
                                  </span>
                                  <span className="text-stone-500/50 text-[11px] md:text-sm">{ex.py}</span>
                                </div>
                                <div className="text-stone-400/40 text-[11px] md:text-sm italic">{ex.en}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  {/* Preposition grammar (介词) */}
                  {dv.type === 'preposition' && PREPOSITION_GRAMMAR[dv.hanzi] && (() => {
                    const pg = PREPOSITION_GRAMMAR[dv.hanzi];
                    return (
                      <div className="mx-3 md:mx-5 mb-2 md:mb-3 rounded-lg bg-sky-950/50 border border-sky-600/25 overflow-hidden">
                        <div className="flex items-center gap-2 md:gap-3 px-3 md:px-4 pt-2 md:pt-3 pb-1 md:pb-2">
                          <span className="text-sky-300 font-bold text-xs md:text-base">介词</span>
                          <span className="text-sky-400/70 text-xs md:text-sm">{pg.function}</span>
                        </div>
                        <div className="flex items-center justify-center px-3 md:px-4 py-1.5 md:py-2">
                          <span className="text-sky-200 text-sm md:text-lg font-mono tracking-wide bg-sky-900/40 px-3 md:px-4 py-1 md:py-1.5 rounded">{pg.pattern}</span>
                        </div>
                        <div className="px-3 md:px-4 pb-1.5 md:pb-2">
                          <p className="text-sky-400/70 text-xs md:text-sm leading-relaxed">{pg.tip}</p>
                        </div>
                        {pg.examples.length > 0 && (
                          <div className="px-3 md:px-4 pb-2 md:pb-3 space-y-1 md:space-y-2">
                            {pg.examples.map((ex, j) => (
                              <div key={j} className="bg-sky-900/20 rounded px-2 md:px-3 py-1 md:py-1.5">
                                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                  <span className="text-sky-200/90 font-medium text-xs md:text-base" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                                    {highlightWordInSentence(ex.zh, dv.hanzi).map((seg, si) => seg.highlighted ? <span key={si} className="text-amber-300 font-bold">{seg.text}</span> : <span key={si}>{seg.text}</span>)}
                                  </span>
                                  <span className="text-sky-500/50 text-[11px] md:text-sm">{ex.py}</span>
                                </div>
                                <div className="text-sky-400/40 text-[11px] md:text-sm italic">{ex.en}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>)}

                {/* ═══ LINK TAB ═══ */}
                {activeTab === 'link' && (<>
                  <div className="pt-2">
                    {renderSynonyms()}
                    {renderAntonyms()}
                    {renderNumbers()}
                    {renderFamilies()}
                    {renderOtherMeanings()}
                    {renderConfusables()}
                  </div>
                </>)}

                {/* ═══ TRACK TAB ═══ */}
                {activeTab === 'track' && (() => {
                  const card = srsMap[dv.id];
                  const skills = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
                  const skillLabels = { recall: 'Recall', reading: 'Reading', listening: 'Listening', production: 'Production', phonetics: 'Phonetics', writing: 'Writing' };
                  const skillColors = { recall: 'bg-amber-500', reading: 'bg-emerald-500', listening: 'bg-cyan-500', production: 'bg-violet-500', phonetics: 'bg-orange-500', writing: 'bg-rose-500' };
                  const now = Date.now();
                  return (
                    <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4">
                      {/* ── Radar chart ── */}
                      <p style={{fontFamily:'Cinzel,serif', fontSize:'13px', letterSpacing:'0.1em', color:'#8a7a68', textTransform:'uppercase', marginBottom:'8px'}}>Skill Progress</p>
                      {card && (() => {
                        const radarSkills = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
                        const radarHanzi = { recall: '记', reading: '读', listening: '听', production: '说', phonetics: '音', writing: '写' };
                        const radarColors = { recall: '#d4a030', reading: '#34d399', listening: '#38bdf8', production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c' };
                        const MAX_INTERVAL_DAYS = 90;
                        const toRadarRadius = (interval) => {
                          if (!interval || interval <= 0) return 0;
                          // interval is stored in days; map logarithmically to 0-1
                          return Math.min(1, Math.log(interval + 1) / Math.log(MAX_INTERVAL_DAYS + 1));
                        };
                        const cx = 100, cy = 100, R = 60;
                        const angles = radarSkills.map((_, i) => (i / 6) * Math.PI * 2 - Math.PI / 2);
                        const ax = angles.map(a => cx + R * Math.cos(a));
                        const ay = angles.map(a => cy + R * Math.sin(a));
                        const lx = angles.map(a => cx + (R + 27) * Math.cos(a));
                        const ly = angles.map(a => cy + (R + 27) * Math.sin(a));
                        const fracs = radarSkills.map(sk => {
                          const c = card[sk];
                          return (c && c.lastSeen && c.interval) ? toRadarRadius(c.interval) : 0;
                        });
                        const vx = fracs.map((f, i) => cx + R * f * Math.cos(angles[i]));
                        const vy = fracs.map((f, i) => cy + R * f * Math.sin(angles[i]));
                        const hexPath = (f) => angles.map((a, i) => `${i ? 'L' : 'M'}${(cx + R * f * Math.cos(a)).toFixed(1)} ${(cy + R * f * Math.sin(a)).toFixed(1)}`).join('') + 'Z';
                        const valuePath = vx.map((x, i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${vy[i].toFixed(1)}`).join('') + 'Z';
                        const anchors = ['middle', 'start', 'start', 'middle', 'end', 'end'];
                        const hasAny = fracs.some(f => f > 0);
                        return (
                          <svg viewBox="-55 -14 277 228" className="w-full max-w-[210px] md:max-w-[270px] mx-auto block">
                            {[0.25, 0.5, 0.75, 1].map(f => (
                              <path key={f} d={hexPath(f)} fill="none" stroke="#44403c" strokeWidth={f === 1 ? 0.8 : 0.4} />
                            ))}
                            {angles.map((_, i) => (
                              <line key={i} x1={cx} y1={cy} x2={ax[i].toFixed(1)} y2={ay[i].toFixed(1)} stroke="#44403c" strokeWidth="0.5" />
                            ))}
                            {hasAny && (
                              <path d={valuePath} fill="#f59e0b" fillOpacity="0.2" stroke="#f59e0b" strokeWidth="1.5" strokeLinejoin="round" />
                            )}
                            {fracs.map((f, i) => f > 0 ? (
                              <circle key={i} cx={vx[i].toFixed(1)} cy={vy[i].toFixed(1)} r="2.5" fill="#f59e0b" />
                            ) : null)}
                            {radarSkills.map((skill, i) => (
                              <g key={i}>
                                <text x={lx[i].toFixed(1)} y={(ly[i] - 7).toFixed(1)} textAnchor={anchors[i]} dominantBaseline="central" fontSize="13" fontFamily="'Noto Serif SC',serif" fill={radarColors[skill]}>{radarHanzi[skill]}</text>
                                <text x={lx[i].toFixed(1)} y={(ly[i] + 7).toFixed(1)} textAnchor={anchors[i]} dominantBaseline="central" fontSize="9" fill="#a8a29e" style={{textTransform:'uppercase',letterSpacing:'0.04em'}}>{skill}</text>
                              </g>
                            ))}
                          </svg>
                        );
                      })()}
                      {/* Stats */}
                      {card && <div>
                        <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">Stats</p>
                        <div className="grid grid-cols-2 gap-2 md:gap-3">
                          <div className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                            <div className="text-white text-sm md:text-lg font-bold">{isMultiEntry(card) ? (card.recall?.repetitions || 0) + (card.reading?.repetitions || 0) + (card.listening?.repetitions || 0) : (card.repetitions || 0)}</div>
                            <div className="text-stone-500 text-[10px] md:text-xs">Reviews</div>
                          </div>
                          <div className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                            <div className="text-white text-sm md:text-lg font-bold">{card.lastSeen ? `${Math.floor((now - card.lastSeen) / (1000 * 60 * 60 * 24))}d` : '—'}</div>
                            <div className="text-stone-500 text-[10px] md:text-xs">Since first seen</div>
                          </div>
                          {card.recall?.speedEma > 0 && (
                            <div className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                              <div className="text-white text-sm md:text-lg font-bold">{(card.recall.speedEma / 1000).toFixed(1)}s</div>
                              <div className="text-stone-500 text-[10px] md:text-xs">Avg speed</div>
                            </div>
                          )}
                          {(card.context?.isolationHits > 0 || card.context?.contextHits > 0) && (
                            <div className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                              <div className="text-white text-sm md:text-lg font-bold">
                                {Math.round(((card.context?.isolationHits || 0) / Math.max(1, (card.context?.isolationHits || 0) + (card.context?.isolationMisses || 0))) * 100)}%
                              </div>
                              <div className="text-stone-500 text-[10px] md:text-xs">Isolation acc.</div>
                            </div>
                          )}
                        </div>
                      </div>}
                      {/* Confused with */}
                      {card?.confusedWith && Object.keys(card.confusedWith).length > 0 && (
                        <div>
                          <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">Often confused with</p>
                          <div className="space-y-1.5">
                            {Object.entries(card.confusedWith).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([confId, count]) => {
                              const confWord = VOCAB_BY_ID[confId];
                              if (!confWord) return null;
                              return (
                                <div key={confId} onClick={() => { setVocabDetailTab('use'); setVocabDetail(confWord); }} className="flex items-center gap-2 bg-rose-950/30 border border-rose-700/20 rounded-lg px-3 py-1.5 cursor-pointer hover:bg-rose-950/50 transition-colors">
                                  <span className="text-white text-sm md:text-lg font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{confWord.hanzi}</span>
                                  <span className="text-rose-400/60 text-xs md:text-sm">{confWord.pinyin}</span>
                                  <span className="text-rose-300/40 text-[11px] md:text-xs flex-1 truncate">{confWord.english}</span>
                                  <span className="text-rose-500/50 text-[10px] md:text-xs">{count}x</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                </div>{/* end scrollable tab content */}
              </div>
              </div>
            </div>
          );
        })()}

        {/* Feedback modal — rendered after vocab detail so it stacks on top */}
        {showFeedback && (
          <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowFeedback(false)}>
            <div className="rounded-xl p-5 w-80 max-w-[90vw]" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>Send Feedback</h3>
                <button onClick={() => setShowFeedback(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>
              {feedbackSent ? (
                <div className="text-center py-4">
                  <p style={{ fontSize: '24px', marginBottom: '8px' }}>🙏</p>
                  <p style={{ fontSize: '12px', color: '#a0d0b0', marginBottom: '4px' }}>Thank you for your feedback!</p>
                  <p style={{ fontSize: '10px', color: '#6a5a4a' }}>Your message has been sent.</p>
                  <button
                    onClick={() => setShowFeedback(false)}
                    className="mt-4 px-4 py-1.5 rounded text-xs font-bold"
                    style={{ background: '#3a2a1a', color: '#c8a050', border: '1px solid #4a3a2a' }}
                  >Close</button>
                </div>
              ) : (
                <>
                  <p style={{ fontSize: '10px', color: '#7a6a55', marginBottom: '10px', lineHeight: 1.5 }}>
                    Bug reports, ideas, or anything on your mind — we read every message.
                  </p>
                  <textarea
                    value={feedbackText}
                    onChange={e => setFeedbackText(e.target.value)}
                    placeholder="Write your feedback here..."
                    rows={4}
                    className="w-full rounded-lg text-xs resize-none focus:outline-none"
                    style={{ background: '#1a120c', color: '#d4c4a0', border: '1px solid #3a2a1a', padding: '10px 12px', fontFamily: 'inherit', lineHeight: 1.6 }}
                    autoFocus
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                  />
                  <div className="flex items-center justify-between mt-3">
                    <span style={{ fontSize: '9px', color: '#4a3a2a' }}>{feedbackText.length}/1000</span>
                    <button
                      onClick={() => {
                        if (!feedbackText.trim() || feedbackText.length > 1000) return;
                        submitFeedback({
                          uid: user?.uid ?? null,
                          text: feedbackText.trim(),
                          appVersion: BUILD_HASH,
                          source: feedbackSource,
                          ...(feedbackCardCtx ? { card: feedbackCardCtx } : {}),
                          stage: stageNum,
                          words: Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length,
                          hsk: hskLevels ? hskLevels.map((on, i) => on ? i + 1 : null).filter(Boolean).join('+') : 'auto',
                          platform: isMobile ? 'mobile' : 'desktop',
                          displayName: user?.displayName || (isGuest ? 'guest' : 'anon'),
                        }).then(() => setFeedbackSent(true)).catch((err) => { console.error('Feedback submit failed:', err); alert('Failed to send feedback. Please try again.'); });
                      }}
                      disabled={!feedbackText.trim() || feedbackText.length > 1000}
                      className="px-5 py-1.5 rounded text-xs font-bold transition-all"
                      style={{ background: feedbackText.trim() && feedbackText.length <= 1000 ? '#a52422' : '#2a1a12', color: feedbackText.trim() && feedbackText.length <= 1000 ? '#f5e6d0' : '#5a4a3a', border: 'none', cursor: feedbackText.trim() && feedbackText.length <= 1000 ? 'pointer' : 'not-allowed' }}
                    >Send</button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Long-press mastery tooltip — shown once on first vocabulary visit */}
        {showVocabTooltip && vocabTab === 'words' && (
          <div
            className="pointer-events-none absolute z-50"
            style={{ bottom: '15%', left: '50%', transform: 'translateX(-50%)', animation: 'vocabTipFadeOut 3s ease-in-out forwards' }}
          >
            <style>{`@keyframes vocabTipFadeOut { 0% { opacity: 0; } 15% { opacity: 1; } 70% { opacity: 1; } 100% { opacity: 0; } }`}</style>
            <div style={{ background: 'rgba(30,20,12,0.92)', border: '1px solid rgba(200,160,80,0.3)', borderRadius: '10px', padding: '8px 14px', backdropFilter: 'blur(8px)', boxShadow: '0 4px 20px rgba(0,0,0,0.5)', whiteSpace: 'nowrap' }}>
              <p style={{ color: '#d4c4a0', fontSize: '12px', letterSpacing: '0.02em' }}>Hold any word to see your mastery</p>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // STATS SCREEN — Progress
  // ============================================================
  if (gameState === 'stats') {
    const wordsLearned = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
    const studiedEntries = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).map(k => srsMap[k]);

    // Skill breakdown — 6 skills
    const RECORD_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
    const RECORD_SKILL_LABELS = { recall: 'Recall', reading: 'Reading', listening: 'Listening', production: 'Speaking', phonetics: 'Phonetics', writing: 'Writing' };
    const RECORD_SKILL_HANZI = { recall: '记', reading: '读', listening: '听', production: '说', phonetics: '音', writing: '写' };
    const RECORD_SKILL_COLORS = { recall: '#d4a030', reading: '#34d399', listening: '#38bdf8', production: '#f87171', phonetics: '#a78bfa', writing: '#fb923c' };
    const skillMastery = {};
    for (const sk of RECORD_SKILLS) {
      let learning = 0, familiar = 0, mastered = 0;
      for (const e of studiedEntries) {
        const card = isMultiEntry(e) ? e[sk] : (sk === 'recall' ? e : null);
        if (!card || (card.repetitions ?? 0) <= 0) continue;
        const interval = card.interval ?? 0;
        if (interval >= 21) mastered++;
        else if (interval >= 7) familiar++;
        else learning++;
      }
      const total = learning + familiar + mastered;
      const pct = total > 0 ? Math.round((mastered + familiar * 0.5) / total * 100) : 0;
      skillMastery[sk] = { learning, familiar, mastered, total, pct };
    }

    // Words in memory: any skill with interval >= 7 and easeFactor >= 2.5
    const wordsInMemory = studiedEntries.filter(e => {
      if (isMultiEntry(e)) {
        return RECORD_SKILLS.some(sk => e[sk] && (e[sk].interval || 0) >= 7 && (e[sk].easeFactor || 0) >= 2.5);
      }
      return (e.interval || 0) >= 7 && (e.easeFactor || 0) >= 2.5;
    }).length;

    // Words reviewed today
    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
    const wordsStudiedToday = Object.keys(srsMap).filter(k => (srsMap[k]?.lastSeen || 0) >= todayStart.getTime()).length;

    // HSK coverage
    const hskData = [1, 2, 3].map(lvl => {
      const total = ALL_VOCAB.filter(v => v.hsk === lvl).length;
      const studied = ALL_VOCAB.filter(v => v.hsk === lvl && srsMap[v.id]?.lastSeen > 0).length;
      const pct = total > 0 ? Math.round((studied / total) * 100) : 0;
      return { lvl, total, studied, pct };
    });
    const hskColors = {
      1: { main: '#10b981', bg: 'bg-emerald-950/30', border: 'border-emerald-700/30' },
      2: { main: '#0ea5e9', bg: 'bg-sky-950/30', border: 'border-sky-700/30' },
      3: { main: '#8b5cf6', bg: 'bg-violet-950/30', border: 'border-violet-700/30' },
    };

    const _streak = getStreak();
    const _dailyProgress = getDailyProgress();
    const todayMins = _dailyProgress?.minutes || 0;
    const streakCount = _streak?.count || 0;

    return (
      <div className="w-screen h-[100dvh] flex flex-col overflow-hidden" style={{ background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {/* Header */}
        <div className="px-3 md:px-6 py-2 md:py-3 shrink-0" style={{ borderBottom: '1px solid rgba(200,160,80,0.1)' }}>
          <div className="flex items-center gap-3 max-w-2xl mx-auto">
            <button onClick={() => setGameState('menu')} className="p-1 shrink-0" style={{ color: '#6a5a42', background: 'none', border: 'none', cursor: 'pointer' }}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width="20" height="20"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
            </button>
            <div>
              <h2 className="text-base md:text-xl font-bold" style={{ color: '#e8c868', fontFamily: "'Cinzel', serif" }}>Progress</h2>
              <p className="text-[10px] md:text-xs" style={{ color: 'rgba(200,160,80,0.4)' }}>Your learning so far</p>
            </div>
          </div>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-3 md:p-5">
          <div className="max-w-2xl mx-auto space-y-4 md:space-y-5">

            {/* Summary stats */}
            <div className={`grid grid-cols-2 ${!isPortrait ? 'md:grid-cols-4' : ''} gap-2`}>
              {[
                { label: 'In Memory', value: wordsInMemory, sub: 'words retained', color: '#e8c868' },
                { label: 'Studied', value: wordsLearned, sub: 'words seen', color: '#a0c8b8' },
                { label: 'Streak', value: streakCount === 0 ? '—' : `${streakCount} ${streakCount === 1 ? 'day' : 'days'}`, sub: streakCount > 0 ? 'in a row 🔥' : 'no streak yet', color: streakCount > 0 ? '#f97316' : '#4a3a2a' },
                { label: 'Today', value: todayMins > 0 ? `${todayMins} min` : '—', sub: `goal: ${dailyGoalMinutes} min`, color: todayMins >= dailyGoalMinutes ? '#4ade80' : '#6a8090' },
              ].map((item, i) => (
                <div key={i} className="rounded-xl p-3 md:p-4" style={{ background: 'rgba(200,160,80,0.04)', border: '1px solid rgba(200,160,80,0.1)' }}>
                  <div className="text-[9px] md:text-[11px] uppercase tracking-widest mb-1" style={{ color: 'rgba(200,160,80,0.4)', fontFamily: "'Cinzel', serif" }}>{item.label}</div>
                  <div className="text-lg md:text-2xl font-bold tabular-nums" style={{ color: item.color }}>{item.value}</div>
                  <div className="text-[9px] md:text-[11px] mt-0.5" style={{ color: 'rgba(200,160,80,0.3)' }}>{item.sub}</div>
                </div>
              ))}
            </div>

            {/* Words reviewed today — only show if any */}
            {wordsStudiedToday > 0 && (
              <div className="rounded-lg px-3 py-2" style={{ background: 'rgba(200,160,80,0.05)', border: '1px solid rgba(200,160,80,0.08)' }}>
                <span className="text-[10px] md:text-xs" style={{ color: 'rgba(200,160,80,0.4)', fontFamily: "'Cinzel', serif" }}>Words reviewed today: </span>
                <span className="text-[10px] md:text-xs font-bold" style={{ color: 'rgba(232,200,104,0.75)' }}>{wordsStudiedToday}</span>
              </div>
            )}

            {/* Skill Breakdown */}
            {studiedEntries.length > 0 && (
              <div>
                <h3 className="text-[10px] md:text-xs font-bold uppercase tracking-widest mb-2" style={{ color: 'rgba(200,160,80,0.5)', fontFamily: "'Cinzel', serif" }}>Skill Breakdown</h3>
                <div className={`grid ${isPortrait ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                  {RECORD_SKILLS.map((sk, i) => {
                    const { learning, familiar, mastered, total, pct } = skillMastery[sk];
                    const color = RECORD_SKILL_COLORS[sk];
                    return (
                      <div key={sk} className="rounded-xl p-3 md:p-4" style={{ background: `${color}18`, border: `1px solid ${color}45` }}>
                        <div className="flex items-center justify-between mb-2">
                          <div className="flex items-center gap-1.5">
                            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: '17px', color, lineHeight: 1 }}>{RECORD_SKILL_HANZI[sk]}</span>
                            <span className="text-[9px] md:text-[11px] font-semibold uppercase tracking-wide" style={{ color: `${color}dd` }}>{RECORD_SKILL_LABELS[sk]}</span>
                          </div>
                          <span className="text-[10px] md:text-xs font-bold tabular-nums" style={{ color }}>{total > 0 ? `${pct}%` : '—'}</span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden mb-2" style={{ background: `${color}35` }}>
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <div className="flex gap-2 text-[8px] md:text-[10px] tabular-nums">
                          <span style={{ color: '#4a3a2a' }}>Learn <span style={{ color: '#7a6a58' }}>{learning}</span></span>
                          <span style={{ color: '#4a3a2a' }}>Familiar <span style={{ color: '#a89880' }}>{familiar}</span></span>
                          <span style={{ color: `${color}80` }}>Mastered <span style={{ color }}>{mastered}</span></span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* HSK Coverage */}
            <div>
              <h3 className="text-[10px] md:text-xs font-bold uppercase tracking-widest mb-2" style={{ color: 'rgba(200,160,80,0.5)', fontFamily: "'Cinzel', serif" }}>HSK Coverage</h3>
              <div className={`grid ${isPortrait ? 'grid-cols-1' : 'grid-cols-3'} gap-2`}>
                {hskData.map((h, i) => {
                  const c = hskColors[h.lvl];
                  return (
                    <div key={h.lvl} className={`${c.bg} border ${c.border} rounded-xl p-3 md:p-4`}>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-7 h-7 md:w-9 md:h-9 rounded-full flex items-center justify-center font-bold text-xs md:text-sm shrink-0" style={{ background: `${c.main}20`, border: `2px solid ${c.main}60`, color: c.main }}>
                          {h.lvl}
                        </div>
                        <div className="text-xl md:text-2xl font-bold" style={{ color: c.main }}>{h.pct}%</div>
                      </div>
                      <div className="h-1.5 rounded-full overflow-hidden mb-1" style={{ background: `${c.main}15` }}>
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${h.pct}%`, background: c.main }} />
                      </div>
                      <div className="text-[9px] md:text-[11px]" style={{ color: `${c.main}80` }}>{h.studied} / {h.total} words</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Dev role switcher — only visible in dev mode */}
            {typeof localStorage !== 'undefined' && localStorage.getItem('hanziSamurai_devMode') === '1' && (
              <div style={{ marginTop: '24px', padding: '16px', background: 'rgba(255,100,0,0.08)', border: '1px solid rgba(255,100,0,0.3)', borderRadius: '12px' }}>
                <p style={{ color: '#ff6400', fontSize: '11px', fontFamily: "'Cinzel', serif", letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '10px' }}>🛠 Dev: Role Switcher</p>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  {[null, 'student', 'teacher'].map(r => (
                    <button
                      key={r ?? 'customer'}
                      onClick={() => handleSetUserRole(r)}
                      style={{
                        padding: '6px 12px', borderRadius: '8px', fontSize: '12px', cursor: 'pointer',
                        background: userRole === r ? 'rgba(255,100,0,0.3)' : 'rgba(255,100,0,0.08)',
                        border: `1px solid ${userRole === r ? '#ff6400' : 'rgba(255,100,0,0.3)'}`,
                        color: userRole === r ? '#ff6400' : 'rgba(255,180,100,0.7)',
                      }}
                    >
                      {r === null ? 'Customer' : r === 'student' ? 'Student' : 'Teacher'}
                    </button>
                  ))}
                </div>
                <p style={{ color: 'rgba(255,180,100,0.5)', fontSize: '11px' }}>
                  Current role: <strong style={{ color: '#ff6400' }}>{userRole ?? 'customer'}</strong>
                  {classId && <> · classId: <strong style={{ color: '#ff6400' }}>{classId}</strong></>}
                </p>
                {userRole === 'student' && classId && (
                  <button
                    onClick={() => handleSetClassId(null)}
                    style={{ marginTop: '8px', padding: '4px 10px', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', background: 'rgba(255,50,50,0.1)', border: '1px solid rgba(255,50,50,0.3)', color: 'rgba(255,150,150,0.8)' }}
                  >
                    Clear classId
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // VISIONS (drill session) — placeholder until session runner is built
  // ============================================================
  if (gameState === 'visions') {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center" style={{ background: '#0f0a06', color: '#f5ede0' }}>
        <p className="text-lg font-semibold mb-4" style={{ color: '#c8a050' }}>Session mode loading...</p>
        <p className="text-sm mb-6" style={{ color: '#7a6a52' }}>
          {visionsCards.length} cards selected
          {visionsBatches.length > 0 && ` across ${visionsBatches.length} batches`}
        </p>
        <button
          onClick={() => setGameState('menu')}
          className="px-6 py-2 rounded-lg text-sm font-semibold"
          style={{ background: 'rgba(200,160,80,0.15)', color: '#c8a050', border: '1px solid rgba(200,160,80,0.3)' }}
        >
          Back to Menu
        </button>
      </div>
    );
  }

  // ============================================================
  // SENTENCE FORGE — placeholder until forge runner is built
  // ============================================================
  if (gameState === 'sentenceForge') {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center" style={{ background: '#0f0a06', color: '#f5ede0' }}>
        <p className="text-lg font-semibold mb-4" style={{ color: '#f87171' }}>Sentence Forge</p>
        <p className="text-sm mb-6" style={{ color: '#7a6a52' }}>
          {sentenceExercises.length} exercises ready
        </p>
        <button
          onClick={() => setGameState('menu')}
          className="px-6 py-2 rounded-lg text-sm font-semibold"
          style={{ background: 'rgba(200,160,80,0.15)', color: '#c8a050', border: '1px solid rgba(200,160,80,0.3)' }}
        >
          Back to Menu
        </button>
      </div>
    );
  }

  // ============================================================
  // VOICE CHAT — 🍵 Tea House  [DISABLED — pending redesign]
  // ============================================================
  // eslint-disable-next-line no-constant-condition
  if (false && gameState === 'voiceChat') { /* TEA HOUSE — disabled for redesign */
    // ── Helper: build vocab context for the AI ──
    const buildVocabContext = () => {
      const studied = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0);
      const knownWords = studied.map(id => VOCAB_BY_ID[id]?.hanzi).filter(Boolean);
      const now = Date.now();
      const weakWords = studied
        .filter(id => {
          const card = srsMap[id];
          return card.easeFactor < 2.0 || (card.nextReview && card.nextReview < now);
        })
        .map(id => VOCAB_BY_ID[id]?.hanzi)
        .filter(Boolean)
        .slice(0, 30);
      const recentWords = studied
        .sort((a, b) => (srsMap[b]?.lastSeen || 0) - (srsMap[a]?.lastSeen || 0))
        .slice(0, 20)
        .map(id => VOCAB_BY_ID[id]?.hanzi)
        .filter(Boolean);
      const maxHsk = hskLevels
        ? (hskLevels[2] ? 3 : hskLevels[1] ? 2 : 1)
        : getMaxHsk(stageNum);
      return { knownWords, weakWords, recentWords, hskLevel: maxHsk, studiedCount: studied.length, studentFacts: chatStudentFacts };
    };

    // ── Helper: send message to AI ──
    // hidden=true sends the message to the API without showing it in chat (used for game start triggers)
    const sendChatMessage = async (userText, gameModeOverride, hidden = false) => {
      if (!userText.trim() || chatLoading) return;
      const userMsg = { role: 'user', content: userText.trim(), timestamp: Date.now() };
      const messagesWithTrigger = [...chatMessages, userMsg];
      if (!hidden) setChatMessages(messagesWithTrigger);
      setChatInput('');
      setChatTranscript('');
      setChatLoading(true);
      setChatError(null);

      try {
        const vocabContext = buildVocabContext();
        const apiMessages = messagesWithTrigger.map(m => ({ role: m.role, content: m.content }));
        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: apiMessages, vocabContext, gameMode: gameModeOverride ?? chatGameMode }),
        });
        if (!resp.ok) {
          let errMsg = `API error ${resp.status}`;
          try { const errData = await resp.json(); if (errData.error) errMsg = errData.error; } catch (_) {}
          throw new Error(errMsg);
        }
        const data = await resp.json();
        if (data.error) throw new Error(data.error);

        const aiMsg = {
          role: 'assistant',
          content: data.content || '',
          pinyin: data.pinyin || '',
          english: data.english || '',
          newWords: data.newWords || [],
          audioBlob: null,
          timestamp: Date.now(),
          gameData: data.gameData || null,
        };
        setChatMessages(prev => [...prev, aiMsg]);
        setChatStats(prev => ({ ...prev, messagesExchanged: prev.messagesExchanged + 1 }));

        // Update game state from AI response
        if (data.gameData) {
          setChatGameData(prev => ({
            ...prev,
            score: data.gameData.score ?? prev?.score ?? 0,
            round: data.gameData.round ?? prev?.round ?? 0,
          }));
          if (data.gameData.event === 'game_over') {
            setTimeout(() => { setChatGameMode(null); setChatGameData(null); }, 5000);
          }
        }

        // Accumulate learned facts about the student (cross-session memory)
        if (data.learnedFacts && data.learnedFacts.length > 0) {
          setChatStudentFacts(prev => {
            const updated = [...prev, ...data.learnedFacts.filter(f => !prev.includes(f))].slice(-30); // cap at 30 facts
            try { localStorage.setItem('hanzi_yun_memory', JSON.stringify(updated)); } catch (_) {}
            return updated;
          });
        }

        // Instant TTS via Web Speech
        if (data.content && typeof window !== 'undefined' && window.speechSynthesis) {
          try {
            const utt = new SpeechSynthesisUtterance(data.content);
            utt.lang = 'zh-CN';
            utt.rate = chatSlowMode ? 0.65 : 0.9;
            utt.volume = _speechVolScale;
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utt);
          } catch (_) { /* fallback silently */ }
        }

        // Background: fetch premium ElevenLabs audio
        if (data.content) {
          fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: data.content, speed: chatSlowMode ? 0.75 : 1.0 }),
          })
            .then(r => r.ok ? r.blob() : null)
            .then(blob => {
              if (blob) {
                const url = URL.createObjectURL(blob);
                setChatMessages(prev => prev.map((m, i) =>
                  i === prev.length - 1 && m.role === 'assistant' ? { ...m, audioBlob: url } : m
                ));
              }
            })
            .catch(() => { /* premium audio unavailable, Web Speech is fallback */ });
        }
      } catch (err) {
        console.error('Tea House error:', err);
        const msg = err.message || '';
        if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) {
          setChatError('Network error — check your connection');
        } else {
          setChatError(msg || 'Failed to get response');
        }
      } finally {
        setChatLoading(false);
      }
    };

    // Auto-greet: have Yun say hello first (triggered by ref flag from hook above)
    if (chatOpenedRef.current && chatMessages.length === 0 && !chatLoading) {
      chatOpenedRef.current = false;
      setTimeout(async () => {
        setChatLoading(true);
        try {
          const vocabContext = buildVocabContext();
          const resp = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              messages: [{ role: 'user', content: chatGameMode
                ? `Start the ${chatGameMode} game with the student (this is an automatic game start)`
                : 'Say hi and start a conversation (this is an automatic greeting — the student just entered the chat)' }],
              vocabContext,
              gameMode: chatGameMode || undefined,
            }),
          });
          if (!resp.ok) throw new Error(`API error: ${resp.status}`);
          const data = await resp.json();
          if (data.error) throw new Error(data.error);
          setChatMessages([{
            role: 'assistant', content: data.content || '你好！', pinyin: data.pinyin || '',
            english: data.english || '', newWords: data.newWords || [], audioBlob: null, timestamp: Date.now(),
            gameData: data.gameData || null,
          }]);
          // Update game data from greeting response
          if (data.gameData) {
            setChatGameData(prev => ({
              ...prev,
              score: data.gameData.score ?? prev?.score ?? 0,
              round: data.gameData.round ?? prev?.round ?? 0,
            }));
          }
          // Accumulate any learned facts from greeting
          if (data.learnedFacts && data.learnedFacts.length > 0) {
            setChatStudentFacts(prev => {
              const updated = [...prev, ...data.learnedFacts.filter(f => !prev.includes(f))].slice(-30);
              try { localStorage.setItem('hanzi_yun_memory', JSON.stringify(updated)); } catch (_) {}
              return updated;
            });
          }
          if (data.content && window.speechSynthesis) {
            try {
              const utt = new SpeechSynthesisUtterance(data.content);
              utt.lang = 'zh-CN'; utt.rate = chatSlowMode ? 0.65 : 0.9; utt.volume = _speechVolScale;
              window.speechSynthesis.cancel(); window.speechSynthesis.speak(utt);
            } catch (_) {}
          }
        } catch (err) {
          console.error('Tea House greeting error:', err);
          // Fallback: show a hardcoded greeting so the user isn't stuck
          setChatMessages([{
            role: 'assistant', content: '你好！欢迎来茶馆坐坐！', pinyin: 'Nǐ hǎo! Huānyíng lái cháguǎn zuòzuo!',
            english: 'Hello! Welcome to the tea house, take a seat!', newWords: [], audioBlob: null, timestamp: Date.now(),
          }]);
        } finally {
          setChatLoading(false);
        }
      }, 0);
    }

    // ── Helper: play audio for a message ──
    const playChatAudio = (idx) => {
      const msg = chatMessages[idx];
      if (!msg || msg.role !== 'assistant') return;

      // Stop current audio
      if (chatAudioRef.current) {
        chatAudioRef.current.pause();
        chatAudioRef.current = null;
      }
      if (window.speechSynthesis) window.speechSynthesis.cancel();

      setChatPlayingIdx(idx);

      if (msg.audioBlob) {
        // Premium ElevenLabs audio available
        const audio = new Audio(msg.audioBlob);
        audio.playbackRate = chatSlowMode ? 0.75 : 1.0;
        audio.volume = _speechVolScale;
        audio.onended = () => setChatPlayingIdx(-1);
        audio.onerror = () => setChatPlayingIdx(-1);
        chatAudioRef.current = audio;
        audio.play().catch(() => setChatPlayingIdx(-1));
      } else {
        // Web Speech fallback
        const utt = new SpeechSynthesisUtterance(msg.content);
        utt.lang = 'zh-CN';
        utt.rate = chatSlowMode ? 0.65 : 0.9;
        utt.volume = _speechVolScale;
        utt.onend = () => setChatPlayingIdx(-1);
        window.speechSynthesis.speak(utt);
      }
    };

    // ── STT: start/stop recording ──
    const startChatRecording = () => {
      if (chatRecording) return;
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) { setChatError('Speech recognition not supported in this browser'); return; }

      const recognition = new SpeechRecognition();
      recognition.lang = 'zh-CN';
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.onresult = (e) => {
        let transcript = '';
        for (let i = 0; i < e.results.length; i++) {
          transcript += e.results[i][0].transcript;
        }
        setChatTranscript(transcript);
      };
      recognition.onerror = (e) => {
        if (e.error !== 'no-speech' && e.error !== 'aborted') {
          setChatError(`Mic error: ${e.error}`);
        }
        setChatRecording(false);
      };
      recognition.onend = () => {
        setChatRecording(false);
      };
      chatRecognitionRef.current = recognition;
      recognition.start();
      setChatRecording(true);
      setChatTranscript('');
    };

    const stopChatRecording = () => {
      const rec = chatRecognitionRef.current;
      if (rec) {
        // Wait for onend (fires after final onresult) before transferring transcript
        rec.onend = () => {
          setChatRecording(false);
          setTimeout(() => {
            setChatTranscript(prev => {
              const t = prev.trim();
              if (t) {
                setChatInput(cur => {
                  const combined = cur ? cur + t : t;
                  if (chatAutoSend) sendChatMessage(combined);
                  return combined;
                });
              }
              return '';
            });
          }, 100);
        };
        rec.stop();
        chatRecognitionRef.current = null;
      } else {
        setChatRecording(false);
      }
    };

    return (
      <div className="w-screen bg-gradient-to-b from-stone-950 via-stone-900 to-stone-950 flex flex-col overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', overscrollBehavior: 'none', paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>

        {/* Header */}
        <div className="px-3 md:px-6 py-2 md:py-3 border-b border-stone-700/50 shrink-0">
          <div className="flex justify-between items-center max-w-2xl mx-auto">
            <div className="flex items-center gap-2">
              <span className="text-sm md:text-lg">🍵</span>
              <span className="text-amber-400 text-xs md:text-base font-bold" style={{ fontFamily: "'Cinzel', serif" }}>Tea House</span>
              <span className="text-stone-600 text-[10px] md:text-sm">with Yun</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setChatSlowMode(s => !s)}
                className="text-xs px-2.5 py-1.5 rounded transition-all"
                style={{
                  background: chatSlowMode ? 'rgba(200,160,80,0.3)' : 'rgba(80,60,40,0.3)',
                  color: chatSlowMode ? '#e8c868' : '#6a5a4a',
                  border: `1px solid ${chatSlowMode ? 'rgba(200,160,80,0.5)' : 'rgba(80,60,40,0.3)'}`,
                }}
              >
                Slow
              </button>
              <button
                onClick={() => {
                  setChatShowPinyin(s => {
                    if (!s) setChatRevealedMsgs(new Set(chatMessages.map((_, idx) => idx)));
                    else setChatRevealedMsgs(new Set());
                    return !s;
                  });
                }}
                className="text-xs px-2.5 py-1.5 rounded transition-all"
                style={{
                  background: chatShowPinyin ? 'rgba(200,160,80,0.3)' : 'rgba(80,60,40,0.3)',
                  color: chatShowPinyin ? '#e8c868' : '#6a5a4a',
                  border: `1px solid ${chatShowPinyin ? 'rgba(200,160,80,0.5)' : 'rgba(80,60,40,0.3)'}`,
                  fontFamily: "'Noto Serif SC', serif",
                }}
              >
                拼
              </button>
              <button
                onClick={() => setChatAutoSend(s => !s)}
                className="text-xs px-2.5 py-1.5 rounded transition-all"
                style={{
                  background: chatAutoSend ? 'rgba(200,160,80,0.3)' : 'rgba(80,60,40,0.3)',
                  color: chatAutoSend ? '#e8c868' : '#6a5a4a',
                  border: `1px solid ${chatAutoSend ? 'rgba(200,160,80,0.5)' : 'rgba(80,60,40,0.3)'}`,
                }}
                title="Auto-send voice input"
              >
                ▶
              </button>
              {/* Game picker */}
              <div className="relative">
                <button
                  onClick={() => setChatGamePicker(p => !p)}
                  className="text-xs px-2.5 py-1.5 rounded transition-all"
                  style={{
                    background: chatGameMode ? 'rgba(200,160,80,0.3)' : 'rgba(80,60,40,0.3)',
                    color: chatGameMode ? '#e8c868' : '#6a5a4a',
                    border: `1px solid ${chatGameMode ? 'rgba(200,160,80,0.5)' : 'rgba(80,60,40,0.3)'}`,
                  }}
                >
                  {chatGameMode ? '🎮' : 'Games'}
                </button>
                {chatGamePicker && (
                  <>
                  <div className="fixed inset-0 z-40" onClick={() => setChatGamePicker(false)} />
                  <div className="absolute right-0 top-full mt-1 w-48 rounded-lg overflow-hidden z-50" style={{ background: 'rgba(30,20,15,0.97)', border: '1px solid rgba(200,160,80,0.3)', boxShadow: '0 8px 24px rgba(0,0,0,0.5)' }}>
                    {chatGameMode && (
                      <button onClick={() => { setChatGameMode(null); setChatGameData(null); setChatGamePicker(false); }}
                        className="w-full text-left px-3 py-2 text-xs text-red-400 hover:bg-stone-800/50 border-b border-stone-700/30">
                        End Game
                      </button>
                    )}
                    {[
                      { id: 'wordChain', name: '接龙', desc: 'Sentence Builder' },
                      { id: 'echo', name: '回声', desc: 'Echo Drill' },
                      { id: 'finishSentence', name: '接话', desc: 'Finish Sentence' },
                      { id: 'whatAmI', name: '猜猜看', desc: 'What Am I?' },
                      { id: 'twoTruths', name: '两真一假', desc: '2 Truths 1 Lie' },
                      { id: 'expandIt', name: '变长', desc: 'Expand It' },
                      { id: 'opposites', name: '反义词', desc: 'Opposites' },
                    ].map(g => (
                      <button key={g.id}
                        onClick={() => {
                          setChatGamePicker(false);
                          setChatGameMode(g.id);
                          setChatGameData({ score: 0, round: 0 });
                          sendChatMessage(`Start the ${g.id} game now`, g.id, true);
                        }}
                        disabled={chatGameMode === g.id}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-stone-800/50 transition-colors"
                        style={{ color: chatGameMode === g.id ? '#5a4a3a' : '#c8a868', opacity: chatGameMode === g.id ? 0.5 : 1 }}>
                        <span className="font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{g.name}</span>
                        <span className="text-stone-500 ml-1.5">{g.desc}</span>
                      </button>
                    ))}
                  </div>
                  </>
                )}
              </div>
              <button
                onClick={() => {
                  if (chatAudioRef.current) { chatAudioRef.current.pause(); chatAudioRef.current = null; }
                  if (window.speechSynthesis) window.speechSynthesis.cancel();
                  if (chatRecognitionRef.current) { chatRecognitionRef.current.stop(); chatRecognitionRef.current = null; }
                  setChatGameMode(null); setChatGameData(null); setChatGamePicker(false);
                  // Persist chatStats
                  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'); s.chatStats = chatStats; localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (_) {}
                  setGameState('menu');
                }}
                className="px-3 py-1.5 bg-stone-700 text-stone-300 rounded hover:bg-stone-600 text-xs transition-colors"
              >
                ✕
              </button>
            </div>
          </div>
        </div>

        {/* Game score banner */}
        {chatGameMode && chatGameData && (
          <div className="px-3 py-1.5 text-center shrink-0" style={{ background: 'rgba(200,160,80,0.08)', borderBottom: '1px solid rgba(200,160,80,0.15)' }}>
            <span className="text-xs font-bold text-amber-500/70" style={{ fontFamily: "'Noto Serif SC', serif" }}>
              {{ wordChain: '接龙', echo: '回声', finishSentence: '接话', whatAmI: '猜猜看', twoTruths: '两真一假', expandIt: '变长', opposites: '反义词' }[chatGameMode]}
            </span>
            <span className="text-xs text-amber-400 ml-3">Score: {chatGameData.score || 0}</span>
            {chatGameData.round > 0 && <span className="text-xs text-stone-500 ml-2">Round {chatGameData.round}</span>}
          </div>
        )}

        {/* Chat messages area */}
        <div ref={chatScrollRef} className="flex-1 overflow-y-auto px-3 md:px-6 py-3 md:py-4">
          <div className="max-w-2xl mx-auto space-y-3 md:space-y-4">
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`} style={{ animation: `fadeInUp 0.3s ease-out` }}>
                <div
                  className="max-w-[85%] md:max-w-[70%] rounded-xl px-3 md:px-4 py-2 md:py-3"
                  style={{
                    background: msg.role === 'user' ? 'rgba(80,60,40,0.4)' : 'rgba(42,28,20,0.6)',
                    borderLeft: msg.role === 'assistant' ? '3px solid rgba(200,160,80,0.4)' : 'none',
                    borderRight: msg.role === 'user' ? '3px solid rgba(100,80,60,0.3)' : 'none',
                    cursor: msg.role === 'assistant' && (msg.pinyin || msg.english) ? 'pointer' : undefined,
                  }}
                  onClick={() => {
                    if (msg.role === 'assistant' && (msg.pinyin || msg.english)) {
                      setChatRevealedMsgs(prev => {
                        const next = new Set(prev);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        return next;
                      });
                    }
                  }}
                >
                  {msg.role === 'assistant' ? (
                    <>
                      {/* Chinese text with new words highlighted + 【bracket】 styled blocks */}
                      {(() => {
                        // Split content by 【...】 bracketed phrases (echo repeat targets, etc.)
                        const bracketRegex = /【([^】]+)】/g;
                        const contentStr = msg.content || '';
                        const segments = [];
                        let lastIdx = 0;
                        let match;
                        while ((match = bracketRegex.exec(contentStr)) !== null) {
                          if (match.index > lastIdx) segments.push({ text: contentStr.slice(lastIdx, match.index), type: 'normal' });
                          segments.push({ text: match[1], type: 'bracket' });
                          lastIdx = match.index + match[0].length;
                        }
                        if (lastIdx < contentStr.length) segments.push({ text: contentStr.slice(lastIdx), type: 'normal' });
                        // If no brackets found, treat whole content as one segment
                        if (segments.length === 0) segments.push({ text: contentStr, type: 'normal' });

                        // Render function for normal text (with newWords highlighting)
                        const renderNormal = (text, segKey) => {
                          if (msg.newWords && msg.newWords.length > 0) {
                            const parts = [];
                            let remaining = text;
                            const normalizedWords = msg.newWords.map(w => typeof w === 'string' ? w : w.zh);
                            const sortedWords = [...normalizedWords].sort((a, b) => text.indexOf(a) - text.indexOf(b));
                            for (const w of sortedWords) {
                              const idx = remaining.indexOf(w);
                              if (idx === -1) continue;
                              if (idx > 0) parts.push({ text: remaining.slice(0, idx), isNew: false });
                              parts.push({ text: w, isNew: true, word: w });
                              remaining = remaining.slice(idx + w.length);
                            }
                            if (remaining) parts.push({ text: remaining, isNew: false });
                            return parts.map((part, pi) =>
                              part.isNew ? (
                                <span
                                  key={`${segKey}-${pi}`}
                                  onClick={(e) => { e.stopPropagation(); setChatTappedWord(chatTappedWord?.word === part.word && chatTappedWord?.msgIdx === i ? null : { word: part.word, msgIdx: i }); }}
                                  style={{ color: '#e8c868', textDecoration: 'underline', textDecorationColor: 'rgba(200,160,80,0.5)', textUnderlineOffset: '3px', cursor: 'pointer', borderRadius: '2px', padding: '0 1px', background: chatTappedWord?.word === part.word && chatTappedWord?.msgIdx === i ? 'rgba(200,160,80,0.15)' : 'transparent', transition: 'background 0.2s' }}
                                >{part.text}</span>
                              ) : <span key={`${segKey}-${pi}`}>{part.text}</span>
                            );
                          }
                          return text;
                        };

                        return segments.map((seg, si) =>
                          seg.type === 'bracket' ? (
                            <div key={si} className="my-2 py-2.5 px-4 rounded-xl text-center" style={{
                              background: 'rgba(200,160,80,0.08)',
                              border: '1px solid rgba(200,160,80,0.2)',
                              boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                            }}>
                              <div className="text-lg md:text-2xl font-bold text-amber-200 leading-relaxed" style={{ fontFamily: "'Noto Serif SC', serif", letterSpacing: '0.05em' }}>{seg.text}</div>
                            </div>
                          ) : (
                            <p key={si} className="text-sm md:text-lg text-stone-200 leading-relaxed">{renderNormal(seg.text, si)}</p>
                          )
                        );
                      })()}
                      {/* New word popup card — tap highlighted word to toggle */}
                      {chatTappedWord && chatTappedWord.msgIdx === i && (() => {
                        const w = chatTappedWord.word;
                        const ids = HANZI_TO_IDS[w] || [];
                        const vocabEntry = ids.length > 0 ? VOCAB_BY_ID[ids[0]] : null;
                        // Look up AI-provided data for this word (new format: {zh,py,en})
                        const aiWord = !vocabEntry && msg.newWords ? msg.newWords.find(nw => typeof nw === 'object' && nw.zh === w) : null;
                        const pinyin = vocabEntry?.pinyin || aiWord?.py || null;
                        const english = vocabEntry?.english || aiWord?.en || null;
                        return (
                          <div className="mt-1.5 rounded-lg px-3 py-2" style={{ background: 'rgba(200,160,80,0.1)', border: '1px solid rgba(200,160,80,0.25)' }} onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-baseline gap-2">
                              <span className="text-base md:text-xl font-bold text-amber-300" style={{ fontFamily: "'Noto Serif SC', serif" }}>{w}</span>
                              {pinyin && <span className="text-xs text-amber-500/70">{pinyin}</span>}
                            </div>
                            {english ? <p className="text-xs text-stone-400 mt-0.5">{english}</p> : <p className="text-xs text-stone-500 mt-0.5 italic">New expression</p>}
                          </div>
                        );
                      })()}
                      {(chatShowPinyin || chatRevealedMsgs.has(i)) && msg.pinyin && <p className="text-xs text-amber-500/60 mt-1" style={{ animation: 'fadeIn 0.2s ease-out' }}>{msg.pinyin}</p>}
                      {(chatShowPinyin || chatRevealedMsgs.has(i)) && msg.english && <p className="text-xs text-stone-500 mt-0.5" style={{ animation: 'fadeIn 0.2s ease-out' }}>{msg.english}</p>}
                      {msg.role === 'assistant' && (msg.pinyin || msg.english) && !chatShowPinyin && !chatRevealedMsgs.has(i) && (
                        <p className="text-[9px] text-stone-600 mt-1 select-none">tap to translate</p>
                      )}
                      {/* Speaker button */}
                      <button
                        onClick={() => playChatAudio(i)}
                        className="mt-1.5 w-7 h-7 rounded-full flex items-center justify-center text-sm transition-all"
                        style={{ background: chatPlayingIdx === i ? 'rgba(200,160,80,0.25)' : 'rgba(60,45,30,0.3)', color: chatPlayingIdx === i ? '#e8c868' : '#8a7a6a' }}
                      >
                        {chatPlayingIdx === i ? '◼' : <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg>}
                      </button>
                      {/* Two Truths tappable options */}
                      {msg.gameData?.options && msg.gameData.event === 'round_start' && i === chatMessages.length - 1 && (
                        <div className="mt-2 space-y-1.5">
                          {msg.gameData.options.map((opt, oi) => (
                            <button
                              key={oi}
                              onClick={() => sendChatMessage(`${'一二三'[oi]}`)}
                              className="block w-full text-left px-3 py-2 rounded text-sm transition-all hover:brightness-110"
                              style={{ background: 'rgba(80,60,40,0.3)', color: '#c8a868', border: '1px solid rgba(200,160,80,0.2)' }}
                            >
                              <span className="font-bold mr-1">{'一二三'[oi]}、</span>{opt}
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="text-sm md:text-base text-stone-300">{msg.content}</p>
                  )}
                </div>
              </div>
            ))}

            {/* Typing indicator */}
            {chatLoading && (
              <div className="flex justify-start" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                <div className="rounded-xl px-4 py-3" style={{ background: 'rgba(42,28,20,0.6)', borderLeft: '3px solid rgba(200,160,80,0.4)' }}>
                  <div className="flex gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500/50 animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500/50 animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500/50 animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                </div>
              </div>
            )}

            {/* Error message */}
            {chatError && (
              <div className="text-center py-3 px-4">
                <p className="text-xs text-red-400/80 mb-2">{chatError}</p>
                <div className="flex justify-center gap-3">
                  <button onClick={() => { setChatError(null); const lastUser = [...chatMessages].reverse().find(m => m.role === 'user'); sendChatMessage(lastUser?.content || '你好！'); }} className="text-xs text-amber-400 px-3 py-1 rounded bg-stone-800/50 border border-stone-700/30">Retry</button>
                  <button onClick={() => setChatError(null)} className="text-xs text-stone-500 px-3 py-1">Dismiss</button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Input area — WhatsApp-style single row */}
        <div className="px-3 md:px-6 py-2 md:py-3 border-t border-stone-700/50 shrink-0">
          <form autoComplete="off" onSubmit={e => { e.preventDefault(); if (chatInput.trim() && !chatRecording) sendChatMessage(chatInput.trim()); }} className="max-w-2xl mx-auto">
            {/* Live transcript hint while recording */}
            {chatRecording && chatTranscript && (
              <p className="text-xs text-amber-400/60 italic mb-1.5 truncate">{chatTranscript}</p>
            )}
            <div className="flex items-center gap-2">
              <input
                type="search"
                name="hanzi-chat-zh-input"
                id="hanzi-chat-zh-input"
                inputMode="text"
                enterKeyHint="send"
                lang="zh-CN"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                aria-autocomplete="none"
                data-form-type="other"
                data-lpignore="true"
                data-1p-ignore="true"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onFocus={() => {
                  setTimeout(() => {
                    if (chatScrollRef.current) chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
                  }, 300);
                }}
                placeholder={chatRecording ? 'Listening...' : 'Type in Chinese...'}
                className="flex-1 bg-stone-800/50 border border-stone-700/30 rounded-full px-4 py-2.5 text-sm text-stone-200 placeholder-stone-600 outline-none focus:border-amber-600/40 transition-colors [&::-webkit-search-decoration]:hidden [&::-webkit-search-cancel-button]:hidden"
                disabled={chatLoading}
              />
              {/* Context-sensitive action button: Send when text, Mic when empty */}
              {chatInput.trim() && !chatRecording ? (
                <button
                  type="submit"
                  disabled={chatLoading}
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all"
                  style={{
                    background: !chatLoading ? 'rgba(200,160,80,0.35)' : 'rgba(60,45,30,0.3)',
                    color: !chatLoading ? '#e8c868' : '#5a4a3a',
                  }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M3.478 2.405a.75.75 0 0 0-.926.94l2.432 7.905H13.5a.75.75 0 0 1 0 1.5H4.984l-2.432 7.905a.75.75 0 0 0 .926.94 60.519 60.519 0 0 0 18.445-8.986.75.75 0 0 0 0-1.218A60.517 60.517 0 0 0 3.478 2.405Z" /></svg>
                </button>
              ) : (
                <button
                  type="button"
                  onMouseDown={startChatRecording}
                  onMouseUp={stopChatRecording}
                  onMouseLeave={() => { if (chatRecording) stopChatRecording(); }}
                  onTouchStart={(e) => { e.preventDefault(); startChatRecording(); }}
                  onTouchEnd={(e) => { e.preventDefault(); stopChatRecording(); }}
                  onTouchCancel={() => { if (chatRecording) stopChatRecording(); }}
                  disabled={chatLoading}
                  className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-all select-none"
                  style={{
                    background: chatRecording ? 'rgba(220,60,60,0.35)' : 'rgba(60,45,30,0.5)',
                    color: chatRecording ? '#f87171' : '#8a7a6a',
                    boxShadow: chatRecording ? '0 0 12px rgba(220,60,60,0.3)' : 'none',
                    opacity: chatLoading ? 0.5 : 1,
                  }}
                >
                  {chatRecording ? (
                    <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                  ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M8.25 4.5a3.75 3.75 0 1 1 7.5 0v8.25a3.75 3.75 0 1 1-7.5 0V4.5Z" /><path d="M6 10.5a.75.75 0 0 1 .75.75v1.5a5.25 5.25 0 1 0 10.5 0v-1.5a.75.75 0 0 1 1.5 0v1.5a6.751 6.751 0 0 1-6 6.709v2.291h3a.75.75 0 0 1 0 1.5h-7.5a.75.75 0 0 1 0-1.5h3v-2.291a6.751 6.751 0 0 1-6-6.709v-1.5A.75.75 0 0 1 6 10.5Z" /></svg>
                  )}
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  }



  // No matching game state
  return null;
}
