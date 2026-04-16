// src/systems/AudioSystem.js
// Standalone audio module — AudioContext, SFX, Music, recorded speech, Ambient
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

const musicGameplay = musicMenuStudy;
const musicGameover = musicMenuStudy;
const sfxJump = sfxCollect;
const sfxHit = sfxDamage;
const sfxGameover = sfxDamage;
const sfxSkillFire = sfxHeal;
const sfxSkillIce = sfxHeal;
const sfxSkillLightning = sfxHeal;
const sfxSkillStone = sfxHeal;
const sfxShieldBreak = sfxDamage;
const sfxShieldDeflect = sfxCollect;
const sfxEnemyAttack = sfxDamage;
const sfxKunaiThrow = sfxCollect;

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
  jump: sfxJump, collect: sfxCollect, hit: sfxHit, victory: sfxVictory,
  damage: sfxDamage, gameover: sfxGameover, skill_fire: sfxSkillFire,
  skill_ice: sfxSkillIce, skill_lightning: sfxSkillLightning,
  skill_stone: sfxSkillStone, shield_break: sfxShieldBreak,
  shield_deflect: sfxShieldDeflect, enemy_attack: sfxEnemyAttack,
  kunai_throw: sfxKunaiThrow, heal: sfxHeal,
};
const _sfxBuffers = new Map();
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

// ============================================================
// MUSIC TRACKS & POOLS
// ============================================================
const MUSIC_TRACKS = {
  // Menu / study pool (gentle ambient, looping)
  'menu-study':   { file: musicMenuStudy,                  loop: true, pool: 'menu' },
  // Gameplay pool (action, looping)
  'gameplay':   { file: musicGameplay,                   loop: true, pool: 'gameplay' },
  // Special one-shot tracks
  'gameover': { file: musicGameover,                 loop: false, pool: 'gameover' },
  'victory':  { file: musicMenuStudy,               loop: false, pool: 'victory' },
  'master':   { file: musicMenuStudy,               loop: false, pool: 'master' },
};

const STATE_TO_POOL = {
  menu: 'menu', hskSelect: 'menu', intro: 'menu', skillSelect: 'menu',
  review: 'menu', vocabulary: 'menu', stats: 'menu', forgeSpiceSelect: 'menu', visions: 'menu',
  playing: 'gameplay',
  gameover: 'gameover',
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
  playing:     [{ track: 'wind', gain: 0.08 }, { track: 'birds', gain: 0.05 }],
  gameover:    [{ track: 'wind', gain: 0.12 }],
};

const NIGHT_AMBIENT = [{ track: 'wind', gain: 0.06 }, { track: 'night', gain: 0.10 }];

// ============================================================
// CHINESE SPEECH — Pre-generated MP3 playback only
// ============================================================
let _audioManifest = null;
let _audioManifestPromise = null;
const _audioCache = new Map();
const AUDIO_CACHE_MAX = 50;
const AUDIO_BASE = '/audio/';
let _currentAudio = null;
let _currentUtterance = null;
let _speechVolScale = 1.0;
let _playbackRequestSeq = 0;
const _missingRecordingWarnings = new Set();

const stopCurrentRecordedAudio = ({ resetCurrentTime = true } = {}) => {
  if (!_currentAudio) return;
  const audio = _currentAudio;
  _currentAudio = null;
  try { audio.pause(); } catch (_) {}
  if (resetCurrentTime) {
    try { audio.currentTime = 0; } catch (_) {}
  }
  try { audio.onended = null; } catch (_) {}
  try { audio.onerror = null; } catch (_) {}
};

// ── Web Audio fade-out (removes click/pop at end of recorded MP3s) ──
const _gainNodes = new Map(); // audioPath → GainNode

const _ensureAudioGraph = (audioEl, audioPath) => {
  try {
    const ctx = getAudioCtx();
    if (!ctx || ctx.state !== 'running') return null;
    let gainNode = _gainNodes.get(audioPath);
    if (!gainNode) {
      const source = ctx.createMediaElementSource(audioEl);
      gainNode = ctx.createGain();
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      _gainNodes.set(audioPath, gainNode);
    }
    return gainNode;
  } catch (_) {
    return null;
  }
};

