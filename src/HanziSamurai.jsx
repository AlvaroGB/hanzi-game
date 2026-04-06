/* global __BUILD_HASH__ */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
import { signInWithGoogle, signOutUser, deleteUserData, submitFeedback } from './firebase';
import { useFirebaseAuth } from './hooks/useFirebaseAuth';
import { useCloudSync } from './hooks/useCloudSync';
// ── Extracted constants ──
import { ALL_VOCAB, HANZI_TO_IDS, MULTI_MEANING, VOCAB_BY_ID, SYNONYM_MAP, ANTONYM_MAP, EXAMPLE_SENTENCES, TOPIC_DEFS, TOPIC_MAP, FAMILY_MAP, FAMILY_DEFS } from './constants/vocabData.js';
import { SEPARABLE_VERBS, SEPARABLE_EXAMPLES } from './constants/separableVerbs.js';
import TYPE_STYLES from './constants/typeStyles.js';
import PARTICLE_GRAMMAR from './constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from './constants/prepositionGrammar.js';
import HSK_GRAMMAR from './constants/hskGrammar.js';
import { MW_DEFS, NOUN_MW } from './constants/measureWords.js';
import WORD_BREAKDOWN from './constants/wordBreakdown.js';
import { COLLOCATION_PAIRS } from './constants/collocations.js';
import { getConfusablesForWord, CONFUSABLE_MAP } from './constants/confusables.js';
import { RADICAL_DEFS, getRadicalsForChar } from './constants/radicals.js';
import RadicalQuizCard from './components/RadicalQuizCard.jsx';
import GuideScreen from './components/GuideScreen.jsx';
import MainMenu from './components/MainMenu.jsx';
import ContextCard from './components/ContextCard.jsx';
import CollocationCard from './components/CollocationCard.jsx';
import SlotCounter from './components/SlotCounter.jsx';
import RatingButtons from './components/RatingButtons.jsx';
import { selectSentenceExercises, getExerciseCount, getGrammarHint, SPICE_PROFILES } from './constants/sentenceForge.js';
const BASE_W = 800, BASE_H = 450, H = BASE_H;
// ── Extracted utilities ──
import { newSrsCard, sm2Update, getMaxHsk, getEnabledHskLevels, updateSrsSkill, updateSrsSkillWithSiblings, newMultiSrsEntry, isMultiEntry, getSkillCard, getDisplayMastery, getWeakestSkill, selectVisionsCardsMulti, applyCrossWordBonus, SKILL_SRS_PARAMS, isStruggling } from './utils/srs.js';
import { getTonePairs, getSoundConfusionPairs, getSandhiPairs, getSandhiRules } from './utils/phoneticPairs.js';
import PhoneticsDrillCard from './components/PhoneticsDrillCard.jsx';
import CharDiscCard from './components/CharDiscCard.jsx';
import WritingCard from './components/WritingCard.jsx';
import WritingQuizCard from './components/WritingQuizCard.jsx';
import WordFamilyCard from './components/WordFamilyCard.jsx';
import { findWordIndex, highlightWordInSentence } from './utils/highlightWord.js';
import { SAVE_KEY, SAVE_VERSION, defaultStats, saveGame, loadGame, clearSave } from './utils/saveLoad.js';
import { updateStreak, addDailyMinutes, DAILY_GOAL_MINUTES } from './utils/streak.js';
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






// Auto-fullscreen: one-time listener fires on the earliest user gesture (mobile only).
// Android requires a user gesture — this captures it before any React handler runs.
if (/Mobi|Android/i.test(navigator.userAgent)) {
  const _fsOnce = () => {
    if (!document.fullscreenElement) {
      const el = document.documentElement;
      (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen)?.call(el)?.catch(() => {});
    }
  };
  document.addEventListener('touchstart', _fsOnce, { once: true, capture: true, passive: true });
  document.addEventListener('click', _fsOnce, { once: true, capture: true });
}

