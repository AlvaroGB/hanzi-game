/* global __BUILD_HASH__ */
import React, { useState, useEffect, useCallback, useRef, useMemo, useDeferredValue } from 'react';
import {
  t,
  getWordTranslation as getTranslation,
  getSentenceTranslation,
  getSkillLabel,
  getStudyModeLabel,
  getStudyModeInstructions,
  toDocumentLanguage,
  subscribeToUIStringOverrides,
  UI_LANGUAGE_OPTIONS,
} from './utils/i18n.js';
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';

// Decorative background characters — curated for calligraphic beauty, never reveals the answer
const _DECO_BG_POOL = [
  '龍','鳳','雲','風','雷','霧','霜','雪','嵐',
  '禪','道','悟','靈','慧','覺','義','德','仁','禮',
  '藝','韻','華','麗','夢','鶴','蓮','劍','翔','舞',
  '權','國','戰','勝','壽','寶','魂','影','輝','曜',
  '永','飛','書','畫','墨','筆','詩','歌','琴','棋',
];
const _SESSION_BG_CHAR = _DECO_BG_POOL[Math.floor(Math.random() * _DECO_BG_POOL.length)];
function pickDecorativeBgChar(hanzi) {
  const answerChars = new Set((hanzi || '').split(''));
  if (!answerChars.has(_SESSION_BG_CHAR)) return _SESSION_BG_CHAR;
  const pool = _DECO_BG_POOL.filter(c => !answerChars.has(c));
  return pool.length > 0 ? pool[0] : _SESSION_BG_CHAR;
}

import { signInWithGoogle, signOutUser, deleteUserData, submitFeedback, isFirebaseEnabled, onUserProfile } from './firebase';
import {
  getCachedProgressEpoch, setCachedProgressEpoch, getSaveEpoch, isSaveStaleForEpoch, isProgressTombstone,
} from './utils/progressEpoch.js';
import { clearAllProgress } from './utils/progressReset.js';
import { useFirebaseAuth } from './hooks/useFirebaseAuth';
import { useAccessState } from './hooks/useAccessState';
import { useCloudSync } from './hooks/useCloudSync';
// ── Extracted constants ──
import { ALL_VOCAB, HANZI_TO_IDS, MULTI_MEANING, VOCAB_BY_ID, SYNONYM_MAP, ANTONYM_MAP, TOPIC_DEFS, TOPIC_MAP, FAMILY_MAP, FAMILY_DEFS } from './constants/vocabData.js';
import { EXAMPLE_SENTENCES } from './constants/exampleSentences.js';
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
// ── Extracted utilities ──
import { newSrsCard, sm2Update, updateSrsSkill, updateSrsSkillWithSiblings, newMultiSrsEntry, isMultiEntry, getSkillCard, getDisplayMastery, getWeakestSkill, selectStudyCardsMulti, selectFocusedSession, applyCrossWordBonus, SKILL_SRS_PARAMS, isStruggling } from './utils/srs.js';
import { preloadSentenceVocab } from './utils/sentenceVocab.js';
import { getTonePairs, getSoundConfusionPairs, getSandhiPairs, getSandhiRules } from './utils/phoneticPairs.js';
import PhoneticsDrillCard, { getPhoneticsHeaderLines } from './components/PhoneticsDrillCard.jsx';
import CharDiscCard from './components/CharDiscCard.jsx';
import WritingCard from './components/WritingCard.jsx';
import WritingQuizCard from './components/WritingQuizCard.jsx';
import WordFamilyCard from './components/WordFamilyCard.jsx';
import MeaningPrimer from './components/MeaningPrimer.jsx';
import AudioDebugFlagButton from './components/AudioDebugFlagButton.jsx';
import { findWordIndex, highlightWordInSentence } from './utils/highlightWord.js';
import {
  defaultStats,
  saveGame,
  loadGame,
  normalizeLoadedSaveData,
  canAdoptGuestSave,
  clearSave,
  resolveSignedInSave,
  setActiveSaveScope,
  setCloudLoadInProgress,
  getGuestSaveKey,
  getUserSaveKey,
  readLocalSaveData,
  readScopedStorageItem,
  writeLocalSaveData,
  writeScopedStorageItem,
  removeScopedStorageItem,
} from './utils/saveLoad.js';
import {
  getGuestBootstrapDecision,
  getGuestBootstrapScope,
  getSignedInBootstrapDecision,
} from './utils/saveBootstrapScope.js';
import { getStreak, getDailyProgress, updateStreak, addDailyMinutes, DAILY_GOAL_MINUTES } from './utils/streak.js';
// Music assets — imported as Vite assets so they are bundled into dist/assets/
// and cannot be lost from the working tree. Vite returns hashed URLs at build time.
import musicMenuStudy from './assets/music/menu-study.mp3';
import AudioSystem from './systems/AudioSystem.js';
import { getGuestDailyUsageKey } from './utils/access.js';
import { getVocabDetailNeighbors } from './utils/vocabDetail.js';
import {
  buildHskGoalForecast,
  computeHskGoalProgress,
  getDefaultHskGoalLevel,
  getLocalDateKey,
  getSimpleMasteryLabelKey,
  HSK_GOAL_LEVELS,
  upsertHskGoalHistory,
} from './utils/hskGoalProgress.js';

const SMART_TRAINING_PENDING_KEY = 'hanzi_pending_smart_training';
const SMART_TRAINING_COMPLETED_EVENT = 'smart-training-completed';
const SMART_TRAIN_SESSION_CAP = 20;
const DAILY_GOAL_STORAGE_KEY = 'hanzi_daily_goal_minutes';

// Kick off the comprehensible-input index load as soon as this (lazy) chunk
// mounts, so the sentence-pool scorer in srs.js has a live sync index by the
// time the learner reaches a sentence drill. Fire-and-forget: until it resolves,
// the scorer degrades to today's length-based ordering (never starves a drill).
preloadSentenceVocab().catch(() => {});
const UI_LANGUAGE_STORAGE_KEY = 'hanzi_ui_language';
const USER_ROLE_STORAGE_KEY = 'hanzi_user_role';
const CLASS_ID_STORAGE_KEY = 'hanzi_class_id';
const SEEN_INTRO_STORAGE_KEY = 'hanzi_seen_intro';
const VOCAB_TIP_SEEN_STORAGE_KEY = 'hanzi_vocab_tip_seen';
const AUDIO_DEBUG_ADMIN_EMAIL = 'alvaro.mieres@gmail.com';
const PRIMER_EXCLUDED_DRILL_TYPES = new Set(['grammar', 'radicalQuiz', 'phonetics', 'wordFamily', 'memoryMoment']);
const INPUT_FIRST_DRILL_TYPES = new Set(['context', 'collocation', 'charDisc']);
const INPUT_FIRST_MODES = new Set(['reading', 'listening']);

function readScopedString(baseKey, fallback, options) {
  try {
    return readScopedStorageItem(baseKey, options) ?? fallback;
  } catch {
    return fallback;
  }
}