const _fadeOutListeners = new WeakMap();
const _setupFadeOut = (audioEl, audioPath) => {
  const prev = _fadeOutListeners.get(audioEl);
  if (prev) audioEl.removeEventListener('timeupdate', prev);

  let fading = false;
  const onTimeUpdate = () => {
    if (fading) return;
    const dur = audioEl.duration;
    if (!dur || !isFinite(dur) || dur < 0.08) return;
    const remaining = dur - audioEl.currentTime;
    if (remaining > 0.03) return;
    fading = true;
    try {
      const gainNode = _ensureAudioGraph(audioEl, audioPath);
      if (!gainNode) return;
      const ctx = getAudioCtx();
      const now = ctx.currentTime;
      gainNode.gain.cancelScheduledValues(now);
      gainNode.gain.setValueAtTime(gainNode.gain.value, now);
      gainNode.gain.linearRampToValueAtTime(0.0, now + Math.max(remaining - 0.002, 0.012));
    } catch (_) {}
  };

  audioEl.addEventListener('timeupdate', onTimeUpdate);
  _fadeOutListeners.set(audioEl, onTimeUpdate);
};

const loadAudioManifest = async () => {
  if (_audioManifest) return _audioManifest;
  if (_audioManifestPromise) return _audioManifestPromise;
  _audioManifestPromise = (async () => {
    try {
      const resp = await fetch('/audio/manifest.json');
      if (resp.ok) _audioManifest = await resp.json();
    } catch (_) { /* manifest not available */ }
    return _audioManifest;
  })().finally(() => {
    _audioManifestPromise = null;
  });
  return _audioManifestPromise;
};

const nextPlaybackRequestId = () => {
  _playbackRequestSeq += 1;
  return _playbackRequestSeq;
};

const isLatestPlaybackRequest = (requestId) => requestId === _playbackRequestSeq;

const ensureAudioManifestLoaded = async () => {
  if (_audioManifest) return _audioManifest;
  return loadAudioManifest();
};

const scheduleSpeechPlayback = async (requestId, playFn) => {
  await ensureAudioManifestLoaded();
  if (!isLatestPlaybackRequest(requestId)) return null;
  return playFn();
};

const dispatchAudioPlaybackFailure = (reason, category, text, vocabId = null) => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('audio-playback-failed', {
    detail: { reason, category, text, vocabId: vocabId || null },
  }));
};

const handleMissingRecordedWord = (text, vocabId, options = {}) => {
  const fallback = speakWithWebSpeech(text, options);
  warnMissingRecording('words', text, vocabId);
  if (fallback) return fallback;
  dispatchAudioPlaybackFailure('no_recording_or_tts', 'words', text, vocabId);
  return null;
};

const handleMissingRecordedSentence = (text) => {
  warnMissingRecording('sentences', text, null);
  dispatchAudioPlaybackFailure('missing_sentence_recording', 'sentences', text, null);
  return null;
};

const handleMissingRecordedCry = (text, options = {}) => {
  warnMissingRecording('cries', text, null);
  return speakWithWebSpeech(text, { rate: 0.9, ...options });
};

if (typeof window !== 'undefined') loadAudioManifest();

const playPregenAudio = (text, category = 'words', vocabId, options = {}) => {
  if (!_audioManifest) return null;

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
  if (!audioPath) return null;

  stopCurrentSpeechPlayback();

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
  audio.volume = options.volume ?? _speechVolScale;
  audio.playbackRate = options.playbackRate ?? 1.0;
  audio.onended = () => {
    if (_currentAudio === audio) _currentAudio = null;
    if (typeof options.onended === 'function') options.onended();
  };
  audio.onerror = (error) => {
    if (_currentAudio === audio) _currentAudio = null;
    if (typeof options.onerror === 'function') options.onerror(error);
  };
  _currentAudio = audio;

  const cachedGain = _gainNodes.get(audioPath);
  if (cachedGain) {
    const ctx = getAudioCtx();
    if (ctx) {
      cachedGain.gain.cancelScheduledValues(ctx.currentTime);
      cachedGain.gain.value = 1.0;
    }
  }

  _setupFadeOut(audio, audioPath);
  audio.play().catch((error) => {
    if (_currentAudio === audio) _currentAudio = null;
    if (typeof options.onerror === 'function') options.onerror(error);
    dispatchAudioPlaybackFailure('playback_failed', category, text, vocabId);
  });
  return audio;
};