// tryFullscreen is kept for re-acquiring fullscreen after the app returns from background
const tryFullscreen = () => {
  if (!/Mobi|Android/i.test(navigator.userAgent)) return;
  if (document.fullscreenElement) return;
  const el = document.documentElement;
  (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen)?.call(el)?.catch(() => {});
};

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
  const [playerHP, setPlayerHP] = useState(5);
  const [stageNum, setStageNum] = useState(1);
  const stageNumRef = useRef(stageNum);
  stageNumRef.current = stageNum; // keep ref in sync for game loop reads without re-mounting effect
  const [dialogueCapture, setDialogueCapture] = useState(null);
  const [scrollBanners, setScrollBanners] = useState([]);  // Array of banners for stacking
  const [radicalCard, setRadicalCard] = useState(null);   // Passive radical intro card (Wave 1)
  const seenRadicalsRef = useRef(new Set());               // Radicals shown this session
  const [chargingSkillIdx, setChargingSkillIdx] = useState(null);  // React state mirror for mobile button re-render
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
  // HSK level toggles: null = auto (linear progression), [bool,bool,bool] = custom override
  const [hskLevels, setHskLevels] = useState(null);
  const hskLevelsRef = useRef(hskLevels);
  hskLevelsRef.current = hskLevels;
  const [stageSkills, setStageSkills] = useState([]);
  const [flippedCards, setFlippedCards] = useState([false, false, false, false]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewRatings, setReviewRatings] = useState({});
  const [reviewRevealed, setReviewRevealed] = useState(false);
  const [reviewIntro, setReviewIntro] = useState(true);
  const [introLines, setIntroLines] = useState(null); // null or { lines: [], skills } for story intro
  const [tutorialHint, setTutorialHint] = useState(null); // { text, timer } for in-game hints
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
  const [isEndless, setIsEndless] = useState(false);
  // ── Visions flashcard state ──
  const [visionsMode, setVisionsMode] = useState(null); // null | 'activeRecall' | 'recognition' | 'listening' | 'measureWord' | 'antonym'
  const [visionsCards, setVisionsCards] = useState([]);
  const [visionsIndex, setVisionsIndex] = useState(0);
  const [visionsFlipped, setVisionsFlipped] = useState(false);
  const [visionsTransitioning, setVisionsTransitioning] = useState(false);
  const [visionsResults, setVisionsResults] = useState([]);
  const [visionsBatches, setVisionsBatches] = useState(null); // Smart Mix: array of {skill, mode, cards}
  const [visionsBatchIndex, setVisionsBatchIndex] = useState(0);
  const [visionsSmartMix, setVisionsSmartMix] = useState(false); // true when in Smart Mix mode
  const [visionsFamilyExpanded, setVisionsFamilyExpanded] = useState(false); // collapsible families on card back
  const [visionsConfusExpanded, setVisionsConfusExpanded] = useState(false); // collapsible confusables on card back
  const [visionsUnlockAnim, setVisionsUnlockAnim] = useState(null); // {vocab} when a new word is unlocked
  const [visionsDrillIntro, setVisionsDrillIntro] = useState(null); // {mode, skill} — brief interstitial on drill type change
  const [visionsDrillIntroFading, setVisionsDrillIntroFading] = useState(false); // true during fade-out animation
  const [visionsSessionPlan, setVisionsSessionPlan] = useState(false); // true → show session plan roadmap overlay
  const [visionsNewWordIntro, setVisionsNewWordIntro] = useState(null); // vocab obj when new-word intro overlay is active
  const [visionsNewWordIntroFading, setVisionsNewWordIntroFading] = useState(false); // true during fade-out animation
  const [visionsRecoveryCard, setVisionsRecoveryCard] = useState(null); // vocab obj when recovery interstitial is active
  const [visionsIsFreePractice, setVisionsIsFreePractice] = useState(false); // true → free practice (no daily goal credit)
  const [visionsCelebration, setVisionsCelebration] = useState(null); // '5连胜！' or null
  const [visionsSkillFlash, setVisionsSkillFlash] = useState(null); // { skill } — brief skill-up indicator
  const [showModePicker, setShowModePicker] = useState(false); // home screen: inline mode picker under recommended card
  const visionsAutoPlayRef = useRef(-1);
  const visionsIntroShownRef = useRef(new Set()); // set of card indices that have already shown the new-word intro this session
  const streakUpdatedRef = useRef(false); // guard: only call updateStreak once per session
  const visionsSessionStartRef = useRef(0); // timestamp when session started (for daily minutes tracking)
  const visionsCardStartRef = useRef(0);  // timestamp when current card was shown
  const correctStreakRef = useRef(0); // consecutive correct answers for micro-celebration
  const ratingCountRef = useRef(0);
  const [visionsResponseMs, setVisionsResponseMs] = useState(null); // ms from card shown → flip (for speed indicator)
  const forgeExerciseStartRef = useRef(0);  // timestamp when current forge exercise was shown
  const [waveTransition, setWaveTransition] = useState(null);  // { wave: N } during wave transitions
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
  const { user, authLoading, userRole } = useFirebaseAuth();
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
  const [encounteredDialogues, setEncounteredDialogues] = useState([]);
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
  // ── Sentence Forge state ──
  const [sentenceExercises, setSentenceExercises] = useState([]); // array of exercise objects
  const [sentenceIndex, setSentenceIndex] = useState(0); // current exercise index
  const [sentenceResults, setSentenceResults] = useState([]); // array of { correct, exercise }
  const [sentenceForgeMode, setSentenceForgeMode] = useState(null); // 'postReview' | 'standalone' | null
  const [sentenceAnswer, setSentenceAnswer] = useState(null); // current answer state (for cloze: selected option idx, for ordering: placed indices)
  const [sentenceFeedback, setSentenceFeedback] = useState(null); // null | 'correct' | 'wrong'
  const [orderingPlaced, setOrderingPlaced] = useState([]); // indices of tokens placed in answer row
  const [sentenceStats, setSentenceStats] = useState({ attempted: 0, correct: 0, streak: 0 });
  const [forgeCheckpoint, setForgeCheckpoint] = useState(false); // true when showing checkpoint every 20 exercises
  const [forgeSpice, setForgeSpice] = useState(3); // 1-5 spice level
  const [forgeFlyUp, setForgeFlyUp] = useState(null); // score +1 fly-up animation key
  // Extension exercise state
  const [extensionStep, setExtensionStep] = useState(0);
  const [extensionStepFeedback, setExtensionStepFeedback] = useState(null); // null|'correct'|'wrong'
  const [extensionHadError, setExtensionHadError] = useState(false);
  // Transform exercise state (reuses orderingPlaced for tile placement)
  const [transformPlaced, setTransformPlaced] = useState([]);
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
            setSrsMap(cloudData.srsMap);
            setStageNum(cloudData.stageNum || 1);
            if (cloudData.stats) setGameStats(cloudData.stats);
            if (cloudData.sentenceStats) setSentenceStats(cloudData.sentenceStats);
            if (cloudData.chatStats) setChatStats(cloudData.chatStats);
            if (cloudData.encounteredDialogues) setEncounteredDialogues(cloudData.encounteredDialogues);
            if (cloudData.hskLevels) setHskLevels(cloudData.hskLevels);
            if (cloudData.grammarMap) setGrammarMap(cloudData.grammarMap);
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

  // Reset flip cards when entering skill select
  useEffect(() => { if (gameState === 'skillSelect') setFlippedCards([false, false, false, false]); }, [gameState]);

  // Listening mode auto-play — trigger once per card when conditions are met
  useEffect(() => {
    if (visionsMode === 'listening' && !visionsFlipped && !visionsDrillIntro && !visionsSessionPlan && !visionsNewWordIntro && visionsCards[visionsIndex] && visionsAutoPlayRef.current !== visionsIndex) {
      visionsAutoPlayRef.current = visionsIndex;
      const cardToSpeak = visionsCards[visionsIndex];
      setTimeout(() => { if (gameState === 'visions') speakChinese(cardToSpeak.hanzi, cardToSpeak.id); }, 400);
    }
  }, [visionsIndex, visionsMode, visionsFlipped, visionsDrillIntro, visionsSessionPlan, visionsNewWordIntro, visionsCards[visionsIndex]?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Screen wake lock — prevent screen sleep during gameplay
  useEffect(() => {
    if (gameState !== 'playing') return;
    let wakeLock = null;
    const request = async () => {
      try {
        if ('wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
      } catch (_) { /* unsupported or permission denied */ }
    };
    request();
    const onVis = () => { if (document.visibilityState === 'visible') request(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      wakeLock?.release().catch(() => {});
    };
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

  // Recovery card: show interstitial when a struggling word comes up in Visions
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gameState !== 'visions' || !visionsCards.length) { setVisionsRecoveryCard(null); return; }
    if (visionsDrillIntro) return; // drill intro takes precedence; we'll re-check when it's dismissed
    const card = visionsCards[visionsIndex];
    if (!card?.id) return;
    const entry = srsMap[card.id];
    if (entry && isStruggling(entry) && !entry.recoveryShown) {
      setVisionsRecoveryCard(card);
    } else {
      setVisionsRecoveryCard(null);
    }
  }, [visionsIndex, visionsCards, visionsDrillIntro, gameState]); // srsMap intentionally omitted — we only re-check on card/index change

  // Clear intro-shown set when a new session begins (visionsCards array replaced)
  useEffect(() => { visionsIntroShownRef.current.clear(); }, [visionsCards]);

  // New-word intro: show a brief "meet this word" overlay before the first drill encounter
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gameState !== 'visions' || !visionsCards.length) { setVisionsNewWordIntro(null); return; }
    if (visionsDrillIntro || visionsSessionPlan) return; // wait until drill intro / session plan are dismissed
    const card = visionsCards[visionsIndex];
    if (!card?.id) return;
    // Skip drill types where a word intro doesn't apply (grammar rules, phonetics pairs, etc.)
    if (card._drillType && ['grammar', 'radicalQuiz', 'phonetics', 'wordFamily'].includes(card._drillType)) return;
    // Skip if we already showed the intro for this card index this session
    if (visionsIntroShownRef.current.has(visionsIndex)) return;
    // Show intro only for words the learner has truly never reviewed in any skill
    const entry = srsMap[card.id];
    const isNewWord = !entry || entry.lastSeen === 0;
    if (!isNewWord) return;
    visionsIntroShownRef.current.add(visionsIndex);
    setVisionsNewWordIntro(card);
    // Auto-advance after 2.5 s — learner can also tap to dismiss early
    const timer = setTimeout(() => {
      setVisionsNewWordIntroFading(true);
      setTimeout(() => { setVisionsNewWordIntro(null); setVisionsNewWordIntroFading(false); }, 300);
    }, 2500);
    return () => clearTimeout(timer);
  }, [visionsIndex, visionsCards, visionsDrillIntro, visionsSessionPlan, gameState]); // srsMap intentionally omitted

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

  // Detect when Zhi Mang Xing font is loaded to prevent flash of unstyled text
  useEffect(() => {
    let cancelled = false;
    const done = () => { if (!cancelled) setFontReady(true); };
    // Try explicit load first (most reliable)
    if (document.fonts && document.fonts.load) {
      document.fonts.load('1em "Zhi Mang Xing"').then(done).catch(done);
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
  // SKILL SELECT SCREEN (Mobile-friendly grid layout)
  // ============================================================
  // Responsive container: mobile fills entire screen, desktop fills viewport with skill bar below
  const landscapeContainer = isMobile ? "w-screen h-[100dvh]" : "w-full max-w-[800px] lg:max-w-[960px] mx-auto";
  const landscapeStyle = isMobile ? {} : {
    aspectRatio: `${BASE_W} / ${BASE_H}`,
    maxHeight: '100dvh',
  };
  // Desktop playing mode: larger canvas that fills the screen, skill bar below
  const desktopPlayingContainer = "w-screen h-[100dvh] flex flex-col items-center justify-center overflow-hidden";
  const desktopPlayingCanvasStyle = {
    width: desktopCanvasSize.w + 'px',
    height: desktopCanvasSize.h + 'px',
  };


  // Auth loading screen (skip for auto-guest in PWA/TWA)
  if (authLoading && !isGuest) {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-4" style={{ padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)' }}>
        <h1 className="text-3xl font-bold text-amber-400" style={{ textShadow: '0 0 30px rgba(255,200,0,0.5)' }}>汉字侠</h1>
        <div className="text-stone-400 text-sm">Loading...</div>
      </div>
    );
  }

  // Login gate — require Google sign-in (guests bypass)
  if (!user && !isGuest) {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-6" style={{ padding: 'calc(32px + env(safe-area-inset-top, 0px)) calc(32px + env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) calc(32px + env(safe-area-inset-left, 0px))' }}>
        <div className="text-center">
          <h1 className="text-4xl md:text-5xl lg:text-7xl xl:text-8xl font-bold text-amber-400 mb-2" style={{ textShadow: '0 0 30px rgba(255,200,0,0.5)' }}>汉字侠</h1>
          <p className="text-amber-200 text-lg lg:text-2xl xl:text-3xl">Hanzi Samurai</p>
          <p className="text-stone-500 text-sm lg:text-base mt-1">HSK 1–3 and Beyond • <SlotCounter target={ALL_VOCAB.length} duration={1400} /> Meanings</p>
        </div>
        <button
          onClick={() => {
            signInWithGoogle().then((result) => {
              // Popup flow returns UserCredential; redirect flow returns undefined (handled on reload)
              if (result?.user) console.debug('Popup sign-in OK:', result.user.displayName);
            }).catch(e => {
              console.error('Sign-in failed:', e.code, e.message);
              if (e.code === 'auth/unauthorized-domain') {
                alert(`This domain is not authorized for sign-in.\n\nDomain: ${window.location.hostname}\n\nAdd it to Firebase Console → Authentication → Settings → Authorized domains.`);
              } else if (e.code === 'auth/popup-blocked' || e.code === 'auth/cancelled-popup-request') {
                // Already falls back to redirect in firebase.js
              } else if (e.code !== 'auth/popup-closed-by-user') {
                alert(`Sign-in failed: ${e.message}`);
              }
            });
          }}
          className="flex items-center gap-3 px-6 py-3 bg-white text-slate-800 font-bold rounded-lg hover:bg-stone-100 transition-all text-base shadow-lg"
        >
          <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
          Sign in with Google
        </button>
        <p className="text-stone-600 text-xs mt-2">Progress syncs across all your devices</p>
        <button
          onClick={() => {
            setIsGuest(true);
            hasLoadedSave.current = true;
            const local = loadGame();
            if (local) { setSrsMap(local.srsMap); setStageNum(local.stageNum); if (local.stats) setGameStats(local.stats); if (local.sentenceStats) setSentenceStats(local.sentenceStats); if (local.chatStats) setChatStats(local.chatStats); if (local.encounteredDialogues) setEncounteredDialogues(local.encounteredDialogues); if (local.hskLevels) setHskLevels(local.hskLevels); if (local.grammarMap) setGrammarMap(local.grammarMap); }
          }}
          className="text-stone-500 hover:text-stone-300 text-sm underline transition-colors mt-2"
        >
          Continue as Guest
        </button>
      </div>
    );
  }

  // Portrait orientation gate — these modes work in portrait
  if (isMobile && isPortrait && gameState !== 'menu' && gameState !== 'hskSelect' && gameState !== 'vocabulary' && gameState !== 'stats' && gameState !== 'voiceChat' && gameState !== 'sentenceForge' && gameState !== 'forgeSpiceSelect' && gameState !== 'visions') {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-4 text-center" style={{ padding: 'calc(32px + env(safe-area-inset-top, 0px)) calc(32px + env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) calc(32px + env(safe-area-inset-left, 0px))' }}>
        <div className="text-6xl" style={{ animation: 'rotatePhone 2s ease-in-out infinite' }}>📱</div>
        <h2 className="text-xl font-bold text-amber-400">Rotate Your Device</h2>
        <p className="text-stone-400 text-sm">This game is best played in landscape mode</p>
        <style>{`@keyframes rotatePhone { 0%,100% { transform: rotate(0deg); } 50% { transform: rotate(90deg); } }`}</style>
      </div>
    );
  }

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
      if (Object.keys(preloadSrs).length > 0) setSrsMap(preloadSrs);
      setGameState('menu');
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

  // ============================================================
  // INTRO STORY SCREEN


  // ── Helper: inject grammar card into Smart Mix batches ──
  const injectGrammarBatch = (batches, studiedCount) => {
    // Collect all unlocked grammar rules
    const unlocked = [];
    HSK_GRAMMAR.forEach(t => {
      if (studiedCount >= t.wordsRequired) unlocked.push({ kind: 'topic', id: t.id, data: t });
    });
    Object.entries(PARTICLE_GRAMMAR).forEach(([hanzi, g]) => {
      const ids = HANZI_TO_IDS[hanzi];
      const seen = ids ? ids.some(id => srsMap[id]?.lastSeen > 0) : srsMap[hanzi]?.lastSeen > 0;
      if (seen) unlocked.push({ kind: 'particle', id: `p_${hanzi}`, hanzi, data: g });
    });
    Object.entries(PREPOSITION_GRAMMAR).forEach(([hanzi, g]) => {
      const ids = HANZI_TO_IDS[hanzi];
      const seen = ids ? ids.some(id => srsMap[id]?.lastSeen > 0) : srsMap[hanzi]?.lastSeen > 0;
      if (seen) unlocked.push({ kind: 'preposition', id: `pr_${hanzi}`, hanzi, data: g });
    });
    if (unlocked.length === 0) return batches;

    // Track which grammar rules have been shown (localStorage)
    let grammarSeen = [];
    try { grammarSeen = JSON.parse(localStorage.getItem('hanzi_grammar_seen') || '[]'); } catch {}
    const seenSet = new Set(grammarSeen);
    const unseen = unlocked.filter(g => !seenSet.has(g.id));
    const pick = unseen.length > 0 ? unseen[Math.floor(Math.random() * Math.min(3, unseen.length))] : unlocked[Math.floor(Math.random() * unlocked.length)];

    // Mark as seen
    if (!seenSet.has(pick.id)) {
      grammarSeen.push(pick.id);
      try { localStorage.setItem('hanzi_grammar_seen', JSON.stringify(grammarSeen)); } catch {}
    }

    // Create grammar card and add as last batch
    const grammarCard = { id: `grammar_${pick.id}`, hanzi: pick.hanzi || pick.data.title, _drillType: 'grammar', _grammarRule: pick };
    batches.push({ skill: 'knowledge', mode: 'grammar', cards: [grammarCard] });
    return batches;
  };


  // ============================================================
  // MENU SCREEN
  // ============================================================
  if (gameState === 'menu') {
    return (
      <MainMenu
        srsMap={srsMap}
        stageNum={stageNum}
        isEndless={isEndless}
        hskLevels={hskLevels}
        user={user}
        isGuest={isGuest}
        userRole={userRole}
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
        EXAMPLE_SENTENCES={EXAMPLE_SENTENCES}
        WORD_BREAKDOWN={WORD_BREAKDOWN}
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
      />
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
        const r = entry.recall, g = entry.recognition, l = entry.listening;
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
                            >🔊</button>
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
                    >🔊</button>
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
                              fresh.recognition.lastSeen = Date.now();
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
                    <button onClick={() => speakChinese(dv.hanzi, dv.id)} className="shrink-0 w-6 h-6 md:w-9 md:h-9 lg:w-11 lg:h-11 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-xs md:text-base lg:text-lg transition-colors">🔊</button>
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
                                <button onClick={() => speakChinese(ex.zh)} className="shrink-0 mt-0.5 w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors">🔊</button>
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
                                <button onClick={() => speakChinese(ex.zh)} className="shrink-0 mt-0.5 w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors">🔊</button>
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
                              <button onClick={() => speakChinese(ex.zh)} className="shrink-0 mt-0.5 w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors">🔊</button>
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
                  const skills = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];
                  const skillLabels = { recall: 'Recall', recognition: 'Recognition', listening: 'Listening', production: 'Production', phonetics: 'Phonetics', writing: 'Writing' };
                  const skillColors = { recall: 'bg-amber-500', recognition: 'bg-emerald-500', listening: 'bg-cyan-500', production: 'bg-violet-500', phonetics: 'bg-orange-500', writing: 'bg-rose-500' };
                  const now = Date.now();
                  return (
                    <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4">
                      {/* ── Radar chart ── */}
                      <p style={{fontFamily:'Cinzel,serif', fontSize:'13px', letterSpacing:'0.1em', color:'#8a7a68', textTransform:'uppercase', marginBottom:'8px'}}>Skill Progress</p>
                      {card && (() => {
                        const radarSkills = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];
                        const radarLabels = ['Recall', 'Recog.', 'Listen', 'Output', 'Phonetics', 'Write'];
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
                            {radarLabels.map((label, i) => (
                              <text key={i} x={lx[i].toFixed(1)} y={ly[i].toFixed(1)} textAnchor={anchors[i]} dominantBaseline="central" fontSize="13" fontWeight="500" fill="#a8a29e">{label}</text>
                            ))}
                          </svg>
                        );
                      })()}
                      {/* Stats */}
                      {card && <div>
                        <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">Stats</p>
                        <div className="grid grid-cols-2 gap-2 md:gap-3">
                          <div className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                            <div className="text-white text-sm md:text-lg font-bold">{isMultiEntry(card) ? (card.recall?.repetitions || 0) + (card.recognition?.repetitions || 0) + (card.listening?.repetitions || 0) : (card.repetitions || 0)}</div>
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
                          message: feedbackText.trim(),
                          source: feedbackSource,
                          ...(feedbackCardCtx ? { card: feedbackCardCtx } : {}),
                          stage: stageNum,
                          words: Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length,
                          hsk: hskLevels ? hskLevels.map((on, i) => on ? i + 1 : null).filter(Boolean).join('+') : 'auto',
                          platform: isMobile ? 'mobile' : 'desktop',
                          user: user?.displayName || (isGuest ? 'guest' : 'anon'),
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
  // STATS SCREEN — 戰績 War Record
  // ============================================================
  if (gameState === 'stats') {
    const wordsLearned = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
    const st = gameStats;
    const formatTime = (secs) => {
      const s = secs || 0;
      if (s < 60) return `${s}s`;
      if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`;
      return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
    };

    const hskData = [1, 2, 3].map(lvl => {
      const total = ALL_VOCAB.filter(v => v.hsk === lvl).length;
      const studied = ALL_VOCAB.filter(v => v.hsk === lvl && srsMap[v.id]?.lastSeen > 0).length;
      const pct = total > 0 ? Math.round((studied / total) * 100) : 0;
      return { lvl, total, studied, pct };
    });
    const hskColors = { 1: { main: '#10b981', bg: 'bg-emerald-950/30', border: 'border-emerald-700/30', ring: '#065f46' }, 2: { main: '#0ea5e9', bg: 'bg-sky-950/30', border: 'border-sky-700/30', ring: '#0c4a6e' }, 3: { main: '#8b5cf6', bg: 'bg-violet-950/30', border: 'border-violet-700/30', ring: '#4c1d95' } };

    // ── Visions / SRS stats ──
    const studiedEntries = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).map(k => srsMap[k]);
    const masteryDist = [0, 0, 0, 0, 0, 0]; // levels 0-5
    let totalRecallReps = 0, totalRecogReps = 0, totalListenReps = 0;
    studiedEntries.forEach(e => {
      masteryDist[getDisplayMastery(e)]++;
      if (isMultiEntry(e)) {
        totalRecallReps += e.recall.repetitions || 0;
        totalRecogReps += e.recognition.repetitions || 0;
        totalListenReps += e.listening.repetitions || 0;
      }
    });
    const totalReviews = totalRecallReps + totalRecogReps + totalListenReps;
    const fullyMastered = masteryDist[5];

    // ── Skill Mastery stats ──
    const RECORD_SKILLS = ['recall', 'recognition', 'listening', 'production'];
    const RECORD_SKILL_LABELS = { recall: 'Recall Meaning', recognition: 'Recognize Hanzi', listening: 'Recognize Sound', production: 'Pronounce' };
    const RECORD_SKILL_COLORS = { recall: '#22d3ee', recognition: '#fbbf24', listening: '#2dd4bf', production: '#f472b6' };
    const skillMastery = {};
    for (const sk of RECORD_SKILLS) {
      let studied = 0, strong = 0;
      for (const e of studiedEntries) {
        const card = isMultiEntry(e) ? e[sk] : (sk === 'recall' ? e : null);
        if (!card) continue;
        if ((card.repetitions ?? 0) <= 0) continue;
        studied++;
        if ((card.interval ?? 0) >= 14) strong++;
      }
      skillMastery[sk] = { studied, strong };
    }
    const masteryColors = ['#78716c', '#ef4444', '#f97316', '#eab308', '#22c55e', '#a78bfa'];
    const masteryLabels = ['New', '★', '★★', '★★★', '★★★★', '★★★★★'];

    // ── Content coverage stats ──
    const mwCount = Object.keys(NOUN_MW).length;
    const antonymCount = Object.keys(ANTONYM_MAP).length;
    const grammarTotal = Object.keys(PARTICLE_GRAMMAR).length + Object.keys(PREPOSITION_GRAMMAR).length + Object.keys(HSK_GRAMMAR).length;
    const sentenceCount = Object.keys(EXAMPLE_SENTENCES).length;
    const breakdownCount = Object.keys(WORD_BREAKDOWN).length;
    const familyCount = Object.keys(FAMILY_MAP).length;

    const statItems = [
      { label: 'Words Learned', value: wordsLearned, icon: '📖', color: '#4ade80' },
      { label: 'Current Stage', value: stageNum, icon: '🏯', color: '#fbbf24' },
      { label: 'Stages Cleared', value: st.stagesCompleted || 0, icon: '⚔', color: '#f87171' },
      { label: 'Enemies Defeated', value: st.enemiesDefeated || 0, icon: '💀', color: '#c084fc' },
      { label: 'Nemesis Slain', value: st.nemesisDefeated || 0, icon: '☠', color: '#ff6060' },
      { label: 'Time Played', value: formatTime(st.timePlayed), icon: '⏱', color: '#fb923c' },
      { label: 'Highest Wave', value: st.highestWave || 0, icon: '∞', color: '#e879f9' },
    ];

    const forgeAcc = sentenceStats.attempted > 0 ? Math.round((sentenceStats.correct / sentenceStats.attempted) * 100) : 0;
    const criesCollected = encounteredDialogues.length;
    const criesTotal = ENEMY_DIALOGUES.length;
    const criesPct = criesTotal > 0 ? Math.round((criesCollected / criesTotal) * 100) : 0;

    return (
      <div className="w-screen h-[100dvh] bg-gradient-to-b from-stone-950 via-stone-900 to-stone-950 flex flex-col overflow-hidden" style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}>
        {/* Header */}
        <div className="px-3 md:px-6 lg:px-8 py-2 md:py-3 border-b border-stone-700/50 shrink-0">
          <div className="flex items-center gap-3 max-w-5xl mx-auto">
            <button onClick={() => setGameState('menu')} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
            </button>
            <div>
              <h2 className="text-base md:text-2xl font-bold text-amber-400" style={{ fontFamily: "'Cinzel', serif" }}>戰績 War Record</h2>
              <p className="text-stone-400 text-[10px] md:text-sm">Your journey so far</p>
            </div>
          </div>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-3 md:p-6 lg:p-8">
          <div className="max-w-5xl mx-auto space-y-4 md:space-y-6">

            {/* A. Skill Mastery — near top so players see their skill breakdown first */}
            {studiedEntries.length > 0 && (
              <div>
                <h3 className="text-[11px] md:text-base font-bold text-amber-400/80 mb-2 md:mb-3 tracking-wide uppercase">Skill Mastery</h3>
                <div className={`grid ${isPortrait ? 'grid-cols-2' : 'grid-cols-4'} gap-2 md:gap-3`}>
                  {RECORD_SKILLS.map((sk, i) => {
                    const { studied, strong } = skillMastery[sk];
                    const pct = studied > 0 ? Math.round((strong / studied) * 100) : 0;
                    const color = RECORD_SKILL_COLORS[sk];
                    return (
                      <div key={sk} className="bg-stone-800/50 border border-stone-700/30 rounded-xl p-3 md:p-4 text-center" style={{ animation: `fadeInUp 0.3s ease-out ${i * 0.05}s both` }}>
                        <div className="text-[9px] md:text-xs font-semibold uppercase tracking-wide mb-2" style={{ color: `${color}99` }}>{RECORD_SKILL_LABELS[sk]}</div>
                        <div className="h-1.5 md:h-2 rounded-full overflow-hidden mb-1.5" style={{ background: `${color}20` }}>
                          <div className="h-full rounded-full transition-all duration-700" style={{ width: `${pct}%`, background: color }} />
                        </div>
                        <div className="text-[9px] md:text-xs tabular-nums" style={{ color: `${color}80` }}>{strong} / {studied}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* B. HSK Progress — prominent top section */}
            <div>
              <h3 className="text-[11px] md:text-base font-bold text-amber-400/80 mb-2 md:mb-3 tracking-wide uppercase">HSK Progress</h3>
              <div className={`grid ${isPortrait ? 'grid-cols-1' : 'grid-cols-3'} gap-2 md:gap-3`}>
                {hskData.map((h, i) => {
                  const c = hskColors[h.lvl];
                  return (
                    <div key={h.lvl} className={`${c.bg} border ${c.border} rounded-xl p-3 md:p-5 text-center`} style={{ animation: `fadeInUp 0.4s ease-out ${i * 0.1}s both` }}>
                      {/* HSK badge */}
                      <div className="flex items-center justify-center gap-2 md:gap-3 mb-2 md:mb-3">
                        <div className="w-8 h-8 md:w-12 md:h-12 rounded-full flex items-center justify-center font-bold text-sm md:text-xl" style={{ background: `${c.main}22`, border: `2px solid ${c.main}`, color: c.main }}>
                          {h.lvl}
                        </div>
                        <div className="text-left">
                          <div className="text-2xl md:text-4xl font-bold" style={{ color: c.main }}>{h.pct}%</div>
                        </div>
                      </div>
                      {/* Progress bar */}
                      <div className="h-2 md:h-3 rounded-full overflow-hidden mb-1" style={{ background: `${c.main}15` }}>
                        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${h.pct}%`, background: c.main }} />
                      </div>
                      <div className="text-[9px] md:text-xs" style={{ color: `${c.main}99` }}>{h.studied} / {h.total} words</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* B. Journey Stats — compact grid */}
            <div>
              <h3 className="text-[11px] md:text-base font-bold text-amber-400/80 mb-2 md:mb-3 tracking-wide uppercase">Journey</h3>
              <div className={`grid ${isPortrait ? 'grid-cols-2' : 'grid-cols-3 lg:grid-cols-6'} gap-1.5 md:gap-2`}>
                {statItems.map((item, i) => (
                  <div key={i} className="bg-stone-800/50 border border-stone-700/30 rounded-lg p-2 md:p-3" style={{ animation: `fadeInUp 0.3s ease-out ${0.3 + i * 0.05}s both` }}>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm md:text-lg">{item.icon}</span>
                      <span className="text-sm md:text-xl font-bold" style={{ color: item.color }}>{item.value}</span>
                    </div>
                    <div className="text-[8px] md:text-xs text-stone-500 mt-0.5">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* C. Visions Stats — mastery & skill breakdown */}
            {studiedEntries.length > 0 && (
              <div>
                <h3 className="text-[11px] md:text-base font-bold text-amber-400/80 mb-2 md:mb-3 tracking-wide uppercase">🔮 Visions</h3>
                <div className="bg-stone-800/50 border border-stone-700/30 rounded-lg p-2.5 md:p-4" style={{ animation: 'fadeInUp 0.3s ease-out 0.5s both' }}>
                  {/* Top row: total reviews + fully mastered */}
                  <div className="flex items-center justify-around text-center mb-3">
                    <div>
                      <div className="text-sm md:text-xl font-bold text-indigo-400">{totalReviews.toLocaleString()}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Total Reviews</div>
                    </div>
                    <div className="text-stone-700">|</div>
                    <div>
                      <div className="text-sm md:text-xl font-bold text-purple-400">{fullyMastered}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Fully Mastered</div>
                    </div>
                    <div className="text-stone-700">|</div>
                    <div>
                      <div className="text-sm md:text-xl font-bold text-cyan-400">{totalRecallReps}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Recall Meaning</div>
                    </div>
                    <div className="text-stone-700">|</div>
                    <div>
                      <div className="text-sm md:text-xl font-bold text-amber-400">{totalRecogReps}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Recognize Hanzi</div>
                    </div>
                    <div className="text-stone-700">|</div>
                    <div>
                      <div className="text-sm md:text-xl font-bold text-teal-400">{totalListenReps}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Recognize Sound</div>
                    </div>
                  </div>
                  {/* Mastery distribution bar */}
                  <div className="text-[8px] md:text-xs text-stone-500 mb-1">Mastery Distribution</div>
                  <div className="flex h-3 md:h-4 rounded-full overflow-hidden">
                    {masteryDist.map((count, lvl) => count > 0 ? (
                      <div key={lvl} style={{ width: `${(count / studiedEntries.length) * 100}%`, background: masteryColors[lvl] }} title={`${masteryLabels[lvl]}: ${count}`} />
                    ) : null)}
                  </div>
                  <div className="flex justify-between mt-1">
                    {masteryDist.map((count, lvl) => count > 0 ? (
                      <div key={lvl} className="text-center" style={{ flex: count / studiedEntries.length }}>
                        <div className="text-[7px] md:text-[9px]" style={{ color: masteryColors[lvl] }}>{count}</div>
                      </div>
                    ) : null)}
                  </div>
                </div>
              </div>
            )}

            {/* C2. Content Coverage — what the app offers */}
            <div>
              <h3 className="text-[11px] md:text-base font-bold text-amber-400/80 mb-2 md:mb-3 tracking-wide uppercase">📚 Content</h3>
              <div className={`grid ${isPortrait ? 'grid-cols-2' : 'grid-cols-3 lg:grid-cols-6'} gap-1.5 md:gap-2`}>
                {[
                  { label: 'Meanings', value: ALL_VOCAB.length.toLocaleString(), icon: '📖', color: '#4ade80' },
                  { label: 'Example Sentences', value: sentenceCount.toLocaleString(), icon: '💬', color: '#38bdf8' },
                  { label: 'Measure Words', value: mwCount.toLocaleString(), icon: '📏', color: '#fb923c' },
                  { label: 'Antonym Pairs', value: antonymCount.toLocaleString(), icon: '🔄', color: '#f472b6' },
                  { label: 'Grammar Rules', value: grammarTotal.toLocaleString(), icon: '📐', color: '#a78bfa' },
                  { label: 'Word Families', value: familyCount.toLocaleString(), icon: '🌳', color: '#34d399' },
                ].map((item, i) => (
                  <div key={i} className="bg-stone-800/50 border border-stone-700/30 rounded-lg p-2 md:p-3" style={{ animation: `fadeInUp 0.3s ease-out ${0.55 + i * 0.05}s both` }}>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm md:text-lg">{item.icon}</span>
                      <span className="text-sm md:text-xl font-bold" style={{ color: item.color }}>{item.value}</span>
                    </div>
                    <div className="text-[8px] md:text-xs text-stone-500 mt-0.5">{item.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* E. Forge Stats */}
            <div>
              <h3 className="text-[11px] md:text-base font-bold text-amber-400/80 mb-2 md:mb-3 tracking-wide uppercase">鍛造 Forge</h3>
              <div className="bg-stone-800/50 border border-stone-700/30 rounded-lg p-2.5 md:p-4" style={{ animation: 'fadeInUp 0.3s ease-out 0.6s both' }}>
                {sentenceStats.attempted > 0 ? (
                  <div className="flex items-center justify-around text-center">
                    <div>
                      <div className="text-sm md:text-xl font-bold text-stone-300">{sentenceStats.attempted}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Attempted</div>
                    </div>
                    <div className="text-stone-700">|</div>
                    <div>
                      <div className="text-sm md:text-xl font-bold text-emerald-400">{sentenceStats.correct}</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Correct</div>
                    </div>
                    <div className="text-stone-700">|</div>
                    <div>
                      <div className="text-sm md:text-xl font-bold text-amber-400">{forgeAcc}%</div>
                      <div className="text-[8px] md:text-xs text-stone-500">Accuracy</div>
                    </div>
                    {sentenceStats.streak > 0 && (<>
                      <div className="text-stone-700">|</div>
                      <div>
                        <div className="text-sm md:text-xl font-bold text-orange-400">{sentenceStats.streak}</div>
                        <div className="text-[8px] md:text-xs text-stone-500">Streak</div>
                      </div>
                    </>)}
                  </div>
                ) : (
                  <p className="text-stone-500 text-[10px] md:text-sm text-center">No exercises attempted yet</p>
                )}
              </div>
            </div>

            {/* F. Battle Cries Collection */}
            <div>
              <h3 className="text-[11px] md:text-base font-bold text-rose-400/80 mb-2 md:mb-3 tracking-wide uppercase">Battle Cries</h3>
              <div className="bg-stone-800/50 border border-stone-700/30 rounded-lg p-2.5 md:p-4" style={{ animation: 'fadeInUp 0.3s ease-out 0.7s both' }}>
                <div className="flex items-center gap-3">
                  <span className="text-sm md:text-base font-bold text-rose-400">{criesCollected} <span className="text-stone-500 font-normal">/ {criesTotal}</span></span>
                  <div className="flex-1 h-1.5 md:h-2 rounded-full overflow-hidden bg-stone-700/50">
                    <div className="h-full rounded-full transition-all duration-700 bg-rose-500" style={{ width: `${criesPct}%` }} />
                  </div>
                  <span className="text-[9px] md:text-xs text-stone-500">{criesPct}%</span>
                </div>
              </div>
            </div>

          </div>
        </div>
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
                        {chatPlayingIdx === i ? '◼' : '🔊'}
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

  // ============================================================
  // REVIEW SCREEN - Rate each collected scroll

  // ============================================================
  // VISIONS — Anki-style flashcards with SRS
  // ============================================================
  if (gameState === 'visions') {
    // Helper: get the current batch's skill for Smart Mix, or derive from visionsMode
    const getCurrentSkillKey = (idx) => {
      if (visionsSmartMix && visionsBatches) {
        for (let i = visionsBatches.length - 1; i >= 0; i--) {
          if (idx >= visionsBatches[i].startIdx) return visionsBatches[i].skill;
        }
      }
      return visionsMode === 'activeRecall' ? 'recall' : visionsMode === 'recognition' ? 'recognition' : 'listening';
    };

    const handleVisionsRate = (rating) => {
      const currentCard = visionsCards[visionsIndex];
      if (!currentCard) return;
      const responseTimeMs = visionsCardStartRef.current > 0 ? Date.now() - visionsCardStartRef.current : undefined;
      const newMap = { ...srsMap };
      const drillType = currentCard._drillType; // 'measureWord' | 'antonym' | 'cloze' | 'charMeaning' | 'grammar' | undefined
      const skillKey = getCurrentSkillKey(visionsIndex);
      const entryBefore = newMap[currentCard.id];
      let srsBefore, srsAfter;

      if (drillType === 'phonetics') {
        // Phonetics drill: update phonetics sub-skill for studied words only (no side effects on unseen words)
        if (newMap[currentCard.id]?.lastSeen > 0) {
          srsBefore = getSkillCard(newMap[currentCard.id], 'phonetics');
          newMap[currentCard.id] = updateSrsSkill(newMap[currentCard.id], 'phonetics', rating, { responseTimeMs });
          srsAfter = getSkillCard(newMap[currentCard.id], 'phonetics');
        }
        if (currentCard._secondaryId && newMap[currentCard._secondaryId]?.lastSeen > 0) {
          newMap[currentCard._secondaryId] = updateSrsSkill(newMap[currentCard._secondaryId], 'phonetics', rating, { responseTimeMs });
        }
        setSrsMap(newMap);
        setVisionsResults(prev => [...prev, { vocabId: currentCard.id, rating, srsBefore, srsAfter, drillType: 'phonetics' }]);
        if (visionsIndex >= visionsCards.length - 1) saveGame(stageNum, newMap);
        if (visionsIndex < visionsCards.length - 1) {
          setVisionsTransitioning(true);
          visionsAutoPlayRef.current = -1;
          const nextIdx = visionsIndex + 1;
          let drillChanged = false;
          if (visionsSmartMix && visionsBatches) {
            const nextBatch = visionsBatches.find(b => b.startIdx === nextIdx);
            if (nextBatch) {
              setVisionsMode(nextBatch.mode);
              setVisionsBatchIndex(visionsBatches.indexOf(nextBatch));
              drillChanged = true;
              setVisionsSessionPlan(false);
              saveGame(stageNum, newMap); // save progress after each drill
            }
          }
          setTimeout(() => {
            setVisionsFlipped(false);
            setVisionsFamilyExpanded(false); setVisionsConfusExpanded(false);
            setVisionsIndex(nextIdx);
            visionsCardStartRef.current = Date.now();
            requestAnimationFrame(() => setVisionsTransitioning(false));
          }, drillChanged ? 1200 : 250);
        }
        return;
      }

      if (drillType === 'grammar') {
        // Grammar cards: no SRS update, just record the result and advance
        setVisionsResults(prev => [...prev, { vocabId: currentCard.id, rating, drillType: 'grammar' }]);
        if (visionsIndex < visionsCards.length - 1) {
          setVisionsTransitioning(true);
          visionsAutoPlayRef.current = -1;
          const nextIdx = visionsIndex + 1;
          let drillChanged = false;
          if (visionsSmartMix && visionsBatches) {
            const nextBatch = visionsBatches.find(b => b.startIdx === nextIdx);
            if (nextBatch) {
              setVisionsMode(nextBatch.mode);
              setVisionsBatchIndex(visionsBatches.indexOf(nextBatch));
              drillChanged = true;
              setVisionsSessionPlan(false);
              saveGame(stageNum, srsMap); // save progress after each drill
            }
          }
          setTimeout(() => {
            setVisionsFlipped(false);
            setVisionsFamilyExpanded(false); setVisionsConfusExpanded(false);
            setVisionsIndex(nextIdx);
            visionsCardStartRef.current = Date.now();
            requestAnimationFrame(() => setVisionsTransitioning(false));
          }, drillChanged ? 1200 : 250);
        }
        return;
      }

      if (drillType === 'cloze') {
        // Cloze drill: update recall (producing word from sentence context)
        srsBefore = getSkillCard(entryBefore, 'recall');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'recall', rating, { isContext: false, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'recall');
      } else if (drillType === 'charMeaning') {
        // Character Meaning drill: update recognition (shared across same-hanzi siblings)
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
      } else if (drillType === 'measureWord') {
        // MW drill: update recognition for the noun (front word; shared across siblings)
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
      } else if (drillType === 'antonym') {
        // Antonym drill: update recognition for front word + recall for antonym word (back)
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
        // Also update recall for the antonym word on back
        const antVocab = currentCard._antonymVocab;
        if (antVocab && newMap[antVocab.id]) {
          newMap[antVocab.id] = updateSrsSkill(newMap[antVocab.id], 'recall', rating, { isContext: false, responseTimeMs });
        }
      } else if (drillType === 'synonym') {
        // Synonym drill: update recognition for the shown word + recognition for the answer word
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
        const synVocab = currentCard._synonymVocab;
        if (synVocab && newMap[synVocab.id]) {
          newMap[synVocab.id] = updateSrsSkill(newMap[synVocab.id], 'recognition', rating, { isContext: false, responseTimeMs });
        }
      } else if (drillType === 'charDisc') {
        // Character Discrimination: update recognition + track confusedWith on wrong answer
        srsBefore = getSkillCard(entryBefore, 'recognition');
        const confusedWithId = rating < 3 && currentCard._foilVocab ? currentCard._foilVocab.id : undefined;
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs, confusedWithId }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
      } else if (drillType === 'radicalQuiz') {
        // Radical Quiz: update recognition for the representative vocab item
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
      } else if (drillType === 'context') {
        // Reading in Context: update recognition with isContext:true to increment contextHits/Misses
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
      } else if (drillType === 'wordFamily') {
        // Word Family (Spot the Intruder): update recognition for anchor word + cross-word bonus below
        srsBefore = getSkillCard(entryBefore, 'recognition');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'recognition', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'recognition');
      } else if (drillType === 'collocation') {
        // Collocation: update recall skill with isContext:true (it's a production/usage test)
        srsBefore = getSkillCard(entryBefore, 'recall');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'recall', rating, { isContext: true, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'recall');
      } else if (drillType === 'writing') {
        // Writing drill: update the writing skill for the primary card and all same-hanzi siblings
        srsBefore = getSkillCard(entryBefore, 'writing');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'writing', rating, { isContext: false, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'writing');
        if (currentCard._allIds?.length > 1) {
          for (const sibId of currentCard._allIds) {
            if (sibId !== currentCard.id && newMap[sibId]) {
              newMap[sibId] = updateSrsSkill(newMap[sibId], 'writing', rating, { isContext: false, responseTimeMs });
            }
          }
        }
      } else {
        // Standard skill drill
        srsBefore = getSkillCard(entryBefore, skillKey);
        if (skillKey === 'recognition' || skillKey === 'listening') {
          Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, skillKey, rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        } else {
          newMap[currentCard.id] = updateSrsSkill(entryBefore, skillKey, rating, { isContext: false, responseTimeMs });
        }
        srsAfter = getSkillCard(newMap[currentCard.id], skillKey);
      }

      // Apply cross-word relationship bonus on successful review
      if (rating >= 3) {
        Object.assign(newMap, applyCrossWordBonus(newMap, currentCard.id, rating, ANTONYM_MAP, SYNONYM_MAP, FAMILY_MAP));
      }
      // Check if mastery level increased → trigger unlock animation + skill flash
      const masteryBefore = getDisplayMastery(entryBefore);
      const masteryAfter = getDisplayMastery(newMap[currentCard.id]);
      if (masteryAfter > masteryBefore && rating >= 4) {
        setVisionsUnlockAnim({ vocab: currentCard, mastery: masteryAfter });
        setTimeout(() => setVisionsUnlockAnim(null), 2800);
      } else if (srsAfter && srsBefore && srsAfter.easeFactor > srsBefore.easeFactor && rating >= 4) {
        // Skill improved without full mastery level — show subtle flash
        setVisionsSkillFlash({ skill: skillKey });
        setTimeout(() => setVisionsSkillFlash(null), 1500);
      }
      // Track consecutive correct answers → micro-celebration at 5 in a row
      if (rating >= 3) {
        correctStreakRef.current += 1;
        if (correctStreakRef.current === 5) {
          setVisionsCelebration('厉害！');
          setTimeout(() => setVisionsCelebration(null), 1200);
        } else if (correctStreakRef.current > 0 && correctStreakRef.current % 10 === 0) {
          setVisionsCelebration('🔥 ' + correctStreakRef.current + '连胜');
          setTimeout(() => setVisionsCelebration(null), 1400);
        }
      } else {
        correctStreakRef.current = 0;
      }
      ratingCountRef.current += 1;
      if (ratingCountRef.current % 3 === 0) {
        saveGame(stageNum, newMap);
      }
      setSrsMap(newMap);
      setVisionsResults(prev => [...prev, { vocabId: currentCard.id, rating, srsBefore, srsAfter, drillType }]);

      // Never end on wrong: if this is the last card and it was a miss, silently add one easy card
      let appendedRecovery = false;
      if (visionsIndex >= visionsCards.length - 1 && rating < 3 && !currentCard._isRecovery) {
        // Pick the highest-ease word in srsMap not already in this session
        const sessionIds = new Set(visionsCards.map(c => c.id));
        const easyPick = ALL_VOCAB
          .filter(v => srsMap[v.id]?.lastSeen > 0 && !sessionIds.has(v.id))
          .sort((a, b) => (srsMap[b.id]?.recognition?.easeFactor || 0) - (srsMap[a.id]?.recognition?.easeFactor || 0))[0];
        if (easyPick) {
          setVisionsCards(prev => [...prev, { ...easyPick, _isRecovery: true }]);
          appendedRecovery = true;
        }
      }

      // Save on last card so progress survives if user closes before hitting "Back to Menu"
      if (visionsIndex >= visionsCards.length - 1 && !appendedRecovery) saveGame(stageNum, newMap);
      if (appendedRecovery || visionsIndex < visionsCards.length - 1) {
        setVisionsTransitioning(true);
        visionsAutoPlayRef.current = -1;
        const nextIdx = visionsIndex + 1;
        // Smart Mix: switch visionsMode if crossing a batch boundary
        let drillChanged = false;
        if (visionsSmartMix && visionsBatches) {
          const nextBatch = visionsBatches.find(b => b.startIdx === nextIdx);
          if (nextBatch) {
            setVisionsMode(nextBatch.mode);
            setVisionsBatchIndex(visionsBatches.indexOf(nextBatch));
            drillChanged = true;
            setVisionsSessionPlan(false);
            saveGame(stageNum, newMap); // save progress after each drill
          }
        }
        setTimeout(() => {
          setVisionsFlipped(false);
          setVisionsFamilyExpanded(false); setVisionsConfusExpanded(false);
          setVisionsIndex(nextIdx);
          visionsCardStartRef.current = Date.now(); // reset timer for next card
          requestAnimationFrame(() => setVisionsTransitioning(false));
        }, drillChanged ? 1200 : 250);
      }
    };

    // Dismiss recovery interstitial — mark recoveryShown so it won't reappear for this struggling episode
    const handleRecoveryDismiss = () => {
      if (visionsRecoveryCard?.id) {
        setSrsMap(prev => ({
          ...prev,
          [visionsRecoveryCard.id]: { ...(prev[visionsRecoveryCard.id] || newMultiSrsEntry()), recoveryShown: Date.now() },
        }));
      }
      setVisionsRecoveryCard(null);
    };

    const visionsRatingOptions = [
      { value: 0, label: 'Forgot',  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
      { value: 3, label: 'Barely',  color: '#fb923c', bg: 'rgba(251,146,60,0.10)',  border: 'rgba(251,146,60,0.30)'  },
      { value: 4, label: 'Got it',  color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
      { value: 5, label: 'Obvious', color: '#60a5fa', bg: 'rgba(96,165,250,0.10)',  border: 'rgba(96,165,250,0.30)'  },
    ];

    // ── Enrichment helpers ──
    const hskColors = { 1: '#10b981', 2: '#0ea5e9', 3: '#8b5cf6' };

    // Build disambiguation map from session cards
    const englishOverlapMap = new Map();
    visionsCards.forEach(v => {
      if (!v.english) return; // skip grammar/special drill cards
      const key = v.english.toLowerCase().split(/[,;/]/)[0].trim();
      if (!englishOverlapMap.has(key)) englishOverlapMap.set(key, []);
      englishOverlapMap.get(key).push(v.id);
    });

    const getDisambiguationHint = (vocab) => {
      if (!vocab.english) return null; // grammar/special cards have no english
      // Same-hanzi polysemy — use pinyin since type badge is already visible top-right
      if (MULTI_MEANING.has(vocab.hanzi)) {
        const siblings = HANZI_TO_IDS[vocab.hanzi].filter(id => id !== vocab.id).map(id => VOCAB_BY_ID[id]).filter(Boolean);
        if (siblings.length > 0) return `(${vocab.pinyin})`;
      }
      // Same-English overlap within session — use pinyin to differentiate
      const primaryEn = vocab.english.toLowerCase().split(/[,;/]/)[0].trim();
      const overlapping = englishOverlapMap.get(primaryEn);
      if (overlapping && overlapping.length > 1) {
        return `(${vocab.pinyin})`;
      }
      return null;
    };

    const getCardEnrichment = (vocab) => {
      if (!vocab) return {};
      const hskColor = hskColors[vocab.hsk] || '#78716c';
      const hskLabel = vocab.hsk === 0 ? 'Extra' : `HSK ${vocab.hsk}`;
      const typeStyle = vocab.type ? TYPE_STYLES[vocab.type] : null;
      const breakdown = WORD_BREAKDOWN[vocab.hanzi] || null;
      let antonym = null;
      if (ANTONYM_MAP.has(vocab.id)) {
        const antIds = ANTONYM_MAP.get(vocab.id);
        antonym = antIds.map(id => VOCAB_BY_ID[id]).find(a => a && srsMap[a.id]?.lastSeen > 0) || VOCAB_BY_ID[antIds[0]] || null;
      }
      let family = null;
      if (FAMILY_MAP.has(vocab.id)) {
        const families = FAMILY_MAP.get(vocab.id);
        if (families.length > 0) {
          const fam = families[0];
          const members = fam.members
            .filter(id => id !== vocab.id)
            .map(id => VOCAB_BY_ID[id])
            .filter(v => v && srsMap[v.id]?.lastSeen > 0);
          family = { name: fam.name, icon: fam.icon, members };
        }
      }
      const examples = EXAMPLE_SENTENCES[vocab.id] || [];
      const exampleSentences = examples.length > 0 ? examples : [];
      let measureWord = null;
      if (vocab.type === 'noun' && NOUN_MW[vocab.hanzi]) {
        const mwKey = NOUN_MW[vocab.hanzi][0];
        measureWord = MW_DEFS[mwKey] || null;
      }
      const disambigHint = getDisambiguationHint(vocab);
      const confusables = getConfusablesForWord(vocab.hanzi, VOCAB_BY_ID);
      return { hskColor, hskLabel, typeStyle, breakdown, antonym, family, exampleSentences, measureWord, disambigHint, transitivity: vocab.transitivity, confusables };
    };

    const getMasteryTier = (srsCard) => {
      const reps = srsCard?.repetitions ?? 0;
      const interval = srsCard?.interval ?? 0;
      if (reps === 0) return { label: 'Untouched', color: '#6b7280' };
      if (interval < 4) return { label: 'Learning', color: '#f59e0b' };
      if (interval < 14) return { label: 'Good', color: '#86efac' };
      return { label: 'Strong', color: '#60a5fa' };
    };

    const showFullBack = isPortrait || !isMobile || isTablet;
    const cardHeight = isPortrait ? 'min(60vh, 500px)' : isTablet ? 'min(65vh, 480px)' : isMobile ? 'min(50vh, 340px)' : 'min(70vh, 680px)';

    const sessionDone = visionsResults.length >= visionsCards.length && visionsCards.length > 0;
    const currentVocab = visionsCards[visionsIndex] || null;
    const enrichment = getCardEnrichment(currentVocab);
    const antEnrichment = currentVocab?._antonymVocab ? getCardEnrichment(currentVocab._antonymVocab) : null;

    // ── MODE SELECT ──
    if (!visionsMode) {
      // Smart selection: analyze weakest skills across studied vocab
      const smartResult = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, null, { nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN, phoneticsUnlocked: stageNum > 1, tonePairs: stageNum > 1 ? getTonePairs(VOCAB_BY_ID) : null, soundConfusionPairs: stageNum > 1 ? getSoundConfusionPairs(VOCAB_BY_ID) : null, sandhiUnlocked: stageNum > 3, sandhiPairs: stageNum > 3 ? getSandhiPairs(VOCAB_BY_ID) : null, sandhiRules: stageNum > 3 ? getSandhiRules(VOCAB_BY_ID) : null, collocationPairs: COLLOCATION_PAIRS, confusableMap: CONFUSABLE_MAP, radicalDefs: RADICAL_DEFS, getRadicalsForChar, familyDefs: FAMILY_DEFS });
      const { recommendedMode, skillBreakdown } = smartResult;
      const studiedCountForGrammar = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
      const smartBatches = injectGrammarBatch(smartResult.batches || [], studiedCountForGrammar);
      const totalSmartCards = smartBatches ? smartBatches.reduce((s, b) => s + b.cards.length, 0) : 0;
      const modes = [
        { id: 'activeRecall', icon: '📖', title: 'Active Recall', chineseLabel: '主动回忆', desc: 'English → Hanzi + Pinyin', gradient: 'from-violet-950/60 to-stone-950', skillKey: 'recall', accentColor: 'rgba(139,92,246,0.8)', borderColor: 'rgba(139,92,246,0.2)' },
        { id: 'recognition', icon: '👁️', title: 'Recognition', chineseLabel: '识别', desc: 'Hanzi → Pinyin + English', gradient: 'from-indigo-950/60 to-stone-950', skillKey: 'recognition', accentColor: 'rgba(99,102,241,0.8)', borderColor: 'rgba(99,102,241,0.2)' },
        { id: 'listening', icon: '🎧', title: 'Listening', chineseLabel: '听力', desc: 'Audio → Full Card', gradient: 'from-purple-950/60 to-stone-950', skillKey: 'listening', accentColor: 'rgba(168,85,247,0.8)', borderColor: 'rgba(168,85,247,0.2)' },
      ];
      const modeDescs = { activeRecall: 'Active Recall', recognition: 'Recognition', listening: 'Listening', phonetics: 'Phonetics', charDisc: 'Spot the Diff', measureWord: 'Measure Word', antonym: 'Antonym', synonym: 'Short ↔ Long', cloze: 'Cloze', charMeaning: 'Char Meaning', grammar: 'Grammar', radicalQuiz: 'Components', context: 'In Context', collocation: 'Collocation', writing: 'Writing', wordFamily: 'Word Family' };
      return (
        <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <style>{`
            .visions-card { perspective: 1200px; }
            .visions-card-inner { transition: transform 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275); transform-style: preserve-3d; position: relative; }
            .visions-card-inner.flipped { transform: rotateY(180deg); }
            .visions-card-front, .visions-card-back { backface-visibility: hidden; position: absolute; width: 100%; height: 100%; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 1rem; }
            .visions-card-back { transform: rotateY(180deg); justify-content: flex-start; }
            .visions-back-scroll { scrollbar-width: none; -ms-overflow-style: none; }
            .visions-back-scroll::-webkit-scrollbar { display: none; }
          `}</style>
          {/* Ink-wash 幻 background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(200px, 50vw, 360px)', color: 'rgba(217,169,78,0.06)', lineHeight: 1, userSelect: 'none', animation: 'fadeIn 1.4s ease-out' }}>幻</span>
          </div>
          {/* Header */}
          <div className="px-4 md:px-8 lg:px-10 py-3 md:py-4 border-b border-amber-900/20 shrink-0 relative z-10">
            <div className="flex justify-between items-center max-w-lg lg:max-w-2xl mx-auto">
              <button onClick={() => setGameState('menu')} className="text-stone-600 hover:text-stone-400 transition-colors p-1">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
              </button>
              <div className="text-center">
                <span className="text-sm md:text-base lg:text-lg font-bold tracking-[0.2em]" style={{ fontFamily: "'Cinzel', serif", color: '#c8a050' }}>VISIONS</span>
              </div>
              <div className="w-6" />
            </div>
          </div>
          {/* Mode cards */}
          <div className="flex-1 flex flex-col items-center justify-center px-4 md:px-8 lg:px-10 gap-3 md:gap-4 max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <p className="text-amber-400/40 text-[10px] md:text-xs mb-2 tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif" }}>Choose your training mode</p>
            {/* Smart Mix — primary option */}
            {totalSmartCards > 0 && (
              <button
                onClick={() => {
                  if (!smartBatches || smartBatches.length === 0) return;
                  // Concatenate all batch cards in order; store boundaries for mode switching
                  const allCards = [];
                  const boundaries = []; // [{startIdx, mode, skill, count}]
                  let idx = 0;
                  for (const b of smartBatches) {
                    boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
                    allCards.push(...b.cards);
                    idx += b.cards.length;
                  }
                  setVisionsSmartMix(true);
                  setVisionsBatches(boundaries);
                  setVisionsBatchIndex(0);
                  setVisionsMode(boundaries[0].mode);
                  setVisionsCards(allCards);
                  setVisionsIndex(0);
                  setVisionsFlipped(false);
                  setVisionsTransitioning(false);
                  setVisionsResults([]);
                  setVisionsDrillIntro(null); setVisionsSessionPlan(false);
                  // Drill intro dismissed by tap (see overlay onClick)
                  visionsAutoPlayRef.current = -1;
                  visionsCardStartRef.current = Date.now();
                }}
                className="w-full py-4 md:py-5 px-5 md:px-6 rounded-xl text-left transition-all hover:brightness-110"
                style={{ background: 'linear-gradient(135deg, rgba(120,60,10,0.55) 0%, rgba(15,10,6,0.9) 100%)', border: '1px solid rgba(217,169,78,0.6)', boxShadow: '0 0 32px rgba(217,169,78,0.18), inset 0 1px 0 rgba(217,169,78,0.08)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2.5 mb-0.5">
                      <span className="font-semibold text-sm md:text-base" style={{ color: '#c8a050', fontFamily: "'Cinzel', serif", letterSpacing: '0.06em' }}>Smart Mix</span>
                      <span className="text-[9px] md:text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5" style={{ color: '#c8a050', background: 'rgba(200,160,80,0.12)', border: '1px solid rgba(200,160,80,0.2)', borderRadius: '3px' }}>Recommended</span>
                    </div>
                    <span className="block text-stone-300 text-xs md:text-sm">Optimal practice — skills grouped in batches</span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="block text-lg font-bold" style={{ color: '#c8a050' }}>{totalSmartCards}</span>
                    <span className="block text-[10px] text-stone-400">cards</span>
                  </div>
                </div>
                <div className="flex gap-2 mt-2 flex-wrap">
                  {smartBatches.map((b, bi) => (
                    <span key={bi} className="text-[10px] md:text-xs text-stone-400 px-2 py-0.5" style={{ background: 'rgba(200,160,80,0.05)', border: '1px solid rgba(200,160,80,0.12)', borderRadius: '3px' }}>
                      {b.cards.length} {modeDescs[b.mode]}
                    </span>
                  ))}
                </div>
              </button>
            )}
            {/* Divider */}
            <div className="flex items-center gap-3 w-full px-1 my-0.5">
              <div className="flex-1" style={{ height: '1px', background: 'rgba(200,160,80,0.08)' }} />
              <span className="text-stone-500 text-[10px] uppercase tracking-wider">or pick a skill</span>
              <div className="flex-1" style={{ height: '1px', background: 'rgba(200,160,80,0.08)' }} />
            </div>
            {modes.map(m => {
              const needCount = skillBreakdown[m.skillKey] || 0;
              return (
                <button
                  key={m.id}
                  onClick={() => {
                    // Re-select with preference for this mode's skill
                    const { cards } = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, m.skillKey);
                    if (cards.length === 0) return;
                    setVisionsSmartMix(false);
                    setVisionsBatches(null);
                    setVisionsBatchIndex(0);
                    setVisionsMode(m.id);
                    setVisionsCards(cards);
                    setVisionsIndex(0);
                    setVisionsFlipped(false);
                    setVisionsTransitioning(false);
                    setVisionsResults([]);
                    visionsAutoPlayRef.current = -1;
                    visionsCardStartRef.current = Date.now();
                  }}
                  className="w-full py-3 md:py-4 px-5 md:px-6 rounded-xl text-left transition-all hover:brightness-110 overflow-hidden"
                  style={{ background: 'rgba(15,10,6,0.85)', border: `1px solid ${m.borderColor}`, borderLeft: `3px solid ${m.accentColor}`, boxShadow: `0 0 16px rgba(0,0,0,0.3)` }}
                >
                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <div className="flex items-baseline gap-2 mb-0.5">
                        <span className="text-violet-200 font-bold text-sm md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>{m.title}</span>
                        <span className="text-base md:text-lg font-bold" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", color: m.accentColor }}>{m.chineseLabel}</span>
                      </div>
                      <span className="block text-stone-300 text-xs md:text-sm">{m.desc}</span>
                      {needCount > 0 && <span className="block text-violet-400/50 text-[10px] md:text-xs mt-0.5">{needCount} words need this most</span>}
                    </div>
                    {needCount > 0 && (
                      <div className="text-right shrink-0">
                        <span className="block text-sm font-bold" style={{ color: 'rgba(200,160,80,0.6)' }}>{needCount}</span>
                        <span className="block text-[10px] text-stone-500">to review</span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    // ── SESSION LOG ──
    if (sessionDone) {
      const ratingCounts = { 0: 0, 3: 0, 4: 0, 5: 0 };
      let ratingSum = 0;
      let masteredCount = 0;
      visionsResults.forEach(r => {
        ratingCounts[r.rating] = (ratingCounts[r.rating] || 0) + 1;
        ratingSum += r.rating;
        if (r.rating >= 4) masteredCount++;
      });
      const avgRating = visionsResults.length > 0 ? (ratingSum / visionsResults.length).toFixed(1) : '0';
      const ratingLabels = { 0: 'Again', 3: 'Hard', 4: 'Good', 5: 'Easy' };

      return (
        <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Ink-wash 完 background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(180px, 45vw, 320px)', color: 'rgba(139,92,246,0.06)', lineHeight: 1, userSelect: 'none' }}>完</span>
          </div>
          {/* Header */}
          <div className="px-4 md:px-8 lg:px-10 pt-2 pb-1.5 md:pt-3 md:pb-2 border-b border-amber-900/20 shrink-0 relative z-10">
            <div className="text-center">
              <span className="text-violet-300 text-sm md:text-base lg:text-lg font-bold tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif" }}>Session Complete</span>
            </div>
          </div>
          <div className="w-full" style={{ height: '1px', background: 'rgba(200,160,80,0.15)' }} />

          {/* Stats bar — pinned below header */}
          <div className="px-4 md:px-8 lg:px-10 py-2 shrink-0 relative z-10">
            <div className="max-w-lg lg:max-w-2xl mx-auto flex items-center justify-between px-1">
              <div className="flex gap-3">
                {visionsRatingOptions.map(opt => (
                  <div key={opt.value} className="text-center">
                    <div className="text-base md:text-lg font-bold" style={{ color: opt.color }}>{ratingCounts[opt.value]}</div>
                    <div className="text-[9px] text-stone-400">{opt.label}</div>
                  </div>
                ))}
              </div>
              <div className="text-right">
                <div className="text-xs text-stone-300">Avg <span className="font-bold" style={{ color: '#c8a050' }}>{avgRating}</span><span className="text-stone-400">/5</span></div>
                <div className="text-[10px] text-stone-300">Got it <span className="text-green-400">{masteredCount}</span>/{visionsResults.length}</div>
              </div>
            </div>
          </div>

          {/* Scrollable word list — fills all remaining space between stats and buttons */}
          <div className="flex-1 overflow-y-auto px-4 md:px-8 lg:px-10 relative z-10" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            <div className="max-w-lg lg:max-w-2xl mx-auto space-y-1.5 py-1">
              {(() => {
                const renderRow = (r, ri) => {
                  if (r.drillType === 'grammar') {
                    const grammarCard = visionsCards.find(c => c.id === r.vocabId);
                    const ruleTitle = grammarCard?._grammarRule?.data?.title || grammarCard?._grammarRule?.data?.function || grammarCard?.hanzi || 'Grammar Rule';
                    return (
                      <div key={`g-${ri}`} className="flex items-center gap-2.5 md:gap-3 rounded-lg px-3 md:px-4 py-1.5 md:py-2 border" style={{ background: 'rgba(34,197,94,0.04)', borderColor: 'rgba(34,197,94,0.15)', animation: `fadeInUp 0.3s ease-out ${ri * 0.04}s both` }}>
                        <div className="shrink-0 w-6 text-center">
                          <span className="text-green-400/60 text-xs font-bold" style={{ fontFamily: "'Cinzel', serif" }}>文</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs md:text-sm text-green-300 block truncate" style={{ fontFamily: "'Cinzel', serif" }}>{ruleTitle}</span>
                          <span className="text-[13px] md:text-xs text-stone-300 block truncate">Grammar · Reviewed</span>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 md:py-1 rounded text-[11px] md:text-xs font-bold" style={{ background: `${visionsRatingOptions.find(o => o.value === r.rating)?.color || '#78716c'}22`, color: visionsRatingOptions.find(o => o.value === r.rating)?.color || '#78716c' }}>
                          {ratingLabels[r.rating] || '?'}
                        </span>
                      </div>
                    );
                  }
                  const v = VOCAB_BY_ID[r.vocabId];
                  if (!v) return null;
                  const tier = r.srsAfter ? getMasteryTier(r.srsAfter) : null;
                  return (
                    <div
                      key={`v-${ri}`}
                      className="flex items-center gap-2.5 md:gap-3 rounded-lg px-3 md:px-4 py-1.5 md:py-2 border"
                      style={{ background: 'rgba(120,53,15,0.12)', borderColor: 'rgba(180,83,9,0.2)', animation: `fadeInUp 0.3s ease-out ${ri * 0.04}s both` }}
                    >
                      <span className="text-lg md:text-xl font-bold shrink-0 w-8 text-center" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", color: 'rgba(217,169,78,0.85)' }}>{v.hanzi}</span>
                      <div className="flex-1 min-w-0">
                        <span className="text-xs md:text-sm text-amber-300/80 block truncate">{v.pinyin}</span>
                        <span className="text-[13px] md:text-xs text-stone-300 block truncate">{v.english?.split(/[,;]/)[0]}</span>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 md:py-1 rounded text-[11px] md:text-xs font-bold" style={{ background: `${visionsRatingOptions.find(o => o.value === r.rating)?.color || '#78716c'}22`, color: visionsRatingOptions.find(o => o.value === r.rating)?.color || '#78716c' }}>
                        {ratingLabels[r.rating] || '?'}
                      </span>
                      {tier && (
                        <div className="shrink-0 flex flex-col items-center" style={{ minWidth: '44px' }}>
                          <span style={{ color: tier.color, fontSize: '10px', lineHeight: 1 }}>●</span>
                          <span className="text-[9px] md:text-[10px] text-stone-400">{tier.label}</span>
                        </div>
                      )}
                    </div>
                  );
                };

                const positiveResults = visionsResults.filter(r => r.rating >= 4);
                const struggleResults = visionsResults.filter(r => r.rating < 4);

                return (
                  <>
                    {positiveResults.length > 0 && (
                      <>
                        <div className="text-[10px] md:text-[11px] text-green-400/60 uppercase tracking-wider font-bold pt-1 pb-0.5">
                          Knew it · {positiveResults.length} word{positiveResults.length !== 1 ? 's' : ''}
                        </div>
                        {positiveResults.map((r, ri) => renderRow(r, ri))}
                      </>
                    )}
                    {struggleResults.length > 0 && (
                      <>
                        <div className={`text-[10px] md:text-[11px] text-amber-500/60 uppercase tracking-wider font-bold pb-0.5 ${positiveResults.length > 0 ? 'pt-3' : 'pt-1'}`}>
                          Needs practice · {struggleResults.length} word{struggleResults.length !== 1 ? 's' : ''}
                        </div>
                        {struggleResults.map((r, ri) => renderRow(r, positiveResults.length + ri))}
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Action buttons — pinned at bottom */}
          <div className="px-4 md:px-8 lg:px-10 py-2.5 md:py-3 shrink-0 relative z-10">
            <div className="max-w-lg lg:max-w-2xl mx-auto flex gap-3">
              <button
                onClick={() => {
                  if (visionsSmartMix) {
                    // Re-run full smart selection with batches
                    const _smartR = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, null, { nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN, phoneticsUnlocked: stageNum > 1, tonePairs: stageNum > 1 ? getTonePairs(VOCAB_BY_ID) : null, soundConfusionPairs: stageNum > 1 ? getSoundConfusionPairs(VOCAB_BY_ID) : null, sandhiUnlocked: stageNum > 3, sandhiPairs: stageNum > 3 ? getSandhiPairs(VOCAB_BY_ID) : null, sandhiRules: stageNum > 3 ? getSandhiRules(VOCAB_BY_ID) : null, collocationPairs: COLLOCATION_PAIRS, confusableMap: CONFUSABLE_MAP, radicalDefs: RADICAL_DEFS, getRadicalsForChar, familyDefs: FAMILY_DEFS });
                    const _studiedForG = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
                    const newBatches = injectGrammarBatch(_smartR.batches || [], _studiedForG);
                    if (!newBatches || newBatches.length === 0) return;
                    const allCards = [];
                    const boundaries = [];
                    let idx = 0;
                    for (const b of newBatches) {
                      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
                      allCards.push(...b.cards);
                      idx += b.cards.length;
                    }
                    setVisionsBatches(boundaries);
                    setVisionsBatchIndex(0);
                    setVisionsMode(boundaries[0].mode);
                    setVisionsCards(allCards);
                  } else {
                    const skillKey = visionsMode === 'activeRecall' ? 'recall' : visionsMode === 'listening' ? 'listening' : 'recognition';
                    const { cards } = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, skillKey);
                    if (cards.length === 0) return;
                    setVisionsCards(cards);
                  }
                  setVisionsIndex(0);
                  setVisionsFlipped(false);
                  setVisionsTransitioning(false);
                  setVisionsResults([]);
                  visionsAutoPlayRef.current = -1;
                  visionsCardStartRef.current = Date.now();
                }}
                className="flex-1 py-2.5 md:py-3 font-medium text-sm transition-all hover:brightness-110"
                style={{ background: 'transparent', color: '#c8a050', border: '1px solid rgba(200,160,80,0.4)', borderRadius: '6px', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}
              >
                Another Round
              </button>
              <button
                onClick={() => {
                  saveGame(stageNum, srsMap);
                  setVisionsMode(null);
                  setVisionsSmartMix(false);
                  setVisionsBatches(null);
                  setGameState('menu');
                }}
                className="flex-1 py-2.5 md:py-3 font-medium text-sm transition-all hover:brightness-110"
                style={{ background: 'transparent', color: '#78716c', border: '1px solid rgba(120,113,108,0.25)', borderRadius: '6px' }}
              >
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      );
    }

    // ── ACTIVE SESSION ──
    if (!currentVocab) {
      setVisionsMode(null);
      return null;
    }

    // Compute per-drill batch boundaries for the progress counter.
    // In Smart Mix mode use the pre-computed visionsBatches boundaries so that
    // batches of regular cards (activeRecall/recognition/listening, all with
    // _drillType === undefined) are distinguished correctly.
    // In single-mode the whole session is one batch.
    let batchStart, batchTotal;
    if (visionsSmartMix && visionsBatches && visionsBatches[visionsBatchIndex]) {
      batchStart = visionsBatches[visionsBatchIndex].startIdx;
      batchTotal = visionsBatches[visionsBatchIndex].count;
    } else {
      batchStart = 0;
      batchTotal = visionsCards.length;
    }
    const batchAnswered = visionsIndex - batchStart;
    const progress = batchTotal > 0 ? (batchAnswered / batchTotal) : 0;

    // ── Collocation card — bypass flip-card system ──────────────────────────
    if (currentVocab._drillType === 'collocation') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>Collocation</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(217,169,78,0.12)', color: 'rgba(217,169,78,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            <div className="w-full" style={{ height: '3px', background: 'rgba(139,92,46,0.2)' }}>
              <div className="h-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, #92400e, #d97706)' }} />
            </div>
          </div>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(217,169,78,0.04)', lineHeight: 1, userSelect: 'none' }}>{currentVocab.hanzi[0]}</span>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <CollocationCard
              key={visionsIndex}
              card={currentVocab}
              onResult={handleVisionsRate}
            />
          </div>
        </div>
      );
    }

    // ── Reading in Context card — bypass flip-card system ──────────────────
    if (currentVocab._drillType === 'context') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>In Context</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(217,169,78,0.12)', color: 'rgba(217,169,78,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-full" style={{ height: '3px', background: 'rgba(139,92,46,0.2)' }}>
              <div className="h-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, #92400e, #d97706)' }} />
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(217,169,78,0.04)', lineHeight: 1, userSelect: 'none' }}>{currentVocab.hanzi[0]}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <ContextCard
              key={visionsIndex}
              card={currentVocab}
              onResult={handleVisionsRate}
            />
          </div>
        </div>
      );
    }

    if (currentVocab._drillType === 'charDisc') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>Spot Difference</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(217,169,78,0.12)', color: 'rgba(217,169,78,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-full" style={{ height: '3px', background: 'rgba(139,92,46,0.2)' }}>
              <div className="h-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, #92400e, #d97706)' }} />
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(217,169,78,0.04)', lineHeight: 1, userSelect: 'none' }}>{currentVocab.hanzi[0]}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <CharDiscCard
              key={visionsIndex}
              card={currentVocab}
              onResult={handleVisionsRate}
            />
          </div>
        </div>
      );
    }

    // ── Writing drill — bypass flip-card system ───────────────────────────
    if (currentVocab._drillType === 'writing') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(167,139,250,0.1) 0%, #0a0906 65%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(180px, 45vw, 320px)', color: 'rgba(167,139,250,0.04)', lineHeight: 1, userSelect: 'none' }}>{currentVocab.hanzi[0]}</span>
          </div>
          {/* Header */}
          <div className="shrink-0 relative z-10">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: 'rgb(167,139,250)' }}>✍ Writing</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(167,139,250,0.12)', color: 'rgba(167,139,250,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            <div className="w-full" style={{ height: '3px', background: 'rgba(120,113,108,0.1)' }}>
              <div className="h-full transition-all duration-500" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, rgba(167,139,250,0.6), rgb(167,139,250))' }} />
            </div>
          </div>
          {/* Content — no card border, content breathes in the full screen */}
          <div
            className="flex-1 flex items-center justify-center relative z-10"
            style={{ opacity: visionsTransitioning ? 0 : 1, transition: 'opacity 0.2s ease-out' }}
          >
            {(!currentVocab._writingSubtype || currentVocab._writingSubtype === 'animate') ? (
              <WritingCard
                key={`${currentVocab.id}-${visionsIndex}`}
                vocab={currentVocab}
                onResult={(ratingStr) => {
                  const numRating = ratingStr === 'easy' ? 5 : ratingStr === 'good' ? 4 : 2;
                  handleVisionsRate(numRating);
                }}
              />
            ) : (
              <WritingQuizCard
                key={`${currentVocab.id}-${currentVocab._writingSubtype}-${visionsIndex}`}
                card={currentVocab}
                onResult={(ratingStr) => {
                  const numRating = ratingStr === 'easy' ? 5 : ratingStr === 'good' ? 4 : 2;
                  handleVisionsRate(numRating);
                }}
              />
            )}
          </div>
        </div>
      );
    }

    // ── Radical Quiz card — bypass flip-card system ────────────────────────
    if (currentVocab._drillType === 'radicalQuiz') {
      const radDef = currentVocab._radicalDef || {};
      const radicalDisplay = radDef.form || radDef.hz || '?';
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>Components</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(217,169,78,0.12)', color: 'rgba(217,169,78,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-full" style={{ height: '3px', background: 'rgba(139,92,46,0.2)' }}>
              <div className="h-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, #92400e, #d97706)' }} />
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(217,169,78,0.04)', lineHeight: 1, userSelect: 'none' }}>{radicalDisplay}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <RadicalQuizCard
              key={visionsIndex}
              card={currentVocab}
              onResult={handleVisionsRate}
            />
          </div>
        </div>
      );
    }

    // ── Word Family · Spot the Intruder — bypass flip-card system ───────────
    if (currentVocab._drillType === 'wordFamily') {
      const famDef = currentVocab._familyDef || {};
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>Word Family</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(217,169,78,0.12)', color: 'rgba(217,169,78,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            {/* Progress bar */}
            <div className="w-full" style={{ height: '3px', background: 'rgba(139,92,46,0.2)' }}>
              <div className="h-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, #92400e, #d97706)' }} />
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(120px, 30vw, 220px)', color: 'rgba(217,169,78,0.04)', lineHeight: 1, userSelect: 'none' }}>{famDef.icon || '族'}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <WordFamilyCard
              key={visionsIndex}
              card={currentVocab}
              onResult={handleVisionsRate}
            />
          </div>
        </div>
      );
    }

    // ── Phonetics drill card — completely separate UI, bypass flip-card system ──
    if (currentVocab._drillType === 'phonetics') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>Phonetics</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(217,169,78,0.12)', color: 'rgba(217,169,78,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            {/* Progress bar — full width at bottom edge, 3px, amber/gold */}
            <div className="w-full" style={{ height: '3px', background: 'rgba(139,92,46,0.2)' }}>
              <div className="h-full transition-all duration-300" style={{ width: `${progress * 100}%`, background: 'linear-gradient(90deg, #92400e, #d97706)' }} />
            </div>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full">
            <PhoneticsDrillCard
              key={visionsIndex}
              card={currentVocab._phonCard}
              onResult={handleVisionsRate}
              playAudio={speakChinese}
            />
          </div>
        </div>
      );
    }

    // ── HSK badge colors (matching vocab modal levelColors) ──
    const hskBadgeClass = { 1: 'bg-emerald-700 text-emerald-100', 2: 'bg-sky-700 text-sky-100', 3: 'bg-violet-700 text-violet-100' };

    // ── Front badge row (shared across modes) ──
    const frontBadges = (
      <div className="absolute top-3 lg:top-4 left-4 right-4 flex justify-between items-start pointer-events-none">
        <span className="bg-stone-800/70 text-stone-300 text-[9px] md:text-[10px] lg:text-xs px-1.5 py-0.5 rounded-full tracking-wider" style={{ fontFamily: "'Cinzel', serif" }}>
          {enrichment.hskLabel}
        </span>
        {enrichment.typeStyle && (
          <span className="bg-stone-800/70 text-stone-300 text-[9px] md:text-[10px] lg:text-xs px-1.5 py-0.5 rounded-full">
            {enrichment.typeStyle.label}
          </span>
        )}
      </div>
    );


    // ── Back enrichment sections (styled like vocab modal) ──
    const backEnrichment = (
      <div className="w-full px-4 md:px-5 lg:px-6 mt-3 space-y-2 lg:space-y-3 text-center">
        {/* Antonym — only shown in antonym drill (card back handles its own display there too, so this is suppressed entirely) */}
        {false && enrichment.antonym && (
          <div className="rounded-lg px-3 md:px-4 py-1.5 md:py-2 bg-rose-950/40 border border-rose-600/20">
            <div className="flex items-center justify-center gap-2 md:gap-3">
              <span className="text-rose-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">Antonym</span>
              <span className="text-white text-sm md:text-lg font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{enrichment.antonym.hanzi}</span>
              <span className="text-rose-300/90 text-xs md:text-sm">{enrichment.antonym.pinyin}</span>
              <span className="text-rose-200/70 text-[11px] md:text-xs">{enrichment.antonym.english?.split(/[,;]/)[0]}</span>
            </div>
          </div>
        )}
        {/* Confusables — only shown in character discrimination drill */}
        {currentVocab?._drillType === 'charDisc' && enrichment.confusables && enrichment.confusables.length > 0 && (
          <div className="rounded-lg bg-amber-950/30 border border-amber-600/20 overflow-hidden">
            <button onClick={(e) => { e.stopPropagation(); setVisionsConfusExpanded(prev => !prev); }} className="w-full flex items-center justify-between px-3 md:px-4 py-1.5 md:py-2 cursor-pointer hover:bg-amber-900/20 transition-colors">
              <span className="text-amber-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">Looks like</span>
              <span className={`text-amber-500/40 text-[11px] md:text-xs transition-transform ${visionsConfusExpanded ? 'rotate-180' : ''}`}>▼</span>
            </button>
            {visionsConfusExpanded && (
              <div className="px-3 md:px-4 pb-2 md:pb-3">
                <div className="space-y-2">
                  {enrichment.confusables.map((c, ci) => (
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
        )}
        {/* Family — reserved for dedicated drill, not shown on flashcard backs */}
        {/* {showFullBack && enrichment.family && (
          <div className="rounded-lg bg-teal-950/40 border border-teal-600/20 overflow-hidden">
            <button onClick={(e) => { e.stopPropagation(); setVisionsFamilyExpanded(prev => !prev); }} className="w-full flex items-center justify-between px-3 md:px-4 py-1.5 md:py-2 cursor-pointer hover:bg-teal-900/20 transition-colors">
              <span className="text-teal-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">{enrichment.family.icon} {enrichment.family.name}</span>
              {enrichment.family.members.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="text-teal-500/40 text-[11px] md:text-xs">{enrichment.family.members.length}</span>
                  <span className={`text-teal-500/40 text-[11px] md:text-xs transition-transform ${visionsFamilyExpanded ? 'rotate-180' : ''}`}>▼</span>
                </span>
              )}
            </button>
            {visionsFamilyExpanded && enrichment.family.members.length > 0 && (
              <div className="px-3 md:px-4 pb-2 md:pb-3">
                <div className="flex flex-wrap gap-1.5 md:gap-2">
                  {enrichment.family.members.map(v => (
                    <div key={v.id} className="bg-teal-900/20 border border-teal-700/15 rounded-lg px-2 md:px-3 py-1 md:py-1.5 text-center min-w-[40px] md:min-w-[52px]">
                      <div className="text-white text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{v.hanzi}</div>
                      <div className="text-teal-300/80 text-[10px] md:text-xs">{v.english?.split(/[,;]/)[0]}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )} */}
        {/* Example sentences */}
        {showFullBack && (() => {
          const exEnrichment = visionsMode === 'antonym' && antEnrichment ? antEnrichment : enrichment;
          const exWord = visionsMode === 'antonym' && currentVocab._antonymVocab ? currentVocab._antonymVocab.hanzi : currentVocab.hanzi;
          if (!exEnrichment.exampleSentences?.length) return null;
          const hasUsageTags = exEnrichment.transitivity === 'vt/vi' && exEnrichment.exampleSentences.some(ex => ex.usage);
          // Helper: highlight the studied term in amber within any sentence
          const highlightTerm = (zh) => {
            return highlightWordInSentence(zh, exWord).map((seg, i) =>
              seg.highlighted ? <span key={i} className="text-amber-300 font-bold">{seg.text}</span> : <span key={i}>{seg.text}</span>
            );
          };
          // Helper: highlight verb (amber) and extract object (cyan) for vt examples
          const highlightVtZh = (zh) => {
            const verb = exWord;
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
          if (hasUsageTags) {
            const vtExamples = exEnrichment.exampleSentences.filter(ex => ex.usage === 'vt');
            const viExamples = exEnrichment.exampleSentences.filter(ex => ex.usage === 'vi');
            return (
              <div className="space-y-2">
                {vtExamples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between px-1">
                      <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">With object <span className="text-cyan-400/60">(highlighted)</span></p>
                      <button onClick={(e) => { e.stopPropagation(); setVtGrammarTip(true); }} className="text-[9px] md:text-[11px] text-stone-500 hover:text-stone-300 transition-colors underline decoration-dotted underline-offset-2">What's an object?</button>
                    </div>
                    {vtExamples.map((ex, i) => (
                      <div key={`vt-${i}`} className="rounded-lg px-3 md:px-4 py-1.5 md:py-2.5 bg-stone-900/50 border border-stone-800/30 text-left">
                        <p className="text-xs md:text-base text-white leading-snug">{highlightVtZh(ex.zh)}</p>
                        {ex.py && <p className="text-[11px] md:text-sm text-amber-300/70 leading-snug">{ex.py}</p>}
                        <p className="text-[12px] md:text-sm text-stone-300 leading-snug">{ex.en}</p>
                      </div>
                    ))}
                  </div>
                )}
                {viExamples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center px-1">
                      <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">Without object</p>
                    </div>
                    {viExamples.map((ex, i) => (
                      <div key={`vi-${i}`} className="rounded-lg px-3 md:px-4 py-1.5 md:py-2.5 bg-stone-900/50 border border-stone-800/30 text-left">
                        <p className="text-xs md:text-base text-white leading-snug">{highlightTerm(ex.zh)}</p>
                        {ex.py && <p className="text-[11px] md:text-sm text-amber-300/70 leading-snug">{ex.py}</p>}
                        <p className="text-[12px] md:text-sm text-stone-300 leading-snug">{ex.en}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          }
          return (
            <div className="space-y-1.5">
              {exEnrichment.exampleSentences.map((ex, i) => (
                <div key={i} className="rounded-lg px-3 md:px-4 py-1.5 md:py-2.5 bg-stone-900/50 border border-stone-800/30 text-left">
                  <p className="text-xs md:text-base text-white leading-snug">{highlightTerm(ex.zh)}</p>
                  {ex.py && <p className="text-[11px] md:text-sm text-amber-300/70 leading-snug">{ex.py}</p>}
                  <p className="text-[12px] md:text-sm text-stone-300 leading-snug">{ex.en}</p>
                </div>
              ))}
            </div>
          );
        })()}
      </div>
    );

    // Determine front/back content based on mode
    const hanziSizeClass = currentVocab.hanzi.length <= 2 ? 'text-4xl md:text-6xl lg:text-7xl xl:text-8xl' : currentVocab.hanzi.length === 3 ? 'text-3xl md:text-5xl lg:text-6xl xl:text-7xl' : 'text-2xl md:text-4xl lg:text-5xl xl:text-6xl';
    const ziUnlocked = srsMap['字']?.lastSeen > 0;
    const charCountHint = `Has ${currentVocab.hanzi.length} hanzi.`;
    let frontContent, backContent;
    if (visionsMode === 'activeRecall') {
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm lg:text-base mb-3 tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>→ 中文?</p>
          <p className="text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-medium leading-relaxed" style={{ color: '#d4c4a0' }}>{currentVocab.english}</p>
          <p className="text-stone-500 text-[9px] md:text-[10px] mt-2 tracking-wider">{charCountHint}</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <div className="flex items-center justify-center gap-2 w-full mb-1">
            <div className="w-7 h-7 md:w-8 md:h-8 shrink-0" />
            <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
            <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi, currentVocab.id); }} className="w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center shrink-0 hover:opacity-100 opacity-50 transition-all" style={{ background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.15)', color: '#c8a050' }}><span className="text-xs md:text-sm">🔊</span></button>
          </div>
          <p className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
          <p className="text-sm md:text-base lg:text-lg xl:text-xl mb-1" style={{ color: 'rgba(240,230,211,0.6)' }}>{currentVocab.english}{currentVocab.register && currentVocab.register !== 'informal' && <span className={`ml-1.5 text-[10px] md:text-xs px-1.5 py-0.5 rounded ${currentVocab.register === 'literary' ? 'bg-violet-900/60 text-violet-300' : 'bg-sky-900/60 text-sky-300'}`}>{currentVocab.register}</span>}</p>
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'recognition') {
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm lg:text-base mb-3 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>What does this mean?</p>
          <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <div className="flex items-center justify-center gap-2 w-full mb-1">
            <div className="w-7 h-7 md:w-8 md:h-8 shrink-0" />
            <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
            <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi, currentVocab.id); }} className="w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center shrink-0 hover:opacity-100 opacity-50 transition-all" style={{ background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.15)', color: '#c8a050' }}><span className="text-xs md:text-sm">🔊</span></button>
          </div>
          <p className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
          <p className="text-lg md:text-xl lg:text-2xl xl:text-3xl mb-1" style={{ color: 'rgba(240,230,211,0.6)' }}>{currentVocab.english}{currentVocab.register && currentVocab.register !== 'informal' && <span className={`ml-1.5 text-[10px] md:text-xs px-1.5 py-0.5 rounded ${currentVocab.register === 'literary' ? 'bg-violet-900/60 text-violet-300' : 'bg-sky-900/60 text-sky-300'}`}>{currentVocab.register}</span>}</p>
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'measureWord') {
      // Measure Word drill: "What measure word goes with this noun?"
      const mwAnswer = currentVocab._mwAnswer;
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm lg:text-base mb-3 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>What measure word?</p>
          <p className={`${hanziSizeClass} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-sm md:text-base mb-3" style={{ color: '#f0e6d3' }}>{currentVocab.english?.split(/[,;]/)[0]}</p>
          <p className="text-lg md:text-xl text-teal-400/60 font-bold tracking-wide" style={{ fontFamily: "'Noto Serif SC', serif" }}>
            一 <span className="text-teal-400/30">___</span> {currentVocab.hanzi}
          </p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className={`${hanziSizeClass} font-bold mb-3`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          {mwAnswer && (
            <div className="bg-teal-900/25 border border-teal-600/30 rounded-xl px-5 py-3 mb-3">
              <p className="text-2xl md:text-3xl text-teal-300 font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif" }}>{mwAnswer.hz}</p>
              <p className="text-sm md:text-base text-teal-300/90">{mwAnswer.py}</p>
              <p className="text-xs text-stone-300">{mwAnswer.en}</p>
            </div>
          )}
          <p className="text-lg md:text-xl text-teal-300/80 font-bold tracking-wide mb-3" style={{ fontFamily: "'Noto Serif SC', serif" }}>
            一{mwAnswer?.hz || '?'}{currentVocab.hanzi}
          </p>
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'antonym') {
      // Antonym drill: "What is the opposite?"
      const antVocab = currentVocab._antonymVocab;
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm lg:text-base mb-3 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>What is the opposite?</p>
          <p className={`${hanziSizeClass} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl font-medium" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
          <p className="text-sm md:text-base lg:text-lg xl:text-xl" style={{ color: '#f0e6d3' }}>{currentVocab.english}</p>
        </div>
      );
      const antHanziSize = antVocab && antVocab.hanzi?.length <= 2 ? 'text-3xl md:text-5xl lg:text-6xl xl:text-7xl' : 'text-2xl md:text-4xl lg:text-5xl xl:text-6xl';
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className="text-lg md:text-xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.4)' }}>{currentVocab.hanzi}</p>
          <p className="text-xs mb-3" style={{ color: 'rgba(240,230,211,0.3)' }}>{currentVocab.english?.split(/[,;]/)[0]}</p>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'rgba(240,230,211,0.3)', fontFamily: "'Cinzel', serif" }}>opposite</p>
          {antVocab && (
            <div className="bg-rose-900/25 border border-rose-600/30 rounded-xl px-5 py-3 mb-3">
              <p className={`${antHanziSize} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#fca5a5' }}>{antVocab.hanzi}</p>
              <p className="text-base md:text-lg lg:text-xl xl:text-2xl" style={{ color: 'rgba(252,165,165,0.7)' }}>{antVocab.pinyin}</p>
              <p className="text-sm" style={{ color: 'rgba(240,230,211,0.6)' }}>{antVocab.english}</p>
            </div>
          )}
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'synonym') {
      // Synonym drill: short ↔ long form pairs (the "Mutant" concept)
      const synVocab = currentVocab._synonymVocab;
      const isLongToShort = currentVocab._synonymDir === 'longToShort';
      const promptLabel = isLongToShort ? 'What is the shorter form?' : 'What is the fuller form?';
      const synHanziSize = synVocab && synVocab.hanzi?.length <= 2 ? 'text-3xl md:text-5xl lg:text-6xl xl:text-7xl' : 'text-2xl md:text-4xl lg:text-5xl xl:text-6xl';
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm lg:text-base mb-3 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>{promptLabel}</p>
          <p className={`${hanziSizeClass} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl font-medium" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
          <p className="text-sm md:text-base lg:text-lg xl:text-xl" style={{ color: '#f0e6d3' }}>{currentVocab.english}</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className="text-lg md:text-xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.4)' }}>{currentVocab.hanzi}</p>
          <p className="text-xs mb-3" style={{ color: 'rgba(240,230,211,0.3)' }}>{currentVocab.english?.split(/[,;]/)[0]}</p>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'rgba(240,230,211,0.3)', fontFamily: "'Cinzel', serif" }}>{isLongToShort ? 'shorter form' : 'fuller form'}</p>
          {synVocab && (
            <div className="bg-amber-900/20 border border-amber-600/30 rounded-xl px-5 py-3 mb-3">
              <p className={`${synHanziSize} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#fbbf24' }}>{synVocab.hanzi}</p>
              <p className="text-base md:text-lg lg:text-xl xl:text-2xl" style={{ color: 'rgba(251,191,36,0.7)' }}>{synVocab.pinyin}</p>
              <p className="text-sm" style={{ color: 'rgba(240,230,211,0.6)' }}>{synVocab.english}</p>
            </div>
          )}
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'cloze') {
      // Sentence Cloze drill: fill in the blank
      const sentence = currentVocab._sentence;
      const blankedZh = sentence ? sentence.zh.replace(currentVocab.hanzi, '______') : '';
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm lg:text-base mb-3 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>Fill in the blank</p>
          <p className="text-xl md:text-2xl lg:text-3xl xl:text-4xl leading-relaxed mb-3" style={{ fontFamily: "'Noto Serif SC', serif", color: '#d4c4a0' }}>{blankedZh}</p>
          {sentence && <p className="text-[13px] md:text-sm lg:text-base text-stone-300 leading-relaxed">{sentence.en}</p>}
          <p className="text-stone-400 text-[10px] md:text-xs mt-3 tracking-wider">{currentVocab.hanzi.length} 字</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          {sentence && (
            <p className="text-lg md:text-xl lg:text-2xl xl:text-3xl text-stone-300 leading-relaxed mb-1" style={{ fontFamily: "'Noto Serif SC', serif" }}>
              {highlightWordInSentence(sentence.zh, currentVocab.hanzi).map((seg, i) =>
                seg.highlighted ? <span key={i} className="text-amber-300 font-bold">{seg.text}</span> : <span key={i}>{seg.text}</span>
              )}
            </p>
          )}
          <div className="bg-amber-900/25 border border-amber-600/30 rounded-xl px-5 py-3 mb-3 mt-1">
            <p className="text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: '#fbbf24' }}>{currentVocab.hanzi}</p>
            <p className="text-sm md:text-base lg:text-lg xl:text-xl" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
            <p className="text-xs" style={{ color: 'rgba(240,230,211,0.6)' }}>{currentVocab.english}</p>
          </div>
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'charMeaning') {
      // Character Meaning drill: what does this character mean?
      const breakdown = currentVocab._breakdown;
      const targetChar = currentVocab._targetChar;
      const targetIdx = currentVocab._targetIdx;
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-xs md:text-sm mb-3 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>{ziUnlocked ? 'What does this 字 mean?' : 'What does this character mean?'}</p>
          <p className="text-3xl md:text-5xl lg:text-6xl xl:text-7xl font-bold mb-2 tracking-wider" style={{ fontFamily: "'Noto Serif SC', serif" }}>
            {currentVocab.hanzi.split('').map((ch, i) => (
              <span key={i} className={breakdown && i === targetIdx ? 'underline decoration-violet-500/50 underline-offset-4' : ''} style={{ color: breakdown && i === targetIdx ? '#a78bfa' : 'rgba(240,230,211,0.3)' }}>{ch}</span>
            ))}
          </p>
          <p className="text-sm md:text-base lg:text-lg mt-1" style={{ color: 'rgba(240,230,211,0.5)' }}>{currentVocab.english}</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className={`${hanziSizeClass} font-bold mb-2`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-sm md:text-base lg:text-lg mb-3" style={{ color: 'rgba(240,230,211,0.6)' }}>{currentVocab.english}</p>
          {breakdown && (
            <div className="bg-violet-900/20 border border-violet-600/30 rounded-xl px-5 py-3 mb-3 w-full max-w-xs">
              <div className="flex items-center justify-center gap-1 flex-wrap">
                {breakdown.map((part, i) => (
                  <span key={i} className="flex flex-col items-center">
                    <span className="text-2xl md:text-3xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif", color: i === targetIdx ? '#c4b5fd' : 'rgba(240,230,211,0.4)' }}>{part.char}</span>
                    <span className="text-[11px] md:text-xs" style={{ color: i === targetIdx ? '#a78bfa' : 'rgba(240,230,211,0.35)', fontWeight: i === targetIdx ? 'bold' : 'normal' }}>{part.meaning}</span>
                    {i < breakdown.length - 1 && <span className="text-xs mx-0.5" style={{ color: 'rgba(240,230,211,0.3)' }}>+</span>}
                  </span>
                ))}
              </div>
              <p className="text-xs mt-2 border-t border-violet-800/30 pt-2" style={{ color: 'rgba(240,230,211,0.4)' }}>
                {breakdown.map(p => p.meaning).join(' + ')} → {currentVocab.english}
              </p>
            </div>
          )}
          {backEnrichment}
        </div>
      );
    } else if (visionsMode === 'grammar') {
      // Grammar rule card: front shows title + pattern, back shows full explanation
      const rule = currentVocab._grammarRule;
      const gData = rule?.data || {};
      const gKind = rule?.kind || 'topic';
      const gHsk = gData.hsk || 1;
      const gColor = gHsk === 1 ? { accent: '#4ade80', bg: 'rgba(34,197,94,0.1)', border: 'rgba(34,197,94,0.25)' }
        : gHsk === 2 ? { accent: '#38bdf8', bg: 'rgba(56,189,248,0.1)', border: 'rgba(56,189,248,0.25)' }
        : { accent: '#a78bfa', bg: 'rgba(167,139,250,0.1)', border: 'rgba(167,139,250,0.25)' };
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          <div className="absolute top-3 left-4">
            <span className="bg-stone-800/70 text-stone-300 text-[9px] md:text-[10px] px-1.5 py-0.5 rounded-full tracking-wider" style={{ fontFamily: "'Cinzel', serif" }}>
              HSK {gHsk}
            </span>
          </div>
          <p className="text-xs md:text-sm mb-2 uppercase tracking-widest" style={{ color: gColor.accent, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>Grammar Rule</p>
          <p className="text-xl md:text-2xl lg:text-3xl xl:text-4xl font-bold mb-3" style={{ color: gColor.accent, fontFamily: "'Cinzel', serif" }}>
            {gData.title || (rule?.hanzi ? `${rule.hanzi} — ${gData.function}` : gData.function)}
          </p>
          {gData.pattern && <p className="text-sm md:text-base lg:text-lg leading-relaxed mb-2" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.8)' }}>{gData.pattern}</p>}
          <p className="text-[11px] md:text-xs mt-4" style={{ color: 'rgba(240,230,211,0.3)', fontFamily: "'Cinzel', serif" }}>Flip to see explanation</p>
        </div>
      );
      backContent = (
        <div className="text-left w-full h-full flex flex-col visions-back-scroll relative px-5 md:px-6" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          <div className="absolute top-3 left-4">
            <span className="bg-stone-800/70 text-stone-300 text-[9px] md:text-[10px] px-1.5 py-0.5 rounded-full tracking-wider" style={{ fontFamily: "'Cinzel', serif" }}>
              HSK {gHsk} {gKind === 'particle' ? '助词' : gKind === 'preposition' ? '介词' : ''}
            </span>
          </div>
          <p className="text-base md:text-lg lg:text-xl font-bold mb-1 mt-2" style={{ color: gColor.accent, fontFamily: "'Cinzel', serif" }}>{gData.title || rule?.hanzi}</p>
          {gData.function && <p className="text-xs md:text-sm lg:text-base mb-2" style={{ color: 'rgba(240,230,211,0.6)' }}>{gData.function}</p>}
          {gData.pattern && <p className="text-sm md:text-base lg:text-lg mb-2 font-medium" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.85)' }}>{gData.pattern}</p>}
          {gData.tip && <p className="text-xs md:text-sm leading-relaxed mb-3" style={{ color: 'rgba(240,230,211,0.45)' }}>{gData.tip}</p>}
          {gData.examples && gData.examples.length > 0 && (
            <div className="space-y-1.5 mt-auto">
              {gData.examples.slice(0, 3).map((ex, i) => (
                <div key={i} className="rounded-lg px-3 py-1.5 border" style={{ background: gColor.bg, borderColor: gColor.border }}>
                  <p className="text-xs md:text-base text-white leading-snug" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ex.zh}</p>
                  <p className="text-[11px] md:text-sm leading-snug" style={{ color: gColor.accent, opacity: 0.7 }}>{ex.py}</p>
                  <p className="text-[11px] md:text-sm text-stone-300 leading-snug">{ex.en}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    } else {
      // listening
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          <div className="absolute top-3 left-4">
            <span className="bg-stone-800/70 text-stone-300 text-[9px] md:text-[10px] px-1.5 py-0.5 rounded-full tracking-wider" style={{ fontFamily: "'Cinzel', serif" }}>
              {enrichment.hskLabel}
            </span>
          </div>
          <p className="text-xs md:text-sm mb-4 uppercase tracking-widest" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif", opacity: 0.7 }}>Listen and identify</p>
          <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi, currentVocab.id); }} className="w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center mx-auto transition-all hover:opacity-100 opacity-70" style={{ background: 'rgba(200,160,80,0.1)', color: '#c8a050', border: '1px solid rgba(200,160,80,0.2)' }}>
            <span className="text-lg md:text-xl">🔊</span>
          </button>
          <p className="text-stone-400 text-[10px] mt-3 tracking-wider uppercase">Tap to replay</p>
          <p className="text-stone-500 text-[9px] md:text-[10px] mt-1 tracking-wider">{charCountHint}</p>
        </div>
      );
      backContent = (() => {
        const homophones = ALL_VOCAB.filter(v => v.pinyin === currentVocab.pinyin && srsMap[v.id]?.lastSeen > 0);
        // When there are multiple homophones all are correct — no highlighting.
        // Only highlight when there is exactly one match (unambiguous).
        const highlightTarget = homophones.length === 1;
        return (
          <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
            {frontBadges}
            {/* Pinyin — the "answer" to a listening drill */}
            <p className="text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-medium mb-2" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
            <p className="text-stone-500 text-[10px] uppercase tracking-widest mb-5">
              {homophones.length > 1 ? `${homophones.length} matches — all correct` : 'your vocab'}
            </p>
            {/* All studied homophones */}
            <div className="flex flex-wrap justify-center gap-3 px-4 w-full">
              {homophones.map(v => {
                const isTarget = highlightTarget && v.id === currentVocab.id;
                return (
                  <div key={v.id} className="flex flex-col items-center rounded-xl px-4 py-3" style={{
                    background: isTarget ? 'rgba(94,234,212,0.08)' : 'rgba(120,113,108,0.08)',
                    border: `1px solid ${isTarget ? 'rgba(94,234,212,0.28)' : 'rgba(120,113,108,0.18)'}`,
                    minWidth: '72px'
                  }}>
                    <p className="text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: isTarget ? '#5eead4' : '#f5ede0' }}>{v.hanzi}</p>
                    <p className="text-[11px] md:text-xs leading-snug text-center max-w-[96px]" style={{ color: 'rgba(240,230,211,0.6)' }}>{v.english?.split(/[,;]/)[0]}</p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })();
    }

    return (
      <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
        <style>{`
          .visions-card { perspective: 1200px; }
          .visions-card-inner { transition: transform 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275); transform-style: preserve-3d; position: relative; }
          .visions-card-inner.flipped { transform: rotateY(180deg); }
          .visions-card-front, .visions-card-back { backface-visibility: hidden; position: absolute; width: 100%; height: 100%; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 1rem; }
          .visions-card-back { transform: rotateY(180deg); justify-content: flex-start; }
          .visions-back-scroll { scrollbar-width: none; -ms-overflow-style: none; }
          .visions-back-scroll::-webkit-scrollbar { display: none; }
        `}</style>
        {/* Header with progress */}
        <div className="shrink-0 relative z-10">
          <div className="px-4 md:px-6 lg:px-8 py-2.5 md:py-3">
            <div className="flex items-center gap-3">
              {/* Back button — TOP LEFT */}
              <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
              </button>
              {/* Icon + Title + Counter badge */}
              <div className="flex items-center gap-2.5">
                <span className="text-lg md:text-xl lg:text-2xl">👁️</span>
                <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: 'rgb(167,139,250)' }}>
                  {visionsMode === 'activeRecall' ? 'Active Recall' : visionsMode === 'recognition' ? 'Recognition' : visionsMode === 'cloze' ? 'Sentence Cloze' : visionsMode === 'charMeaning' ? 'Char Meaning' : visionsMode === 'measureWord' ? 'Measure Word' : visionsMode === 'antonym' ? 'Antonym' : visionsMode === 'synonym' ? 'Short ↔ Long' : visionsMode === 'grammar' ? 'Grammar' : visionsMode === 'phonetics' ? 'Phonetics' : visionsMode === 'charDisc' ? 'Spot Difference' : visionsMode === 'radicalQuiz' ? 'Components' : visionsMode === 'context' ? 'In Context' : visionsMode === 'collocation' ? 'Collocation' : visionsMode === 'writing' ? 'Writing' : 'Listening'}
                </span>
                <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(167,139,250,0.12)', color: 'rgba(167,139,250,0.8)' }}>
                  {batchAnswered}/{batchTotal}
                </span>
              </div>
            </div>
          </div>
          {/* Progress bar — full width at bottom edge, 3px, amber/gold */}
          <div className="w-full" style={{ height: '3px', background: 'rgba(120,113,108,0.15)' }}>
            <div className="h-full transition-all duration-500" style={{ width: `${progress * 100}%`, background: '#c8a050' }} />
          </div>
        </div>

        {/* Recovery card interstitial — shown once per struggling episode before the quiz */}
        {visionsRecoveryCard && (() => {
          const rc = visionsRecoveryCard;
          const rcBreakdown = WORD_BREAKDOWN[rc.hanzi] || null;
          const rcSentences = EXAMPLE_SENTENCES[rc.id] || [];
          const rcShortest = rcSentences.length > 0
            ? rcSentences.reduce((a, b) => a.zh.length <= b.zh.length ? a : b)
            : null;
          return (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/95" style={{ animation: 'fadeIn 0.35s ease-out' }}>
              <div className="max-w-sm lg:max-w-md w-full mx-4 rounded-2xl overflow-hidden" style={{ border: '2px solid rgba(251,191,36,0.35)', boxShadow: '0 0 40px rgba(251,191,36,0.12), 0 0 0 1px rgba(251,191,36,0.08)' }}>
                {/* Header */}
                <div className="px-5 py-3 text-center" style={{ background: 'rgba(251,191,36,0.07)' }}>
                  <span className="text-amber-400/70 text-[11px] font-bold tracking-widest uppercase">温习 · Let's revisit</span>
                </div>
                {/* Body */}
                <div className="bg-stone-950 px-6 py-5 text-center space-y-2.5">
                  {/* Big hanzi */}
                  <p className="text-6xl md:text-7xl text-white font-bold leading-none" style={{ fontFamily: "'Noto Serif SC', serif" }}>{rc.hanzi}</p>
                  {/* Pinyin */}
                  <p className="text-xl md:text-2xl text-amber-300/90 font-medium">{rc.pinyin}</p>
                  {/* English */}
                  <p className="text-sm md:text-base text-stone-400">{rc.english}</p>
                  {/* Character breakdown */}
                  {rcBreakdown && rcBreakdown.length > 1 && (
                    <div className="flex justify-center gap-4 flex-wrap pt-1">
                      {rcBreakdown.map((b, i) => (
                        <div key={i} className="text-center">
                          <span className="block text-xl text-stone-300" style={{ fontFamily: "'Noto Serif SC', serif" }}>{b.char}</span>
                          <span className="block text-[11px] text-stone-400 mt-0.5">{b.meaning}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {/* Shortest example sentence */}
                  {rcShortest && (
                    <div className="mt-1 px-3 py-2.5 rounded-lg text-left" style={{ background: 'rgba(251,191,36,0.05)', border: '1px solid rgba(251,191,36,0.1)' }}>
                      <p className="text-sm text-stone-300" style={{ fontFamily: "'Noto Serif SC', serif" }}>{rcShortest.zh}</p>
                      <p className="text-xs text-stone-300 mt-0.5">{rcShortest.py}</p>
                      <p className="text-xs text-stone-300 mt-0.5">{rcShortest.en}</p>
                    </div>
                  )}
                </div>
                {/* Actions */}
                <div className="grid grid-cols-2 border-t border-stone-800/80">
                  <button
                    onClick={handleRecoveryDismiss}
                    className="py-3.5 text-sm font-medium text-stone-300 hover:bg-stone-800/40 transition-colors border-r border-stone-800/80"
                  >
                    再看一遍
                    <span className="block text-[11px] font-normal text-stone-400 mt-0.5">Show me again</span>
                  </button>
                  <button
                    onClick={handleRecoveryDismiss}
                    className="py-3.5 text-sm font-semibold text-amber-400/80 hover:bg-amber-900/20 transition-colors"
                  >
                    我懂了
                    <span className="block text-[11px] font-normal text-stone-400 mt-0.5">I've got it</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ====== SESSION PLAN OVERLAY — roadmap of all drills ====== */}
        {visionsSessionPlan && visionsSmartMix && visionsBatches && (() => {
          const _modeLabels = {
            activeRecall: ['📖', 'Recall'],           recognition: ['👁️', 'Recognition'],
            listening:    ['🎧', 'Listening'],         production:  ['🗣️', 'Pronunciation'],
            measureWord:  ['📏', 'Measure Words'],     antonym:     ['🔄', 'Antonyms'],
            cloze:        ['📝', 'Fill the Gap'],      charMeaning: ['🔤', 'Char Breakdown'],
            grammar:      ['📐', 'Grammar'],           charDisc:    ['🔍', 'Spot Difference'],
            radicalQuiz:  ['⬡', 'Components'],        context:     ['📄', 'In Context'],
            collocation:  ['🎯', 'Collocation'],       phonetics:   ['🎵', 'Phonetics'],
            writing:      ['✍️', 'Writing'],
          };
          const _modeColors = {
            activeRecall: '#e8a030', recognition: '#a78bfa', listening:   '#5eead4',
            writing:      '#4ade80', measureWord:  '#fb923c', antonym:     '#f87171',
            cloze:        '#60a5fa', charMeaning:  '#c084fc', grammar:     '#34d399',
            charDisc:     '#fbbf24', radicalQuiz:  '#d9a94e', context:     '#38bdf8',
            collocation:  '#a3e635', phonetics:    '#f472b6', production:  '#e8a030',
          };

          // Determine which batch is current (next to be played)
          const currentBatchIdx = visionsBatchIndex;
          // Count completed cards per batch
          const completedPerBatch = visionsBatches.map((b, i) => {
            const nextStart = i < visionsBatches.length - 1 ? visionsBatches[i + 1].startIdx : visionsCards.length;
            return Math.max(0, Math.min(visionsIndex, nextStart) - b.startIdx);
          });
          const totalCards = visionsCards.length;
          const totalDone = visionsResults.length;
          const isFirstView = totalDone === 0;

          return (
            <div
              className="absolute inset-0 z-40 overflow-hidden select-none"
              style={{ background: 'linear-gradient(165deg, #1a1028 0%, #0f0a06 40%, #12080a 70%, #1a1028 100%)', animation: 'fadeIn 0.35s ease-out' }}
            >
              {/* Back arrow */}
              <button
                onClick={() => { saveGame(stageNum, srsMap); setVisionsSessionPlan(false); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }}
                className="absolute top-3 left-3 z-20 text-stone-500 hover:text-stone-300 transition-colors p-1"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                  <path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" />
                </svg>
              </button>
              {/* Animated background particles */}
              <div className="absolute inset-0 pointer-events-none overflow-hidden">
                {visionsBatches.map((b, i) => {
                  const col = _modeColors[b.mode] || '#c8a050';
                  return (
                    <div key={i} style={{
                      position: 'absolute',
                      width: `${30 + i * 15}%`, height: `${30 + i * 10}%`,
                      top: `${10 + i * 18}%`, left: `${20 + (i % 2 ? 30 : -10)}%`,
                      background: `radial-gradient(ellipse, ${col}0c 0%, transparent 60%)`,
                      animation: `pulse ${3 + i * 0.7}s ease-in-out infinite alternate`,
                    }} />
                  );
                })}
              </div>

              {/* Scrollable inner wrapper — centers when content fits, scrolls when it doesn't */}
              <div className="absolute inset-0 overflow-y-auto overflow-x-hidden">
                <div className="min-h-full flex flex-col items-center justify-center py-8 px-4">
                  {/* Content column — capped width for desktop */}
                  <div className="relative z-10 w-full max-w-2xl mx-auto flex flex-col items-center">

              {/* Header */}
              <div className="text-center mb-3 md:mb-6">
                <p className="text-[10px] md:text-xs lg:text-sm tracking-[0.3em] uppercase mb-2"
                  style={{ color: '#6a5a4a', fontFamily: "'Cinzel', serif" }}>
                  {isFirstView ? 'Session Plan' : 'Progress'}
                </p>
                <h2 className="font-bold tracking-[0.12em]"
                  style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(22px, 4vw, 48px)', color: '#c8a050',
                    textShadow: '0 0 24px rgba(200,160,80,0.3)' }}>
                  {isFirstView ? 'VISIONS' : `${totalCards > 0 ? Math.round((totalDone / totalCards) * 100) : 0}%`}
                </h2>
                {!isFirstView && (
                  <div className="mt-2 mx-auto rounded-full overflow-hidden" style={{ width: '120px', height: '4px', background: 'rgba(200,160,80,0.1)' }}>
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(totalDone / totalCards) * 100}%`, background: 'linear-gradient(90deg, #c8a050, #e8c060)' }} />
                  </div>
                )}
              </div>

              {/* Drill timeline */}
              <div className="flex flex-col gap-0 w-full max-w-xs md:max-w-sm lg:max-w-md mt-4 mb-4">
                {visionsBatches.map((batch, i) => {
                  const [icon, label] = _modeLabels[batch.mode] || ['✨', batch.mode];
                  const accent = _modeColors[batch.mode] || '#c8a050';
                  const isCurrent = i === currentBatchIdx;
                  const isDone = completedPerBatch[i] >= batch.count;
                  const isPast = i < currentBatchIdx;
                  const isUpcoming = i > currentBatchIdx;

                  return (
                    <div key={i} style={{ animation: `fadeInUp 0.4s ease-out ${0.1 + i * 0.08}s both` }}>
                      {/* Connecting line */}
                      {i > 0 && (
                        <div className="flex justify-center" style={{ height: '12px' }}>
                          <div style={{
                            width: '2px', height: '100%',
                            background: isPast || isCurrent ? `linear-gradient(to bottom, ${_modeColors[visionsBatches[i-1].mode] || '#c8a050'}60, ${accent}60)` : 'rgba(100,80,60,0.15)',
                          }} />
                        </div>
                      )}

                      {/* Drill node */}
                      <div
                        className="flex items-center gap-3 rounded-xl transition-all duration-500"
                        style={{
                          padding: isCurrent ? '10px 14px' : '7px 10px',
                          background: isCurrent ? `${accent}40` : (isPast ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.01)'),
                          border: isCurrent ? `2px solid ${accent}e6` : `1px solid ${isPast ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)'}`,
                          boxShadow: isCurrent ? `0 0 12px ${accent}59, 0 0 24px ${accent}30` : 'none',
                          opacity: isUpcoming ? 0.82 : 1,
                          transform: 'scale(1)',
                        }}
                      >
                        {/* Status icon */}
                        <div className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-lg"
                          style={{
                            background: isDone || isPast ? `${accent}25` : (isCurrent ? `${accent}55` : 'rgba(100,80,60,0.1)'),
                            border: `2px solid ${isDone || isPast ? accent : (isCurrent ? accent : 'rgba(100,80,60,0.15)')}`,
                            boxShadow: isCurrent ? `0 0 14px ${accent}66` : 'none',
                          }}>
                          {isDone || isPast ? (
                            <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                              <path d="M3 8.5L6.5 12L13 4" stroke={accent} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"
                                style={{ animation: isPast ? 'none' : 'drawCheck 0.4s ease-out 0.3s both' }} />
                            </svg>
                          ) : (
                            <span style={{ fontSize: '15px', filter: isCurrent ? `drop-shadow(0 0 8px ${accent}cc)` : 'none' }}>{icon}</span>
                          )}
                        </div>

                        {/* Label + card count */}
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-sm lg:text-base truncate"
                            style={{ color: isDone || isPast ? `${accent}aa` : (isCurrent ? '#f5e8cc' : '#b8a890'),
                              textDecoration: isDone || isPast ? 'line-through' : 'none',
                              textDecorationColor: `${accent}40` }}>
                            {label}
                          </p>
                          <p className="text-[11px] lg:text-sm" style={{ color: isCurrent ? '#c8b89a' : '#8a7a6a' }}>
                            {isDone || isPast ? `${batch.count} cards done` : `${batch.count} card${batch.count !== 1 ? 's' : ''}`}
                          </p>
                        </div>

                        {/* Current indicator pulse */}
                        {isCurrent && !isDone && (
                          <div className="shrink-0 w-2.5 h-2.5 rounded-full"
                            style={{ background: accent, boxShadow: `0 0 8px ${accent}`, animation: 'pulse 1.5s ease-in-out infinite' }} />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Begin / Continue button */}
              <button
                className="w-full max-w-xs md:max-w-sm lg:max-w-md mt-5 py-3.5 rounded-xl font-bold text-sm lg:text-base xl:text-lg tracking-wider uppercase transition-all hover:brightness-110 active:scale-95"
                style={{
                  background: `linear-gradient(135deg, ${_modeColors[visionsBatches[currentBatchIdx]?.mode] || '#c8a050'}35, ${_modeColors[visionsBatches[currentBatchIdx]?.mode] || '#c8a050'}15)`,
                  border: `2px solid ${_modeColors[visionsBatches[currentBatchIdx]?.mode] || '#c8a050'}60`,
                  color: _modeColors[visionsBatches[currentBatchIdx]?.mode] || '#c8a050',
                  boxShadow: `0 0 20px ${_modeColors[visionsBatches[currentBatchIdx]?.mode] || '#c8a050'}20`,
                  fontFamily: "'Cinzel', serif",
                  animation: 'fadeInUp 0.4s ease-out 0.5s both',
                }}
                onClick={() => {
                  const batch = visionsBatches[currentBatchIdx];
                  if (batch) {
                    flushSync(() => {
                      setVisionsDrillIntro({ mode: batch.mode, skill: batch.mode });
                    });
                  }
                  setVisionsSessionPlan(false);
                  visionsCardStartRef.current = Date.now();
                }}
              >
                {isFirstView ? 'Begin Session' : 'Continue'}
              </button>

              {/* Keyframe styles */}
              <style>{`
                @keyframes fadeInUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
                @keyframes drawCheck { from { stroke-dasharray: 20; stroke-dashoffset: 20; } to { stroke-dasharray: 20; stroke-dashoffset: 0; } }
              `}</style>

                  </div>{/* /content column */}
                </div>{/* /min-h-full centering wrapper */}
              </div>{/* /scrollable inner */}
            </div>
          );
        })()}

        {/* ====== NEW WORD INTRO OVERLAY — "input before output": show word in full before first drill ====== */}
        {visionsNewWordIntro && (() => {
          const nw = visionsNewWordIntro;
          const nwSentences = EXAMPLE_SENTENCES[nw.id] || [];
          const nwExample = nwSentences.length > 0
            ? nwSentences.reduce((a, b) => a.zh.length <= b.zh.length ? a : b)
            : null;
          return (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center select-none cursor-pointer"
              style={{
                background: 'linear-gradient(165deg, #0a0e14 0%, #0f0a06 55%, #0d1018 100%)',
                opacity: visionsNewWordIntroFading ? 0 : 1,
                transition: visionsNewWordIntroFading ? 'opacity 0.3s ease-out' : 'none',
                animation: visionsNewWordIntroFading ? undefined : 'fadeIn 0.35s ease-out',
              }}
              onClick={() => {
                if (visionsNewWordIntroFading) return;
                setVisionsNewWordIntroFading(true);
                setTimeout(() => { setVisionsNewWordIntro(null); setVisionsNewWordIntroFading(false); }, 300);
              }}
            >
              <style>{`@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
              {/* Ambient glow */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 55% 45% at 50% 50%, rgba(100,180,255,0.07) 0%, transparent 70%)' }} />
              <div className="relative z-10 flex flex-col items-center gap-3 px-6 max-w-xs md:max-w-sm text-center">
                {/* Badge */}
                <span className="text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full" style={{ color: '#7dd3fc', background: 'rgba(125,211,252,0.08)', border: '1px solid rgba(125,211,252,0.22)' }}>
                  新词 · New Word
                </span>
                {/* Hanzi */}
                <p style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(52px, 14vw, 88px)', color: '#f5e6c8', lineHeight: 1, textShadow: '0 0 40px rgba(245,230,200,0.25)' }}>
                  {nw.hanzi}
                </p>
                {/* Pinyin */}
                <p style={{ fontSize: 'clamp(16px, 4vw, 22px)', color: 'rgba(125,211,252,0.9)', fontWeight: 500 }}>
                  {nw.pinyin}
                </p>
                {/* English */}
                <p style={{ fontSize: 'clamp(13px, 3vw, 17px)', color: 'rgba(220,200,170,0.78)' }}>
                  {nw.english}
                </p>
                {/* Shortest example sentence */}
                {nwExample && (
                  <div className="w-full mt-1 px-3 py-2.5 rounded-lg text-left" style={{ background: 'rgba(125,211,252,0.04)', border: '1px solid rgba(125,211,252,0.12)' }}>
                    <p style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(13px, 3vw, 16px)', color: 'rgba(240,230,210,0.85)' }}>{nwExample.zh}</p>
                    <p style={{ fontSize: 'clamp(10px, 2.2vw, 12px)', color: 'rgba(125,211,252,0.6)', marginTop: '3px' }}>{nwExample.py}</p>
                    <p style={{ fontSize: 'clamp(10px, 2.2vw, 12px)', color: 'rgba(160,140,120,0.65)', marginTop: '1px' }}>{nwExample.en}</p>
                  </div>
                )}
                {/* Tap hint */}
                <p style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(9px, 1.5vw, 11px)', color: 'rgba(125,211,252,0.38)', letterSpacing: '0.25em', marginTop: '4px' }}>TAP TO STUDY</p>
              </div>
            </div>
          );
        })()}

        {/* ====== DRILL INTRO OVERLAY — brief interstitial shown before each drill type ====== */}
        {visionsDrillIntro && (() => {
          const _modeLabels = {
            activeRecall: ['📖', 'Recall'],           recognition: ['👁️', 'Recognition'],
            listening:    ['🎧', 'Listening'],         production:  ['🗣️', 'Pronunciation'],
            measureWord:  ['📏', 'Measure Words'],     antonym:     ['🔄', 'Antonyms'],
            cloze:        ['📝', 'Fill the Gap'],      charMeaning: ['🔤', 'Char Breakdown'],
            grammar:      ['📐', 'Grammar'],           charDisc:    ['🔍', 'Spot Difference'],
            radicalQuiz:  ['⬡', 'Components'],        context:     ['📄', 'In Context'],
            collocation:  ['🎯', 'Collocation'],       phonetics:   ['🎵', 'Phonetics'],
            writing:      ['✍️', 'Writing'],
          };
          const _modeColors = {
            activeRecall: '#e8a030', recognition: '#a78bfa', listening:   '#5eead4',
            writing:      '#4ade80', measureWord:  '#fb923c', antonym:     '#f87171',
            cloze:        '#60a5fa', charMeaning:  '#c084fc', grammar:     '#34d399',
            charDisc:     '#fbbf24', radicalQuiz:  '#d9a94e', context:     '#38bdf8',
            collocation:  '#a3e635', phonetics:    '#f472b6', production:  '#e8a030',
          };
          const _modeInstructions = {
            activeRecall: ['See the translation', 'Recall the Chinese word from memory'],
            recognition:  ['See the Chinese word', 'Choose or confirm the meaning'],
            listening:    ['Hear the pronunciation', 'Identify the word you hear'],
            production:   ['See the Chinese word', 'Say it aloud — pronunciation drill'],
            measureWord:  ['See a noun', 'Pick the correct measure word (量词)'],
            antonym:      ['See a word', 'Find its opposite'],
            cloze:        ['Read a sentence', 'Fill in the missing word'],
            charMeaning:  ['See a character', 'Break it down by component meaning'],
            grammar:      ['See a sentence', 'Identify the grammar pattern'],
            charDisc:     ['See similar characters', 'Spot the one that matches the clue'],
            radicalQuiz:  ['See a radical', 'Identify what it contributes to meaning'],
            context:      ['Read a passage', 'Answer questions about it'],
            collocation:  ['See a word', 'Find its natural partner'],
            phonetics:    ['See pinyin', 'Match it to the right character'],
            writing:      ['See a meaning', 'Write the character from memory'],
          };
          const mode = visionsDrillIntro.mode;
          const [icon, label] = _modeLabels[mode] || ['🃏', mode];
          const color = _modeColors[mode] || '#c8a050';
          const [instruction, benefit] = _modeInstructions[mode] || ['', ''];
          return (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center select-none cursor-pointer"
              style={{
                background: 'linear-gradient(165deg, #12080a 0%, #0f0a06 50%, #1a1028 100%)',
                opacity: visionsDrillIntroFading ? 0 : 1,
                transition: visionsDrillIntroFading ? 'opacity 0.3s ease-out' : 'none',
              }}
              onClick={() => {
                if (visionsDrillIntroFading) return;
                setVisionsDrillIntroFading(true);
                setTimeout(() => { setVisionsDrillIntro(null); setVisionsDrillIntroFading(false); }, 300);
              }}
            >
              <style>{`@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }`}</style>
              {/* Ambient glow */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(ellipse 60% 50% at 50% 50%, ${color}12 0%, transparent 70%)` }} />
              <div className="relative z-10 flex flex-col items-center gap-4 px-8 max-w-xs md:max-w-sm text-center">
                {/* Mode icon */}
                <span style={{ fontSize: 'clamp(40px, 8vw, 64px)', lineHeight: 1 }}>{icon}</span>
                {/* Mode name */}
                <h2 style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(20px, 4vw, 32px)', color, letterSpacing: '0.12em', textShadow: `0 0 24px ${color}50` }}>
                  {label.toUpperCase()}
                </h2>
                {/* Instruction lines */}
                {instruction && (
                  <div className="flex flex-col gap-1.5">
                    <p style={{ fontSize: 'clamp(12px, 2.5vw, 15px)', color: 'rgba(220,200,170,0.85)', lineHeight: 1.4 }}>{instruction}</p>
                    {benefit && <p style={{ fontSize: 'clamp(11px, 2vw, 13px)', color: 'rgba(160,140,110,0.7)', lineHeight: 1.4 }}>{benefit}</p>}
                  </div>
                )}
                {/* Tap hint */}
                <p style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(9px, 1.5vw, 11px)', color: `${color}60`, letterSpacing: '0.25em', marginTop: '8px' }}>TAP TO BEGIN</p>
              </div>
            </div>
          );
        })()}

        {/* Ink-wash background glyph — current card's hanzi at ~8% opacity */}
        {currentVocab?.hanzi && !currentVocab._grammarRule && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(217,169,78,0.055)', lineHeight: 1, userSelect: 'none', transition: 'opacity 0.3s' }}>{currentVocab.hanzi[0]}</span>
          </div>
        )}

        {/* Card area */}
        <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
          <div
            className="visions-card w-full cursor-pointer select-none"
            style={{ height: cardHeight, opacity: (visionsTransitioning || visionsDrillIntro || visionsSessionPlan || visionsNewWordIntro) ? 0 : 1, transition: 'opacity 0.2s ease-out' }}
            onClick={() => { if (!visionsFlipped && !visionsTransitioning) { setVisionsResponseMs(visionsCardStartRef.current > 0 ? Date.now() - visionsCardStartRef.current : null); setVisionsFlipped(true); } }}
          >
            <div className={`visions-card-inner w-full h-full ${visionsFlipped ? 'flipped' : ''}`}>
              {/* Front */}
              <div className="visions-card-front" style={{ background: 'rgba(15,10,6,0.95)', border: '1px solid rgba(217,169,78,0.18)', boxShadow: `0 0 40px rgba(217,169,78,0.06), 0 0 30px ${enrichment.hskColor}10` }}>
                {frontContent}
                {!visionsFlipped && <p className="absolute bottom-4 text-stone-400 text-xs lg:text-sm xl:text-base tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif", fontSize: '10px' }}>Tap to Reveal</p>}
              </div>
              {/* Back */}
              <div className="visions-card-back" style={{ background: 'rgba(15,10,6,0.95)', border: '1px solid rgba(217,169,78,0.18)', boxShadow: `0 0 40px rgba(217,169,78,0.06), 0 0 30px ${enrichment.hskColor}10` }}>
                {backContent}
              </div>
            </div>
          </div>


          {/* Rating buttons — only visible after flip */}
          <div className="w-full mt-2 md:mt-3 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto">
            <RatingButtons options={visionsRatingOptions} onRate={handleVisionsRate} visible={visionsFlipped && !visionsTransitioning} />
          </div>
        </div>

        {/* Mastery unlock animation overlay */}
        {visionsUnlockAnim && (
          <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none" style={{ animation: 'visions-unlock-fade 2.8s ease-out forwards' }}>
            <style>{`
              @keyframes visions-unlock-fade {
                0% { opacity: 0; }
                8% { opacity: 1; }
                70% { opacity: 1; }
                100% { opacity: 0; }
              }
              @keyframes visions-unlock-scale {
                0% { transform: scale(0.3) rotate(-8deg); opacity: 0; }
                15% { transform: scale(1.15) rotate(2deg); opacity: 1; }
                25% { transform: scale(1) rotate(0deg); }
                70% { transform: scale(1) rotate(0deg); opacity: 1; }
                100% { transform: scale(1.1) rotate(0deg); opacity: 0; }
              }
              @keyframes visions-unlock-glow {
                0%, 100% { box-shadow: 0 0 40px rgba(168,85,247,0.3), 0 0 80px rgba(168,85,247,0.1); }
                50% { box-shadow: 0 0 60px rgba(168,85,247,0.5), 0 0 120px rgba(168,85,247,0.2), 0 0 200px rgba(59,130,246,0.1); }
              }
              @keyframes visions-sparkle {
                0% { transform: translate(0,0) scale(0); opacity: 0; }
                20% { opacity: 1; }
                100% { transform: translate(var(--tx), var(--ty)) scale(0); opacity: 0; }
              }
              @keyframes visions-ring {
                0% { transform: scale(0.5); opacity: 0.8; }
                100% { transform: scale(3); opacity: 0; }
              }
              @keyframes visions-stars-rotate {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            `}</style>
            {/* Background dim */}
            <div className="absolute inset-0 bg-black/60" />
            {/* Expanding ring */}
            <div className="absolute rounded-full border-2 border-violet-400/40" style={{ width: 200, height: 200, animation: 'visions-ring 1.5s ease-out forwards' }} />
            <div className="absolute rounded-full border border-amber-400/30" style={{ width: 160, height: 160, animation: 'visions-ring 1.8s ease-out 0.2s forwards' }} />
            {/* Sparkle particles */}
            {[...Array(12)].map((_, i) => {
              const angle = (i / 12) * 360;
              const dist = 80 + Math.random() * 60;
              const tx = Math.cos(angle * Math.PI / 180) * dist;
              const ty = Math.sin(angle * Math.PI / 180) * dist;
              const colors = ['#a78bfa', '#f59e0b', '#34d399', '#60a5fa', '#f472b6', '#fbbf24'];
              return <div key={i} className="absolute rounded-full" style={{
                width: 6 + Math.random() * 6, height: 6 + Math.random() * 6,
                background: colors[i % colors.length],
                '--tx': `${tx}px`, '--ty': `${ty}px`,
                animation: `visions-sparkle ${0.8 + Math.random() * 0.6}s ease-out ${0.1 + i * 0.05}s forwards`,
                opacity: 0,
              }} />;
            })}
            {/* Main card */}
            <div className="relative flex flex-col items-center" style={{ animation: 'visions-unlock-scale 2.8s ease-out forwards' }}>
              <div className="rounded-2xl px-8 py-6 md:px-12 md:py-8 text-center" style={{
                background: 'linear-gradient(135deg, rgba(88,28,135,0.9) 0%, rgba(15,23,42,0.95) 50%, rgba(30,58,138,0.9) 100%)',
                border: '2px solid rgba(168,85,247,0.5)',
                animation: 'visions-unlock-glow 1.5s ease-in-out infinite',
              }}>
                <p className="text-amber-400 text-[10px] md:text-xs font-bold uppercase tracking-[0.2em] mb-2">
                  {visionsUnlockAnim.mastery >= 5 ? '✦ FULLY MASTERED ✦' : visionsUnlockAnim.mastery >= 3 ? '★ LEVEL UP ★' : '⚡ UNLOCKED ⚡'}
                </p>
                <p className="text-white text-4xl md:text-6xl font-bold mb-2" style={{ fontFamily: "'Noto Serif SC', serif", textShadow: '0 0 30px rgba(168,85,247,0.5)' }}>
                  {visionsUnlockAnim.vocab.hanzi}
                </p>
                <p className="text-violet-300 text-base md:text-lg">{visionsUnlockAnim.vocab.pinyin}</p>
                <p className="text-stone-400 text-sm md:text-base">{visionsUnlockAnim.vocab.english}</p>
                <div className="flex gap-1 justify-center mt-3">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full transition-all" style={{
                      background: i < visionsUnlockAnim.mastery ? 'linear-gradient(135deg, #a78bfa, #7c3aed)' : '#374151',
                      boxShadow: i < visionsUnlockAnim.mastery ? '0 0 8px rgba(167,139,250,0.5)' : 'none',
                    }} />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // FORGE SPICE SELECT — Choose difficulty before starting
  // ============================================================
  if (gameState === 'forgeSpiceSelect') {
    const spiceLevels = [
      { level: 1, label: 'Mild',    desc: 'Cloze, tones & listening',        rgb: '74,222,128',  bg: 'from-emerald-950/40 to-stone-950' },
      { level: 2, label: 'Warm',    desc: '+ ordering, translation, spot & transform', rgb: '251,191,36',   bg: 'from-amber-950/40 to-stone-950' },
      { level: 3, label: 'Medium',  desc: 'All 9 drill types',             rgb: '251,146,60',   bg: 'from-orange-950/40 to-stone-950' },
      { level: 4, label: 'Hot',     desc: 'Longer, trickier',              rgb: '239,68,68',    bg: 'from-red-950/40 to-stone-950' },
      { level: 5, label: 'Inferno', desc: 'No mercy',                      rgb: '244,63,94',    bg: 'from-rose-950/40 to-stone-950' },
    ];
    const sel = spiceLevels[forgeSpice - 1];

    return (
      <div className={`w-screen h-[100dvh] flex flex-col bg-gradient-to-b ${sel.bg}`} style={{ paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', transition: 'background 0.4s' }}>
        <div className="flex-1 overflow-y-auto flex flex-col items-center justify-center px-5 py-6">
          <div className="w-full max-w-xs lg:max-w-sm" style={{ animation: 'fadeInUp 0.35s ease-out' }}>

            {/* Anvil icon + title */}
            <div className="text-center mb-6">
              <div className="text-4xl lg:text-5xl mb-2" style={{ filter: `drop-shadow(0 0 20px rgba(${sel.rgb},0.5))` }}>⚒️</div>
              <h2 className="text-2xl font-black tracking-wider" style={{ fontFamily: "'Cinzel', serif", color: `rgb(${sel.rgb})`, textShadow: `0 0 24px rgba(${sel.rgb},0.4)` }}>FORGE</h2>
              <p className="text-stone-300 text-xs mt-1">Select a difficulty level for this session:</p>
              <p className="text-xs italic mt-2" style={{ color: `rgba(${sel.rgb},0.4)` }}>Build sentences with words you already know</p>
            </div>

            {/* Spice selector — 5 pill buttons */}
            <div className="flex gap-1.5 mb-4 px-1">
              {spiceLevels.map(s => {
                const isActive = s.level === forgeSpice;
                const isFilled = s.level <= forgeSpice;
                return (
                  <button
                    key={s.level}
                    onClick={() => setForgeSpice(s.level)}
                    className="flex-1 relative transition-all duration-300 active:scale-90"
                    style={{
                      height: isActive ? '40px' : '32px',
                      marginTop: isActive ? '0px' : '8px',
                      borderRadius: '10px',
                      background: isFilled
                        ? `linear-gradient(180deg, rgba(${s.rgb},${isActive ? 0.9 : 0.45}), rgba(${s.rgb},${isActive ? 0.6 : 0.2}))`
                        : 'rgba(255,255,255,0.04)',
                      boxShadow: isActive
                        ? `0 4px 24px rgba(${s.rgb},0.4), 0 0 0 1px rgba(${s.rgb},0.5), inset 0 1px 0 rgba(255,255,255,0.2)`
                        : isFilled ? `inset 0 1px 0 rgba(255,255,255,0.05)` : 'none',
                      border: isFilled ? 'none' : '1px solid rgba(255,255,255,0.06)',
                    }}
                  >
                    {isActive && (
                      <span className="absolute inset-0 flex items-center justify-center text-xs font-black tracking-wider" style={{ color: '#fff', textShadow: '0 1px 4px rgba(0,0,0,0.4)' }}>{s.level}</span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected level label + description */}
            <div className="text-center mb-8 h-12">
              <p className="text-base font-bold tracking-wide mb-0.5" style={{ color: `rgb(${sel.rgb})`, transition: 'color 0.3s' }}>{sel.label}</p>
              <p className="text-xs text-stone-300">{sel.desc}</p>
            </div>

            {/* Start button */}
            <button
              onClick={() => {
                const exercises = selectSentenceExercises(srsMap, null, 20, forgeSpice);
                if (exercises.length > 0) {
                  setSentenceExercises(exercises);
                  setSentenceIndex(0);
                  setSentenceResults([]);
                  setSentenceForgeMode('standalone');
                  setSentenceAnswer(null);
                  setSentenceFeedback(null);
                  setOrderingPlaced([]);
                  setExtensionStep(0); setExtensionStepFeedback(null); setExtensionHadError(false);
                  setTransformPlaced([]);
                  setForgeCheckpoint(false);
                  forgeExerciseStartRef.current = Date.now();
                  setGameState('sentenceForge');
                }
              }}
              className="w-full py-4 rounded-2xl text-base font-bold tracking-wide transition-all duration-300 active:scale-[0.97]"
              style={{
                background: `linear-gradient(135deg, rgb(${sel.rgb}), rgba(${sel.rgb},0.7))`,
                color: '#fff',
                boxShadow: `0 6px 30px rgba(${sel.rgb},0.35), 0 0 0 1px rgba(${sel.rgb},0.3)`,
                border: 'none',
                textShadow: '0 1px 2px rgba(0,0,0,0.3)',
              }}
            >
              Start Forging
            </button>

            {/* Back link */}
            <button
              onClick={() => setGameState('menu')}
              className="w-full mt-4 py-2 text-xs text-stone-600 hover:text-stone-400 transition-colors"
            >
              ← Back to menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================
  // SENTENCE FORGE — Interactive sentence-building exercises
  // ============================================================
  if (gameState === 'sentenceForge') {
    const exercise = sentenceExercises[sentenceIndex];
    const totalExercises = sentenceExercises.length;
    const isLastExercise = sentenceIndex >= totalExercises - 1;

    // Guard: if exercise is undefined (exhausted array), finish the forge
    if (!exercise) {
      return (
        <div className="w-full h-full flex items-center justify-center" style={{ background: '#0f0a06' }}>
          <button onClick={() => { setGameState('menu'); setSentenceExercises([]); setSentenceIndex(0); }} className="text-amber-400 text-lg font-bold px-6 py-3 rounded-lg border border-amber-700/50 bg-amber-950/30">Return to Menu</button>
        </div>
      );
    }

    // Fixed amber accent — production drills use a neutral warm theme (no spice branding)
    const spiceRgb = '200,140,50';

    // ── Track grammar patterns from exercise tokens ──
    const trackGrammar = (ex, correct) => {
      if (!ex?.tokens) return;
      const updates = {};
      for (const t of ex.tokens) {
        if ((t.type === 'particle' && PARTICLE_GRAMMAR[t.hanzi]) || (t.type === 'preposition' && PREPOSITION_GRAMMAR[t.hanzi])) {
          const key = t.hanzi;
          const prev = grammarMap[key] || { hits: 0, misses: 0, lastSeen: 0, streak: 0 };
          updates[key] = {
            hits: prev.hits + (correct ? 1 : 0),
            misses: prev.misses + (correct ? 0 : 1),
            lastSeen: Date.now(),
            streak: correct ? prev.streak + 1 : 0,
          };
        }
      }
      if (Object.keys(updates).length > 0) {
        setGrammarMap(prev => ({ ...prev, ...updates }));
      }
    };

    // ── Skip / proceed to next stage ──
    const finishSentenceForge = () => {
      setSentenceExercises([]);
      setSentenceIndex(0);
      setSentenceResults([]);
      setSentenceForgeMode(null);
      setSentenceAnswer(null);
      setSentenceFeedback(null);
      setOrderingPlaced([]);
      setExtensionStep(0);
      setExtensionStepFeedback(null);
      setExtensionHadError(false);
      setTransformPlaced([]);
      setForgeCheckpoint(false);
      setGameState('menu');
    };

    // ── Handle cloze answer selection ──
    const handleClozeSelect = (option, idx) => {
      if (sentenceFeedback) return; // already answered
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      setSentenceAnswer(idx);
      const correct = option.correct;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      trackGrammar(exercise, correct);
      // Update SRS mastery for the exercised word → production skill (cloze = produce the right word in context)
      if (exercise.sourceWord) {
        const newMap = { ...srsMap };
        newMap[exercise.sourceWord] = updateSrsSkill(newMap[exercise.sourceWord], 'production', correct ? 4 : 1, { isContext: true, responseTimeMs, confusedWithId: (!correct && option.id) ? option.id : undefined });
        setSrsMap(newMap);
      }
    };

    // ── Handle ordering tile tap (place/unplace) ──
    const handleOrderingPlace = (shuffledIdx) => {
      if (sentenceFeedback) return;
      setOrderingPlaced(prev => [...prev, shuffledIdx]);
    };
    const handleOrderingUnplace = (placedIdx) => {
      if (sentenceFeedback) return;
      setOrderingPlaced(prev => prev.filter((_, i) => i !== placedIdx));
    };

    // ── Check ordering answer (auto-triggered when all placed) ──
    const checkOrdering = (placed) => {
      if (!exercise || exercise.type !== 'ordering') return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correctOrder = exercise.tokens.map(t => t.hanzi).join('');
      const playerOrder = placed.map(si => exercise.tokens[exercise.shuffledIndices[si]].hanzi).join('');
      const correct = playerOrder === correctOrder;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      trackGrammar(exercise, correct);
      // Update SRS mastery → production skill (ordering = arrange hanzi in correct order)
      if (exercise.sourceWord) {
        const newMap = { ...srsMap };
        newMap[exercise.sourceWord] = updateSrsSkill(newMap[exercise.sourceWord], 'production', correct ? 4 : 1, { isContext: true, responseTimeMs });
        setSrsMap(newMap);
      }
    };

    // ── Handle listening exercise selection ──
    const handleListeningSelect = (option) => {
      if (sentenceFeedback) return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correct = option.correct;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      trackGrammar(exercise, correct);
      // Update SRS mastery → listening skill (audio → pick matching word); shared across same-pinyin siblings
      if (exercise.sourceWord) {
        const newMap = updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'listening', correct ? 4 : 1, { isContext: true, responseTimeMs, confusedWithId: (!correct && option.id) ? option.id : undefined }, ALL_VOCAB, HANZI_TO_IDS);
        setSrsMap(newMap);
      }
    };

    // ── Handle tone pick selection ──
    const handleTonePickSelect = (idx) => {
      if (sentenceFeedback) return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correct = idx === exercise.correctIdx;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      if (exercise.sourceWord) {
        setSrsMap(updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'recognition', correct ? 4 : 1, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
      }
    };

    // ── Handle translation pick selection ──
    const handleTranslationPickSelect = (idx) => {
      if (sentenceFeedback) return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correct = idx === exercise.correctIdx;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      if (exercise.sourceWord) {
        setSrsMap(updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'recognition', correct ? 4 : 1, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
      }
    };

    // ── Handle meaning-in-context selection ──
    const handleMeaningInContextSelect = (idx) => {
      if (sentenceFeedback) return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correct = idx === exercise.correctIdx;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      if (exercise.sourceWord) {
        setSrsMap(updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'recognition', correct ? 4 : 1, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
      }
    };

    // ── Handle extension exercise: user taps an insertion gap ──
    const handleExtensionInsert = (insertPosition) => {
      if (sentenceFeedback) return; // exercise already done
      if (extensionStepFeedback) return; // mid-step animation
      const step = exercise.steps[extensionStep];
      const correct = insertPosition === step.correctPosition;

      setExtensionStepFeedback(correct ? 'correct' : 'wrong');
      if (!correct) setExtensionHadError(true);
      playSound(correct ? 'collect' : 'damage');

      // After brief delay, advance or finish
      setTimeout(() => {
        setExtensionStepFeedback(null);
        if (extensionStep + 1 >= exercise.steps.length) {
          // All steps done — set overall feedback
          const overallCorrect = correct && !extensionHadError;
          setSentenceFeedback(overallCorrect ? 'correct' : 'wrong');
          playSound(overallCorrect ? 'collect' : 'damage');
          setSentenceStats(prev => ({
            attempted: prev.attempted + 1,
            correct: prev.correct + (overallCorrect ? 1 : 0),
            streak: overallCorrect ? prev.streak + 1 : 0,
          }));
          setSentenceResults(prev => [...prev, { correct: overallCorrect, exercise }]);
          if (overallCorrect) setForgeFlyUp(Date.now());
          trackGrammar(exercise, overallCorrect);
          if (exercise.sourceWord) {
            setSrsMap(updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'recognition', overallCorrect ? 4 : 1, { isContext: true }, ALL_VOCAB, HANZI_TO_IDS));
          }
        } else {
          setExtensionStep(prev => prev + 1);
        }
      }, correct ? 600 : 1000);
    };

    // ── Handle transform tile placement (separate from ordering) ──
    const handleTransformPlace = (shuffledIdx) => {
      if (sentenceFeedback) return;
      setTransformPlaced(prev => [...prev, shuffledIdx]);
    };
    const handleTransformUnplace = (placedIdx) => {
      if (sentenceFeedback) return;
      setTransformPlaced(prev => prev.filter((_, i) => i !== placedIdx));
    };

    // ── Check transform answer (auto-triggered when all placed) ──
    const checkTransform = (placed) => {
      if (!exercise || exercise.type !== 'transform') return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correctOrder = exercise.targetTokens.map(t => t.hanzi).join('');
      const playerOrder = placed.map(si => exercise.targetTokens[exercise.shuffledTargetIndices[si]].hanzi).join('');
      const correct = playerOrder === correctOrder;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      trackGrammar(exercise, correct);
      if (exercise.sourceWord) {
        setSrsMap(updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'recognition', correct ? 4 : 1, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
      }
    };

    // ── Hanzi pick handler ──
    const handleHanziPickSelect = (idx) => {
      if (sentenceFeedback) return;
      const responseTimeMs = forgeExerciseStartRef.current > 0 ? Date.now() - forgeExerciseStartRef.current : undefined;
      const correct = idx === exercise.correctIdx;
      setSentenceFeedback(correct ? 'correct' : 'wrong');
      playSound(correct ? 'collect' : 'damage');
      setSentenceStats(prev => ({
        attempted: prev.attempted + 1,
        correct: prev.correct + (correct ? 1 : 0),
        streak: correct ? prev.streak + 1 : 0,
      }));
      setSentenceResults(prev => [...prev, { correct, exercise }]);
      if (correct) setForgeFlyUp(Date.now());
      if (exercise.sourceWord) {
        setSrsMap(updateSrsSkillWithSiblings({ ...srsMap }, exercise.sourceWord, 'recognition', correct ? 4 : 1, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
      }
    };

    // ── Advance to next exercise ──
    const handleNextExercise = () => {
      // Save sentenceStats periodically
      try {
        const existing = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
        existing.sentenceStats = sentenceStats;
        localStorage.setItem(SAVE_KEY, JSON.stringify(existing));
      } catch (e) {}

      // Checkpoint every 20 exercises (standalone mode only)
      if (sentenceForgeMode === 'standalone' && (sentenceIndex + 1) % 20 === 0) {
        saveGame(stageNum, srsMap); // persist SRS updates so checkpoint progress survives app close
        setForgeCheckpoint(true);
        return;
      }

      if (isLastExercise) {
        // Generate more exercises for infinite mode (standalone)
        if (sentenceForgeMode === 'standalone') {
          const moreExercises = selectSentenceExercises(srsMap, null, 20, forgeSpice);
          if (moreExercises.length > 0) {
            setSentenceExercises(prev => [...prev, ...moreExercises]);
            setSentenceIndex(prev => prev + 1);
            setSentenceAnswer(null);
            setSentenceFeedback(null);
            setOrderingPlaced([]);
            setExtensionStep(0); setExtensionStepFeedback(null); setExtensionHadError(false);
            setTransformPlaced([]);
            forgeExerciseStartRef.current = Date.now();
            return;
          }
        }
        finishSentenceForge();
      } else {
        setSentenceIndex(prev => prev + 1);
        setSentenceAnswer(null);
        setSentenceFeedback(null);
        setOrderingPlaced([]);
        setExtensionStep(0); setExtensionStepFeedback(null); setExtensionHadError(false);
        setTransformPlaced([]);
        forgeExerciseStartRef.current = Date.now();
      }
    };

    // ── Continue from checkpoint ──
    const handleForgeCheckpointContinue = () => {
      // Generate next batch
      const moreExercises = selectSentenceExercises(srsMap, null, 20, forgeSpice);
      if (moreExercises.length > 0) {
        setSentenceExercises(prev => [...prev, ...moreExercises]);
      }
      setForgeCheckpoint(false);
      setSentenceIndex(prev => prev + 1);
      setSentenceAnswer(null);
      setSentenceFeedback(null);
      setOrderingPlaced([]);
      setExtensionStep(0); setExtensionStepFeedback(null); setExtensionHadError(false);
      setTransformPlaced([]);
      forgeExerciseStartRef.current = Date.now();
    };

    // Grammar hint for wrong answers (not applicable to listening exercises which have no tokens)
    const grammarHint = (sentenceFeedback === 'wrong' && exercise?.tokens) ? getGrammarHint(exercise.tokens) : null;

    // Auto-play audio for listening exercises
    if (exercise?.type === 'listening' && sentenceIndex !== listeningPlayedRef.current && !sentenceFeedback) {
      listeningPlayedRef.current = sentenceIndex;
      const wordToSpeak = exercise.audioWord;
      setTimeout(() => { if (gameState === 'sentenceForge') speakChinese(wordToSpeak); }, 400);
    }

    const darkRgb = '38,24,8';

    // Shared next-button renderer
    const nextBtn = (
      <button
        onClick={handleNextExercise}
        className="px-10 lg:px-14 py-3.5 lg:py-4 text-white font-bold rounded-2xl text-base lg:text-lg transition-all active:scale-[0.97]"
        style={{ background: `linear-gradient(135deg, rgb(${spiceRgb}), rgba(${spiceRgb},0.6))`, boxShadow: `0 6px 24px rgba(${spiceRgb},0.35), inset 0 1px 0 rgba(255,255,255,0.15)` }}
      >
        Next →
      </button>
    );

    // Shared grammar hint renderer
    const hintCard = grammarHint && (
      <div className="rounded-2xl px-4 lg:px-5 py-3 text-left max-w-sm lg:max-w-md mx-auto mb-4" style={{ background: `rgba(${spiceRgb},0.08)`, border: `1px solid rgba(${spiceRgb},0.2)`, boxShadow: `0 2px 12px rgba(${spiceRgb},0.08)` }}>
        <div className="text-xs lg:text-sm font-bold mb-1" style={{ color: `rgb(${spiceRgb})` }}>💡 {grammarHint.word || 'Grammar'}</div>
        <div className="text-stone-300 text-xs lg:text-sm mb-0.5">{grammarHint.pattern}</div>
        <div className="text-stone-500 text-xs lg:text-sm">{grammarHint.tip}</div>
      </div>
    );

    return (
      <div className="w-screen h-[100dvh] flex flex-col overflow-hidden" style={{
        background: `radial-gradient(ellipse at 50% 0%, rgba(${spiceRgb},0.15) 0%, rgba(${darkRgb},0.6) 40%, #0a0a0a 70%)`,
        paddingTop: 'env(safe-area-inset-top, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', animation: 'screenFadeIn 0.5s ease-out',
      }}>

        {/* Header */}
        <div className="relative z-10 px-4 md:px-6 lg:px-8 pt-3 pb-2 shrink-0 flex items-center gap-3">
          {/* Back button — TOP LEFT */}
          <button onClick={finishSentenceForge} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
          </button>
          {/* Title + Progress */}
          <div className="flex items-center gap-2.5 flex-1">
            <span className="text-sm md:text-base lg:text-lg font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: `rgb(${spiceRgb})` }}>说 Production</span>
            <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: `rgba(${spiceRgb},0.12)`, color: `rgba(${spiceRgb},0.8)` }}>
              {sentenceForgeMode === 'standalone' ? `${(sentenceIndex % 20) + 1}/20` : `${sentenceIndex + 1}/${totalExercises}`}
            </span>
          </div>
        </div>

        {/* Progress bar — refined thin line with glow */}
        <div className="relative z-10 px-4 md:px-6 lg:px-8 pb-3">
          <div className="h-0.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)' }}>
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${(((sentenceForgeMode === 'standalone' ? sentenceIndex % 20 : sentenceIndex) + (sentenceFeedback ? 1 : 0)) / (sentenceForgeMode === 'standalone' ? 20 : totalExercises)) * 100}%`,
                background: `linear-gradient(90deg, rgba(${spiceRgb},0.6), rgb(${spiceRgb}))`,
                boxShadow: `0 0 6px rgba(${spiceRgb},0.7), 0 0 12px rgba(${spiceRgb},0.3)`,
              }}
            />
          </div>
        </div>

        {/* Exercise content */}
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-5 md:px-8 lg:px-12 overflow-y-auto" style={{ animation: sentenceFeedback === 'wrong' ? 'forgeShakeWrong 0.4s ease-out' : undefined }}>

          {/* ===== CHECKPOINT ===== */}
          {forgeCheckpoint && (() => {
            const correctCount = sentenceResults.filter(r => r.correct).length;
            const wrongCount = sentenceResults.filter(r => !r.correct).length;
            const accuracy = sentenceResults.length > 0 ? Math.round((correctCount / sentenceResults.length) * 100) : 0;
            const drillIcons = { cloze: '📝', ordering: '🔀', listening: '🔊', tonePick: '🎵', translationPick: '🌐', meaningInContext: '💡', extension: '🧩', transform: '🔄', hanziPick: '👁️' };
            return (
            <div className="w-full max-w-md lg:max-w-xl flex flex-col" style={{ animation: 'fadeInUp 0.4s ease-out', maxHeight: '85vh' }}>
              {/* Header */}
              <div className="text-center shrink-0">
                <h3 className="text-2xl font-black mb-1 tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: `rgb(${spiceRgb})` }}>Checkpoint</h3>
                <p className="text-stone-300 text-sm mb-4">{sentenceIndex + 1} exercises completed</p>
              </div>

              {/* Stats bar */}
              <div className="rounded-2xl px-4 py-3 mb-4 shrink-0" style={{
                background: `linear-gradient(135deg, rgba(${spiceRgb},0.1), rgba(${spiceRgb},0.04))`,
                border: `1px solid rgba(${spiceRgb},0.2)`,
              }}>
                <div className="flex items-center justify-around text-center">
                  <div>
                    <div className="text-2xl font-black" style={{ color: `rgb(${spiceRgb})`, textShadow: `0 0 16px rgba(${spiceRgb},0.3)` }}>{accuracy}%</div>
                    <div className="text-[10px] mt-0.5 font-medium" style={{ color: `rgba(${spiceRgb},0.5)` }}>Accuracy</div>
                  </div>
                  <div className="w-px h-10" style={{ background: `rgba(${spiceRgb},0.15)` }} />
                  <div>
                    <div className="text-2xl font-black text-emerald-400" style={{ textShadow: '0 0 16px rgba(52,211,153,0.3)' }}>{correctCount}</div>
                    <div className="text-[10px] text-emerald-400/60 mt-0.5 font-medium">Correct</div>
                  </div>
                  <div className="w-px h-10" style={{ background: `rgba(${spiceRgb},0.15)` }} />
                  <div>
                    <div className="text-2xl font-black text-red-400" style={{ textShadow: '0 0 16px rgba(248,113,113,0.3)' }}>{wrongCount}</div>
                    <div className="text-[10px] text-red-400/60 mt-0.5 font-medium">Wrong</div>
                  </div>
                  <div className="w-px h-10" style={{ background: `rgba(${spiceRgb},0.15)` }} />
                  <div>
                    <div className="text-2xl font-black" style={{ color: `rgb(${spiceRgb})`, textShadow: `0 0 16px rgba(${spiceRgb},0.3)` }}>{sentenceStats.streak > 0 ? sentenceStats.streak : '0'}</div>
                    <div className="text-[10px] mt-0.5 font-medium" style={{ color: `rgba(${spiceRgb},0.5)` }}>{sentenceStats.streak > 0 ? 'Streak' : 'Streak'}</div>
                  </div>
                </div>
              </div>

              {/* Per-exercise list */}
              <div className="flex-1 overflow-y-auto mb-4 rounded-2xl" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none', maxHeight: '40vh' }}>
                <div className="space-y-1.5">
                  {sentenceResults.map((r, ri) => {
                    const v = VOCAB_BY_ID[r.exercise?.sourceWord];
                    return (
                      <div
                        key={ri}
                        className="flex items-center gap-2.5 rounded-lg px-3 py-1.5"
                        style={{
                          background: r.correct ? 'rgba(52,211,153,0.06)' : 'rgba(248,113,113,0.06)',
                          border: `1px solid ${r.correct ? 'rgba(52,211,153,0.12)' : 'rgba(248,113,113,0.12)'}`,
                          animation: `fadeInUp 0.3s ease-out ${ri * 0.03}s both`,
                        }}
                      >
                        <span className="text-[10px] shrink-0">{drillIcons[r.exercise?.type] || '🧠'}</span>
                        <div className="flex-1 min-w-0">
                          {v ? (
                            <>
                              <span className="text-xs text-amber-300 font-medium">{v.hanzi}</span>
                              <span className="text-[10px] text-stone-500 ml-1.5">{v.pinyin}</span>
                            </>
                          ) : (
                            <span className="text-xs text-stone-400">{r.exercise?.type || 'exercise'}</span>
                          )}
                        </div>
                        <span className="text-[10px] text-stone-600 shrink-0">{r.exercise?.type === 'cloze' ? 'Fill' : r.exercise?.type === 'ordering' ? 'Order' : r.exercise?.type === 'listening' ? 'Listen' : r.exercise?.type === 'tonePick' ? 'Tones' : r.exercise?.type === 'translationPick' ? 'Translate' : r.exercise?.type === 'meaningInContext' ? 'Meaning' : r.exercise?.type === 'extension' ? 'Build' : r.exercise?.type === 'transform' ? 'Transform' : r.exercise?.type === 'hanziPick' ? 'Spot' : ''}</span>
                        <span className={`shrink-0 text-xs font-bold ${r.correct ? 'text-emerald-400' : 'text-red-400'}`}>{r.correct ? '✓' : '✗'}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action buttons */}
              <div className="flex flex-col gap-3 shrink-0">
                <button onClick={handleForgeCheckpointContinue} className="w-full py-4 text-white font-bold rounded-2xl text-base transition-all active:scale-[0.97]" style={{ background: `linear-gradient(135deg, rgb(${spiceRgb}), rgba(${spiceRgb},0.6))`, boxShadow: `0 6px 24px rgba(${spiceRgb},0.35), inset 0 1px 0 rgba(255,255,255,0.15)` }}>
                  Continue →
                </button>
                <button onClick={finishSentenceForge} className="w-full py-3 rounded-2xl text-sm transition-all" style={{ color: 'rgba(255,255,255,0.4)', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
                  Take a break
                </button>
              </div>
            </div>
            );
          })()}

          {/* ===== CLOZE ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'cloze' && (
            <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
              <div className="text-center mb-8 md:mb-6">
                {/* Exercise type label */}
                <div className="text-[10px] lg:text-xs font-bold tracking-widest uppercase mb-4" style={{ color: `rgba(${spiceRgb},0.5)` }}>Fill in the blank</div>
                <div className="text-2xl md:text-3xl lg:text-4xl font-bold text-white mb-3 leading-relaxed" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif" }}>
                  {exercise.tokens.map((t, i) => (
                    <span key={i}>
                      {i === exercise.blankIndex ? (
                        <span className="inline-block min-w-[2em] mx-0.5 pb-0.5" style={{
                          color: sentenceFeedback === 'correct' ? '#34d399' : sentenceFeedback === 'wrong' ? '#f87171' : `rgb(${spiceRgb})`,
                          borderBottom: `2px solid ${sentenceFeedback === 'correct' ? 'rgba(52,211,153,0.5)' : sentenceFeedback === 'wrong' ? 'rgba(248,113,113,0.5)' : `rgba(${spiceRgb},0.5)`}`,
                          textShadow: sentenceFeedback ? 'none' : `0 0 16px rgba(${spiceRgb},0.3)`,
                        }}>
                          {sentenceFeedback ? exercise.answer : '____'}
                        </span>
                      ) : (
                        <span className="text-stone-200">{t.hanzi}</span>
                      )}
                    </span>
                  ))}
                  <span className="text-stone-500">{exercise.sentence.zh.match(/[。？！]$/)?.[0] || ''}</span>
                </div>
                <div className="text-stone-300 text-sm md:text-base lg:text-lg mb-1.5">
                  {exercise.tokens.map((t, i) => (
                    <span key={i}>
                      {i === exercise.blankIndex ? (
                        <span style={{ color: sentenceFeedback ? `rgb(${spiceRgb})` : `rgba(${spiceRgb},0.4)` }}>
                          {sentenceFeedback ? exercise.tokens[exercise.blankIndex].pinyin : '____'}
                        </span>
                      ) : <span>{t.pinyin}</span>}
                      {i < exercise.tokens.length - 1 ? ' ' : ''}
                    </span>
                  ))}
                </div>
                <div className="text-stone-200 text-sm md:text-base lg:text-lg italic">"{exercise.sentence.en}"</div>
              </div>

              {!sentenceFeedback && (
                <div className="flex flex-wrap justify-center gap-2 md:gap-4 lg:gap-5">
                  {exercise.options.map((opt, i) => (
                    <button
                      key={i}
                      onClick={() => handleClozeSelect(opt, i)}
                      className="rounded-2xl px-3 md:px-7 lg:px-8 py-2 md:py-4 lg:py-5 text-center active:scale-95 transition-all min-w-[64px] md:min-w-[96px] lg:min-w-[110px]"
                      style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)`, boxShadow: `0 2px 8px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.04)` }}
                      onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.5)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; e.currentTarget.style.boxShadow = `0 4px 16px rgba(${spiceRgb},0.15), inset 0 1px 0 rgba(255,255,255,0.04)`; }}
                      onPointerLeave={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.15)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.06)`; e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.04)'; }}
                    >
                      <div className="text-base md:text-2xl lg:text-3xl font-bold text-white" style={{ fontFamily: "'Noto Serif SC', serif" }}>{opt.hanzi}</div>
                      <div className="text-[10px] md:text-sm lg:text-base mt-0.5" style={{ color: `rgba(${spiceRgb},0.6)` }}>{opt.pinyin}</div>
                    </button>
                  ))}
                </div>
              )}

              {sentenceFeedback && (
                <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                  {sentenceFeedback === 'correct' ? (
                    <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                  ) : (
                    <div className="mb-4">
                      <div className="text-red-400 text-base font-bold mb-3">✗ The answer was: <span className="text-lg" style={{ fontFamily: "'Noto Serif SC', serif", color: `rgb(${spiceRgb})` }}>{exercise.answer}</span></div>
                      {hintCard}
                    </div>
                  )}
                  {nextBtn}
                </div>
              )}
            </div>
          )}

          {/* ===== ORDERING ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'ordering' && (() => {
            const placedSet = new Set(orderingPlaced);
            const available = exercise.shuffledIndices.map((_, i) => i).filter(i => !placedSet.has(i));
            const allPlaced = orderingPlaced.length === exercise.tokens.length;

            if (allPlaced && !sentenceFeedback) {
              setTimeout(() => checkOrdering(orderingPlaced), 150);
            }

            const correctTokens = exercise.tokens;

            return (
              <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                <div className="text-center mb-6">
                  <div className="text-[10px] font-bold tracking-widest uppercase mb-3" style={{ color: `rgba(${spiceRgb},0.5)` }}>Arrange the words</div>
                  <div className="text-white text-xl md:text-2xl font-bold leading-snug">"{exercise.sentence.en}"</div>
                </div>

                {/* Answer row */}
                <div className="mb-5">
                  <div className="min-h-[60px] flex flex-wrap gap-2 items-center px-3 py-3 rounded-2xl" style={{
                    background: sentenceFeedback === 'correct' ? 'rgba(52,211,153,0.06)' : sentenceFeedback === 'wrong' ? 'rgba(248,113,113,0.06)' : `rgba(${spiceRgb},0.04)`,
                    border: sentenceFeedback === 'correct' ? '1px solid rgba(52,211,153,0.25)' : sentenceFeedback === 'wrong' ? '1px solid rgba(248,113,113,0.25)' : `1px solid rgba(${spiceRgb},0.12)`,
                    boxShadow: `inset 0 2px 8px rgba(0,0,0,0.15)`,
                  }}>
                    {orderingPlaced.map((shuffledIdx, placedIdx) => {
                      const tokenIdx = exercise.shuffledIndices[shuffledIdx];
                      const token = exercise.tokens[tokenIdx];
                      return (
                        <button
                          key={placedIdx}
                          onClick={() => handleOrderingUnplace(placedIdx)}
                          className={`${sentenceFeedback ? 'cursor-default' : 'active:scale-95 cursor-pointer'} rounded-xl px-3.5 py-2 text-center transition-all`}
                          style={{
                            background: sentenceFeedback === 'correct' ? 'rgba(52,211,153,0.15)' : sentenceFeedback === 'wrong' ? 'rgba(248,113,113,0.12)' : 'rgba(120,53,15,0.3)',
                            border: sentenceFeedback === 'correct' ? '1px solid rgba(52,211,153,0.3)' : sentenceFeedback === 'wrong' ? '1px solid rgba(248,113,113,0.25)' : '1px solid rgba(180,83,9,0.35)',
                            boxShadow: `0 2px 8px rgba(0,0,0,0.3), inset 0 1px 0 rgba(217,169,78,0.06)`,
                          }}
                        >
                          <div className="text-lg md:text-xl font-bold text-white" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif" }}>{token.hanzi}</div>
                          <div className="text-xs text-stone-200">{token.pinyin}</div>
                        </button>
                      );
                    })}
                    {!allPlaced && Array.from({ length: exercise.tokens.length - orderingPlaced.length }).map((_, i) => (
                      <div key={`empty-${i}`} className="rounded-xl px-3.5 py-2 min-w-[44px]" style={{ border: `1px dashed rgba(${spiceRgb},0.15)` }}>
                        <div className="text-lg text-transparent">占</div>
                        <div className="text-xs text-transparent">zhàn</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Available tiles */}
                {!sentenceFeedback && available.length > 0 && (
                  <div className="mb-5">
                    <div className="flex flex-wrap gap-2.5 justify-center">
                      {available.map(shuffledIdx => {
                        const tokenIdx = exercise.shuffledIndices[shuffledIdx];
                        const token = exercise.tokens[tokenIdx];
                        return (
                          <button
                            key={shuffledIdx}
                            onClick={() => handleOrderingPlace(shuffledIdx)}
                            className="rounded-xl px-4 py-2.5 text-center active:scale-95 transition-all"
                            style={{ background: 'rgba(40,20,5,0.8)', border: '1px solid rgba(180,83,9,0.3)', boxShadow: '0 2px 10px rgba(0,0,0,0.35), inset 0 1px 0 rgba(217,169,78,0.07)' }}
                            onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.6)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; e.currentTarget.style.boxShadow = `0 4px 14px rgba(${spiceRgb},0.15), inset 0 1px 0 rgba(217,169,78,0.1)`; }}
                            onPointerLeave={e => { e.currentTarget.style.borderColor = 'rgba(180,83,9,0.3)'; e.currentTarget.style.background = 'rgba(40,20,5,0.8)'; e.currentTarget.style.boxShadow = '0 2px 10px rgba(0,0,0,0.35), inset 0 1px 0 rgba(217,169,78,0.07)'; }}
                          >
                            <div className="text-lg md:text-xl font-bold text-white" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif" }}>{token.hanzi}</div>
                            <div className="text-xs" style={{ color: `rgba(${spiceRgb},0.6)` }}>{token.pinyin}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {sentenceFeedback && (
                  <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                    {sentenceFeedback === 'correct' ? (
                      <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                    ) : (
                      <div className="mb-4">
                        <div className="text-red-400 text-base font-bold mb-3">✗ Correct order:</div>
                        <div className="flex flex-wrap gap-1.5 justify-center mb-2">
                          {correctTokens.map((t, i) => (
                            <span key={i} className="text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif", color: `rgb(${spiceRgb})`, textShadow: `0 0 12px rgba(${spiceRgb},0.3)` }}>{t.hanzi}</span>
                          ))}
                        </div>
                        <div className="text-stone-300 text-xs mb-2">{exercise.sentence.py}</div>
                        {hintCard}
                      </div>
                    )}
                    {nextBtn}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ===== LISTENING ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'listening' && (
            <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
              <div className="text-center mb-8">
                <div className="text-[10px] font-bold tracking-widest uppercase mb-5" style={{ color: `rgba(${spiceRgb},0.5)` }}>Listen &amp; choose</div>
                <button
                  onClick={() => speakChinese(exercise.audioWord)}
                  className="w-24 h-24 mx-auto rounded-full flex items-center justify-center transition-all active:scale-95"
                  style={{
                    background: `radial-gradient(circle, rgba(${spiceRgb},0.2) 0%, rgba(${spiceRgb},0.06) 70%)`,
                    border: `2px solid rgba(${spiceRgb},0.35)`,
                    boxShadow: `0 0 32px rgba(${spiceRgb},0.2), 0 0 64px rgba(${spiceRgb},0.08)`,
                  }}
                >
                  <span className="text-4xl" style={{ filter: `drop-shadow(0 0 8px rgba(${spiceRgb},0.5))` }}>🔊</span>
                </button>
                <div className="text-xs mt-3" style={{ color: `rgba(${spiceRgb},0.4)` }}>Tap to replay</div>
              </div>

              {!sentenceFeedback ? (
                <div className="grid grid-cols-2 gap-3 px-4">
                  {exercise.options.map((opt, i) => (
                    <button
                      key={i}
                      onClick={() => handleListeningSelect(opt)}
                      className="rounded-2xl py-4 px-3 text-center active:scale-95 transition-all"
                      style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)`, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                      onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.5)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; }}
                      onPointerLeave={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.15)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.06)`; }}
                    >
                      <div className="text-base font-medium text-white leading-snug">{opt.english}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                  <div className="text-3xl font-bold text-white mb-1" style={{ fontFamily: "'Noto Serif SC', serif", textShadow: `0 0 16px rgba(${spiceRgb},0.3)` }}>{exercise.answer}</div>
                  <div className="text-sm mb-3" style={{ color: `rgba(${spiceRgb},0.7)` }}>
                    {exercise.options.find(o => o.correct)?.pinyin} — {exercise.options.find(o => o.correct)?.english}
                  </div>
                  {sentenceFeedback === 'correct' ? (
                    <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                  ) : (
                    <div className="text-red-400 text-base font-bold mb-5">The answer was: <span style={{ color: `rgb(${spiceRgb})` }}>{exercise.answer}</span></div>
                  )}
                  {nextBtn}
                </div>
              )}
            </div>
          )}

          {/* ===== TONE PICK ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'tonePick' && (
            <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
              <div className="text-center mb-8 md:mb-6">
                <div className="text-[10px] font-bold tracking-widest uppercase mb-4" style={{ color: `rgba(${spiceRgb},0.5)` }}>Pick the correct tones</div>
                <div className="text-4xl md:text-5xl font-bold text-white mb-2" style={{ fontFamily: "'Noto Serif SC', serif", textShadow: `0 0 24px rgba(${spiceRgb},0.3)` }}>
                  {exercise.targetWord.hanzi}
                </div>
                <div className="text-stone-200 text-sm mb-3">{exercise.targetWord.english}</div>
                <div className="text-stone-400 text-xs italic px-4">
                  {exercise.tokens.map((t, i) => (
                    <span key={i} style={{ color: t.hanzi === exercise.targetWord.hanzi ? `rgb(${spiceRgb})` : undefined, fontWeight: t.hanzi === exercise.targetWord.hanzi ? 700 : 400 }}>
                      {t.hanzi}
                    </span>
                  ))}
                  <span className="text-stone-400 ml-2">"{exercise.sentence.en}"</span>
                </div>
              </div>

              {!sentenceFeedback ? (
                <div className="grid grid-cols-2 gap-3 px-4">
                  {exercise.options.map((py, i) => (
                    <button
                      key={i}
                      onClick={() => handleTonePickSelect(i)}
                      className="rounded-2xl py-4 px-3 text-center active:scale-95 transition-all"
                      style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)`, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                      onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.5)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; }}
                      onPointerLeave={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.15)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.06)`; }}
                    >
                      <div className="text-lg font-semibold text-white">{py}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                  <div className="text-2xl font-bold mb-1" style={{ color: `rgb(${spiceRgb})` }}>{exercise.targetWord.pinyin}</div>
                  {sentenceFeedback === 'correct' ? (
                    <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                  ) : (
                    <div className="mb-4">
                      <div className="text-red-400 text-base font-bold mb-3">✗ The answer was: <span style={{ color: `rgb(${spiceRgb})` }}>{exercise.targetWord.pinyin}</span></div>
                      {hintCard}
                    </div>
                  )}
                  {nextBtn}
                </div>
              )}
            </div>
          )}

          {/* ===== TRANSLATION PICK ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'translationPick' && (
            <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
              <div className="text-center mb-8 md:mb-6">
                <div className="text-[10px] font-bold tracking-widest uppercase mb-4" style={{ color: `rgba(${spiceRgb},0.5)` }}>What does this mean?</div>
                <div className="text-2xl md:text-3xl font-bold text-white mb-2 leading-relaxed" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                  {exercise.tokens.map((t, i) => <span key={i} className="text-stone-100">{t.hanzi}</span>)}
                </div>
                <div className="text-stone-300 text-sm">
                  {exercise.tokens.map((t, i) => <span key={i}>{t.pinyin}{i < exercise.tokens.length - 1 ? ' ' : ''}</span>)}
                </div>
              </div>

              {!sentenceFeedback ? (
                <div className="flex flex-col gap-2.5 px-2">
                  {exercise.options.map((en, i) => (
                    <button
                      key={i}
                      onClick={() => handleTranslationPickSelect(i)}
                      className="rounded-2xl py-3.5 px-5 text-left active:scale-[0.98] transition-all"
                      style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)`, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                      onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.5)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; }}
                      onPointerLeave={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.15)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.06)`; }}
                    >
                      <div className="text-sm font-medium text-white leading-snug">{en}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                  {sentenceFeedback === 'correct' ? (
                    <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                  ) : (
                    <div className="mb-4">
                      <div className="text-red-400 text-base font-bold mb-3">✗ The answer was:</div>
                      <div className="rounded-2xl px-4 py-3 mb-3 inline-block" style={{ background: `rgba(${spiceRgb},0.08)`, border: `1px solid rgba(${spiceRgb},0.2)` }}>
                        <div className="text-sm font-medium" style={{ color: `rgb(${spiceRgb})` }}>{exercise.options[exercise.correctIdx]}</div>
                      </div>
                    </div>
                  )}
                  {nextBtn}
                </div>
              )}
            </div>
          )}

          {/* ===== MEANING IN CONTEXT ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'meaningInContext' && (
            <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
              <div className="text-center mb-8 md:mb-6">
                <div className="text-[10px] font-bold tracking-widest uppercase mb-4" style={{ color: `rgba(${spiceRgb},0.5)` }}>What does <span className="text-violet-400">{exercise.targetWord.hanzi}</span> mean here?</div>
                <div className="text-2xl md:text-3xl font-bold text-white mb-2 leading-relaxed" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                  {exercise.tokens.map((t, i) => (
                    <span key={i} style={{
                      color: t.hanzi === exercise.targetWord.hanzi ? '#c084fc' : undefined,
                      textShadow: t.hanzi === exercise.targetWord.hanzi ? '0 0 16px rgba(192,132,252,0.4)' : undefined,
                      borderBottom: t.hanzi === exercise.targetWord.hanzi ? '2px solid rgba(192,132,252,0.5)' : undefined,
                      paddingBottom: t.hanzi === exercise.targetWord.hanzi ? '2px' : undefined,
                    }}>{t.hanzi}</span>
                  ))}
                </div>
                <div className="text-stone-300 text-sm mb-1">
                  {exercise.tokens.map((t, i) => (
                    <span key={i} style={{ color: t.hanzi === exercise.targetWord.hanzi ? '#c084fc' : undefined }}>
                      {t.pinyin}{i < exercise.tokens.length - 1 ? ' ' : ''}
                    </span>
                  ))}
                </div>
                {sentenceFeedback && <div className="text-stone-400 text-sm italic">"{exercise.sentence.en}"</div>}
              </div>

              {!sentenceFeedback ? (
                <div className="grid grid-cols-2 gap-3 px-4">
                  {exercise.options.map((meaning, i) => (
                    <button
                      key={i}
                      onClick={() => handleMeaningInContextSelect(i)}
                      className="rounded-2xl py-4 px-3 text-center active:scale-95 transition-all"
                      style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)`, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                      onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.5)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; }}
                      onPointerLeave={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.15)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.06)`; }}
                    >
                      <div className="text-sm font-medium text-white leading-snug">{meaning}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                  <div className="text-xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: '#c084fc', textShadow: '0 0 16px rgba(192,132,252,0.3)' }}>{exercise.targetWord.hanzi}</div>
                  <div className="text-sm mb-3" style={{ color: `rgba(${spiceRgb},0.7)` }}>{exercise.targetWord.pinyin} — {exercise.targetWord.english}</div>
                  {sentenceFeedback === 'correct' ? (
                    <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                  ) : (
                    <div className="mb-4">
                      <div className="text-red-400 text-base font-bold mb-3">✗ The answer was: <span style={{ color: '#c084fc' }}>{exercise.options[exercise.correctIdx]}</span></div>
                      {hintCard}
                    </div>
                  )}
                  {nextBtn}
                </div>
              )}
            </div>
          )}

          {/* ===== EXTENSION ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'extension' && (() => {
            const step = exercise.steps[extensionStep];
            // Build the growing sentence: core + already-inserted extensions
            const growing = [...exercise.coreIndices];
            for (let s = 0; s < extensionStep; s++) {
              const prev = exercise.steps[s];
              let insertPos = growing.length;
              for (let g = 0; g < growing.length; g++) {
                if (growing[g] > prev.tokenIndex) { insertPos = g; break; }
              }
              growing.splice(insertPos, 0, prev.tokenIndex);
            }
            // If current step just finished correctly, include it too (for visual)
            const showInserted = extensionStepFeedback === 'correct';
            if (showInserted) {
              let insertPos = growing.length;
              for (let g = 0; g < growing.length; g++) {
                if (growing[g] > step.tokenIndex) { insertPos = g; break; }
              }
              growing.splice(insertPos, 0, step.tokenIndex);
            }
            // Compute insertion gap positions (0 = before first, 1 = between 0 & 1, ... N = after last)
            const gapCount = growing.length + 1;
            const allDone = sentenceFeedback !== null;

            return (
              <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                <div className="text-center mb-6">
                  <div className="text-[10px] font-bold tracking-widest uppercase mb-4" style={{ color: `rgba(${spiceRgb},0.5)` }}>Build step by step</div>

                  {/* Growing sentence with insertion gaps */}
                  <div className="flex flex-wrap items-center justify-center gap-0 mb-6 min-h-[56px]">
                    {!allDone && growing.map((tokenIdx, g) => (
                      <React.Fragment key={`g${g}`}>
                        {/* Insertion gap BEFORE this token */}
                        <button
                          onClick={() => handleExtensionInsert(g)}
                          className="flex items-center justify-center mx-0.5 transition-all active:scale-110"
                          style={{
                            width: 24, height: 44,
                            borderRadius: 8,
                            background: extensionStepFeedback === 'wrong' && step.correctPosition === g
                              ? 'rgba(52,211,153,0.25)' : 'rgba(255,255,255,0.04)',
                            border: extensionStepFeedback === 'wrong' && step.correctPosition === g
                              ? '2px solid rgba(52,211,153,0.6)' : '1px dashed rgba(255,255,255,0.12)',
                            animation: extensionStepFeedback === 'wrong' && step.correctPosition === g
                              ? 'pulse 0.6s ease-in-out 2' : undefined,
                          }}
                          disabled={!!extensionStepFeedback}
                        >
                          <span className="text-xs text-white/20">+</span>
                        </button>
                        {/* Token */}
                        <div
                          className="px-3 py-2 rounded-xl text-base font-bold text-white"
                          style={{
                            fontFamily: "'Noto Serif SC', serif",
                            background: tokenIdx === step?.tokenIndex && showInserted ? 'rgba(52,211,153,0.2)' : 'rgba(255,255,255,0.06)',
                            border: tokenIdx === step?.tokenIndex && showInserted ? '1px solid rgba(52,211,153,0.4)' : '1px solid rgba(255,255,255,0.08)',
                            animation: tokenIdx === step?.tokenIndex && showInserted ? 'fadeInUp 0.3s ease-out' : undefined,
                          }}
                        >
                          {exercise.tokens[tokenIdx].hanzi}
                        </div>
                      </React.Fragment>
                    ))}
                    {/* Last insertion gap (after last token) */}
                    {!allDone && (
                      <button
                        onClick={() => handleExtensionInsert(growing.length)}
                        className="flex items-center justify-center mx-0.5 transition-all active:scale-110"
                        style={{
                          width: 24, height: 44, borderRadius: 8,
                          background: extensionStepFeedback === 'wrong' && step.correctPosition === growing.length
                            ? 'rgba(52,211,153,0.25)' : 'rgba(255,255,255,0.04)',
                          border: extensionStepFeedback === 'wrong' && step.correctPosition === growing.length
                            ? '2px solid rgba(52,211,153,0.6)' : '1px dashed rgba(255,255,255,0.12)',
                        }}
                        disabled={!!extensionStepFeedback}
                      >
                        <span className="text-xs text-white/20">+</span>
                      </button>
                    )}

                    {/* All done: show full sentence */}
                    {allDone && (
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {exercise.tokens.map((t, i) => (
                          <span key={i} className="px-2 py-1 rounded-lg text-lg font-bold text-white" style={{ fontFamily: "'Noto Serif SC', serif", background: 'rgba(255,255,255,0.06)' }}>{t.hanzi}</span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Step instruction */}
                  {!allDone && step && (
                    <div className="rounded-2xl px-5 py-4 mb-4" style={{
                      background: extensionStepFeedback === 'wrong' ? 'rgba(239,68,68,0.08)' : `rgba(${spiceRgb},0.06)`,
                      border: extensionStepFeedback === 'wrong' ? '1px solid rgba(239,68,68,0.3)' : `1px solid rgba(${spiceRgb},0.15)`,
                      animation: extensionStepFeedback === 'wrong' ? 'forgeShakeWrong 0.5s ease-out' : undefined,
                    }}>
                      <div className="text-[10px] font-bold tracking-widest uppercase mb-1" style={{ color: `rgba(${spiceRgb},0.6)` }}>{step.label}</div>
                      <div className="text-lg text-white font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                        Where does <span style={{ color: `rgb(${spiceRgb})` }}>{exercise.tokens[step.tokenIndex].hanzi}</span> go?
                      </div>
                      <div className="text-xs text-stone-200 mt-1">{step.hint}</div>
                    </div>
                  )}

                  {/* Step progress dots */}
                  {!allDone && (
                    <div className="flex items-center justify-center gap-2 mb-2">
                      {exercise.steps.map((_, si) => (
                        <div key={si} className="w-2 h-2 rounded-full transition-all" style={{
                          background: si < extensionStep ? 'rgba(52,211,153,0.7)' : si === extensionStep ? `rgb(${spiceRgb})` : 'rgba(255,255,255,0.15)',
                          transform: si === extensionStep ? 'scale(1.3)' : 'scale(1)',
                        }} />
                      ))}
                    </div>
                  )}

                  {/* Final feedback */}
                  {allDone && (
                    <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                      <div className="text-stone-500 text-sm mb-2 italic">"{exercise.sentence.en}"</div>
                      {sentenceFeedback === 'correct' ? (
                        <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Perfect build!</div>
                      ) : (
                        <div className="mb-4">
                          <div className="text-red-400 text-base font-bold mb-3">Almost — review the word order</div>
                          {hintCard}
                        </div>
                      )}
                      {nextBtn}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {/* ===== TRANSFORM ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'transform' && (() => {
            const placedSet = new Set(transformPlaced);
            const available = exercise.shuffledTargetIndices.map((_, i) => i).filter(i => !placedSet.has(i));
            const allPlaced = transformPlaced.length === exercise.targetTokens.length;

            if (allPlaced && !sentenceFeedback) {
              setTimeout(() => checkTransform(transformPlaced), 150);
            }

            return (
              <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                <div className="text-center mb-6">
                  <div className="text-[10px] font-bold tracking-widest uppercase mb-2" style={{ color: `rgba(${spiceRgb},0.5)` }}>Transform the sentence</div>
                  {/* Original sentence */}
                  <div className="rounded-2xl px-4 py-3 mb-4" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div className="text-lg text-stone-400 font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                      {exercise.tokens.map(t => t.hanzi).join('')}
                    </div>
                    <div className="text-xs text-stone-300 italic">"{exercise.sentence.en}"</div>
                  </div>
                  {/* Challenge instruction */}
                  <div className="text-lg font-bold mb-5" style={{ color: `rgb(${spiceRgb})` }}>
                    {exercise.rule.emoji} {exercise.rule.label}
                  </div>
                </div>

                {/* Placed tokens (answer row) */}
                <div className="flex flex-wrap items-center justify-center gap-2 mb-4 min-h-[52px] rounded-2xl px-3 py-3" style={{ background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.08)' }}>
                  {transformPlaced.length === 0 && <span className="text-stone-400 text-sm">Tap tiles to build the answer...</span>}
                  {transformPlaced.map((si, pi) => {
                    const tokenIdx = exercise.shuffledTargetIndices[si];
                    const t = exercise.targetTokens[tokenIdx];
                    const isWrong = sentenceFeedback === 'wrong' && t.hanzi !== exercise.targetTokens[pi]?.hanzi;
                    return (
                      <button
                        key={`p${pi}`}
                        onClick={() => handleTransformUnplace(pi)}
                        className="px-3 py-2 rounded-xl text-base font-bold transition-all active:scale-95"
                        style={{
                          fontFamily: "'Noto Serif SC', serif",
                          color: 'white',
                          background: sentenceFeedback === 'correct' ? 'rgba(52,211,153,0.15)' : isWrong ? 'rgba(239,68,68,0.15)' : `rgba(${spiceRgb},0.12)`,
                          border: sentenceFeedback === 'correct' ? '1px solid rgba(52,211,153,0.3)' : isWrong ? '1px solid rgba(239,68,68,0.3)' : `1px solid rgba(${spiceRgb},0.25)`,
                          animation: sentenceFeedback === 'wrong' ? 'forgeShakeWrong 0.5s ease-out' : undefined,
                        }}
                        disabled={!!sentenceFeedback}
                      >
                        {t.hanzi}
                      </button>
                    );
                  })}
                </div>

                {/* Available tiles */}
                {!sentenceFeedback && (
                  <div className="flex flex-wrap items-center justify-center gap-2 mb-6">
                    {available.map(si => {
                      const tokenIdx = exercise.shuffledTargetIndices[si];
                      const t = exercise.targetTokens[tokenIdx];
                      return (
                        <button
                          key={`a${si}`}
                          onClick={() => handleTransformPlace(si)}
                          className="px-3 py-2 rounded-xl text-base font-bold transition-all active:scale-95"
                          style={{ fontFamily: "'Noto Serif SC', serif", color: 'white', background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                        >
                          {t.hanzi}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Feedback */}
                {sentenceFeedback && (
                  <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                    {/* Show correct answer */}
                    <div className="text-sm text-stone-400 mb-1">Correct: <span className="text-white font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{exercise.targetTokens.map(t => t.hanzi).join('')}</span></div>
                    {/* Explanation */}
                    <div className="rounded-xl px-4 py-3 mb-4 text-sm text-stone-300 italic" style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)` }}>
                      {exercise.explanation}
                    </div>
                    {sentenceFeedback === 'correct' ? (
                      <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                    ) : (
                      <div className="text-red-400 text-base font-bold mb-5">✗ Not quite</div>
                    )}
                    {nextBtn}
                  </div>
                )}
              </div>
            );
          })()}

          {/* ===== HANZI PICK (confusable characters) ===== */}
          {!forgeCheckpoint && exercise && exercise.type === 'hanziPick' && (
            <div className="w-full max-w-lg lg:max-w-2xl" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
              <div className="text-center mb-8 md:mb-6">
                <div className="text-[10px] font-bold tracking-widest uppercase mb-4" style={{ color: `rgba(${spiceRgb},0.5)` }}>Pick the right hanzi</div>
                <div className="text-lg md:text-xl text-white font-medium mb-1">{exercise.targetWord.english}</div>
                <div className="text-stone-300 text-sm">{exercise.targetWord.pinyin}</div>
              </div>

              {!sentenceFeedback ? (
                <div className="grid grid-cols-2 gap-3 px-4">
                  {exercise.options.map((opt, i) => (
                    <button
                      key={i}
                      onClick={() => handleHanziPickSelect(i)}
                      className="rounded-2xl py-5 px-3 text-center active:scale-95 transition-all"
                      style={{ background: `rgba(${spiceRgb},0.06)`, border: `1px solid rgba(${spiceRgb},0.15)`, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                      onPointerEnter={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.5)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.12)`; }}
                      onPointerLeave={e => { e.currentTarget.style.borderColor = `rgba(${spiceRgb},0.15)`; e.currentTarget.style.background = `rgba(${spiceRgb},0.06)`; }}
                    >
                      <div className="text-3xl md:text-4xl font-bold text-white" style={{ fontFamily: "'Noto Serif SC', serif" }}>{opt.hanzi}</div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-center" style={{ animation: 'fadeInUp 0.2s ease-out' }}>
                  {/* Show correct answer large */}
                  <div className="text-4xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: `rgb(${spiceRgb})`, textShadow: `0 0 20px rgba(${spiceRgb},0.3)` }}>{exercise.targetWord.hanzi}</div>
                  <div className="text-sm mb-3" style={{ color: `rgba(${spiceRgb},0.7)` }}>{exercise.targetWord.pinyin} — {exercise.targetWord.english}</div>
                  {/* Show the options with correct/wrong highlighting */}
                  <div className="grid grid-cols-2 gap-2 px-6 mb-4 max-w-xs mx-auto">
                    {exercise.options.map((opt, i) => {
                      const isCorrect = i === exercise.correctIdx;
                      return (
                        <div key={i} className="rounded-xl py-2 px-2 text-center" style={{
                          background: isCorrect ? 'rgba(52,211,153,0.12)' : 'rgba(255,255,255,0.03)',
                          border: isCorrect ? '1px solid rgba(52,211,153,0.4)' : '1px solid rgba(255,255,255,0.06)',
                        }}>
                          <div className="text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif", color: isCorrect ? '#34d399' : '#78716c' }}>{opt.hanzi}</div>
                        </div>
                      );
                    })}
                  </div>
                  {sentenceFeedback === 'correct' ? (
                    <div className="text-emerald-400 text-xl font-black mb-5" style={{ textShadow: '0 0 20px rgba(52,211,153,0.3)' }}>✓ Correct!</div>
                  ) : (
                    <div className="text-red-400 text-base font-bold mb-5">✗ The correct one was: <span className="text-emerald-400">{exercise.targetWord.hanzi}</span></div>
                  )}
                  {nextBtn}
                </div>
              )}
            </div>
          )}

          {/* No exercises edge case */}
          {!forgeCheckpoint && !exercise && (
            <div className="text-center">
              <div className="text-stone-500 text-base mb-4">No exercises available</div>
              <button onClick={finishSentenceForge} className="px-6 py-3 rounded-xl text-sm" style={{ background: `rgba(${spiceRgb},0.15)`, color: `rgb(${spiceRgb})` }}>Continue</button>
            </div>
          )}
        </div>

        {/* Score footer — glass strip with streak fire + fly-up */}
        <div className="relative z-10 px-4 md:px-6 py-3 shrink-0">
          <div className="relative flex items-center justify-center gap-4 rounded-full px-5 py-2 mx-auto w-fit" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <span className="text-emerald-400/70 text-xs md:text-sm font-medium">{sentenceResults.filter(r => r.correct).length} ✓</span>
            <span className="text-red-400/50 text-xs md:text-sm font-medium">{sentenceResults.filter(r => !r.correct).length} ✗</span>
            {sentenceStats.streak > 1 && (
              <span className="text-xs md:text-sm font-bold" style={{ color: `rgb(${spiceRgb})` }}>
                {sentenceStats.streak >= 8 ? '🔥🔥🔥' : sentenceStats.streak >= 5 ? '🔥🔥' : '🔥'} {sentenceStats.streak}
              </span>
            )}
            {/* +1 fly-up animation */}
            {forgeFlyUp && (
              <span key={forgeFlyUp} className="absolute -top-2 left-1/2 -translate-x-1/2 text-emerald-400 text-sm font-black pointer-events-none" style={{ animation: 'forgeFlyUp 0.8s ease-out forwards' }}>+1</span>
            )}
          </div>
        </div>
      </div>
    );
  }

}