function readScopedInt(baseKey, fallback, options) {
  const raw = readScopedString(baseKey, null, options);
  if (raw === null) return fallback;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function readScopedFlag(baseKey, fallback = false, options) {
  const raw = readScopedString(baseKey, null, options);
  if (raw === null) return fallback;
  return raw === '1' || raw === 'true';
}

function normalizeStudyModeForPrimer(mode) {
  return mode === 'recognition' ? 'reading' : mode;
}

function isPrimerEligibleCard(card) {
  return Boolean(card?.id) && !(card._drillType && PRIMER_EXCLUDED_DRILL_TYPES.has(card._drillType));
}

function getPrimerPresentation(card, studyMode, srsEntry) {
  if (card?._recoveryMode) {
    const recoveryMode = normalizeStudyModeForPrimer(card._recoveryMode);
    return {
      isNewMeaning: false,
      remapped: false,
      mode: recoveryMode,
      drillType: card?._drillType,
      skillKey: recoveryMode === 'activeRecall' || recoveryMode === 'cloze' || recoveryMode === 'collocation'
        ? 'recall'
        : recoveryMode === 'listening'
          ? 'listening'
          : recoveryMode === 'sentenceShadow' || recoveryMode === 'production'
            ? 'production'
            : 'reading',
    };
  }

  const normalizedMode = normalizeStudyModeForPrimer(studyMode);
  const isNewMeaning = (!srsEntry || srsEntry.lastSeen === 0) && isPrimerEligibleCard(card);

  if (!isNewMeaning) {
    return {
      isNewMeaning: false,
      remapped: false,
      mode: normalizedMode,
      drillType: card?._drillType,
      skillKey: normalizedMode === 'activeRecall' || normalizedMode === 'cloze' || normalizedMode === 'collocation'
        ? 'recall'
        : normalizedMode === 'listening'
          ? 'listening'
          : normalizedMode === 'sentenceShadow' || normalizedMode === 'production'
            ? 'production'
            : 'reading',
    };
  }

  if (card?._drillType) {
    if (INPUT_FIRST_DRILL_TYPES.has(card._drillType)) {
      return {
        isNewMeaning: true,
        remapped: false,
        mode: normalizedMode,
        drillType: card._drillType,
        skillKey: card._drillType === 'collocation' ? 'recall' : 'reading',
      };
    }

    return {
      isNewMeaning: true,
      remapped: true,
      mode: 'reading',
      drillType: undefined,
      skillKey: 'reading',
    };
  }

  if (INPUT_FIRST_MODES.has(normalizedMode)) {
    return {
      isNewMeaning: true,
      remapped: false,
      mode: normalizedMode,
      drillType: undefined,
      skillKey: normalizedMode === 'listening' ? 'listening' : 'reading',
    };
  }

  return {
    isNewMeaning: true,
    remapped: true,
    mode: 'reading',
    drillType: undefined,
    skillKey: 'reading',
  };
}

function getPendingStudyPrimerCard(gameState, studyCards, studyIndex, srsMap, introShownSet) {
  if (gameState !== 'study' || !studyCards?.length) return null;
  const card = studyCards[studyIndex];
  if (!card?.id) return null;
  if (!isPrimerEligibleCard(card)) return null;
  if (introShownSet?.has(studyIndex)) return null;
  const entry = srsMap?.[card.id];
  if (entry?.lastSeen > 0) return null;
  return card;
}

function getPrimaryMeaningLabel(vocab, uiLanguage) {
  return getTranslation(vocab, uiLanguage).split(/[,;]/)[0].trim();
}

function getPrimerNarrative(vocab, uiLanguage, srsMap) {
  if (!vocab) return '';

  const isSpanish = typeof uiLanguage === 'string' && uiLanguage.toLowerCase().startsWith('es');
  const isPlural = (vocab.hanzi || '').length > 1;
  const meaning = getTranslation(vocab, uiLanguage);
  const primaryMeaning = getPrimaryMeaningLabel(vocab, uiLanguage);
  let previousMeaning = '';

  if (MULTI_MEANING.has(vocab.hanzi)) {
    const studiedSiblings = (HANZI_TO_IDS[vocab.hanzi] || [])
      .filter(id => id !== vocab.id)
      .map(id => VOCAB_BY_ID[id])
      .filter(Boolean)
      .map((sibling) => {
        const srsEntry = srsMap?.[sibling.id];
        return {
          sibling,
          srsEntry,
          mastery: getDisplayMastery(srsEntry),
        };
      })
      .filter(({ srsEntry }) => srsEntry?.lastSeen > 0)
      .sort((a, b) => (
        b.mastery - a.mastery
        || (b.srsEntry?.repetitions || 0) - (a.srsEntry?.repetitions || 0)
        || (b.srsEntry?.lastSeen || 0) - (a.srsEntry?.lastSeen || 0)
      ));

    previousMeaning = getPrimaryMeaningLabel(studiedSiblings[0]?.sibling, uiLanguage);
  }

  if (previousMeaning && previousMeaning.toLowerCase() === primaryMeaning.toLowerCase()) {
    previousMeaning = '';
  }

  const pinyinNode = <span className="font-semibold text-sky-200">"{vocab.pinyin}"</span>;
  const meaningNode = <span className="font-bold text-amber-100">“{meaning}”</span>;
  const previousMeaningNode = <span className="font-bold text-amber-100">“{previousMeaning}”</span>;

  if (previousMeaning) {
    if (isSpanish) {
      return isPlural ? (
        <>
          Como ya sabes, estos hanzi se pronuncian {pinyinNode}. Además de {previousMeaningNode}, también pueden significar {meaningNode}.
        </>
      ) : (
        <>
          Como ya sabes, este hanzi se pronuncia {pinyinNode}. Además de {previousMeaningNode}, también puede significar {meaningNode}.
        </>
      );
    }

    return isPlural ? (
      <>
        As you know, these hanzi are pronounced {pinyinNode}. Apart from {previousMeaningNode}, they can also mean {meaningNode}.
      </>
    ) : (
      <>
        As you know, this hanzi is pronounced {pinyinNode}. Apart from {previousMeaningNode}, it can also mean {meaningNode}.
      </>
    );
  }

  if (isSpanish) {
    return isPlural ? (
      <>
        Estos hanzi se pronuncian {pinyinNode} y significan {meaningNode}.
      </>
    ) : (
      <>
        Este hanzi se pronuncia {pinyinNode} y significa {meaningNode}.
      </>
    );
  }

  return isPlural ? (
    <>
      These hanzi are pronounced {pinyinNode} and mean {meaningNode}.
    </>
  ) : (
    <>
      This hanzi is pronounced {pinyinNode} and means {meaningNode}.
    </>
  );
}

function getMasteryLevelLabel(level, uiLanguage) {
  const labelKey = ({
    0: 'Mastery Level: New',
    1: 'Mastery Level: Settling',
    2: 'Mastery Level: Growing',
    3: 'Mastery Level: Reliable',
    4: 'Mastery Level: Strong',
    5: 'Mastery Level: Mastered',
  })[Math.max(0, Math.min(5, Number(level) || 0))];
  return t(uiLanguage, labelKey || 'Mastery Level: New');
}

function getSimpleMasteryLabel(level, uiLanguage) {
  return t(uiLanguage, getSimpleMasteryLabelKey(level));
}

function formatGoalForecastDate(dateKey, uiLanguage) {
  if (typeof dateKey !== 'string') return dateKey;
  const [year, month, day] = dateKey.split('-').map(Number);
  if (!year || !month || !day) return dateKey;
  try {
    return new Intl.DateTimeFormat(uiLanguage === 'spanish' ? 'es-ES' : 'en-GB', {
      month: 'short',
      day: 'numeric',
    }).format(new Date(year, month - 1, day));
  } catch {
    return dateKey;
  }
}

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

// ── SFX buffer system ──
const SFX_URLS = {};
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

const playSound = (name) => AudioSystem.playSound(name);

// ============================================================
// AUDIO — delegated to shared AudioSystem singleton
// ============================================================
const preloadStageAudio = (vocabList) => AudioSystem.preloadStageAudio(vocabList);
const speakChinese = (text, vocabId) => {
  AudioSystem.init();
  AudioSystem.resume();
  return AudioSystem.speak(text, vocabId);
};
const speakSentence = (text) => {
  AudioSystem.init();
  AudioSystem.resume();
  return AudioSystem.speakSentence(text);
};
const speakChineseMale = (text) => {
  AudioSystem.init();
  AudioSystem.resume();
  return AudioSystem.speakMale(text);
};
const stopSpeech = () => AudioSystem.stopSpeech();

// ============================================================
// PROCEDURAL MUSIC ENGINE — pentatonic melodies via Web Audio API
// ============================================================
// MP3 music track pool — multiple tracks per category for variety
const MUSIC_TRACKS = {
  // Menu / study pool (gentle ambient, looping)
  'menu-study':   { file: musicMenuStudy,                  loop: true, pool: 'menu' },
  'menu-study-2': { file: '/audio/music/menu-study-2.mp3', loop: true, pool: 'menu' },
  'menu-study-3': { file: '/audio/music/menu-study-3.mp3', loop: true, pool: 'menu' },
  'menu-study-4': { file: '/audio/music/menu-study-4.mp3', loop: true, pool: 'menu' },
};
// Map game states → pool name
const STATE_TO_POOL = {
  menu: 'menu', hskSelect: 'menu',
  review: 'menu', vocabulary: 'menu', stats: 'menu', study: 'menu',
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
const AMBIENT_TRACKS = {};
const STATE_TO_AMBIENT = {};

const musicEngine = new MusicEngine();

// ============================================================
// CHINESE SPEECH RECOGNITION (Web Speech API) - Speech-based answer matching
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
  const [, setI18nRevision] = useState(0);
  // ── Password gate ──

  const [gameState, setGameState] = useState('menu');
  const [reviewData, setReviewData] = useState([]);
  const [srsMap, setSrsMap] = useState({});
  const srsMapRef = useRef(srsMap);
  srsMapRef.current = srsMap; // keep ref in sync
  const [grammarMap, setGrammarMap] = useState({});
  // Sync grammarMap to localStorage whenever it changes (avoids modifying all saveGame call sites)
  useEffect(() => {
    if (Object.keys(grammarMap).length === 0) return; // skip initial empty
    try {
      const data = readLocalSaveData();
      if (data) {
        data.grammarMap = grammarMap;
        writeLocalSaveData(data);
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
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(() => {
    return readScopedInt(DAILY_GOAL_STORAGE_KEY, 10, {
      key: getGuestSaveKey(),
      migrateLegacy: true,
    });
  });
  const [uiLanguage, setUiLanguage] = useState(() => {
    return readScopedString(UI_LANGUAGE_STORAGE_KEY, 'en', {
      key: getGuestSaveKey(),
      migrateLegacy: true,
    });
  });
  // ── Institutional role system ─────────────────────────────────────────────
  // userRole: null (customer) | 'student' | 'teacher'
  // classId: null | string (Firestore class document ID)
  const [userRole, setUserRole] = useState(() => {
    return readScopedString(USER_ROLE_STORAGE_KEY, null, {
      key: getGuestSaveKey(),
      migrateLegacy: true,
      consumeLegacy: true,
    });
  });
  const [classId, setClassId] = useState(() => {
    return readScopedString(CLASS_ID_STORAGE_KEY, null, {
      key: getGuestSaveKey(),
      migrateLegacy: true,
      consumeLegacy: true,
    });
  });
  const handleSetUserRole = (role) => {
    setUserRole(role);
    const activeKey = user?.uid ? getUserSaveKey(user.uid) : getGuestSaveKey();
    if (role) writeScopedStorageItem(USER_ROLE_STORAGE_KEY, role, { key: activeKey, removeLegacy: true });
    else removeScopedStorageItem(USER_ROLE_STORAGE_KEY, { key: activeKey, removeLegacy: true });
    // Changing away from student clears classId (fresh enrollment needed)
    if (role !== 'student') {
      setClassId(null);
      removeScopedStorageItem(CLASS_ID_STORAGE_KEY, { key: activeKey, removeLegacy: true });
    }
  };
  const handleSetClassId = (id) => {
    setClassId(id);
    const activeKey = user?.uid ? getUserSaveKey(user.uid) : getGuestSaveKey();
    if (id) writeScopedStorageItem(CLASS_ID_STORAGE_KEY, id, { key: activeKey, removeLegacy: true });
    else removeScopedStorageItem(CLASS_ID_STORAGE_KEY, { key: activeKey, removeLegacy: true });
  };
  // HSK level toggles: null = auto (linear progression), [bool,bool,bool] = custom override
  const [hskLevels, setHskLevels] = useState(null);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewRatings, setReviewRatings] = useState({});
  const [reviewRevealed, setReviewRevealed] = useState(false);
  const [reviewIntro, setReviewIntro] = useState(true);
  const [progressGoalLevel, setProgressGoalLevel] = useState(null);
  const [vocabDetail, setVocabDetail] = useState(null); // null or vocab object {hanzi,pinyin,english,hsk}
  const [vocabDetailOrigin, setVocabDetailOrigin] = useState(null); // tracks the word initially tapped from grid
  const [selectedWord, setSelectedWord] = useState(null); // null or vocab object — quick-look bottom sheet
  const [lockedWordPopup, setLockedWordPopup] = useState(null); // null or vocab object — unlock confirmation
  const [vocabLockFilter, setVocabLockFilter] = useState('unlocked'); // 'all' | 'unlocked' | 'locked'
  const [breakdownOpen, setBreakdownOpen] = useState(false); // character breakdown toggle in vocab modal
  const [vocabDetailTab, setVocabDetailTab] = useState('use'); // 'use' | 'build' | 'link' | 'track'
  const [fontReady, setFontReady] = useState(false);
  const [isEndless, setIsEndless] = useState(false);
  // ── Study flashcard state ──
  const [studyMode, setStudyMode] = useState(null); // null | study drill mode id
  const [studyCards, setStudyCards] = useState([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [studyFlipped, setStudyFlipped] = useState(false);
  const [studyTransitioning, setStudyTransitioning] = useState(false);
  const [studyResults, setStudyResults] = useState([]);
  const [studyBatches, setStudyBatches] = useState(null); // Smart Mix: array of {skill, mode, cards}
  const [studyBatchIndex, setStudyBatchIndex] = useState(0);
  const [studySmartMix, setStudySmartMix] = useState(false); // true when in Smart Mix mode
  const [studyFamilyExpanded, setStudyFamilyExpanded] = useState(false); // collapsible families on card back
  const [studyConfusExpanded, setStudyConfusExpanded] = useState(false); // collapsible confusables on card back
  const [studyUnlockAnim, setStudyUnlockAnim] = useState(null); // {vocab} when a mastery celebration is active
  const [studyNewWordIntro, setStudyNewWordIntro] = useState(null); // vocab obj when meaning primer overlay is active
  const [studyNewWordIntroFading, setStudyNewWordIntroFading] = useState(false); // true during fade-out animation
  const [studyRecoveryCard, setStudyRecoveryCard] = useState(null); // vocab obj when recovery interstitial is active
  const [studyIsFreePractice, setStudyIsFreePractice] = useState(false); // true → free practice (no daily goal credit)
  const [studyCelebration, setStudyCelebration] = useState(null); // { hanzi, label } or null
  const [studySkillFlash, setStudySkillFlash] = useState(null); // { skill } — brief skill-up indicator
  const [studyAudioToast, setStudyAudioToast] = useState(null); // transient audio feedback when playback is unavailable
  const [studyBackScrollable, setStudyBackScrollable] = useState(false);
  const [studyBackAtBottom, setStudyBackAtBottom] = useState(true);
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
  const [visionsNewWordIntro, setVisionsNewWordIntro] = useState(null); // vocab obj when new-word intro overlay is active
  const [visionsNewWordIntroFading, setVisionsNewWordIntroFading] = useState(false); // true during fade-out animation
  const [visionsRecoveryCard, setVisionsRecoveryCard] = useState(null); // vocab obj when recovery interstitial is active
  const [visionsIsFreePractice, setVisionsIsFreePractice] = useState(false); // true → free practice (no daily goal credit)
  const [visionsCelebration, setVisionsCelebration] = useState(null); // '5连胜！' or null
  const [visionsSkillFlash, setVisionsSkillFlash] = useState(null); // { skill } — brief skill-up indicator
  const [showModePicker, setShowModePicker] = useState(false); // home screen: inline mode picker under recommended card
  // ── Sentence practice state (legacy forge naming retained internally) ──
  const [sentenceExercises, setSentenceExercises] = useState([]); // array of exercise objects
  const [sentenceIndex, setSentenceIndex] = useState(0); // current exercise index
  const [sentenceResults, setSentenceResults] = useState([]); // array of { correct, exercise }
  const [sentenceForgeMode, setSentenceForgeMode] = useState(null); // 'postReview' | 'standalone' | null
  const [sentenceAnswer, setSentenceAnswer] = useState(null); // current answer state
  const [sentenceFeedback, setSentenceFeedback] = useState(null); // null | 'correct' | 'wrong'
  const [orderingPlaced, setOrderingPlaced] = useState([]); // indices of tokens placed in answer row
  const [forgeCheckpoint, setForgeCheckpoint] = useState(false); // true when showing a checkpoint every 20 exercises
  const [extensionStep, setExtensionStep] = useState(0);
  const [extensionStepFeedback, setExtensionStepFeedback] = useState(null); // null|'correct'|'wrong'
  const [extensionHadError, setExtensionHadError] = useState(false);
  const [transformPlaced, setTransformPlaced] = useState([]);
  const studyAutoPlayRef = useRef(-1);
  const studyAutoPlayTimeoutRef = useRef(null);
  const studyIntroShownRef = useRef(new Set()); // set of card indices that have already shown the new-word intro this session
  const studyPendingAdvanceRef = useRef(null); // deferred next-card advance while the mastery overlay is visible
  const studySessionStartRef = useRef(0); // timestamp when study session started (for daily minutes tracking)
  const studyCardStartRef = useRef(0);  // timestamp when current study card was shown
  const streakUpdatedRef = useRef(false); // guard: only call updateStreak once per session
  const visionsSessionStartRef = useRef(0); // timestamp when session started (for daily minutes tracking)
  const visionsCardStartRef = useRef(0);  // timestamp when current card was shown
  const forgeExerciseStartRef = useRef(0); // timestamp when current forge exercise was shown
  const correctStreakRef = useRef(0); // consecutive correct answers for micro-celebration

  const revealStudyCardAfterTransition = () => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTimeout(() => setStudyTransitioning(false), 60);
      });
    });
  };
  const ratingCountRef = useRef(0);
  const [studyResponseMs, setStudyResponseMs] = useState(null); // ms from card shown → flip (for speed indicator)
  const [vocabSearch, setVocabSearch] = useState('');
  const [vocabHskFilter, setVocabHskFilter] = useState(0); // 0=All, 1/2/3=specific HSK level
  const [masterVolume, setMasterVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_master')); return isNaN(v) ? 0.5 : v; } catch { return 0.5; } });
  const [musicVolume, setMusicVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_music')); return isNaN(v) ? 0.35 : v; } catch { return 0.35; } }); // music sub-mix (0–1)
  const [sfxVolume, setSfxVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_sfx')); return isNaN(v) ? 1.0 : v; } catch { return 1.0; } });      // sfx sub-mix: game sound effects (0–1)
  const [voiceVolume, setVoiceVolume] = useState(() => { try { const v = parseFloat(localStorage.getItem('hanzi_vol_voice')); return isNaN(v) ? 1.0 : v; } catch { return 1.0; } });  // voice sub-mix: spoken Chinese audio/TTS (0–1)
  const [musicMuted, setMusicMuted] = useState(false);
  const [swipeAnim, setSwipeAnim] = useState(null);     // null | 'exit-left' | 'exit-right' | 'enter-left' | 'enter-right'
  const swipeHintShown = useRef(false);
  const { user, authLoading } = useFirebaseAuth();
  const canDebugAudio = String(user?.email || '').trim().toLowerCase() === AUDIO_DEBUG_ADMIN_EMAIL;
  const activeSaveKey = user?.uid ? getUserSaveKey(user.uid) : getGuestSaveKey();
  const [localScopeHydrated, setLocalScopeHydrated] = useState(false);
  const {
    profile: accessProfile,
    accessLabel,
    hasPaidAccess,
    hasTeacherAccess,
    smartTrainingGate,
    recordSmartTrainingStart,
    beginCheckout,
    openCustomerPortal,
    requestMarketingDoubleOptIn,
    unsubscribeMarketing,
  } = useAccessState({ user, preferredLanguage: uiLanguage });
  const { loadFromCloud, saveToCloud } = useCloudSync();
  const [isGuest, setIsGuest] = useState(() => {
    // Auto-skip login when installed as PWA / TWA (Google Play)
    if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) return true;
    // Also detect TWA via document.referrer
    if (document.referrer.includes('android-app://')) return true;
    return false;
  });
  const [gameStats, setGameStats] = useState(defaultStats);
  const playTimeRef = useRef({ lastTick: 0 }); // for tracking timePlayed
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
  const [vocabConfusExpanded, setVocabConfusExpanded] = useState(true); // expanded confusables in vocab detail modal
  const vtGrammarTipOverlay = vtGrammarTip && (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center"
      style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }}
      onClick={() => setVtGrammarTip(false)}
    >
      <div
        className="rounded-xl p-5 w-80 max-w-[90vw]"
        style={{ background: 'linear-gradient(160deg, #1a1c24 0%, #14161e 100%)', border: '1px solid #2a3a4a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold tracking-wide text-cyan-300" style={{ fontFamily: 'Cinzel, serif' }}>{t(uiLanguage, "What's an object?")}</h3>
          <button onClick={() => setVtGrammarTip(false)} className="text-sm text-stone-500 hover:text-stone-300 transition-colors" style={{ padding: 0, background: 'none', border: 'none' }}>✕</button>
        </div>
        <div className="space-y-2.5 text-[11px] md:text-xs leading-relaxed text-stone-300">
          <p>{t(uiLanguage, 'The object is the thing or person that receives the action of the verb.')}</p>
          <div className="bg-stone-900/60 rounded-lg px-3 py-2 space-y-1.5 border border-stone-800/40">
            <p className="text-white">我 <span className="text-amber-300 font-bold">吃</span> <span className="text-cyan-300 font-medium">苹果</span>。</p>
            <p className="text-stone-500">{t(uiLanguage, 'I eat an apple.')}</p>
            <p className="text-stone-600 text-[10px]">{t(uiLanguage, 'Subject + Verb + Object')}</p>
          </div>
          <p>{t(uiLanguage, 'Some verbs can work with an object (transitive) or without one (intransitive):')}</p>
          <div className="bg-stone-900/60 rounded-lg px-3 py-2 space-y-1.5 border border-stone-800/40">
            <div>
              <p className="text-white">她 <span className="text-amber-300 font-bold">唱</span> <span className="text-cyan-300 font-medium">歌</span>。</p>
              <p className="text-stone-500 text-[10px]">{t(uiLanguage, 'She sings a song. (transitive)')}</p>
            </div>
            <div className="border-t border-stone-800/40 pt-1.5">
              <p className="text-white">她 <span className="text-amber-300 font-bold">唱</span> 得很好。</p>
              <p className="text-stone-500 text-[10px]">{t(uiLanguage, 'She sings very well. (intransitive)')}</p>
            </div>
          </div>
          <p className="text-stone-500 text-[10px]">{t(uiLanguage, 'In these examples, the verb is in gold and the object is in blue.')}</p>
        </div>
        <button onClick={() => setVtGrammarTip(false)} className="mt-4 w-full py-1.5 rounded text-xs font-bold text-cyan-200 transition-all" style={{ background: '#1a2a3a', border: '1px solid #2a3a4a' }}>{t(uiLanguage, 'Got it')}</button>
      </div>
    </div>
  );
  // ── One-time onboarding UI flags ──
  const [showVocabTooltip, setShowVocabTooltip] = useState(() => !readScopedFlag(VOCAB_TIP_SEEN_STORAGE_KEY, false, {
    key: getGuestSaveKey(),
    migrateLegacy: true,
    consumeLegacy: true,
  }));
  const [howToPlayStep, setHowToPlayStep] = useState(null); // null=hidden, 0+=current slide index
  const gameStateRef = useRef('menu');
  const vocabLongPress = useRef({ timer: null, fired: false });
  const buildWordAudioDebugPayload = useCallback((vocab, uiLocation = 'study') => {
    if (!vocab?.id && !vocab?.hanzi) return null;
    return {
      recordingType: 'word',
      vocabId: vocab?.id ?? null,
      hanzi: vocab?.hanzi || '',
      pinyin: vocab?.pinyin || '',
      english: vocab?.english || '',
      uiLocation,
    };
  }, []);
  const buildSentenceAudioDebugPayload = useCallback((sentence, sourceVocab = null, uiLocation = 'study') => {
    if (!sentence?.zh) return null;
    return {
      recordingType: 'sentence',
      sentenceText: sentence.zh,
      pinyin: sentence.py || '',
      english: sentence.en || '',
      hanzi: sourceVocab?.hanzi || '',
      vocabId: sourceVocab?.id ?? null,
      sourceWordId: sourceVocab?.id ?? null,
      uiLocation,
    };
  }, []);

  const applyLoadedSave = useCallback((data) => {
    if (!data?.srsMap) {
      setSrsMap({});
      setGameStats(defaultStats());
      setHskLevels(null);
      setGrammarMap({});
      return;
    }
    setSrsMap(data.srsMap);
    setGameStats(data.stats || defaultStats());
    setHskLevels(Array.isArray(data.hskLevels) ? data.hskLevels : null);
    setGrammarMap(data.grammarMap || {});
    setProgressGoalLevel(null);
  }, []);

  // Mobile/responsive state
  const [isMobile, setIsMobile] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const [isPortrait, setIsPortrait] = useState(false);
  const [vvHeight, setVvHeight] = useState(() => {
    if (typeof window === 'undefined') return 0;
    return Math.round(window.visualViewport?.height || window.innerHeight || 0);
  });
  const isMobileRef = useRef(false);
  const allowedDiscoveryHskLevels = useMemo(() => {
    if (Array.isArray(hskLevels) && hskLevels.some(Boolean)) {
      return hskLevels
        .map((enabled, index) => (enabled ? index + 1 : null))
        .filter(Boolean);
    }
    return [1];
  }, [hskLevels]);
  const smartStudyDrillData = useMemo(() => ({
    nounMW: NOUN_MW,
    mwDefs: MW_DEFS,
    antonymMap: ANTONYM_MAP,
    vocabById: VOCAB_BY_ID,
    exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN,
    phoneticsUnlocked: true,
    tonePairs: getTonePairs(VOCAB_BY_ID),
    soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
    sandhiUnlocked: true,
    sandhiPairs: getSandhiPairs(VOCAB_BY_ID),
    sandhiRules: getSandhiRules(VOCAB_BY_ID),
    collocationPairs: COLLOCATION_PAIRS,
    confusableMap: CONFUSABLE_MAP,
    radicalDefs: RADICAL_DEFS,
    getRadicalsForChar,
    familyDefs: FAMILY_DEFS,
    allowedDiscoveryHskLevels,
  }), [allowedDiscoveryHskLevels]);
  const isTabletRef = useRef(false);
  // CSS pixel offset for "below HUD" — computed from canvas→screen scale
  // Safe area insets (in canvas-space pixels) for HUD positioning
  // Flat vocab list ref for keyboard navigation in vocab detail modal
  const flatVocabListRef = useRef([]);
  const isVocabularyScreen = gameState === 'vocabulary';
  const teacherMapUnlocked = userRole === 'teacher' && hasTeacherAccess;
  const isVocabStudied = useCallback((v) => teacherMapUnlocked || srsMap[v.id]?.lastSeen > 0, [teacherMapUnlocked, srsMap]);
  const deferredVocabSearch = useDeferredValue(vocabSearch);
  const deferredVocabHskFilter = useDeferredValue(vocabHskFilter);
  const deferredVocabTypeFilter = useDeferredValue(vocabTypeFilter);
  const deferredVocabTopicFilter = useDeferredValue(vocabTopicFilter);
  const deferredVocabSort = useDeferredValue(vocabSort);
  const deferredVocabLockFilter = useDeferredValue(vocabLockFilter);
  const vocabularyViewModel = useMemo(() => {
    if (!isVocabularyScreen) return null;

    const firstSmartTrainingCompleted = Boolean(loadGame()?.firstSmartTrainingCompleted);
    const searchLower = deferredVocabSearch.toLowerCase().trim();
    const searchNorm = stripTones(deferredVocabSearch.trim());
    const mapUnlocked = teacherMapUnlocked || firstSmartTrainingCompleted;
    const totalStudied = teacherMapUnlocked ? ALL_VOCAB.length : ALL_VOCAB.filter(isVocabStudied).length;

    let filtered = ALL_VOCAB.slice();
    if (deferredVocabLockFilter === 'unlocked') filtered = filtered.filter(isVocabStudied);
    if (deferredVocabLockFilter === 'locked') filtered = filtered.filter(v => !isVocabStudied(v));
    if (deferredVocabHskFilter === -1) filtered = filtered.filter(v => v.hsk === 0);
    else if (deferredVocabHskFilter > 0) filtered = filtered.filter(v => v.hsk === deferredVocabHskFilter);
    if (deferredVocabTypeFilter) filtered = filtered.filter(v => v.type === deferredVocabTypeFilter);
    if (deferredVocabTopicFilter) filtered = filtered.filter(v => v.topics && v.topics.includes(deferredVocabTopicFilter));
    if (searchLower) {
      filtered = filtered.filter(v =>
        v.hanzi.includes(searchLower) ||
        v.english.toLowerCase().includes(searchLower) ||
        getTranslation(v, uiLanguage).toLowerCase().includes(searchLower) ||
        stripTones(v.pinyin).includes(searchNorm)
      );
    }

    const getSortScore = (v) => {
      const entry = srsMap[v.id];
      if (!entry) return 0;
      if (isMultiEntry(entry)) {
        const r = entry.recall;
        const g = entry.reading;
        const l = entry.listening;
        return ((r.repetitions + g.repetitions + l.repetitions) / 3) * 1000
          + ((r.easeFactor + g.easeFactor + l.easeFactor) / 3) * 100
          + ((r.interval + g.interval + l.interval) / 3);
      }
      return (entry.repetitions || 0) * 1000 + (entry.easeFactor || 2.5) * 100 + (entry.interval || 0);
    };

    if (deferredVocabSort === 'alpha') filtered.sort((a, b) => a.pinyin.localeCompare(b.pinyin));
    else if (deferredVocabSort === 'alpha-desc') filtered.sort((a, b) => b.pinyin.localeCompare(a.pinyin));
    else if (deferredVocabSort === 'mastery') filtered.sort((a, b) => getSortScore(a) - getSortScore(b) || a.pinyin.localeCompare(b.pinyin));
    else if (deferredVocabSort === 'mastery-desc') filtered.sort((a, b) => getSortScore(b) - getSortScore(a) || a.pinyin.localeCompare(b.pinyin));

    const byLevel = {};
    for (const v of filtered) {
      const lvl = v.hsk ?? 1;
      if (!byLevel[lvl]) byLevel[lvl] = [];
      byLevel[lvl].push(v);
    }
    const levels = Object.keys(byLevel).sort((a, b) => (a === '0' ? 99 : a) - (b === '0' ? 99 : b));
    const flatVocabList = levels.flatMap(lvl => byLevel[lvl]);

    const hskTotals = {};
    for (const v of ALL_VOCAB) {
      const lvl = v.hsk ?? 1;
      hskTotals[lvl] = (hskTotals[lvl] || 0) + 1;
    }

    const hskStudied = {};
    for (const v of ALL_VOCAB) {
      if (isVocabStudied(v)) {
        const lvl = v.hsk ?? 1;
        hskStudied[lvl] = (hskStudied[lvl] || 0) + 1;
      }
    }

    const studiedTypes = [];
    const typeCounts = {};
    for (const v of teacherMapUnlocked ? ALL_VOCAB : ALL_VOCAB.filter(isVocabStudied)) {
      if (!v.type) continue;
      typeCounts[v.type] = (typeCounts[v.type] || 0) + 1;
    }
    for (const type of Object.keys(typeCounts)) studiedTypes.push(type);
    studiedTypes.sort((a, b) => (typeCounts[b] || 0) - (typeCounts[a] || 0));

    return {
      mapUnlocked,
      totalStudied,
      searchLower,
      filtered,
      byLevel,
      levels,
      flatVocabList,
      hskTotals,
      hskStudied,
      studiedTypes,
      typeCounts,
    };
  }, [
    isVocabularyScreen,
    teacherMapUnlocked,
    isVocabStudied,
    deferredVocabSearch,
    deferredVocabHskFilter,
    deferredVocabTypeFilter,
    deferredVocabTopicFilter,
    deferredVocabSort,
    deferredVocabLockFilter,
    srsMap,
    uiLanguage,
  ]);

  useEffect(() => {
    flatVocabListRef.current = vocabularyViewModel?.flatVocabList || [];
  }, [vocabularyViewModel]);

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

  useEffect(() => {
    setActiveSaveScope(user?.uid ? { uid: user.uid } : {});
  }, [user?.uid]);

  useEffect(() => {
    setLocalScopeHydrated(false);

    setDailyGoalMinutes(readScopedInt(DAILY_GOAL_STORAGE_KEY, 10, {
      key: activeSaveKey,
      migrateLegacy: true,
    }));
    setUiLanguage(readScopedString(UI_LANGUAGE_STORAGE_KEY, 'en', {
      key: activeSaveKey,
      migrateLegacy: true,
    }));
    setUserRole(readScopedString(USER_ROLE_STORAGE_KEY, null, {
      key: activeSaveKey,
      migrateLegacy: true,
      consumeLegacy: true,
    }));
    setClassId(readScopedString(CLASS_ID_STORAGE_KEY, null, {
      key: activeSaveKey,
      migrateLegacy: true,
      consumeLegacy: true,
    }));
    setShowVocabTooltip(!readScopedFlag(VOCAB_TIP_SEEN_STORAGE_KEY, false, {
      key: activeSaveKey,
      migrateLegacy: true,
      consumeLegacy: true,
    }));
    setLocalScopeHydrated(true);
  }, [activeSaveKey]);

  // Track which save scope has been hydrated so a guest bootstrap does not
  // suppress the later signed-in bootstrap for the real Google account.
  const loadedSaveScopeRef = useRef(null);
  useEffect(() => {
    if (!user) {
      loadedSaveScopeRef.current = null;
      setCloudLoadInProgress(false);
      return;
    }
    const { shouldHydrate, nextScope } = getSignedInBootstrapDecision(loadedSaveScopeRef.current, user.uid);
    if (!shouldHydrate) return;
    let cancelled = false;
    loadedSaveScopeRef.current = nextScope;
    const userSaveKey = getUserSaveKey(user.uid);
    const guestSaveKey = getGuestSaveKey();
    const localUserSave = loadGame({ key: userSaveKey });
    const guestSave = loadGame({ key: guestSaveKey });
    const canClaimGuestSave = canAdoptGuestSave({
      guestSave,
      currentSrsMap: srsMapRef.current,
    });

    const pushResolvedSaveToCloud = async (resolvedSave) => {
      if (!resolvedSave?.srsMap) return;
      // Clear-progress fence: never push a blob stamped below the account's
      // current epoch — it's pre-wipe residue (the Firestore rules would reject
      // it anyway). See src/utils/progressEpoch.js.
      if (isSaveStaleForEpoch(resolvedSave, getCachedProgressEpoch())) return;
      try {
        await saveToCloud(user.uid, resolvedSave);
      } catch (error) {
        console.warn('Cloud save failed:', error);
        window.dispatchEvent(new CustomEvent('cloud-save-error'));
      }
    };

    const adoptFallbackLocalSave = async () => {
      // Post-clear (epoch > 0): legacy/guest leftovers are unstamped pre-wipe
      // blobs by definition — adopting one here would resurrect wiped progress
      // and re-upload it. A cleared account starts fresh.
      if (getCachedProgressEpoch() > 0) {
        applyLoadedSave(null);
        return false;
      }
      const migratedLegacySave = loadGame({ key: userSaveKey, allowLegacy: true });
      if (migratedLegacySave) {
        applyLoadedSave(migratedLegacySave);
        await pushResolvedSaveToCloud(migratedLegacySave);
        return true;
      }

      if (canClaimGuestSave && guestSave) {
        applyLoadedSave(guestSave);
        writeLocalSaveData(guestSave, { key: userSaveKey });
        clearSave({ key: guestSaveKey, deleteCloud: false });
        await pushResolvedSaveToCloud(guestSave);
        return true;
      }

      applyLoadedSave(null);
      return false;
    };

    setCloudLoadInProgress(true);

    loadFromCloud(user.uid)
      .then(async (cloudRawData) => {
        if (cancelled) return;

        const cloudSave = normalizeLoadedSaveData(cloudRawData, { key: userSaveKey });
        // ── Clear-progress epoch gate (mirrors MinimalApp's merge gate) ──────
        // The effective epoch folds in the fetched cloud blob's stamp, so a
        // tombstone speaks for itself even before the profile listener runs.
        // Either side stamped below it is pre-wipe residue and is dropped; a
        // dropped local slate also wipes this device's progress keys so the
        // residue can't linger and re-adopt later.
        const epoch = Math.max(
          getCachedProgressEpoch(), getSaveEpoch(cloudSave), getSaveEpoch(localUserSave),
        );
        setCachedProgressEpoch(epoch);
        const cloudGated = (isProgressTombstone(cloudSave)
          || (cloudSave && isSaveStaleForEpoch(cloudSave, epoch))) ? null : cloudSave;
        let localGated = localUserSave;
        if (localUserSave && isSaveStaleForEpoch(localUserSave, epoch)) {
          try { clearAllProgress(); } catch { /* best-effort */ }
          localGated = null;
        }
        const {
          resolvedSave,
          shouldCacheLocally,
          shouldSyncToCloud,
        } = resolveSignedInSave({
          localSave: localGated,
          cloudSave: cloudGated,
        });

        if (!resolvedSave) {
          await adoptFallbackLocalSave();
          return;
        }

        applyLoadedSave(resolvedSave);
        if (Object.keys(resolvedSave.srsMap || {}).length > 0) {
          writeScopedStorageItem(SEEN_INTRO_STORAGE_KEY, '1', { key: userSaveKey, removeLegacy: true });
        }
        if (shouldCacheLocally) {
          writeLocalSaveData(resolvedSave, { key: userSaveKey });
        }
        if (shouldSyncToCloud) {
          await pushResolvedSaveToCloud(resolvedSave);
        }
      })
      .catch(async () => {
        if (cancelled) return;
        if (localUserSave) {
          applyLoadedSave(localUserSave);
          return;
        }
        await adoptFallbackLocalSave();
      })
      .finally(() => {
        setCloudLoadInProgress(false);
      });

    return () => {
      cancelled = true;
      setCloudLoadInProgress(false);
    };
  }, [applyLoadedSave, loadFromCloud, saveToCloud, user]);

  // Clear-progress epoch listener (legacy-UI parity with MinimalApp): cache the
  // account's progressEpoch from the live users/{uid} profile, and when it BUMPS
  // mid-session — another device just ran "clear all progress" — wipe this
  // device's local progress and reload. The legacy UI's state is scattered
  // across many pieces (srsMap, streak, menus), so a reload is the only clean
  // wipe. The first snapshot after subscribing is catch-up, never a wipe.
  const epochSeenProfileRef = useRef(false);
  const epochPrevRef = useRef(0);
  useEffect(() => {
    if (!user?.uid) { epochSeenProfileRef.current = false; epochPrevRef.current = 0; return undefined; }
    epochSeenProfileRef.current = false;
    const unsub = onUserProfile(user.uid, (profile) => {
      const epoch = Number(profile?.progressEpoch) || 0;
      const prev = epochPrevRef.current;
      setCachedProgressEpoch(epoch);
      const isLiveBump = epochSeenProfileRef.current && epoch > prev;
      epochSeenProfileRef.current = true;
      epochPrevRef.current = epoch;
      if (isLiveBump) {
        setCloudLoadInProgress(true); // no push may race the wipe before reload
        try { clearAllProgress(); } catch { /* best-effort */ }
        window.location.reload();
      }
    });
    return unsub;
  }, [user?.uid]);

  // Auto-load local save when entering as guest via PWA/TWA auto-skip
  useEffect(() => {
    const { shouldHydrate, nextScope } = getGuestBootstrapDecision(loadedSaveScopeRef.current, {
      isGuest,
      uid: user?.uid ?? null,
    });
    if (shouldHydrate) {
      loadedSaveScopeRef.current = nextScope;
      applyLoadedSave(loadGame({ key: getGuestSaveKey() }));
    }
  }, [applyLoadedSave, isGuest, user]);

  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);

  // Record the timestamp each time the home screen is opened (used for "last opened today" Study recommendation)
  useEffect(() => {
    if (gameState === 'menu') {
      try { localStorage.setItem('hanzi_last_open', String(Date.now())); } catch {}
    }
  }, [gameState]);

  // Reset flip cards when entering skill select

  // Listening mode auto-play — trigger once per card when conditions are met
  useEffect(() => {
    if (studyAutoPlayTimeoutRef.current) {
      clearTimeout(studyAutoPlayTimeoutRef.current);
      studyAutoPlayTimeoutRef.current = null;
    }
    if (studyMode === 'listening' && !studyFlipped && !studyNewWordIntro && !studyUnlockAnim && studyCards[studyIndex] && studyAutoPlayRef.current !== studyIndex) {
      studyAutoPlayRef.current = studyIndex;
      const cardToSpeak = studyCards[studyIndex];
      studyAutoPlayTimeoutRef.current = setTimeout(() => {
        studyAutoPlayTimeoutRef.current = null;
        if (gameState === 'study' && !studyNewWordIntro && !studyUnlockAnim) speakChinese(cardToSpeak.hanzi, cardToSpeak.id);
      }, 400);
    }
    return () => {
      if (studyAutoPlayTimeoutRef.current) {
        clearTimeout(studyAutoPlayTimeoutRef.current);
        studyAutoPlayTimeoutRef.current = null;
      }
    };
  }, [gameState, studyIndex, studyMode, studyFlipped, studyNewWordIntro, studyUnlockAnim, studyCards[studyIndex]?.id]); // eslint-disable-line react-hooks/exhaustive-deps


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

  // Shared audio system — sync music and ambient state
  useEffect(() => {
    AudioSystem.playMusic(gameState, 0);
    AudioSystem.setAmbientForState(gameState, 0);
  }, [gameState]);

  // Browsers require a user gesture to unlock AudioContext.
  // This one-time listener resumes it on the first click/touch.
  useEffect(() => {
    const unlockAudio = () => {
      document.removeEventListener('click', unlockAudio, true);
      document.removeEventListener('touchstart', unlockAudio, true);
      AudioSystem.init();
      AudioSystem.resume();
    };
    document.addEventListener('click', unlockAudio, true);
    document.addEventListener('touchstart', unlockAudio, true);
    return () => {
      document.removeEventListener('click', unlockAudio, true);
      document.removeEventListener('touchstart', unlockAudio, true);
    };
  }, []);

  // Sync volume — also persist to localStorage so sliders survive page reload
  useEffect(() => { AudioSystem.setVolume('master', masterVolume); try { localStorage.setItem('hanzi_vol_master', masterVolume); } catch {} }, [masterVolume]);
  useEffect(() => { AudioSystem.setVolume('music', musicVolume); try { localStorage.setItem('hanzi_vol_music', musicVolume); } catch {} }, [musicVolume]);
  useEffect(() => { AudioSystem.setVolume('sfx', sfxVolume); try { localStorage.setItem('hanzi_vol_sfx', sfxVolume); } catch {} }, [sfxVolume]);
  useEffect(() => { AudioSystem.setSpeechVolume(voiceVolume); try { localStorage.setItem('hanzi_vol_voice', voiceVolume); } catch {} }, [voiceVolume]);
  useEffect(() => { AudioSystem.setMuted(musicMuted); }, [musicMuted]);
  useEffect(() => {
    if (!localScopeHydrated) return;
    writeScopedStorageItem(UI_LANGUAGE_STORAGE_KEY, uiLanguage, { key: activeSaveKey, removeLegacy: true });
    if (typeof document !== 'undefined') document.documentElement.lang = toDocumentLanguage(uiLanguage);
  }, [activeSaveKey, localScopeHydrated, uiLanguage]);
  useEffect(() => {
    if (!localScopeHydrated) return;
    writeScopedStorageItem(DAILY_GOAL_STORAGE_KEY, String(dailyGoalMinutes), { key: activeSaveKey, removeLegacy: true });
  }, [activeSaveKey, dailyGoalMinutes, localScopeHydrated]);
  useEffect(() => {
    if (!localScopeHydrated) return;
    if (userRole) writeScopedStorageItem(USER_ROLE_STORAGE_KEY, userRole, { key: activeSaveKey, removeLegacy: true });
    else removeScopedStorageItem(USER_ROLE_STORAGE_KEY, { key: activeSaveKey, removeLegacy: true });
  }, [activeSaveKey, localScopeHydrated, userRole]);
  useEffect(() => {
    if (!localScopeHydrated) return;
    if (classId) writeScopedStorageItem(CLASS_ID_STORAGE_KEY, classId, { key: activeSaveKey, removeLegacy: true });
    else removeScopedStorageItem(CLASS_ID_STORAGE_KEY, { key: activeSaveKey, removeLegacy: true });
  }, [activeSaveKey, classId, localScopeHydrated]);
  useEffect(() => subscribeToUIStringOverrides(() => {
    setI18nRevision((v) => v + 1);
  }), []);

  // Cleanup music on unmount
  useEffect(() => () => { AudioSystem.destroy(); }, []);

  // Auto-dismiss vocabulary long-press tooltip after 3 seconds on first visit
  useEffect(() => {
    if (gameState === 'vocabulary' && showVocabTooltip) {
      const timer = setTimeout(() => {
        setShowVocabTooltip(false);
        writeScopedStorageItem(VOCAB_TIP_SEEN_STORAGE_KEY, '1', { key: activeSaveKey, removeLegacy: true });
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [activeSaveKey, gameState, showVocabTooltip]);

  // Recovery card: show interstitial when a struggling word comes up in Study
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gameState !== 'study' || !studyCards.length) { setStudyRecoveryCard(null); return; }
    const card = studyCards[studyIndex];
    if (!card?.id) return;
    const entry = srsMap[card.id];
    if (entry && isStruggling(entry) && !entry.recoveryShown) {
      setStudyRecoveryCard(card);
    } else {
      setStudyRecoveryCard(null);
    }
  }, [studyIndex, studyCards, gameState]); // srsMap intentionally omitted — we only re-check on card/index change

  // Clear intro-shown set when a new session begins (studyCards array replaced)
  useEffect(() => { studyIntroShownRef.current.clear(); }, [studyCards]);

  // Meaning primer: show a calm introduction before the first scored encounter.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (gameState !== 'study' || !studyCards.length) { setStudyNewWordIntro(null); return; }
    const card = getPendingStudyPrimerCard(gameState, studyCards, studyIndex, srsMap, studyIntroShownRef.current);
    if (!card) return;
    studyIntroShownRef.current.add(studyIndex);
    setStudyUnlockAnim(null);
    setStudyNewWordIntro(card);
  }, [studyIndex, studyCards, gameState]); // srsMap intentionally omitted

  // Word reveal overlays should feel sequential, never layered over previous card audio.
  useEffect(() => {
    if (!studyNewWordIntro && !studyUnlockAnim) return;
    if (studyAutoPlayTimeoutRef.current) {
      clearTimeout(studyAutoPlayTimeoutRef.current);
      studyAutoPlayTimeoutRef.current = null;
    }
    stopSpeech();
  }, [studyNewWordIntro, studyUnlockAnim]);

  // Streak + daily minutes: run once when a Visions session completes
  useEffect(() => {
    const done = studyResults.length >= studyCards.length && studyCards.length > 0;
    if (done && !streakUpdatedRef.current) {
      streakUpdatedRef.current = true;
      // Only Smart Train sessions count toward streak + daily goal
      if (!visionsIsFreePractice) {
        updateStreak({ key: activeSaveKey });
        const elapsedMs = visionsSessionStartRef.current > 0 ? Date.now() - visionsSessionStartRef.current : 0;
        if (elapsedMs > 10000) addDailyMinutes(elapsedMs / 60000, { key: activeSaveKey }); // ignore <10s (accidental)
      }
    }
    if (!done) streakUpdatedRef.current = false;
  }, [activeSaveKey, visionsResults.length, visionsCards.length, visionsIsFreePractice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track session start time and reset correct streak when a new session begins
  useEffect(() => {
    if (visionsResults.length === 0 && visionsCards.length > 0 && gameState === 'visions') {
      visionsSessionStartRef.current = Date.now();
      correctStreakRef.current = 0;
    }
  }, [visionsResults.length, visionsCards.length, gameState]); // eslint-disable-line react-hooks/exhaustive-deps

  // Track session start time and reset correct streak when a new session begins
  useEffect(() => {
    if (studyResults.length === 0 && studyCards.length > 0 && gameState === 'study') {
      studySessionStartRef.current = Date.now();
      correctStreakRef.current = 0;
    }
  }, [studyResults.length, studyCards.length, gameState]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const done = studyResults.length >= studyCards.length && studyCards.length > 0;
    if (!done || studyIsFreePractice) return;

    const saveKey = user?.uid ? getUserSaveKey(user.uid) : getGuestSaveKey();
    const currentSave = loadGame({ key: saveKey, allowLegacy: Boolean(user?.uid) });
    const hasCompletedFirstSmartSession = Boolean(currentSave?.firstSmartTrainingCompleted);

    let isPending = false;
    try {
      isPending = readScopedStorageItem(SMART_TRAINING_PENDING_KEY, {
        key: activeSaveKey,
        migrateLegacy: true,
        consumeLegacy: true,
      }) === '1';
    } catch {}

    if (!hasCompletedFirstSmartSession) {
      saveGame(srsMap, undefined, undefined, { firstSmartTrainingCompleted: true });
      window.dispatchEvent(new Event(SMART_TRAINING_COMPLETED_EVENT));
    }

    if (!isPending) return;

    try {
      removeScopedStorageItem(SMART_TRAINING_PENDING_KEY, { key: activeSaveKey, removeLegacy: true });
    } catch {}

    if (user?.uid) {
      recordSmartTrainingStart?.().catch((error) => {
        console.warn('Failed to record smart training usage:', error);
      });
      return;
    }

    try {
      const key = getGuestDailyUsageKey();
      const nextCount = Number(localStorage.getItem(key) || 0) + 1;
      localStorage.setItem(key, String(nextCount));
      window.dispatchEvent(new Event('smart-training-usage-updated'));
    } catch {}
  }, [activeSaveKey, gameState, recordSmartTrainingStart, studyCards.length, studyIsFreePractice, studyResults.length, user?.uid]);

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

  useEffect(() => {
    const handleStudySpacebar = (e) => {
      if (e.code !== 'Space') return;
      if (gameState !== 'study') return;
      if (studyFlipped || studyTransitioning || studyNewWordIntro || studyUnlockAnim) return;

      const target = e.target;
      const tagName = target?.tagName?.toLowerCase?.();
      if (
        target?.isContentEditable ||
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        tagName === 'button'
      ) {
        return;
      }

      e.preventDefault();
      setStudyResponseMs(studyCardStartRef.current > 0 ? Date.now() - studyCardStartRef.current : null);
      setStudyFlipped(true);
    };

    window.addEventListener('keydown', handleStudySpacebar);
    return () => window.removeEventListener('keydown', handleStudySpacebar);
  }, [gameState, studyFlipped, studyTransitioning, studyNewWordIntro, studyUnlockAnim]);

  useEffect(() => {
    if (gameState !== 'study') return undefined;
    let timeoutId = null;
    const handleAudioFailure = () => {
      setStudyAudioToast(t(uiLanguage, 'Audio unavailable on this device.'));
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => setStudyAudioToast(null), 2200);
    };
    window.addEventListener('audio-playback-failed', handleAudioFailure);
    return () => {
      window.removeEventListener('audio-playback-failed', handleAudioFailure);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [gameState, uiLanguage]);

  useEffect(() => {
    if (gameState !== 'study' || !studyFlipped || studyTransitioning) {
      setStudyBackScrollable(false);
      setStudyBackAtBottom(true);
      return undefined;
    }

    let cleanup = () => {};
    const rafId = requestAnimationFrame(() => {
      const backScroller = document.querySelector('.study-card-back .study-back-scroll');
      if (!backScroller) {
        setStudyBackScrollable(false);
        setStudyBackAtBottom(true);
        return;
      }

      const updateScrollState = () => {
        const hasOverflow = (backScroller.scrollHeight - backScroller.clientHeight) > 18;
        const atBottom = !hasOverflow || (backScroller.scrollTop + backScroller.clientHeight >= backScroller.scrollHeight - 10);
        setStudyBackScrollable(hasOverflow);
        setStudyBackAtBottom(atBottom);
      };

      updateScrollState();
      backScroller.addEventListener('scroll', updateScrollState, { passive: true });
      window.addEventListener('resize', updateScrollState);
      cleanup = () => {
        backScroller.removeEventListener('scroll', updateScrollState);
        window.removeEventListener('resize', updateScrollState);
      };
    });

    return () => {
      cancelAnimationFrame(rafId);
      cleanup();
    };
  }, [gameState, studyFlipped, studyTransitioning, studyIndex, studyMode, vvHeight]);

  // ============================================================
  // MOBILE DETECTION & RESPONSIVE SIZING
  // ============================================================
  useEffect(() => {
    const recalcDimensions = () => {
      const mobile = (
        window.matchMedia('(pointer: coarse)').matches &&
        !window.matchMedia('(hover: hover)').matches
      ) || window.innerWidth < 768;
      setIsMobile(mobile);
      isMobileRef.current = mobile;
      const tablet = mobile && window.innerWidth >= 768;
      setIsTablet(tablet);
      isTabletRef.current = tablet;
      setIsPortrait(window.innerHeight > window.innerWidth);
      setVvHeight(Math.round(window.visualViewport?.height || window.innerHeight || 0));
    };
    recalcDimensions();
    const handleOrientationChange = () => setTimeout(recalcDimensions, 100);
    const visualViewport = window.visualViewport;
    window.addEventListener('resize', recalcDimensions);
    window.addEventListener('orientationchange', handleOrientationChange);
    visualViewport?.addEventListener('resize', recalcDimensions);
    visualViewport?.addEventListener('scroll', recalcDimensions);
    return () => {
      window.removeEventListener('resize', recalcDimensions);
      window.removeEventListener('orientationchange', handleOrientationChange);
      visualViewport?.removeEventListener('resize', recalcDimensions);
      visualViewport?.removeEventListener('scroll', recalcDimensions);
    };
  }, []);

  // Desktop canvas ResizeObserver — keeps canvas pixel buffer in sync with actual rendered wrapper size

  // ============================================================
  // SKILL SELECT SCREEN (Mobile-friendly grid layout)
  // ============================================================
  // Responsive container: mobile fills entire screen, desktop fills viewport with skill bar below
  const landscapeContainer = isMobile ? "w-screen h-[100dvh]" : "w-full max-w-[800px] lg:max-w-[960px] mx-auto";
  const landscapeStyle = isMobile ? {} : {
    maxHeight: '100dvh',
  };


  // Auth loading screen (skip for auto-guest in PWA/TWA)
  if (authLoading && !isGuest) {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-4" style={{ padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)' }}>
        <h1 className="text-3xl font-bold text-amber-400" style={{ textShadow: '0 0 30px rgba(255,200,0,0.5)' }}>汉字侠</h1>
        <div className="text-stone-400 text-sm">{t(uiLanguage, 'Loading...')}</div>
      </div>
    );
  }

  const enterGuestMode = () => {
    setIsGuest(true);
    loadedSaveScopeRef.current = getGuestBootstrapScope();
    setActiveSaveScope({});
    applyLoadedSave(loadGame({ key: getGuestSaveKey() }));
  };

  const handleGoogleSignIn = () => {
    if (!isFirebaseEnabled) return;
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
  };

  // Login gate — require Google sign-in (guests bypass)
  if (!user && !isGuest) {
    return (
      <div className="w-screen h-[100dvh] bg-slate-900 flex flex-col items-center justify-center gap-8" style={{ padding: 'calc(28px + env(safe-area-inset-top, 0px)) calc(24px + env(safe-area-inset-right, 0px)) calc(28px + env(safe-area-inset-bottom, 0px)) calc(24px + env(safe-area-inset-left, 0px))' }}>
        <div className="text-center max-w-md">
          <h1 className="text-4xl md:text-5xl lg:text-7xl xl:text-8xl font-bold text-amber-400 mb-2" style={{ textShadow: '0 0 30px rgba(255,200,0,0.5)' }}>汉字侠</h1>
          <p className="text-amber-200 text-lg lg:text-2xl xl:text-3xl">Hanzi Samurai</p>
          <p className="text-stone-500 text-sm lg:text-base mt-1">HSK 1–3 and Beyond • <SlotCounter target={ALL_VOCAB.length} duration={1400} /> {t(uiLanguage, 'Meanings')}</p>
          <p className="text-stone-300 text-sm lg:text-base mt-5 leading-relaxed">
            {t(uiLanguage, 'Start in under a minute. You can begin as a guest now and sign in later when you want sync.')}
          </p>
        </div>
        <div className="w-full max-w-md grid gap-3">
          <button
            onClick={enterGuestMode}
            className="w-full text-left px-5 py-4 rounded-2xl transition-all"
            style={{
              background: 'linear-gradient(135deg, rgba(200,160,80,0.22) 0%, rgba(120,72,14,0.28) 100%)',
              border: '1px solid rgba(236,190,82,0.55)',
              boxShadow: '0 10px 30px rgba(0,0,0,0.28)',
            }}
          >
            <div className="text-amber-100 font-bold text-base">{t(uiLanguage, 'Start as Guest')}</div>
            <div className="text-stone-300 text-sm mt-1">{t(uiLanguage, 'Saved on this device. Best for trying the app right away.')}</div>
          </button>
          <button
            onClick={handleGoogleSignIn}
            disabled={!isFirebaseEnabled}
            className="w-full text-left px-5 py-4 rounded-2xl transition-all disabled:cursor-not-allowed"
            style={{
              background: isFirebaseEnabled ? 'rgba(255,255,255,0.96)' : 'rgba(255,255,255,0.12)',
              border: `1px solid ${isFirebaseEnabled ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.18)'}`,
              boxShadow: isFirebaseEnabled ? '0 10px 30px rgba(0,0,0,0.22)' : 'none',
              opacity: isFirebaseEnabled ? 1 : 0.65,
            }}
          >
            <div className="flex items-center gap-3 text-slate-800 font-bold text-base">
              <svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
              {t(uiLanguage, 'Sign in with Google')}
            </div>
            <div className="text-slate-500 text-sm mt-1">
              {isFirebaseEnabled
                ? t(uiLanguage, 'Sync across your devices and keep a cloud backup.')
                : t(uiLanguage, 'Sign-in is unavailable right now, but guest mode still works.')}
            </div>
          </button>
        </div>
      </div>
    );
  }


  // ============================================================
  // HSK LEVEL SELECTION (shown on new game before intro)
  // ============================================================
  if (gameState === 'hskSelect') {
    const hskData = [
      { level: 1, label: '初', title: t(uiLanguage, 'Start fresh with HSK 1'), subtitle: t(uiLanguage, 'Beginner'), totalWords: 497, color: '#4a8a2e', bgColor: '#1a2e12', borderColor: '#5a9a3e', desc: t(uiLanguage, 'Essential words for daily life') },
      { level: 2, label: '中', title: t(uiLanguage, 'Build from HSK 1 to HSK 2'), subtitle: t(uiLanguage, 'Intermediate'), totalWords: 1245, color: '#2e7a9a', bgColor: '#12222e', borderColor: '#3e8aaa', desc: t(uiLanguage, 'HSK 1 + 2 — expand your conversation') },
      { level: 3, label: '高', title: t(uiLanguage, 'Build from HSK 2 to HSK 3'), subtitle: t(uiLanguage, 'Advanced'), totalWords: 2194, color: '#9a2e7a', bgColor: '#2e1228', borderColor: '#aa3e8a', desc: t(uiLanguage, 'HSK 1 + 2 + 3 — full vocabulary') },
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
      const now = Date.now();
      if (chosenLevels) {
        const maxLevel = chosenLevels[2] ? 3 : chosenLevels[1] ? 2 : 1;
        if (maxLevel >= 2) {
          for (const v of ALL_VOCAB) {
            if (v.hsk < maxLevel) {
              const preloadEntry = newMultiSrsEntry();
              preloadEntry.lastSeen = now;
              preloadSrs[v.id] = preloadEntry;
            }
          }
        }
      }
      const freshStats = defaultStats();
      setSrsMap(preloadSrs);
      setGameStats(freshStats);
      setGrammarMap({});
      setProgressGoalLevel(null);
      saveGame(preloadSrs, freshStats, chosenLevels, {
        grammarMap: {},
        hskGoalHistory: {},
        firstSmartTrainingCompleted: false,
      });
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
          {isPortrait && <p style={{ fontSize: '10px', color: '#6a5a4a', letterSpacing: '0.2em', textTransform: 'uppercase', marginBottom: '8px' }}>{t(uiLanguage, 'Preparing for')}</p>}
          <h1 style={{
            fontFamily: '"Noto Serif SC", serif',
            fontSize: isPortrait ? '24px' : '20px',
            color: '#c8a050',
            letterSpacing: '0.08em',
            textShadow: '0 2px 12px rgba(200,160,60,0.2)',
          }}>
            {isPortrait ? '词汇等级' : `词汇等级 — ${t(uiLanguage, 'Select Your Target Level')}`}
          </h1>
          {isPortrait && <p style={{ fontSize: '11px', color: '#7a6a55', marginTop: '4px', letterSpacing: '0.05em' }}>{t(uiLanguage, "Select the HSK level you're aiming for")}</p>}
          <div style={{ width: '60px', height: '1px', background: 'linear-gradient(90deg, transparent, #5a4a3a, transparent)', margin: isPortrait ? '12px auto 0' : '8px auto 0' }} />
        </div>

        <div
          className="px-4"
          style={{
            width: '100%',
            maxWidth: isPortrait ? '320px' : '680px',
            marginBottom: isPortrait ? '14px' : '12px',
            animation: 'fadeInUp 0.8s ease-out 0.1s both',
          }}
        >
          <div
            style={{
              border: '1px solid #2a2018',
              borderRadius: '12px',
              background: 'linear-gradient(160deg, #17110d 0%, #120d0a 100%)',
              padding: isPortrait ? '12px' : '10px 12px',
            }}
          >
            <div style={{ fontSize: '10px', color: '#9a8a6a', letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: '8px', fontWeight: 700 }}>
              {t(uiLanguage, 'Learn in')}
            </div>
            <div className="flex items-center gap-2">
              {UI_LANGUAGE_OPTIONS.map(({ code, label }) => (
                <button
                  key={code}
                  onClick={() => setUiLanguage(code)}
                  className="flex-1 rounded-lg transition-all"
                  style={{
                    background: uiLanguage === code ? '#2d4a5a' : '#1a120c',
                    color: uiLanguage === code ? '#e0f0ff' : '#8a7a6a',
                    border: `1px solid ${uiLanguage === code ? '#4a7a8a' : '#2a1a12'}`,
                    padding: isPortrait ? '10px 0' : '8px 0',
                    fontSize: '12px',
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                  }}
                >
                  {t(uiLanguage, label)}
                </button>
              ))}
            </div>
            <p style={{ fontSize: '10px', color: '#6f6050', marginTop: '8px', lineHeight: 1.5 }}>
              {t(uiLanguage, 'Choose English or Spanish for meanings and examples.')}
            </p>
          </div>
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
                      {h.title}
                    </span>
                    <span style={{ fontSize: '10px', color: isIncluded ? '#8a7a6a' : '#3a3025', transition: 'color 0.3s' }}>
                      HSK {h.level} · {h.subtitle} · {h.totalWords} words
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
            {t(uiLanguage, 'Auto-progression')}
            <span style={{ display: 'block', fontSize: '9px', color: '#5a4a3a', marginTop: '1px' }}>
              {t(uiLanguage, 'Unlock levels as you advance — recommended')}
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
                {t(uiLanguage, 'Begin').toUpperCase()}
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
          {t(uiLanguage, 'You can change this later in Settings')}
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
      <>
      <MainMenu
        srsMap={srsMap}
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
        setGameState={setGameState}
        setSrsMap={setSrsMap}
        setHskLevels={setHskLevels}
        setStudyMode={setStudyMode}
        setStudyCards={setStudyCards}
        setStudyIndex={setStudyIndex}
        setStudyFlipped={setStudyFlipped}
        setStudyTransitioning={setStudyTransitioning}
        setStudyResults={setStudyResults}
        studyAutoPlayRef={studyAutoPlayRef}
        studyCardStartRef={studyCardStartRef}
        setStudySmartMix={setStudySmartMix}
        setStudyBatches={setStudyBatches}
        setStudyBatchIndex={setStudyBatchIndex}
        setStudyFamilyExpanded={setStudyFamilyExpanded}
        setStudyConfusExpanded={setStudyConfusExpanded}
        setStudyUnlockAnim={setStudyUnlockAnim}
        setFeedbackSource={setFeedbackSource}
        setFeedbackCardCtx={setFeedbackCardCtx}
        setShowFeedback={setShowFeedback}
        setFeedbackText={setFeedbackText}
        setFeedbackSent={setFeedbackSent}
        setIsGuest={setIsGuest}
        setGameStats={setGameStats}
        signInWithGoogle={signInWithGoogle}
        signOutUser={signOutUser}
        deleteUserData={deleteUserData}
        NOUN_MW={NOUN_MW}
        MW_DEFS={MW_DEFS}
        ANTONYM_MAP={ANTONYM_MAP}
        VOCAB_BY_ID={VOCAB_BY_ID}
        EXAMPLE_SENTENCES={EXAMPLE_SENTENCES}
        WORD_BREAKDOWN={WORD_BREAKDOWN}
        setStudyIsFreePractice={setStudyIsFreePractice}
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
        userRole={userRole}
        classId={classId}
        onRoleChange={handleSetUserRole}
        onClassIdSet={handleSetClassId}
        dailyGoalMinutes={dailyGoalMinutes}
        setDailyGoalMinutes={setDailyGoalMinutes}
        uiLanguage={uiLanguage}
        setUiLanguage={setUiLanguage}
        accessProfile={accessProfile}
        accessLabel={accessLabel}
        hasPaidAccess={hasPaidAccess}
        hasTeacherAccess={hasTeacherAccess}
        smartTrainingGate={smartTrainingGate}
        onRecordSmartTrainingStart={recordSmartTrainingStart}
        onStartCheckout={beginCheckout}
        onOpenCustomerPortal={openCustomerPortal}
        onRequestMarketingOptIn={requestMarketingDoubleOptIn}
        onUnsubscribeMarketing={unsubscribeMarketing}
      />
      {/* Feedback modal — must render at menu level since MainMenu returns early */}
      {showFeedback && (
        <div className="fixed inset-0 flex items-center justify-center z-[200]" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowFeedback(false)}>
          <div className="rounded-xl p-5 w-80 max-w-[90vw]" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>{t(uiLanguage, 'Send Feedback')}</h3>
              <button onClick={() => setShowFeedback(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
            </div>
            {feedbackSent ? (
              <div className="text-center py-4">
                <p style={{ fontSize: '24px', marginBottom: '8px' }}>🙏</p>
                <p style={{ fontSize: '12px', color: '#a0d0b0', marginBottom: '4px' }}>{t(uiLanguage, 'Thanks for your feedback!')}</p>
        <p style={{ fontSize: '12px', color: '#b89d73', lineHeight: 1.5, fontWeight: 500 }}>{t(uiLanguage, 'Your message has been sent.')}</p>
                <button onClick={() => setShowFeedback(false)} className="mt-4 px-4 py-1.5 rounded text-xs font-bold" style={{ background: '#3a2a1a', color: '#c8a050', border: '1px solid #4a3a2a' }}>{t(uiLanguage, 'Close')}</button>
              </div>
            ) : (
              <>
                <p style={{ fontSize: '13px', color: '#ccb792', marginBottom: '10px', lineHeight: 1.6, fontWeight: 500 }}>Bug reports, ideas, or anything on your mind — we read every message.</p>
                <textarea
                  value={feedbackText} onChange={e => setFeedbackText(e.target.value)}
                  placeholder="Write your feedback here..." rows={4}
                  className="w-full rounded-lg text-xs resize-none focus:outline-none"
                  style={{ background: '#1a120c', color: '#d4c4a0', border: '1px solid #3a2a1a', padding: '10px 12px', fontFamily: 'inherit', lineHeight: 1.6 }}
                  autoFocus autoComplete="off" data-lpignore="true" data-form-type="other"
                />
                <div className="flex items-center justify-between mt-3">
                  <span style={{ fontSize: '11px', color: '#9f8057', fontWeight: 500 }}>{feedbackText.length}/1000</span>
                  <button
                    onClick={() => {
                      if (!feedbackText.trim() || feedbackText.length > 1000) return;
                      submitFeedback({
                        uid: user?.uid ?? null, text: feedbackText.trim(), appVersion: BUILD_HASH,
                        source: feedbackSource,
                        words: Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length,
                        hsk: hskLevels ? hskLevels.map((on, i) => on ? i + 1 : null).filter(Boolean).join('+') : 'auto',
                        platform: isMobile ? 'mobile' : 'desktop',
                        displayName: user?.displayName || (isGuest ? 'guest' : 'anon'),
                      }).then(() => setFeedbackSent(true)).catch(err => { console.error('Feedback submit failed:', err); alert('Failed to send. Please try again.'); });
                    }}
                    disabled={!feedbackText.trim() || feedbackText.length > 1000}
                    className="px-5 py-1.5 rounded text-xs font-bold transition-all"
                    style={{ background: feedbackText.trim() && feedbackText.length <= 1000 ? '#a52422' : '#2a1a12', color: feedbackText.trim() && feedbackText.length <= 1000 ? '#f5e6d0' : '#8b6d45', border: 'none', cursor: feedbackText.trim() && feedbackText.length <= 1000 ? 'pointer' : 'not-allowed' }}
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
    const {
      mapUnlocked,
      totalStudied,
      searchLower,
      filtered,
      byLevel,
      levels,
      hskTotals,
      hskStudied,
      studiedTypes,
      typeCounts,
    } = vocabularyViewModel || {};
    const isStudied = isVocabStudied;
    const getTypeBadgeLabel = (type, short = false) => {
      const raw = TYPE_STYLES[type]?.label;
      if (!raw) return type || '';
      const [hanzi, ...rest] = raw.split(' ');
      const englishLabel = rest.join(' ');
      const localized = t(uiLanguage, englishLabel);
      return short ? localized : `${hanzi} ${localized}`;
    };
    const getTopicLabel = (topicId) => t(uiLanguage, TOPIC_DEFS[topicId]?.name || topicId);
    const getRegisterLabel = (register) => t(uiLanguage, register);
    const hasActiveVocabFilter = Boolean(
      vocabHskFilter !== 0 ||
      vocabTypeFilter ||
      vocabTopicFilter ||
      vocabLockFilter !== 'unlocked'
    );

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
              <button onClick={() => setVocabTab('words')} className={`px-3 md:px-4 lg:px-5 py-1 md:py-1.5 lg:py-2 rounded-full text-xs md:text-sm lg:text-base font-semibold transition-all duration-150 ${vocabTab === 'words' ? 'bg-stone-700 text-amber-400 shadow-sm' : 'text-stone-500 hover:text-stone-300'}`}>{t(uiLanguage, 'Words')}</button>
              <button onClick={() => setVocabTab('grammar')} className={`px-3 md:px-4 lg:px-5 py-1 md:py-1.5 lg:py-2 rounded-full text-xs md:text-sm lg:text-base font-semibold transition-all duration-150 ${vocabTab === 'grammar' ? 'bg-stone-700 text-violet-400 shadow-sm' : 'text-stone-500 hover:text-stone-300'}`}>{t(uiLanguage, 'Grammar')}</button>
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
            </div>
          </div>

          {/* ── Zone 2: Search + inline HSK/Type filters (mobile) ── */}
          {vocabTab === 'words' && (
            <div className="flex items-center gap-1.5 md:block">
              <div className="relative flex-1 min-w-0 md:flex-initial">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="absolute left-2.5 md:left-3 lg:left-4 top-1/2 -translate-y-1/2 w-3.5 h-3.5 md:w-4 md:h-4 lg:w-5 lg:h-5 text-stone-600 pointer-events-none"><path fillRule="evenodd" d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z" clipRule="evenodd" /></svg>
                <input
                  type="search"
                  placeholder={t(uiLanguage, 'Search')}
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
                  {vocabHskFilter === -1 ? t(uiLanguage, 'Extra') : vocabHskFilter > 0 ? `HSK ${vocabHskFilter}` : 'HSK'}<span className="text-[8px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabHskFilter} onChange={(e) => setVocabHskFilter(Number(e.target.value))} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value={0}>{t(uiLanguage, 'All HSK')}</option>
                  <option value={1}>HSK 1</option>
                  <option value={2}>HSK 2</option>
                  <option value={3}>HSK 3</option>
                  <option value={-1}>{t(uiLanguage, 'Extra')}</option>
                </select>
              </div>
              {/* Type pill — inline on mobile, hidden on md+ */}
              {studiedTypes?.length > 0 && (() => {
                const activeAccent = vocabTypeFilter && TYPE_STYLES[vocabTypeFilter]?.accent;
                return (
                  <div className="relative shrink-0 md:hidden">
                    <div className={`pointer-events-none flex items-center gap-0.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border transition-all duration-150 ${vocabTypeFilter ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`} style={activeAccent ? { borderColor: activeAccent + '60', color: activeAccent, backgroundColor: activeAccent + '15' } : undefined}>
                      {vocabTypeFilter ? (getTypeBadgeLabel(vocabTypeFilter, true) || vocabTypeFilter) : t(uiLanguage, 'All Types')}<span className="text-[8px] ml-0.5 opacity-60">▾</span>
                    </div>
                    <select value={vocabTypeFilter} onChange={(e) => setVocabTypeFilter(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                      <option value="">{t(uiLanguage, 'All Types')}</option>
                      {studiedTypes.map(t => (
                        <option key={t} value={t}>{(getTypeBadgeLabel(t, true) || t)} ({typeCounts[t]})</option>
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
                  {vocabHskFilter === -1 ? t(uiLanguage, 'Extra') : vocabHskFilter > 0 ? `HSK ${vocabHskFilter}` : t(uiLanguage, 'All HSK')}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabHskFilter} onChange={(e) => setVocabHskFilter(Number(e.target.value))} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value={0}>{t(uiLanguage, 'All HSK')}</option>
                  <option value={1}>HSK 1</option>
                  <option value={2}>HSK 2</option>
                  <option value={3}>HSK 3</option>
                  <option value={-1}>{t(uiLanguage, 'Extra')}</option>
                </select>
              </div>

              {/* Type filter pill — desktop only (mobile has it inline with search) */}
              {studiedTypes?.length > 0 && (() => {
                const activeAccent = vocabTypeFilter && TYPE_STYLES[vocabTypeFilter]?.accent;
                return (
                  <div className="relative shrink-0 hidden md:block">
                    <div className={`pointer-events-none flex items-center gap-1 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabTypeFilter ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`} style={activeAccent ? { borderColor: activeAccent + '60', color: activeAccent, backgroundColor: activeAccent + '15' } : undefined}>
                      {vocabTypeFilter ? (getTypeBadgeLabel(vocabTypeFilter, true) || vocabTypeFilter) : t(uiLanguage, 'All Types')}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                    </div>
                    <select value={vocabTypeFilter} onChange={(e) => setVocabTypeFilter(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                      <option value="">{t(uiLanguage, 'All Types')}</option>
                      {studiedTypes.map(t => (
                        <option key={t} value={t}>{(getTypeBadgeLabel(t, true) || t)} ({typeCounts[t]})</option>
                      ))}
                    </select>
                  </div>
                );
              })()}

              {/* Topic filter pill */}
              <div className="relative shrink-0">
                <div className={`pointer-events-none flex items-center gap-1 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabTopicFilter ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-800/60 border-stone-700/30 text-stone-400'}`}>
                  {vocabTopicFilter ? `${TOPIC_DEFS[vocabTopicFilter]?.icon || ''} ${getTopicLabel(vocabTopicFilter)}` : t(uiLanguage, 'All Topics')}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabTopicFilter} onChange={(e) => setVocabTopicFilter(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value="">{t(uiLanguage, 'All Topics')}</option>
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
                  {{ default: t(uiLanguage, 'Unsorted'), alpha: 'A → Z', 'alpha-desc': 'Z → A', 'mastery-desc': t(uiLanguage, 'Best ↓'), mastery: t(uiLanguage, 'Weak ↓') }[vocabSort]}<span className="text-[8px] md:text-[9px] lg:text-[10px] ml-0.5 opacity-60">▾</span>
                </div>
                <select value={vocabSort} onChange={(e) => setVocabSort(e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer w-full">
                  <option value="default">{t(uiLanguage, 'Unsorted')}</option>
                  <option value="alpha">A → Z</option>
                  <option value="alpha-desc">Z → A</option>
                  <option value="mastery-desc">{t(uiLanguage, 'Best ↓')}</option>
                  <option value="mastery">{t(uiLanguage, 'Weak ↓')}</option>
                </select>
              </div>

              {/* Lock toggle pill */}
              <button
                onClick={() => setVocabLockFilter(f => f === 'unlocked' ? 'locked' : f === 'locked' ? 'all' : 'unlocked')}
                className={`shrink-0 px-2.5 md:px-3 lg:px-4 py-1 md:py-1.5 lg:py-2 rounded-full text-[11px] md:text-xs lg:text-sm font-medium border transition-all duration-150 ${vocabLockFilter === 'all' ? 'bg-stone-800/60 border-stone-700/30 text-stone-500 hover:text-stone-300' : vocabLockFilter === 'unlocked' ? 'bg-amber-500/15 border-amber-500/40 text-amber-300' : 'bg-stone-700/40 border-stone-500/40 text-stone-300'}`}
                title={vocabLockFilter === 'all' ? t(uiLanguage, 'Showing all words') : vocabLockFilter === 'unlocked' ? t(uiLanguage, 'Showing unlocked only') : t(uiLanguage, 'Showing locked only')}
              >{vocabLockFilter === 'all' ? `🌐 ${t(uiLanguage, 'See all')}` : vocabLockFilter === 'unlocked' ? `🔓 ${t(uiLanguage, 'See unlocked')}` : `🔒 ${t(uiLanguage, 'See locked')}`}</button>

              {/* Clear + results count (when filters active) */}
              {(vocabSearch || vocabHskFilter > 0 || vocabTypeFilter || vocabTopicFilter) && (
                <button
                  onClick={() => { setVocabSearch(''); setVocabHskFilter(0); setVocabTypeFilter(''); setVocabTopicFilter(''); setVocabSort('default'); setVocabLockFilter('unlocked'); }}
                  className="shrink-0 text-stone-500 hover:text-stone-300 text-[11px] md:text-xs lg:text-sm transition-colors whitespace-nowrap order-first"
                >{t(uiLanguage, 'Clear')}</button>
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
                if (teacherMapUnlocked) return true;
                const ids = HANZI_TO_IDS[hanzi];
                return ids ? ids.some(id => srsMap[id]?.lastSeen > 0) : srsMap[hanzi]?.lastSeen > 0;
              };
              const isTopicUnlocked = (t) => teacherMapUnlocked || totalStudied >= t.wordsRequired;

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
                    <div className={`${theme.label} text-[10px] md:text-xs lg:text-sm font-bold mb-1`}>{t(uiLanguage, 'Pattern')}</div>
                    <div className="text-stone-300 text-xs md:text-sm lg:text-base font-medium" style={{ fontFamily: "'Cinzel', serif" }}>{g.pattern}</div>
                  </div>
                  <div>
                    <div className={`${theme.label} text-[10px] md:text-xs lg:text-sm font-bold mb-1`}>{t(uiLanguage, 'Tip')}</div>
                    <div className="text-stone-400 text-[10px] md:text-sm lg:text-base leading-relaxed">{g.tip}</div>
                  </div>
                  {g.examples?.length > 0 && (
                    <div>
                      <div className={`${theme.label} text-[10px] md:text-xs lg:text-sm font-bold mb-1`}>{t(uiLanguage, 'Examples')}</div>
                      <div className="space-y-1.5 md:space-y-2 lg:space-y-3">
                        {g.examples.map((ex, i) => (
                          <div key={i} className="bg-stone-900/50 rounded-md px-2.5 md:px-3 lg:px-4 py-1.5 md:py-2 lg:py-3 flex items-start gap-2 lg:gap-3">
                            <div className="shrink-0 mt-0.5 flex items-start gap-1">
                              <button
                                onClick={(e) => { e.stopPropagation(); speakSentence(ex.zh); }}
                                className={`w-6 h-6 md:w-8 md:h-8 lg:w-10 lg:h-10 rounded-full ${theme.btn} flex items-center justify-center text-[10px] md:text-sm lg:text-base transition-colors`}
                              ><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 md:w-4 md:h-4 lg:w-5 lg:h-5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                              <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, null, 'grammar-modal-example')} style={{ marginTop: '1px' }} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-white text-sm md:text-base lg:text-lg font-medium" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ex.zh}</div>
                              <div className={`${theme.py} text-[10px] md:text-xs lg:text-sm`}>{ex.py}</div>
                              <div className="text-stone-500 text-[10px] md:text-xs lg:text-sm">{getSentenceTranslation(ex, uiLanguage)}</div>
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
                            : <div className="text-stone-700 text-[10px] md:text-xs lg:text-sm">{t(uiLanguage, 'Study {count} more words to unlock', { count: remaining })}</div>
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
                          : <div className="text-stone-700 text-[10px] md:text-xs lg:text-sm">{t(uiLanguage, 'Study this word to unlock')}</div>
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
                      <option value={0}>{t(uiLanguage, 'All HSK')}</option>
                      <option value={1}>HSK 1</option>
                      <option value={2}>HSK 2</option>
                      <option value={3}>HSK 3</option>
                    </select>
                    <select
                      value={grammarFilter}
                      onChange={(e) => setGrammarFilter(e.target.value)}
                      className="bg-stone-800/60 border border-stone-700/40 rounded-md px-1.5 md:px-3 lg:px-4 py-0.5 md:py-1.5 lg:py-2 text-[10px] md:text-sm lg:text-base text-stone-400 focus:outline-none focus:border-amber-500/40 transition-colors cursor-pointer"
                    >
                      <option value="all">{t(uiLanguage, 'All Types')}</option>
                      <option value="topics">{t(uiLanguage, 'Patterns')}</option>
                      <option value="particles">{t(uiLanguage, 'Particles')}</option>
                      <option value="prepositions">{t(uiLanguage, 'Prepositions')}</option>
                    </select>
                    {(grammarHskFilter > 0 || grammarFilter !== 'all') && (
                      <button
                        onClick={() => { setGrammarHskFilter(0); setGrammarFilter('all'); }}
                        className="text-stone-600 hover:text-stone-400 text-[9px] md:text-sm lg:text-base transition-colors ml-auto"
                      >{t(uiLanguage, 'Clear')}</button>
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
            ) : (
            /* ===== WORDS TAB ===== */
            !mapUnlocked ? (
              <div className="max-w-md mx-auto flex flex-col items-center justify-center text-center py-8 px-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold tracking-[0.18em] uppercase mb-4" style={{ color: '#f5d28a', background: 'rgba(200,160,80,0.10)', border: '1px solid rgba(200,160,80,0.22)' }}>
                  <span>🔒</span>
                  {t(uiLanguage, 'Locked for now')}
                </div>
                <h3 className="text-xl md:text-2xl font-bold text-stone-200 mb-2">{t(uiLanguage, 'Your first completed Smart Session unlocks the map')}</h3>
                <p className="text-sm md:text-base text-stone-400 leading-relaxed max-w-sm">
                  {t(uiLanguage, 'Finish your first Smart Session all the way through to unlock the Mind Map and start tracking your progress here.')}
                </p>
                <div className="grid grid-cols-3 gap-2 w-full mt-6">
                  {ALL_VOCAB.filter(v => v.hsk === 1).slice(0, 3).map(v => (
                    <div
                      key={v.id}
                      className="rounded-xl border px-2 py-3"
                      style={{ background: 'rgba(28,22,17,0.92)', borderColor: 'rgba(200,160,80,0.18)' }}
                    >
                      <div className="text-[28px] md:text-[32px] font-bold text-stone-200" style={{ fontFamily: "'Noto Serif SC', serif" }}>{v.hanzi}</div>
                      <div className="text-[11px] md:text-xs text-amber-300 mt-1 truncate">{v.pinyin}</div>
                      <div className="text-[11px] md:text-xs text-stone-500 mt-1 truncate">{getTranslation(v, uiLanguage)}</div>
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => setGameState('menu')}
                  className="mt-6 px-5 py-3 rounded-xl font-semibold transition-all hover:brightness-110 active:scale-95"
                  style={{
                    background: 'linear-gradient(135deg, rgba(200,160,80,0.22) 0%, rgba(120,72,14,0.28) 100%)',
                    border: '1px solid rgba(236,190,82,0.45)',
                    color: '#f5e8cc',
                  }}
                >
                  {t(uiLanguage, 'Go finish your first Smart Session')}
                </button>
                <p className="text-xs text-stone-500 mt-3">{t(uiLanguage, 'Come back once you complete it.')}</p>
              </div>
            ) : filtered.length === 0 ? (
              searchLower ? (
                <div className="flex flex-col items-center justify-center h-full text-stone-500">
                  <p className="text-sm">{t(uiLanguage, 'No words match your search')}</p>
                </div>
              ) : hasActiveVocabFilter ? (
                <div className="max-w-md mx-auto flex flex-col items-center justify-center text-center py-10 px-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold tracking-[0.18em] uppercase mb-4" style={{ color: '#f5d28a', background: 'rgba(200,160,80,0.10)', border: '1px solid rgba(200,160,80,0.22)' }}>
                    <span>◌</span>
                    {t(uiLanguage, 'Nothing here yet')}
                  </div>
                  <h3 className="text-xl md:text-2xl font-bold text-stone-200 mb-2">{t(uiLanguage, 'No words match this filter yet')}</h3>
                  <p className="text-sm md:text-base text-stone-400 leading-relaxed max-w-sm">
                    {t(uiLanguage, 'Try another HSK level or clear the filters to see the words you have already met.')}
                  </p>
                  <button
                    onClick={() => {
                      setVocabHskFilter(0);
                      setVocabTypeFilter('');
                      setVocabTopicFilter('');
                      setVocabLockFilter('unlocked');
                      setVocabSort('default');
                    }}
                    className="mt-6 px-5 py-3 rounded-xl font-semibold transition-all hover:brightness-110 active:scale-95"
                    style={{
                      background: 'linear-gradient(135deg, rgba(200,160,80,0.22) 0%, rgba(120,72,14,0.28) 100%)',
                      border: '1px solid rgba(236,190,82,0.45)',
                      color: '#f5e8cc',
                    }}
                  >
                    {t(uiLanguage, 'Clear filters')}
                  </button>
                </div>
              ) : (
                <div className="max-w-md mx-auto flex flex-col items-center justify-center text-center py-8 px-4">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-semibold tracking-[0.18em] uppercase mb-4" style={{ color: '#f5d28a', background: 'rgba(200,160,80,0.10)', border: '1px solid rgba(200,160,80,0.22)' }}>
                    <span>🔒</span>
                    {t(uiLanguage, 'Locked for now')}
                  </div>
                  <h3 className="text-xl md:text-2xl font-bold text-stone-200 mb-2">{t(uiLanguage, 'Your first session unlocks the map')}</h3>
                  <p className="text-sm md:text-base text-stone-400 leading-relaxed max-w-sm">
                    {t(uiLanguage, 'You will learn a few core HSK 1 words first. After that, this library starts filling in with your progress.')}
                  </p>
                  <div className="grid grid-cols-3 gap-2 w-full mt-6">
                    {ALL_VOCAB.filter(v => v.hsk === 1).slice(0, 3).map(v => (
                      <div
                        key={v.id}
                        className="rounded-xl border px-2 py-3"
                        style={{ background: 'rgba(28,22,17,0.92)', borderColor: 'rgba(200,160,80,0.18)' }}
                      >
                        <div className="text-[28px] md:text-[32px] font-bold text-stone-200" style={{ fontFamily: "'Noto Serif SC', serif" }}>{v.hanzi}</div>
                        <div className="text-[11px] md:text-xs text-amber-300 mt-1 truncate">{v.pinyin}</div>
                        <div className="text-[11px] md:text-xs text-stone-500 mt-1 truncate">{getTranslation(v, uiLanguage)}</div>
                      </div>
                    ))}
                  </div>
                  <button
                    onClick={() => setGameState('menu')}
                    className="mt-6 px-5 py-3 rounded-xl font-semibold transition-all hover:brightness-110 active:scale-95"
                    style={{
                      background: 'linear-gradient(135deg, rgba(200,160,80,0.22) 0%, rgba(120,72,14,0.28) 100%)',
                      border: '1px solid rgba(236,190,82,0.45)',
                      color: '#f5e8cc',
                    }}
                  >
                    {t(uiLanguage, 'Go start your first session')}
                  </button>
                  <p className="text-xs text-stone-500 mt-3">{t(uiLanguage, 'Come back here once you have met a few words.')}</p>
                </div>
              )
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
                            <div className={`text-xs md:text-sm lg:text-base xl:text-lg leading-tight truncate ${studied ? 'text-stone-400' : 'text-stone-600'}`}>{getTranslation(v, uiLanguage)}</div>
                            {!studied && (
                              <div className="text-stone-600 text-[7px] md:text-xs lg:text-sm mt-0.5">{t(uiLanguage, 'tap to unlock')}</div>
                            )}
                            {/* Desktop mastery button — pointer:fine devices only */}
                            {studied && (
                              <button
                                className="absolute bottom-1 right-1 hidden [@media(hover:hover)]:flex items-center justify-center text-stone-600 hover:text-stone-400 transition-colors"
                                style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.65rem', lineHeight: 1, padding: '2px' }}
                                onClick={(e) => { e.stopPropagation(); setBreakdownOpen(false); setVocabDetailOrigin(v); setVocabDetail(v); }}
                                title={t(uiLanguage, 'View mastery details')}
                              >◎</button>
                            )}
                            {/* Type + annotation indicators */}
                            <div className="flex justify-center items-center gap-1 mt-0.5 md:mt-1.5 lg:mt-2 flex-wrap">
                              {v.type && TYPE_STYLES[v.type] && (
                                <span className={`text-[7px] md:text-xs lg:text-sm px-1 md:px-2 lg:px-2.5 py-px md:py-0.5 rounded ${TYPE_STYLES[v.type].bg}`}>
                                  {getTypeBadgeLabel(v.type, true)}
                                </span>
                              )}
                              {SEPARABLE_VERBS.has(v.hanzi) && <span className="text-[7px] md:text-xs lg:text-sm text-violet-400/80 font-medium" title={t(uiLanguage, 'Separable verb')}>{t(uiLanguage, 'Separable')}</span>}
                              {SYNONYM_MAP.has(v.id) && <span className="text-[7px] md:text-xs lg:text-sm text-amber-500/70 font-medium" title={t(uiLanguage, 'Has alternate form')}>{t(uiLanguage, 'Variant')}</span>}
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
                  <span className="text-violet-300 font-bold text-sm md:text-lg">💡 {t(uiLanguage, 'Grammar Tip')}</span>
                  <span className="text-violet-400/60 text-xs md:text-sm">离合词</span>
                </div>
                <button onClick={() => setGrammarTipOpen(null)} className="text-stone-600 hover:text-stone-400 text-xs md:text-base transition-colors">✕</button>
              </div>
              <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4 text-stone-300 text-xs md:text-sm leading-relaxed">
                <div>
                  <h3 className="text-violet-300 font-bold text-sm md:text-lg mb-1 md:mb-2">{t(uiLanguage, 'Separable Verbs (离合词)')}</h3>
                  <p className="text-stone-400">{t(uiLanguage, 'These are verb-object compounds that look like single words but can be split apart in certain grammar patterns. The verb and object separate when other elements need to go between them.')}</p>
                </div>
                <div>
                  <h4 className="text-violet-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">{t(uiLanguage, 'Common Split Patterns')}</h4>
                  <div className="space-y-1.5 md:space-y-2">
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + 了 + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, 'Past tense: 吃了饭 (ate), 见了面 (met)')}</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + 过 + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, 'Experience: 见过面 (have met), 结过婚 (been married)')}</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + 不/不了 + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, "Inability: 睡不着觉 (can't sleep), 帮不了忙 (can't help)")}</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-violet-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>V + modifier + O</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, 'Insert quantity/adjective: 唱一首歌 (sing a song), 生他的气 (angry at him)')}</p>
                    </div>
                  </div>
                </div>
                <div>
                  <h4 className="text-violet-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">{t(uiLanguage, 'Key Rule')}</h4>
                  <p className="text-stone-400">{t(uiLanguage, 'You cannot put 了 after the whole word. Say 吃了饭, not 吃饭了. The aspect marker goes between the verb and object.')}</p>
                </div>
                <div className="bg-violet-950/40 border border-violet-500/20 rounded px-2.5 md:px-4 py-2 md:py-3">
                  <p className="text-violet-300/70 text-xs md:text-sm">{t(uiLanguage, 'Tip: When you see a Separable badge on a word, try making sentences where you split it — this is key to sounding natural in Chinese!')}</p>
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
                  <span className="text-amber-300 font-bold text-sm md:text-lg">💡 {t(uiLanguage, 'Grammar Tip')}</span>
                  <span className="text-amber-400/60 text-xs md:text-sm">词语变体</span>
                </div>
                <button onClick={() => setGrammarTipOpen(null)} className="text-stone-600 hover:text-stone-400 text-xs md:text-base transition-colors">✕</button>
              </div>
              <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4 text-stone-300 text-xs md:text-sm leading-relaxed">
                <div>
                  <h3 className="text-amber-300 font-bold text-sm md:text-lg mb-1 md:mb-2">{t(uiLanguage, 'Word Variants (词语变体)')}</h3>
                  <p className="text-stone-400">{t(uiLanguage, 'Chinese words often exist in short and long forms. Both are correct — the short form tends to be more casual and spoken, while the long form is clearer and more common in writing.')}</p>
                </div>
                <div>
                  <h4 className="text-amber-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">{t(uiLanguage, 'Common Patterns')}</h4>
                  <div className="space-y-1.5 md:space-y-2">
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-amber-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>{t(uiLanguage, 'Dropping a character')}</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, '记得→记 (remember), 觉得→觉 (feel), 认识→识 (know)')}</p>
                      <p className="text-stone-600 text-[11px] md:text-xs mt-0.5 italic">{t(uiLanguage, 'The shorter form is more informal and often used in fast speech.')}</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-amber-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>{t(uiLanguage, 'Adding a complement')}</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, '看→看见 (see/spot), 听→听见 (hear), 找→找到 (find)')}</p>
                      <p className="text-stone-600 text-[11px] md:text-xs mt-0.5 italic">{t(uiLanguage, 'The longer form adds a result complement emphasizing completion.')}</p>
                    </div>
                    <div className="bg-stone-900/50 rounded px-2.5 md:px-4 py-1.5 md:py-2">
                      <p className="text-amber-200/80 font-medium md:text-base" style={{ fontFamily: "'Cinzel', serif" }}>{t(uiLanguage, 'Formal ↔ casual register')}</p>
                      <p className="text-stone-500 text-xs md:text-sm">{t(uiLanguage, '牛奶→奶 (milk), 妈妈→妈 (mom), 爸爸→爸 (dad)')}</p>
                      <p className="text-stone-600 text-[11px] md:text-xs mt-0.5 italic">{t(uiLanguage, 'Shortened forms are intimate or colloquial; full forms are neutral.')}</p>
                    </div>
                  </div>
                </div>
                <div>
                  <h4 className="text-amber-300/80 font-bold text-xs md:text-base mb-1 md:mb-2">{t(uiLanguage, "What's NOT a variant")}</h4>
                  <p className="text-stone-400">{t(uiLanguage, "Adding 子/儿/们 usually changes the word's meaning or register, so these are tracked as separate entries rather than variants.")}</p>
                </div>
                <div className="bg-amber-950/40 border border-amber-500/20 rounded px-2.5 md:px-4 py-2 md:py-3">
                  <p className="text-amber-300/70 text-xs md:text-sm">{t(uiLanguage, 'Tip: Both forms appear as separate study cards. Learning to recognize and use both makes you sound natural — short forms in conversation, long forms in writing.')}</p>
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
                <span className={`${wC.badge} text-[10px] md:text-sm font-bold px-2 md:px-3 py-0.5 md:py-1 rounded`}>{wLvl === 0 ? t(uiLanguage, 'Extra') : `HSK ${wLvl}`}</span>
                <div className="text-4xl md:text-5xl font-bold text-white mt-3">{w.hanzi}</div>
                <div className="text-amber-300 text-sm md:text-base mt-1">{w.pinyin}</div>
                <div className="text-stone-400 text-sm md:text-base mt-0.5">{getTranslation(w, uiLanguage)}</div>
                {w.type && TYPE_STYLES[w.type] && (
                  <span className={`inline-block text-[10px] md:text-xs px-2 py-0.5 rounded mt-2 ${TYPE_STYLES[w.type].bg}`}>
                    {getTypeBadgeLabel(w.type)}
                  </span>
                )}
                <p className="text-stone-500 text-[10px] md:text-xs mt-3">{t(uiLanguage, 'Unlock this word to add it to your study set')}</p>
                <div className="flex gap-2 mt-4">
                  <button onClick={() => setLockedWordPopup(null)}
                          className="flex-1 py-2 md:py-2.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-400 text-sm md:text-base transition-colors">
                    {t(uiLanguage, 'Cancel')}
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
                              saveGame(next);
                              return next;
                            });
                            setLockedWordPopup(null);
                          }}
                          className={`flex-1 py-2 md:py-2.5 rounded-lg ${wC.badge} text-sm md:text-base font-bold transition-colors hover:brightness-110`}>
                    {t(uiLanguage, 'Unlock')}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ===== VOCAB DETAIL MODAL ===== */}
        {vocabDetail && (() => {
          try {
            const dv = vocabDetail;
            const dvExamples = EXAMPLE_SENTENCES[dv.id] || [];
            const dvMastery = getDisplayMastery(srsMap[dv.id]);
            const dvLvl = dv.hsk ?? 1;
            const dvC = levelColors[dvLvl] ?? levelColors[1];
            const vocabDetailList = vocabularyViewModel?.flatVocabList || flatVocabListRef.current || [];
            const { currentIndex: dvIdx, previousWord: dvPrev, nextWord: dvNext } = getVocabDetailNeighbors(dv.id, vocabDetailList);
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

            const renderMasteryDisplay = (
              mastery,
              {
                activeDotClass = dvC.bar,
                labelClass = 'text-stone-500',
                labelSizeClass = 'text-[10px] md:text-xs',
                dotSizeClass = 'w-1 h-1 md:w-1.5 md:h-1.5',
                containerClass = 'flex items-center gap-1.5 md:gap-2 flex-wrap',
              } = {},
            ) => (
              <div className={containerClass}>
                <span className={`${labelClass} ${labelSizeClass}`}>
                  {t(uiLanguage, 'Mastery')}: {getSimpleMasteryLabel(mastery, uiLanguage)}
                </span>
                <div className="flex gap-0.5 md:gap-1">
                  {[...Array(5)].map((_, s) => (
                    <div
                      key={s}
                      className={`${dotSizeClass} rounded-full ${s < mastery ? activeDotClass : 'bg-stone-700'}`}
                    />
                  ))}
                </div>
              </div>
            );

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
                  <p className="text-amber-500/70 text-[11px] md:text-sm uppercase tracking-wider font-bold">{t(uiLanguage, 'Also appears as')}</p>
                  <button onClick={(e) => { e.stopPropagation(); setGrammarTipOpen('synonym'); }} className="text-amber-400/50 hover:text-amber-300 text-[11px] md:text-sm transition-colors">{t(uiLanguage, 'Tap for grammar')}</button>
                </div>
                <div className="space-y-1.5 md:space-y-2">
                  {studiedSyns.map(sib => {
                    const sibCard = srsMap[sib.id];
                    const sibMastery = getDisplayMastery(sibCard);
                    return (
                        <div key={sib.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(true); setVocabDetailTab('use'); setVocabDetail(sib); }} className="bg-amber-900/20 border border-amber-700/15 rounded-lg px-2.5 md:px-3.5 py-1.5 md:py-2 cursor-pointer hover:bg-amber-900/30 active:scale-[0.98] transition-all">
                        <div className="flex items-center gap-2 md:gap-3">
                          <span className="text-white text-sm md:text-xl font-bold shrink-0" style={{ fontFamily: "'Noto Serif SC', serif" }}>{sib.hanzi}</span>
                          <div className="flex-1 min-w-0">
                            <div className="text-amber-400/70 text-xs md:text-sm">{sib.pinyin}</div>
                            <div className="text-amber-300/40 text-[11px] md:text-xs truncate">{getTranslation(sib, uiLanguage)}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 mt-1 md:mt-1.5">
                          {sib.type && TYPE_STYLES[sib.type] && <span className={`text-[10px] md:text-xs px-1 md:px-1.5 py-px rounded ${TYPE_STYLES[sib.type].bg}`}>{getTypeBadgeLabel(sib.type)}</span>}
                          {renderMasteryDisplay(sibMastery, {
                            activeDotClass: 'bg-amber-500',
                            labelClass: 'text-amber-300/55',
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {unstudiedSyns.length > 0 && <div className="text-stone-600 text-[11px] md:text-xs flex items-center gap-1 px-1"><span>🔒</span><span>{t(uiLanguage, '{count} more variant to discover', { count: unstudiedSyns.length })}</span></div>}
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
                <p className="text-rose-500/70 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-1 md:mb-1.5">{t(uiLanguage, 'Antonym')}</p>
                {studiedAnts.length > 0 ? (
                  <div className="space-y-1.5 md:space-y-2">
                    {studiedAnts.map(ant => {
                      const antCard = srsMap[ant.id];
                      const antMastery = getDisplayMastery(antCard);
                      return (
                        <div key={ant.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(true); setVocabDetailTab('use'); setVocabDetail(ant); }} className="bg-rose-900/20 border border-rose-700/15 rounded-lg px-2.5 md:px-3.5 py-1.5 md:py-2 cursor-pointer hover:bg-rose-900/30 active:scale-[0.98] transition-all">
                          <div className="flex items-center gap-2 md:gap-3">
                            <span className="text-white text-sm md:text-xl font-bold shrink-0" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ant.hanzi}</span>
                            <div className="flex-1 min-w-0">
                              <div className="text-rose-400/70 text-xs md:text-sm">{ant.pinyin}</div>
                              <div className="text-rose-300/40 text-[11px] md:text-xs truncate">{getTranslation(ant, uiLanguage)}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 mt-1 md:mt-1.5">
                            {renderMasteryDisplay(antMastery, {
                              activeDotClass: 'bg-rose-500',
                              labelClass: 'text-rose-300/55',
                            })}
                          </div>
                        </div>
                      );
                    })}
                    {unstudiedAnts.length > 0 && <p className="text-rose-400/30 text-[11px] md:text-xs mt-1">🔒 {t(uiLanguage, '{count} more antonym to discover', { count: unstudiedAnts.length })}</p>}
                  </div>
                ) : (
                  <p className="text-rose-400/30 text-[11px] md:text-xs">🔒 {t(uiLanguage, '{count} antonym to discover', { count: unstudiedAnts.length })}</p>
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
                <p className="text-indigo-400/70 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-1 md:mb-1.5">{t(uiLanguage, 'Related Quantity Words')}</p>
                {studiedNums.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 md:gap-2">
                    {studiedNums.map(num => {
                      const numCard = srsMap[num.id];
                      const numMastery = getDisplayMastery(numCard);
                      return (
                        <div key={num.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(true); setVocabDetailTab('use'); setVocabDetail(num); }} className="bg-indigo-900/20 border border-indigo-700/15 rounded-lg px-2 md:px-3 py-1 md:py-1.5 cursor-pointer hover:bg-indigo-900/30 active:scale-[0.98] transition-all text-center min-w-[40px] md:min-w-[52px]">
                          <div className="text-white text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{num.hanzi}</div>
                          <div className="text-indigo-400/60 text-[10px] md:text-xs">{getTranslation(num, uiLanguage)}</div>
                          <div className="mt-0.5">
                            {renderMasteryDisplay(numMastery, {
                              activeDotClass: 'bg-indigo-500',
                              labelClass: 'text-indigo-300/55',
                              containerClass: 'flex flex-col items-center gap-0.5',
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {unstudiedNums.length > 0 && <p className={`text-indigo-400/30 text-[11px] md:text-xs ${studiedNums.length > 0 ? 'mt-1.5' : ''}`}>🔒 {t(uiLanguage, '{count} more to discover', { count: unstudiedNums.length })}</p>}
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
                    <span className="text-teal-500/70 text-[11px] md:text-sm uppercase tracking-wider font-bold">{fam.icon} {t(uiLanguage, fam.name)}</span>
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
                            <div key={v.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(true); setVocabDetailTab('use'); setVocabDetail(v); }} className="bg-teal-900/20 border border-teal-700/15 rounded-lg px-2 md:px-3 py-1 md:py-1.5 cursor-pointer hover:bg-teal-900/30 active:scale-[0.98] transition-all text-center min-w-[40px] md:min-w-[52px]">
                              <div className="text-white text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{v.hanzi}</div>
                              <div className="text-teal-400/60 text-[10px] md:text-xs">{getTranslation(v, uiLanguage)}</div>
                              <div className="mt-0.5">
                                {renderMasteryDisplay(mastery, {
                                  activeDotClass: 'bg-teal-500',
                                  labelClass: 'text-teal-300/55',
                                  containerClass: 'flex flex-col items-center gap-0.5',
                                })}
                              </div>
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
                  <p className="text-stone-600 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-1 md:mb-1.5">{t(uiLanguage, 'Other meanings of {hanzi}', { hanzi: dv.hanzi })}</p>
                  <div className="space-y-1.5 md:space-y-2">
                    {studiedSibs.map(sib => {
                      const sibCard = srsMap[sib.id];
                      const sibMastery = getDisplayMastery(sibCard);
                      return (
                        <div key={sib.id} onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(true); setVocabDetailTab('use'); setVocabDetail(sib); }} className="bg-stone-800/40 border border-stone-700/30 rounded-lg px-2.5 md:px-3.5 py-1.5 md:py-2 cursor-pointer hover:bg-stone-800/60 active:scale-[0.98] transition-all" style={sib.type && TYPE_STYLES[sib.type]?.accent ? { borderLeftWidth: '3px', borderLeftColor: TYPE_STYLES[sib.type].accent + '60' } : undefined}>
                          <div className="flex items-center gap-2 md:gap-3">
                            <div className="flex-1 min-w-0">
                              <div className="text-white text-xs md:text-base font-medium">{getTranslation(sib, uiLanguage)}</div>
                              <div className="text-stone-500 text-[11px] md:text-sm">{sib.pinyin}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 mt-0.5 md:mt-1">
                            {sib.type && TYPE_STYLES[sib.type] && <span className={`text-[10px] md:text-xs px-1 md:px-1.5 py-px rounded ${TYPE_STYLES[sib.type].bg}`}>{getTypeBadgeLabel(sib.type)}</span>}
                            {renderMasteryDisplay(sibMastery, {
                              activeDotClass: dvC.bar,
                              labelClass: 'text-stone-500',
                            })}
                          </div>
                        </div>
                      );
                    })}
                    {unstudiedSibs.length > 0 && <div className="text-stone-600 text-[11px] md:text-xs flex items-center gap-1 px-1"><span>🔒</span><span>{t(uiLanguage, '{count} more meaning to discover', { count: unstudiedSibs.length })}</span></div>}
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
                  <span className="text-amber-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">{t(uiLanguage, 'Looks like')}</span>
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
                                <span className="text-amber-500/40 text-sm md:text-base shrink-0">{t(uiLanguage, 'vs')}</span>
                                <span className="text-amber-200 text-2xl md:text-3xl font-bold shrink-0 w-9 md:w-11 text-center" style={{ fontFamily: "'Noto Serif SC', serif" }}>{cfChar}</span>
                                <div className="min-w-0 flex-1">
                                  {cfPinyin && <p className="text-amber-300/90 text-xs md:text-sm leading-tight">{cfPinyin}</p>}
                                  {cfEnglish && <p className="text-stone-300 text-[10px] md:text-xs leading-tight truncate">{t(uiLanguage, cfEnglish)}</p>}
                                  {!cfPinyin && !cfEnglish && <p className="text-stone-400 text-[10px] md:text-xs italic">{t(uiLanguage, 'rare / non-HSK')}</p>}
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
            <>
            <div
              className="absolute inset-0 z-50 flex items-center justify-center"
              style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', animation: 'fadeIn 0.15s ease-out' }}
              onClick={(e) => { if (e.target === e.currentTarget) { setSwipeAnim(null); setVocabDetail(null); setVocabDetailOrigin(null); } }}
            >
              <div className={`flex flex-col items-center w-[92%] ${isPortrait ? 'max-w-sm md:max-w-xl' : 'max-w-2xl md:max-w-4xl lg:max-w-5xl'}`}>
              {/* Back button — visible when navigated away from origin word */}
              {vocabDetailOrigin && vocabDetail && vocabDetailOrigin.id !== vocabDetail.id && (
                <button
                  onClick={() => { setBreakdownOpen(false); setSepVerbExpanded(false); setParticleGrammarOpen(false); setPrepGrammarOpen(false); setExpandedFamilies(new Set()); setVocabConfusExpanded(true); setVocabDetailTab('use'); setVocabDetail(vocabDetailOrigin); }}
                  className="mb-2 px-3 md:px-4 py-1 md:py-1.5 text-xs md:text-sm text-stone-400 hover:text-stone-200 transition-colors flex items-center gap-1"
                >
                  <span>‹</span> {t(uiLanguage, 'Back to {hanzi}', { hanzi: vocabDetailOrigin.hanzi })}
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
                      <div className="text-xs md:text-base lg:text-lg xl:text-xl text-stone-400 leading-tight">{getTranslation(dv, uiLanguage)}</div>
                    </div>
                    <div className="shrink-0 flex items-start gap-1">
                      <button onClick={() => speakChinese(dv.hanzi, dv.id)} className="w-6 h-6 md:w-9 md:h-9 lg:w-11 lg:h-11 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-xs md:text-base lg:text-lg transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 md:w-4 md:h-4 lg:w-5 lg:h-5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                      <AudioDebugFlagButton visible={canDebugAudio} payload={buildWordAudioDebugPayload(dv, 'mind-map-modal-word')} style={{ marginTop: '1px' }} />
                    </div>
                    <button onClick={() => { setFeedbackSource('vocab'); setFeedbackCardCtx(`[${dv.id}] ${dv.hanzi} — ${getTranslation(dv, uiLanguage)}`); setFeedbackText(''); setFeedbackSent(false); setShowFeedback(true); }} className="shrink-0 w-6 h-6 md:w-9 md:h-9 lg:w-11 lg:h-11 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-[10px] md:text-sm lg:text-base transition-colors" title={t(uiLanguage, 'Report issue with this word')}>💬</button>
                    <button onClick={() => { setSwipeAnim(null); setVocabDetail(null); setVocabDetailOrigin(null); }} className="shrink-0 text-stone-600 hover:text-stone-400 text-xs md:text-base lg:text-lg transition-colors">✕</button>
                  </div>
                  {/* Badges row */}
                  <div className="flex items-center gap-1.5 md:gap-2 mb-2.5 md:mb-3 flex-wrap">
                    <span className={`${dvC.badge} text-[11px] md:text-sm font-bold px-1.5 md:px-2 py-0.5 rounded`}>{dvLvl === 0 ? 'Extra' : `HSK ${dvLvl}`}</span>
                    {dv.type && TYPE_STYLES[dv.type] && <span className={`px-1.5 md:px-2 py-0.5 rounded text-[11px] md:text-sm font-bold ${TYPE_STYLES[dv.type].bg}`}>{getTypeBadgeLabel(dv.type)}</span>}
                    {dv.register && dv.register !== 'informal' && <span className={`px-1.5 md:px-2 py-0.5 rounded text-[11px] md:text-sm font-bold ${dv.register === 'literary' ? 'bg-violet-900/60 text-violet-300' : 'bg-sky-900/60 text-sky-300'}`}>{getRegisterLabel(dv.register)}</span>}
                    {renderMasteryDisplay(dvMastery, {
                      labelClass: 'text-stone-500',
                      labelSizeClass: 'text-[11px] md:text-sm',
                      dotSizeClass: 'w-1.5 h-1.5 md:w-2 md:h-2',
                    })}
                  </div>
                  {/* Tab bar — always show all 4 tabs full-width */}
                  <div className="flex border-t border-stone-700/40 pt-2 md:pt-2.5">
                    {[
                      { id: 'use', label: t(uiLanguage, 'Use'), available: hasUseContent },
                      { id: 'build', label: t(uiLanguage, 'Build'), available: hasBuildContent },
                      { id: 'link', label: t(uiLanguage, 'Link'), available: hasLinkContent },
                      { id: 'track', label: t(uiLanguage, 'Track'), available: hasTrackContent },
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
                          {TOPIC_DEFS[t].icon} {getTopicLabel(t)}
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
                        <span className="text-teal-500/60 text-[11px] md:text-sm">{t(uiLanguage, 'Measure word')}</span>
                        <div className="flex items-center gap-1.5 md:gap-2 bg-teal-950/40 border border-teal-600/20 rounded-lg px-2 md:px-3 py-0.5 md:py-1">
                          <span className="text-teal-200 text-sm md:text-xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{primaryMw.hz}</span>
                          <span className="text-teal-400/60 text-[11px] md:text-sm">{primaryMw.py}</span>
                        </div>
                        {altMws.length > 0 && <span className="text-stone-600 text-[10px] md:text-xs">{t(uiLanguage, 'also:')} {altMws.map(m => m.hz + ' ' + m.py).join(', ')}</span>}
                      </div>
                    );
                  })()}
                  {/* Example sentences */}
                  {dvExamples.length > 0 ? (
                    <div className="px-4 md:px-6 py-2.5 md:py-4 space-y-1.5 md:space-y-2.5">
                      <p className="text-stone-600 text-[11px] md:text-sm uppercase tracking-wider font-bold">{t(uiLanguage, 'Examples')}</p>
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
                                  <div className="text-[11px] md:text-sm text-stone-500 leading-snug">{getSentenceTranslation(ex, uiLanguage, dv)}</div>
                                </div>
                                <div className="shrink-0 mt-0.5 flex items-start gap-1">
                                  <button onClick={() => speakSentence(ex.zh)} className="w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                                  <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, dv, 'mind-map-modal-example')} style={{ marginTop: '1px' }} />
                                </div>
                              </div>
                            </div>
                          );
                          const renderViEx = (ex, i) => (
                            <div key={i} className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-2.5 md:px-4 py-1.5 md:py-2.5">
                              <div className="flex items-start justify-between gap-1.5 md:gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs md:text-base text-white leading-snug">{highlightWordInSentence(ex.zh, dv.hanzi).map((seg, si) => seg.highlighted ? <span key={si} className="text-amber-300 font-bold">{seg.text}</span> : <span key={si}>{seg.text}</span>)}</div>
                                  <div className="text-[11px] md:text-sm text-amber-400/60 leading-snug">{ex.py}</div>
                                  <div className="text-[11px] md:text-sm text-stone-500 leading-snug">{getSentenceTranslation(ex, uiLanguage, dv)}</div>
                                </div>
                                <div className="shrink-0 mt-0.5 flex items-start gap-1">
                                  <button onClick={() => speakSentence(ex.zh)} className="w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                                  <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, dv, 'mind-map-modal-example')} style={{ marginTop: '1px' }} />
                                </div>
                              </div>
                            </div>
                          );
                          return (
                            <>
                              {vtExs.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">{t(uiLanguage, 'With object')} <span className="text-cyan-400/60">({t(uiLanguage, 'highlighted')})</span></p>
                                    <button onClick={(e) => { e.stopPropagation(); setVtGrammarTip(true); }} className="text-[9px] md:text-[11px] text-stone-500 hover:text-stone-300 transition-colors underline decoration-dotted underline-offset-2">{t(uiLanguage, "What's an object?")}</button>
                                  </div>
                                  {vtExs.map(renderVtEx)}
                                </div>
                              )}
                              {viExs.length > 0 && (
                                <div className="space-y-1.5">
                                  <div className="flex items-center">
                                    <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">{t(uiLanguage, 'Without object')}</p>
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
                                <div className="text-[11px] md:text-sm text-stone-500 leading-snug">{getSentenceTranslation(ex, uiLanguage, dv)}</div>
                              </div>
                              <div className="shrink-0 mt-0.5 flex items-start gap-1">
                                <button onClick={() => speakSentence(ex.zh)} className="w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                                <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, dv, 'mind-map-modal-example')} style={{ marginTop: '1px' }} />
                              </div>
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  ) : (
                    <div className="px-4 md:px-6 py-3 md:py-4 text-center">
                      <p className="text-stone-600 text-xs md:text-base">{t(uiLanguage, 'No examples available yet')}</p>
                    </div>
                  )}
                </>)}

                {/* ═══ BUILD TAB ═══ */}
                {activeTab === 'build' && (<>
                  {/* Character breakdown — shown expanded (no toggle needed in dedicated tab) */}
                  {WORD_BREAKDOWN[dv.hanzi] && (
                    <div className="px-4 md:px-6 pt-3 pb-2">
                      <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">{t(uiLanguage, 'Character Breakdown')}</p>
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
                          <span className="text-violet-300 font-bold text-xs md:text-base">{t(uiLanguage, 'Separable Verb')}</span>
                          <span className="text-violet-400/50 text-xs md:text-sm">离合词</span>
                        </div>
                        {chars.length >= 2 && (
                          <div className="flex items-center justify-center gap-2 md:gap-3 px-3 md:px-4 py-1.5 md:py-2">
                            <span className="text-violet-200 text-lg md:text-2xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{verbPart}</span>
                            <span className="text-violet-500/60 text-xs md:text-sm">···</span>
                            <span className="text-violet-200 text-lg md:text-2xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{objPart}</span>
                            <span className="text-violet-500/40 text-[11px] md:text-sm ml-1">{t(uiLanguage, 'V + insert + O')}</span>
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
                                <div className="text-violet-300/40 text-[11px] md:text-sm italic">{getSentenceTranslation(ex, uiLanguage, dv)}</div>
                              </div>
                            ))}
                          </div>
                        )}
                        <div className="px-3 md:px-4 py-1.5 md:py-2 bg-violet-900/20 border-t border-violet-500/15">
                          <div className="flex items-center justify-between">
                            <p className="text-violet-400/50 text-[11px] md:text-sm leading-relaxed">
                              <span className="text-violet-300/60 font-medium">{t(uiLanguage, 'Tip')}:</span> {t(uiLanguage, 'Insert 了/过/modifier between verb and object')} —
                              {verbPart && objPart ? <>{t(uiLanguage, 'e.g.')} <span className="text-violet-300/70">{verbPart}了{objPart}</span></> : ` ${t(uiLanguage, 'e.g. V了O')}`}
                            </p>
                            <button onClick={(e) => { e.stopPropagation(); setGrammarTipOpen('separable'); }} className="text-violet-400/50 hover:text-violet-300 text-[11px] md:text-sm transition-colors shrink-0 ml-2">{t(uiLanguage, 'Tap for grammar')}</button>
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
                          <span className="text-stone-300 font-bold text-xs md:text-base">{t(uiLanguage, 'Particle')}</span>
                          <span className="text-stone-400/70 text-xs md:text-sm">{t(uiLanguage, pg.function)}</span>
                        </div>
                        <div className="flex items-center justify-center px-3 md:px-4 py-1.5 md:py-2">
                          <span className="text-stone-200 text-sm md:text-lg font-mono tracking-wide bg-stone-700/40 px-3 md:px-4 py-1 md:py-1.5 rounded">{pg.pattern}</span>
                        </div>
                        <div className="px-3 md:px-4 pb-1.5 md:pb-2">
                          <p className="text-stone-400/80 text-xs md:text-sm leading-relaxed">{t(uiLanguage, pg.tip)}</p>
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
                                <div className="text-stone-400/40 text-[11px] md:text-sm italic">{getSentenceTranslation(ex, uiLanguage, dv)}</div>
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
                          <span className="text-sky-300 font-bold text-xs md:text-base">{t(uiLanguage, 'Preposition')}</span>
                          <span className="text-sky-400/70 text-xs md:text-sm">{t(uiLanguage, pg.function)}</span>
                        </div>
                        <div className="flex items-center justify-center px-3 md:px-4 py-1.5 md:py-2">
                          <span className="text-sky-200 text-sm md:text-lg font-mono tracking-wide bg-sky-900/40 px-3 md:px-4 py-1 md:py-1.5 rounded">{pg.pattern}</span>
                        </div>
                        <div className="px-3 md:px-4 pb-1.5 md:pb-2">
                          <p className="text-sky-400/70 text-xs md:text-sm leading-relaxed">{t(uiLanguage, pg.tip)}</p>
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
                                <div className="text-sky-400/40 text-[11px] md:text-sm italic">{getSentenceTranslation(ex, uiLanguage, dv)}</div>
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
                  const card = srsMap?.[dv.id] && typeof srsMap[dv.id] === 'object' ? srsMap[dv.id] : null;
                  let trackProfile = null;
                  try {
                    trackProfile = getTrackProfile(card);
                  } catch (error) {
                    console.error('[word modal][track] failed to render track profile:', dv.id, error);
                    trackProfile = {
                      statTiles: [],
                      insight: t(uiLanguage, 'Tracking data is unavailable for this word right now.'),
                    };
                  }
                  return (
                    <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4">
                      {/* ── Radar chart ── */}
                      <p style={{fontFamily:'Cinzel,serif', fontSize:'13px', letterSpacing:'0.1em', color:'#8a7a68', textTransform:'uppercase', marginBottom:'8px'}}>{t(uiLanguage, 'Skill Progress')}</p>
                      {card && (() => {
                        const radarSkills = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
                        const radarHanzi = { recall: '记', reading: '读', listening: '听', production: '用', phonetics: '发', writing: '写' };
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
                          const c = getSkillCard(card, sk);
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
                                <text x={lx[i].toFixed(1)} y={(ly[i] + 7).toFixed(1)} textAnchor={anchors[i]} dominantBaseline="central" fontSize="9" fill="#a8a29e" style={{textTransform:'uppercase',letterSpacing:'0.04em'}}>{t(uiLanguage, getSkillLabel(skill, 'en'))}</text>
                              </g>
                            ))}
                          </svg>
                        );
                      })()}
                      {trackProfile?.insight && (
                        <div className="rounded-lg px-3 py-2 border" style={{ background: 'rgba(24,18,13,0.72)', borderColor: 'rgba(200,160,80,0.16)' }}>
                          <p className="text-[11px] md:text-sm leading-relaxed" style={{ color: '#d6c0a4' }}>{trackProfile.insight}</p>
                        </div>
                      )}
                      {/* Stats */}
                      {card && <div>
                        <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">{t(uiLanguage, 'Stats')}</p>
                        <div className="grid grid-cols-2 gap-2 md:gap-3">
                          {(trackProfile?.statTiles || []).map((tile) => (
                            <div key={tile.key} className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                              <div className="text-white text-sm md:text-lg font-bold">{tile.value}</div>
                              <div className="text-stone-500 text-[10px] md:text-xs">{t(uiLanguage, tile.label)}</div>
                              {tile.sub && <div className="text-stone-400 text-[10px] md:text-[11px] mt-1 leading-snug">{tile.sub}</div>}
                            </div>
                          ))}
                        </div>
                      </div>}
                      {/* Confused with */}
                      {card?.confusedWith && typeof card.confusedWith === 'object' && Object.keys(card.confusedWith).length > 0 && (
                        <div>
                          <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">{t(uiLanguage, 'Often confused with')}</p>
                          <div className="space-y-1.5">
                            {Object.entries(card.confusedWith).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([confId, count]) => {
                              const confWord = VOCAB_BY_ID[confId];
                              if (!confWord) return null;
                              return (
                                <div key={confId} onClick={() => { setVocabDetailTab('use'); setVocabDetail(confWord); }} className="flex items-center gap-2 bg-rose-950/30 border border-rose-700/20 rounded-lg px-3 py-1.5 cursor-pointer hover:bg-rose-950/50 transition-colors">
                                  <span className="text-white text-sm md:text-lg font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{confWord.hanzi}</span>
                                  <span className="text-rose-400/60 text-xs md:text-sm">{confWord.pinyin}</span>
                                  <span className="text-rose-300/40 text-[11px] md:text-xs flex-1 truncate">{getTranslation(confWord, uiLanguage)}</span>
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
            </>
          );
          } catch (error) {
            console.error('[word modal] failed to render modal:', vocabDetail?.id, error);
            return (
              <div
                className="absolute inset-0 z-50 flex items-center justify-center"
                style={{ background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', animation: 'fadeIn 0.15s ease-out' }}
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setSwipeAnim(null);
                    setVocabDetail(null);
                    setVocabDetailOrigin(null);
                  }
                }}
              >
                <div
                  className="w-[88%] max-w-sm rounded-2xl border px-5 py-5 text-left shadow-2xl"
                  style={{
                    background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)',
                    borderColor: 'rgba(200,160,80,0.24)',
                  }}
                >
                  <h2
                    className="text-lg font-bold uppercase tracking-[0.08em]"
                    style={{ color: '#e0b95b', fontFamily: "'Cinzel', serif" }}
                  >
                    {t(uiLanguage, 'Something went wrong')}
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed" style={{ color: '#ccb792' }}>
                    {t(uiLanguage, 'This word screen hit unexpected data and was closed safely instead of crashing the app.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSwipeAnim(null);
                      setVocabDetail(null);
                      setVocabDetailOrigin(null);
                    }}
                    className="mt-4 rounded-lg px-4 py-2 text-sm font-semibold transition-colors hover:brightness-110"
                    style={{
                      color: '#f3d9a5',
                      background: 'rgba(200,160,80,0.12)',
                      border: '1px solid rgba(200,160,80,0.28)',
                    }}
                  >
                    {t(uiLanguage, 'Close')}
                  </button>
                </div>
              </div>
            );
          }
        })()}

        {/* Feedback modal — rendered after vocab detail so it stacks on top */}
        {showFeedback && (
          <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowFeedback(false)}>
            <div className="rounded-xl p-5 w-80 max-w-[90vw]" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>{t(uiLanguage, 'Send Feedback')}</h3>
                <button onClick={() => setShowFeedback(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>
              {feedbackSent ? (
                <div className="text-center py-4">
                  <p style={{ fontSize: '24px', marginBottom: '8px' }}>🙏</p>
                  <p style={{ fontSize: '12px', color: '#a0d0b0', marginBottom: '4px' }}>{t(uiLanguage, 'Thank you for your feedback!')}</p>
                  <p style={{ fontSize: '12px', color: '#b89d73', lineHeight: 1.5, fontWeight: 500 }}>{t(uiLanguage, 'Your message has been sent.')}</p>
                  <button
                    onClick={() => setShowFeedback(false)}
                    className="mt-4 px-4 py-1.5 rounded text-xs font-bold"
                    style={{ background: '#3a2a1a', color: '#c8a050', border: '1px solid #4a3a2a' }}
                  >{t(uiLanguage, 'Close')}</button>
                </div>
              ) : (
                <>
                  <p style={{ fontSize: '13px', color: '#ccb792', marginBottom: '10px', lineHeight: 1.6, fontWeight: 500 }}>
                    {t(uiLanguage, 'Bug reports, ideas, or anything on your mind — we read every message.')}
                  </p>
                  <textarea
                    value={feedbackText}
                    onChange={e => setFeedbackText(e.target.value)}
                    placeholder={t(uiLanguage, 'Write your feedback here...')}
                    rows={4}
                    className="w-full rounded-lg text-xs resize-none focus:outline-none"
                    style={{ background: '#1a120c', color: '#d4c4a0', border: '1px solid #3a2a1a', padding: '10px 12px', fontFamily: 'inherit', lineHeight: 1.6 }}
                    autoFocus
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                  />
                  <div className="flex items-center justify-between mt-3">
                    <span style={{ fontSize: '11px', color: '#9f8057', fontWeight: 500 }}>{feedbackText.length}/1000</span>
                    <button
                      onClick={() => {
                        if (!feedbackText.trim() || feedbackText.length > 1000) return;
                        submitFeedback({
                          uid: user?.uid ?? null,
                          text: feedbackText.trim(),
                          appVersion: BUILD_HASH,
                          source: feedbackSource,
                          ...(feedbackCardCtx ? { card: feedbackCardCtx } : {}),
                          words: Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length,
                          hsk: hskLevels ? hskLevels.map((on, i) => on ? i + 1 : null).filter(Boolean).join('+') : 'auto',
                          platform: isMobile ? 'mobile' : 'desktop',
                          displayName: user?.displayName || (isGuest ? 'guest' : 'anon'),
                        }).then(() => setFeedbackSent(true)).catch((err) => { console.error('Feedback submit failed:', err); alert('Failed to send feedback. Please try again.'); });
                      }}
                      disabled={!feedbackText.trim() || feedbackText.length > 1000}
                      className="px-5 py-1.5 rounded text-xs font-bold transition-all"
                      style={{ background: feedbackText.trim() && feedbackText.length <= 1000 ? '#a52422' : '#2a1a12', color: feedbackText.trim() && feedbackText.length <= 1000 ? '#f5e6d0' : '#8b6d45', border: 'none', cursor: feedbackText.trim() && feedbackText.length <= 1000 ? 'pointer' : 'not-allowed' }}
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
              <p style={{ color: '#d4c4a0', fontSize: '12px', letterSpacing: '0.02em' }}>
                {Object.keys(srsMap).length > 0
                  ? t(uiLanguage, 'Hold any word to see your mastery')
                  : t(uiLanguage, 'Your mastery appears here after your first unlocked words')}
              </p>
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
    try {
      const safeSrsMap = srsMap && typeof srsMap === 'object' ? srsMap : {};
      const studiedEntries = Object.values(safeSrsMap).filter((entry) => (
        entry
        && typeof entry === 'object'
        && !Array.isArray(entry)
        && (entry.lastSeen || 0) > 0
      ));
      const wordsLearned = studiedEntries.length;

      // Skill breakdown — 6 skills
      const RECORD_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
      const RECORD_SKILL_LABELS = { recall: 'Recall', reading: 'Read', listening: 'Listen', production: 'Use', phonetics: 'Pronounce', writing: 'Write' };
      const RECORD_SKILL_HANZI = { recall: '记', reading: '读', listening: '听', production: '用', phonetics: '发', writing: '写' };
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
      const wordsStudiedToday = Object.values(safeSrsMap).filter((entry) => (entry?.lastSeen || 0) >= todayStart.getTime()).length;

      // HSK coverage
      const hskData = [1, 2, 3].map(lvl => {
        const total = ALL_VOCAB.filter(v => v.hsk === lvl).length;
        const studied = ALL_VOCAB.filter(v => v.hsk === lvl && safeSrsMap[v.id]?.lastSeen > 0).length;
        const pct = total > 0 ? Math.round((studied / total) * 100) : 0;
        return { lvl, total, studied, pct };
      });
      const hskColors = {
        1: { main: '#10b981', bg: 'bg-emerald-950/30', border: 'border-emerald-700/30' },
        2: { main: '#0ea5e9', bg: 'bg-sky-950/30', border: 'border-sky-700/30' },
        3: { main: '#8b5cf6', bg: 'bg-violet-950/30', border: 'border-violet-700/30' },
      };

      const _streak = getStreak({ key: activeSaveKey });
      const _dailyProgress = getDailyProgress({ key: activeSaveKey });
      const todayMins = _dailyProgress?.minutes || 0;
      const streakCount = _streak?.count || 0;
      const progressSave = normalizeLoadedSaveData(readLocalSaveData({ key: activeSaveKey }), { key: activeSaveKey });
      const defaultGoalLevel = getDefaultHskGoalLevel(hskLevels);
      const selectedGoalLevel = HSK_GOAL_LEVELS.includes(progressGoalLevel) ? progressGoalLevel : defaultGoalLevel;
      const goalProgress = computeHskGoalProgress(safeSrsMap);
      const goalSummary = goalProgress.find(({ level }) => level === selectedGoalLevel) || { stable: 0, total: 0, pct: 0 };
      const inMemoryGoalHistory = upsertHskGoalHistory(progressSave?.hskGoalHistory, safeSrsMap, getLocalDateKey()).history;
      const goalForecast = buildHskGoalForecast(inMemoryGoalHistory, selectedGoalLevel);
      const chartActualPoints = goalForecast.actualPoints.length > 0
        ? goalForecast.actualPoints
        : [{
            dateKey: getLocalDateKey(),
            stable: goalSummary.stable,
            total: goalSummary.total,
            pct: goalSummary.pct,
          }];
      const chartStartDateKey = chartActualPoints[0]?.dateKey || getLocalDateKey();
      const chartEndDateKey = goalForecast.projection?.endDateKey || chartActualPoints[chartActualPoints.length - 1]?.dateKey || chartStartDateKey;
      const chartDateToTime = (dateKey) => {
        const [year, month, day] = String(dateKey || '').split('-').map(Number);
        if (!year || !month || !day) return 0;
        return new Date(year, month - 1, day).getTime();
      };
      const chartStartTime = chartDateToTime(chartStartDateKey);
      const chartEndTime = chartDateToTime(chartEndDateKey);
      const chartRange = Math.max(1, chartEndTime - chartStartTime);
      const chartWidth = 320;
      const chartHeight = 164;
      const chartPadding = { left: 18, right: 10, top: 12, bottom: 26 };
      const projectX = (dateKey) => (
        chartPadding.left
        + (((chartDateToTime(dateKey) - chartStartTime) / chartRange) * (chartWidth - chartPadding.left - chartPadding.right))
      );
      const projectY = (pct) => (
        chartHeight - chartPadding.bottom
        - ((Math.max(0, Math.min(100, pct)) / 100) * (chartHeight - chartPadding.top - chartPadding.bottom))
      );
      const actualPolyline = chartActualPoints
        .map((point) => `${projectX(point.dateKey)},${projectY(point.pct)}`)
        .join(' ');
      const projectedStart = chartActualPoints[chartActualPoints.length - 1];
      const projectedEnd = goalForecast.projection
        ? {
            dateKey: goalForecast.projection.endDateKey,
            pct: goalForecast.projection.endPct,
          }
        : null;
      const forecastMessage = goalForecast.status === 'projected'
        ? t(uiLanguage, 'Projected completion: {date}', { date: formatGoalForecastDate(goalForecast.projection.endDateKey, uiLanguage) })
        : goalForecast.status === 'complete'
          ? t(uiLanguage, 'HSK {level} goal reached', { level: selectedGoalLevel })
          : goalForecast.status === 'flat'
            ? t(uiLanguage, 'No recent upward pace yet')
            : t(uiLanguage, 'Forecast starts after a few study days');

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
              <p className="text-[11px] md:text-sm" style={{ color: 'rgba(220,190,130,0.7)', fontWeight: 500 }}>Your learning so far</p>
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
                  <div className="text-[10px] md:text-xs uppercase tracking-widest mb-1" style={{ color: 'rgba(220,190,130,0.72)', fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontWeight: 700 }}>{item.label}</div>
                  <div className="text-lg md:text-2xl font-bold tabular-nums" style={{ color: item.color }}>{item.value}</div>
                  <div className="text-[10px] md:text-xs mt-0.5" style={{ color: 'rgba(220,190,130,0.58)', lineHeight: 1.45 }}>{item.sub}</div>
                </div>
              ))}
            </div>

            {/* Words reviewed today — only show if any */}
            {wordsStudiedToday > 0 && (
              <div className="rounded-lg px-3 py-2" style={{ background: 'rgba(200,160,80,0.05)', border: '1px solid rgba(200,160,80,0.08)' }}>
                <span className="text-[11px] md:text-sm" style={{ color: 'rgba(220,190,130,0.72)', fontWeight: 500 }}>Words studied today: </span>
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

            <div className="rounded-xl p-3 md:p-4" style={{ background: 'rgba(200,160,80,0.04)', border: '1px solid rgba(200,160,80,0.1)' }}>
              <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                <div>
                  <h3 className="text-[10px] md:text-xs font-bold uppercase tracking-widest" style={{ color: 'rgba(200,160,80,0.5)', fontFamily: "'Cinzel', serif" }}>
                    {t(uiLanguage, 'HSK Goal Forecast')}
                  </h3>
                  <p className="text-sm md:text-base font-semibold mt-1" style={{ color: '#e8c868' }}>
                    {t(uiLanguage, 'Stable+ toward HSK {level}: {stable} / {total}', {
                      level: selectedGoalLevel,
                      stable: goalSummary.stable,
                      total: goalSummary.total,
                    })}
                  </p>
                  <p className="text-[10px] md:text-xs mt-1" style={{ color: 'rgba(220,190,130,0.64)' }}>
                    {forecastMessage}
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-full p-1" style={{ background: 'rgba(18, 14, 10, 0.7)', border: '1px solid rgba(200,160,80,0.08)' }}>
                  {HSK_GOAL_LEVELS.map((level) => {
                    const active = level === selectedGoalLevel;
                    return (
                      <button
                        key={level}
                        onClick={() => setProgressGoalLevel(level)}
                        className="px-2.5 md:px-3 py-1 rounded-full text-[10px] md:text-xs font-bold transition-colors"
                        style={{
                          background: active ? 'rgba(232,200,104,0.18)' : 'transparent',
                          color: active ? '#f1d98e' : 'rgba(220,190,130,0.55)',
                          border: active ? '1px solid rgba(232,200,104,0.28)' : '1px solid transparent',
                        }}
                      >
                        {`HSK ${level}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl px-2 py-2 md:px-3" style={{ background: 'rgba(15,10,6,0.55)', border: '1px solid rgba(200,160,80,0.08)' }}>
                <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-[170px] md:h-[190px]" role="img" aria-label={t(uiLanguage, 'HSK goal forecast chart')}>
                  <line
                    x1={chartPadding.left}
                    y1={projectY(100)}
                    x2={chartWidth - chartPadding.right}
                    y2={projectY(100)}
                    stroke="rgba(74, 222, 128, 0.22)"
                    strokeDasharray="4 4"
                  />
                  <line
                    x1={chartPadding.left}
                    y1={projectY(50)}
                    x2={chartWidth - chartPadding.right}
                    y2={projectY(50)}
                    stroke="rgba(200,160,80,0.08)"
                    strokeDasharray="3 5"
                  />
                  <line
                    x1={chartPadding.left}
                    y1={projectY(0)}
                    x2={chartWidth - chartPadding.right}
                    y2={projectY(0)}
                    stroke="rgba(200,160,80,0.16)"
                  />
                  {chartActualPoints.length > 1 ? (
                    <polyline
                      fill="none"
                      stroke="#e8c868"
                      strokeWidth="3"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={actualPolyline}
                    />
                  ) : (
                    <circle cx={projectX(chartActualPoints[0].dateKey)} cy={projectY(chartActualPoints[0].pct)} r="4" fill="#e8c868" />
                  )}
                  {chartActualPoints.length > 1 && chartActualPoints.map((point) => (
                    <circle
                      key={point.dateKey}
                      cx={projectX(point.dateKey)}
                      cy={projectY(point.pct)}
                      r="3"
                      fill="#f6e6b1"
                      stroke="#0f0a06"
                      strokeWidth="1.5"
                    />
                  ))}
                  {projectedStart && projectedEnd && (
                    <>
                      <line
                        x1={projectX(projectedStart.dateKey)}
                        y1={projectY(projectedStart.pct)}
                        x2={projectX(projectedEnd.dateKey)}
                        y2={projectY(projectedEnd.pct)}
                        stroke="#86efac"
                        strokeWidth="2.5"
                        strokeDasharray="6 5"
                        strokeLinecap="round"
                      />
                      <circle
                        cx={projectX(projectedEnd.dateKey)}
                        cy={projectY(projectedEnd.pct)}
                        r="4"
                        fill="#86efac"
                        stroke="#0f0a06"
                        strokeWidth="1.5"
                      />
                    </>
                  )}
                  <text x={chartPadding.left} y={projectY(100) - 6} fill="rgba(220,190,130,0.54)" fontSize="10">100%</text>
                  <text x={chartPadding.left} y={projectY(0) - 6} fill="rgba(220,190,130,0.44)" fontSize="10">0%</text>
                  <text x={chartPadding.left} y={chartHeight - 8} fill="rgba(220,190,130,0.44)" fontSize="10">
                    {formatGoalForecastDate(chartStartDateKey, uiLanguage)}
                  </text>
                  <text x={chartWidth - chartPadding.right} y={chartHeight - 8} textAnchor="end" fill="rgba(220,190,130,0.44)" fontSize="10">
                    {formatGoalForecastDate(chartEndDateKey, uiLanguage)}
                  </text>
                </svg>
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
    } catch (error) {
      console.error('Failed to render stats screen:', error);
      return (
        <div className="w-screen h-[100dvh] flex items-center justify-center px-6" style={{ background: '#0f0a06' }}>
          <div
            style={{
              width: 'min(440px, 100%)',
              borderRadius: 22,
              padding: '24px 22px',
              background: 'linear-gradient(180deg, rgba(38,24,15,0.98) 0%, rgba(19,13,8,0.98) 100%)',
              border: '1px solid rgba(212,168,82,0.22)',
              boxShadow: '0 24px 80px rgba(0,0,0,0.36)',
            }}
          >
            <p style={{ margin: 0, color: '#f1cf7a', fontFamily: "'Cinzel', serif", fontSize: 22 }}>Progress</p>
            <p style={{ margin: '10px 0 0', color: '#d0b993', fontSize: 14, lineHeight: 1.6 }}>
              The record screen hit unexpected data and was closed safely instead of crashing the app.
            </p>
            <button
              onClick={() => setGameState('menu')}
              style={{
                marginTop: 16,
                borderRadius: 12,
                border: '1px solid rgba(212,168,82,0.28)',
                background: 'rgba(200,160,80,0.08)',
                color: '#f4ddb3',
                fontSize: 14,
                fontWeight: 800,
                padding: '12px 14px',
                cursor: 'pointer',
              }}
            >
              Back to menu
            </button>
          </div>
        </div>
      );
    }
  }

  // ============================================================
  // REVIEW SCREEN - Rate each reviewed word
  // ============================================================
  if (gameState === 'review') {
    const currentWord = reviewData[reviewIndex];
    const allRated = Object.keys(reviewRatings).length >= reviewData.length;

    // Rating descriptions
    const ratingOptions = [
      { value: 0, label: 'Again', color: 'bg-red-600 hover:bg-red-500' },
      { value: 3, label: 'Hard', color: 'bg-orange-600 hover:bg-orange-500' },
      { value: 4, label: 'Good', color: 'bg-yellow-600 hover:bg-yellow-500' },
      { value: 5, label: 'Easy', color: 'bg-green-600 hover:bg-green-500' },
    ];

    const handleRate = (rating) => {
      // Update SRS with the rating → recall skill (review shows English → rate)
      const newMap = { ...srsMap };
      newMap[currentWord.id] = updateSrsSkill(newMap[currentWord.id], 'recall', rating, { isContext: false });
      setSrsMap(newMap);

      // Save rating and move to next
      setReviewRatings({ ...reviewRatings, [currentWord.id]: rating });
      setReviewRevealed(false);

      if (reviewIndex < reviewData.length - 1) {
        setReviewIndex(reviewIndex + 1);
      }
    };

    const handleFinish = () => {
      setReviewIndex(0);
      setReviewRatings({});
      setReviewRevealed(false);
      saveGame(srsMap);
      setGameState('menu');
    };

    // Get example sentences for current word
    const examples = currentWord ? (EXAMPLE_SENTENCES[currentWord.id] || []) : [];
    // SRS card info
    const srsCard = currentWord ? (srsMap[currentWord.id] || null) : null;
    const mastery = getDisplayMastery(srsCard);
    const reps = mastery; // for display conditional (reps > 0 → mastery > 0)

    // ===== REVIEW INTRO — dreamy night preamble =====
    if (reviewIntro) {
      return (
        <div
          className={`${landscapeContainer} bg-gradient-to-b from-indigo-950 via-slate-950 to-indigo-950 flex flex-col items-center justify-center cursor-pointer select-none`}
          style={{ ...landscapeStyle, paddingTop: 'calc(16px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(16px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(16px + env(safe-area-inset-left, 0px))' }}
          onClick={() => setReviewIntro(false)}
        >
          <div className="max-w-md px-6 text-center" style={{ animation: 'dreamFadeIn 3.5s ease-in' }}>
            <p className="text-lg md:text-2xl text-indigo-200/90 leading-relaxed font-light italic" style={{ fontFamily: "'Georgia', serif" }}>
              The words are returning to you in dreams… almost as if forgetting them was never an option.
            </p>
          </div>
          <p className="text-indigo-500/50 text-[10px] md:text-xs mt-8 animate-pulse" style={{ opacity: 0, animation: 'dreamFadeIn 1.5s ease-in 3s forwards' }}>tap to continue</p>
        </div>
      );
    }

    return (
      <div className={`${landscapeContainer} bg-gradient-to-b from-stone-950 via-green-950 to-stone-950 flex flex-col overflow-hidden`} style={{ ...landscapeStyle, animation: 'screenFadeIn 0.6s ease-out', paddingTop: 'calc(4px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(4px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(4px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(4px + env(safe-area-inset-left, 0px))' }}>

        {!allRated && currentWord ? (
          <>
            {/* Top bar: progress + stage info */}
            <div className="flex items-center justify-between px-3 py-1 shrink-0">
              <div className="flex items-center gap-2">
                {reviewRevealed && reviewIndex > 0 && (
                  <button
                    onClick={() => {
                      // Go back to previous word in revealed state, remove its rating so it can be re-rated
                      const prevWord = reviewData[reviewIndex - 1];
                      const newRatings = { ...reviewRatings };
                      delete newRatings[prevWord.id];
                      setReviewRatings(newRatings);
                      setReviewIndex(reviewIndex - 1);
                      setReviewRevealed(true);
                    }}
                    className="text-stone-500 hover:text-stone-300 text-[10px] md:text-xs lg:text-sm transition-colors"
                  >← Back</button>
                )}
                <span className="text-green-400 text-[10px] md:text-xs lg:text-sm font-bold">Review</span>
                <div className="flex gap-0.5 lg:gap-1">
                  {reviewData.map((_, i) => (
                    <div
                      key={i}
                      className={`w-1.5 h-1.5 md:w-2 md:h-2 lg:w-2.5 lg:h-2.5 rounded-full transition-colors ${
                        reviewRatings[reviewData[i]?.id] !== undefined
                          ? 'bg-green-400'
                          : i === reviewIndex
                          ? 'bg-white'
                          : 'bg-stone-700'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-stone-500 text-[10px] md:text-xs lg:text-sm">{reviewIndex + 1}/{reviewData.length}</span>
              </div>
              <button
                onClick={() => { saveGame(srsMap); setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('menu'); }}
                className="text-stone-600 hover:text-stone-400 text-[10px] md:text-xs lg:text-sm transition-colors"
              >Skip</button>
            </div>

            {/* Main learning area */}
            <div className="flex-1 flex flex-col px-3 overflow-y-auto min-h-0">

              {!reviewRevealed ? (
                /* ===== PRE-REVEAL: large centered hanzi ===== */
                <div
                  className="flex-1 flex flex-col items-center justify-center cursor-pointer select-none"
                  onClick={() => { setReviewRevealed(true); speakChinese(currentWord.hanzi, currentWord.id); }}
                >
                  {fontReady && <div className={`text-white font-bold leading-tight ${currentWord.hanzi.length <= 2 ? 'text-5xl md:text-7xl lg:text-8xl' : currentWord.hanzi.length === 3 ? 'text-4xl md:text-6xl lg:text-7xl' : 'text-3xl md:text-5xl lg:text-6xl'}`} style={{ fontFamily: "'Zhi Mang Xing', cursive", letterSpacing: currentWord.hanzi.length >= 3 ? '0.08em' : '0' }}>{currentWord.hanzi}</div>}
                  <p className="text-stone-500 text-[10px] md:text-xs lg:text-sm animate-pulse mt-2">{fontReady ? 'tap to reveal' : ''}</p>
                </div>
              ) : (
                /* ===== POST-REVEAL: vertically centered layout ===== */
                <div className="flex-1 flex flex-col items-center justify-center px-1" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
                  <div className="w-full max-w-md lg:max-w-lg flex flex-col gap-2 lg:gap-3">
                    {/* Header row: hanzi left + pinyin/meaning right + speaker */}
                    <div className="flex items-center gap-3 lg:gap-4">
                      {fontReady && <div className={`text-white font-bold leading-none shrink-0 ${currentWord.hanzi.length <= 2 ? 'text-3xl md:text-5xl lg:text-6xl' : currentWord.hanzi.length === 3 ? 'text-2xl md:text-4xl lg:text-5xl' : 'text-xl md:text-3xl lg:text-4xl'}`} style={{ fontFamily: "'Zhi Mang Xing', cursive", letterSpacing: currentWord.hanzi.length >= 3 ? '0.05em' : '0' }}>{currentWord.hanzi}</div>}
                      <div className="flex-1 min-w-0">
                        <div className="text-base md:text-xl lg:text-2xl xl:text-3xl text-green-300 font-medium leading-tight">{currentWord.pinyin}</div>
                        <div className="text-xs md:text-base lg:text-lg xl:text-xl text-stone-400 leading-tight truncate">{getTranslation(currentWord, uiLanguage)}</div>
                        {MULTI_MEANING.has(currentWord.hanzi) && (() => {
                          const studiedAlts = HANZI_TO_IDS[currentWord.hanzi]
                            .filter(id => id !== currentWord.id && srsMap[id]?.lastSeen > 0)
                            .map(id => VOCAB_BY_ID[id]?.english)
                            .filter(Boolean);
                          return studiedAlts.length > 0 ? (
                            <div className="text-amber-500/70 text-[9px] lg:text-xs leading-tight">
                              also: {studiedAlts.join(', ')}
                            </div>
                          ) : null;
                        })()}
                      </div>
                      <div className="shrink-0 flex items-start gap-1">
                        <button
                          onClick={() => speakChinese(currentWord.hanzi, currentWord.id)}
                          className="w-7 h-7 md:w-10 md:h-10 lg:w-12 lg:h-12 rounded-full bg-green-800/40 hover:bg-green-700/50 flex items-center justify-center text-green-200 text-xs md:text-base lg:text-lg transition-colors"
                        ><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5 md:w-5 md:h-5 lg:w-6 lg:h-6"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                        <AudioDebugFlagButton visible={canDebugAudio} payload={buildWordAudioDebugPayload(currentWord, 'review-word')} style={{ marginTop: '1px' }} />
                      </div>
                      {reps > 0 && (
                        <div className="flex gap-0.5 lg:gap-1 shrink-0">
                          {[...Array(5)].map((_, s) => (
                            <div key={s} className={`w-1 h-1 md:w-2 md:h-2 lg:w-2.5 lg:h-2.5 rounded-full ${s < mastery ? 'bg-green-500' : 'bg-stone-700'}`} />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Example sentences */}
                    {examples.length > 0 && (
                      <div className="space-y-1.5 lg:space-y-2">
                        {examples.map((ex, i) => (
                          <div key={i} className="bg-stone-900/50 border border-stone-800/40 rounded-lg px-2.5 py-1.5 lg:px-4 lg:py-2.5">
                            <div className="flex items-start justify-between gap-1.5 lg:gap-2.5">
                              <div className="min-w-0 flex-1">
                                <div className="text-sm md:text-lg lg:text-xl text-white leading-snug">{ex.zh}</div>
                                <div className="text-[10px] md:text-sm lg:text-base text-green-400/70 leading-snug">{ex.py}</div>
                                <div className="text-[10px] md:text-sm lg:text-base text-stone-500 leading-snug">{getSentenceTranslation(ex, uiLanguage, currentWord)}</div>
                              </div>
                              <div className="shrink-0 flex items-start gap-1">
                                <button
                                  onClick={() => speakSentence(ex.zh)}
                                  className="w-5 h-5 md:w-8 md:h-8 lg:w-10 lg:h-10 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[9px] md:text-sm lg:text-base transition-colors"
                                ><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4 lg:w-5 lg:h-5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                                <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, currentWord, 'review-example')} style={{ marginTop: '1px' }} />
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Rating buttons — compact row */}
                    <div className="flex gap-1 lg:gap-2 pt-1 lg:pt-2">
                      {ratingOptions.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => handleRate(opt.value)}
                          className={`${opt.color} text-white rounded-lg py-1.5 lg:py-2.5 flex-1 text-center transition-all active:scale-95`}
                        >
                          <div className="text-xs md:text-sm lg:text-base font-bold leading-tight">{opt.label}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : (
          /* ===== ALL RATED — Summary screen ===== */
          <div className="flex-1 flex flex-col items-center justify-center px-3">
            <h2 className="text-lg md:text-3xl lg:text-4xl font-bold text-green-400 mb-1">{t(uiLanguage, 'Review Complete!')}</h2>
            <p className="text-stone-400 text-xs md:text-base lg:text-lg mb-3">All {reviewData.length} words reviewed</p>
            {/* Grammar unlock notification */}
            {(() => {
              const totalNow = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
              const newGrammar = HSK_GRAMMAR.filter(t => totalNow >= t.wordsRequired && totalNow - reviewData.length < t.wordsRequired);
              if (newGrammar.length === 0) return null;
              return (
                <div className="mb-3 px-4 py-2 rounded-lg bg-green-950/40 border border-green-600/30 text-center max-w-xs">
                  <p className="text-green-400 text-xs font-bold mb-0.5">{t(uiLanguage, 'New Grammar Unlocked!')}</p>
                  {newGrammar.map(g => <p key={g.id} className="text-green-300/70 text-[11px]">{g.title}</p>)}
                  <p className="text-stone-500 text-[10px] mt-1">Check Study or Mind Map → Grammar</p>
                </div>
              );
            })()}
            <div className="grid grid-cols-7 gap-1 lg:gap-1.5 max-h-24 lg:max-h-32 overflow-y-auto px-2 mb-3">
              {reviewData.map((v, i) => {
                const rating = reviewRatings[v.id];
                const bgColor = rating === 5 ? 'bg-green-600' : rating === 4 ? 'bg-yellow-600' : rating === 3 ? 'bg-orange-600' : 'bg-red-600';
                return (
                  <div key={i} className={`${bgColor}/60 p-1 lg:p-1.5 rounded text-center`}>
                    <div className="text-sm md:text-xl lg:text-2xl text-white font-bold">{v.hanzi}</div>
                  </div>
                );
              })}
            </div>
            <button
              onClick={handleFinish}
              className="px-6 md:px-10 lg:px-14 py-2 md:py-3.5 lg:py-4 bg-green-600 text-white font-bold rounded-lg hover:bg-green-500 text-sm md:text-lg lg:text-xl transition-colors"
            >
              {t(uiLanguage, 'Next Stage →')}
            </button>
            <button
              onClick={() => { saveGame(srsMap); setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('menu'); }}
              className="mt-2 text-stone-600 hover:text-stone-400 text-[10px] md:text-sm lg:text-base transition-colors"
            >{t(uiLanguage, 'Back to Menu')}</button>

            {/* Post-stage contextual nudge */}
            {(() => {
              const totalNow = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
              const visionsJustUnlocked = totalNow >= 15 && totalNow - reviewData.length < 15;
              const forgeClose = totalNow >= 40 && totalNow < 50;
              if (visionsJustUnlocked) {
                const goToVisions = () => {
                  const smartResult = selectStudyCardsMulti(ALL_VOCAB, srsMap, SMART_TRAIN_SESSION_CAP, null, smartStudyDrillData);
                  const allBatches = smartResult.batches || [];
                  if (allBatches.length === 0) { setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('study'); return; }
                  const allCards = []; const boundaries = []; let idx = 0;
                  for (const b of allBatches) { boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length }); allCards.push(...b.cards); idx += b.cards.length; }
                  setStudySmartMix(true); setStudyBatches(boundaries); setStudyBatchIndex(0);
                  setStudyMode(boundaries[0].mode); setStudyCards(allCards); setStudyIndex(0);
                  setStudyFlipped(false); setStudyTransitioning(false); setStudyResults([]);
                  setStudyFamilyExpanded(false); setStudyConfusExpanded(false); setStudyUnlockAnim(null);
                  studyAutoPlayRef.current = -1; studyCardStartRef.current = Date.now();
                  setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false);
                  setGameState('study');
                };
                return (
                  <button onClick={goToStudy} style={{ marginTop: '12px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#b090e8', fontSize: '11px', letterSpacing: '0.02em' }}>
                    Study is now unlocked — test what you learned →
                  </button>
                );
              }
              return null;
            })()}
          </div>
        )}
      </div>
    );
  }

  // ============================================================
  // VISIONS — Anki-style flashcards with SRS
  // ============================================================
  if (gameState === 'study') {
    const activeStudyNewWordIntro = studyNewWordIntro
      || getPendingStudyPrimerCard(gameState, studyCards, studyIndex, srsMap, studyIntroShownRef.current);
    const studyCardHidden = studyTransitioning || activeStudyNewWordIntro || studyUnlockAnim;
    const studyCardTransition = studyCardHidden
      ? 'opacity 0.14s ease-out, visibility 0s linear 0.14s'
      : 'opacity 0.18s ease-in 0.06s, visibility 0s linear 0s';
    // Helper: get the current batch's skill for Smart Mix, or derive from studyMode
    const getCurrentSkillKey = (idx) => {
      if (studyBatches) {
        for (let i = studyBatches.length - 1; i >= 0; i--) {
          if (idx >= studyBatches[i].startIdx) return studyBatches[i].skill;
        }
      }
      return studyMode === 'activeRecall' || studyMode === 'cloze' || studyMode === 'collocation'
        ? 'recall'
        : studyMode === 'listening'
          ? 'listening'
          : studyMode === 'sentenceShadow' || studyMode === 'production'
            ? 'production'
            : 'reading';
    };

    const leaveStudy = ({ nextState = 'menu', stopEvent = null } = {}) => {
      stopEvent?.stopPropagation?.();
      saveGame(studyPendingAdvanceRef.current?.nextMap || srsMap);
      studyPendingAdvanceRef.current = null;
      setStudyMode(null);
      setStudySmartMix(false);
      setStudyBatches(null);
      setStudyBatchIndex(0);
      setStudyCards([]);
      setStudyIndex(0);
      setStudyFlipped(false);
      setStudyTransitioning(false);
      setStudyResults([]);
      setStudyRecoveryCard(null);
      setStudyNewWordIntro(null);
      setStudyNewWordIntroFading(false);
      setStudyFamilyExpanded(false);
      setStudyConfusExpanded(false);
      setStudyUnlockAnim(null);
      setStudyIsFreePractice(false);
      studyAutoPlayRef.current = -1;
      studyCardStartRef.current = 0;
      setGameState(nextState);
    };

    const exitStudyToMenu = (event) => leaveStudy({ nextState: 'menu', stopEvent: event });

    const seedIntroEntry = (entry) => {
      const stampedAt = Date.now();
      const seeded = isMultiEntry(entry) ? {
        ...entry,
        recall: { ...(entry.recall || newSrsCard('recall')) },
        reading: { ...(entry.reading || newSrsCard('reading')) },
        listening: { ...(entry.listening || newSrsCard('listening')) },
        production: { ...(entry.production || newSrsCard('production')) },
        phonetics: { ...(entry.phonetics || newSrsCard('phonetics')) },
        writing: { ...(entry.writing || newSrsCard('writing')) },
        context: { ...(entry.context || {}) },
        speed: { ...(entry.speed || {}) },
        confusedWith: { ...(entry.confusedWith || {}) },
      } : newMultiSrsEntry();
      ['recall', 'reading', 'listening'].forEach((skill) => {
        if (seeded[skill]?.lastSeen > 0) return;
        seeded[skill] = { ...seeded[skill], lastSeen: stampedAt, nextReview: stampedAt };
      });
      seeded.lastSeen = Math.max(seeded.lastSeen || 0, stampedAt);
      return seeded;
    };

    const clearPendingStudyAdvance = () => {
      studyPendingAdvanceRef.current = null;
    };

    const queuePendingStudyAdvance = (nextMap = srsMap, { saveProgress = false, force = false } = {}) => {
      studyPendingAdvanceRef.current = {
        nextMap,
        saveProgress,
        force,
      };
    };

    const advanceStudyCard = (nextMap = srsMap, { saveProgress = false, force = false } = {}) => {
      const nextIdx = studyIndex + 1;
      if (!force && nextIdx >= studyCards.length) return;
      setStudyTransitioning(true);
      studyAutoPlayRef.current = -1;
      const nextBatch = studySmartMix && studyBatches
        ? studyBatches.find(b => b.startIdx === nextIdx)
        : null;
      if (saveProgress) saveGame(nextMap);
      setTimeout(() => {
        setStudyFlipped(false);
        setStudyFamilyExpanded(false); setStudyConfusExpanded(false);
        if (nextBatch) {
          setStudyMode(nextBatch.mode);
          setStudyBatchIndex(studyBatches.indexOf(nextBatch));
        }
        setStudyIndex(nextIdx);
        studyCardStartRef.current = Date.now();
        revealStudyCardAfterTransition();
      }, 250);
    };

    const flushPendingStudyAdvance = () => {
      const pendingAdvance = studyPendingAdvanceRef.current;
      studyPendingAdvanceRef.current = null;
      if (!pendingAdvance) return;
      advanceStudyCard(pendingAdvance.nextMap, {
        saveProgress: pendingAdvance.saveProgress,
        force: pendingAdvance.force,
      });
    };

    const completeIntroOnlyCard = (card = studyCards[studyIndex]) => {
      if (!card?._introOnly) return;
      const nextMap = { ...srsMap };
      nextMap[card.id] = seedIntroEntry(nextMap[card.id]);
      setSrsMap(nextMap);
      setStudyResults(prev => [...prev, { vocabId: card.id, rating: null, drillType: 'introOnly' }]);

      if (studyIndex >= studyCards.length - 1) {
        saveGame(nextMap);
        return;
      }
      advanceStudyCard(nextMap, { saveProgress: true });
    };

    const dismissStudyNewWordIntro = () => {
      if (studyNewWordIntroFading) return;
      const introCard = activeStudyNewWordIntro;
      setStudyNewWordIntroFading(true);
      setTimeout(() => {
        setStudyNewWordIntro(null);
        setStudyNewWordIntroFading(false);
        if (introCard?._introOnly) completeIntroOnlyCard(introCard);
      }, 300);
    };

    const dismissStudyUnlockAnim = () => {
      const unlockCard = studyUnlockAnim?.vocab || null;
      setStudyUnlockAnim(null);
      if (unlockCard?._introOnly) {
        clearPendingStudyAdvance();
        completeIntroOnlyCard(unlockCard);
        return;
      }
      flushPendingStudyAdvance();
    };

    const handleStudyRate = (rating) => {
      const currentCard = studyCards[studyIndex];
      if (!currentCard) return;
      clearPendingStudyAdvance();
      const responseTimeMs = studyCardStartRef.current > 0 ? Date.now() - studyCardStartRef.current : undefined;
      const newMap = { ...srsMap };
      const entryBefore = newMap[currentCard.id];
      const primerState = getPrimerPresentation(currentCard, studyMode, entryBefore);
      const drillType = primerState.drillType; // custom drill id or undefined for standard skill cards
      const skillKey = primerState.skillKey || getCurrentSkillKey(studyIndex);
      const effectiveMode = primerState.mode || normalizeStudyModeForPrimer(studyMode);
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
        setStudyResults(prev => [...prev, { vocabId: currentCard.id, rating, srsBefore, srsAfter, drillType: 'phonetics' }]);
        if (studyIndex >= studyCards.length - 1) saveGame(newMap);
        if (studyIndex < studyCards.length - 1) {
          advanceStudyCard(newMap, { saveProgress: true });
        }
        return;
      }

      if (drillType === 'grammar') {
        // Grammar cards: no SRS update, just record the result and advance
        setStudyResults(prev => [...prev, { vocabId: currentCard.id, rating, drillType: 'grammar' }]);
        if (studyIndex < studyCards.length - 1) {
          advanceStudyCard(srsMap, { saveProgress: true });
        }
        return;
      }

      if (drillType === 'memoryMoment') {
        // Memory moment: no SRS update — just a nostalgic reveal, record and advance
        setStudyResults(prev => [...prev, { vocabId: currentCard.id, rating: 4, drillType: 'memoryMoment' }]);
        if (studyIndex < studyCards.length - 1) {
          advanceStudyCard();
        }
        return;
      }

      if (drillType === 'cloze') {
        // Cloze drill: update recall (producing word from sentence context)
        srsBefore = getSkillCard(entryBefore, 'recall');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'recall', rating, { isContext: false, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'recall');
      } else if (drillType === 'sentenceShadow') {
        // Sentence repetition: update production in sentence context
        srsBefore = getSkillCard(entryBefore, 'production');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'production', rating, { isContext: true, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'production');
      } else if (drillType === 'charMeaning') {
        // Character Meaning drill: update reading (shared across same-hanzi siblings)
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
      } else if (drillType === 'classifierChunk') {
        // Classifier chunk fluency: update reading for the noun (shared across siblings)
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
      } else if (drillType === 'measureWord') {
        // MW drill: update reading for the noun (front word; shared across siblings)
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
      } else if (drillType === 'antonym') {
        // Antonym drill: update reading for front word + recall for antonym word (back)
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
        // Also update recall for the antonym word on back
        const antVocab = currentCard._antonymVocab;
        if (antVocab && newMap[antVocab.id]) {
          newMap[antVocab.id] = updateSrsSkill(newMap[antVocab.id], 'recall', rating, { isContext: false, responseTimeMs });
        }
      } else if (drillType === 'synonym') {
        // Synonym drill: update reading for the shown word + reading for the answer word
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
        const synVocab = currentCard._synonymVocab;
        if (synVocab && newMap[synVocab.id]) {
          newMap[synVocab.id] = updateSrsSkill(newMap[synVocab.id], 'reading', rating, { isContext: false, responseTimeMs });
        }
      } else if (drillType === 'charDisc') {
        // Character Discrimination: update reading + track confusedWith on wrong answer
        srsBefore = getSkillCard(entryBefore, 'reading');
        const confusedWithId = rating < 3 && currentCard._foilVocab ? currentCard._foilVocab.id : undefined;
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs, confusedWithId }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
      } else if (drillType === 'radicalQuiz') {
        // Radical Quiz: update reading for the representative vocab item
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
      } else if (drillType === 'context') {
        // Reading in Context: update reading with isContext:true to increment contextHits/Misses
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: true, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
      } else if (drillType === 'wordFamily') {
        // Word Family (Spot the Intruder): update reading for anchor word + cross-word bonus below
        srsBefore = getSkillCard(entryBefore, 'reading');
        Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, 'reading', rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        srsAfter = getSkillCard(newMap[currentCard.id], 'reading');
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
        if (skillKey === 'reading' || skillKey === 'listening') {
          Object.assign(newMap, updateSrsSkillWithSiblings(newMap, currentCard.id, skillKey, rating, { isContext: false, responseTimeMs }, ALL_VOCAB, HANZI_TO_IDS));
        } else {
          newMap[currentCard.id] = updateSrsSkill(entryBefore, skillKey, rating, { isContext: false, responseTimeMs });
        }
        srsAfter = getSkillCard(newMap[currentCard.id], skillKey);
      }

      // Apply cross-word relationship bonus on successful review
      if (rating >= 3) {
        Object.assign(newMap, applyCrossWordBonus(newMap, currentCard.id, rating, ANTONYM_MAP, SYNONYM_MAP, FAMILY_MAP, {
          vocabById: VOCAB_BY_ID,
          hanziToIds: HANZI_TO_IDS,
          wordBreakdown: WORD_BREAKDOWN,
          getRadicalsForChar,
          radicalDefs: RADICAL_DEFS,
        }));
      }
      // Check if mastery level increased → trigger mastery celebration + skill flash
      const masteryBefore = getDisplayMastery(entryBefore);
      const masteryAfter = getDisplayMastery(newMap[currentCard.id]);
      const shouldShowMasteryOverlay = masteryAfter > masteryBefore && rating >= 4;
      if (shouldShowMasteryOverlay) {
        if (studyAutoPlayTimeoutRef.current) {
          clearTimeout(studyAutoPlayTimeoutRef.current);
          studyAutoPlayTimeoutRef.current = null;
        }
        stopSpeech();
        setStudyUnlockAnim({ vocab: currentCard, mastery: masteryAfter, kind: 'mastery' });
      } else if (srsAfter && srsBefore && srsAfter.easeFactor > srsBefore.easeFactor && rating >= 4) {
        // Skill improved without full mastery level — show subtle flash
        setStudySkillFlash({ skill: skillKey });
        setTimeout(() => setStudySkillFlash(null), 1500);
      }
      // Track consecutive correct answers → micro-celebration at 5 in a row
      if (rating >= 3) {
        correctStreakRef.current += 1;
        if (correctStreakRef.current === 5) {
          setStudyCelebration({
            hanzi: '厉害！',
            label: t(uiLanguage, 'Great streak!'),
          });
          setTimeout(() => setStudyCelebration(null), 1200);
        } else if (correctStreakRef.current > 0 && correctStreakRef.current % 10 === 0) {
          setStudyCelebration({
            hanzi: `🔥 ${correctStreakRef.current}连胜`,
            label: t(uiLanguage, '{count} in a row!', { count: correctStreakRef.current }),
          });
          setTimeout(() => setStudyCelebration(null), 1400);
        }
      } else {
        correctStreakRef.current = 0;
      }
      ratingCountRef.current += 1;
      if (ratingCountRef.current % 3 === 0) {
        saveGame(newMap);
      }
      setSrsMap(newMap);
      const recordedDrillType = drillType ?? (effectiveMode !== normalizeStudyModeForPrimer(studyMode) ? effectiveMode : undefined);
      setStudyResults(prev => [...prev, { vocabId: currentCard.id, rating, srsBefore, srsAfter, drillType: recordedDrillType }]);

      // Never end on wrong: if this is the last card and it was a miss, silently add one easy card
      let appendedRecovery = false;
      if (studyIndex >= studyCards.length - 1 && rating < 3 && !currentCard._isRecovery) {
        // Pick the highest-ease word in srsMap not already in this session
        const sessionIds = new Set(studyCards.map(c => c.id));
        const easyPick = ALL_VOCAB
          .filter(v => srsMap[v.id]?.lastSeen > 0 && !sessionIds.has(v.id))
          .sort((a, b) => (srsMap[b.id]?.reading?.easeFactor || 0) - (srsMap[a.id]?.reading?.easeFactor || 0))[0];
        if (easyPick) {
          setStudyCards(prev => [...prev, { ...easyPick, _isRecovery: true, _recoveryMode: 'reading' }]);
          appendedRecovery = true;
        }
      }

      // Save on last card so progress survives if user closes before hitting "Back to Menu"
      if (studyIndex >= studyCards.length - 1 && !appendedRecovery) saveGame(newMap);
      if (appendedRecovery || studyIndex < studyCards.length - 1) {
        if (shouldShowMasteryOverlay) {
          queuePendingStudyAdvance(newMap, { saveProgress: studySmartMix, force: appendedRecovery });
        } else {
          advanceStudyCard(newMap, { saveProgress: studySmartMix, force: appendedRecovery });
        }
      }
    };

    // Dismiss recovery interstitial — mark recoveryShown so it won't reappear for this struggling episode
    const handleRecoveryDismiss = () => {
      if (studyRecoveryCard?.id) {
        setSrsMap(prev => ({
          ...prev,
          [studyRecoveryCard.id]: { ...(prev[studyRecoveryCard.id] || newMultiSrsEntry()), recoveryShown: Date.now() },
        }));
      }
      setStudyRecoveryCard(null);
    };

    const studyRatingOptions = [
      { value: 0, label: t(uiLanguage, 'Forgot'),  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
      { value: 3, label: t(uiLanguage, 'Barely'),  color: '#fb923c', bg: 'rgba(251,146,60,0.10)',  border: 'rgba(251,146,60,0.30)'  },
      { value: 4, label: t(uiLanguage, 'Got it'),  color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
      { value: 5, label: t(uiLanguage, 'Obvious'), color: '#60a5fa', bg: 'rgba(96,165,250,0.10)',  border: 'rgba(96,165,250,0.30)'  },
    ];

    // ── Enrichment helpers ──
    const hskColors = { 1: '#10b981', 2: '#0ea5e9', 3: '#8b5cf6' };

    // Build disambiguation map from session cards
    const englishOverlapMap = new Map();
    studyCards.forEach(v => {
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
      const typeLabel = (() => {
        if (!typeStyle?.label) return null;
        const [hanzi, ...rest] = typeStyle.label.split(' ');
        const englishLabel = rest.join(' ');
        return englishLabel ? `${hanzi} ${t(uiLanguage, englishLabel)}` : typeStyle.label;
      })();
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
      return { hskColor, hskLabel, typeStyle, typeLabel, breakdown, antonym, family, exampleSentences, measureWord, disambigHint, transitivity: vocab.transitivity, confusables };
    };

    const getMasteryTier = (srsCard) => {
      const reps = srsCard?.repetitions ?? 0;
      const interval = srsCard?.interval ?? 0;
      if (reps === 0) return { label: 'Untouched', color: '#6b7280' };
      if (interval < 4) return { label: 'Learning', color: '#f59e0b' };
      if (interval < 14) return { label: 'Stable', color: '#86efac' };
      return { label: 'Strong', color: '#60a5fa' };
    };

    const TRACK_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
    const formatTrackDuration = (ms) => {
      const absMs = Math.abs(ms || 0);
      const minutes = Math.max(1, Math.round(absMs / 60000));
      if (minutes < 60) return `${minutes}m`;
      const hours = Math.round(absMs / 3600000);
      if (hours < 48) return `${Math.max(1, hours)}h`;
      return `${Math.max(1, Math.round(absMs / 86400000))}d`;
    };
    const getTrackProfile = (entry) => {
      if (!entry) return null;
      const now = Date.now();
      const practicedSkills = TRACK_SKILLS
        .map((skill) => ({ skill, card: getSkillCard(entry, skill) }))
        .filter(({ card }) => card?.lastSeen > 0);

      const totalReps = practicedSkills.reduce((sum, { card }) => sum + (card.repetitions || 0), 0);
      const scoredSkills = practicedSkills.map(({ skill, card }) => ({
        skill,
        card,
        score: (card.repetitions || 0) * 4 + (card.interval || 0) * 1.5 + (card.easeFactor || 0) * 2,
      }));
      const weakest = scoredSkills.length > 0 ? scoredSkills.reduce((min, item) => item.score < min.score ? item : min) : null;
      const strongest = scoredSkills.length > 0 ? scoredSkills.reduce((max, item) => item.score > max.score ? item : max) : null;
      const dueSkills = practicedSkills
        .filter(({ card }) => card?.nextReview > 0)
        .sort((a, b) => a.card.nextReview - b.card.nextReview);
      const nextDue = dueSkills[0] || null;
      const avgSpeedMs = practicedSkills
        .map(({ skill }) => entry.speed?.[skill] || null)
        .filter((v) => typeof v === 'number' && v > 0);
      const averageSpeed = avgSpeedMs.length > 0
        ? Math.round(avgSpeedMs.reduce((sum, value) => sum + value, 0) / avgSpeedMs.length)
        : null;
      const ctx = entry.context || {};
      const isolationAttempts = (ctx.isolationHits || 0) + (ctx.isolationMisses || 0);
      const contextAttempts = (ctx.contextHits || 0) + (ctx.contextMisses || 0);
      const isolationAcc = isolationAttempts > 0 ? Math.round(((ctx.isolationHits || 0) / isolationAttempts) * 100) : null;
      const contextAcc = contextAttempts > 0 ? Math.round(((ctx.contextHits || 0) / contextAttempts) * 100) : null;
      const topConfusion = entry.confusedWith
        ? Object.entries(entry.confusedWith).sort((a, b) => b[1] - a[1])[0] || null
        : null;

      const statTiles = [
        {
          key: 'depth',
          label: 'Review Depth',
          value: `${totalReps}`,
          sub: t(uiLanguage, 'Across {count} skills', { count: practicedSkills.length || 1 }),
        },
      ];

      if (nextDue) {
        const delta = nextDue.card.nextReview - now;
        statTiles.push({
          key: 'next-review',
          label: 'Next Review',
          value: delta <= 0 ? t(uiLanguage, 'Due now') : t(uiLanguage, 'In {time}', { time: formatTrackDuration(delta) }),
          sub: delta <= 0
            ? `${getSkillLabel(nextDue.skill, uiLanguage)} · ${t(uiLanguage, 'Overdue by {time}', { time: formatTrackDuration(delta) })}`
            : getSkillLabel(nextDue.skill, uiLanguage),
        });
      }

      if (weakest) {
        statTiles.push({
          key: 'weakest',
          label: 'Weakest Skill',
          value: t(uiLanguage, getSkillLabel(weakest.skill, 'en')),
          sub: t(uiLanguage, '{count}d window', { count: weakest.card.interval || 0 }),
        });
      }

      if (strongest) {
        statTiles.push({
          key: 'retention',
          label: 'Longest Hold',
          value: t(uiLanguage, '{count}d', { count: strongest.card.interval || 0 }),
          sub: getSkillLabel(strongest.skill, uiLanguage),
        });
      }

      if (contextAcc !== null) {
        statTiles.push({
          key: 'context',
          label: 'In Context',
          value: `${contextAcc}%`,
          sub: isolationAcc !== null
            ? t(uiLanguage, '{context}% vs {isolation}% isolated', { context: contextAcc, isolation: isolationAcc })
            : t(uiLanguage, 'Sentence accuracy'),
        });
      } else if (isolationAcc !== null) {
        statTiles.push({
          key: 'isolation',
          label: 'Isolation Accuracy',
          value: `${isolationAcc}%`,
          sub: t(uiLanguage, 'Outside sentences'),
        });
      }

      if (averageSpeed) {
        statTiles.push({
          key: 'pace',
          label: 'Average Pace',
          value: `${(averageSpeed / 1000).toFixed(1)}s`,
          sub: t(uiLanguage, 'Response rhythm'),
        });
      }

      if (topConfusion) {
        const [confId, count] = topConfusion;
        const confWord = VOCAB_BY_ID[confId];
        if (confWord) {
          statTiles.push({
            key: 'confusion',
            label: 'Main Confusion',
            value: confWord.hanzi,
            sub: `${count}x · ${confWord.pinyin}`,
          });
        }
      }

      const insight = weakest && strongest
        ? t(uiLanguage, 'Best in {strong}; needs support in {weak}.', {
          strong: getSkillLabel(strongest.skill, uiLanguage),
          weak: getSkillLabel(weakest.skill, uiLanguage),
        })
        : practicedSkills.length > 0
          ? t(uiLanguage, 'Tracked in {count} skills.', { count: practicedSkills.length })
          : t(uiLanguage, 'Tracking starts after the first review.');

      return { statTiles, insight };
    };

    const isCompactPhone = isMobile && isPortrait && !isTablet;
    const showFullBack = isPortrait || !isMobile || isTablet;
    const cardHeight = isPortrait
      ? (isTablet ? 'min(62vh, 560px)' : isCompactPhone ? 'min(56vh, 440px)' : 'min(58vh, 480px)')
      : isTablet
        ? 'min(62vh, 500px)'
        : isMobile
          ? 'min(54vh, 360px)'
          : 'min(62vh, 620px)';

    const sessionDone = studyResults.length >= studyCards.length && studyCards.length > 0;
    const currentVocab = studyCards[studyIndex] || null;
    const primerPresentation = currentVocab ? getPrimerPresentation(currentVocab, studyMode, srsMap[currentVocab.id]) : null;
    const effectiveStudyMode = primerPresentation?.mode || normalizeStudyModeForPrimer(studyMode);
    const effectiveDrillType = primerPresentation?.drillType;
    const enrichment = getCardEnrichment(currentVocab);
    const antEnrichment = currentVocab?._antonymVocab ? getCardEnrichment(currentVocab._antonymVocab) : null;

    // ── MODE SELECT ──
    if (!studyMode) {
      // Smart selection: analyze weakest skills across studied vocab
      const smartResult = selectStudyCardsMulti(ALL_VOCAB, srsMap, SMART_TRAIN_SESSION_CAP, null, smartStudyDrillData);
      const { recommendedMode, skillBreakdown } = smartResult;
      const studiedCountForGrammar = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
      const smartBatches = smartResult.newWordCount > 0
        ? (smartResult.batches || [])
        : injectGrammarBatch(smartResult.batches || [], studiedCountForGrammar);
      const totalSmartCards = smartBatches ? smartBatches.reduce((s, b) => s + b.cards.length, 0) : 0;
      const modes = [
        { id: 'activeRecall', icon: '📖', title: 'Recall', chineseLabel: '主动回忆', desc: 'English → Hanzi + Pinyin', gradient: 'from-violet-950/60 to-stone-950', skillKey: 'recall', accentColor: 'rgba(139,92,246,0.8)', borderColor: 'rgba(139,92,246,0.2)' },
        { id: 'reading', icon: '👁️', title: 'Read', chineseLabel: '阅读', desc: 'Hanzi → Pinyin + English', gradient: 'from-indigo-950/60 to-stone-950', skillKey: 'reading', accentColor: 'rgba(99,102,241,0.8)', borderColor: 'rgba(99,102,241,0.2)' },
        { id: 'listening', icon: '🎧', title: 'Listen', chineseLabel: '听力', desc: 'Audio → Full Card', gradient: 'from-purple-950/60 to-stone-950', skillKey: 'listening', accentColor: 'rgba(168,85,247,0.8)', borderColor: 'rgba(168,85,247,0.2)' },
      ];
      const modeDescs = { activeRecall: 'Recall', recognition: 'Read', listening: 'Listen', production: 'Use', phonetics: 'Pronounce', sentenceShadow: 'Sentence Shadow', classifierChunk: 'Classifier Chunk', charDisc: 'Spot the Diff', measureWord: 'Measure Word', antonym: 'Antonym', synonym: 'Short ↔ Long', cloze: 'Cloze', charMeaning: 'Character Meaning', grammar: 'Grammar', radicalQuiz: 'Components', context: 'In Context', collocation: 'Collocation', writing: 'Write', wordFamily: 'Word Family', memoryMoment: 'Memory' };
      return (
        <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <style>{`
            .study-card { perspective: 1200px; }
            .study-card-inner { transition: transform 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275); transform-style: preserve-3d; position: relative; }
            .study-card-inner.flipped { transform: rotateY(180deg); }
            .study-card-front, .study-card-back { backface-visibility: hidden; position: absolute; width: 100%; height: 100%; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 1rem; }
            .study-card-back { transform: rotateY(180deg); justify-content: flex-start; }
            .study-back-scroll { scrollbar-width: none; -ms-overflow-style: none; }
            .study-back-scroll::-webkit-scrollbar { display: none; }
          `}</style>
          {/* Ink-wash 幻 background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(200px, 50vw, 360px)', color: 'rgba(217,169,78,0.06)', lineHeight: 1, userSelect: 'none', animation: 'fadeIn 1.4s ease-out' }}>幻</span>
          </div>
          {/* Header */}
          <div className="px-4 md:px-8 lg:px-10 py-3 md:py-4 border-b border-amber-900/20 shrink-0 relative z-20">
            <div className="flex justify-between items-center max-w-lg lg:max-w-2xl mx-auto">
              <button type="button" onClick={exitStudyToMenu} className="text-stone-600 hover:text-stone-400 transition-colors p-1">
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
            <p className="text-amber-400/40 text-[10px] md:text-xs mb-2 tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif" }}>Choose your study mode</p>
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
                  setStudySmartMix(true);
                  setStudyBatches(boundaries);
                  setStudyBatchIndex(0);
                  setStudyMode(boundaries[0].mode);
                  setStudyCards(allCards);
                  setStudyIndex(0);
                  setStudyFlipped(false);
                  setStudyTransitioning(false);
                  setStudyResults([]);
                  // Drill intro dismissed by tap (see overlay onClick)
                  studyAutoPlayRef.current = -1;
                  studyCardStartRef.current = Date.now();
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
                    const { cards } = selectStudyCardsMulti(ALL_VOCAB, srsMap, SMART_TRAIN_SESSION_CAP, m.skillKey, smartStudyDrillData);
                    if (cards.length === 0) return;
                    setStudySmartMix(false);
                    setStudyBatches(null);
                    setStudyBatchIndex(0);
                    setStudyMode(m.id);
                    setStudyCards(cards);
                    setStudyIndex(0);
                    setStudyFlipped(false);
                    setStudyTransitioning(false);
                    setStudyResults([]);
                    studyAutoPlayRef.current = -1;
                    studyCardStartRef.current = Date.now();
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
                      <span className="block text-[10px] text-stone-500">to study</span>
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
      const getSessionDisplayRating = (result) => {
        if (result?.drillType === 'phonetics') {
          return result.rating >= 4 ? 4 : 0;
        }
        return result?.rating;
      };
      const ratingCounts = { 0: 0, 3: 0, 4: 0, 5: 0 };
      let ratingSum = 0;
      let masteredCount = 0;
      const ratedResults = studyResults.filter(r => typeof r.rating === 'number');
      const introResults = studyResults.filter(r => r.drillType === 'introOnly');
      ratedResults.forEach(r => {
        const displayRating = getSessionDisplayRating(r);
        ratingCounts[displayRating] = (ratingCounts[displayRating] || 0) + 1;
        ratingSum += displayRating;
        if (displayRating >= 4) masteredCount++;
      });
      const avgRating = ratedResults.length > 0 ? (ratingSum / ratedResults.length).toFixed(1) : '—';
      const ratingLabels = Object.fromEntries(studyRatingOptions.map((opt) => [opt.value, opt.label]));
      const getSessionResultLabel = (result) => {
        if (result?.drillType === 'phonetics') {
          return t(uiLanguage, result.rating >= 4 ? 'Good' : 'Forgot');
        }
        return ratingLabels[result?.rating] || (typeof result?.rating === 'number' && result.rating < 4 ? t(uiLanguage, 'Forgot') : '?');
      };
      const getSessionResultStyle = (result) => {
        const displayRating = getSessionDisplayRating(result);
        return studyRatingOptions.find((opt) => opt.value === displayRating) || null;
      };
      const renderSessionStatus = (result, tier = null) => {
        const resultStyle = getSessionResultStyle(result);
        return (
          <div className="shrink-0 flex items-center justify-end gap-2.5 min-w-[126px] md:min-w-[150px]">
            {tier && (
              <span className="inline-flex items-center gap-1.5 text-[10px] md:text-xs font-medium whitespace-nowrap" style={{ color: tier.color }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '999px',
                    background: tier.color,
                    boxShadow: `0 0 8px ${tier.color}44`,
                  }}
                />
                {t(uiLanguage, tier.label)}
              </span>
            )}
            <span
              className="inline-flex items-center justify-center px-2 py-0.5 md:py-1 rounded text-[11px] md:text-xs font-bold whitespace-nowrap"
              style={{
                background: `${resultStyle?.color || '#78716c'}18`,
                color: resultStyle?.color || '#78716c',
                border: `1px solid ${resultStyle?.color || '#78716c'}26`,
              }}
            >
              {getSessionResultLabel(result)}
            </span>
          </div>
        );
      };
      // "Next session" teaser: count vocab due in next 24h (rough SRS estimate)
      const nextSessionReady = Object.keys(srsMap).filter(id => {
        const e = srsMap[id];
        if (!e || e.lastSeen <= 0) return false;
        const skills = ['recall', 'recognition', 'listening'];
        return skills.some(sk => {
          const s = e[sk];
          if (!s || !s.nextReview) return false;
          return s.nextReview <= Date.now() + 86400000; // due within 24h
        });
      }).length;

      return (
        <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Ink-wash 完 background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(180px, 45vw, 320px)', color: 'rgba(139,92,246,0.06)', lineHeight: 1, userSelect: 'none' }}>完</span>
          </div>
          {/* Header */}
          <div className="px-4 md:px-8 lg:px-10 pt-2 pb-1.5 md:pt-3 md:pb-2 border-b border-amber-900/20 shrink-0 relative z-20">
            <div className="text-center">
              <span className="text-violet-300 text-sm md:text-base lg:text-lg font-bold tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif" }}>{t(uiLanguage, 'Session Complete')}</span>
            </div>
          </div>
          <div className="w-full" style={{ height: '1px', background: 'rgba(200,160,80,0.15)' }} />

          {/* Stats bar — pinned below header */}
          <div className="px-4 md:px-8 lg:px-10 py-2 shrink-0 relative z-20">
            <div className="max-w-lg lg:max-w-2xl mx-auto flex items-center justify-between px-1">
              <div className="flex gap-3">
                {studyRatingOptions.map(opt => (
                  <div key={opt.value} className="text-center">
                    <div className="text-base md:text-lg font-bold" style={{ color: opt.color }}>{ratingCounts[opt.value]}</div>
                    <div className="text-[9px] text-stone-400">{opt.label}</div>
                  </div>
                ))}
              </div>
              <div className="text-right">
                <div className="text-xs text-stone-300">{t(uiLanguage, 'Avg')} <span className="font-bold" style={{ color: '#c8a050' }}>{avgRating}</span><span className="text-stone-400">/5</span></div>
                <div className="text-[10px] text-stone-300">{t(uiLanguage, 'Got it {count}/{total}', { count: masteredCount, total: ratedResults.length || 0 })}</div>
                {introResults.length > 0 && <div className="text-[10px] text-sky-300/70">{t(uiLanguage, 'Introduced {count}', { count: introResults.length })}</div>}
              </div>
            </div>
          </div>

          {/* Scrollable word list — fills all remaining space between stats and buttons */}
          <div className="flex-1 overflow-y-auto px-4 md:px-8 lg:px-10 relative z-10" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
            <div className="max-w-lg lg:max-w-2xl mx-auto space-y-1.5 py-1">
              {(() => {
                const renderRow = (r, ri) => {
                  if (r.drillType === 'memoryMoment') {
                    const mmCard = studyCards.find(c => c.id === r.vocabId);
                    const mmVocab = VOCAB_BY_ID[r.vocabId];
                    if (!mmVocab) return null;
                    return (
                      <div key={`mm-${ri}`} className="flex items-center gap-2.5 md:gap-3 rounded-lg px-3 md:px-4 py-1.5 md:py-2 border" style={{ background: 'rgba(251,191,36,0.04)', borderColor: 'rgba(251,191,36,0.15)', animation: `fadeInUp 0.3s ease-out ${ri * 0.04}s both` }}>
                        <span className="text-lg md:text-xl font-bold shrink-0 w-8 text-center" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", color: 'rgba(251,191,36,0.7)' }}>{mmVocab.hanzi}</span>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs md:text-sm text-amber-300/70 block truncate">{mmVocab.pinyin}</span>
                          <span className="text-[11px] text-stone-400">
                            {typeof mmCard?._daysSince === 'number'
                              ? t(uiLanguage, mmCard._daysSince === 1 ? 'Memory · {count} day ago' : 'Memory · {count} days ago', { count: mmCard._daysSince })
                              : t(uiLanguage, 'Memory · {count} days', { count: '?' })}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] px-2 py-0.5 rounded font-semibold" style={{ background: 'rgba(251,191,36,0.08)', color: 'rgba(251,191,36,0.6)' }}>{t(uiLanguage, 'Long-term')}</span>
                      </div>
                    );
                  }
                  if (r.drillType === 'grammar') {
                    const grammarCard = studyCards.find(c => c.id === r.vocabId);
                    const ruleTitle = grammarCard?._grammarRule?.data?.title || grammarCard?._grammarRule?.data?.function || grammarCard?.hanzi || 'Grammar Rule';
                    return (
                      <div key={`g-${ri}`} className="flex items-center gap-2.5 md:gap-3 rounded-lg px-3 md:px-4 py-1.5 md:py-2 border" style={{ background: 'rgba(34,197,94,0.04)', borderColor: 'rgba(34,197,94,0.15)', animation: `fadeInUp 0.3s ease-out ${ri * 0.04}s both` }}>
                        <div className="shrink-0 w-6 text-center">
                          <span className="text-green-400/60 text-xs font-bold" style={{ fontFamily: "'Cinzel', serif" }}>文</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs md:text-sm text-green-300 block truncate" style={{ fontFamily: "'Cinzel', serif" }}>{ruleTitle}</span>
                          <span className="text-[13px] md:text-xs text-stone-300 block truncate">{t(uiLanguage, 'Grammar · Studied')}</span>
                        </div>
                        {renderSessionStatus(r)}
                      </div>
                    );
                  }
                  if (r.drillType === 'introOnly') {
                    const introVocab = VOCAB_BY_ID[r.vocabId];
                    if (!introVocab) return null;
                    return (
                      <div key={`intro-${ri}`} className="w-full rounded-lg px-3 py-2 md:px-4 md:py-3 bg-sky-950/20 border border-sky-700/20 flex items-center gap-3">
                        <span className="text-lg md:text-xl font-bold shrink-0 w-8 text-center" style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", color: '#f5ede0' }}>{introVocab.hanzi}</span>
                        <div className="flex-1 min-w-0">
                          <span className="text-xs md:text-sm text-sky-300/80 block truncate">{introVocab.pinyin}</span>
                          <span className="text-[13px] md:text-xs text-stone-300 block truncate">{introVocab.english?.split(/[,;]/)[0]}</span>
                        </div>
                        <span className="shrink-0 px-2 py-0.5 md:py-1 rounded text-[11px] md:text-xs font-bold" style={{ background: 'rgba(56,189,248,0.14)', color: '#7dd3fc' }}>
                          {t(uiLanguage, 'New')}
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
                      {renderSessionStatus(r, tier)}
                    </div>
                  );
                };

                const introOnlyResults = studyResults.filter(r => r.drillType === 'introOnly');
                const positiveResults = studyResults.filter(r => typeof r.rating === 'number' && r.rating >= 4);
                const struggleResults = studyResults.filter(r => typeof r.rating === 'number' && r.rating < 4);

                return (
                  <>
                    {introOnlyResults.length > 0 && (
                      <>
                        <div className="text-[10px] md:text-[11px] text-sky-300/60 uppercase tracking-wider font-bold pt-1 pb-0.5">
                          {t(uiLanguage, introOnlyResults.length === 1 ? 'Newly introduced · {count} word' : 'Newly introduced · {count} words', { count: introOnlyResults.length })}
                        </div>
                        {introOnlyResults.map((r, ri) => renderRow(r, ri))}
                      </>
                    )}
                    {positiveResults.length > 0 && (
                      <>
                        <div className={`text-[10px] md:text-[11px] text-green-400/60 uppercase tracking-wider font-bold pb-0.5 ${introOnlyResults.length > 0 ? 'pt-3' : 'pt-1'}`}>
                          {t(uiLanguage, positiveResults.length === 1 ? 'Knew it · {count} word' : 'Knew it · {count} words', { count: positiveResults.length })}
                        </div>
                        {positiveResults.map((r, ri) => renderRow(r, introOnlyResults.length + ri))}
                      </>
                    )}
                    {struggleResults.length > 0 && (
                      <>
                        <div className={`text-[10px] md:text-[11px] text-amber-500/60 uppercase tracking-wider font-bold pb-0.5 ${(positiveResults.length > 0 || introOnlyResults.length > 0) ? 'pt-3' : 'pt-1'}`}>
                          {t(uiLanguage, struggleResults.length === 1 ? 'Needs practice · {count} word' : 'Needs practice · {count} words', { count: struggleResults.length })}
                        </div>
                        {struggleResults.map((r, ri) => renderRow(r, introOnlyResults.length + positiveResults.length + ri))}
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Next session teaser */}
          {!studyIsFreePractice && nextSessionReady > 0 && (
            <div className="px-4 md:px-8 lg:px-10 py-1.5 shrink-0 relative z-20 text-center">
              <span className="text-[11px] text-stone-400">
                {t(uiLanguage, 'Next session: {count} {unit} ready to study', {
                  count: nextSessionReady,
                  unit: t(uiLanguage, nextSessionReady === 1 ? 'word' : 'words'),
                })}
              </span>
            </div>
          )}

          {/* Action buttons — pinned at bottom */}
          <div className="px-4 md:px-8 lg:px-10 py-2.5 md:py-3 shrink-0 relative z-20">
            <div className="max-w-lg lg:max-w-2xl mx-auto flex gap-3">
              <button
                type="button"
                onClick={() => {
                  if (studySmartMix) {
                    // Re-run full smart selection with batches
                    const _smartR = selectStudyCardsMulti(ALL_VOCAB, srsMap, SMART_TRAIN_SESSION_CAP, null, smartStudyDrillData);
                    const _studiedForG = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
                    const newBatches = _smartR.newWordCount > 0
                      ? (_smartR.batches || [])
                      : injectGrammarBatch(_smartR.batches || [], _studiedForG);
                    if (!newBatches || newBatches.length === 0) return;
                    const allCards = [];
                    const boundaries = [];
                    let idx = 0;
                    for (const b of newBatches) {
                      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
                      allCards.push(...b.cards);
                      idx += b.cards.length;
                    }
                    setStudyBatches(boundaries);
                    setStudyBatchIndex(0);
                    setStudyMode(boundaries[0].mode);
                    setStudyCards(allCards);
                  } else if (studyIsFreePractice && studyBatches?.length) {
                    const focusedSkill = studyBatches[0]?.skill;
                    const drillData = {
                      nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, synonymMap: SYNONYM_MAP,
                      vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN,
                      phoneticsUnlocked: true,
                      tonePairs: getTonePairs(VOCAB_BY_ID),
                      soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
                      sandhiUnlocked: true,
                      sandhiPairs: getSandhiPairs(VOCAB_BY_ID),
                      sandhiRules: getSandhiRules(VOCAB_BY_ID),
                      collocationPairs: COLLOCATION_PAIRS,
                      radicalDefs: RADICAL_DEFS,
                      getRadicalsForChar,
                      confusableMap: CONFUSABLE_MAP,
                      familyDefs: FAMILY_DEFS,
                    };
                    const result = selectFocusedSession(focusedSkill, ALL_VOCAB, srsMap, 45, drillData);
                    const newBatches = result.batches || [];
                    if (newBatches.length === 0) return;
                    const allCards = [];
                    const boundaries = [];
                    let idx = 0;
                    for (const b of newBatches) {
                      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
                      allCards.push(...b.cards);
                      idx += b.cards.length;
                    }
                    setStudyBatches(boundaries);
                    setStudyBatchIndex(0);
                    setStudyMode(boundaries[0].mode);
                    setStudyCards(allCards);
                  } else {
                    const skillKey = studyBatches?.[0]?.skill || (studyMode === 'activeRecall' ? 'recall' : studyMode === 'listening' ? 'listening' : 'recognition');
                    const { cards } = selectStudyCardsMulti(ALL_VOCAB, srsMap, SMART_TRAIN_SESSION_CAP, skillKey, smartStudyDrillData);
                    if (cards.length === 0) return;
                    setStudyCards(cards);
                  }
                  setStudyIndex(0);
                  setStudyFlipped(false);
                  setStudyTransitioning(false);
                  setStudyResults([]);
                  studyAutoPlayRef.current = -1;
                  studyCardStartRef.current = Date.now();
                }}
                className="flex-1 py-2.5 md:py-3 font-medium text-sm transition-all hover:brightness-110"
                style={{ background: 'transparent', color: '#c8a050', border: '1px solid rgba(200,160,80,0.4)', borderRadius: '6px', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}
              >
                {t(uiLanguage, 'Another Round')}
              </button>
              <button
                type="button"
                onClick={exitStudyToMenu}
                className="flex-1 py-2.5 md:py-3 font-medium text-sm transition-all hover:brightness-110"
                style={{ background: 'transparent', color: '#78716c', border: '1px solid rgba(120,113,108,0.25)', borderRadius: '6px' }}
              >
                {t(uiLanguage, 'Back to Menu')}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // ── ACTIVE SESSION ──
    if (!currentVocab) {
      return (
        <div className="w-screen h-[100dvh] flex items-center justify-center px-6" style={{ background: 'linear-gradient(180deg, #0f0a06 0%, #1c130d 100%)' }}>
          <div className="w-full max-w-md rounded-2xl border border-stone-700/50 bg-stone-950/85 p-6 text-center shadow-2xl">
            <p className="text-stone-400 text-xs tracking-[0.18em] uppercase mb-2" style={{ fontFamily: "'Cinzel', serif" }}>Study</p>
            <h2 className="text-stone-100 text-xl md:text-2xl font-semibold mb-3">No drills are ready right now.</h2>
            <p className="text-stone-400 text-sm md:text-base leading-relaxed mb-5">
              Try another skill, unlock a few more words in the Mind Map, or come back when your next study window opens.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={exitStudyToMenu}
                className="flex-1 py-2.5 rounded-lg font-medium transition-all hover:brightness-110"
                style={{ background: 'rgba(200,160,80,0.12)', border: '1px solid rgba(200,160,80,0.35)', color: '#e8c868', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}
              >
                {t(uiLanguage, 'Back to Menu')}
              </button>
              <button
                onClick={() => leaveStudy({ nextState: 'vocabulary' })}
                className="flex-1 py-2.5 rounded-lg font-medium transition-all hover:brightness-110"
                style={{ background: 'transparent', border: '1px solid rgba(120,113,108,0.35)', color: '#a8a29e' }}
              >
                {t(uiLanguage, 'Browse Mind Map')}
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Compute per-drill batch boundaries for the header counter.
    // In Smart Mix mode use the pre-computed studyBatches boundaries so that
    // batches of regular cards (activeRecall/reading/listening, all with
    // _drillType === undefined) are distinguished correctly.
    // In single-mode the whole session is one batch.
    let batchStart, batchTotal;
    if (studySmartMix && studyBatches && studyBatches[studyBatchIndex]) {
      batchStart = studyBatches[studyBatchIndex].startIdx;
      batchTotal = studyBatches[studyBatchIndex].count;
    } else {
      batchStart = 0;
      batchTotal = studyCards.length;
    }
    const batchAnswered = studyIndex - batchStart;

    // ── Collocation card — bypass flip-card system ──────────────────────────
    if (effectiveDrillType === 'collocation') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(248,113,113,0.08) 0%, #0d0608 65%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <div className="shrink-0 relative z-20">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={exitStudyToMenu} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">🎯</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#f87171' }}>Collocation</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(248,113,113,0.10)', color: 'rgba(248,113,113,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
          </div>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(248,113,113,0.04)', lineHeight: 1, userSelect: 'none' }}>{pickDecorativeBgChar(currentVocab.hanzi)}</span>
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <CollocationCard
              key={studyIndex}
              card={currentVocab}
              uiLanguage={uiLanguage}
              onResult={handleStudyRate}
            />
          </div>
        </div>
      );
    }

    // ── Reading in Context card — bypass flip-card system ──────────────────
    if (effectiveDrillType === 'context') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(56,189,248,0.07) 0%, #08090d 65%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0 relative z-20">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={exitStudyToMenu} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">📖</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#38bdf8' }}>In Context</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(56,189,248,0.10)', color: 'rgba(56,189,248,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(56,189,248,0.04)', lineHeight: 1, userSelect: 'none' }}>{pickDecorativeBgChar(currentVocab.hanzi)}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <ContextCard
              key={studyIndex}
              card={currentVocab}
              uiLanguage={uiLanguage}
              onResult={handleStudyRate}
            />
          </div>
        </div>
      );
    }

    if (effectiveDrillType === 'charDisc') {
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(52,211,153,0.07) 0%, #080c0a 60%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0 relative z-20">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={exitStudyToMenu} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">🔍</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#34d399' }}>Spot Difference</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(52,211,153,0.10)', color: 'rgba(52,211,153,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(52,211,153,0.04)', lineHeight: 1, userSelect: 'none' }}>{pickDecorativeBgChar(currentVocab.hanzi)}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <CharDiscCard
              key={studyIndex}
              card={currentVocab}
              uiLanguage={uiLanguage}
              onResult={handleStudyRate}
            />
          </div>
        </div>
      );
    }

    // ── Writing drill — bypass flip-card system ───────────────────────────
    if (effectiveDrillType === 'writing') {
      const writingInstructionsBySubtype = {
        animate: 'Pay attention to the stroke order.',
        charPick: 'Pick the matching hanzi.',
        radicalSpot: 'Pick the matching component.',
        componentBuild: 'Build the word from its components.',
      };
      const writingSubtype = currentVocab?._writingSubtype || 'animate';
      const writingInstruction = t(uiLanguage, writingInstructionsBySubtype[writingSubtype] || writingInstructionsBySubtype.animate);
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(167,139,250,0.1) 0%, #0a0906 65%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <button
            type="button"
            onClick={exitStudyToMenu}
            className="absolute top-3 left-3 md:top-4 md:left-4 z-30 pointer-events-auto text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
          </button>
          <div
            className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-4xl xl:max-w-5xl mx-auto w-full relative z-10"
            style={{ opacity: studyTransitioning ? 0 : 1, transition: 'opacity 0.2s ease-out' }}
          >
            <div className="w-full flex flex-col items-center text-center gap-2 mb-4 md:mb-5">
              <div className="flex items-baseline justify-center gap-2.5 flex-wrap">
                <span className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: 'rgb(167,139,250)' }}>
                  {getStudyModeLabel('writing', uiLanguage)}
                </span>
                <span className="text-base md:text-lg lg:text-xl font-semibold" style={{ color: 'rgba(167,139,250,0.76)' }}>
                  ({batchAnswered}/{batchTotal})
                </span>
              </div>
              {writingInstruction && (
                <p className="text-sm md:text-base lg:text-lg" style={{ color: 'rgba(240,230,211,0.9)' }}>
                  {writingInstruction}
                </p>
              )}
            </div>
            <div
              className="w-full max-w-4xl rounded-[30px] border overflow-hidden relative px-5 py-6 md:px-8 md:py-8"
              style={{
                background: 'linear-gradient(180deg, rgba(28,18,34,0.96), rgba(13,9,17,0.98))',
                borderColor: 'rgba(167,139,250,0.24)',
                boxShadow: '0 22px 55px rgba(0,0,0,0.28)',
              }}
            >
              <div
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
                style={{
                  background: 'radial-gradient(circle at 50% 0%, rgba(167,139,250,0.09), transparent 55%)',
                }}
              />
              <div
                className="absolute inset-0 pointer-events-none opacity-[0.18]"
                aria-hidden="true"
                style={{
                  backgroundImage: 'repeating-linear-gradient(135deg, rgba(167,139,250,0.08) 0, rgba(167,139,250,0.08) 1px, transparent 1px, transparent 10px)',
                }}
              />
              <div className="relative z-10 flex items-center justify-center">
                {(!currentVocab._writingSubtype || currentVocab._writingSubtype === 'animate') ? (
                  <WritingCard
                    key={`${currentVocab.id}-${studyIndex}`}
                    vocab={currentVocab}
                    uiLanguage={uiLanguage}
                    onResult={(ratingStr) => {
                      const numRating = (ratingStr === 'easy' || ratingStr === 'good') ? 4 : 1;
                      handleStudyRate(numRating);
                    }}
                  />
                ) : (
                  <WritingQuizCard
                    key={`${currentVocab.id}-${currentVocab._writingSubtype}-${studyIndex}`}
                    card={currentVocab}
                    uiLanguage={uiLanguage}
                    onResult={(ratingStr) => {
                      const numRating = (ratingStr === 'easy' || ratingStr === 'good') ? 4 : 1;
                      handleStudyRate(numRating);
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      );
    }

    // ── Radical Quiz card — bypass flip-card system ────────────────────────
    if (effectiveDrillType === 'radicalQuiz') {
      const radDef = currentVocab._radicalDef || {};
      const radicalDisplay = radDef.form || radDef.hz || '?';
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 20%, rgba(212,160,48,0.06) 0%, #080602 70%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0 relative z-20">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={exitStudyToMenu} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">⬡</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d4a030' }}>Components</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(212,160,48,0.10)', color: 'rgba(212,160,48,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: 'rgba(212,160,48,0.05)', lineHeight: 1, userSelect: 'none' }}>{radicalDisplay}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <RadicalQuizCard
              key={studyIndex}
              card={currentVocab}
              uiLanguage={uiLanguage}
              onResult={handleStudyRate}
            />
          </div>
        </div>
      );
    }

    // ── Word Family · Spot the Intruder — bypass flip-card system ───────────
    if (effectiveDrillType === 'wordFamily') {
      const famDef = currentVocab._familyDef || {};
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(94,234,212,0.07) 0%, #060d0c 65%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0 relative z-20">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={exitStudyToMenu} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">{famDef.icon || '🌿'}</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#5eead4' }}>Word Family</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(94,234,212,0.10)', color: 'rgba(94,234,212,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
          </div>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(120px, 30vw, 220px)', color: 'rgba(94,234,212,0.04)', lineHeight: 1, userSelect: 'none' }}>{famDef.icon || '族'}</span>
          </div>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
            <WordFamilyCard
              key={studyIndex}
              card={currentVocab}
              uiLanguage={uiLanguage}
              onResult={handleStudyRate}
            />
          </div>
        </div>
      );
    }

    // ── Phonetics drill card — completely separate UI, bypass flip-card system ──
    if (effectiveDrillType === 'phonetics') {
      const phoneticsHeaderLines = getPhoneticsHeaderLines(currentVocab?._phonCard, uiLanguage);
      return (
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <button
            type="button"
            onClick={exitStudyToMenu}
            className="absolute top-3 left-3 md:top-4 md:left-4 z-30 pointer-events-auto text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
          </button>
          {/* Card area */}
          <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-4xl xl:max-w-5xl mx-auto w-full relative z-10">
            <div className="w-full flex flex-col items-center text-center gap-2 mb-4 md:mb-5">
              <div className="flex items-baseline justify-center gap-2.5 flex-wrap">
                <span className="text-2xl md:text-3xl lg:text-4xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: '#d9a94e' }}>
                  {getStudyModeLabel('phonetics', uiLanguage)}
                </span>
                <span className="text-base md:text-lg lg:text-xl font-semibold" style={{ color: 'rgba(217,169,78,0.76)' }}>
                  ({batchAnswered}/{batchTotal})
                </span>
              </div>
              {phoneticsHeaderLines.map((line, index) => (
                <p
                  key={`${line}-${index}`}
                  className={index === 0 ? 'text-sm md:text-base lg:text-lg' : 'text-xs md:text-sm lg:text-base'}
                  style={{ color: index === 0 ? 'rgba(240,230,211,0.92)' : 'rgba(240,230,211,0.82)', fontWeight: index === 0 ? 600 : 500 }}
                >
                  {line}
                </p>
              ))}
            </div>
            <PhoneticsDrillCard
              key={studyIndex}
              card={currentVocab._phonCard}
              uiLanguage={uiLanguage}
              onResult={handleStudyRate}
              playAudio={speakChinese}
              showPrompt={false}
              audioDebugVisible={canDebugAudio}
              buildWordAudioDebugPayload={buildWordAudioDebugPayload}
            />
          </div>
        </div>
      );
    }

    // ── HSK badge colors (matching vocab modal levelColors) ──
    const hskBadgeClass = { 1: 'bg-emerald-700 text-emerald-100', 2: 'bg-sky-700 text-sky-100', 3: 'bg-violet-700 text-violet-100' };
    // ── Front badge row (shared across modes) — solid pills for legibility ──
    const badgeBaseClass = 'inline-flex items-center justify-center min-h-[28px] md:min-h-[30px] px-3.5 md:px-4 py-1 rounded-full text-[11px] md:text-xs lg:text-sm font-semibold tracking-[0.14em] leading-none shadow-sm border';
    const frontBadges = (
      <div className="w-full mb-5 md:mb-6 flex justify-center pointer-events-none">
        <div className="flex flex-wrap items-center justify-center gap-2.5 max-w-[280px] md:max-w-[360px]">
          <span className={`${badgeBaseClass} ${hskBadgeClass[currentVocab?.hsk] || 'bg-stone-800 text-stone-300 border-stone-600/60'}`} style={{ fontFamily: "'Cinzel', serif" }}>
            {enrichment.hskLabel}
          </span>
          {enrichment.typeStyle && (
            <span className={`${badgeBaseClass} ${enrichment.typeStyle.bg}`} style={{ fontFamily: "'Cinzel', serif" }}>
              {enrichment.typeLabel || enrichment.typeStyle.label}
            </span>
          )}
        </div>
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
            <button onClick={(e) => { e.stopPropagation(); setStudyConfusExpanded(prev => !prev); }} className="w-full flex items-center justify-between px-3 md:px-4 py-1.5 md:py-2 cursor-pointer hover:bg-amber-900/20 transition-colors">
              <span className="text-amber-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">Looks like</span>
              <span className={`text-amber-500/40 text-[11px] md:text-xs transition-transform ${studyConfusExpanded ? 'rotate-180' : ''}`}>▼</span>
            </button>
            {studyConfusExpanded && (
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
            <button onClick={(e) => { e.stopPropagation(); setStudyFamilyExpanded(prev => !prev); }} className="w-full flex items-center justify-between px-3 md:px-4 py-1.5 md:py-2 cursor-pointer hover:bg-teal-900/20 transition-colors">
              <span className="text-teal-400 text-[11px] md:text-sm uppercase tracking-wider font-bold">{enrichment.family.icon} {enrichment.family.name}</span>
              {enrichment.family.members.length > 0 && (
                <span className="flex items-center gap-1.5">
                  <span className="text-teal-500/40 text-[11px] md:text-xs">{enrichment.family.members.length}</span>
                  <span className={`text-teal-500/40 text-[11px] md:text-xs transition-transform ${studyFamilyExpanded ? 'rotate-180' : ''}`}>▼</span>
                </span>
              )}
            </button>
            {studyFamilyExpanded && enrichment.family.members.length > 0 && (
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
          const exEnrichment = effectiveStudyMode === 'antonym' && antEnrichment ? antEnrichment : enrichment;
          const exWord = effectiveStudyMode === 'antonym' && currentVocab._antonymVocab ? currentVocab._antonymVocab.hanzi : currentVocab.hanzi;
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
                      <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">{t(uiLanguage, 'With object')} <span className="text-cyan-400/60">({t(uiLanguage, 'highlighted')})</span></p>
                      <button onClick={(e) => { e.stopPropagation(); setVtGrammarTip(true); }} className="text-[9px] md:text-[11px] text-stone-500 hover:text-stone-300 transition-colors underline decoration-dotted underline-offset-2">{t(uiLanguage, "What's an object?")}</button>
                    </div>
                    {vtExamples.map((ex, i) => (
                      <div key={`vt-${i}`} className="rounded-lg px-3 md:px-4 py-1.5 md:py-2.5 bg-stone-900/50 border border-stone-800/30 text-left">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs md:text-base text-white leading-snug">{highlightVtZh(ex.zh)}</p>
                            {ex.py && <p className="text-[11px] md:text-sm text-amber-300/70 leading-snug">{ex.py}</p>}
                            <p className="text-[12px] md:text-sm text-stone-300 leading-snug">{getSentenceTranslation(ex, uiLanguage, currentVocab)}</p>
                          </div>
                          <div className="shrink-0 mt-0.5 flex items-start gap-1">
                            <button onClick={(e) => { e.stopPropagation(); speakSentence(ex.zh); }} className="w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                            <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, currentVocab, 'study-example')} style={{ marginTop: '1px' }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {viExamples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center px-1">
                      <p className="text-[10px] md:text-xs text-amber-400/70 font-medium uppercase tracking-wider">{t(uiLanguage, 'Without object')}</p>
                    </div>
                    {viExamples.map((ex, i) => (
                      <div key={`vi-${i}`} className="rounded-lg px-3 md:px-4 py-1.5 md:py-2.5 bg-stone-900/50 border border-stone-800/30 text-left">
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs md:text-base text-white leading-snug">{highlightTerm(ex.zh)}</p>
                            {ex.py && <p className="text-[11px] md:text-sm text-amber-300/70 leading-snug">{ex.py}</p>}
                            <p className="text-[12px] md:text-sm text-stone-300 leading-snug">{getSentenceTranslation(ex, uiLanguage, currentVocab)}</p>
                          </div>
                          <div className="shrink-0 mt-0.5 flex items-start gap-1">
                            <button onClick={(e) => { e.stopPropagation(); speakSentence(ex.zh); }} className="w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                            <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, currentVocab, 'study-example')} style={{ marginTop: '1px' }} />
                          </div>
                        </div>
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
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs md:text-base text-white leading-snug">{highlightTerm(ex.zh)}</p>
                      {ex.py && <p className="text-[11px] md:text-sm text-amber-300/70 leading-snug">{ex.py}</p>}
                      <p className="text-[12px] md:text-sm text-stone-300 leading-snug">{getSentenceTranslation(ex, uiLanguage, currentVocab)}</p>
                    </div>
                    <div className="shrink-0 mt-0.5 flex items-start gap-1">
                      <button onClick={(e) => { e.stopPropagation(); speakSentence(ex.zh); }} className="w-5 h-5 md:w-8 md:h-8 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[11px] md:text-sm transition-colors"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-2.5 h-2.5 md:w-4 md:h-4"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                      <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(ex, currentVocab, 'study-example')} style={{ marginTop: '1px' }} />
                    </div>
                  </div>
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
    const getTypeBadgeLabel = (type, short = false) => {
      const raw = TYPE_STYLES[type]?.label;
      if (!raw) return type || '';
      const [hanzi, ...rest] = raw.split(' ');
      const englishLabel = rest.join(' ');
      const localized = t(uiLanguage, englishLabel);
      return short ? localized : `${hanzi} ${localized}`;
    };
    const getTopicLabel = (topicId) => t(uiLanguage, TOPIC_DEFS[topicId]?.name || topicId);
    const getRegisterLabel = (register) => t(uiLanguage, register);
    const finalizeStudyInstructionText = (text) => {
      if (!text) return '';
      const trimmed = text.trim().replace(/[:：]\s*$/, '.');
      if (/[.?!]$/.test(trimmed)) return trimmed;
      return `${trimmed}.`;
    };
    const stripStudyInstructionEnding = (text) => {
      if (!text) return '';
      return text.trim().replace(/[.:：]\s*$/, '');
    };
    const getStudyInstruction = () => {
      if (!currentVocab) return { main: '', suffix: null };
      if (effectiveStudyMode === 'activeRecall') {
        return {
          main: stripStudyInstructionEnding(t(uiLanguage, 'Say it in Chinese:')),
          suffix: finalizeStudyInstructionText(t(uiLanguage, 'using {count} hanzi:', { count: currentVocab.hanzi.length })),
        };
      }
      if (effectiveStudyMode === 'listening') {
        return {
          main: stripStudyInstructionEnding(t(uiLanguage, 'Listen and identify')),
          suffix: finalizeStudyInstructionText(t(uiLanguage, '{count} hanzi', { count: currentVocab.hanzi.length })),
        };
      }
      if (effectiveStudyMode === 'cloze') {
        return {
          main: stripStudyInstructionEnding(t(uiLanguage, 'Fill in the blank')),
          suffix: finalizeStudyInstructionText(t(uiLanguage, 'using {count} hanzi:', { count: currentVocab.hanzi.length })),
        };
      }
      if (effectiveStudyMode === 'reading') return { main: finalizeStudyInstructionText(t(uiLanguage, 'What does this mean?')), suffix: null };
      if (effectiveStudyMode === 'sentenceShadow') return { main: finalizeStudyInstructionText(t(uiLanguage, 'Repeat the sentence aloud:')), suffix: null };
      if (effectiveStudyMode === 'classifierChunk') return { main: finalizeStudyInstructionText(t(uiLanguage, 'Read the chunk aloud')), suffix: null };
      if (effectiveStudyMode === 'measureWord') return { main: finalizeStudyInstructionText(t(uiLanguage, 'What measure word?')), suffix: null };
      if (effectiveStudyMode === 'antonym') return { main: finalizeStudyInstructionText(t(uiLanguage, 'What is the opposite?')), suffix: null };
      if (effectiveStudyMode === 'synonym') {
        return {
          main: finalizeStudyInstructionText(currentVocab._synonymDir === 'longToShort' ? t(uiLanguage, 'What is the shorter form?') : t(uiLanguage, 'What is the fuller form?')),
          suffix: null,
        };
      }
      if (effectiveStudyMode === 'charMeaning') {
        return { main: finalizeStudyInstructionText(ziUnlocked ? t(uiLanguage, 'What does this 字 mean?') : t(uiLanguage, 'What does this character mean?')), suffix: null };
      }
      if (effectiveStudyMode === 'grammar') return { main: finalizeStudyInstructionText(t(uiLanguage, 'Try to recall this grammar rule')), suffix: null };
      const [instruction] = getStudyModeInstructions(effectiveStudyMode, uiLanguage);
      return { main: finalizeStudyInstructionText(instruction), suffix: null };
    };
    const studyInstruction = getStudyInstruction();
    let frontContent, backContent;
    const flashcardCoreBandClass = isCompactPhone
      ? 'flex-1 w-full flex flex-col items-center justify-start pt-11 md:pt-16 lg:pt-[4.5rem]'
      : 'flex-1 w-full flex flex-col items-center justify-start pt-14 md:pt-16 lg:pt-[4.5rem]';
    const flashcardFaceClass = 'text-center px-6 relative w-full h-full flex flex-col items-center';
    const flashcardScrollableFaceClass = `${flashcardFaceClass} study-back-scroll`;
    const flashcardBadgeOverlay = (
      <div className="absolute top-3 md:top-4 lg:top-5 inset-x-0 flex justify-center pointer-events-none">
        {frontBadges}
      </div>
    );
    const flashcardHeroShellClass = isCompactPhone
      ? 'w-full flex flex-col items-center pt-[3.85rem] md:pt-[5.5rem] lg:pt-[6.1rem]'
      : 'w-full flex flex-col items-center pt-[4.75rem] md:pt-[5.5rem] lg:pt-[6.1rem]';
    const flashcardBackHeroShellClass = isCompactPhone
      ? 'w-full flex flex-col items-center pt-[3.15rem] md:pt-[4.45rem] lg:pt-[4.95rem]'
      : 'w-full flex flex-col items-center pt-[3.9rem] md:pt-[4.45rem] lg:pt-[4.95rem]';
    const activeRecallHeroFrameClass = isCompactPhone
      ? 'w-full min-h-[168px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center'
      : 'w-full min-h-[220px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center';
    const readingHeroFrameClass = isCompactPhone
      ? 'w-full min-h-[168px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center'
      : 'w-full min-h-[220px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center';
    const listeningHeroFrameClass = isCompactPhone
      ? 'w-full min-h-[168px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center'
      : 'w-full min-h-[220px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center';
    if (effectiveStudyMode === 'activeRecall') {
      frontContent = (
        <div className={flashcardFaceClass}>
          {flashcardBadgeOverlay}
          <div className={flashcardHeroShellClass}>
            <div className={activeRecallHeroFrameClass}>
              <div className="w-full max-w-[85%] flex flex-col items-center justify-center">
                <p className="text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-medium leading-relaxed text-center" style={{ color: '#d4c4a0' }}>{getTranslation(currentVocab, uiLanguage)}</p>
              </div>
            </div>
          </div>
        </div>
      );
      backContent = (
        <div className={flashcardScrollableFaceClass} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {flashcardBadgeOverlay}
          <div className={flashcardBackHeroShellClass}>
            <div className={activeRecallHeroFrameClass}>
              <div className="w-full flex flex-col items-center">
                <div className="flex items-center justify-center gap-2 w-full">
                  <div className="w-9 h-9 md:w-10 md:h-10 shrink-0" />
                  <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
                  <div className="flex items-start gap-1 shrink-0">
                    <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi, currentVocab.id); }} className="w-9 h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:opacity-100 opacity-50 transition-all" style={{ background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.15)', color: '#c8a050' }}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 md:w-6 md:h-6"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                    <AudioDebugFlagButton visible={canDebugAudio} payload={buildWordAudioDebugPayload(currentVocab, 'study-word')} style={{ marginTop: '1px' }} />
                  </div>
                </div>
                <p className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium mt-3 md:mt-4" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
                <p className="text-sm md:text-base lg:text-lg xl:text-xl mt-2 md:mt-3" style={{ color: 'rgba(240,230,211,0.6)' }}>{getTranslation(currentVocab, uiLanguage)}{currentVocab.register && currentVocab.register !== 'informal' && <span className={`ml-1.5 text-[10px] md:text-xs px-1.5 py-0.5 rounded ${currentVocab.register === 'literary' ? 'bg-violet-900/60 text-violet-300' : 'bg-sky-900/60 text-sky-300'}`}>{getRegisterLabel(currentVocab.register)}</span>}</p>
              </div>
            </div>
            <div className="w-full mt-1 md:mt-3">
              {backEnrichment}
            </div>
          </div>
        </div>
      );
    } else if (effectiveStudyMode === 'reading' || effectiveStudyMode === 'production') {
      const isProductionMode = effectiveStudyMode === 'production';
      frontContent = (
        <div className={flashcardFaceClass}>
          <div className="w-full h-full flex flex-col items-center justify-center">
            <div className={readingHeroFrameClass}>
              <div className="w-full flex flex-col items-center">
                <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
                {isProductionMode ? (
                  <p className="text-sm md:text-base lg:text-lg xl:text-xl mt-4 text-center" style={{ color: 'rgba(240,230,211,0.55)' }}>
                    {getTranslation(currentVocab, uiLanguage)}
                  </p>
                ) : (
                  <>
                    <p className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium mt-4 opacity-0 pointer-events-none select-none" aria-hidden="true" style={{ color: '#5eead4' }}>
                      {currentVocab.pinyin}
                    </p>
                    <p className="text-lg md:text-xl lg:text-2xl xl:text-3xl mt-3 opacity-0 pointer-events-none select-none" aria-hidden="true" style={{ color: 'rgba(240,230,211,0.6)' }}>
                      {getTranslation(currentVocab, uiLanguage)}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      );
      backContent = (
        <div className={flashcardScrollableFaceClass} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {flashcardBadgeOverlay}
          <div className={flashcardBackHeroShellClass}>
            <div className={readingHeroFrameClass}>
              <div className="w-full flex flex-col items-center">
                <div className="flex items-center justify-center gap-2 w-full">
                  <div className="w-9 h-9 md:w-10 md:h-10 shrink-0" />
                  <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
                  <div className="flex items-start gap-1 shrink-0">
                    <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi, currentVocab.id); }} className="w-9 h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center hover:opacity-100 opacity-50 transition-all" style={{ background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.15)', color: '#c8a050' }}><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 md:w-6 md:h-6"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg></button>
                    <AudioDebugFlagButton visible={canDebugAudio} payload={buildWordAudioDebugPayload(currentVocab, 'study-word')} style={{ marginTop: '1px' }} />
                  </div>
                </div>
                <p className="text-base md:text-xl lg:text-2xl xl:text-3xl font-medium mt-3" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
                <p className="text-lg md:text-xl lg:text-2xl xl:text-3xl mt-2" style={{ color: 'rgba(240,230,211,0.6)' }}>{getTranslation(currentVocab, uiLanguage)}{currentVocab.register && currentVocab.register !== 'informal' && <span className={`ml-1.5 text-[10px] md:text-xs px-1.5 py-0.5 rounded ${currentVocab.register === 'literary' ? 'bg-violet-900/60 text-violet-300' : 'bg-sky-900/60 text-sky-300'}`}>{getRegisterLabel(currentVocab.register)}</span>}</p>
              </div>
            </div>
            <div className="w-full mt-1 md:mt-3">
              {backEnrichment}
            </div>
          </div>
        </div>
      );
    } else if (effectiveStudyMode === 'sentenceShadow') {
      const sentence = currentVocab._sentence;
      frontContent = (
        <div className={flashcardFaceClass}>
          {flashcardBadgeOverlay}
          <div className={flashcardHeroShellClass}>
            <div className="w-full min-h-[220px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center gap-5 md:gap-6">
              {sentence && (
                <>
                  <p className="text-xl md:text-2xl lg:text-3xl xl:text-4xl leading-relaxed text-center" style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{sentence.zh}</p>
                  <div className="flex items-start justify-center gap-1.5 mx-auto">
                    <button
                      onClick={(e) => { e.stopPropagation(); speakSentence(sentence.zh); }}
                      className="w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center transition-all hover:opacity-100 opacity-80"
                      style={{ background: 'rgba(248,113,113,0.12)', color: '#fca5a5', border: '1px solid rgba(248,113,113,0.25)' }}
                      aria-label="Play sentence audio"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 md:w-6 md:h-6"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg>
                    </button>
                    <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(sentence, currentVocab, 'sentence-shadow-front')} style={{ marginTop: '2px' }} />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      );
      backContent = (
        <div className={flashcardScrollableFaceClass} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {flashcardBadgeOverlay}
          <div className={flashcardHeroShellClass}>
            <div className="w-full min-h-[220px] md:min-h-[250px] lg:min-h-[290px] flex flex-col items-center justify-center gap-3 md:gap-4">
              {sentence && (
                <>
                  <p className="text-lg md:text-xl lg:text-2xl xl:text-3xl text-stone-300 leading-relaxed text-center" style={{ fontFamily: "'Noto Serif SC', serif" }}>
                    {sentence.zh}
                  </p>
                  {sentence.py && <p className="text-sm md:text-base lg:text-lg text-rose-200/80">{sentence.py}</p>}
                  <p className="text-xs md:text-sm text-stone-300 text-center">{getSentenceTranslation(sentence, uiLanguage)}</p>
                  <div className="flex items-start justify-center gap-1.5">
                    <button
                      onClick={(e) => { e.stopPropagation(); speakSentence(sentence.zh); }}
                      className="w-10 h-10 rounded-full flex items-center justify-center transition-all hover:opacity-100 opacity-75"
                      style={{ background: 'rgba(248,113,113,0.12)', color: '#fca5a5', border: '1px solid rgba(248,113,113,0.25)' }}
                      aria-label="Replay sentence audio"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg>
                    </button>
                    <AudioDebugFlagButton visible={canDebugAudio} payload={buildSentenceAudioDebugPayload(sentence, currentVocab, 'sentence-shadow-back')} style={{ marginTop: '2px' }} />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      );
    } else if (effectiveStudyMode === 'classifierChunk') {
      frontContent = (
        <div className={`text-center px-6 relative w-full h-full flex flex-col items-center justify-center ${badgeSafeTopClass}`}>
          {frontBadges}
          <p className="text-3xl md:text-5xl lg:text-6xl xl:text-7xl font-bold mb-3 tracking-wide" style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>
            {currentVocab._chunkHanzi}
          </p>
          <p className="text-stone-400 text-[11px] md:text-xs tracking-wider uppercase">{t(uiLanguage, 'Classifier fluency')}</p>
        </div>
      );
      backContent = (
        <div className={`text-center w-full h-full flex flex-col items-center study-back-scroll relative ${badgeSafeTopClass}`} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <div className="bg-sky-900/20 border border-sky-600/30 rounded-xl px-5 py-3 mb-3">
            <p className="text-3xl md:text-4xl lg:text-5xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: '#7dd3fc' }}>{currentVocab._chunkHanzi}</p>
            <p className="text-sm md:text-base lg:text-lg text-sky-200/85">{currentVocab._chunkPinyin}</p>
            <p className="text-xs text-stone-300">{uiLanguage === 'spanish' ? (currentVocab._chunkGlossSpanish || currentVocab._chunkGloss) : currentVocab._chunkGloss}</p>
          </div>
          {currentVocab._mwAnswer && (
            <p className="text-xs md:text-sm text-stone-400 mb-3">
              {t(uiLanguage, 'Classifier:')} <span className="text-sky-300">{currentVocab._mwAnswer.hz}</span> ({currentVocab._mwAnswer.py})
            </p>
          )}
          {backEnrichment}
        </div>
      );
    } else if (effectiveStudyMode === 'measureWord') {
      // Measure Word drill: "What measure word goes with this noun?"
      const mwAnswer = currentVocab._mwAnswer;
      frontContent = (
        <div className={`text-center px-6 relative w-full h-full flex flex-col items-center justify-center ${badgeSafeTopClass}`}>
          {frontBadges}
          <p className={`${hanziSizeClass} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-sm md:text-base mb-3" style={{ color: '#f0e6d3' }}>{getTranslation(currentVocab, uiLanguage)?.split(/[,;]/)[0]}</p>
          <p className="text-lg md:text-xl text-teal-400/60 font-bold tracking-wide" style={{ fontFamily: "'Noto Serif SC', serif" }}>
            一 <span className="text-teal-400/30">___</span> {currentVocab.hanzi}
          </p>
        </div>
      );
      backContent = (
        <div className={`text-center w-full h-full flex flex-col items-center study-back-scroll relative ${badgeSafeTopClass}`} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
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
    } else if (effectiveStudyMode === 'antonym') {
      // Antonym drill: "What is the opposite?"
      const antVocab = currentVocab._antonymVocab;
      frontContent = (
        <div className={`text-center px-6 relative w-full h-full flex flex-col items-center justify-center ${badgeSafeTopClass}`}>
          {frontBadges}
          <p className={`${hanziSizeClass} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl font-medium" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
          <p className="text-sm md:text-base lg:text-lg xl:text-xl" style={{ color: '#f0e6d3' }}>{getTranslation(currentVocab, uiLanguage)}</p>
        </div>
      );
      const antHanziSize = antVocab && antVocab.hanzi?.length <= 2 ? 'text-3xl md:text-5xl lg:text-6xl xl:text-7xl' : 'text-2xl md:text-4xl lg:text-5xl xl:text-6xl';
      backContent = (
        <div className={`text-center w-full h-full flex flex-col items-center study-back-scroll relative ${badgeSafeTopClass}`} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className="text-lg md:text-xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.4)' }}>{currentVocab.hanzi}</p>
          <p className="text-xs mb-3" style={{ color: 'rgba(240,230,211,0.3)' }}>{getTranslation(currentVocab, uiLanguage)?.split(/[,;]/)[0]}</p>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'rgba(240,230,211,0.3)', fontFamily: "'Cinzel', serif" }}>{t(uiLanguage, 'opposite')}</p>
          {antVocab && (
            <div className="bg-rose-900/25 border border-rose-600/30 rounded-xl px-5 py-3 mb-3">
              <p className={`${antHanziSize} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#fca5a5' }}>{antVocab.hanzi}</p>
              <p className="text-base md:text-lg lg:text-xl xl:text-2xl" style={{ color: 'rgba(252,165,165,0.7)' }}>{antVocab.pinyin}</p>
              <p className="text-sm" style={{ color: 'rgba(240,230,211,0.6)' }}>{getTranslation(antVocab, uiLanguage)}</p>
            </div>
          )}
          {backEnrichment}
        </div>
      );
    } else if (effectiveStudyMode === 'synonym') {
      // Synonym drill: short ↔ long form pairs (the "Mutant" concept)
      const synVocab = currentVocab._synonymVocab;
      const isLongToShort = currentVocab._synonymDir === 'longToShort';
      const synHanziSize = synVocab && synVocab.hanzi?.length <= 2 ? 'text-3xl md:text-5xl lg:text-6xl xl:text-7xl' : 'text-2xl md:text-4xl lg:text-5xl xl:text-6xl';
      frontContent = (
        <div className={`text-center px-6 relative w-full h-full flex flex-col items-center justify-center ${badgeSafeTopClass}`}>
          {frontBadges}
          <p className={`${hanziSizeClass} font-bold mb-1`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl font-medium" style={{ color: '#5eead4' }}>{currentVocab.pinyin}</p>
          <p className="text-sm md:text-base lg:text-lg xl:text-xl" style={{ color: '#f0e6d3' }}>{currentVocab.english}</p>
        </div>
      );
      backContent = (
        <div className={`text-center w-full h-full flex flex-col items-center visions-back-scroll relative ${badgeSafeTopClass}`} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className="text-lg md:text-xl font-bold mb-1" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.4)' }}>{currentVocab.hanzi}</p>
          <p className="text-xs mb-3" style={{ color: 'rgba(240,230,211,0.3)' }}>{currentVocab.english?.split(/[,;]/)[0]}</p>
          <p className="text-xs uppercase tracking-widest mb-2" style={{ color: 'rgba(240,230,211,0.3)', fontFamily: "'Cinzel', serif" }}>{isLongToShort ? t(uiLanguage, 'shorter form') : t(uiLanguage, 'fuller form')}</p>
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
    } else if (effectiveStudyMode === 'cloze') {
      // Sentence Cloze drill: fill in the blank
      const sentence = currentVocab._sentence;
      const blankedZh = sentence ? sentence.zh.replace(currentVocab.hanzi, '______') : '';
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center">
          <div className="absolute top-3 md:top-4 lg:top-5 inset-x-0 flex justify-center pointer-events-none">
            {frontBadges}
          </div>
          <div className={flashcardCoreBandClass}>
            <p className="text-xl md:text-2xl lg:text-3xl xl:text-4xl leading-relaxed mb-3" style={{ fontFamily: "'Noto Serif SC', serif", color: '#d4c4a0' }}>{blankedZh}</p>
            {sentence && <p className="text-[13px] md:text-sm lg:text-base text-stone-300 leading-relaxed">{getSentenceTranslation(sentence, uiLanguage, currentVocab)}</p>}
          </div>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center study-back-scroll relative" style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          <div className="absolute top-3 md:top-4 lg:top-5 inset-x-0 flex justify-center pointer-events-none">
            {frontBadges}
          </div>
          <div className={flashcardCoreBandClass}>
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
              <p className="text-xs" style={{ color: 'rgba(240,230,211,0.6)' }}>{getTranslation(currentVocab, uiLanguage)}</p>
            </div>
            {backEnrichment}
          </div>
        </div>
      );
    } else if (effectiveStudyMode === 'charMeaning') {
      // Character Meaning drill: what does this character mean?
      const breakdown = currentVocab._breakdown;
      const targetChar = currentVocab._targetChar;
      const targetIdx = currentVocab._targetIdx;
      frontContent = (
        <div className={`text-center px-6 relative w-full h-full flex flex-col items-center justify-center ${badgeSafeTopClass}`}>
          {frontBadges}
          <p className="text-3xl md:text-5xl lg:text-6xl xl:text-7xl font-bold mb-2 tracking-wider" style={{ fontFamily: "'Noto Serif SC', serif" }}>
            {currentVocab.hanzi.split('').map((ch, i) => (
              <span key={i} className={breakdown && i === targetIdx ? 'underline decoration-violet-500/50 underline-offset-4' : ''} style={{ color: breakdown && i === targetIdx ? '#a78bfa' : 'rgba(240,230,211,0.3)' }}>{ch}</span>
            ))}
          </p>
          <p className="text-sm md:text-base lg:text-lg mt-1" style={{ color: 'rgba(240,230,211,0.5)' }}>{getTranslation(currentVocab, uiLanguage)}</p>
        </div>
      );
      backContent = (
        <div className={`text-center w-full h-full flex flex-col items-center study-back-scroll relative ${badgeSafeTopClass}`} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <p className={`${hanziSizeClass} font-bold mb-2`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
          <p className="text-sm md:text-base lg:text-lg mb-3" style={{ color: 'rgba(240,230,211,0.6)' }}>{getTranslation(currentVocab, uiLanguage)}</p>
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
                {breakdown.map(p => p.meaning).join(' + ')} → {getTranslation(currentVocab, uiLanguage)}
              </p>
            </div>
          )}
          {backEnrichment}
        </div>
      );
    } else if (effectiveStudyMode === 'grammar') {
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
          <p className="text-xl md:text-2xl lg:text-3xl xl:text-4xl font-bold mb-3" style={{ color: gColor.accent, fontFamily: "'Cinzel', serif" }}>
            {gData.title || (rule?.hanzi ? `${rule.hanzi} — ${gData.function}` : gData.function)}
          </p>
          {gData.pattern && <p className="text-sm md:text-base lg:text-lg leading-relaxed mb-2" style={{ fontFamily: "'Noto Serif SC', serif", color: 'rgba(240,230,211,0.8)' }}>{gData.pattern}</p>}
        </div>
      );
      backContent = (
        <div className="text-left w-full h-full flex flex-col study-back-scroll relative px-5 md:px-6" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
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
            <div className="space-y-1.5 mt-4">
              {gData.examples.slice(0, 3).map((ex, i) => (
                <div key={i} className="rounded-lg px-3 py-1.5 border" style={{ background: gColor.bg, borderColor: gColor.border }}>
                  <p className="text-xs md:text-base text-white leading-snug" style={{ fontFamily: "'Noto Serif SC', serif" }}>{ex.zh}</p>
                  <p className="text-[11px] md:text-sm leading-snug" style={{ color: gColor.accent, opacity: 0.7 }}>{ex.py}</p>
                  <p className="text-[11px] md:text-sm text-stone-300 leading-snug">{getSentenceTranslation(ex, uiLanguage, currentVocab)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    } else {
      // listening
      frontContent = (
        <div className={flashcardFaceClass}>
          <div className={flashcardHeroShellClass}>
            <div className={`${listeningHeroFrameClass} w-full max-w-[320px] md:max-w-[380px]`}>
              <div className="flex items-start justify-center gap-1.5 mx-auto">
                <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi, currentVocab.id); }} className="w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center transition-all hover:opacity-100 opacity-95" style={{ background: 'rgba(200,160,80,0.12)', color: '#c8a050', border: '1px solid rgba(200,160,80,0.24)', boxShadow: '0 14px 30px rgba(0,0,0,0.22)' }}>
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 md:w-7 md:h-7"><path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" /><path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.061Z" /></svg>
                </button>
                <AudioDebugFlagButton visible={canDebugAudio} payload={buildWordAudioDebugPayload(currentVocab, 'listening-drill')} style={{ marginTop: '3px' }} />
              </div>
            </div>
          </div>
        </div>
      );
      backContent = (() => {
        const homophones = ALL_VOCAB.filter(v => v.pinyin === currentVocab.pinyin && srsMap[v.id]?.lastSeen > 0);
        // When there are multiple homophones all are correct — no highlighting.
        // Only highlight when there is exactly one match (unambiguous).
        const highlightTarget = homophones.length === 1;
        return (
          <div className={flashcardScrollableFaceClass} style={{ paddingBottom: '12px', overflowY: 'auto' }}>
            {flashcardBadgeOverlay}
            <div className={flashcardHeroShellClass}>
              <div className={`${listeningHeroFrameClass} gap-6 md:gap-7`}>
                <div className="w-full max-w-[320px] md:max-w-[380px] flex flex-col items-center">
                  <p className="text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-medium" style={{ color: '#f5ede0' }}>{currentVocab.pinyin}</p>
                </div>

                <div className="w-full flex flex-wrap justify-center gap-3 px-4 md:px-6">
                  {homophones.map(v => {
                    const isTarget = highlightTarget && v.id === currentVocab.id;
                    return (
                      <div key={v.id} className="flex flex-col items-center rounded-xl px-4 py-3" style={{
                        background: isTarget ? 'rgba(200,160,80,0.08)' : 'rgba(120,113,108,0.08)',
                        border: `1px solid ${isTarget ? 'rgba(200,160,80,0.24)' : 'rgba(120,113,108,0.18)'}`,
                        minWidth: '96px',
                        minHeight: '116px',
                        justifyContent: 'center',
                      }}>
                        <p className="text-3xl md:text-4xl lg:text-5xl xl:text-6xl font-bold mb-2" style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0', lineHeight: 1 }}>{v.hanzi}</p>
                        <p className="text-xs md:text-sm leading-snug text-center max-w-[120px]" style={{ color: 'rgba(240,230,211,0.72)' }}>{getTranslation(v, uiLanguage)?.split(/[,;]/)[0]}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="w-full max-w-[320px] md:max-w-[380px] flex flex-col items-center min-h-[20px] mt-1 md:mt-2">
                {homophones.length > 1 && (
                  <p className="text-stone-500 text-[10px] uppercase tracking-widest">
                    {homophones.length} matches — all correct
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })();
    }

    // ── Memory Moment card — full-screen nostalgic reveal ─────────────────────
    if (effectiveDrillType === 'memoryMoment') {
      const mmBreakdown = WORD_BREAKDOWN[currentVocab.hanzi] || null;
      const mmSentences = EXAMPLE_SENTENCES[currentVocab.id] || [];
      const mmShortest = mmSentences.length > 0 ? mmSentences.reduce((a, b) => a.zh.length <= b.zh.length ? a : b) : null;
      return (
        <div className="w-screen flex flex-col relative" style={{ background: 'radial-gradient(ellipse at 50% 0%, rgba(251,191,36,0.06) 0%, #0f0a06 70%)', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Ink-wash background glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(180px, 45vw, 320px)', color: 'rgba(251,191,36,0.04)', lineHeight: 1, userSelect: 'none' }}>忆</span>
          </div>
          {/* Header */}
          <div className="shrink-0 relative z-20">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={exitStudyToMenu} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <span className="text-sm md:text-base font-bold tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif", color: 'rgba(251,191,36,0.7)' }}>记忆 · {t(uiLanguage, 'Long-term Memory')}</span>
              </div>
            </div>
          </div>
          {/* Card body */}
          <div className="flex-1 flex flex-col items-center justify-center px-4 relative z-10" style={{ opacity: studyTransitioning ? 0 : 1, transition: 'opacity 0.25s' }}>
            <div className="w-full max-w-sm md:max-w-md mx-auto text-center space-y-3">
              {/* Days since badge */}
              <p className="text-xs uppercase tracking-widest font-semibold" style={{ color: 'rgba(251,191,36,0.6)', fontFamily: "'Cinzel', serif" }}>
                {t(
                  uiLanguage,
                  currentVocab._daysSince === 1
                    ? 'You learned this {count} day ago · You still know it'
                    : 'You learned this {count} days ago · You still know it',
                  { count: currentVocab._daysSince }
                )}
              </p>
              {/* Big hanzi */}
              <p className="font-bold leading-none" style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(72px, 20vw, 120px)', color: '#fbbf24', textShadow: '0 0 60px rgba(251,191,36,0.25)' }}>{currentVocab.hanzi}</p>
              {/* Pinyin */}
              <p className="text-2xl md:text-3xl font-medium" style={{ color: 'rgba(217,169,78,0.9)' }}>{currentVocab.pinyin}</p>
              {/* English */}
              <p className="text-sm md:text-base text-stone-300">{getTranslation(currentVocab, uiLanguage)}</p>
              {/* Character breakdown */}
              {mmBreakdown && mmBreakdown.length > 1 && (
                <div className="flex justify-center gap-4 flex-wrap pt-1">
                  {mmBreakdown.map((b, i) => (
                    <div key={i} className="text-center">
                      <span className="block text-xl text-stone-300" style={{ fontFamily: "'Noto Serif SC', serif" }}>{b.char}</span>
                      <span className="block text-xs text-stone-400 mt-0.5">{b.meaning}</span>
                    </div>
                  ))}
                </div>
              )}
              {/* Shortest example sentence */}
              {mmShortest && (
                <div className="mt-2 px-4 py-3 rounded-xl text-left mx-auto max-w-xs" style={{ background: 'rgba(251,191,36,0.05)', border: '1px solid rgba(251,191,36,0.12)' }}>
                  <p className="text-sm text-stone-200 leading-snug" style={{ fontFamily: "'Noto Serif SC', serif" }}>{mmShortest.zh}</p>
                  <p className="text-xs text-stone-400 mt-1">{mmShortest.py}</p>
                  <p className="text-xs text-stone-400 mt-0.5">{getSentenceTranslation(mmShortest, uiLanguage, currentVocab)}</p>
                </div>
              )}
              {/* Continue button */}
              <button
                onClick={() => handleStudyRate(4)}
                className="mt-4 px-8 py-3 rounded-xl font-semibold text-sm transition-all hover:brightness-110"
                style={{ background: 'rgba(251,191,36,0.12)', color: '#fbbf24', border: '1px solid rgba(251,191,36,0.3)', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}
              >
                继续 · {t(uiLanguage, 'Continue')}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
        <style>{`
          .study-card { perspective: 1400px; }
          .study-card-inner { transition: transform 0.46s cubic-bezier(0.22, 0.7, 0.2, 1); transform-style: preserve-3d; transform-origin: center center; will-change: transform; position: relative; }
          .study-card-inner.flipped { transform: rotateY(180deg); }
          .study-card-front, .study-card-back { backface-visibility: hidden; -webkit-backface-visibility: hidden; position: absolute; width: 100%; height: 100%; top: 0; left: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 1.75rem; box-sizing: border-box; transform-style: preserve-3d; }
          .study-card-back { transform: rotateY(180deg); }
          .study-back-scroll { scrollbar-width: none; -ms-overflow-style: none; }
          .study-back-scroll::-webkit-scrollbar { display: none; }
        `}</style>
        {/* Header */}
        <div className="shrink-0 relative z-20">
          <div className="relative px-4 md:px-6 lg:px-8 py-2.5 md:py-3 min-h-[42px] md:min-h-[48px]">
            <button onClick={exitStudyToMenu} className="absolute left-4 md:left-6 lg:left-8 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
            </button>
          </div>
        </div>

        {/* Micro-celebration overlay — shown briefly after 5 / 10 / 20... correct in a row */}
        {studyCelebration && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none" style={{ animation: 'fadeIn 0.2s ease-out' }}>
            <div
              className="text-center rounded-2xl px-4 py-3"
              style={{
                animation: 'pulse 0.6s ease-in-out infinite',
                background: 'linear-gradient(135deg, rgba(53,34,8,0.92), rgba(28,20,10,0.9))',
                border: '1px solid rgba(251,191,36,0.28)',
                boxShadow: '0 14px 30px rgba(0,0,0,0.22)',
                backdropFilter: 'blur(6px)',
              }}
            >
              <div style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(28px, 8vw, 44px)', color: '#fbbf24', textShadow: '0 0 28px rgba(251,191,36,0.45)', lineHeight: 1 }}>
                {studyCelebration.hanzi}
              </div>
              <div style={{ marginTop: 4, fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', fontSize: 'clamp(11px, 2.6vw, 14px)', color: 'rgba(245,220,160,0.88)', fontWeight: 700, letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
                {studyCelebration.label}
              </div>
            </div>
          </div>
        )}

        {/* Skill-up flash — shown briefly when ease factor improves */}
        {studySkillFlash && (
          <div className="absolute top-16 right-4 z-40 pointer-events-none" style={{ animation: 'fadeIn 0.2s ease-out' }}>
            <span className="text-xs font-bold px-2 py-1 rounded-full" style={{ background: 'rgba(34,197,94,0.15)', color: 'rgb(34,197,94)', border: '1px solid rgba(34,197,94,0.3)', fontFamily: "'Cinzel', serif" }}>
              ↑ {getSkillLabel(studySkillFlash.skill, uiLanguage) || studySkillFlash.skill}
            </span>
          </div>
        )}

        {studyAudioToast && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
            <div
              className="rounded-full px-4 py-2 text-xs md:text-sm font-medium"
              style={{
                color: '#f5e8cc',
                background: 'rgba(18, 13, 9, 0.92)',
                border: '1px solid rgba(200,160,80,0.24)',
                boxShadow: '0 12px 28px rgba(0,0,0,0.22)',
                backdropFilter: 'blur(6px)',
              }}
            >
              {studyAudioToast}
            </div>
          </div>
        )}

        {/* Recovery card interstitial — shown once per struggling episode before the quiz */}
        {studyRecoveryCard && (() => {
          const rc = studyRecoveryCard;
          const rcBreakdown = WORD_BREAKDOWN[rc.hanzi] || null;
          const rcSentences = EXAMPLE_SENTENCES[rc.id] || [];
          const rcShortest = rcSentences.length > 0
            ? rcSentences.reduce((a, b) => a.zh.length <= b.zh.length ? a : b)
            : null;
          return (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-stone-950/95" style={{ animation: 'fadeIn 0.35s ease-out' }}>
              {/* Back button — accessible even when recovery card covers the header */}
              <button
                onClick={exitStudyToMenu}
                className="absolute top-3 left-3 z-50 text-stone-500 hover:text-stone-300 transition-colors p-2"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" style={{ width: '20px', height: '20px' }}><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
              </button>
              <div className="max-w-sm lg:max-w-md w-full mx-4 rounded-2xl overflow-hidden" style={{ border: '2px solid rgba(251,191,36,0.35)', boxShadow: '0 0 40px rgba(251,191,36,0.12), 0 0 0 1px rgba(251,191,36,0.08)' }}>
                {/* Header */}
                <div className="px-5 py-3 text-center" style={{ background: 'rgba(251,191,36,0.07)' }}>
                  <span className="text-amber-400/70 text-[11px] font-bold tracking-widest uppercase">温习 · {t(uiLanguage, "Let's revisit")}</span>
                </div>
                {/* Body */}
                <div className="bg-stone-950 px-6 py-5 text-center space-y-2.5">
                  {/* Big hanzi */}
                  <p className="text-6xl md:text-7xl text-white font-bold leading-none" style={{ fontFamily: "'Noto Serif SC', serif" }}>{rc.hanzi}</p>
                  {/* Pinyin */}
                  <p className="text-xl md:text-2xl text-amber-300/90 font-medium">{rc.pinyin}</p>
                  {/* Translation */}
                  <p className="text-sm md:text-base text-stone-400">{getTranslation(rc, uiLanguage)}</p>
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
                      <p className="text-xs text-stone-300 mt-0.5">{getSentenceTranslation(rcShortest, uiLanguage, rc)}</p>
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
                    <span className="block text-[11px] font-normal text-stone-400 mt-0.5">{t(uiLanguage, 'Show me again')}</span>
                  </button>
                  <button
                    onClick={handleRecoveryDismiss}
                    className="py-3.5 text-sm font-semibold text-amber-400/80 hover:bg-amber-900/20 transition-colors"
                  >
                    我懂了
                    <span className="block text-[11px] font-normal text-stone-400 mt-0.5">{t(uiLanguage, "I've got it")}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* ====== MEANING PRIMER OVERLAY — calm introduction before the first scored encounter ====== */}
        {activeStudyNewWordIntro && (() => {
          const nw = activeStudyNewWordIntro;
          const nwEnrichment = getCardEnrichment(nw);
          const primerNarrative = getPrimerNarrative(nw, uiLanguage, srsMap);
          const primerMetaBadges = [
            {
              label: nwEnrichment.hskLabel,
              color: '#dff2ff',
              background: 'rgba(125,211,252,0.10)',
              borderColor: 'rgba(125,211,252,0.28)',
            },
            ...(nwEnrichment.typeLabel ? [{
              label: nwEnrichment.typeLabel,
              color: '#d9ecff',
              background: 'rgba(56,189,248,0.08)',
              borderColor: 'rgba(125,211,252,0.22)',
            }] : []),
          ];
          return (
            <div
              className="absolute inset-0 z-40 flex items-center justify-center select-none cursor-pointer"
              style={{
                background: `
                  radial-gradient(circle at 50% 28%, rgba(125,211,252,0.12) 0%, rgba(125,211,252,0.04) 18%, transparent 48%),
                  radial-gradient(circle at 50% 74%, rgba(245,230,200,0.07) 0%, transparent 34%),
                  linear-gradient(165deg, #090d14 0%, #0d1118 34%, #120c09 100%)
                `,
                opacity: studyNewWordIntroFading ? 0 : 1,
                transition: studyNewWordIntroFading ? 'opacity 0.3s ease-out' : 'none',
                animation: studyNewWordIntroFading ? undefined : 'fadeIn 0.35s ease-out',
                pointerEvents: studyNewWordIntroFading ? 'none' : undefined,
              }}
              onClick={dismissStudyNewWordIntro}
            >
              {/* Back button — accessible even while new-word intro is covering the header */}
              <button
                onClick={exitStudyToMenu}
                className="absolute top-3 left-3 z-50 text-stone-500 hover:text-stone-300 transition-colors p-2"
                style={{ background: 'none', border: 'none', cursor: 'pointer' }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
              </button>
              <style>{`
                @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
                @keyframes primerRise {
                  from { opacity: 0; transform: translateY(18px) scale(0.985); }
                  to { opacity: 1; transform: translateY(0) scale(1); }
                }
              `}</style>
              {/* Ambient glow */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(ellipse 55% 45% at 50% 50%, rgba(100,180,255,0.08) 0%, transparent 70%)' }} />
              <div
                className="relative z-10 px-6 w-full flex justify-center"
                style={{ animation: studyNewWordIntroFading ? undefined : 'primerRise 0.42s ease-out' }}
              >
                <MeaningPrimer
                  vocab={nw}
                  variant="study"
                  badgeLabel={t(uiLanguage, 'New Meaning')}
                  metaBadges={primerMetaBadges}
                  narrative={primerNarrative}
                  onReplayAudio={() => speakChinese(nw.hanzi, nw.id)}
                  actions={(
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); dismissStudyNewWordIntro(); }}
                      className="w-full px-5 py-3 rounded-full text-sm font-semibold transition-all hover:brightness-110 active:scale-95"
                      style={{
                        color: '#e6f5ff',
                        background: 'linear-gradient(180deg, rgba(56,189,248,0.18) 0%, rgba(30,41,59,0.56) 100%)',
                        border: '1px solid rgba(125,211,252,0.30)',
                        boxShadow: '0 14px 30px rgba(0,0,0,0.22), inset 0 1px 0 rgba(255,255,255,0.06)',
                        letterSpacing: '0.01em',
                      }}
                    >
                      {t(uiLanguage, "Let's try it")}
                    </button>
                  )}
                />
              </div>
            </div>
          );
        })()}

        {/* Card area */}
        <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full relative z-10">
          <div className="w-full max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mb-4 md:mb-5 text-center">
            {studyIsFreePractice && (
              <p className="text-[9px] md:text-[10px] uppercase tracking-[0.28em] font-semibold mb-2" style={{ color: 'rgba(94,234,212,0.7)', fontFamily: "'Cinzel', serif" }}>
                {t(uiLanguage, 'Free Practice')}
              </p>
            )}
            <h2 className="text-xl md:text-2xl lg:text-3xl font-black tracking-[0.08em]" style={{ fontFamily: "'Cinzel', serif", color: studyIsFreePractice ? 'rgb(94,234,212)' : '#c8a050' }}>
              {getStudyModeLabel(effectiveStudyMode, uiLanguage)}
              <span className="ml-2 text-sm md:text-base lg:text-lg font-semibold align-middle" style={{ color: studyIsFreePractice ? 'rgba(94,234,212,0.62)' : 'rgba(200,160,80,0.62)' }}>
                ({batchAnswered}/{batchTotal})
              </span>
            </h2>
            <p className="text-sm md:text-base lg:text-lg mt-2 leading-relaxed" style={{ color: '#d8c6a6' }}>
              <span>{studyInstruction.main}</span>
              {studyInstruction.suffix && (
                <span className="ml-2 font-semibold" style={{ color: '#f0d7a6' }}>
                  {studyInstruction.suffix}
                </span>
              )}
            </p>
          </div>
          <div
            className="study-card relative w-full cursor-pointer select-none"
            style={{
              height: cardHeight,
              opacity: studyCardHidden ? 0 : 1,
              visibility: studyCardHidden ? 'hidden' : 'visible',
              transition: studyCardTransition,
            }}
            onClick={() => { if (!studyFlipped && !studyTransitioning) { setStudyResponseMs(studyCardStartRef.current > 0 ? Date.now() - studyCardStartRef.current : null); setStudyFlipped(true); } }}
          >
            {(() => {
              const _mA = effectiveStudyMode === 'activeRecall' ? '232,160,48' : effectiveStudyMode === 'reading' ? '167,139,250' : effectiveStudyMode === 'classifierChunk' ? '56,189,248' : effectiveStudyMode === 'listening' ? '94,234,212' : effectiveStudyMode === 'sentenceShadow' ? '251,113,133' : effectiveStudyMode === 'measureWord' ? '251,146,60' : effectiveStudyMode === 'antonym' ? '248,113,113' : '200,160,80';
              const _cardStyle = {
                background: `
                  radial-gradient(circle at 50% 24%, rgba(${_mA},0.07) 0%, rgba(${_mA},0.02) 34%, transparent 72%),
                  repeating-linear-gradient(135deg, rgba(255,245,230,0.012) 0px, rgba(255,245,230,0.012) 1px, transparent 1px, transparent 10px),
                  linear-gradient(180deg, rgba(24,18,13,0.96) 0%, rgba(15,11,8,0.98) 100%)
                `,
                border: `1px solid rgba(${_mA},0.16)`,
                boxShadow: `0 30px 70px rgba(0,0,0,0.34), inset 0 1px 0 rgba(255,245,230,0.03), 0 0 0 1px rgba(${_mA},0.05)`,
                padding: isMobile ? '18px 16px 16px' : '24px 22px 20px',
                overflow: 'hidden',
              };
              return (
                <div className={`study-card-inner w-full h-full ${studyFlipped ? 'flipped' : ''}`}>
                  {/* Front */}
                  <div className="study-card-front" style={_cardStyle}>
                    {frontContent}
                  </div>
                  {/* Back */}
                  <div className="study-card-back" style={_cardStyle}>
                    {backContent}
                  </div>
                </div>
              );
            })()}
            {studyFlipped && studyBackScrollable && !studyBackAtBottom && (
              <div className="pointer-events-none absolute inset-x-4 bottom-3 z-20 flex flex-col items-center">
                <div
                  className="w-full rounded-b-[1.4rem]"
                  style={{
                    height: isCompactPhone ? '34px' : '48px',
                    background: 'linear-gradient(180deg, rgba(15,11,8,0) 0%, rgba(15,11,8,0.86) 82%)',
                  }}
                />
                <div
                  className="absolute bottom-1.5 flex flex-col items-center gap-0.5"
                  style={{ color: 'rgba(200,160,80,0.78)' }}
                >
                  {!isCompactPhone && (
                    <div className="text-[8px] md:text-[10px] uppercase tracking-[0.2em]" style={{ fontFamily: "'Cinzel', serif" }}>
                      {t(uiLanguage, 'Scroll for more')}
                    </div>
                  )}
                  <div className="text-xs leading-none">⌄</div>
                </div>
              </div>
            )}
          </div>

          <div className="w-full mt-2 md:mt-3 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto">
            {studyIndex === 0 && ratingCountRef.current === 0 && studyFlipped && !studyTransitioning && (
              <div className="mb-3 px-4 py-3 rounded-2xl"
                style={{
                  background: 'rgba(25,20,14,0.92)',
                  border: '1px solid rgba(200,160,80,0.20)',
                  padding: isCompactPhone ? '10px 12px' : undefined,
                }}>
                <p className="text-xs md:text-sm font-semibold tracking-[0.18em] uppercase text-center" style={{ color: '#f5d28a', fontFamily: "'Cinzel', serif" }}>
                  {t(uiLanguage, 'How to rate')}
                </p>
                <p className="text-xs md:text-sm mt-2 text-center leading-relaxed" style={{ color: '#d8c6a6' }}>
                  {t(
                    uiLanguage,
                    isCompactPhone
                      ? 'Rate only the prompt you saw. Forgot = clueless. Barely = partial. Got it = correct. Obvious = too easy.'
                      : 'Be honest. Rate only the question you were asked, not the other parts of the meaning. If you got this prompt right, mark it right even if you missed the hanzi or pronunciation. Those are trained separately. Forgot = clueless. Barely = partial or slightly off. Got it = correct. Obvious = correct and too easy.'
                  )}
                </p>
              </div>
            )}
            <div className="min-h-[52px] md:min-h-[60px] flex items-start justify-center">
              {!studyFlipped && !studyTransitioning ? (
                <button
                  type="button"
                  onClick={() => { setStudyResponseMs(studyCardStartRef.current > 0 ? Date.now() - studyCardStartRef.current : null); setStudyFlipped(true); }}
                  className="mt-1 px-5 py-2.5 rounded-full text-sm font-semibold transition-all hover:brightness-110 active:scale-95"
                  style={{ color: '#f5e8cc', background: 'rgba(200,160,80,0.14)', border: '1px solid rgba(200,160,80,0.30)' }}
                >
                  {t(uiLanguage, 'Reveal answer')}
                </button>
              ) : (
                <RatingButtons options={studyRatingOptions} onRate={handleStudyRate} visible={studyFlipped && !studyTransitioning} />
              )}
            </div>
          </div>
        </div>

        {vtGrammarTipOverlay}
        {/* Mastery celebration overlay */}
        {studyUnlockAnim && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            style={{ background: 'rgba(0,0,0,0.60)', animation: 'fadeIn 0.18s ease-out' }}
            onClick={dismissStudyUnlockAnim}
          >
            <style>{`
              @keyframes study-unlock-scale {
                0% { transform: scale(0.3) rotate(-8deg); opacity: 0; }
                15% { transform: scale(1.15) rotate(2deg); opacity: 1; }
                25% { transform: scale(1) rotate(0deg); }
                100% { transform: scale(1) rotate(0deg); opacity: 1; }
              }
              @keyframes study-unlock-glow {
                0%, 100% { box-shadow: 0 0 40px rgba(168,85,247,0.3), 0 0 80px rgba(168,85,247,0.1); }
                50% { box-shadow: 0 0 60px rgba(168,85,247,0.5), 0 0 120px rgba(168,85,247,0.2), 0 0 200px rgba(59,130,246,0.1); }
              }
              @keyframes study-sparkle {
                0% { transform: translate(0,0) scale(0); opacity: 0; }
                20% { opacity: 1; }
                100% { transform: translate(var(--tx), var(--ty)) scale(0); opacity: 0; }
              }
              @keyframes study-ring {
                0% { transform: scale(0.5); opacity: 0.8; }
                100% { transform: scale(3); opacity: 0; }
              }
              @keyframes study-stars-rotate {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
              }
            `}</style>
            {(() => {
              const fullyMastered = studyUnlockAnim.mastery >= 5;
              const heading = fullyMastered
                ? `✦ ${t(uiLanguage, 'Fully Mastered').toUpperCase()} ✦`
                : `★ ${t(uiLanguage, 'Mastery Up').toUpperCase()} ★`;
              const subheading = fullyMastered
                ? null
                : getMasteryLevelLabel(studyUnlockAnim.mastery, uiLanguage);
              return (
                <>
            {/* Expanding ring */}
            <div className="absolute rounded-full border-2 border-violet-400/40" style={{ width: 200, height: 200, animation: 'study-ring 1.5s ease-out forwards' }} />
            <div className="absolute rounded-full border border-amber-400/30" style={{ width: 160, height: 160, animation: 'study-ring 1.8s ease-out 0.2s forwards' }} />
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
                animation: `study-sparkle ${0.8 + Math.random() * 0.6}s ease-out ${0.1 + i * 0.05}s forwards`,
                opacity: 0,
              }} />;
            })}
            {/* Main card */}
            <div className="relative flex flex-col items-center px-4" style={{ animation: 'study-unlock-scale 0.45s ease-out forwards' }}>
              <div className="rounded-2xl px-8 py-6 md:px-12 md:py-8 text-center" style={{
                background: 'linear-gradient(135deg, rgba(88,28,135,0.9) 0%, rgba(15,23,42,0.95) 50%, rgba(30,58,138,0.9) 100%)',
                border: '2px solid rgba(168,85,247,0.5)',
                animation: 'study-unlock-glow 1.5s ease-in-out infinite',
              }}>
                <p className="text-amber-400 text-[10px] md:text-xs font-bold uppercase tracking-[0.2em] mb-2">
                  {heading}
                </p>
                <p className="text-white text-4xl md:text-6xl font-bold mb-2" style={{ fontFamily: "'Noto Serif SC', serif", textShadow: '0 0 30px rgba(168,85,247,0.5)' }}>
                  {studyUnlockAnim.vocab.hanzi}
                </p>
                <p className="text-violet-300 text-base md:text-lg">{studyUnlockAnim.vocab.pinyin}</p>
                <p className="text-stone-400 text-sm md:text-base">{getTranslation(studyUnlockAnim.vocab, uiLanguage)}</p>
                <div className="flex gap-1 justify-center mt-3">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="w-2 h-2 md:w-2.5 md:h-2.5 rounded-full transition-all" style={{
                      background: i < studyUnlockAnim.mastery ? 'linear-gradient(135deg, #a78bfa, #7c3aed)' : '#374151',
                      boxShadow: i < studyUnlockAnim.mastery ? '0 0 8px rgba(167,139,250,0.5)' : 'none',
                    }} />
                  ))}
                </div>
                {subheading && (
                  <p className="text-stone-300 text-xs md:text-sm mt-2">
                    {subheading}
                  </p>
                )}
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); dismissStudyUnlockAnim(); }}
                  className="mt-5 px-5 py-2.5 rounded-full text-sm font-semibold transition-all hover:brightness-110 active:scale-95"
                  style={{ color: '#f5e8cc', background: 'rgba(200,160,80,0.14)', border: '1px solid rgba(200,160,80,0.30)' }}
                >
                  {t(uiLanguage, 'Continue')}
                </button>
              </div>
            </div>
                </>
              );
            })()}
          </div>
        )}
      </div>
    );
  }



  // Fallback
  return null;
}