const warnMissingRecording = (category, text, vocabId) => {
  const key = `${category}:${vocabId || text}`;
  if (_missingRecordingWarnings.has(key)) return;
  _missingRecordingWarnings.add(key);
  console.warn(`[AudioSystem] Missing recorded audio for ${category}: ${vocabId || text}`);
};

const stopSpeechSynthesis = () => {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  try { window.speechSynthesis.cancel(); } catch (_) {}
  _currentUtterance = null;
};

const stopCurrentSpeechPlayback = ({ resetCurrentTime = true } = {}) => {
  stopCurrentRecordedAudio({ resetCurrentTime });
  stopSpeechSynthesis();
};

const findChineseVoice = () => {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices?.() || [];
  return voices.find((voice) => /^zh(-|_)/i.test(voice.lang))
    || voices.find((voice) => /Chinese|Mandarin|Cantonese/i.test(voice.name))
    || null;
};

const speakWithWebSpeech = (text, options = {}) => {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof window.SpeechSynthesisUtterance === 'undefined') {
    return null;
  }

  try {
    stopCurrentSpeechPlayback();
    const utterance = new window.SpeechSynthesisUtterance(text);
    const voice = findChineseVoice();
    utterance.lang = voice?.lang || 'zh-CN';
    if (voice) utterance.voice = voice;
    utterance.volume = Math.max(0, Math.min(1, options.volume ?? _speechVolScale));
    utterance.rate = options.rate ?? (text.length > 12 ? 0.92 : 1.0);
    utterance.pitch = options.pitch ?? 1.0;
    utterance.onend = () => {
      if (_currentUtterance === utterance) _currentUtterance = null;
      if (typeof options.onended === 'function') options.onended();
    };
    utterance.onerror = () => {
      if (_currentUtterance === utterance) _currentUtterance = null;
      if (typeof options.onerror === 'function') options.onerror();
    };
    _currentUtterance = utterance;
    window.speechSynthesis.speak(utterance);
    return utterance;
  } catch (_) {
    return null;
  }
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

  /** Play a named SFX. Legacy 'scroll_collect' still aliases 'collect'. Source node is disconnected on ended. */
  playSound(name) {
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

  /** Stop any active recorded pronunciation playback. */
  stopSpeech() {
    nextPlaybackRequestId();
    stopCurrentSpeechPlayback();
  },

  /** Play recorded Chinese audio when available. Returns the audio element or null. */
  speak(text, vocabId, options = {}) {
    if (!text) return null;
    const requestId = nextPlaybackRequestId();
    if (_audioManifest) {
      const audio = playPregenAudio(text, 'words', vocabId, options);
      return audio || handleMissingRecordedWord(text, vocabId, options);
    }
    return scheduleSpeechPlayback(requestId, () => {
      const audio = playPregenAudio(text, 'words', vocabId, options);
      return audio || handleMissingRecordedWord(text, vocabId, options);
    });
  },

  /** Play sentence recordings only. No TTS fallback for example sentences. */
  speakSentence(text, options = {}) {
    if (!text) return null;
    const requestId = nextPlaybackRequestId();
    if (_audioManifest) {
      const audio = playPregenAudio(text, 'sentences', null, options);
      return audio || handleMissingRecordedSentence(text);
    }
    return scheduleSpeechPlayback(requestId, () => {
      const audio = playPregenAudio(text, 'sentences', null, options);
      return audio || handleMissingRecordedSentence(text);
    });
  },

  /** Play recorded supporting voice-line audio when available. Returns the audio element or null. */
  speakMale(text, options = {}) {
    if (!text) return null;
    const requestId = nextPlaybackRequestId();
    if (_audioManifest) {
      const audio = playPregenAudio(text, 'cries', null, options);
      return audio || handleMissingRecordedCry(text, options);
    }
    return scheduleSpeechPlayback(requestId, () => {
      const audio = playPregenAudio(text, 'cries', null, options);
      return audio || handleMissingRecordedCry(text, options);
    });
  },

  /** Preload audio for a list of vocab items. Call before study or review. */
  preloadStageAudio(vocabList) {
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
