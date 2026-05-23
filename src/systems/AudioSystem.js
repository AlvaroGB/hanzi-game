// src/systems/AudioSystem.js
// Standalone audio module — AudioContext, SFX, Music, TTS, Ambient
// Extracted from HanziSamurai.jsx (Phase 2 refactor)

// ── Music assets ──
import musicMenuStudy from '../assets/music/menu-study.mp3';
// ── SFX assets ──
import sfxCollect from '../assets/sfx/collect.mp3';
import sfxVictory from '../assets/sfx/victory.mp3';
import sfxDamage from '../assets/sfx/damage.mp3';
import sfxHeal from '../assets/sfx/heal.mp3';
// ── Ambient environmental loops ──
import ambientWind from '../assets/ambient/wind.mp3';
import ambientBirds from '../assets/ambient/birds.mp3';
import ambientNight from '../assets/ambient/night.mp3';

// ============================================================
// AUDIO CONTEXT
// ============================================================
let _audioCtx = null;
const getAudioCtx = () => {
  if (!_audioCtx) {
    try { _audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  if (_audioCtx && _audioCtx.state === 'suspended') _audioCtx.resume().catch(() => {});
  return _audioCtx;
};

// ============================================================
// SFX BUFFER SYSTEM — pre-generated MP3s decoded into AudioBuffers
// ============================================================
const SFX_URLS = {
  collect: sfxCollect, victory: sfxVictory, damage: sfxDamage, heal: sfxHeal,
};
const _sfxBuffers = new Map();
let _sfxLoaded = false;
let _sfxEnabled = true; // master toggle for all sound effects

// ── Procedural SFX generator (pure Web Audio API — no files needed) ──────────
const _playProceduralSfx = (type) => {
  const ctx = getAudioCtx();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const dest = musicEngine.initialized ? musicEngine.getSfxGain() : ctx.destination;

    if (type === 'correct') {
      // Pleasant ascending ding: two sine tones (perfect fifth), 80ms
      [[880, 0, 0.08], [1320, 0.04, 0.12]].forEach(([freq, delay, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.18, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.01);
      });
    } else if (type === 'wrong') {
      // Soft low thud: 200Hz sine with quick decay, 100ms
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 200;
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'streak') {
      // Double ding-ding for 10-streak milestone
      [[1047, 0, 0.1], [1047, 0.13, 0.1]].forEach(([freq, delay, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.20, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.01);
      });
    } else if (type === 'sessionComplete') {
      // Short celebratory ascending arpeggio: C5-E5-G5-C6
      [[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.14], [1047, 0.34, 0.22]].forEach(([freq, delay, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.16, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        osc.connect(gain);
        gain.connect(dest);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.01);
      });
    }
  } catch (_) {}
};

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

// ============================================================
// MUSIC TRACKS & POOLS
// ============================================================
const MUSIC_TRACKS = {
  // Menu / study pool (gentle ambient, looping)
  'menu-study':   { file: musicMenuStudy,                  loop: true, pool: 'menu' },
  'menu-study-2': { file: '/audio/music/menu-study-2.mp3', loop: true, pool: 'menu' },
  'menu-study-3': { file: '/audio/music/menu-study-3.mp3', loop: true, pool: 'menu' },
  'menu-study-4': { file: '/audio/music/menu-study-4.mp3', loop: true, pool: 'menu' },
};

const STATE_TO_POOL = {
  menu: 'menu', hskSelect: 'menu',
  review: 'menu', vocabulary: 'menu', stats: 'menu', voiceChat: 'menu', study: 'menu',
};

// ── Ambient environmental sound definitions ──
const AMBIENT_TRACKS = {
  wind:  { file: ambientWind,  loop: true },
  birds: { file: ambientBirds, loop: true },
  night: { file: ambientNight, loop: true },
};

const STATE_TO_AMBIENT = {
  menu:        [{ track: 'wind', gain: 0.10 }, { track: 'birds', gain: 0.06 }],
  hskSelect:   [{ track: 'wind', gain: 0.08 }],
  voiceChat:   [{ track: 'wind', gain: 0.04 }],
};

const NIGHT_AMBIENT = [{ track: 'wind', gain: 0.06 }, { track: 'night', gain: 0.10 }];

// ============================================================
// CHINESE SPEECH — Pre-generated MP3 (ElevenLabs) with Web Speech API fallback
// ============================================================
let _audioManifest = null;
const _audioCache = new Map();
const AUDIO_CACHE_MAX = 50;
const AUDIO_BASE = '/audio/';
let _currentAudio = null;
let _speechVolScale = 1.0;

// ── Web Audio fade-out (removes click/pop at end of ElevenLabs MP3s) ──
const _gainNodes = new Map(); // audioPath → GainNode

const _applyFadeOut = (audioEl, audioPath) => {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    let gainNode = _gainNodes.get(audioPath);
    if (!gainNode) {
      const source = ctx.createMediaElementSource(audioEl);
      gainNode = ctx.createGain();
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      _gainNodes.set(audioPath, gainNode);
    }
    const dur = audioEl.duration;
    const elapsed = audioEl.currentTime;
    const now = ctx.currentTime;
    gainNode.gain.cancelScheduledValues(now);
    gainNode.gain.setValueAtTime(1.0, now);
    if (dur && isFinite(dur) && dur > 0.2) {
      const timeLeft = dur - elapsed;
      if (timeLeft > 0.15) {
        gainNode.gain.setValueAtTime(1.0, now + timeLeft - 0.15);
        gainNode.gain.linearRampToValueAtTime(0, now + timeLeft);
      }
    }
  } catch (_e) { /* Web Audio unavailable — audio plays without fade */ }
};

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
    const cats = ['words', 'sentences'];
    for (const cat of cats) {
      if (_audioManifest[cat]?.[text]) {
        audioPath = AUDIO_BASE + _audioManifest[cat][text];
        break;
      }
    }
  }
  if (!audioPath) return false;

  if (_currentAudio) {
    _currentAudio.pause();
    _currentAudio.currentTime = 0;
  }
  if (window.speechSynthesis) window.speechSynthesis.cancel();

  let audio = _audioCache.get(audioPath);
  if (!audio) {
    audio = new Audio(audioPath);
    audio.preload = 'auto';
    if (_audioCache.size >= AUDIO_CACHE_MAX) {
      const oldest = _audioCache.keys().next().value;
      _audioCache.delete(oldest);
      _gainNodes.delete(oldest);
    }
    _audioCache.set(audioPath, audio);
  }

  audio.currentTime = 0;
  audio.volume = _speechVolScale;
  _currentAudio = audio;

  // Schedule Web Audio fade-out to remove click/pop at end of ElevenLabs MP3s
  if (audio.readyState >= 1 && audio.duration && isFinite(audio.duration)) {
    _applyFadeOut(audio, audioPath);
  } else {
    audio.addEventListener('loadedmetadata', () => _applyFadeOut(audio, audioPath), { once: true });
  }

  audio.play().catch(() => {});
  return true;
};

// ── Web Speech API fallback ──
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


// ============================================================
// PROCEDURAL MUSIC ENGINE — MP3 tracks via Web Audio API
// ============================================================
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
    this._mp3Buffers = {};
    this._mp3Source = null;
    this._mp3Gain = null;
    this._mp3CurrentTrack = null;
    this._currentPool = null;
    this._lastPlayed = {};
    // Ambient environmental sounds
    this.ambientGain = null;
    this._ambientBuffers = {};
    this._ambientSources = {};
    this._ambientTarget = [];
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
    this.ambientGain.gain.value = this._musicVol;
    this.ambientGain.connect(this.masterGain);

    this.initialized = true;

    ctx.addEventListener('statechange', () => {
      if (ctx.state === 'running') this._tryStartPending();
    });

    this._loadAllMp3s();
    this._loadAmbient();
  }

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
    this._tryStartPending();
  }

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

  play(gameState, themeIdx) {
    const ctx = this._getCtx();
    if (!ctx) return;

    this.stop();
    this.currentState = gameState;
    this.currentTheme = themeIdx;
    this.playing = true;
    this._fadingOut = false;

    const pool = STATE_TO_POOL[gameState];
    if (pool) {
      const trackName = this._pickFromPool(pool);
      if (trackName) {
        this._playMp3(trackName);
        this._currentPool = pool;
      }
    }
  }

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

  _pickFromPool(pool) {
    const candidates = Object.entries(MUSIC_TRACKS)
      .filter(([name, t]) => t.pool === pool && this._mp3Buffers[name])
      .map(([name]) => name);
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];
    const last = this._lastPlayed[pool];
    const filtered = candidates.filter(n => n !== last);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] || candidates[0];
    this._lastPlayed[pool] = pick;
    return pick;
  }

  stop() {
    this.playing = false;
    this._stopMp3();
  }

  crossfadeTo(gameState, themeIdx) {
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
    if (this._ambientTarget.length > 0) this._applyAmbient();
  }

  setAmbient(layers) {
    this._ambientTarget = layers || [];
    this._applyAmbient();
  }

  _applyAmbient() {
    const ctx = getAudioCtx();
    if (!ctx || !this.ambientGain) return;
    const now = ctx.currentTime;
    const targetNames = new Set(this._ambientTarget.map(l => l.track));

    // Fade out layers no longer needed — use onended for cleanup (fixes memory leak)
    for (const [name, s] of Object.entries(this._ambientSources)) {
      if (!targetNames.has(name)) {
        try {
          s.gain.gain.setValueAtTime(s.gain.gain.value, now);
          s.gain.gain.linearRampToValueAtTime(0, now + 2.0);
        } catch (_) {}
        const src = s.source;
        const gn = s.gain;
        src.onended = () => {
          try { src.disconnect(); } catch (_) {}
          try { gn.disconnect(); } catch (_) {}
        };
        try { src.stop(now + 2.0); } catch (_) {}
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
          source.start(0, Math.random() * buf.duration);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(0, now);
          gain.gain.linearRampToValueAtTime(l.gain, now + 3.0);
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

  destroy() {
    this.stop();
    // Stop and disconnect all remaining ambient sources immediately
    for (const [, s] of Object.entries(this._ambientSources)) {
      try { s.source.stop(); s.source.disconnect(); s.gain.disconnect(); } catch (_) {}
    }
    this._ambientSources = {};
    this._ambientTarget = [];
    // Disconnect gain chain
    try { if (this.sfxGain) this.sfxGain.disconnect(); } catch (_) {}
    try { if (this.musicGain) this.musicGain.disconnect(); } catch (_) {}
    try { if (this.ambientGain) this.ambientGain.disconnect(); } catch (_) {}
    try { if (this.masterGain) this.masterGain.disconnect(); } catch (_) {}
    // Close AudioContext
    if (_audioCtx) {
      try { _audioCtx.close(); } catch (_) {}
      _audioCtx = null;
    }
    this.initialized = false;
  }
}

const musicEngine = new MusicEngine();

// ============================================================
// PUBLIC SINGLETON — AudioSystem
// ============================================================
const AudioSystem = {
  get initialized() { return musicEngine.initialized; },
  get speechVolume() { return _speechVolScale; },

  /** Creates AudioContext, sets up gain graph, loads SFX buffers and music tracks. Safe to call multiple times. */
  init() {
    musicEngine.init();
    loadSfxBuffers();
  },

  /** Resume a suspended AudioContext after first user gesture and kick pending music. */
  resume() {
    const ctx = getAudioCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => {
        musicEngine._tryStartPending();
      }).catch(() => {});
    } else {
      musicEngine._tryStartPending();
    }
  },

  /** Play a named SFX. 'scroll_collect' aliases 'collect'. Source node is disconnected on ended. Respects silent mode. */
  playSound(name) {
    if (!_sfxEnabled) return;
    const sfxName = name === 'scroll_collect' ? 'collect' : name;
    const ctx = getAudioCtx();
    if (!ctx) return;
    const buf = _sfxBuffers.get(sfxName);
    if (!buf) return;
    try {
      const source = ctx.createBufferSource();
      source.buffer = buf;
      const sfxDest = musicEngine.initialized ? musicEngine.getSfxGain() : ctx.destination;
      source.connect(sfxDest);
      source.onended = () => { try { source.disconnect(); } catch (_) {} };
      source.start(0);
    } catch (_) {}
  },

  /**
   * Play a procedural sound effect.
   * @param {'correct'|'wrong'|'streak'|'sessionComplete'} type
   * Respects silent mode.
   */
  playSoundEffect(type) {
    if (!_sfxEnabled) return;
    _playProceduralSfx(type);
  },

  /** Enable or disable all sound effects (silent mode). */
  setSfxEnabled(enabled) {
    _sfxEnabled = enabled;
  },

  /** Returns whether sound effects are currently enabled. */
  getSfxEnabled() {
    return _sfxEnabled;
  },

  /** Crossfade music to the appropriate pool for a game state + theme. */
  playMusic(gameState, themeIdx = 0) {
    musicEngine.crossfadeTo(gameState, themeIdx);
  },

  /** Play a specific named track (e.g. 'victory', 'master'). */
  playTrack(trackName) {
    musicEngine.playTrack(trackName);
  },

  /** Stop current music. */
  stopMusic() {
    musicEngine.stop();
  },

  /** Speak Chinese text (female voice). Tries pre-generated MP3, falls back to Web Speech. */
  speak(text, vocabId) {
    if (!text) return;
    if (playPregenAudio(text, 'words', vocabId)) return;
    speakChineseFallback(text);
  },

  /** Preload audio for a list of vocab items. */
  preloadAudio(vocabList) {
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
  },

  /**
   * Set volume by type.
   * @param {'master'|'music'|'sfx'} type
   * @param {number} value 0–1
   */
  setVolume(type, value) {
    if (type === 'master') musicEngine.setVolume(value);
    else if (type === 'music') musicEngine.setMusicVolume(value);
    else if (type === 'sfx') musicEngine.setSfxVolume(value);
  },

  /** Mute or unmute all audio. */
  setMuted(muted) {
    musicEngine.setMuted(muted);
  },

  /** Sync spoken Chinese / TTS volume (0–1). */
  setSpeechVolume(v) {
    _speechVolScale = v;
  },

  /** Set ambient sound layers for the current game state + theme. */
  setAmbientForState(gameState, themeIdx = 0) {
    const isNightTheme = themeIdx === 5; // Theme 5 = 月夜清辉 (Moonlit Night)
    if (isNightTheme && (gameState === 'playing' || gameState === 'menu')) {
      musicEngine.setAmbient(NIGHT_AMBIENT);
    } else {
      musicEngine.setAmbient(STATE_TO_AMBIENT[gameState] || []);
    }
  },

  /** Stop all ambient sounds. */
  stopAmbient() {
    musicEngine.stopAmbient();
  },

  /** Suspend AudioContext — pauses all audio processing (e.g. tab hidden). */
  suspend() {
    if (_audioCtx) _audioCtx.suspend().catch(() => {});
  },

  /** Attempt to start pending music (call after first user gesture). */
  tryStartPending() {
    musicEngine._tryStartPending();
  },

  /** Destroy AudioContext and all nodes. Call on component unmount. */
  destroy() {
    musicEngine.destroy();
  },
};

export default AudioSystem;
