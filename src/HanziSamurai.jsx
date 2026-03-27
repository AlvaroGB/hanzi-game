/* global __BUILD_HASH__ */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { flushSync } from 'react-dom';
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
import { signInWithGoogle, signOutUser, deleteUserData, submitFeedback } from './firebase';
import { useFirebaseAuth } from './hooks/useFirebaseAuth';
import { useCloudSync } from './hooks/useCloudSync';
// ── Extracted constants ──
import { ALL_VOCAB, HANZI_TO_IDS, MULTI_MEANING, VOCAB_BY_ID, SYNONYM_MAP, ANTONYM_MAP, EXAMPLE_SENTENCES, TOPIC_DEFS, TOPIC_MAP, FAMILY_MAP } from './constants/vocabData.js';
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
import ForgeMode from './components/ForgeMode.jsx';
import ContextCard from './components/ContextCard.jsx';
import CollocationCard from './components/CollocationCard.jsx';
import SlotCounter from './components/SlotCounter.jsx';
import RatingButtons from './components/RatingButtons.jsx';
import ENEMY_DIALOGUES from './constants/enemyDialogues.js';
import { selectSentenceExercises, getExerciseCount, getGrammarHint, SPICE_PROFILES } from './constants/sentenceForge.js';
import { LOCATION_THEMES, getLocationTheme } from './constants/locationThemes.js';
import { BASE_W, BASE_H, H, GROUND, SKILL_COOLDOWN, LAST_STAND, ELEMENTS, STATUS_EFFECTS, INK, ENEMY_TYPES, WOKOU_PARTS, ENEMY_ATTACKS, PLATFORM_TYPES, CLUSTER_TEMPLATES, _isMobileInit, _screenAR } from './constants/gameConfig.js';
// ── Extracted utilities ──
import { newSrsCard, sm2Update, getMaxHsk, getEnabledHskLevels, selectStageHanzi, ELEMENT_VOCAB, selectStageSkills, updateSrsSkill, updateSrsSkillWithSiblings, newMultiSrsEntry, isMultiEntry, getSkillCard, getDisplayMastery, getWeakestSkill, selectVisionsCardsMulti, buildDailyQueue, recordDailyNewWords, applyCrossWordBonus, SKILL_SRS_PARAMS, isStruggling } from './utils/srs.js';
import { getTonePairs, getSoundConfusionPairs, getSandhiPairs, getSandhiRules } from './utils/phoneticPairs.js';
import PhoneticsDrillCard from './components/PhoneticsDrillCard.jsx';
import CharDiscCard from './components/CharDiscCard.jsx';
import WritingCard from './components/WritingCard.jsx';
import { findWordIndex, highlightWordInSentence } from './utils/highlightWord.js';
import { SAVE_KEY, SAVE_VERSION, defaultStats, saveGame, loadGame, clearSave, loadDailyStreak, touchDailyStreak } from './utils/saveLoad.js';
import { HEIGHTMAP_STEP, generateHeightmap, getGroundY, seededRandom, generateStage } from './utils/stageGeneration.js';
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

// ── Library weakest-skill badge ──────────────────────────────────────────────
const WEAKEST_SKILL_BADGE = {
  recall:      { label: 'Recall',  cls: 'text-slate-400 border-slate-600/60' },
  recognition: { label: 'Recog.', cls: 'text-blue-400 border-blue-600/60' },
  listening:   { label: 'Listen', cls: 'text-purple-400 border-purple-600/60' },
  production:  { label: 'Produce',cls: 'text-amber-400 border-amber-600/60' },
  phonetics:   { label: 'Pinyin', cls: 'text-sky-400 border-sky-600/60' },
  writing:     { label: 'Write',  cls: 'text-rose-400 border-rose-600/60' },
};
const _BADGE_SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'];
// Returns the weakest studied skill key, or null if indeterminate.
// "Weakest" = lowest interval among skills with repetitions > 0.
// Returns null when fewer than 2 skills have been studied or all share the same interval.
function getLibraryWeakestSkill(entry) {
  if (!entry) return null;
  const studied = _BADGE_SKILLS.filter(s => (entry[s]?.repetitions ?? 0) > 0);
  if (studied.length < 2) return null;
  const intervals = studied.map(s => entry[s].interval ?? 0);
  if (intervals.every(iv => iv === intervals[0])) return null;
  let weakest = null, minInterval = Infinity;
  for (const s of studied) {
    const iv = entry[s]?.interval ?? 0;
    if (iv < minInterval) { minInterval = iv; weakest = s; }
  }
  return weakest;
}





// ============================================================
// INK BRUSH DRAWING PRIMITIVES
// ============================================================

// Seeded random for consistent procedural textures
const seededNoise = (x, y, seed = 0) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return n - Math.floor(n);
};

// Draw a brush stroke with variable width (simulates brush pressure)
const drawBrushStroke = (ctx, points, options = {}) => {
  if (points.length < 2) return;

  const {
    baseWidth = 4,
    color = INK.inkSolid,
    pressureStart = 0.3,  // Pressure at start (thin)
    pressureMid = 1.0,    // Pressure at middle (thick)
    pressureEnd = 0.2,    // Pressure at end (thin)
    wobble = 0.5,         // Random variation
    opacity = 1.0,
  } = options;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Draw multiple offset strokes for organic feel
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();

    for (let i = 0; i < points.length; i++) {
      const t = i / (points.length - 1);

      // Calculate pressure curve (starts thin, thickens, thins at end)
      let pressure;
      if (t < 0.3) {
        pressure = pressureStart + (pressureMid - pressureStart) * (t / 0.3);
      } else if (t < 0.7) {
        pressure = pressureMid;
      } else {
        pressure = pressureMid + (pressureEnd - pressureMid) * ((t - 0.7) / 0.3);
      }

      const width = baseWidth * pressure;
      const wobbleOffset = (seededNoise(i, pass, 42) - 0.5) * wobble * baseWidth;

      const p = points[i];
      const x = p.x + wobbleOffset * (pass === 0 ? 1 : -1);
      const y = p.y + wobbleOffset * 0.5;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        // Use quadratic curves for smoother strokes
        const prev = points[i - 1];
        const cpX = (prev.x + x) / 2 + wobbleOffset * 0.3;
        const cpY = (prev.y + y) / 2;
        ctx.quadraticCurveTo(prev.x, prev.y, cpX, cpY);
      }

      ctx.lineWidth = width;
    }

    ctx.stroke();
  }

  ctx.restore();
};

// Draw soft ink wash (like watercolor bleed)
const drawInkWash = (ctx, x, y, radius, color = INK.inkLight, irregularity = 0.3) => {
  ctx.save();

  // Create irregular edge by drawing multiple overlapping circles
  const layers = 3;
  for (let l = 0; l < layers; l++) {
    const layerRadius = radius * (1 - l * 0.15);
    const layerAlpha = 0.15 + l * 0.1;

    const grad = ctx.createRadialGradient(x, y, 0, x, y, layerRadius);
    grad.addColorStop(0, color);
    grad.addColorStop(0.6, color.replace(/[\d.]+\)$/, `${layerAlpha})`));
    grad.addColorStop(1, 'transparent');

    ctx.fillStyle = grad;
    ctx.beginPath();

    // Irregular edge
    const segments = 24;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const noise = seededNoise(i, l, 123) * irregularity;
      const r = layerRadius * (1 + noise - irregularity / 2);
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r;

      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }

    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
};

// Draw paper texture (subtle grain)
const drawPaperTexture = (ctx, x, y, w, h, intensity = 0.03) => {
  ctx.save();

  // Base paper color
  ctx.fillStyle = INK.paper;
  ctx.fillRect(x, y, w, h);

  // Add grain using semi-transparent noise dots
  const step = 4;
  for (let px = x; px < x + w; px += step) {
    for (let py = y; py < y + h; py += step) {
      const noise = seededNoise(px * 0.1, py * 0.1, 7);
      if (noise > 0.6) {
        ctx.fillStyle = `rgba(40,40,60,${noise * intensity})`;
        ctx.fillRect(px, py, step * 0.5, step * 0.5);
      } else if (noise < 0.4) {
        ctx.fillStyle = `rgba(255,255,255,${(1 - noise) * intensity * 0.5})`;
        ctx.fillRect(px, py, step * 0.5, step * 0.5);
      }
    }
  }

  ctx.restore();
};

// Draw a calligraphy-style frame (four brush strokes as border)
const drawBrushFrame = (ctx, x, y, w, h, options = {}) => {
  const { strokeWidth = 3, color = INK.inkDark, padding = 2 } = options;

  const x1 = x - padding, y1 = y - padding;
  const x2 = x + w + padding, y2 = y + h + padding;

  // Top stroke (left to right, slightly wavy)
  drawBrushStroke(ctx, [
    { x: x1 - 4, y: y1 },
    { x: x1 + w * 0.3, y: y1 - 1 },
    { x: x1 + w * 0.7, y: y1 + 1 },
    { x: x2 + 4, y: y1 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.2, pressureEnd: 0.5 });

  // Right stroke (top to bottom)
  drawBrushStroke(ctx, [
    { x: x2, y: y1 - 2 },
    { x: x2 + 1, y: y1 + h * 0.4 },
    { x: x2 - 1, y: y1 + h * 0.7 },
    { x: x2, y: y2 + 2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.4, pressureEnd: 0.3 });

  // Bottom stroke (right to left)
  drawBrushStroke(ctx, [
    { x: x2 + 4, y: y2 },
    { x: x1 + w * 0.6, y: y2 + 1 },
    { x: x1 + w * 0.3, y: y2 - 1 },
    { x: x1 - 4, y: y2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.3, pressureEnd: 0.5 });

  // Left stroke (bottom to top)
  drawBrushStroke(ctx, [
    { x: x1, y: y2 + 2 },
    { x: x1 - 1, y: y1 + h * 0.6 },
    { x: x1 + 1, y: y1 + h * 0.3 },
    { x: x1, y: y1 - 2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.4, pressureEnd: 0.2 });
};

// Draw ink outline around a path (hand-drawn look)
const drawInkOutline = (ctx, pathPoints, options = {}) => {
  const {
    color = INK.inkSolid,
    width = 2,
    wobble = 1.5,
    closed = true,
  } = options;

  if (pathPoints.length < 2) return;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();

  pathPoints.forEach((p, i) => {
    const noise = (seededNoise(i, p.x * 0.1, 99) - 0.5) * wobble;
    const x = p.x + noise;
    const y = p.y + noise * 0.7;

    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });

  if (closed) ctx.closePath();
  ctx.stroke();

  ctx.restore();
};

// ============================================================
// PARTICLE SYSTEM
// ============================================================
class ParticlePool {
  constructor(maxSize = 500) {
    this.particles = [];
    this.maxSize = maxSize;
  }

  spawn(type, x, y, options = {}) {
    if (this.particles.length >= this.maxSize) {
      // Remove oldest particle
      this.particles.shift();
    }

    const defaults = {
      petal: { life: 300, vx: -0.3, vy: 0.5, size: 4, rotation: 0, rotSpeed: 0.02, color: '#ffb7c5', gravity: 0.01, sway: 0.02 },
      dust: { life: 180, vx: 0, vy: -0.2, size: 2, color: INK.inkFaint, fade: true },
      mist: { life: 240, vx: -0.1, vy: 0, size: 30, color: INK.mist, fade: true },
      ember: { life: 60, vx: 0, vy: -2, size: 3, color: '#ff6600', gravity: -0.05, fade: true },
      frost: { life: 45, vx: 0, vy: 0.5, size: 3, color: '#aaddff', fade: true },
      spark: { life: 20, vx: 0, vy: 0, size: 2, color: '#ffff88', fade: true },
      debris: { life: 40, vx: 0, vy: 0, size: 4, color: INK.ochre, gravity: 0.3, fade: true },
      ink_splash: { life: 30, vx: 0, vy: 0, size: 6, color: INK.inkDark, gravity: 0.2, fade: true },
      // Dragon Ball style explosion particles
      explosion_ring: { life: 20, vx: 0, vy: 0, size: 10, color: '#fff', fade: true },
      explosion_spark: { life: 25, vx: 0, vy: 0, size: 4, color: '#ffff00', gravity: 0.1, fade: true },
      explosion_core: { life: 15, vx: 0, vy: 0, size: 20, color: '#fff', fade: true },
    };

    const def = defaults[type] || defaults.dust;
    const p = {
      type,
      x,
      y,
      vx: options.vx ?? def.vx + (Math.random() - 0.5) * 0.5,
      vy: options.vy ?? def.vy + (Math.random() - 0.5) * 0.5,
      life: def.life,
      maxLife: def.life,
      size: options.size ?? def.size,
      color: options.color ?? def.color,
      rotation: def.rotation ?? 0,
      rotSpeed: def.rotSpeed ?? 0,
      gravity: def.gravity ?? 0,
      sway: def.sway ?? 0,
      fade: def.fade ?? false,
      phase: Math.random() * Math.PI * 2,
    };

    this.particles.push(p);
  }

  update() {
    this.particles = this.particles.filter(p => {
      p.life--;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += p.gravity;
      p.rotation += p.rotSpeed;

      // Sway effect for petals
      if (p.sway) {
        p.x += Math.sin(p.life * 0.05 + p.phase) * p.sway;
      }

      return p.life > 0;
    });
  }

  render(ctx, camX = 0) {
    this.particles.forEach(p => {
      // When camX is 0, we're drawing in world coords on a translated canvas
      // Skip culling since canvas translation handles visibility
      const screenX = p.x - camX;

      ctx.save();

      const alpha = p.fade ? (p.life / p.maxLife) : 1;
      ctx.globalAlpha = alpha;

      if (p.type === 'petal') {
        // Cherry blossom petal
        ctx.translate(screenX, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        // Petal detail
        ctx.fillStyle = '#ff9eb5';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.5, p.size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'mist') {
        // Soft mist blob
        drawInkWash(ctx, screenX, p.y, p.size, p.color, 0.2);
      } else if (p.type === 'ink_splash') {
        // Ink splash droplet
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(screenX, p.y, p.size * (0.5 + Math.random() * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'explosion_ring') {
        // Dragon Ball style expanding ring
        const progress = 1 - (p.life / p.maxLife);
        const ringSize = p.size * (1 + progress * 4);
        const ringWidth = 3 * (1 - progress);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = ringWidth;
        ctx.beginPath();
        ctx.arc(screenX, p.y, ringSize, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.type === 'explosion_core') {
        // Bright core flash
        const progress = 1 - (p.life / p.maxLife);
        const coreSize = p.size * (1 - progress * 0.5);
        // White hot center
        const gradient = ctx.createRadialGradient(screenX, p.y, 0, screenX, p.y, coreSize);
        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(0.3, p.color);
        gradient.addColorStop(1, 'transparent');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(screenX, p.y, coreSize, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'explosion_spark') {
        // Radiating spark lines
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        const sparkLen = p.size * 2;
        const angle = Math.atan2(p.vy, p.vx);
        ctx.beginPath();
        ctx.moveTo(screenX, p.y);
        ctx.lineTo(screenX - Math.cos(angle) * sparkLen, p.y - Math.sin(angle) * sparkLen);
        ctx.stroke();
      } else {
        // Default circle particle
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(screenX, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    });
  }
}

// Global particle pool instance
const particles = new ParticlePool(500);

// Dragon Ball style explosion effect
const spawnExplosion = (x, y, color, size = 1) => {
  // Core flash
  particles.spawn('explosion_core', x, y, { size: 25 * size, color: color });

  // Multiple expanding rings
  for (let i = 0; i < 3; i++) {
    setTimeout(() => {
      particles.spawn('explosion_ring', x, y, { size: (15 + i * 8) * size, color: color });
    }, i * 30);
  }

  // Radiating sparks
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    const speed = 4 + Math.random() * 3;
    particles.spawn('explosion_spark', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      color: color,
      size: 3 + Math.random() * 2,
    });
  }

  // Secondary particles
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 2;
    particles.spawn('ember', x, y, {
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      color: color,
    });
  }
};

// ============================================================
// SCREEN SHAKE & HITSTOP
// ============================================================
class ScreenShake {
  constructor() {
    this.intensity = 0;
    this.duration = 0;
    this.maxDuration = 0;
    this.enabled = true;
  }

  add(intensity, duration) {
    if (!this.enabled) return;
    this.intensity = Math.max(this.intensity, intensity);
    this.duration = Math.max(this.duration, duration);
    this.maxDuration = this.duration;
  }

  update() {
    if (this.duration > 0) {
      this.duration--;
    } else {
      this.intensity = 0;
    }
  }

  getOffset() {
    if (this.duration <= 0) return { x: 0, y: 0 };
    const decay = this.duration / this.maxDuration;
    const shake = this.intensity * decay;
    return {
      x: (Math.random() - 0.5) * shake * 2,
      y: (Math.random() - 0.5) * shake * 2,
    };
  }
}

class HitstopManager {
  constructor() {
    this.frames = 0;
  }

  trigger(frames) {
    this.frames = Math.max(this.frames, frames);
  }

  update() {
    if (this.frames > 0) this.frames--;
    return this.frames > 0;
  }

  isActive() {
    return this.frames > 0;
  }
}

// ============================================================
// CAMERA MANAGER — smooth follow + zoom effects
// ============================================================
class CameraManager {
  constructor() {
    this.x = 0;
    this.zoom = 1;
    this.targetZoom = 1;
    this.zoomSpeed = 0.04;
    this.baseLerp = 0.08;
    this.focusX = null;
    this.focusY = null;
    this.focusTimer = 0;
    this.focusLerp = 0.15;
  }

  setZoom(target, speed = 0.04) {
    this.targetZoom = target;
    this.zoomSpeed = speed;
  }

  focusOn(x, y, zoom, duration, speed = 0.06) {
    this.focusX = x;
    this.focusY = y;
    this.targetZoom = zoom;
    this.zoomSpeed = speed;
    this.focusTimer = duration;
  }

  update(playerX, stageW, canvasW) {
    if (this.focusTimer > 0) {
      this.focusTimer--;
      if (this.focusTimer <= 0) {
        this.focusX = null;
        this.focusY = null;
        this.targetZoom = 1;
      }
    }
    const useX = this.focusX ?? playerX;
    const lerp = this.focusTimer > 0 ? this.focusLerp : this.baseLerp;
    const tc = Math.max(0, Math.min(useX - canvasW / 3, stageW - canvasW));
    this.x += (tc - this.x) * lerp;

    this.zoom += (this.targetZoom - this.zoom) * this.zoomSpeed;
    if (Math.abs(this.zoom - this.targetZoom) < 0.001) this.zoom = this.targetZoom;
  }

  apply(ctx, canvasW, canvasH, shakeOffset) {
    ctx.save();
    ctx.translate(shakeOffset.x, shakeOffset.y);
    if (this.zoom !== 1) {
      ctx.translate(canvasW / 2, canvasH / 2);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-canvasW / 2, -canvasH / 2);
    }
    ctx.clearRect(-20 / this.zoom, -20 / this.zoom, canvasW / this.zoom + 40, canvasH / this.zoom + 40);
  }

  reset() {
    this.zoom = 1; this.targetZoom = 1; this.focusTimer = 0;
    this.focusX = null; this.focusY = null;
  }
}

// ============================================================
// SCREEN FADE — smooth transitions between game states
// ============================================================
const screenFade = {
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

// Global instances
const screenShake = new ScreenShake();
const hitstop = new HitstopManager();
const camera = new CameraManager();
let _slowMoEnabled = true; // Toggled by settings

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

const playPregenAudio = (text, category = 'words') => {
  if (!_audioManifest) return false;

  // Look up text in the relevant manifest categories
  const cats = category === 'cries' ? ['cries'] : ['words', 'sentences'];
  let audioPath = null;
  for (const cat of cats) {
    if (_audioManifest[cat]?.[text]) {
      audioPath = AUDIO_BASE + _audioManifest[cat][text];
      break;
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
    const path = _audioManifest.words?.[hanzi];
    if (path && !_audioCache.has(AUDIO_BASE + path)) {
      const a = new Audio(AUDIO_BASE + path);
      a.preload = 'auto';
      // Don't add to LRU yet — just trigger browser fetch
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
const speakChinese = (text) => {
  if (!text) return;
  if (playPregenAudio(text, 'words')) return;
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
// DRAWING HELPERS
// ============================================================
// Scarf physics state (persists between frames)
let scarfSegments = null;
const initScarf = () => {
  scarfSegments = [];
  for (let i = 0; i < 6; i++) {
    scarfSegments.push({ x: 0, y: 0, vx: 0, vy: 0 });
  }
};

// Player animation pose system
const getPlayerPose = (animState, animFrame, facing) => {
  const pose = {
    torsoY: 0, torsoX: 0,
    leftLegX: 0, leftLegY: 0,
    rightLegX: 0, rightLegY: 0,
    leftArmY: 0, rightArmY: 0,
    leftArmAngle: 0, rightArmAngle: 0,
    headY: 0, eyesClosed: false, dustSpawn: false,
  };

  switch (animState) {
    case 'idle': {
      pose.torsoY = Math.sin(animFrame * 0.06) * 1.5;
      pose.headY = Math.sin(animFrame * 0.06) * 0.8;
      pose.leftArmAngle = Math.sin(animFrame * 0.04) * 0.05;
      pose.rightArmAngle = Math.sin(animFrame * 0.04 + 1) * 0.05;
      pose.eyesClosed = (animFrame % 180 > 174);
      break;
    }
    case 'run': {
      const phase = Math.floor((animFrame / 8) % 4);
      const stride = 4;
      if (phase === 0) { pose.leftLegX = stride; pose.rightLegX = -stride; }
      else if (phase === 1) { pose.leftLegX = 0; pose.rightLegX = 0; pose.leftLegY = -1; }
      else if (phase === 2) { pose.leftLegX = -stride; pose.rightLegX = stride; }
      else { pose.leftLegX = 0; pose.rightLegX = 0; pose.rightLegY = -1; }
      pose.torsoX = facing * 1;
      pose.torsoY = Math.abs(Math.sin(animFrame * 0.25)) * -1.5;
      pose.leftArmAngle = Math.sin(animFrame * 0.25) * 0.4;
      pose.rightArmAngle = -Math.sin(animFrame * 0.25) * 0.4;
      pose.dustSpawn = (animFrame % 16 === 0);
      break;
    }
    case 'jump': {
      // Matrix-style rising — tucked legs, arms swept back
      const jt = Math.min(animFrame / 20, 1); // normalize over 20 frames
      const tuck = Math.sin(jt * Math.PI); // peaks mid-jump
      pose.torsoY = -3 * tuck;
      pose.torsoRotation = -0.15 * tuck; // slight backward lean
      pose.leftLegY = 4 * tuck; pose.rightLegY = 4 * tuck; // tuck legs up
      pose.leftLegX = -2 * tuck; pose.rightLegX = 2 * tuck;
      pose.leftArmY = -6 * tuck; pose.rightArmY = -6 * tuck;
      pose.leftArmAngle = -0.8 * tuck; pose.rightArmAngle = 0.8 * tuck;
      pose.headY = -2 * tuck;
      break;
    }
    case 'jump_forward': {
      // Matrix bullet-time forward leap — body horizontal, legs kicked back
      const ft = Math.min(animFrame / 18, 1);
      const arc = Math.sin(ft * Math.PI);
      pose.torsoRotation = -0.4 - 0.3 * arc; // lean forward dramatically
      pose.torsoY = -2;
      pose.torsoX = facing * 3 * arc;
      pose.leftLegY = 6 * arc; pose.rightLegY = 3 * arc; // legs trailing
      pose.leftLegX = -4 * arc; pose.rightLegX = -2 * arc;
      pose.leftArmY = -5; pose.rightArmY = -3;
      pose.leftArmAngle = -1.2 * arc; // arm thrust forward
      pose.rightArmAngle = 0.6 * arc; // arm swept back
      pose.headY = -1;
      break;
    }
    case 'jump_backward': {
      // Matrix backflip — full rotation
      const bt = Math.min(animFrame / 22, 1);
      const flipAngle = bt * Math.PI * 2; // full 360
      const arc = Math.sin(bt * Math.PI);
      pose.torsoRotation = 0.5 + flipAngle * 0.15; // body rotating back
      pose.torsoY = -4 * arc;
      pose.torsoX = -facing * 2 * arc;
      pose.leftLegY = 5 * Math.sin(flipAngle * 0.5); pose.rightLegY = 3 * Math.sin(flipAngle * 0.5 + 0.5);
      pose.leftLegX = 2 * arc; pose.rightLegX = -2 * arc;
      pose.leftArmY = -4 * arc; pose.rightArmY = -4 * arc;
      pose.leftArmAngle = -0.6 - 0.4 * Math.sin(flipAngle); pose.rightArmAngle = 0.6 + 0.4 * Math.sin(flipAngle);
      pose.headY = -2 * arc;
      break;
    }
    case 'double_jump': {
      // Matrix aerial spin — corkscrew with spread limbs
      const dt = Math.min(animFrame / 16, 1);
      const spin = Math.sin(dt * Math.PI * 3); // rapid spin oscillation
      const arc = Math.sin(dt * Math.PI);
      pose.torsoRotation = spin * 0.3;
      pose.torsoY = -3 * arc;
      pose.leftLegY = 5 * arc; pose.rightLegY = 5 * arc;
      pose.leftLegX = -4 * spin; pose.rightLegX = 4 * spin; // legs spread in spin
      pose.leftArmY = -6 * arc; pose.rightArmY = -6 * arc;
      pose.leftArmAngle = -1.0 + spin * 0.5; pose.rightArmAngle = 1.0 - spin * 0.5;
      pose.headY = -1;
      break;
    }
    case 'fall': {
      // Matrix slow-descent — arms spread wide, body slightly arched
      const flt = Math.min(animFrame / 15, 1);
      const spread = Math.min(1, flt * 2); // arms spread over first 7 frames
      pose.torsoRotation = 0.08; // slight backward arch
      pose.leftArmAngle = -0.9 * spread; pose.rightArmAngle = 0.9 * spread; // wide spread
      pose.leftArmY = -3 * spread; pose.rightArmY = -3 * spread;
      pose.leftLegY = -3 * spread; pose.rightLegY = -3 * spread; // legs tucked slightly forward
      pose.leftLegX = -1; pose.rightLegX = 1;
      pose.headY = -1;
      break;
    }
    case 'drinking': {
      // Tilt head back, both arms raised holding potion
      const dt = Math.min(animFrame / 20, 1);
      const lift = Math.sin(dt * Math.PI * 0.5); // smooth lift
      const gulp = animFrame > 20 ? Math.sin((animFrame - 20) * 0.25) * 1.5 : 0;
      pose.headY = -3 * lift + gulp; // head tilts back
      pose.leftArmAngle = -1.2 * lift; pose.rightArmAngle = -1.0 * lift; // arms raise to mouth
      pose.leftArmY = -8 * lift; pose.rightArmY = -8 * lift;
      pose.torsoX = 0;
      pose.torsoY = 1 * lift; // slight lean back
      break;
    }
    case 'attack': {
      const t = Math.min(animFrame / 15, 1);
      const swing = t < 0.4 ? t / 0.4 : 1 - (t - 0.4) / 0.6;
      pose.rightArmAngle = -1.3 * swing;
      pose.rightArmY = -3 * swing;
      pose.torsoX = facing * 2 * swing;
      pose.leftArmAngle = 0.3 * swing;
      break;
    }
    case 'hurt': {
      const t = Math.min(animFrame / 15, 1);
      const intensity = 1 - t;
      pose.torsoX = -facing * 3 * intensity;
      pose.leftArmAngle = -0.5 * intensity;
      pose.rightArmAngle = 0.5 * intensity;
      pose.leftArmY = -2 * intensity;
      pose.rightArmY = -2 * intensity;
      pose.headY = 1 * intensity;
      break;
    }
  }
  return pose;
};

const drawPlayer = (ctx, x, y, f, gnd, frame, pvx = 0, pvy = 0, pose = null) => {
  if (!scarfSegments) initScarf();

  ctx.save();
  ctx.translate(x + 14, y);
  ctx.scale(f > 0 ? 1 : -1, 1);

  // Pose-driven offsets (fallback to classic sine wave when no pose)
  const pTX = pose ? pose.torsoX : 0;
  const pTY = pose ? pose.torsoY : 0;
  const pHY = pose ? pose.headY : 0;
  const pLLX = pose ? pose.leftLegX : 0;
  const pLLY = pose ? pose.leftLegY : 0;
  const pRLX = pose ? pose.rightLegX : 0;
  const pRLY = pose ? pose.rightLegY : 0;
  const lo = pose ? 0 : (gnd ? Math.sin(frame * 0.12) * 3 : 2); // legacy fallback

  // === FLOWING SCARF (simplified physics) ===
  const scarfAnchorX = -6;
  const scarfAnchorY = 6;

  scarfSegments[0].x = scarfAnchorX;
  scarfSegments[0].y = scarfAnchorY;

  for (let i = 1; i < scarfSegments.length; i++) {
    const seg = scarfSegments[i];
    const prev = scarfSegments[i - 1];
    seg.vx += Math.sin(frame * 0.05) * 0.2 - (pvx * f * 0.12);
    seg.vy += 0.12;
    seg.vx *= 0.9;
    seg.vy *= 0.9;
    seg.x += seg.vx;
    seg.y += seg.vy;
    const dx = seg.x - prev.x, dy = seg.y - prev.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 4) {
      seg.x = prev.x + dx * 4 / dist;
      seg.y = prev.y + dy * 4 / dist;
    }
  }

  // Draw scarf
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(scarfSegments[0].x, scarfSegments[0].y);
  for (let i = 1; i < scarfSegments.length; i++) {
    ctx.lineTo(scarfSegments[i].x, scarfSegments[i].y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#e74c3c';
  ctx.lineWidth = 3;
  ctx.stroke();

  // === CLASSIC PIXEL SAMURAI (with animation poses) ===

  // Apply torso rotation for acrobatic moves (Matrix jumps)
  const pTR = pose ? (pose.torsoRotation || 0) : 0;
  if (pTR) {
    ctx.save();
    ctx.translate(pTX, 17 + pTY); // rotate around torso center
    ctx.rotate(pTR);
    ctx.translate(-pTX, -(17 + pTY));
  }

  // Boots
  ctx.fillStyle = '#3a2518';
  ctx.fillRect(-8 + pLLX, 32 + pLLY, 7, 8);
  ctx.fillRect(1 + lo + pRLX, 32 + pRLY, 7, 8);

  // Legs (hakama pants)
  ctx.fillStyle = '#1a3a6a';
  ctx.fillRect(-9 + pLLX, 22 + pLLY, 8, 12);
  ctx.fillRect(1 + lo * 0.5 + pRLX, 22 + pRLY, 8, 12);

  // Torso (gi/kimono)
  ctx.fillStyle = '#2851a3';
  ctx.fillRect(-10 + pTX, 10 + pTY, 20, 14);

  // Kimono collar/trim
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-10 + pTX, 10 + pTY, 20, 3);
  ctx.fillRect(-8 + pTX, 16 + pTY, 3, 6);
  ctx.fillRect(5 + pTX, 16 + pTY, 3, 6);

  // Shoulder armor
  ctx.fillStyle = '#7f1d1d';
  ctx.fillRect(-13 + pTX, 9 + pTY, 5, 6);
  ctx.fillRect(8 + pTX, 9 + pTY, 5, 6);

  // Left arm (with rotation)
  ctx.save();
  ctx.translate(-10 + pTX, 13 + pTY);
  ctx.rotate(pose ? pose.leftArmAngle : 0);
  ctx.fillStyle = '#deb887';
  ctx.fillRect(-2, 2 + (pose ? pose.leftArmY : 0), 4, 8);
  ctx.restore();

  // Right arm (with rotation)
  ctx.save();
  ctx.translate(10 + pTX, 13 + pTY);
  ctx.rotate(pose ? pose.rightArmAngle : 0);
  ctx.fillStyle = '#deb887';
  ctx.fillRect(-2, 2 + (pose ? pose.rightArmY : 0), 4, 8);
  ctx.restore();

  // Head/face
  ctx.fillStyle = '#deb887';
  ctx.fillRect(-7 + pTX, -4 + pHY + pTY, 14, 14);

  // Headband
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-8 + pTX, -1 + pHY + pTY, 16, 3);

  // Headband tail
  ctx.fillStyle = '#e74c3c';
  ctx.fillRect(8 + pTX, -1 + pHY + pTY, 6, 2);
  ctx.fillRect(8 + pTX, 1 + pHY + pTY, 4, 2);

  // Hair
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(-7 + pTX, -6 + pHY + pTY, 14, 4);
  ctx.fillRect(-7 + pTX, -4 + pHY + pTY, 3, 4);
  ctx.fillRect(8 + pTX, -4 + pHY + pTY, 3, 4);

  // Eyes (skip when blinking)
  if (!(pose && pose.eyesClosed)) {
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(-3 + pTX, 2 + pHY + pTY, 3, 3);
    ctx.fillRect(3 + pTX, 2 + pHY + pTY, 3, 3);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-2 + pTX, 3 + pHY + pTY, 1, 1);
    ctx.fillRect(4 + pTX, 3 + pHY + pTY, 1, 1);
  } else {
    // Closed eyes (horizontal lines)
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(-3 + pTX, 3 + pHY + pTY, 3, 1);
    ctx.fillRect(3 + pTX, 3 + pHY + pTY, 3, 1);
  }

  // Mouth
  ctx.fillStyle = '#a0522d';
  ctx.fillRect(-1 + pTX, 7 + pHY + pTY, 4, 1);

  // === KATANA (sheathed on back) ===
  ctx.fillStyle = '#8B7355';
  ctx.fillRect(-14 + pTX, 18 + pTY, 3, 6);
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(-15 + pTX, 6 + pTY, 2, 14);

  // Close torso rotation context
  if (pTR) ctx.restore();

  ctx.restore();
};

// Deterministic hash from seed for modular part selection
const seedPart = (seed, mod) => ((seed * 2654435761) >>> 0) % mod;
const seedPart2 = (seed, mod) => ((seed * 340573321 + 7919) >>> 0) % mod;
const seedPart3 = (seed, mod) => ((seed * 1103515245 + 12345) >>> 0) % mod;
const seedPart4 = (seed, mod) => ((seed * 6364136223 + 1442695) >>> 0) % mod;

const drawEnemy = (ctx, e, frame, skills, isReverse) => {
  if (e.type === 5) { drawSwarm(ctx, e, frame, skills, isReverse); return; }

  const et = ENEMY_TYPES[e.type], c = et.colors;
  const seed = e.appearSeed || 0;
  // Derive modular parts from seed
  const hatStyle = e.type === 4 ? 3 : seedPart(seed, WOKOU_PARTS.hats);       // boss always wide-brim
  const beardStyle = e.type === 3 ? 0 : seedPart2(seed, WOKOU_PARTS.beards);  // ninja no beard
  const robeStyle = seedPart3(seed, WOKOU_PARTS.robeStyles);
  const accessory = seedPart4(seed, WOKOU_PARTS.accessories);
  const robeVariant = WOKOU_PARTS.robeVariants[seedPart(seed + 7, WOKOU_PARTS.robeVariants.length)];
  const robeColor = robeVariant[seedPart2(seed + 3, robeVariant.length)];

  // ── Nemesis aura (drawn in world space, before ctx.save transform) ──
  if (e.isNemesis && !e.dying) {
    const nx = e.x + e.w / 2;
    const ny = e.y + e.h / 2;
    const pulse = 0.85 + Math.sin(frame * 0.07) * 0.15;

    // Outer red glow ring
    const grad = ctx.createRadialGradient(nx, ny, e.w * 0.3, nx, ny, e.w * 0.9 * pulse);
    grad.addColorStop(0, 'rgba(255,60,60,0.18)');
    grad.addColorStop(1, 'rgba(200,30,30,0)');
    ctx.beginPath();
    ctx.ellipse(nx, ny, e.w * 0.9 * pulse, e.h * 0.65 * pulse, 0, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Pulsing red ground ellipse
    ctx.beginPath();
    ctx.ellipse(nx, e.y + e.h + 1, e.w * 0.6 * pulse, e.w * 0.18, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(220,40,40,${0.2 + Math.sin(frame * 0.07) * 0.08})`;
    ctx.fill();

    // Skull marker above head
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(255,100,100,${0.7 + Math.sin(frame * 0.09) * 0.3})`;
    ctx.fillText('☠', nx, e.y - 4);
    ctx.textAlign = 'left';
  }

  ctx.save();

  ctx.translate(e.x + e.w / 2, e.y);
  ctx.scale(e.dir, 1);

  const sc = e.type === 4 ? 1.2 : e.type === 2 ? 1.1 : e.type === 3 ? 0.9 : 1;
  const eliteSc = e.isElite ? 2 : 1;
  ctx.scale(sc * eliteSc, sc * eliteSc);

  const idle = e.state === 'idle';
  const lo = idle ? 0 : Math.sin(frame * 0.15) * 2;
  const attacking = e.attackState === 'telegraph' || e.attackState === 'attack';
  const armSwing = attacking ? Math.sin(frame * 0.4) * 8 : 0;

  // ============ LEGS (loose pants / leg wrappings) ============
  ctx.fillStyle = c.pants;
  // Left leg
  ctx.fillRect(-6, 30 + lo, 5, 10);
  // Right leg
  ctx.fillRect(1, 30 - lo, 5, 10);
  // Feet (straw sandals)
  ctx.fillStyle = '#8a7a5a';
  ctx.fillRect(-7, 39 + lo, 7, 2);
  ctx.fillRect(0, 39 - lo, 7, 2);
  // Leg wrapping detail
  ctx.strokeStyle = 'rgba(90,80,60,0.5)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(-5, 32 + lo); ctx.lineTo(-2, 34 + lo);
  ctx.moveTo(2, 32 - lo); ctx.lineTo(5, 34 - lo);
  ctx.stroke();

  // ============ ROBE / TORSO ============
  // Main robe body — varies by robeStyle
  ctx.fillStyle = robeColor;
  if (robeStyle === 1) {
    // Cross-collar wrap — slightly wider with V-neck
    ctx.beginPath();
    ctx.moveTo(-10, 8); ctx.lineTo(10, 8); ctx.lineTo(9, 32);
    ctx.lineTo(-9, 32); ctx.closePath(); ctx.fill();
    // Cross-collar V
    ctx.strokeStyle = c.sash;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4, 8); ctx.lineTo(0, 16); ctx.lineTo(4, 8);
    ctx.stroke();
  } else if (robeStyle === 2) {
    // Patched robe — patches of different shade
    ctx.fillRect(-9, 8, 18, 24);
    const patchColor = robeVariant[(seedPart(seed + 11, robeVariant.length))];
    ctx.fillStyle = patchColor;
    ctx.fillRect(-8, 14, 6, 5);
    ctx.fillRect(3, 20, 5, 6);
  } else if (robeStyle === 3) {
    // Open chest — robe open revealing skin
    ctx.fillRect(-9, 8, 18, 24);
    ctx.fillStyle = c.skin;
    ctx.fillRect(-3, 8, 6, 8);
  } else if (robeStyle === 4) {
    // Layered robe — inner and outer layer visible
    ctx.fillRect(-10, 8, 20, 24);
    ctx.fillStyle = c.sash;
    ctx.fillRect(-9, 8, 4, 22);
    ctx.fillRect(5, 8, 4, 22);
  } else {
    // Plain robe
    ctx.fillRect(-9, 8, 18, 24);
  }

  // Sash / belt
  ctx.fillStyle = c.sash;
  ctx.fillRect(-10, 20, 20, 3);
  // Sash knot
  ctx.fillRect(7, 19, 4, 5);

  // ============ ARMS (skin + sleeve) ============
  ctx.fillStyle = robeColor;
  // Sleeves (wide, traditional)
  ctx.fillRect(-13, 10, 5, 10);
  ctx.fillRect(8, 10, 5, 10);
  // Forearms (skin)
  ctx.fillStyle = c.skin;
  ctx.fillRect(-12, 18 + armSwing * 0.3, 3, 6);
  ctx.fillRect(9, 18 - armSwing * 0.3, 3, 6);
  // Hands
  ctx.fillRect(-12, 23 + armSwing * 0.3, 3, 3);
  ctx.fillRect(9, 23 - armSwing * 0.3, 3, 3);

  // ============ HEAD ============
  // Neck
  ctx.fillStyle = c.skin;
  ctx.fillRect(-2, 4, 4, 5);
  // Head shape (oval)
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.ellipse(0, -2, 7, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes — small dark dots, menacing
  ctx.fillStyle = '#1a0a0a';
  if (idle) {
    // Narrowed / sleepy
    ctx.fillRect(-4, -2, 2.5, 1.5);
    ctx.fillRect(1.5, -2, 2.5, 1.5);
  } else {
    // Alert / wide
    ctx.fillRect(-4, -3, 3, 2.5);
    ctx.fillRect(1.5, -3, 3, 2.5);
    // Eye glint
    ctx.fillStyle = '#fff';
    ctx.fillRect(-3.5, -2.5, 1, 1);
    ctx.fillRect(2, -2.5, 1, 1);
  }

  // Eyebrows (angry)
  ctx.strokeStyle = c.hair;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, -5); ctx.lineTo(-1.5, -4);
  ctx.moveTo(5, -5); ctx.lineTo(1.5, -4);
  ctx.stroke();

  // Nose (small line)
  ctx.strokeStyle = 'rgba(80,50,30,0.4)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -1); ctx.lineTo(0.5, 1);
  ctx.stroke();

  // Mouth (thin line or smirk)
  ctx.strokeStyle = 'rgba(100,40,30,0.5)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  if (attacking) {
    // Open mouth — battle cry
    ctx.moveTo(-2, 3); ctx.quadraticCurveTo(0, 5, 2, 3);
  } else {
    ctx.moveTo(-2, 2.5); ctx.lineTo(2, 2.5);
  }
  ctx.stroke();

  // ============ FACIAL HAIR (modular) ============
  ctx.fillStyle = c.hair;
  if (beardStyle === 1) {
    // Thin mustache
    ctx.fillRect(-3, 1.5, 2.5, 1);
    ctx.fillRect(0.5, 1.5, 2.5, 1);
  } else if (beardStyle === 2) {
    // Goatee
    ctx.fillRect(-1.5, 3, 3, 3);
    ctx.fillRect(-1, 5.5, 2, 2);
  } else if (beardStyle === 3) {
    // Full beard (wispy)
    ctx.beginPath();
    ctx.moveTo(-4, 2); ctx.quadraticCurveTo(-3, 8, 0, 9);
    ctx.quadraticCurveTo(3, 8, 4, 2);
    ctx.fill();
  } else if (beardStyle === 4) {
    // Stubble (dots)
    ctx.globalAlpha = 0.3;
    for (let bx = -3; bx <= 3; bx += 1.5) {
      for (let by = 2; by <= 5; by += 1.5) {
        ctx.fillRect(bx, by, 0.8, 0.8);
      }
    }
    ctx.globalAlpha = e.shieldActive ? 0.5 : 1;
  }

  // ============ HAT / HEADWEAR (modular) ============
  if (hatStyle === 0) {
    // Conical straw hat (斗笠 dǒulì)
    ctx.fillStyle = '#c8b888';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-14, -5);
    ctx.lineTo(14, -5);
    ctx.closePath();
    ctx.fill();
    // Hat brim detail
    ctx.strokeStyle = '#a09060';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-12, -6); ctx.lineTo(12, -6);
    ctx.moveTo(-10, -8); ctx.lineTo(10, -8);
    ctx.stroke();
    // Hat tip
    ctx.fillStyle = '#a09060';
    ctx.beginPath();
    ctx.arc(0, -13, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (hatStyle === 1) {
    // Bandana (头巾)
    ctx.fillStyle = c.sash;
    ctx.beginPath();
    ctx.moveTo(-7, -6); ctx.quadraticCurveTo(0, -12, 7, -6);
    ctx.lineTo(7, -3); ctx.lineTo(-7, -3); ctx.closePath();
    ctx.fill();
    // Bandana tail
    ctx.fillRect(5, -5, 3, 6);
    ctx.fillRect(6, -1, 2, 4);
    // Knot
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.fillRect(5, -3, 2, 2);
  } else if (hatStyle === 2) {
    // Topknot (髻)
    ctx.fillStyle = c.hair;
    // Hair pulled back
    ctx.beginPath();
    ctx.ellipse(0, -6, 6, 4, 0, Math.PI, 0);
    ctx.fill();
    // Topknot bun
    ctx.beginPath();
    ctx.ellipse(0, -11, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hair pin
    ctx.strokeStyle = '#b0a080';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-4, -12); ctx.lineTo(4, -10);
    ctx.stroke();
  } else if (hatStyle === 3) {
    // Wide-brim hat (boss style / pirate captain hat)
    ctx.fillStyle = '#3a2a1a';
    // Brim
    ctx.fillRect(-16, -6, 32, 3);
    // Crown
    ctx.fillRect(-8, -13, 16, 8);
    // Hat band
    ctx.fillStyle = c.sash;
    ctx.fillRect(-8, -7, 16, 2);
    // Brim edge highlight
    ctx.strokeStyle = '#5a4a3a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-15, -4); ctx.lineTo(15, -4);
    ctx.stroke();
  } else if (hatStyle === 4) {
    // Bare head — just hair
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.ellipse(0, -6, 7, 5, 0, Math.PI + 0.3, -0.3);
    ctx.fill();
  } else if (hatStyle === 5) {
    // Hood / cowl
    ctx.fillStyle = robeColor;
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-9, -10, 0, -13);
    ctx.quadraticCurveTo(9, -10, 8, 0);
    ctx.fill();
    // Hood shadow
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.moveTo(-6, -2); ctx.quadraticCurveTo(0, -4, 6, -2);
    ctx.lineTo(5, -1); ctx.lineTo(-5, -1); ctx.closePath();
    ctx.fill();
  }

  // ============ ACCESSORY (modular) ============
  if (accessory === 1) {
    // Earring
    ctx.fillStyle = '#c8a840';
    ctx.beginPath();
    ctx.arc(-7, 1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (accessory === 2) {
    // Scar across face
    ctx.strokeStyle = 'rgba(160,60,60,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-5, -4); ctx.lineTo(3, 3);
    ctx.stroke();
  } else if (accessory === 3) {
    // Eyepatch
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(1, -4, 4, 3.5);
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(3, -4); ctx.lineTo(5, -8);
    ctx.moveTo(3, -4); ctx.lineTo(-5, -6);
    ctx.stroke();
  }

  // ============ WEAPON (by enemy type) ============
  const handY = 22 + armSwing * 0.3; // Weapon anchor at hand level
  if (e.type === 1) {
    // Spear (长枪) — bamboo shaft + metal tip, held from hand
    ctx.fillStyle = '#8a7a50';
    ctx.fillRect(10, handY - 20, 2, 28);
    // Spearhead
    ctx.fillStyle = '#a0a0a0';
    ctx.beginPath();
    ctx.moveTo(11, handY - 26);
    ctx.lineTo(8, handY - 20);
    ctx.lineTo(14, handY - 20);
    ctx.closePath();
    ctx.fill();
    // Red tassel
    ctx.fillStyle = '#c03020';
    ctx.fillRect(9, handY - 20, 4, 3);
  } else if (e.type === 3) {
    // Ninja — short dao (刀) or kunai, held at hand
    ctx.fillStyle = '#888';
    ctx.save();
    ctx.translate(11, handY);
    ctx.rotate(attacking ? -0.5 + armSwing * 0.04 : 0.1);
    // Blade
    ctx.fillRect(0, -10, 2, 12);
    // Curved tip
    ctx.beginPath();
    ctx.moveTo(0, -10); ctx.quadraticCurveTo(3, -12, 2, -10);
    ctx.fill();
    // Handle wrap
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(-1, 1, 4, 5);
    ctx.restore();
  } else if (e.type === 4) {
    // Boss — large curved dao (大刀), held at hand
    ctx.fillStyle = '#999';
    ctx.save();
    ctx.translate(11, handY - 2);
    ctx.rotate(attacking ? -0.3 + armSwing * 0.03 : 0.15);
    // Wide blade
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(20, -3);
    ctx.quadraticCurveTo(24, -5, 22, 0);
    ctx.lineTo(20, 2); ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
    // Blade edge highlight
    ctx.strokeStyle = '#bbb';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(2, 0); ctx.lineTo(20, -2);
    ctx.stroke();
    // Handle
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-7, -1, 8, 5);
    // Guard
    ctx.fillStyle = '#c8a840';
    ctx.fillRect(-1, -2, 2, 7);
    ctx.restore();
  } else if (e.type === 6) {
    // Archer — bow + arrow, held at hand
    ctx.save();
    ctx.translate(11, handY - 4);
    ctx.rotate(attacking ? -0.2 + armSwing * 0.02 : 0.05);
    // Bow (curved wooden arc)
    ctx.strokeStyle = '#7a5a30';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    ctx.quadraticCurveTo(10, 0, 0, 12);
    ctx.stroke();
    // Bowstring
    ctx.strokeStyle = '#c8c0a0';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -12);
    if (attacking) {
      // String pulled back
      ctx.quadraticCurveTo(-6, 0, 0, 12);
    } else {
      ctx.lineTo(0, 12);
    }
    ctx.stroke();
    // Arrow (when not just fired)
    if (e.attackState !== 'recovery') {
      ctx.fillStyle = '#8a7a50';
      ctx.fillRect(-2, -1, 14, 1.2);
      // Arrowhead
      ctx.fillStyle = '#a0a0a0';
      ctx.beginPath();
      ctx.moveTo(12, -2.5); ctx.lineTo(16, -0.3); ctx.lineTo(12, 1.5);
      ctx.closePath();
      ctx.fill();
      // Fletching
      ctx.fillStyle = '#c03020';
      ctx.fillRect(-2, -2.5, 3, 1);
      ctx.fillRect(-2, 0.8, 3, 1);
    }
    ctx.restore();
  } else {
    // Soldier / default — straight sword (剑) or sabre, held at hand
    ctx.fillStyle = '#999';
    ctx.save();
    ctx.translate(10, handY - 2);
    ctx.rotate(attacking ? -0.4 + armSwing * 0.03 : 0.1);
    ctx.fillRect(0, -2, 14, 2);
    // Guard
    ctx.fillStyle = '#6a5a3a';
    ctx.fillRect(-2, -3, 3, 5);
    // Handle
    ctx.fillStyle = '#4a3020';
    ctx.fillRect(-5, -2, 4, 3);
    ctx.restore();
  }

  // ============ INK OUTLINE (brush-stroke contour) ============
  ctx.strokeStyle = INK.inkSolid;
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Body silhouette outline
  ctx.beginPath();
  ctx.moveTo(-10, 8);
  ctx.lineTo(-10, 31); ctx.lineTo(-6, 31);
  ctx.lineTo(-6, 20); ctx.lineTo(6, 20);
  ctx.lineTo(6, 31); ctx.lineTo(10, 31);
  ctx.lineTo(10, 8);
  ctx.closePath();
  ctx.stroke();

  // Head outline
  ctx.beginPath();
  ctx.ellipse(0, -2, 7.5, 8.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Sleep Zs for idle
  if (idle) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '8px serif';
    ctx.textAlign = 'center';
    const zOffset = Math.sin(frame * 0.05) * 2;
    ctx.fillText('z', -2, -16 + zOffset);
    ctx.fillText('z', 4, -20 + zOffset * 1.2);
    ctx.textAlign = 'left';
  }

  ctx.restore();

  // === HELD SHIELD (faces player) ===
  // Draw shield on the side facing the player, overlapping the enemy body
  if (e.shieldActive && e.shieldVocab && skills) {
    const centerX = e.x + e.w / 2;
    const centerY = e.y + e.h / 2;

    // Subtle ground aura (mystical glow — red for nemesis)
    const auraRadius = e.w * 0.7;
    const auraPulse = 1 + Math.sin(frame * 0.03) * 0.1;
    ctx.fillStyle = e.isNemesis ? 'rgba(220,50,50,0.25)' : 'rgba(120,80,60,0.15)';
    ctx.beginPath();
    ctx.ellipse(centerX, e.y + e.h + 2, auraRadius * auraPulse, auraRadius * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Shield faces the player — positioned on the side toward the player, overlapping the enemy
    const playerX = _playerPosRef?.x ?? centerX;
    const facingDir = playerX < centerX ? -1 : 1; // -1 = player is left, shield goes left
    const shieldOffsetX = facingDir * (e.w * 0.2); // Overlap into enemy body
    const shieldX = centerX + shieldOffsetX;
    const shieldY = centerY - 4 + Math.sin(frame * 0.06) * 1.5; // Subtle hover
    const shieldTilt = facingDir * 0.08; // Slight tilt toward player

    ctx.save();
    ctx.translate(shieldX, shieldY);
    ctx.rotate(shieldTilt);

    // Shield dimensions (scale with text length)
    const hanziLen = e.shieldVocab.hanzi.length;
    // For reverse stages, display English on shields; compute display text early for sizing
    let shieldDisplayText = e.shieldVocab.hanzi;
    let shieldIsEnglish = false;
    if (isReverse) {
      shieldIsEnglish = true;
      let eng = e.shieldVocab.english.split(/[,;/]/)[0].trim();
      if (eng.startsWith('to ')) eng = eng.slice(3);
      if (eng.length > 12) eng = eng.slice(0, 11) + '…';
      shieldDisplayText = eng;
    }
    const shieldW = shieldIsEnglish
      ? Math.max(44, 16 + shieldDisplayText.length * 7)
      : Math.max(36, 24 + hanziLen * 10);
    const shieldH = 44;

    // Shield shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.moveTo(2, -shieldH * 0.42);
    ctx.bezierCurveTo(shieldW * 0.52, -shieldH * 0.42, shieldW * 0.52, shieldH * 0.12, shieldW * 0.52, shieldH * 0.12);
    ctx.bezierCurveTo(shieldW * 0.52, shieldH * 0.38, shieldW * 0.17, shieldH * 0.52, 2, shieldH * 0.58);
    ctx.bezierCurveTo(-shieldW * 0.13, shieldH * 0.52, -shieldW * 0.48, shieldH * 0.38, -shieldW * 0.48, shieldH * 0.12);
    ctx.bezierCurveTo(-shieldW * 0.48, -shieldH * 0.08, -shieldW * 0.48, -shieldH * 0.42, 2, -shieldH * 0.42);
    ctx.closePath();
    ctx.fill();

    // Shield shape (heater/kite shield - rounded top, pointed bottom)
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.42);  // Top center
    ctx.bezierCurveTo(
      shieldW * 0.5, -shieldH * 0.42,
      shieldW * 0.5, -shieldH * 0.08,
      shieldW * 0.5, shieldH * 0.12
    );
    ctx.bezierCurveTo(
      shieldW * 0.5, shieldH * 0.36,
      shieldW * 0.15, shieldH * 0.5,
      0, shieldH * 0.56
    );
    ctx.bezierCurveTo(
      -shieldW * 0.15, shieldH * 0.5,
      -shieldW * 0.5, shieldH * 0.36,
      -shieldW * 0.5, shieldH * 0.12
    );
    ctx.bezierCurveTo(
      -shieldW * 0.5, -shieldH * 0.08,
      -shieldW * 0.5, -shieldH * 0.42,
      0, -shieldH * 0.42
    );
    ctx.closePath();

    // Shield base color (dark bronze/iron)
    ctx.fillStyle = '#4a3c2e';
    ctx.fill();

    // Inner gradient for metallic look
    const shieldGrad = ctx.createRadialGradient(
      -shieldW * 0.15, -shieldH * 0.12, 0,
      0, 0, shieldW * 0.55
    );
    shieldGrad.addColorStop(0, 'rgba(140,120,90,0.6)');
    shieldGrad.addColorStop(0.4, 'rgba(90,75,55,0.4)');
    shieldGrad.addColorStop(1, 'rgba(30,25,20,0.5)');
    ctx.fillStyle = shieldGrad;
    ctx.fill();

    // Shield border (dark edge)
    ctx.strokeStyle = '#2a2420';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner rim highlight
    ctx.save();
    ctx.scale(0.88, 0.88);
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.42);
    ctx.bezierCurveTo(shieldW * 0.5, -shieldH * 0.42, shieldW * 0.5, -shieldH * 0.08, shieldW * 0.5, shieldH * 0.12);
    ctx.bezierCurveTo(shieldW * 0.5, shieldH * 0.36, shieldW * 0.15, shieldH * 0.5, 0, shieldH * 0.56);
    ctx.bezierCurveTo(-shieldW * 0.15, shieldH * 0.5, -shieldW * 0.5, shieldH * 0.36, -shieldW * 0.5, shieldH * 0.12);
    ctx.bezierCurveTo(-shieldW * 0.5, -shieldH * 0.08, -shieldW * 0.5, -shieldH * 0.42, 0, -shieldH * 0.42);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(180,160,120,0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Metal studs/rivets on corners
    const studPositions = [
      { x: 0, y: -shieldH * 0.32 },
      { x: -shieldW * 0.32, y: 0 },
      { x: shieldW * 0.32, y: 0 },
      { x: 0, y: shieldH * 0.38 }
    ];
    studPositions.forEach(pos => {
      ctx.fillStyle = '#6a5a4a';
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.arc(pos.x - 0.5, pos.y - 0.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Shield text (WHITE for contrast against dark shield) — scale down for longer terms
    const fontSize = shieldIsEnglish
      ? (shieldDisplayText.length <= 4 ? 14 : shieldDisplayText.length <= 8 ? 11 : 9)
      : (hanziLen <= 2 ? Math.max(18, Math.min(24, shieldW * 0.5)) : hanziLen === 3 ? 14 : 11);
    ctx.font = `bold ${fontSize}px ${shieldIsEnglish ? 'sans-serif' : '"Noto Serif SC", serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Text shadow for depth
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillText(shieldDisplayText, 1, 2);

    // Main white text
    ctx.fillStyle = '#ffffff';
    ctx.fillText(shieldDisplayText, 0, 0);

    // Subtle glow effect
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 6;
    ctx.fillText(shieldDisplayText, 0, 0);
    ctx.restore();

    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
};

const drawSwarm = (ctx, e, frame, skills, isReverse) => {
  if (!e.swarmOffsets) return;

  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;

  // When shielded, draw swarm as ghostly (50% opacity)
  ctx.save();
  if (e.shieldActive) {
    ctx.globalAlpha = 0.5;
  }

  // Organic ink cloud base
  drawInkWash(ctx, cx, cy, 35, 'rgba(80,120,60,0.25)', 0.4);

  // Swirling ink effect
  ctx.strokeStyle = INK.inkLight;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const angle = frame * 0.02 + i * 2;
    const r = 20 + i * 5;
    ctx.moveTo(cx + Math.cos(angle) * r, cy + Math.sin(angle) * r);
    ctx.arc(cx, cy, r, angle, angle + Math.PI * 0.5);
  }
  ctx.stroke();

  // Individual bugs as ink dots
  e.swarmOffsets.forEach((bug, i) => {
    const jx = cx + bug.ox + Math.sin(frame * bug.speed + bug.phase) * 8;
    const jy = cy + bug.oy + Math.cos(frame * bug.speed * 1.3 + bug.phase) * 5;

    // Bug body
    ctx.fillStyle = INK.inkDark;
    ctx.beginPath();
    ctx.ellipse(jx, jy, 2.5, 1.5, bug.phase, 0, Math.PI * 2);
    ctx.fill();

    // Wings (flickering)
    if ((frame + i * 3) % 4 < 2) {
      ctx.fillStyle = 'rgba(180, 220, 100, 0.4)';
      ctx.beginPath();
      ctx.ellipse(jx - 2, jy - 1, 2, 1, -0.3, 0, Math.PI * 2);
      ctx.ellipse(jx + 2, jy - 1, 2, 1, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // Restore full opacity before drawing talisman
  ctx.restore();

  // Held shield for swarm (faces player)
  if (e.shieldActive && e.shieldVocab && skills) {
    const playerX = _playerPosRef?.x ?? cx;
    const facingDir = playerX < cx ? -1 : 1;
    const shieldOffsetX = facingDir * (e.w * 0.15);
    const shieldX = cx + shieldOffsetX;
    const shieldY = cy - 6 + Math.sin(frame * 0.06) * 1.5;
    const shieldTilt = facingDir * 0.06;

    ctx.save();
    ctx.translate(shieldX, shieldY);
    ctx.rotate(shieldTilt);

    const hanziLen = e.shieldVocab.hanzi.length;
    // For reverse stages, display English on shields
    let shieldDisplayText = e.shieldVocab.hanzi;
    let shieldIsEnglish = false;
    if (isReverse) {
      shieldIsEnglish = true;
      let eng = e.shieldVocab.english.split(/[,;/]/)[0].trim();
      if (eng.startsWith('to ')) eng = eng.slice(3);
      if (eng.length > 12) eng = eng.slice(0, 11) + '\u2026';
      shieldDisplayText = eng;
    }
    const shieldW = shieldIsEnglish
      ? Math.max(38, 16 + shieldDisplayText.length * 7)
      : Math.max(30, 20 + hanziLen * 8);
    const shieldH = 38;

    // Shield shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.moveTo(2, -shieldH * 0.4);
    ctx.bezierCurveTo(shieldW * 0.52, -shieldH * 0.4, shieldW * 0.52, shieldH * 0.1, shieldW * 0.52, shieldH * 0.1);
    ctx.bezierCurveTo(shieldW * 0.52, shieldH * 0.35, shieldW * 0.15, shieldH * 0.5, 2, shieldH * 0.55);
    ctx.bezierCurveTo(-shieldW * 0.13, shieldH * 0.5, -shieldW * 0.48, shieldH * 0.35, -shieldW * 0.48, shieldH * 0.1);
    ctx.bezierCurveTo(-shieldW * 0.48, -shieldH * 0.08, -shieldW * 0.48, -shieldH * 0.4, 2, -shieldH * 0.4);
    ctx.closePath();
    ctx.fill();

    // Shield shape
    ctx.beginPath();
    ctx.moveTo(0, -shieldH * 0.4);
    ctx.bezierCurveTo(shieldW * 0.5, -shieldH * 0.4, shieldW * 0.5, -shieldH * 0.06, shieldW * 0.5, shieldH * 0.1);
    ctx.bezierCurveTo(shieldW * 0.5, shieldH * 0.34, shieldW * 0.15, shieldH * 0.48, 0, shieldH * 0.54);
    ctx.bezierCurveTo(-shieldW * 0.15, shieldH * 0.48, -shieldW * 0.5, shieldH * 0.34, -shieldW * 0.5, shieldH * 0.1);
    ctx.bezierCurveTo(-shieldW * 0.5, -shieldH * 0.06, -shieldW * 0.5, -shieldH * 0.4, 0, -shieldH * 0.4);
    ctx.closePath();

    // Shield base color
    ctx.fillStyle = '#4a3c2e';
    ctx.fill();

    // Inner gradient
    const grad = ctx.createRadialGradient(-shieldW * 0.12, -shieldH * 0.1, 0, 0, 0, shieldW * 0.5);
    grad.addColorStop(0, 'rgba(140,120,90,0.5)');
    grad.addColorStop(0.5, 'rgba(80,65,45,0.3)');
    grad.addColorStop(1, 'rgba(30,25,20,0.4)');
    ctx.fillStyle = grad;
    ctx.fill();

    // Shield border
    ctx.strokeStyle = '#2a2420';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Shield text (WHITE) — scale down for longer terms
    const fontSize = shieldIsEnglish
      ? (shieldDisplayText.length <= 4 ? 14 : shieldDisplayText.length <= 8 ? 11 : 9)
      : (hanziLen <= 2 ? Math.max(16, Math.min(20, shieldW * 0.5)) : hanziLen === 3 ? 12 : 10);
    ctx.font = `bold ${fontSize}px ${shieldIsEnglish ? 'sans-serif' : '"Noto Serif SC", serif'}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText(shieldDisplayText, 1, 1);

    ctx.fillStyle = '#ffffff';
    ctx.fillText(shieldDisplayText, 0, 0);

    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
};

// (drawChineseMaster removed — replaced by Last Stand overlay in game loop)
const drawScroll = (ctx, s, frame) => {
  // Safety check - don't draw if no hanzi
  if (!s.hanzi) return;

  const bob = Math.sin(frame * 0.05 + s.x) * 3;
  const sx = s.x;
  const sy = s.y + bob;

  // Dynamic width based on hanzi length (wider for longer text)
  const hanziLen = s.hanzi.length;
  const scrollW = Math.max(44, 26 + hanziLen * 18);  // Min 44px, grows with hanzi
  const scrollH = 38;  // Taller for better visibility
  const centerX = sx + scrollW / 2;

  // Simple golden glow (centered)
  ctx.fillStyle = 'rgba(255,215,0,0.25)';
  ctx.beginPath();
  ctx.arc(centerX, sy + scrollH / 2, scrollW / 2 + 8, 0, Math.PI * 2);
  ctx.fill();

  // Clean white paper background for readability
  ctx.fillStyle = '#fff';
  ctx.fillRect(sx + 2, sy + 4, scrollW - 4, scrollH - 4);

  // Simple red border
  ctx.strokeStyle = '#c0392b';
  ctx.lineWidth = 2;
  ctx.strokeRect(sx + 2, sy + 4, scrollW - 4, scrollH - 4);

  // Top and bottom rods (full width)
  ctx.fillStyle = '#8B4513';
  ctx.fillRect(sx, sy + 2, scrollW, 4);
  ctx.fillRect(sx, sy + scrollH - 2, scrollW, 4);

  // Hanzi character - high contrast black on white (centered both horizontally and vertically)
  const hanziFontSize = hanziLen <= 2 ? 18 : hanziLen === 3 ? 14 : 12;
  ctx.fillStyle = '#1a1a2e';
  ctx.font = `bold ${hanziFontSize}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.hanzi, centerX, sy + scrollH / 2 + 2);  // +2 accounts for rod offset
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';  // Reset to default
};

// ============================================================
// ELEMENT-SPECIFIC SKILL SPAWNING
// ============================================================
// Returns array of projectiles to push (empty for stone AOE which is instant)
// onKill: optional callback(enemy) for handling kill events
const spawnElementSkill = (s, skill, idx, chargeLevel, size, damage, speed, onKill) => {
  const elem = skill.element;
  const cx = s.px + s.pw / 2, cy = s.py + s.ph / 2;

  if (elem.id === 'stone') {
    // === STONE: AOE QUAKE — instant damage around player, no projectile ===
    const radius = (105 + chargeLevel * 44) * size; // 75% larger AOE
    screenShake.add(16 + chargeLevel * 6, 20 + chargeLevel * 7);
    // Dense brown dust ring particles — more and bigger for visibility
    const dustCount = 28 + chargeLevel * 10;
    for (let i = 0; i < dustCount; i++) {
      const angle = (i / dustCount) * Math.PI * 2;
      const dist = radius * (0.3 + Math.random() * 0.7);
      particles.spawn('dust', cx + Math.cos(angle) * dist, s.py + s.ph, {
        vx: Math.cos(angle) * (3 + Math.random() * 3),
        vy: -2 - Math.random() * 4,
        color: '#8b7355',
        count: 1,
        size: 5 + Math.random() * 4,
      });
    }
    // Heavy rock debris — many more chunks flying
    const debrisCount = 14 + chargeLevel * 5;
    for (let i = 0; i < debrisCount; i++) {
      particles.spawn('spark', cx + (Math.random() - 0.5) * radius * 1.4, s.py + s.ph - Math.random() * 25, {
        vx: (Math.random() - 0.5) * 7,
        vy: -4 - Math.random() * 7,
        color: ['#7a6644', '#665533', '#998877', '#b09060'][Math.floor(Math.random() * 4)],
        life: 40 + Math.random() * 25,
      });
    }
    // Damage nearby enemies
    s.enemies.forEach(e => {
      if (e.hp <= 0 || e.dying) return;
      const ex = e.x + e.w / 2, ey = e.y + e.h / 2;
      const dist = Math.sqrt((ex - cx) ** 2 + (ey - cy) ** 2);
      if (dist < radius) {
        if (e.shieldActive && idx === e.shieldSkillIdx) {
          e.shieldActive = false;
          e.shieldCooldown = 600;
          playSound('shield_break');
          if (e.shieldVocab?.hanzi) speakChinese(e.shieldVocab.hanzi);
        }
        if (!e.shieldActive) {
          e.hp -= damage;
          e.stunned = STATUS_EFFECTS.stunned.duration; // Apply stone stun directly (module-level)
          spawnExplosion(ex, ey, elem.color, 0.5 + damage * 0.15);
          if (e.hp <= 0 && !e.dying) { e.dying = true; e.deathTimer = 45; if (onKill) onKill(e); }
        } else {
          playSound('shield_deflect');
          for (let j = 0; j < 4; j++) {
            particles.spawn('spark', ex, ey, {
              vx: (Math.random() - 0.5) * 3,
              vy: (Math.random() - 0.5) * 3,
            });
          }
        }
      }
    });
    // Create a visual-only "quake ring" projectile for the brown tint effect
    return [{ x: cx, y: s.py + s.ph, vx: 0, vy: 0, skillIdx: idx,
      element: elem, vocab: skill.vocab, life: 25, chargeLevel, size, damage: 0,
      type: 'quake_ring', radius }];
  }

  if (elem.id === 'lightning') {
    // === LIGHTNING: Wide cone of bolts ===
    const boltCount = 3 + chargeLevel * 2; // 5/7/9 bolts
    const coneHalf = Math.PI / 3.3; // ~55° half-angle (wide cone)
    const projs = [];
    for (let i = 0; i < boltCount; i++) {
      const angle = -coneHalf + (coneHalf * 2) * (i / (boltCount - 1));
      const spd = speed * (0.85 + Math.random() * 0.3);
      projs.push({
        x: cx, y: cy,
        vx: Math.cos(angle) * spd * s.facing,
        vy: Math.sin(angle) * spd,
        skillIdx: idx,
        element: elem, vocab: skill.vocab,
        life: 9999, // removed until off-screen or on hit
        chargeLevel, size: size * 0.8, damage: damage * 0.5,
        type: 'bolt',
      });
    }
    return projs;
  }

  if (elem.id === 'fire') {
    // === FIRE: Thrown flaming sword — fast, single-target impact ===
    return [{
      x: cx, y: cy,
      vx: s.facing * (speed + 4),
      skillIdx: idx,
      element: elem, vocab: skill.vocab,
      life: 9999, // removed until off-screen or on hit
      chargeLevel, size: size * 1.3, damage,
      type: 'sword',
    }];
  }

  if (elem.id === 'ice') {
    // === ICE: 3 homing stalactites targeting closest enemy ===
    const projs = [];
    for (let i = 0; i < 3; i++) {
      const spreadAngle = (i - 1) * 0.3; // -0.3, 0, +0.3 radians spread
      projs.push({
        x: cx, y: cy - 5 + i * 5,
        vx: s.facing * speed * 1.1 * Math.cos(spreadAngle),
        vy: speed * 1.1 * Math.sin(spreadAngle),
        skillIdx: idx,
        element: elem, vocab: skill.vocab,
        life: 9999, // removed until off-screen or on hit
        chargeLevel, size: size * 0.9, damage: damage * 0.6,
        type: 'homing', homingStrength: 0.18 + chargeLevel * 0.05,
        delay: i * 5, // Stagger launch by 5 frames each
      });
    }
    return projs;
  }

  // Fallback: generic projectile
  return [{
    x: cx, y: cy, vx: s.facing * speed, skillIdx: idx,
    element: elem, vocab: skill.vocab,
    life: 9999, chargeLevel, size, damage, // removed until off-screen or on hit
  }];
};

// Draw skill projectile with elemental brush stroke effects
const drawSkillProjectile = (ctx, proj, frame) => {
  // Skip rendering for delayed projectiles
  if (proj.delay && proj.delay > 0) return;

  const elem = proj.element;
  const x = proj.x, y = proj.y;
  const dir = (proj.vx > 0 ? 1 : proj.vx < 0 ? -1 : 1);
  const size = proj.size || 1;
  const chargeLevel = proj.chargeLevel || 1;

  // === QUAKE RING (stone AOE visual) — big, obvious ground-pound effect ===
  if (proj.type === 'quake_ring') {
    const progress = 1 - proj.life / 25;
    const ringR = proj.radius * (0.2 + progress * 0.8);
    const fadeAlpha = (1 - progress);
    ctx.save();

    // Bold filled shockwave (very visible brown/amber tint across the area)
    ctx.globalAlpha = fadeAlpha * 0.35;
    ctx.fillStyle = '#a08050';
    ctx.beginPath();
    ctx.ellipse(x, y, ringR, ringR * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner brighter core
    ctx.globalAlpha = fadeAlpha * 0.45;
    ctx.fillStyle = '#c0a060';
    ctx.beginPath();
    ctx.ellipse(x, y, ringR * 0.5, ringR * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    // Thick outer ring stroke
    ctx.globalAlpha = fadeAlpha * 0.7;
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 6 * fadeAlpha + 2;
    ctx.beginPath();
    ctx.ellipse(x, y, ringR, ringR * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Second expanding ring (slightly behind)
    const ring2R = ringR * 0.75;
    ctx.globalAlpha = fadeAlpha * 0.4;
    ctx.strokeStyle = '#a08050';
    ctx.lineWidth = 3 * fadeAlpha + 1;
    ctx.beginPath();
    ctx.ellipse(x, y, ring2R, ring2R * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Ground crack lines radiating outward
    ctx.globalAlpha = fadeAlpha * 0.6;
    ctx.strokeStyle = '#5a4020';
    ctx.lineWidth = 2;
    const crackCount = 8 + (proj.chargeLevel || 1) * 2;
    for (let i = 0; i < crackCount; i++) {
      const angle = (i / crackCount) * Math.PI * 2 + progress * 0.3;
      const len = ringR * (0.4 + progress * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * 8, y + Math.sin(angle) * 3);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len * 0.35);
      ctx.stroke();
    }

    ctx.restore();
    return;
  }

  // === FIRE SWORD ===
  if (proj.type === 'sword') {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(proj.vx > 0 ? frame * 0.3 : Math.PI + frame * 0.3);
    ctx.scale(size, size);
    // Flame glow
    drawInkWash(ctx, 0, 0, 22, 'rgba(204,68,34,0.4)', 0.5);
    // Blade
    ctx.fillStyle = '#ddd';
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(-2, -3.5); ctx.lineTo(-2, 3.5);
    ctx.closePath(); ctx.fill();
    // Blade edge highlight
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(16, 0); ctx.lineTo(4, -1.5); ctx.lineTo(4, 1.5);
    ctx.closePath(); ctx.fill();
    // Handle
    ctx.fillStyle = '#8b4513';
    ctx.fillRect(-8, -2.5, 7, 5);
    // Guard
    ctx.fillStyle = '#cc4422';
    ctx.fillRect(-2, -5, 3, 10);
    // Fire aura
    ctx.globalAlpha = 0.6 + Math.sin(frame * 0.5) * 0.2;
    ctx.fillStyle = '#ff6622';
    ctx.beginPath();
    ctx.arc(6, 0, 6 + Math.sin(frame * 0.8) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Ember trail
    if (Math.random() < 0.5) {
      particles.spawn('ember', x - dir * 8, y + (Math.random() - 0.5) * 8, {
        vx: -dir * 2, vy: -1.5 - Math.random(), size: 3,
      });
    }
    return;
  }

  // === ICE HOMING STALACTITE (jagged icicle) ===
  if (proj.type === 'homing') {
    const angle = Math.atan2(proj.vy || 0, proj.vx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);

    // Frost aura (pulsing)
    const frostPulse = 1 + Math.sin(frame * 0.2) * 0.15;
    ctx.globalAlpha = 0.35;
    drawInkWash(ctx, 0, 0, 25 * frostPulse, 'rgba(120,180,230,0.4)', 0.3);
    ctx.globalAlpha = 1;

    // Main icicle body — jagged elongated shape
    ctx.fillStyle = '#7bb8d8';
    ctx.beginPath();
    ctx.moveTo(20, 0);       // Sharp tip
    ctx.lineTo(12, -3);
    ctx.lineTo(8, -7);       // Upper jagged edge
    ctx.lineTo(2, -5);
    ctx.lineTo(-4, -8);      // Upper spike
    ctx.lineTo(-6, -5);
    ctx.lineTo(-10, -6);     // Back upper spike
    ctx.lineTo(-12, -3);
    ctx.lineTo(-12, 3);      // Base
    ctx.lineTo(-10, 6);      // Back lower spike
    ctx.lineTo(-6, 5);
    ctx.lineTo(-4, 8);       // Lower spike
    ctx.lineTo(2, 5);
    ctx.lineTo(8, 7);        // Lower jagged edge
    ctx.lineTo(12, 3);
    ctx.closePath();
    ctx.fill();

    // Inner crystalline highlight
    ctx.fillStyle = '#a8d8f0';
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(8, -4);
    ctx.lineTo(0, -3);
    ctx.lineTo(-6, -4);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-6, 4);
    ctx.lineTo(0, 3);
    ctx.lineTo(8, 4);
    ctx.closePath();
    ctx.fill();

    // Bright core line
    ctx.strokeStyle = '#d4efff';
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(-6, 0); ctx.lineTo(16, 0);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Tip gleam (bright white point)
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(18, 0, 2, 0, Math.PI * 2);
    ctx.fill();

    // Side crystal spikes
    ctx.fillStyle = '#9cc8e8';
    // Upper spike
    ctx.beginPath();
    ctx.moveTo(4, -6); ctx.lineTo(1, -12); ctx.lineTo(-1, -6);
    ctx.closePath(); ctx.fill();
    // Lower spike
    ctx.beginPath();
    ctx.moveTo(4, 6); ctx.lineTo(1, 12); ctx.lineTo(-1, 6);
    ctx.closePath(); ctx.fill();

    ctx.restore();

    // Frost trail — diamond-shaped ice crystals
    if (Math.random() < 0.5) {
      particles.spawn('frost', x, y, {
        vx: (Math.random() - 0.5) * 1.2, vy: 0.3 + Math.random() * 0.6, size: 4,
      });
    }
    // Extra small frost sparkle
    if (Math.random() < 0.3) {
      particles.spawn('frost', x + (Math.random() - 0.5) * 10 * size, y + (Math.random() - 0.5) * 10 * size, {
        vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, size: 2,
      });
    }
    return;
  }

  // === LIGHTNING BOLT (branching electric bolt) ===
  if (proj.type === 'bolt') {
    const angle = Math.atan2(proj.vy || 0, proj.vx);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(size, size);

    // Electric aura (pulsing bright)
    const auraPulse = 1 + Math.sin(frame * 0.35) * 0.2;
    ctx.globalAlpha = 0.5;
    drawInkWash(ctx, 0, 0, 22 * auraPulse, 'rgba(255,255,120,0.5)', 0.4);
    ctx.globalAlpha = 1;

    // Frame-varying jitter for electric shimmer
    const t = frame * 1.5;
    const j = (i) => Math.sin(t + i * 2.7) * 3.5;

    // Main bolt trunk — thick yellow outer stroke
    ctx.strokeStyle = '#dddd44';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, j(0));
    ctx.lineTo(-8, -6 + j(1));
    ctx.lineTo(-1, 4 + j(2));
    ctx.lineTo(7, -5 + j(3));
    ctx.lineTo(14, 2 + j(4));
    ctx.lineTo(20, j(5) * 0.3);
    ctx.stroke();

    // White-hot core
    ctx.strokeStyle = '#ffffcc';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-14, j(0) * 0.5);
    ctx.lineTo(-6, -4 + j(1) * 0.5);
    ctx.lineTo(1, 3 + j(2) * 0.5);
    ctx.lineTo(8, -3 + j(3) * 0.5);
    ctx.lineTo(15, 1.5 + j(4) * 0.3);
    ctx.lineTo(20, 0);
    ctx.stroke();

    // Branch fork 1 (upper)
    ctx.strokeStyle = '#cccc44';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-1, 4 + j(2));
    ctx.lineTo(3, -8 + j(6));
    ctx.lineTo(9, -10 + j(7));
    ctx.stroke();
    // Branch fork 1 core
    ctx.strokeStyle = '#ffffaa';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 3 + j(2) * 0.5);
    ctx.lineTo(4, -6 + j(6) * 0.5);
    ctx.lineTo(9, -8 + j(7) * 0.3);
    ctx.stroke();

    // Branch fork 2 (lower)
    ctx.strokeStyle = '#cccc44';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(7, -5 + j(3));
    ctx.lineTo(10, 7 + j(8));
    ctx.lineTo(16, 9 + j(9));
    ctx.stroke();
    // Branch fork 2 core
    ctx.strokeStyle = '#ffffaa';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(8, -3 + j(3) * 0.5);
    ctx.lineTo(11, 5 + j(8) * 0.5);
    ctx.lineTo(16, 7 + j(9) * 0.3);
    ctx.stroke();

    // Micro-arcs between branches (crackling effect)
    ctx.strokeStyle = 'rgba(255,255,200,0.6)';
    ctx.lineWidth = 1;
    if (Math.sin(frame * 3.1) > 0) {
      ctx.beginPath();
      ctx.moveTo(3, -8 + j(6)); ctx.lineTo(5, 2 + j(2) * 0.3);
      ctx.stroke();
    }
    if (Math.cos(frame * 2.7) > 0.2) {
      ctx.beginPath();
      ctx.moveTo(10, 7 + j(8)); ctx.lineTo(12, -2 + j(3) * 0.3);
      ctx.stroke();
    }

    // Pointed tip terminus (not round)
    ctx.fillStyle = '#ffffee';
    ctx.beginPath();
    ctx.moveTo(22, 0); ctx.lineTo(18, -2); ctx.lineTo(18, 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Dense spark shower
    if (Math.random() < 0.6) {
      particles.spawn('spark', x, y, {
        vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, size: 3.5,
      });
    }
    if (Math.random() < 0.3) {
      particles.spawn('spark', x + (Math.random() - 0.5) * 12 * size, y + (Math.random() - 0.5) * 12 * size, {
        vx: (Math.random() - 0.5) * 2, vy: (Math.random() - 0.5) * 2, size: 2,
      });
    }
    return;
  }

  // Add aura for charged attacks (level 2+)
  if (chargeLevel >= 2) {
    const auraSize = chargeLevel === 3 ? 35 : 25;
    const pulseScale = 1 + Math.sin(frame * 0.3) * 0.15;
    ctx.save();
    ctx.globalAlpha = 0.3;
    drawInkWash(ctx, x, y, auraSize * size * pulseScale, elem.glowColor, 0.5);
    ctx.restore();

    // Energy ring for max charge
    if (chargeLevel === 3) {
      ctx.strokeStyle = elem.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 20 * size, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (elem.id === 'fire') {
    // === FIRE: Brush stroke flames with ember particles ===

    // Outer glow wash (scaled)
    drawInkWash(ctx, x, y, 18 * size, 'rgba(204,68,34,0.3)', 0.4);

    // Brush stroke flame body (scaled)
    const flamePoints = [];
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const wobble = Math.sin(frame * 0.4 + i * 0.8) * 3 * size;
      flamePoints.push({
        x: x - dir * 12 * size + dir * t * 24 * size,
        y: y + wobble * (1 - t),
      });
    }
    drawBrushStroke(ctx, flamePoints, {
      baseWidth: 8 * size,
      color: elem.color,
      pressureStart: 0.8,
      pressureMid: 1.0,
      pressureEnd: 0.3,
      wobble: 2 * size,
    });

    // Inner bright core (scaled)
    ctx.fillStyle = '#ffaa33';
    ctx.beginPath();
    ctx.arc(x + dir * 4, y, 4 * size, 0, Math.PI * 2);
    ctx.fill();

    // Hot center (scaled)
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath();
    ctx.arc(x + dir * 4, y, 2 * size, 0, Math.PI * 2);
    ctx.fill();

    // Spawn ember particles (more for charged)
    if (Math.random() < 0.3 + chargeLevel * 0.15) {
      particles.spawn('ember', x - dir * 6, y + (Math.random() - 0.5) * 8 * size, {
        vx: -dir * 1 + (Math.random() - 0.5),
        vy: -1.5 - Math.random(),
        size: 3 * size,
      });
    }

  } else if (elem.id === 'ice') {
    // === ICE: Crystalline diamond with frost trail (scaled) ===

    // Frost glow wash
    drawInkWash(ctx, x, y, 16 * size, elem.glowColor, 0.3);

    // Rotating crystal
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(frame * 0.08);
    ctx.scale(size, size);

    // Outer crystal shape
    ctx.fillStyle = elem.color;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(0, -6);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();

    // Inner highlight
    ctx.fillStyle = '#aaddff';
    ctx.beginPath();
    ctx.moveTo(-4, 0);
    ctx.lineTo(0, -3);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();

    // Center gleam
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(0, -1, 2, 0, Math.PI * 2);
    ctx.fill();

    // Ink outline
    ctx.strokeStyle = INK.inkMedium;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(0, -6);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();

    // Spawn frost particles (more for charged)
    if (Math.random() < 0.2 + chargeLevel * 0.1) {
      particles.spawn('frost', x - dir * 8, y + (Math.random() - 0.5) * 6 * size, {
        vx: -dir * 0.5,
        vy: 0.3 + Math.random() * 0.5,
        size: 3 * size,
      });
    }

  } else if (elem.id === 'lightning') {
    // === LIGHTNING: Calligraphy-style bolt (scaled) ===

    // Electric glow wash
    drawInkWash(ctx, x, y, 14 * size, elem.glowColor, 0.4);

    // Main bolt with brush stroke (scaled)
    const jitter1 = Math.sin(frame * 0.8) * 3 * size;
    const jitter2 = Math.cos(frame * 1.2) * 3 * size;

    const boltPoints = [
      { x: x - dir * 14 * size, y: y + jitter1 },
      { x: x - dir * 6 * size, y: y - 4 * size + jitter2 },
      { x: x + dir * 2 * size, y: y + 3 * size - jitter1 },
      { x: x + dir * 12 * size, y: y + jitter2 * 0.5 },
    ];

    drawBrushStroke(ctx, boltPoints, {
      baseWidth: 6 * size,
      color: elem.color,
      pressureStart: 0.9,
      pressureMid: 0.6,
      pressureEnd: 0.2,
      wobble: 1.5 * size,
    });

    // Branch bolts (scaled)
    ctx.strokeStyle = '#ffff88';
    ctx.lineWidth = 1.5 * size;
    ctx.beginPath();
    ctx.moveTo(x - dir * 4 * size, y - 2 * size);
    ctx.lineTo(x - dir * 8 * size, y - 8 * size + jitter1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + dir * 2 * size, y + 2 * size);
    ctx.lineTo(x + dir * 6 * size, y + 7 * size - jitter2);
    ctx.stroke();

    // Tip glow (scaled)
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x + dir * 12 * size, y, 4 * size, 0, Math.PI * 2);
    ctx.fill();

    // Spawn spark particles (more for charged)
    if (Math.random() < 0.4 + chargeLevel * 0.15) {
      particles.spawn('spark', x + (Math.random() - 0.5) * 20 * size, y + (Math.random() - 0.5) * 10 * size, {
        vx: (Math.random() - 0.5) * 3,
        vy: (Math.random() - 0.5) * 3,
        size: 2 * size,
      });
    }

  } else if (elem.id === 'stone') {
    // === STONE: Textured boulder with hatching and debris (scaled) ===

    // Dust cloud wash
    drawInkWash(ctx, x, y, 16 * size, elem.glowColor, 0.35);

    // Rock body (irregular polygon - scaled)
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);

    ctx.fillStyle = elem.color;
    ctx.beginPath();
    ctx.moveTo(-7, 3);
    ctx.lineTo(-5, -6);
    ctx.lineTo(2, -5);
    ctx.lineTo(7, -1);
    ctx.lineTo(5, 5);
    ctx.lineTo(-2, 6);
    ctx.closePath();
    ctx.fill();

    // Highlight facet
    ctx.fillStyle = '#9a8054';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.lineTo(1, -4);
    ctx.lineTo(3, 0);
    ctx.lineTo(-2, 1);
    ctx.closePath();
    ctx.fill();

    // Ink hatching for texture
    ctx.strokeStyle = INK.inkMedium;
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-4 + i * 3, -3);
      ctx.lineTo(-2 + i * 3, 2);
      ctx.stroke();
    }

    // Ink outline
    ctx.strokeStyle = INK.inkDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, 3);
    ctx.lineTo(-5, -6);
    ctx.lineTo(2, -5);
    ctx.lineTo(7, -1);
    ctx.lineTo(5, 5);
    ctx.lineTo(-2, 6);
    ctx.closePath();
    ctx.stroke();

    ctx.restore();

    // Spawn debris particles (more for charged)
    if (Math.random() < 0.15 + chargeLevel * 0.1) {
      particles.spawn('debris', x - dir * 8, y + (Math.random() - 0.5) * 8 * size, {
        vx: -dir * 1.5 + (Math.random() - 0.5),
        vy: -1 + Math.random() * 2,
      });
    }
  }
};

// ============================================================
// INTRO STORY SCREEN (shown on first new game)
// ============================================================
// Each page is an array of paragraphs (strings). Empty string = blank spacer line.
// Text is revealed character-by-character with a typewriter effect.
// All paragraphs are always in the DOM (invisible until revealed) to prevent layout shifts.
function IntroStoryScreen({ pages, onDone }) {
  const [pageIdx, setPageIdx] = useState(0);
  const [phase, setPhase] = useState('fadein'); // fadein → typing → waiting → fadeout
  const [opacity, setOpacity] = useState(0);
  // totalChars = total characters revealed so far across all paragraphs on current page
  const [totalChars, setTotalChars] = useState(0);
  const skipRef = useRef(false);
  const doneRef = useRef(false);

  const lines = pages[pageIdx];
  const isLastPage = pageIdx >= pages.length - 1;

  // Compute cumulative char counts per paragraph for the current page
  // cumLen[i] = total chars in paragraphs 0..i (excluding spacers which have 0 length)
  const cumLen = [];
  let runningTotal = 0;
  for (let i = 0; i < lines.length; i++) {
    runningTotal += lines[i].length;
    cumLen.push(runningTotal);
  }
  const pageTotal = runningTotal;

  useEffect(() => {
    if (phase === 'fadein') {
      let t = 0;
      const id = setInterval(() => {
        t += 0.025;
        if (t >= 1) { setOpacity(1); setPhase('typing'); clearInterval(id); }
        else setOpacity(t);
      }, 30);
      return () => clearInterval(id);
    }
    if (phase === 'typing') {
      skipRef.current = false;
      setTotalChars(0);
      let count = 0;
      const id = setInterval(() => {
        if (skipRef.current) {
          setTotalChars(pageTotal);
          setPhase('waiting');
          clearInterval(id);
          return;
        }
        count++;
        setTotalChars(count);
        if (count >= pageTotal) {
          setPhase('waiting');
          clearInterval(id);
        }
      }, 30);
      return () => clearInterval(id);
    }
    if (phase === 'fadeout') {
      let t = 1;
      const id = setInterval(() => {
        t -= 0.03;
        if (t <= 0) {
          setOpacity(0);
          clearInterval(id);
          if (isLastPage) {
            if (!doneRef.current) { doneRef.current = true; onDone(); }
          } else {
            setTotalChars(0);
            skipRef.current = false;
            setPageIdx(p => p + 1);
            setPhase('fadein');
          }
        }
        else setOpacity(t);
      }, 30);
      return () => clearInterval(id);
    }
  }, [phase, pageTotal, isLastPage, onDone]);

  const handleTap = useCallback(() => {
    if (phase === 'fadein') return;
    if (phase === 'typing') { skipRef.current = true; return; }
    if (phase === 'waiting') setPhase('fadeout');
  }, [phase]);

  return (
    <div
      onClick={handleTap}
      style={{
        opacity,
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        padding: '24px 24px 60px',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      <div style={{ maxWidth: '480px', width: '100%' }}>
        {lines.map((line, i) => {
          // How many chars have been "spent" before this paragraph
          const charsBefore = i > 0 ? cumLen[i - 1] : 0;
          const charsForThis = totalChars - charsBefore;

          if (line === '') {
            // Spacer — always present for stable layout, invisible until reached
            return <div key={`${pageIdx}-${i}`} style={{ height: '12px' }} />;
          }

          const revealed = Math.max(0, Math.min(line.length, charsForThis));
          const isTyping = revealed > 0 && revealed < line.length && phase === 'typing';
          const isQuote = line.startsWith('"') || line.startsWith('\u201C');
          const textColor = isQuote ? '#c8a050' : '#8a7a6a';

          return (
            <p
              key={`${pageIdx}-${i}`}
              style={{
                fontFamily: isQuote ? '"Cinzel", serif' : 'inherit',
                fontSize: '15px',
                lineHeight: '1.9',
                color: revealed > 0 ? textColor : 'transparent',
                fontStyle: isQuote ? 'italic' : 'normal',
                letterSpacing: '0.03em',
              }}
            >
              {/* Show revealed portion in color, rest invisible but present for layout */}
              <span>{line.slice(0, revealed)}</span>
              {isTyping && <span style={{ color: textColor, opacity: 0.5, animation: 'introBlink 1s step-end infinite' }}>|</span>}
              <span style={{ color: 'transparent' }}>{line.slice(revealed)}</span>
            </p>
          );
        })}
      </div>

      <p style={{
        position: 'absolute',
        bottom: '20px',
        fontSize: phase === 'waiting' ? '11px' : '10px',
        color: phase === 'waiting' ? '#5a4a3a' : '#3a3025',
        letterSpacing: phase === 'waiting' ? '0.15em' : '0.1em',
        animation: phase === 'waiting' ? 'introPulse 2s ease-in-out infinite' : 'none',
        opacity: (phase === 'waiting' || phase === 'typing') ? 1 : 0,
        transition: 'opacity 0.3s',
      }}>
        {phase === 'waiting' ? 'TAP TO CONTINUE' : 'TAP TO SKIP'}
      </p>

      <style>{`
        @keyframes introBlink { 0%, 50% { opacity: 0.6; } 51%, 100% { opacity: 0; } }
        @keyframes introPulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
      `}</style>
    </div>
  );
}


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
  const [visionsWordDiscovery, setVisionsWordDiscovery] = useState(null); // {words:[{vocab,relation}], fromVocab} — "you might also learn" moment
  const [visionsDrillIntro, setVisionsDrillIntro] = useState(null); // {mode, skill} — brief interstitial on drill type change
  const [visionsDrillIntroFading, setVisionsDrillIntroFading] = useState(false); // true during fade-out animation
  const [visionsSessionPlan, setVisionsSessionPlan] = useState(false); // true → show session plan roadmap overlay
  const [dailyStreak, setDailyStreak] = useState(() => loadDailyStreak().streak || 0);
  const streakTouchedRef = useRef(false); // prevent double-counting within one session
  const [visionsRecoveryCard, setVisionsRecoveryCard] = useState(null); // vocab obj when recovery interstitial is active
  const [visionsDueCount, setVisionsDueCount] = useState(0);   // # due-review cards in current session
  const [visionsNewCount, setVisionsNewCount] = useState(0);   // # new words in current session
  const [visionsNewWordIntro, setVisionsNewWordIntro] = useState(null); // vocab obj when new-word intro overlay is active
  const [visionsNewWordIntroFading, setVisionsNewWordIntroFading] = useState(false); // true during fade-out animation
  const [visionsChoices, setVisionsChoices] = useState([]); // [{text, isCorrect}] — MC options for recognition drill
  const [visionsChoiceResult, setVisionsChoiceResult] = useState(null); // null | {text, isCorrect} — tapped answer
  const [showModePicker, setShowModePicker] = useState(false); // home screen: inline mode picker under recommended card
  // newWordsPerDay: persisted in localStorage (3 | 5 | 10)
  const [newWordsPerDay, setNewWordsPerDay] = useState(() => {
    try { const v = parseInt(localStorage.getItem('hanzi_new_per_day') || '5', 10); return [3, 5, 10].includes(v) ? v : 5; } catch { return 5; }
  });
  const visionsAutoPlayRef = useRef(-1);
  const visionsCardStartRef = useRef(0);  // timestamp when current card was shown
  const visionsIntroShownRef = useRef(new Set()); // set of card indices that have already shown the new-word intro this session
  const ratingCountRef = useRef(0);
  const [visionsResponseMs, setVisionsResponseMs] = useState(null); // ms from card shown → flip (for speed indicator)
  const forgeExerciseStartRef = useRef(0);  // timestamp when current forge exercise was shown
  const [waveTransition, setWaveTransition] = useState(null);  // { wave: N } during wave transitions
  const [vocabSearch, setVocabSearch] = useState('');
  const [vocabHskFilter, setVocabHskFilter] = useState(0); // 0=All, 1/2/3=specific HSK level
  const [voiceHeld, setVoiceHeld] = useState(false);
  voiceHeldSetter = setVoiceHeld; // expose to module-level speech functions
  const [masterVolume, setMasterVolume] = useState(0.5);
  const [musicVolume, setMusicVolume] = useState(0.35); // music sub-mix (0–1)
  const [sfxVolume, setSfxVolume] = useState(1.0);      // sfx sub-mix: game sound effects (0–1)
  const [voiceVolume, setVoiceVolume] = useState(1.0);  // voice sub-mix: spoken Chinese audio/TTS (0–1)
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

  // Reset flip cards when entering skill select
  useEffect(() => { if (gameState === 'skillSelect') setFlippedCards([false, false, false, false]); }, [gameState]);

  // Listening mode auto-play — trigger once per card when conditions are met
  useEffect(() => {
    if (visionsMode === 'listening' && !visionsFlipped && !visionsDrillIntro && !visionsSessionPlan && !visionsNewWordIntro && visionsCards[visionsIndex] && visionsAutoPlayRef.current !== visionsIndex) {
      visionsAutoPlayRef.current = visionsIndex;
      const hanziToSpeak = visionsCards[visionsIndex].hanzi;
      setTimeout(() => { if (gameState === 'visions') speakChinese(hanziToSpeak); }, 400);
    }
  }, [visionsIndex, visionsMode, visionsFlipped, visionsDrillIntro, visionsSessionPlan, visionsNewWordIntro, visionsCards[visionsIndex]?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Recognition drill: generate 4 multiple-choice options whenever the card changes
  useEffect(() => {
    if (visionsMode !== 'recognition') { setVisionsChoices([]); setVisionsChoiceResult(null); return; }
    const vocab = visionsCards[visionsIndex];
    if (!vocab?.english) { setVisionsChoices([]); return; }
    const correctText = vocab.english.split(/[,;]/)[0].trim();
    const usedTexts = new Set([correctText.toLowerCase()]);
    const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    // Prefer same-POS distractors; fall back to any other POS
    const samePOS = ALL_VOCAB.filter(v => v.id !== vocab.id && v.hanzi !== vocab.hanzi && v.english && v.type === vocab.type);
    const otherPOS = ALL_VOCAB.filter(v => v.id !== vocab.id && v.hanzi !== vocab.hanzi && v.english && v.type !== vocab.type);
    const pool = [...shuffle(samePOS), ...shuffle(otherPOS)];
    const distractors = [];
    for (const v of pool) {
      if (distractors.length >= 3) break;
      const text = v.english.split(/[,;]/)[0].trim();
      if (text && !usedTexts.has(text.toLowerCase())) { usedTexts.add(text.toLowerCase()); distractors.push({ text, isCorrect: false }); }
    }
    setVisionsChoices(shuffle([{ text: correctText, isCorrect: true }, ...distractors]));
    setVisionsChoiceResult(null);
  }, [visionsIndex, visionsMode]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // Update daily streak once per session when all visions cards are done
  useEffect(() => {
    const done = visionsResults.length >= visionsCards.length && visionsCards.length > 0;
    if (done && !streakTouchedRef.current) {
      streakTouchedRef.current = true;
      const newStreak = touchDailyStreak();
      setDailyStreak(newStreak);
    }
    if (!done) streakTouchedRef.current = false;
  }, [visionsResults.length, visionsCards.length]);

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

  // Sync volume
  useEffect(() => { musicEngine.setVolume(masterVolume); }, [masterVolume]);
  useEffect(() => { musicEngine.setMusicVolume(musicVolume); }, [musicVolume]);
  useEffect(() => { musicEngine.setSfxVolume(sfxVolume); }, [sfxVolume]);
  useEffect(() => { _speechVolScale = voiceVolume; }, [voiceVolume]);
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
    if (card._drillType && ['grammar', 'radicalQuiz', 'phonetics'].includes(card._drillType)) return;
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
    window.addEventListener('resize', recalcDimensions);
    document.addEventListener('fullscreenchange', recalcDimensions);
    document.addEventListener('webkitfullscreenchange', recalcDimensions);
    return () => {
      window.removeEventListener('resize', recalcDimensions);
      document.removeEventListener('fullscreenchange', recalcDimensions);
      document.removeEventListener('webkitfullscreenchange', recalcDimensions);
    };
  }, []);

  // Touch control handlers for mobile
  const handleTouchStart = useCallback((action) => {
    if (!musicEngine.initialized) musicEngine.init();
    const s = sRef.current;
    if (!s || s.stageComplete) return;

    // Dismiss stage intro on any touch
    if (s.stageIntro) { s.stageIntro = false; s.stageIntroFade = 30; /* continue rather than returning; treat this touch normally */ }

    if (action === 'left') touchRef.current.left = true;
    if (action === 'right') touchRef.current.right = true;
    if (action === 'jump' && !s.masterEncounter) {
      touchRef.current.jump = true;
      // Trigger jump logic
      if (s.grounded) {
        s.pvy = -11;
        s.grounded = false;
        playSound('jump');
      } else if (s.canDoubleJump) {
        s.pvy = -9;
        s.canDoubleJump = false;
        s.isDoubleJumping = true;
        playSound('jump');
        for (let i = 0; i < 6; i++) {
          particles.spawn('dust', s.px + s.pw / 2, s.py + s.ph, {
            vx: (Math.random() - 0.5) * 3,
            vy: Math.random() * 2,
          });
        }
      }
    }
    if (action.startsWith('skill')) {
      const idx = parseInt(action.replace('skill', ''));
      // During master encounter: skill press = answer, not projectile
      if (s.masterEncounter && s.masterEncounter.phase === 'testing') {
        s.masterSkillPressed = idx;
        return;
      }
      if (s.skills[idx] && s.skills[idx].cooldown <= 0 && s.chargingSkill === null) {
        // Start charging — projectile fires on touch end
        s.chargingSkill = idx;
        s.chargeStart = Date.now();
        s.chargeLevel = 0;
        setChargingSkillIdx(idx);
      }
    }
  }, []);

  const handleTouchEnd = useCallback((action) => {
    if (action === 'left') touchRef.current.left = false;
    if (action === 'right') touchRef.current.right = false;
    if (action === 'jump') touchRef.current.jump = false;
    // Release charged skill on touch end
    if (action.startsWith('skill')) {
      const s = sRef.current;
      if (!s) return;
      // During master encounter: don't fire projectile
      if (s.masterEncounter) return;
      const idx = parseInt(action.replace('skill', ''));
      if (s.chargingSkill === idx && s.skills[idx]) {
        const skill = s.skills[idx];
        const chargeTime = Date.now() - s.chargeStart;
        let chargeLevel = 1, size = 1, damage = 2, speed = 8;
        if (chargeTime > 600) { chargeLevel = 3; size = 2.0; damage = 6; speed = 10; }
        else if (chargeTime > 200) { chargeLevel = 2; size = 1.4; damage = 4; speed = 9; }
        const newProjs = spawnElementSkill(s, skill, idx, chargeLevel, size, damage, speed, _handleEnemyKillRef);
        newProjs.forEach(p => s.skillProjectiles.push(p));
        const baseCd = s.skills[idx].baseCooldown || SKILL_COOLDOWN;
        s.skills[idx].cooldown = baseCd + (chargeLevel - 1) * 10;
        playSound(`skill_${skill.element.id}`);
        s.chargingSkill = null;
        s.chargeStart = 0;
        s.attackTimer = 15;
        setChargingSkillIdx(null);
      }
    }
  }, []);

  // ============================================================
  // INIT STATE
  // ============================================================
  const initState = useCallback((skills, waveNum) => {
    const effectiveStage = isEndless ? (waveNum || 1) + 2 : stageNum; // Endless starts at difficulty ~3
    const stage = generateStage(effectiveStage);
    stageDataRef.current = stage;

    // In endless mode: no scrolls, pure combat review
    let scrolls = [];
    if (!isEndless) {
      const stageHanzi = selectStageHanzi(ALL_VOCAB, srsMap, stageNum, stage.scrollsPerStage, hskLevels);
      preloadStageAudio(stageHanzi);
      const scrollCount = Math.min(stage.scrollPositions.length, stageHanzi.length);
      scrolls = stage.scrollPositions.slice(0, scrollCount).map((pos, i) => {
        const vocab = stageHanzi[i];
        return {
          x: pos.x, y: pos.py,
          id: vocab.id, hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english,
          collected: false, isReview: false,
        };
      });
    }

    // Assign shields: endless = always, normal = stage > 1
    stage.enemies.forEach(e => {
      if (isEndless || stageNum > 1) {
        const skillIdx = Math.floor(Math.random() * 4);
        e.shieldSkillIdx = skillIdx;
        e.shieldVocab = skills[skillIdx].vocab;
        e.shieldElement = skills[skillIdx].element;
        e.shieldActive = true;
        e.shieldCooldown = 0;
      } else {
        e.shieldActive = false;
      }

      // Nemesis: shield word is one the learner has actively struggled with in Visions.
      // Criteria: recognition ease < 2.0 after ≥ 3 reviews, OR confused with another word ≥ 2 times.
      // Nemesis enemies show a red aura and award a bonus when defeated.
      e.isNemesis = false;
      if (e.shieldVocab && srsMap) {
        const entry = srsMap[e.shieldVocab.id];
        if (entry) {
          const rec = entry.recognition;
          const hasLowEase = rec && rec.repetitions >= 3 && rec.easeFactor < 2.0;
          const hasConfusion = entry.confusedWith &&
            Object.values(entry.confusedWith).some(count => count >= 2);
          e.isNemesis = !!(hasLowEase || hasConfusion);
        }
      }
    });

    // Assign skills to environmental hazards
    if (stage.hazards) {
      stage.hazards.forEach(h => {
        const skillIdx = Math.floor(Math.random() * 4);
        h.skillIdx = skillIdx;
        h.vocab = skills[skillIdx].vocab;
        h.element = skills[skillIdx].element;
      });
    }

    // Calculate mastery-based cooldowns for each skill
    const skillsWithMastery = skills.map(sk => {
      const entry = srsMap[sk.vocab.id];
      const masteryStars = getDisplayMastery(entry);
      const recCard = getSkillCard(entry, 'recognition');
      const reps = recCard.repetitions || 0;
      const baseCooldown = 90;
      const masteryBonus = Math.min(50, reps * 10);
      return {
        ...sk,
        cooldown: 0,
        masteryStars,
        baseCooldown: baseCooldown - masteryBonus,
      };
    });

    sRef.current = {
      px: 60, py: getGroundY(60, stage.heightmap) - 44, pvx: 0, pvy: 0, pw: 28, ph: 44,
      facing: 1, grounded: false,
      canDoubleJump: true,
      camX: 0, hp: 5, maxHP: 5, iframes: 0,
      scrolls, enemies: stage.enemies, hazards: stage.hazards || [], skillProjectiles: [],
      collected: [], passed: new Set(), frame: 0, stageComplete: false, pendingVocab: [],
      stageW: stage.stageW,
      heightmap: stage.heightmap,
      skills: skillsWithMastery,
      chargingSkill: null, chargeStart: 0, chargeLevel: 0,
      combo: 0, maxCombo: 0, comboTimer: 0,
      wrongPenaltyCooldown: 0,
      voiceFeedback: null,
      // Animation
      animState: 'idle', animFrame: 0, attackTimer: 0,
      // Enemy projectiles
      enemyProjectiles: [],
      // Endless mode tracking
      isEndless,
      isReverseStage: !isEndless && stageNum >= 8 && stageNum % 4 === 0,
      endlessWave: waveNum || 1,
      enemiesKilled: 0,
      totalEnemyCount: stage.enemies.length, // original spawn count (doesn't shrink as enemies die)
      isLongStage: stage.isLongStage || false,
      isDoubleJumping: false,
      // Chinese Master encounter
      masterEncounter: null, masterEncounterTriggered: false, masterSkillPressed: null,
      // Theme index for music
      themeIdx: stage.themeIdx,
      // Dynamic weather events (atmospheric intensity surges)
      weatherEvent: null, weatherNextAt: 600 + Math.floor(Math.random() * 600), // first event at 10-20s
      // Stage intro card (cinematic 2s overlay)
      stageIntro: true, stageIntroFade: 0, // tap-to-start flag + fade-out counter
      // Slow-motion & cinematic systems
      slowMo: 1.0, slowMoTimer: 0, _slowAccum: 0,
      // Death sequence
      deathSequence: false, deathFrame: 0,
      // Victory sequence
      victoryTimer: -1,
    };
    // Reset touch/joystick state so stale input from the previous stage doesn't carry over
    touchRef.current = { left: false, right: false, jump: false, skills: [false, false, false, false] };
    joystickRef.current = { active: false, startX: 0, startY: 0, currentX: 0, currentY: 0, jumpTriggered: false };
    setPlayerHP(5);
    setScrollBanners([]);
    setDialogueCapture(null);
    camera.reset();
    // Track stats: increment games played
    setGameStats(prev => ({ ...prev, gamesPlayed: (prev.gamesPlayed || 0) + 1 }));
    playTimeRef.current.lastTick = Date.now();
    // Start from black and fade in for smooth transition
    screenFade.alpha = 1;
    screenFade.targetAlpha = 0;
    screenFade.speed = 0.04;
    screenFade.color = '#000';
    screenFade.callback = null;
    // Tutorial hints for early stages
    setTutorialHint(null); // clear any lingering hint
    if (stageNum === 1 && !tutorialShown.current.controls) {
      tutorialShown.current.controls = true;
      const hint = isMobile
        ? 'Swipe left/right to move \u2022 Swipe up to jump \u2022 Collect scrolls to learn new words'
        : 'Arrow keys to move \u2022 Space to jump \u2022 Collect scrolls to learn new words';
      setTimeout(() => setTutorialHint(hint), 2000);
      setTimeout(() => setTutorialHint(null), 9000);
    }
    if (stageNum === 2 && !tutorialShown.current.shields) {
      tutorialShown.current.shields = true;
      const hint = isMobile
        ? 'Enemies have shields! Tap the matching skill, or hold 🎤 and say the word in Chinese to shatter it'
        : 'Enemies have shields! Press the matching skill, or hold 🎤 and say the word in Chinese to shatter it';
      setTimeout(() => setTutorialHint(hint), 2500);
      setTimeout(() => setTutorialHint(null), 10000);
    }
    if (stageNum === 3 && !tutorialShown.current.battleCries) {
      tutorialShown.current.battleCries = true;
      setTimeout(() => setTutorialHint('Enemies shout phrases in battle! Read what they say, then defeat them — their last phrase is saved to your collection.'), 3000);
      setTimeout(() => setTutorialHint(null), 10000);
    }
  }, [stageNum, srsMap, isEndless, hskLevels]);

  // ============================================================
  // KEYBOARD INPUT
  // ============================================================
  useEffect(() => {
    const kd = (e) => {
      if (!musicEngine.initialized) musicEngine.init();
      keysRef.current[e.code] = true;
      const s = sRef.current;
      if (!s || s.stageComplete) return;

      // Dismiss stage intro on any key press
      if (s.stageIntro) { s.stageIntro = false; s.stageIntroFade = 30; return; }

      // Skill charging START (keys 1-4)
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code)) {
        const idx = parseInt(e.code.replace('Digit', '')) - 1;
        // During master encounter: skill key = answer
        if (s.masterEncounter && s.masterEncounter.phase === 'testing') {
          s.masterSkillPressed = idx;
          return;
        }
        if (s.skills[idx] && s.skills[idx].cooldown <= 0 && s.chargingSkill === null) {
          s.chargingSkill = idx;
          s.chargeStart = Date.now();
          s.chargeLevel = 0;
          setChargingSkillIdx(idx);
        }
      }

      // Voice push-to-talk (V key) — hold to speak
      if (e.code === 'KeyV' && !e.repeat) {
        startVoiceRecognition();
        playSound('scroll_collect');
      }
    };
    const ku = (e) => {
      keysRef.current[e.code] = false;
      // Voice push-to-talk release
      if (e.code === 'KeyV') {
        stopVoiceRecognition();
      }
      const s = sRef.current;

      // Skill RELEASE - fire the charged projectile (skip during master encounter)
      if (['Digit1', 'Digit2', 'Digit3', 'Digit4'].includes(e.code) && s && !s.stageComplete && !s.masterEncounter) {
        const idx = parseInt(e.code.replace('Digit', '')) - 1;
        if (s.chargingSkill === idx && s.skills[idx]) {
          const skill = s.skills[idx];
          const chargeTime = Date.now() - s.chargeStart;

          // Charge levels: 0-200ms = level 1, 200-600ms = level 2, 600ms+ = level 3
          let chargeLevel = 1;
          let size = 1;
          let damage = 2;
          let speed = 8;

          if (chargeTime > 600) {
            chargeLevel = 3;
            size = 2.0;
            damage = 6;
            speed = 10;
          } else if (chargeTime > 200) {
            chargeLevel = 2;
            size = 1.4;
            damage = 4;
            speed = 9;
          }

          const newProjs = spawnElementSkill(s, skill, idx, chargeLevel, size, damage, speed, _handleEnemyKillRef);
          newProjs.forEach(p => s.skillProjectiles.push(p));
          // Mastery-based cooldown: mastered skills recover faster
          const baseCd = s.skills[idx].baseCooldown || SKILL_COOLDOWN;
          s.skills[idx].cooldown = baseCd + (chargeLevel - 1) * 10;  // Higher charge = longer cooldown
          playSound(`skill_${skill.element.id}`);
          s.chargingSkill = null;
          s.chargeStart = 0;
          s.attackTimer = 15;
          setChargingSkillIdx(null);
        }
      }
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => { window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
  }, []);

  // ============================================================
  // ENEMY KILL HANDLER
  // ============================================================
  const handleEnemyKill = (e) => {
    if (sRef.current) sRef.current.enemiesKilled = (sRef.current.enemiesKilled || 0) + 1;
    const s = sRef.current;

    // Nemesis bonus: track defeats and queue a brief canvas flash
    if (e.isNemesis && s) {
      s.nemesisKills = (s.nemesisKills || 0) + 1;
      s.nemesisFlash = { timer: 110, word: e.shieldVocab?.hanzi || '' };
    }

    // Camera zoom + slow-mo on kill
    const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    // Bigger zoom if this might be the last enemy (stage clear)
    const remainingAlive = s ? s.enemies.filter(en => en !== e && en.hp > 0 && !en.dying).length : 1;
    if (remainingAlive === 0) {
      camera.focusOn(cx, cy, 1.15, 60, 0.06);
      if (s && _slowMoEnabled) { s.slowMo = 0.3; s.slowMoTimer = 30; }
    } else {
      camera.focusOn(cx, cy, 1.08, 20, 0.08);
      if (s && _slowMoEnabled) { s.slowMo = 0.5; s.slowMoTimer = 15; }
    }

    if (e.dlg && e.type !== 5 && !(s && s.masterEncounter)) {
      // Persist encountered dialogue for Battle Cries collection
      // Check newness BEFORE updating the collection so the popup label is accurate
      setEncounteredDialogues(prev => {
        const alreadyKnown = prev.some(d => d.hanzi === e.dlg.hanzi);
        setDialogueCapture({
          hanzi: e.dlg.hanzi, pinyin: e.dlg.pinyin, english: e.dlg.english,
          key: Date.now(), isNew: !alreadyKnown,
        });
        if (alreadyKnown) return prev;
        const next = [...prev, { hanzi: e.dlg.hanzi, pinyin: e.dlg.pinyin, english: e.dlg.english }];
        // Update localStorage so saveGame preserves it
        try {
          const raw = localStorage.getItem(SAVE_KEY);
          if (raw) {
            const save = JSON.parse(raw);
            save.encounteredDialogues = next;
            localStorage.setItem(SAVE_KEY, JSON.stringify(save));
          }
        } catch (_) {}
        return next;
      });
    }
  };
  _handleEnemyKillRef = handleEnemyKill;

  // ============================================================
  // APPLY ELEMENTAL STATUS EFFECT
  // ============================================================
  const applyStatusEffect = (e, elementId) => {
    switch (elementId) {
      case 'fire':
        e.burning = STATUS_EFFECTS.burning.duration;
        e.burnTick = STATUS_EFFECTS.burning.tickInterval;
        break;
      case 'ice':
        e.frozen = STATUS_EFFECTS.frozen.duration;
        break;
      case 'lightning':
        e.electrified = STATUS_EFFECTS.electrified.duration;
        e.ticTick = STATUS_EFFECTS.electrified.ticInterval;
        e.ticOffset = { x: 0, y: 0 };  // For random twitches
        break;
      case 'stone':
        e.stunned = STATUS_EFFECTS.stunned.duration;
        break;
    }
  };

  // Desktop canvas ResizeObserver — keeps canvas pixel buffer in sync with actual rendered wrapper size
  useEffect(() => {
    if (isMobile || gameState !== 'playing') return;
    const wrapper = canvasWrapperRef.current;
    if (!wrapper) return;
    const dpr = window.devicePixelRatio || 1;
    const sync = () => {
      const w = wrapper.offsetWidth;
      const h = wrapper.offsetHeight;
      if (!w || !h) return;
      const newDs = w / BASE_W;
      desktopScaleRef.current = newDs;
      const canvas = canvasRef.current;
      if (canvas) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        const ctx = canvasCtxRef.current;
        if (ctx) ctx.setTransform(dpr * newDs, 0, 0, dpr * newDs, 0, 0);
      }
    };
    sync();
    const obs = new ResizeObserver(sync);
    obs.observe(wrapper);
    return () => obs.disconnect();
  }, [gameState, isMobile]); // eslint-disable-line react-hooks/exhaustive-deps

  // ============================================================
  // GAME LOOP
  // ============================================================
  useEffect(() => {
    if (gameState !== 'playing') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const ctx = canvas.getContext('2d');
    canvasCtxRef.current = ctx; // stored so ResizeObserver can re-apply setTransform on window resize
    // Initial DPI setup — desktop uses extra scale for crisp rendering at larger CSS size
    const ds = isMobileRef.current ? 1 : desktopScaleRef.current;
    canvas.width = W * dpr * ds;
    canvas.height = H * dpr * ds;
    ctx.setTransform(dpr * ds, 0, 0, dpr * ds, 0, 0);
    let _prevW = W;
    if (!stageDataRef.current) return;

    // Abort flag — prevents stale loops from running after cleanup
    let aborted = false;

    // 60fps cap — prevents game running 2-3× fast on high-refresh desktop monitors
    // Mobile is typically 60Hz already so this is effectively a no-op there
    let _lastFrameTime = 0;
    const FRAME_MIN_MS = 1000 / 62; // ~16.1ms — slightly generous to avoid skipping 60Hz frames

    // Helper: schedule next frame only if loop hasn't been torn down
    const scheduleNext = () => { if (!aborted) rafRef.current = requestAnimationFrame(loop); };

    const loop = (timestamp) => {
      if (aborted) return;
      // Skip frame if called too soon (high-refresh monitor)
      if (timestamp - _lastFrameTime < FRAME_MIN_MS) { scheduleNext(); return; }
      _lastFrameTime = timestamp;

      const s = sRef.current;
      if (!s || gameStateRef.current !== 'playing') { scheduleNext(); return; }
      // Read stage from ref each frame so endless wave transitions pick up new stages
      const stage = stageDataRef.current;
      if (!stage) { scheduleNext(); return; }
      try {
      // Re-sync canvas if W changed (fullscreen toggle / resize)
      if (W !== _prevW) {
        const ds2 = isMobileRef.current ? 1 : desktopScaleRef.current;
        canvas.width = W * dpr * ds2;
        canvas.height = H * dpr * ds2;
        ctx.setTransform(dpr * ds2, 0, 0, dpr * ds2, 0, 0);
        _prevW = W;
      }

      // === SLOW-MO + HITSTOP ===
      // Slow-mo timer ramp-back
      if (s.slowMoTimer > 0) {
        s.slowMoTimer--;
        if (s.slowMoTimer <= 0) s.slowMo = 1.0;
      } else if (s.slowMo < 0.99) {
        s.slowMo += (1.0 - s.slowMo) * 0.05;
        if (s.slowMo > 0.99) s.slowMo = 1.0;
      }

      // Slow-mo accumulator — skip logic frames when slowed
      s._slowAccum = (s._slowAccum || 0) + (s.slowMo || 1);
      const shouldUpdateLogic = s._slowAccum >= 1;
      if (shouldUpdateLogic) s._slowAccum -= 1;

      // Hitstop: freeze game logic but still render
      const inHitstop = hitstop.update();
      if (!inHitstop && shouldUpdateLogic) {
        s.frame++;
      }

      // Death sequence frame always advances (real-time, not slowed)
      if (s.deathSequence) s.deathFrame++;

      // Update player position ref for shield rendering (faces player)
      _playerPosRef = { x: s.px + s.pw / 2, y: s.py + s.ph / 2 };

      const k = keysRef.current;
      const touch = touchRef.current;

      // Stage intro card countdown
      // stageIntro is now tap-to-dismiss (no countdown)

      if (!s.stageComplete && !inHitstop) {
        // Freeze player during Chinese Master encounter or stage intro
        if (s.masterEncounter) {
          s.pvx = 0;
        } else if (s.stageIntro) {
          s.pvx = 0; s.pvy = 0;
        } else {
        // Movement (keyboard + touch)
        const left = k.ArrowLeft || k.KeyA || touch.left;
        const right = k.ArrowRight || k.KeyD || touch.right;
        if (left) { s.pvx = -3.2; s.facing = -1; }
        else if (right) { s.pvx = 3.2; s.facing = 1; }
        else s.pvx = 0;

        // === DOUBLE JUMP MECHANIC ===
        const jumpK = k.ArrowUp || k.KeyW;
        const jumpPressed = jumpK && !s.jumpHeld;  // Only trigger on key press, not hold
        s.jumpHeld = jumpK;

        if (jumpPressed) {
          if (s.grounded) {
            // First jump from ground
            s.pvy = -10;
            s.grounded = false;
            s.canDoubleJump = true;  // Enable double jump after first jump
            playSound('jump');
          } else if (s.canDoubleJump) {
            // Double jump in mid-air
            s.pvy = -9;  // Slightly weaker than first jump
            s.canDoubleJump = false;
            s.isDoubleJumping = true;
            playSound('jump');
            // Visual feedback: small puff particles
            for (let i = 0; i < 6; i++) {
              particles.spawn('dust', s.px + s.pw / 2, s.py + s.ph, {
                vx: (Math.random() - 0.5) * 3,
                vy: Math.random() * 2,
              });
            }
          }
        }
        } // end else (not masterEncounter) — movement freeze

        // Update moving platforms
        for (const p of stage.platforms) {
          if (p.moving) {
            p.x = p.originX + Math.sin(s.frame * p.moveSpeed + p.movePhase) * p.amplitude;
          }
          // Crumble platform timer
          if (p.crumble && p.crumbleTimer >= 0) {
            p.crumbleTimer++;
            p.shakeOffset = p.crumbleTimer < 45 ? (Math.random() - 0.5) * 3 : 0;
            if (p.crumbleTimer > 50) {
              p.fallen = true;  // Mark as fallen — skip in collision & draw
              p.y = 9999;
            }
          }
        }

        const wasGrounded = s.grounded;
        const wasOnPlatform = s.onPlatform;
        const prevFeetY = s.py + s.ph;  // Player feet BEFORE movement
        s.pvy += 0.5; s.px += s.pvx; s.py += s.pvy; s.grounded = false; s.onPlatform = false;

        // If player was walking on terrain (not platform, not jumping), snap to terrain surface
        if (wasGrounded && !wasOnPlatform && s.pvy >= 0 && s.pvy <= 1.5) {
          const walkGroundY = getGroundY(s.px + s.pw / 2, s.heightmap);
          s.py = walkGroundY - s.ph; s.pvy = 0; s.grounded = true; s.canDoubleJump = true; s.isDoubleJumping = false;
        }

        for (const p of stage.platforms) {
          if (p.fallen || p.type === 'ground') continue; // Skip legacy ground platform — terrain uses heightmap
          // Horizontal overlap check (shared by all platform types)
          if (s.px + s.pw <= p.x || s.px >= p.x + p.w) continue;
          const feetY = s.py + s.ph;
          // All platforms: land from above only (player can jump through from below)
          if (s.pvy >= 0 && prevFeetY <= p.y + 6 && feetY >= p.y) {
            s.py = p.y - s.ph; s.pvy = 0; s.grounded = true; s.onPlatform = true;
            s.canDoubleJump = true; s.isDoubleJumping = false;
            // Trigger crumble on landing
            if (p.crumble && p.crumbleTimer < 0) p.crumbleTimer = 0;
          }
        }
        // Moving platform carry — apply AFTER collision resolution
        if (s.grounded) {
          for (const p of stage.platforms) {
            if (!p.moving || p.fallen) continue;
            if (s.px + s.pw > p.x && s.px < p.x + p.w && Math.abs((s.py + s.ph) - p.y) < 3) {
              const prevX = p.originX + Math.sin((s.frame - 1) * p.moveSpeed + p.movePhase) * p.amplitude;
              const currX = p.originX + Math.sin(s.frame * p.moveSpeed + p.movePhase) * p.amplitude;
              s.px += currX - prevX;
            }
          }
        }
        // Ground collision for falling player (landing from jump/air)
        const _playerGroundY = getGroundY(s.px + s.pw / 2, s.heightmap);
        if (!s.onPlatform && !s.grounded && s.py + s.ph >= _playerGroundY && s.pvy >= 0) {
          s.py = _playerGroundY - s.ph; s.pvy = 0; s.grounded = true; s.canDoubleJump = true; s.isDoubleJumping = false;
        }
        if (s.px < 0) s.px = 0;
        if (s.px > s.stageW - s.pw) s.px = s.stageW - s.pw;
        if (s.py > H + 50) { s.px = 60; s.py = getGroundY(60, s.heightmap) - s.ph; s.pvy = 0; s.hp--; setPlayerHP(s.hp); playSound('damage'); }

        if (s.iframes > 0) s.iframes--;
        if (s.attackTimer > 0) s.attackTimer--;

        // Animation state machine
        let newAnim = 'idle';
        if (s.masterEncounter) newAnim = 'idle'; // freeze pose during last stand
        else if (s.iframes > 0 && s.iframes > 45) newAnim = 'hurt';
        else if (s.attackTimer > 0) newAnim = 'attack';
        else if (!s.grounded && s.pvy < -1) {
          if (s.isDoubleJumping) newAnim = 'double_jump';
          else if (s.pvx * s.facing < -1) newAnim = 'jump_backward';
          else if (Math.abs(s.pvx) > 1) newAnim = 'jump_forward';
          else newAnim = 'jump';
        }
        else if (!s.grounded && s.pvy > 1) newAnim = 'fall';
        else if (Math.abs(s.pvx) > 0.5 && s.grounded) newAnim = 'run';
        if (newAnim !== s.animState) { s.animState = newAnim; s.animFrame = 0; }
        s.animFrame++;

        // Skill cooldowns
        s.skills.forEach(sk => { if (sk.cooldown > 0) sk.cooldown--; });

        // Wrong skill penalty cooldown
        if (s.wrongPenaltyCooldown > 0) s.wrongPenaltyCooldown--;

        // === LAST STAND — knowledge test at 1HP, once per game ===
        if (!masterUsedThisGame.current && !s.masterEncounter && !s.stageComplete && !s.deathSequence
            && s.hp === 1 && s.iframes === 0) {
          masterUsedThisGame.current = true;
          setScrollBanners([]);
          setDialogueCapture(null);
          if (dialogueTimeoutRef.current) { clearTimeout(dialogueTimeoutRef.current); dialogueTimeoutRef.current = null; }
          s.slowMo = 0.1; s.slowMoTimer = 60;
          screenShake.add(8, 15);
          playSound('damage');
          s.masterEncounter = {
            phase: 'intro', timer: 0,
            currentIdx: 0, questionTimer: 0, results: [],
            success: null,
          };
        }

        // === LAST STAND — phase processing ===
        if (s.masterEncounter) {
          const ls = s.masterEncounter;
          ls.timer++;
          s.pvx = 0; s.pvy = 0; // freeze player

          if (ls.phase === 'intro') {
            if (ls.timer >= LAST_STAND.INTRO_FRAMES) {
              ls.phase = 'testing'; ls.timer = 0;
              ls.currentIdx = 0;
              ls.questionTimer = LAST_STAND.QUIZ_TIME;
            }
          } else if (ls.phase === 'testing') {
            ls.questionTimer--;

            // Check skill button press
            if (s.masterSkillPressed != null) {
              const pressed = s.masterSkillPressed;
              s.masterSkillPressed = null;
              const correct = pressed === ls.currentIdx;
              ls.results.push(correct);
              if (correct) {
                playSound('shield_break');
                for (let i = 0; i < 8; i++) {
                  particles.spawn('spark', s.px + s.pw / 2, s.py - 30, {
                    vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 3,
                    color: '#FFD700', life: 30, size: 2,
                  });
                }
              } else {
                playSound('damage');
                screenShake.add(3, 6);
              }
              ls.currentIdx++;
              if (ls.currentIdx >= 4) {
                const correctCount = ls.results.filter(Boolean).length;
                ls.success = correctCount >= LAST_STAND.MIN_CORRECT;
                ls.phase = 'result'; ls.timer = 0;
                if (ls.success) { playSound('victory'); screenShake.add(5, 8); }
                else playSound('gameover');
              } else {
                ls.questionTimer = LAST_STAND.QUIZ_TIME;
              }
            }

            // Voice input check
            if (ls.phase === 'testing' && lastRecognizedWord) {
              const spoken = lastRecognizedWord;
              const alts = [...(lastRecognizedAlternatives || [])];
              lastRecognizedWord = null; lastRecognizedAlternatives = [];
              const target = s.skills[ls.currentIdx]?.vocab?.hanzi;
              const targetPinyin = s.skills[ls.currentIdx]?.vocab?.pinyin;
              const isMatch = target && (
                spoken === target || alts.includes(target) ||
                (targetPinyin && spoken.toLowerCase() === targetPinyin.toLowerCase().replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, c => 'aeiou'['āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ'.indexOf(c) >> 2])) ||
                (typeof matchesVoiceInput === 'function' && matchesVoiceInput([spoken, ...alts], target))
              );
              if (isMatch) {
                ls.results.push(true);
                playSound('shield_break');
                for (let i = 0; i < 8; i++) {
                  particles.spawn('spark', s.px + s.pw / 2, s.py - 30, {
                    vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 3,
                    color: '#FFD700', life: 30, size: 2,
                  });
                }
                ls.currentIdx++;
                if (ls.currentIdx >= 4) {
                  const correctCount = ls.results.filter(Boolean).length;
                  ls.success = correctCount >= LAST_STAND.MIN_CORRECT;
                  ls.phase = 'result'; ls.timer = 0;
                  if (ls.success) { playSound('victory'); screenShake.add(5, 8); }
                  else playSound('gameover');
                } else {
                  ls.questionTimer = LAST_STAND.QUIZ_TIME;
                }
              }
            }

            // Timeout — count as wrong
            if (ls.phase === 'testing' && ls.questionTimer <= 0) {
              ls.results.push(false);
              playSound('damage');
              ls.currentIdx++;
              if (ls.currentIdx >= 4) {
                const correctCount = ls.results.filter(Boolean).length;
                ls.success = correctCount >= LAST_STAND.MIN_CORRECT;
                ls.phase = 'result'; ls.timer = 0;
                if (ls.success) playSound('victory');
                else playSound('gameover');
              } else {
                ls.questionTimer = LAST_STAND.QUIZ_TIME;
              }
            }
          } else if (ls.phase === 'result') {
            // Healing particles on success
            if (ls.success && ls.timer % 4 === 0 && ls.timer < 40) {
              particles.spawn('spark', s.px + s.pw / 2, s.py + s.ph * 0.3, {
                vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 2,
                color: '#ff6666', life: 30, size: 2,
              });
            }
            if (ls.timer === 1 && ls.success) {
              s.hp = Math.min(s.maxHP, s.hp + LAST_STAND.HEAL_AMOUNT);
              setPlayerHP(s.hp);
              playSound('heal');
            }
            if (ls.timer >= LAST_STAND.RESULT_FRAMES) {
              s.masterEncounter = null;
              s.iframes = 90; // brief invincibility after last stand
            }
          }
        }

        // Game over — cinematic death sequence
        if (s.hp <= 0 && !s.stageComplete && !s.masterEncounter) {
          playSound('gameover');
          s.stageComplete = true;
          s.deathSequence = true;
          s.deathFrame = 0;
          s.slowMo = 0.25;
          s.slowMoTimer = 999; // Don't auto-ramp back during death
          camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.3, 150, 0.025);
          screenShake.add(12, 20);
        }

        // ===== SCROLL COLLECTION (passive learning) =====
        s.scrolls.forEach((sc, i) => {
          // Dynamic collision based on scroll width (wider for longer hanzi)
          const scrollW = Math.max(40, 24 + (sc.hanzi?.length || 1) * 18);
          const scrollCenterX = sc.x + scrollW / 2;
          const scrollCenterY = sc.y + 19;  // Half of scrollH (38/2)
          if (!sc.collected && Math.abs(s.px + s.pw / 2 - scrollCenterX) < scrollW / 2 + 12 && Math.abs(s.py + s.ph / 2 - scrollCenterY) < 28) {
            playSound('collect');
            speakChinese(sc.hanzi);  // Pronounce the word!
            s.scrolls[i] = { ...sc, collected: true };
            s.collected.push(sc);

            // Buffer collected word — SRS only updates on stage completion
            s.pendingVocab = s.pendingVocab || [];
            if (!s.pendingVocab.some(v => v.id === sc.id)) {
              s.pendingVocab.push(sc);
            }

            // Show banner — persists until replaced by next scroll pickup or stage end (suppress during master)
            if (!s.masterEncounter) {
              setScrollBanners([{ ...sc, isNew: !sc.isReview, id: Date.now() }]);
            }

            // ── Wave 1: Passive radical intro ──────────────────────────────────
            // For brand-new words only: if the character contains a radical the
            // player hasn't seen this session, briefly show a component card.
            if (!sc.isReview) {
              const radKeys = getRadicalsForChar(sc.hanzi);
              const unseenKey = radKeys.find(k => !seenRadicalsRef.current.has(k));
              if (unseenKey) {
                seenRadicalsRef.current.add(unseenKey);
                const def = RADICAL_DEFS[unseenKey];
                // Prefer chars the player has already encountered (in srsMap); otherwise any example
                const knownExamples = def.chars.filter(ch => ch !== sc.hanzi && (HANZI_TO_IDS[ch] || []).some(id => srsMapRef.current[id]));
                const fallbackExamples = def.chars.filter(ch => ch !== sc.hanzi);
                const examples = (knownExamples.length >= 2 ? knownExamples : fallbackExamples).slice(0, 3);
                setRadicalCard({ key: unseenKey, def, examples, triggerChar: sc.hanzi, id: Date.now() });
                setTimeout(() => setRadicalCard(null), 3000);
              }
            }
            // ── end radical intro ───────────────────────────────────────────────

            // Tutorial: after first scroll, explain skills
            if (s.collected.length === 1 && !tutorialShown.current.skills) {
              tutorialShown.current.skills = true;
              const hint = isMobile
                ? 'Tap skill buttons to attack — hold to charge for more damage and bigger blasts!'
                : 'Press skill keys to attack — hold to charge for more damage and bigger blasts!';
              setTimeout(() => setTutorialHint(hint), 1500);
              setTimeout(() => setTutorialHint(null), 7500);
            }
          }
        });

        s.scrolls.forEach(sc => {
          if (!sc.collected && s.px > sc.x + 80) s.passed.add(sc.id);
          if (sc.collected) s.passed.delete(sc.id);
        });

        // ===== VOICE SHIELD BREAKING (push-to-talk) =====
        // Process recognized speech against visible enemy shields
        if (lastRecognizedWord) {
          const spokenWord = lastRecognizedWord;
          const alternatives = [...lastRecognizedAlternatives];
          lastRecognizedWord = null;
          lastRecognizedAlternatives = [];

          let matchFound = false;
          const screenLeft = s.camX;
          const screenRight = s.camX + W;

          s.enemies.forEach(e => {
            if (e.hp > 0 && e.shieldActive && e.shieldVocab) {
              const enemyLeft = e.x;
              const enemyRight = e.x + e.w;
              const isOnScreen = enemyRight > screenLeft && enemyLeft < screenRight;
              if (!isOnScreen) return;

              // Fuzzy match: check all alternatives against shield hanzi
              if (matchesVoiceInput(alternatives, e.shieldVocab.hanzi)) {
                matchFound = true;
                // Break shield via voice!
                e.shieldActive = false;
                e.shieldCooldown = 600;  // 10 seconds
                playSound('shield_break');
                speakChinese(e.shieldVocab.hanzi);  // Echo back the word

                // === TALISMAN SHATTER EFFECT (voice) ===
                const centerX = e.x + e.w / 2;
                const centerY = e.y + e.h / 2;
                const orbitAngle = s.frame * 0.015 + e.x * 0.01;
                const orbitRadius = e.type === 5 ? 30 : 38;
                const plateX = centerX + Math.cos(orbitAngle) * orbitRadius;
                const plateY = centerY - 8 + Math.sin(orbitAngle) * orbitRadius * 0.35;

                // Spawn shatter fragments (paper/wood pieces)
                for (let i = 0; i < 6; i++) {
                  particles.spawn('spark', plateX, plateY, {
                    vx: (Math.random() - 0.5) * 7,
                    vy: -2 - Math.random() * 4,
                    color: '#f5e6d3',
                    life: 35 + Math.random() * 15,
                  });
                }

                // Golden voice match burst
                for (let i = 0; i < 8; i++) {
                  particles.spawn('spark', plateX, plateY, {
                    vx: (Math.random() - 0.5) * 6,
                    vy: (Math.random() - 0.5) * 6,
                    color: '#ffdd00',
                    life: 40,
                  });
                }

                // Show voice feedback indicator
                s.voiceFeedback = { word: spokenWord, timer: 60, success: true };

                // For swarms, also deal damage since they only have 1 HP
                if (e.type === 5) {
                  e.hp = 0;
                  if (!e.dying) { e.dying = true; e.deathTimer = 45; _handleEnemyKillRef(e); }
                }
              }
            }
          });

          // If no match on visible enemies, show missed feedback
          if (!matchFound) {
            s.voiceFeedback = { word: spokenWord, timer: 60, success: false };
          }
        }

        // Decay voice feedback timer
        if (s.voiceFeedback && s.voiceFeedback.timer > 0) {
          s.voiceFeedback.timer--;
        }

        // ===== ENEMY AI ===== (skipped during master encounter or stage intro)
        if (!s.masterEncounter && !s.stageIntro) {
        // Remove fully-dead enemies (death animation complete)
        s.enemies = s.enemies.filter(e => !(e.dying && e.deathTimer <= 0));

        s.enemies.forEach(e => {
          // Death animation processing (3-phase: flash → dissolve → burst)
          if (e.dying) {
            e.deathTimer--;
            // Phase 1 start: initial impact particles
            if (!e.deathParticlesSpawned) {
              e.deathParticlesSpawned = true;
              const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
              for (let i = 0; i < 10; i++) {
                particles.spawn('ink_splash', cx, cy, {
                  vx: (Math.random() - 0.5) * 6, vy: (Math.random() - 0.5) * 6 - 2,
                  color: ENEMY_TYPES[e.type]?.colors?.robe || '#555', size: 4 + Math.random() * 4,
                });
              }
            }
            // Phase 3 trigger: final explosion burst at frame 15
            if (e.deathTimer === 15) {
              const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
              spawnExplosion(cx, cy, ENEMY_TYPES[e.type]?.colors?.robe || '#555', 0.8);
            }
            // Dying enemies still need gravity so they don't float
            if (e.type !== 5) {
              e.vy += 0.4;
              e.y += e.vy;
              const _eDeathGroundY = getGroundY(e.x + e.w / 2, stage.heightmap);
              if (e.y + e.h > _eDeathGroundY) { e.y = _eDeathGroundY - e.h; e.vy = 0; }
            }
            return; // Skip AI while dying
          }
          if (e.hp <= 0) return;

          // Attack cooldown tick
          if (e.attackCooldown > 0) e.attackCooldown--;

          // ===== STATUS EFFECT PROCESSING =====
          // Burning (fire) - damage over time
          if (e.burning > 0) {
            e.burning--;
            e.burnTick--;
            if (e.burnTick <= 0) {
              e.hp -= STATUS_EFFECTS.burning.damage;
              e.burnTick = STATUS_EFFECTS.burning.tickInterval;
              // Fire particle
              particles.spawn('spark', e.x + e.w / 2 + (Math.random() - 0.5) * e.w, e.y + Math.random() * e.h, {
                vx: (Math.random() - 0.5) * 2,
                vy: -2 - Math.random() * 2,
                color: STATUS_EFFECTS.burning.particleColor,
              });
              if (e.hp <= 0 && !e.dying) { e.dying = true; e.deathTimer = 45; _handleEnemyKillRef(e); }
            }
          }

          // Frozen (ice) - slow down movement
          if (e.frozen > 0) {
            e.frozen--;
            // Spawn ice crystal particles occasionally
            if (Math.random() < 0.1) {
              particles.spawn('dust', e.x + Math.random() * e.w, e.y + Math.random() * e.h, {
                color: STATUS_EFFECTS.frozen.particleColor,
              });
            }
          }

          // Stunned (stone) - completely stop movement
          if (e.stunned > 0) {
            e.stunned--;
            // Stone dust particles
            if (Math.random() < 0.05) {
              particles.spawn('dust', e.x + Math.random() * e.w, e.y + e.h, {
                color: STATUS_EFFECTS.stunned.particleColor,
              });
            }
          }

          // Electrified (lightning) - random twitches
          if (e.electrified > 0) {
            e.electrified--;
            e.ticTick--;
            if (e.ticTick <= 0) {
              e.ticTick = STATUS_EFFECTS.electrified.ticInterval;
              // Random twitch offset
              e.ticOffset = {
                x: (Math.random() - 0.5) * 8,
                y: (Math.random() - 0.5) * 4,
              };
              // Electric spark
              particles.spawn('spark', e.x + e.w / 2, e.y + e.h / 2, {
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                color: STATUS_EFFECTS.electrified.particleColor,
              });
            } else if (e.ticTick > STATUS_EFFECTS.electrified.ticInterval - 5) {
              // Reset twitch after 5 frames
            } else {
              e.ticOffset = { x: 0, y: 0 };
            }
          } else {
            e.ticOffset = { x: 0, y: 0 };
          }

          // Skip AI if stunned
          if (e.stunned > 0) {
            // Still apply gravity for stunned enemies
            if (e.type !== 5) {
              e.vy += 0.4;
              e.y += e.vy;
              let stunnedOnPlat = false;
              for (const p of stage.platforms) {
                if (p.fallen || p.type === 'ground') continue; // Skip legacy ground platform
                if (e.x + e.w > p.x && e.x < p.x + p.w &&
                    e.y + e.h > p.y && e.y + e.h < p.y + p.h + e.vy + 5 && e.vy >= 0) {
                  e.y = p.y - e.h;
                  e.vy = 0;
                  stunnedOnPlat = true;
                  break;
                }
              }
              // Terrain ground collision for stunned enemies (prevents falling through ground)
              if (!stunnedOnPlat) {
                const stunnedGroundY = getGroundY(e.x + e.w / 2, stage.heightmap);
                if (e.y + e.h >= stunnedGroundY && e.vy >= 0) {
                  e.y = stunnedGroundY - e.h; e.vy = 0;
                }
              }
            }
            return;  // Skip all movement/AI
          }

          // Calculate movement speed multiplier from status effects
          const speedMult = e.frozen > 0 ? STATUS_EFFECTS.frozen.speedMult : 1;

          // ===== ENEMY DUEL BEHAVIOR =====
          if (e.duel && e.duel.phase === 'fighting') {
            e.duel.timer++;
            const partner = s.enemies.find(p => p.id === e.duel.partnerId);
            if (!partner || partner.hp <= 0 || partner.dying) {
              // Partner died (from player?) — duel is over, winner becomes normal
              e.duel = null;
              e.state = 'idle'; e.stateTimer = 60;
            } else {
              // Face partner
              e.dir = partner.x > e.x ? 1 : -1;
              // Animate: lunge toward partner every ~90 frames
              const phase = e.duel.timer % 90;
              if (phase < 15) {
                // Lunge forward
                e.x += e.dir * 1.2;
              } else if (phase === 15) {
                // "Attack" — spawn clash particles
                const cx = (e.x + e.w / 2 + partner.x + partner.w / 2) / 2;
                const cy = e.y + e.h / 2;
                particles.spawn('spark', cx, cy, { vx: (Math.random() - 0.5) * 4, vy: -2, color: '#FFD700', life: 20, size: 2 });
                playSound('shield_deflect');
              } else if (phase < 30) {
                // Pull back
                e.x -= e.dir * 0.8;
              }
              // Swap dialogues periodically
              if (e.duel.timer % 180 === 0) {
                e.dlg = ENEMY_DIALOGUES[Math.floor(Math.random() * ENEMY_DIALOGUES.length)];
                e.showDlg = true; e.dlgDuration = 150;
              }
              // When player approaches, the duel ends — loser "dies", winner faces player
              const playerDist = Math.abs(s.px + s.pw / 2 - (e.x + e.w / 2));
              if (playerDist < 180 && e.duel.role === 'left') {
                // Left enemy loses the duel (partner wins)
                e.hp = 0; e.dying = true; e.deathTimer = 45;
                // Particles
                const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
                for (let i = 0; i < 6; i++) {
                  particles.spawn('ink_splash', cx, cy, { vx: (Math.random() - 0.5) * 5, vy: -2 - Math.random() * 3, color: '#555', size: 3 });
                }
                if (partner.duel) {
                  partner.duel = null;
                  partner.state = 'alert'; partner.stateTimer = 30;
                  partner.hp = Math.ceil(partner.maxHP * 0.7); // Winner is slightly weakened
                }
              }
              return; // Skip normal AI while dueling
            }
          }

          // Shield cooldown
          if (!e.shieldActive && e.shieldCooldown > 0) {
            e.shieldCooldown--;
            if (e.shieldCooldown <= 0) {
              // Regenerate shield with random skill
              const skillIdx = Math.floor(Math.random() * 4);
              e.shieldSkillIdx = skillIdx;
              e.shieldVocab = s.skills[skillIdx].vocab;
              e.shieldElement = s.skills[skillIdx].element;
              e.shieldActive = true;
            }
          }

          // Swarm buzz
          if (e.type === 5) {
            e.swarmBuzzTimer--;
            if (e.swarmBuzzTimer <= 0 && Math.abs(s.px - e.x) < 200) {
              playSound('skill_stone'); // Reuse as buzz
              e.swarmBuzzTimer = 90;
            }
          }

          // State machine (with attack system)
          e.stateTimer--;
          const dx = s.px - e.x;
          const ady = Math.abs(s.py - e.y);
          const atkCfg = ENEMY_ATTACKS[ENEMY_TYPES[e.type]?.name];

          if (e.attackState === 'telegraph') {
            e.attackTimer--;
            e.dir = dx > 0 ? 1 : -1;
            if (e.attackTimer <= 0) { e.attackState = 'attacking'; e.attackTimer = atkCfg.attack; e.attackHitDealt = false; }
          } else if (e.attackState === 'attacking') {
            e.attackTimer--;
            if (!e.attackHitDealt && e.attackTimer <= atkCfg.attack / 2) {
              e.attackHitDealt = true;
              if (atkCfg.projectile) {
                const projType = ENEMY_TYPES[e.type]?.name === 'archer' ? 'arrow' : 'kunai';
                s.enemyProjectiles.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, vx: e.dir * atkCfg.projSpeed, damage: atkCfg.dmg, life: atkCfg.projLife, type: projType });
                playSound('kunai_throw');
              } else {
                playSound('enemy_attack');
                const hitDist = Math.abs((s.px + s.pw / 2) - (e.x + e.w / 2));
                if (hitDist < atkCfg.range && ady < 50 && s.iframes === 0) {
                  s.hp -= atkCfg.dmg; setPlayerHP(s.hp); s.iframes = 60;
                  s.pvx = (s.px < e.x ? -6 : 6); s.pvy = -5;
                  playSound('damage'); screenShake.add(6, 10);
                  camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.05, 12, 0.1);
                }
              }
            }
            if (e.attackTimer <= 0) { e.attackState = 'recovery'; e.attackTimer = atkCfg.recovery; }
          } else if (e.attackState === 'recovery') {
            e.attackTimer--;
            if (e.attackTimer <= 0) { e.attackState = null; e.attackCooldown = atkCfg.cd; e.state = 'chase'; e.stateTimer = 300; }
          } else {
            // Normal state machine (idle/alert/chase)
            if (e.state === 'idle') {
              if (Math.abs(dx) < e.alertRange && e.type !== 5) { e.state = 'alert'; e.stateTimer = 30; }
              else if (e.stateTimer <= 0) { e.dir *= -1; e.stateTimer = 120 + Math.random() * 60; }
            } else if (e.state === 'alert') {
              if (e.stateTimer <= 0) { e.state = 'chase'; e.stateTimer = 300; }
            } else if (e.state === 'chase') {
              if (Math.abs(dx) > e.alertRange * 2.5 && e.stateTimer <= 0) {
                // Only disengage if player is far AND timer expired
                e.state = 'idle'; e.stateTimer = 60;
              } else {
                e.dir = dx > 0 ? 1 : -1;
                // Renew chase timer while player is in range
                if (Math.abs(dx) < e.alertRange * 1.5) { e.stateTimer = Math.max(e.stateTimer, 120); }
                const effectiveRange = atkCfg ? (atkCfg.projectile ? atkCfg.range * 0.8 : atkCfg.range + 10) : 40;
                if (atkCfg && Math.abs(dx) < effectiveRange && e.attackCooldown <= 0 && ady < 60) {
                  e.attackState = 'telegraph'; e.attackTimer = atkCfg.telegraph;
                } else {
                  e.x += e.dir * e.chaseSpeed * speedMult;
                }
              }
            }
          }

          // Patrol movement (only when in idle state, no attack active)
          if (e.state === 'idle' && !e.attackState) {
            e.x += e.dir * e.spd * 0.5 * speedMult;
          }

          // ===== ENEMY GRAVITY & PLATFORM PHYSICS =====
          // Apply gravity (swarms float, others fall)
          if (e.type !== 5) {
            const ePrevFeetY = e.y + e.h;
            e.vy += 0.4;  // Gravity
            e.y += e.vy;

            // Platform collision detection
            let onPlatform = false;
            for (const p of stage.platforms) {
              if (p.fallen || p.type === 'ground') continue; // Skip legacy ground platform — terrain uses heightmap
              if (e.x + e.w <= p.x || e.x >= p.x + p.w) continue;
              if (e.vy >= 0 && ePrevFeetY <= p.y + 2 && e.y + e.h >= p.y) {
                e.y = p.y - e.h;
                e.vy = 0;
                onPlatform = true;
                // Carry enemy on moving platforms
                if (p.moving) {
                  const ePrevX = p.originX + Math.sin((s.frame - 1) * p.moveSpeed + p.movePhase) * p.amplitude;
                  const eCurrX = p.originX + Math.sin(s.frame * p.moveSpeed + p.movePhase) * p.amplitude;
                  e.x += eCurrX - ePrevX;
                }
                break;
              }
            }

            // Terrain collision for ALL enemies not currently on a platform
            const _eGroundY = getGroundY(e.x + e.w / 2, stage.heightmap);
            if (!onPlatform) {
              if (e.og) {
                // Ground-spawned enemies: always lock to terrain (up AND down)
                e.y = _eGroundY - e.h; e.vy = 0;
              } else if (e.y + e.h >= _eGroundY && e.vy >= 0) {
                // Platform-spawned enemies that fell off: land on terrain like normal physics
                e.y = _eGroundY - e.h; e.vy = 0;
              }
            }
          }

          // Horizontal boundary constraints - always apply to keep enemies on their platforms
          if (e.x < e.pL) { e.x = e.pL; e.dir = 1; }
          if (e.x > e.pR) { e.x = e.pR; e.dir = -1; }

          // Dialogue
          if (e.dlgDuration > 0) e.dlgDuration--;
          if (e.dlgDuration <= 0) e.showDlg = false;
          if ((e.state === 'alert' || e.state === 'chase') && !e.showDlg && Math.random() < 0.008 && e.type !== 5) {
            e.showDlg = true;
            e.dlg = ENEMY_DIALOGUES[Math.floor(Math.random() * ENEMY_DIALOGUES.length)];
            e.dlgDuration = 360;
          }

          // Contact with player (damage) — disabled during attack sequence (attacks handle their own damage)
          const overlapping = s.px + s.pw > e.x && s.px < e.x + e.w && s.py + s.ph > e.y && s.py < e.y + e.h;
          if (s.iframes === 0 && !e.attackState && overlapping) {
            s.hp--; setPlayerHP(s.hp); s.iframes = 60; playSound('damage');
            s.pvx = (s.px < e.x ? -6 : 6); s.pvy = -5;
            // Enemy staggers back after dealing contact damage
            e.attackCooldown = Math.max(e.attackCooldown || 0, 45);
            e.state = 'idle'; e.stateTimer = 45;
            e.x += (e.x < s.px ? -20 : 20); // Immediate separation
          }
          // Anti-overlap push — nudge enemy away from player during iframes
          if (s.iframes > 0 && overlapping && !e.attackState) {
            const pushDir = e.x < s.px + s.pw / 2 ? -1 : 1;
            e.x += pushDir * 3;
          }
        });

        // ===== ENEMY-TO-ENEMY SEPARATION (prevent overlapping) =====
        const aliveEnems = s.enemies.filter(e => e.hp > 0 && !e.dying);
        for (let i = 0; i < aliveEnems.length; i++) {
          const a = aliveEnems[i];
          for (let j = i + 1; j < aliveEnems.length; j++) {
            const b = aliveEnems[j];
            // Only separate enemies on the same vertical level (within 10px)
            if (Math.abs((a.y + a.h) - (b.y + b.h)) > 10) continue;
            const minDist = (a.w + b.w) * 0.45; // desired minimum gap
            const cx = (a.x + a.w / 2) - (b.x + b.w / 2);
            const dist = Math.abs(cx);
            if (dist < minDist) {
              // Soft push: stronger when more overlapped
              const overlap = minDist - dist;
              const push = Math.min(overlap * 0.15, 2); // gentle, capped at 2px/frame
              const dir = cx >= 0 ? 1 : -1;
              // Don't push if attacking or in telegraph
              if (!a.attackState) a.x += dir * push;
              if (!b.attackState) b.x -= dir * push;
              // Re-clamp to patrol bounds
              if (a.x < a.pL) a.x = a.pL;
              if (a.x > a.pR) a.x = a.pR;
              if (b.x < b.pL) b.x = b.pL;
              if (b.x > b.pR) b.x = b.pR;
            }
          }
        }

        // ===== SKILL PROJECTILES =====
        s.skillProjectiles = s.skillProjectiles.map(proj => {
          // Stagger delay for multi-shot skills
          if (proj.delay && proj.delay > 0) return { ...proj, delay: proj.delay - 1, life: proj.life };
          // Quake ring: stationary, just decrement life
          if (proj.type === 'quake_ring') return { ...proj, life: proj.life - 1 };
          // Homing: steer toward closest living enemy
          if (proj.type === 'homing') {
            let closest = null, closestDist = Infinity;
            s.enemies.forEach(e => {
              if (e.hp <= 0 || e.dying) return;
              const d = Math.sqrt((e.x + e.w / 2 - proj.x) ** 2 + (e.y + e.h / 2 - proj.y) ** 2);
              if (d < closestDist) { closestDist = d; closest = e; }
            });
            let { vx, vy } = proj;
            if (closest) {
              const tx = closest.x + closest.w / 2 - proj.x;
              const ty = closest.y + closest.h / 2 - proj.y;
              const dist = Math.sqrt(tx * tx + ty * ty) || 1;
              vx += (tx / dist) * proj.homingStrength;
              vy += (ty / dist) * proj.homingStrength;
              // Cap speed
              const spd = Math.sqrt(vx * vx + vy * vy);
              const maxSpd = 7 + (proj.chargeLevel || 1);
              if (spd > maxSpd) { vx = (vx / spd) * maxSpd; vy = (vy / spd) * maxSpd; }
            }
            return { ...proj, x: proj.x + vx, y: proj.y + (vy || 0), vx, vy, life: proj.life - 1 };
          }
          // Default: linear movement (supports vy for cone bolts)
          return { ...proj, x: proj.x + proj.vx, y: proj.y + (proj.vy || 0), life: proj.life - 1 };
        }).filter(proj => proj.life > 0 && proj.x > s.camX - 50 && proj.x < s.camX + W + 50 &&
          proj.y > -50 && proj.y < H + 50);

        s.skillProjectiles = s.skillProjectiles.filter(proj => {
          // Skip collision for quake rings (damage already dealt on spawn) and delayed projectiles
          if (proj.type === 'quake_ring' || (proj.delay && proj.delay > 0)) return true;
          if (proj.damage === 0) return true;
          let alive = true;
          // Wider hitbox for cone bolts and sword
          const hitW = proj.type === 'sword' ? 20 * (proj.size || 1) : (proj.type === 'bolt' ? 12 : 8);
          const hitH = proj.type === 'sword' ? 14 * (proj.size || 1) : (proj.type === 'bolt' ? 12 : 8);
          s.enemies.forEach(e => {
            if (!alive && !proj.piercing) return;
            if (e.hp <= 0 || e.dying) return;
            // Piercing: skip enemies already hit
            if (proj.piercing && proj.hitEnemies && proj.hitEnemies.has(e)) return;
            const hx = hitW / 2, hy = hitH / 2;
            if (proj.x + hx > e.x && proj.x - hx < e.x + e.w && proj.y + hy > e.y && proj.y - hy < e.y + e.h) {
              if (e.shieldActive) {
                if (proj.skillIdx === e.shieldSkillIdx) {
                  // Correct skill! Break shield with dramatic feedback
                  e.shieldActive = false;
                  playSound('shield_break');
                  speakChinese(e.shieldVocab?.hanzi || '');  // Pronounce the matched word!

                  // Elite double-shield: first break re-shields with different element
                  if (e.isElite && e.doubleShield && (e.shieldBreaks || 0) < 1) {
                    e.shieldBreaks = (e.shieldBreaks || 0) + 1;
                    // Pick a different skill for the second shield
                    let newIdx;
                    do { newIdx = Math.floor(Math.random() * 4); } while (newIdx === e.shieldSkillIdx);
                    e.shieldSkillIdx = newIdx;
                    e.shieldVocab = s.skills[newIdx].vocab;
                    e.shieldElement = s.skills[newIdx].element;
                    e.shieldActive = true; // immediately re-shield
                    e.shieldCooldown = 0;
                  } else {
                    e.shieldCooldown = 600;
                  }

                  // === TALISMAN SHATTER EFFECT ===
                  // Calculate where the talisman was orbiting
                  const centerX = e.x + e.w / 2;
                  const centerY = e.y + e.h / 2;
                  const orbitAngle = s.frame * 0.015 + e.x * 0.01;
                  const orbitRadius = e.type === 5 ? 30 : 38;
                  const plateX = centerX + Math.cos(orbitAngle) * orbitRadius;
                  const plateY = centerY - 8 + Math.sin(orbitAngle) * orbitRadius * 0.35;

                  // Spawn shatter fragments (paper/wood pieces)
                  for (let i = 0; i < 6; i++) {
                    particles.spawn('spark', plateX, plateY, {
                      vx: (Math.random() - 0.5) * 7,
                      vy: -2 - Math.random() * 4,
                      color: '#f5e6d3',  // Paper color
                      life: 35 + Math.random() * 15,
                    });
                  }
                  // Dark ink splatter
                  for (let i = 0; i < 4; i++) {
                    particles.spawn('spark', plateX, plateY, {
                      vx: (Math.random() - 0.5) * 5,
                      vy: (Math.random() - 0.5) * 5,
                      color: '#3a3028',
                      life: 25,
                    });
                  }

                  // === COMBAT FEEDBACK: Shield Break with explosion ===
                  screenShake.add(10, 15);
                  hitstop.trigger(5);

                  // Explosion at collision point
                  spawnExplosion(proj.x, proj.y, proj.element.color, 1.2);

                  // Deal damage (charged attacks do more)
                  const dmg = proj.damage || 1;
                  e.hp -= dmg;

                  // Hit explosion
                  spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, proj.element.color, 0.6 + dmg * 0.2);

                  // === APPLY ELEMENTAL STATUS EFFECT ===
                  if (e.hp > 0) {
                    applyStatusEffect(e, proj.element.id);
                  }

                  if (e.hp <= 0 && !e.dying) { e.dying = true; e.deathTimer = 45; _handleEnemyKillRef(e); }
                } else {
                  // Wrong skill - deflect with feedback
                  playSound('shield_deflect');
                  screenShake.add(4, 8);

                  // Small spark effect
                  for (let i = 0; i < 6; i++) {
                    particles.spawn('spark', proj.x, proj.y, {
                      vx: -proj.vx * 0.3 + (Math.random() - 0.5) * 3,
                      vy: (Math.random() - 0.5) * 3,
                    });
                  }

                }
                if (proj.piercing && proj.hitEnemies) { proj.hitEnemies.add(e); } else { alive = false; }
              } else {
                // No shield - direct damage with Dragon Ball explosion (charged = more damage)
                const dmg = proj.damage || 1;
                e.hp -= dmg;
                if (proj.piercing && proj.hitEnemies) { proj.hitEnemies.add(e); } else { alive = false; }
                playSound('hit');

                // === DRAGON BALL EXPLOSION on direct hit (bigger for charged) ===
                screenShake.add(4 + dmg * 2, 6 + dmg * 2);
                hitstop.trigger(3 + dmg);

                // Explosion at impact point (scaled by damage)
                spawnExplosion(proj.x, proj.y, proj.element.color, 0.5 + dmg * 0.2);

                // === APPLY ELEMENTAL STATUS EFFECT ===
                if (e.hp > 0) {
                  applyStatusEffect(e, proj.element.id);
                }

                if (e.hp <= 0 && !e.dying) {
                  // BIG explosion on kill
                  e.dying = true; e.deathTimer = 45;
                  screenShake.add(15, 20);
                  hitstop.trigger(8);
                  spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, proj.element.color, 1.5);
                  _handleEnemyKillRef(e);
                }
              }
            }
          });
          return alive;
        });

        // ===== ENEMY PROJECTILES =====
        s.enemyProjectiles = s.enemyProjectiles.map(proj => ({ ...proj, x: proj.x + proj.vx, life: proj.life - 1 }))
          .filter(proj => proj.life > 0 && proj.x > s.camX - 50 && proj.x < s.camX + W + 50);
        s.enemyProjectiles = s.enemyProjectiles.filter(proj => {
          if (s.iframes === 0 &&
              s.px + s.pw > proj.x - 4 && s.px < proj.x + 4 &&
              s.py + s.ph > proj.y - 4 && s.py < proj.y + 4) {
            s.hp -= proj.damage; setPlayerHP(s.hp); s.iframes = 60;
            s.pvx = (proj.vx > 0 ? 5 : -5); s.pvy = -4;
            playSound('damage'); screenShake.add(4, 8);
            camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.05, 12, 0.1);
            return false;
          }
          return true;
        });

        // ===== ENVIRONMENTAL HAZARDS =====
        if (s.hazards) {
          const playerCX = s.px + s.pw / 2;
          const playerCY = s.py + s.ph / 2;

          s.hazards.forEach(h => {
            // Shatter animation countdown
            if (h.shatterTimer >= 0) {
              h.shatterTimer--;
              return;
            }
            if (h.shattered || h.hp <= 0) return;

            if (h.type === 'boulder') {
              // Trigger boulder when player passes its triggerX
              if (!h.triggered && s.px > h.triggerX - 400) {
                h.triggered = true;
                // Spawn boulder off-screen right, at ground level
                const spawnRight = Math.min(h.triggerX + 300, s.stageW - 50);
                h.x = spawnRight;
                h.y = getGroundY(spawnRight, s.heightmap) - h.radius;
                h.vx = h.rollSpeed;
                playSound('enemy_attack');
              }
              if (!h.triggered) return;

              // Roll boulder
              h.x += h.vx;
              h.rotation += h.vx * 0.05;
              // Follow terrain
              const groundY = getGroundY(h.x, s.heightmap);
              h.y = groundY - h.radius;

              // Boulder → player collision
              const dx = playerCX - h.x;
              const dy = playerCY - h.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              if (dist < h.radius + 14 && s.iframes === 0) {
                s.hp -= 0.5; setPlayerHP(s.hp); s.iframes = 45;
                s.pvx = (s.px < h.x ? -7 : 7); s.pvy = -6;
                playSound('damage'); screenShake.add(8, 12);
              }

              // Remove if off left edge
              if (h.x < s.camX - 100) { h.shattered = true; }
            }

            if (h.type === 'barrier') {
              // Barrier → player blocking (push player back)
              const bLeft = h.x - 4, bRight = h.x + h.w + 4;
              if (s.px + s.pw > bLeft && s.px < bRight &&
                  s.py + s.ph > h.y && s.py < h.y + h.h) {
                // Push player out of barrier
                if (playerCX < h.x + h.w / 2) {
                  s.px = bLeft - s.pw;
                } else {
                  s.px = bRight;
                }
              }
            }
          });

          // Check skill projectiles vs hazards
          s.skillProjectiles.forEach(proj => {
            if (proj.damage === 0 || (proj.delay && proj.delay > 0)) return;
            s.hazards.forEach(h => {
              if (h.shattered || h.hp <= 0 || h.shatterTimer >= 0) return;
              if (h.type === 'boulder' && !h.triggered) return;

              // Collision check
              let hit = false;
              if (h.type === 'boulder') {
                const dx = proj.x - h.x;
                const dy = proj.y - h.y;
                hit = Math.sqrt(dx * dx + dy * dy) < h.radius + 10;
              } else if (h.type === 'barrier') {
                hit = proj.x > h.x - 8 && proj.x < h.x + h.w + 8 &&
                      proj.y > h.y && proj.y < h.y + h.h;
              }

              if (hit) {
                if (proj.skillIdx === h.skillIdx) {
                  // Correct skill → shatter!
                  h.hp = 0;
                  h.shattered = true;
                  h.shatterTimer = 30;
                  playSound('shield_break');
                  speakChinese(h.vocab?.hanzi || '');
                  screenShake.add(8, 12);
                  // Debris particles
                  const cx = h.type === 'boulder' ? h.x : h.x + h.w / 2;
                  const cy = h.type === 'boulder' ? h.y : h.y + h.h / 2;
                  for (let i = 0; i < 10; i++) {
                    particles.spawn('spark', cx, cy, {
                      vx: (Math.random() - 0.5) * 8,
                      vy: -2 - Math.random() * 5,
                      color: h.type === 'boulder' ? '#8b7355' : '#6a5a4a',
                      life: 30 + Math.random() * 20,
                    });
                  }
                  spawnExplosion(cx, cy, proj.element.color, 1.0);
                } else {
                  // Wrong skill → deflect
                  playSound('shield_deflect');
                  for (let i = 0; i < 4; i++) {
                    particles.spawn('spark', proj.x, proj.y, {
                      vx: -proj.vx * 0.3 + (Math.random() - 0.5) * 3,
                      vy: (Math.random() - 0.5) * 3,
                    });
                  }
                }
              }
            });
          });

          // Stone AOE also checks hazards
          s.skillProjectiles.forEach(proj => {
            if (proj.type !== 'quake_ring') return;
            s.hazards.forEach(h => {
              if (h.shattered || h.hp <= 0 || h.shatterTimer >= 0) return;
              if (h.type === 'boulder' && !h.triggered) return;
              const cx = h.type === 'boulder' ? h.x : h.x + h.w / 2;
              const cy = h.type === 'boulder' ? h.y : h.y + h.h / 2;
              const dist = Math.sqrt((cx - proj.x) ** 2 + (cy - proj.y) ** 2);
              if (dist < proj.radius && proj.skillIdx === h.skillIdx) {
                h.hp = 0; h.shattered = true; h.shatterTimer = 30;
                playSound('shield_break');
                speakChinese(h.vocab?.hanzi || '');
                for (let i = 0; i < 8; i++) {
                  particles.spawn('spark', cx, cy, {
                    vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 4,
                    color: '#8b7355', life: 25,
                  });
                }
              }
            });
          });
        }

        // ===== DYNAMIC WEATHER EVENTS (atmospheric intensity surges) =====
        if (stage.weatherParticles && stage.weatherParticles.length > 0) {
          if (s.weatherEvent) {
            s.weatherEvent.timer--;
            if (s.weatherEvent.timer <= 0) {
              // Event ending — restore base velocities
              stage.weatherParticles.forEach((p, i) => {
                if (s.weatherEvent.baseVels[i]) {
                  p.vx = s.weatherEvent.baseVels[i].vx;
                  p.vy = s.weatherEvent.baseVels[i].vy;
                }
              });
              s.weatherEvent = null;
              s.weatherNextAt = s.frame + 900 + Math.floor(Math.random() * 900); // next in 15-30s
            }
          } else if (s.frame >= s.weatherNextAt && !s.stageComplete && !s.masterEncounter) {
            // Trigger a weather intensity surge
            const baseVels = stage.weatherParticles.map(p => ({ vx: p.vx, vy: p.vy }));
            const mult = 1.8 + Math.random() * 1.2; // 1.8x–3x intensity
            stage.weatherParticles.forEach(p => { p.vx *= mult; p.vy *= mult; });
            s.weatherEvent = { timer: 480 + Math.floor(Math.random() * 240), baseVels, mult }; // 8-12s
          }
        }

        // ===== STAGE COMPLETE =====
        const allScrollsCollected = s.isEndless ? true : s.scrolls.every(sc => sc.collected);
        const allEnemiesDefeated = s.enemies.every(e => e.hp <= 0 && !e.dying);

        if (allScrollsCollected && allEnemiesDefeated && !s.stageComplete) {
          s.stageComplete = true;
          s.victoryTimer = 0;
          playSound('victory');
          // Play victory music track
          musicEngine.playTrack('victory');

          // Camera zoom on player for victory moment
          camera.focusOn(s.px + s.pw / 2, s.py + s.ph / 2, 1.12, 120, 0.04);
          s.slowMo = 0.3; s.slowMoTimer = 30;

          // Spawn celebratory gold particles
          for (let i = 0; i < 20; i++) {
            particles.spawn('spark', s.px + s.pw / 2 + (Math.random() - 0.5) * 60, s.py + (Math.random() - 0.5) * 40, {
              vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 4,
              color: ['#FFD700', '#FFA500', '#FF6347', '#FFE4B5'][Math.floor(Math.random() * 4)],
              size: 2 + Math.random() * 3,
            });
          }

          // Track stats on stage/wave completion
          const elapsed = Date.now() - (playTimeRef.current.lastTick || Date.now());
          setGameStats(prev => {
            const updated = {
              ...prev,
              stagesCompleted: (prev.stagesCompleted || 0) + 1,
              enemiesDefeated: (prev.enemiesDefeated || 0) + (s.enemiesKilled || 0),
              nemesisDefeated: (prev.nemesisDefeated || 0) + (s.nemesisKills || 0),
              timePlayed: (prev.timePlayed || 0) + Math.round(elapsed / 1000),
              longestCombo: Math.max(prev.longestCombo || 0, s.maxCombo || 0),
              highestWave: s.isEndless ? Math.max(prev.highestWave || 0, (s.endlessWave || 1)) : (prev.highestWave || 0),
            };
            return updated;
          });

          if (s.isEndless) {
            s._endlessVictory = true;
            s._endlessNextWave = (s.endlessWave || 1) + 1;
            s._endlessCarriedKills = s.enemiesKilled || 0;
          } else {
            // Normal mode: commit SRS immediately
            const newMap = { ...srsMapRef.current };
            // Update SRS for collected scrolls (new words learned) → recall skill
            if (s.pendingVocab && s.pendingVocab.length > 0) {
              s.pendingVocab.forEach(v => {
                newMap[v.id] = updateSrsSkill(newMap[v.id], 'recall', 4, { isContext: false });
              });
            }
            // Update SRS for skill vocab (reviewed words) → recognition skill (combat = reading hanzi; shared across siblings)
            if (s.skills) {
              s.skills.forEach(sk => {
                if (sk.vocab?.id) {
                  Object.assign(newMap, updateSrsSkillWithSiblings(newMap, sk.vocab.id, 'recognition', 4, { isContext: false }, ALL_VOCAB, HANZI_TO_IDS));
                }
              });
            }
            // Update SRS for missed scrolls (passed without collecting) → recognition failure
            if (s.passed && s.passed.size > 0) {
              s.passed.forEach(id => {
                newMap[id] = updateSrsSkill(newMap[id], 'recognition', 1, { isContext: false });
              });
            }
            setSrsMap(newMap);
            saveGame(stageNumRef.current + 1, newMap, gameStatsRef.current);
            setStageNum(stageNumRef.current + 1);
          }
        }

        } // end if (!s.masterEncounter && stageIntro<=0) — enemy AI + stage complete guard

      }

      // Victory sequence frame-tracked timer (OUTSIDE stageComplete guard — must keep running after victory sets stageComplete=true)
      if (s.victoryTimer >= 0 && s.stageComplete && !s.deathSequence) {
        s.victoryTimer++;
        // Spawn ongoing celebratory particles
        if (s.victoryTimer % 6 === 0 && s.victoryTimer < 90) {
          for (let i = 0; i < 4; i++) {
            particles.spawn('spark', s.px + s.pw / 2 + (Math.random() - 0.5) * 80, s.py + (Math.random() - 0.5) * 50, {
              vx: (Math.random() - 0.5) * 5, vy: -1 - Math.random() * 3,
              color: ['#FFD700', '#FFA500', '#FF6347'][Math.floor(Math.random() * 3)],
              size: 2 + Math.random() * 2,
            });
          }
        }
        // Start fade to black (speed 0.08 ensures fully opaque before state transition at frame 130)
        if (s.victoryTimer === 70) {
          screenFade.fadeIn(0.08, '#000');
        }
        // Trigger state transition after fade
        if (s.victoryTimer >= 130) {
          if (s._endlessVictory) {
            setWaveTransition({ wave: s._endlessNextWave });
            const carriedKills = s._endlessCarriedKills;
            setTimeout(() => {
              const newSkills = selectStageSkills(ALL_VOCAB, srsMapRef.current, stageNumRef.current, hskLevelsRef.current);
              setStageSkills(newSkills);
              skillsRef.current = newSkills;
              initState(newSkills, s._endlessNextWave);
              if (sRef.current) sRef.current.enemiesKilled = carriedKills;
              setWaveTransition(null);
            }, 500);
          } else {
            setReviewData([...s.collected]);
            preloadStageAudio(s.collected);
            setReviewRevealed(false);
            setReviewIntro(true);
            setGameState('review');
          }
          s.victoryTimer = -1; // Stop processing
        }
      }

      // Death sequence progression (OUTSIDE stageComplete guard — must keep running after death sets stageComplete=true)
      if (s.deathSequence) {
        if (s.deathFrame === 70) {
          screenFade.fadeIn(0.04, '#000');
        }
        if (s.deathFrame >= 110) {
          setGameState('gameover');
        }
      }

      // Scroll banners persist until replaced — no timer decrement needed

      // Camera (managed by CameraManager with zoom support)
      camera.update(s.px, s.stageW, W);
      s.camX = camera.x;

      // =========================================
      // RENDER - INK BRUSH STYLE
      // =========================================

      // Apply screen shake + camera zoom
      screenShake.update();
      const shakeOffset = screenShake.getOffset();
      // NUCLEAR FRAME RESET: drain the entire canvas save stack left by
      // previous frames.  If any drawing code threw between a ctx.save() and
      // its matching ctx.restore(), orphaned saves accumulate on the stack
      // forever — leaking clip regions, alpha, composite-ops, and transforms.
      // On mobile this compounds fast (touch-timing errors, NaN coords, etc.)
      // causing the classic "canvas flying around / duplicating" corruption.
      // restore() is a harmless no-op once the stack is empty, so a bounded
      // loop is cheap and guaranteed to leave us at stack-depth 0.
      for (let _drain = 0; _drain < 64; _drain++) ctx.restore();
      // Force clean visual state — setTransform fixes transforms; we also
      // reset every mutable context property that could have leaked.
      // Use identity transform + full backing-store clear to wipe ANY
      // leftover pixels (clips are gone after drain, so clear reaches everything).
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr * desktopScaleRef.current, 0, 0, dpr * desktopScaleRef.current, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'rgba(0,0,0,0)';
      ctx.filter = 'none';
      // Theme must be declared OUTSIDE the camera try-finally block because
      // the stage intro overlay (after camera restore) also references it.
      const theme = LOCATION_THEMES[stage.themeIdx ?? ((stageNumRef.current - 1) % LOCATION_THEMES.length)];

      camera.apply(ctx, W, H, shakeOffset);
      try { // ← paired with finally{ctx.restore()} so camera restore ALWAYS runs

      // === THEMED BACKGROUND based on stage (read from ref to stay in sync during wave transitions) ===

      // Sky gradient based on theme
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, theme.skyGrad[0]);
      skyGrad.addColorStop(0.4, theme.skyGrad[1]);
      skyGrad.addColorStop(1, theme.skyGrad[2]);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle paper grain overlay
      ctx.globalAlpha = theme.isMoon ? 0.05 : 0.03;
      for (let px = 0; px < W; px += 8) {
        for (let py = 0; py < H; py += 8) {
          const noise = seededNoise(px * 0.08, py * 0.08, stageNumRef.current);
          if (noise > 0.6) {
            ctx.fillStyle = theme.isMoon ? 'rgba(255,255,255,0.1)' : `rgba(40,40,60,${noise * 0.03})`;
            ctx.fillRect(px, py, 3, 3);
          }
        }
      }
      ctx.globalAlpha = 1;

      // === SUN or MOON ===
      const sunX = 650 - s.camX * 0.02;
      const sunY = theme.isMoon ? 60 : 80;
      const sunSize = theme.isMoon ? 35 : 28;

      // Outer glow
      drawInkWash(ctx, sunX, sunY, sunSize * 2.5, theme.sunColor + '33', 0.2);

      // Sun/Moon body
      ctx.fillStyle = theme.sunColor + (theme.isMoon ? 'cc' : '66');
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunSize, 0, Math.PI * 2);
      ctx.fill();

      // Ink outline
      ctx.strokeStyle = theme.isMoon ? 'rgba(200,200,220,0.3)' : INK.inkLight;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunSize, 0, Math.PI * 2);
      ctx.stroke();

      // Moon craters (if night theme)
      if (theme.isMoon) {
        ctx.fillStyle = 'rgba(180,180,200,0.2)';
        ctx.beginPath();
        ctx.arc(sunX - 8, sunY - 5, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sunX + 10, sunY + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // === THEMED PARALLAX MOUNTAINS (Simplified: 3 layers, coarser stepping) ===
      const parallaxes = [0.02, 0.08, 0.18];
      const variances = [0.005, 0.01, 0.016];

      // Only render first 3 mountain layers (skip 4th if present)
      const mountainLayers = theme.mountains.slice(0, 3);

      mountainLayers.forEach((mtn, layerIdx) => {
        const offset = s.camX * parallaxes[layerIdx];

        ctx.fillStyle = mtn.color;
        ctx.beginPath();
        ctx.moveTo(-10, H);

        // Generate mountain silhouette (simplified: 2 peaks instead of 3)
        for (let x = -10; x <= W + 10; x += 6) {
          const worldX = x + offset;
          const variance = variances[layerIdx];

          // Simplified peak calculations (2 peaks only)
          let peak1, peak2;
          if (theme.name === '雪山圣境') {
            // Sharper peaks for snow mountains
            peak1 = Math.abs(Math.sin(worldX * variance * 0.8)) * mtn.height * 0.65;
            peak2 = Math.abs(Math.sin(worldX * variance * 1.5 + layerIdx)) * mtn.height * 0.35;
          } else if (theme.name === '丝路绿洲') {
            // Smooth dunes for desert
            peak1 = Math.sin(worldX * variance * 0.5) * mtn.height * 0.5;
            peak2 = Math.sin(worldX * variance * 1.2 + layerIdx * 0.5) * mtn.height * 0.4;
          } else {
            // Classic mountain shapes
            peak1 = Math.sin(worldX * variance) * mtn.height * 0.55;
            peak2 = Math.sin(worldX * variance * 2.3 + layerIdx) * mtn.height * 0.35;
          }

          const y = mtn.baseY - peak1 - peak2;
          ctx.lineTo(x, y);
        }

        ctx.lineTo(W + 10, H);
        ctx.closePath();
        ctx.fill();

        // Snow caps on snow theme (only farthest layer)
        if (theme.name === '雪山圣境' && layerIdx === 0) {
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath();
          for (let x = -10; x <= W + 10; x += 8) {
            const worldX = x + offset;
            const variance = variances[layerIdx];
            const peak1 = Math.abs(Math.sin(worldX * variance * 0.8)) * mtn.height * 0.65;
            const baseY = mtn.baseY - peak1;
            if (x === -10) ctx.moveTo(x, baseY + 15);
            else ctx.lineTo(x, baseY + 12);
          }
          ctx.lineTo(W + 10, mtn.baseY + 40);
          ctx.lineTo(-10, mtn.baseY + 40);
          ctx.closePath();
          ctx.fill();
        }
      });

      // === THEME-SPECIFIC EFFECTS ===
      // Heavy mist for water town
      if (theme.features.includes('heavy_mist')) {
        drawInkWash(ctx, W * 0.2, 340, 180, 'rgba(220,230,240,0.5)', 0.5);
        drawInkWash(ctx, W * 0.5, 360, 200, 'rgba(210,220,235,0.4)', 0.4);
        drawInkWash(ctx, W * 0.8, 350, 150, 'rgba(215,225,238,0.45)', 0.45);
      }

      // Fireflies for night theme
      if (theme.features.includes('fireflies')) {
        for (let i = 0; i < 15; i++) {
          const fx = ((i * 137 + s.frame * 0.3) % W);
          const fy = 200 + Math.sin(s.frame * 0.02 + i) * 50 + (i * 13) % 150;
          const brightness = 0.3 + Math.sin(s.frame * 0.1 + i * 2) * 0.3;
          ctx.fillStyle = `rgba(255,255,150,${brightness})`;
          ctx.beginPath();
          ctx.arc(fx, fy, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Regular mist layers
      if (theme.features.includes('mist')) {
        drawInkWash(ctx, W * 0.2, 360, 120, INK.mist, 0.4);
        drawInkWash(ctx, W * 0.6, 370, 100, INK.mistLight, 0.3);
        drawInkWash(ctx, W * 0.85, 355, 80, INK.mist, 0.35);
      }

      // Falling leaves for autumn theme
      if (theme.features.includes('leaves') && Math.random() < 0.05) {
        particles.spawn('petal', s.camX + Math.random() * W, -10, {
          color: ['#cc6633', '#dd8844', '#bb5522', '#ee9955'][Math.floor(Math.random() * 4)],
          vy: 1 + Math.random(),
          vx: (Math.random() - 0.5) * 2,
        });
      }

      // === BAMBOO GROVES (ink style) ===
      const drawBamboo = (bx, height, sway, baseY) => {
        const by = baseY != null ? baseY : getGroundY(bx, s.heightmap);
        const segments = 6;
        const segH = height / segments;
        const swayAmount = Math.sin(s.frame * 0.02 + bx * 0.1) * sway;

        // Main stalk
        for (let i = 0; i < segments; i++) {
          const y1 = by - i * segH;
          const y2 = by - (i + 1) * segH;
          const xOffset = swayAmount * (i / segments);

          ctx.strokeStyle = i % 2 === 0 ? INK.jade : '#3a6a3a';
          ctx.lineWidth = 4 - i * 0.4;
          ctx.beginPath();
          ctx.moveTo(bx + xOffset * 0.7, y1);
          ctx.lineTo(bx + xOffset, y2);
          ctx.stroke();

          // Node ring
          if (i > 0 && i < segments - 1) {
            ctx.strokeStyle = '#2a5a2a';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(bx + xOffset - 3, y1);
            ctx.lineTo(bx + xOffset + 3, y1);
            ctx.stroke();
          }
        }

        // Leaves at top
        const topX = bx + swayAmount;
        const topY = by - height;
        ctx.fillStyle = INK.jade;
        for (let l = 0; l < 3; l++) {
          const angle = -0.8 + l * 0.4 + Math.sin(s.frame * 0.03 + bx + l) * 0.1;
          ctx.save();
          ctx.translate(topX, topY + l * 8);
          ctx.rotate(angle);
          ctx.beginPath();
          ctx.ellipse(12, 0, 15, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      };

      // === CHERRY BLOSSOM TREES (ink style) ===
      const drawCherryTree = (tx, worldX, baseY) => {
        const by = baseY != null ? baseY : getGroundY(tx, s.heightmap);
        const trunkH = 100;

        // Trunk - brush stroke style
        ctx.strokeStyle = INK.ochre;
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tx + 15, by);
        ctx.quadraticCurveTo(tx + 12, by - trunkH * 0.5, tx + 18, by - trunkH * 0.7);
        ctx.stroke();

        // Branches
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tx + 18, by - trunkH * 0.7);
        ctx.quadraticCurveTo(tx + 30, by - trunkH * 0.85, tx + 45, by - trunkH * 0.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(tx + 18, by - trunkH * 0.7);
        ctx.quadraticCurveTo(tx, by - trunkH * 0.9, tx - 15, by - trunkH * 0.85);
        ctx.stroke();

        // Blossom clusters (ink wash circles with pink tint)
        const blossomClusters = [
          { x: tx + 45, y: by - trunkH * 0.8, r: 25 },
          { x: tx - 15, y: by - trunkH * 0.85, r: 22 },
          { x: tx + 20, y: by - trunkH * 0.95, r: 28 },
          { x: tx + 5, y: by - trunkH * 0.75, r: 18 },
        ];

        blossomClusters.forEach(cluster => {
          // Soft pink wash
          drawInkWash(ctx, cluster.x, cluster.y, cluster.r, 'rgba(255,183,197,0.4)', 0.3);
          // Darker accent dots
          for (let d = 0; d < 8; d++) {
            const angle = (d / 8) * Math.PI * 2 + seededNoise(d, worldX, 55);
            const dist = cluster.r * 0.5 * (0.5 + seededNoise(d, worldX, 66) * 0.5);
            ctx.fillStyle = 'rgba(255,150,170,0.6)';
            ctx.beginPath();
            ctx.arc(cluster.x + Math.cos(angle) * dist, cluster.y + Math.sin(angle) * dist, 2, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        // Spawn petals occasionally
        if (Math.random() < 0.03) {
          const cluster = blossomClusters[Math.floor(Math.random() * blossomClusters.length)];
          particles.spawn('petal', worldX + cluster.x - tx, cluster.y, {
            vx: -0.5 + Math.random() * 0.3,
            vy: 0.3 + Math.random() * 0.3,
          });
        }
      };

      ctx.translate(-s.camX, 0);

      // === GROUND (ink wash style, follows heightmap) ===
      // NOTE: ctx.translate(-s.camX, 0) is already applied above,
      // so all x-coords here are in WORLD space (no manual camX subtraction).
      const visL = Math.floor(s.camX / HEIGHTMAP_STEP) * HEIGHTMAP_STEP;
      const visR = Math.min(visL + W + HEIGHTMAP_STEP * 2, (s.heightmap ? (s.heightmap.hm.length - 1) * HEIGHTMAP_STEP : Infinity));
      const groundGrad = ctx.createLinearGradient(0, GROUND - 30, 0, H);
      groundGrad.addColorStop(0, INK.ochre);
      groundGrad.addColorStop(0.3, '#6a5a4a');
      groundGrad.addColorStop(1, '#4a3a2a');
      ctx.fillStyle = groundGrad;
      ctx.beginPath();
      ctx.moveTo(visL, getGroundY(visL, s.heightmap));
      for (let wx = visL; wx <= visR; wx += HEIGHTMAP_STEP) {
        ctx.lineTo(wx, getGroundY(wx, s.heightmap));
      }
      ctx.lineTo(visR, H + 10);
      ctx.lineTo(visL, H + 10);
      ctx.closePath();
      ctx.fill();

      // River sections (animated water)
      if (stage.riverSections) {
        stage.riverSections.forEach(rv => {
          if (rv.startX > visR || rv.endX < visL) return;
          const rLeft = Math.max(rv.startX, visL);
          const rRight = Math.min(rv.endX, visR);
          ctx.save();
          ctx.globalAlpha = 0.55;
          const waterGrad = ctx.createLinearGradient(0, GROUND - 5, 0, H);
          waterGrad.addColorStop(0, '#3b82f6');
          waterGrad.addColorStop(0.4, '#1e40af');
          waterGrad.addColorStop(1, '#0f172a');
          ctx.fillStyle = waterGrad;
          ctx.beginPath();
          ctx.moveTo(rLeft, getGroundY(rLeft, s.heightmap));
          for (let wx = rLeft; wx <= rRight; wx += HEIGHTMAP_STEP) {
            const gy = getGroundY(wx, s.heightmap);
            const wave = Math.sin(s.frame * 0.05 + wx * 0.02) * 2;
            ctx.lineTo(wx, gy + wave);
          }
          ctx.lineTo(rRight, H + 10);
          ctx.lineTo(rLeft, H + 10);
          ctx.closePath();
          ctx.fill();
          // Shimmer highlights
          ctx.globalAlpha = 0.2;
          ctx.strokeStyle = '#93c5fd';
          ctx.lineWidth = 1;
          for (let wx = rLeft + 20; wx < rRight - 20; wx += 35) {
            const gy = getGroundY(wx, s.heightmap);
            const shimmer = Math.sin(s.frame * 0.08 + wx * 0.05) * 8;
            ctx.beginPath();
            ctx.moveTo(wx + shimmer, gy + 2);
            ctx.lineTo(wx + shimmer + 12, gy + 2);
            ctx.stroke();
          }
          ctx.restore();
        });
      }

      // Puddles at valley bottoms
      if (stage.puddles) {
        stage.puddles.forEach(p => {
          if (p.x + p.w < visL || p.x > visR) return;
          const py = getGroundY(p.x + p.w / 2, s.heightmap);
          ctx.save();
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = '#60a5fa';
          ctx.beginPath();
          ctx.ellipse(p.x + p.w / 2, py + 1, p.w / 2, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.15;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.ellipse(p.x + p.w / 2 - 2, py, p.w / 4, 1.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      // Ink line following terrain contour
      const inkPts = [];
      for (let wx = visL; wx <= visR; wx += HEIGHTMAP_STEP * 2) {
        inkPts.push({ x: wx, y: getGroundY(wx, s.heightmap) + (Math.sin(wx * 0.3) * 0.5) });
      }
      drawBrushStroke(ctx, inkPts, { baseWidth: 2, color: INK.inkMedium, opacity: 0.6 });

      // Grass tufts following terrain
      for (let i = Math.floor(s.camX / 40) * 40; i < s.camX + W + 40; i += 40) {
        const grassBaseY = getGroundY(i, s.heightmap);
        const grassSway = Math.sin(s.frame * 0.03 + i * 0.1) * 2;
        ctx.strokeStyle = INK.jade;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        for (let g = 0; g < 3; g++) {
          ctx.beginPath();
          ctx.moveTo(i + g * 4, grassBaseY);
          ctx.quadraticCurveTo(i + g * 4 + grassSway, grassBaseY - 8, i + g * 4 + grassSway * 1.5, grassBaseY - 12 - g * 2);
          ctx.stroke();
        }
      }

      // === DRAW TREES (Cherry blossoms and Bamboo) ===
      stage.trees.forEach((tx, i) => {
        if (i % 3 === 0) {
          // Cherry blossom tree
          drawCherryTree(tx, tx);
        } else {
          // Bamboo cluster
          drawBamboo(tx, 70 + (i % 2) * 20, 3);
          drawBamboo(tx + 8, 60 + (i % 3) * 15, 4);
        }
      });

      // === LANTERNS (ink style, terrain-following) ===
      stage.lanterns.forEach(lx => {
        const ly = getGroundY(lx + 9, s.heightmap);
        // Pole
        ctx.strokeStyle = INK.inkDark;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(lx + 9, ly);
        ctx.lineTo(lx + 9, ly - 75);
        ctx.stroke();

        // Lantern body (ink outline with red fill)
        ctx.fillStyle = 'rgba(192,57,43,0.7)';
        ctx.beginPath();
        ctx.ellipse(lx + 9, ly - 85, 10, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK.inkMedium;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Inner glow
        ctx.fillStyle = 'rgba(255,180,100,0.4)';
        ctx.beginPath();
        ctx.ellipse(lx + 9, ly - 85, 6, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tassel
        ctx.strokeStyle = INK.vermilion;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(lx + 9, ly - 71);
        ctx.lineTo(lx + 9, ly - 65);
        ctx.stroke();
      });

      // === THEME-SPECIFIC DECORATIONS (terrain-following) ===
      if (stage.decorations) {
        stage.decorations.forEach(d => {
          const dx = d.x;
          const scale = d.scale || 1;
          const gy = getGroundY(dx + 15, s.heightmap);

          switch (d.type) {
            // Guilin decorations
            case 'bamboo_cluster':
              drawBamboo(dx, 50 * scale, 4, gy);
              drawBamboo(dx + 6, 40 * scale, 3, gy);
              break;
            case 'stone_lantern':
              ctx.fillStyle = '#8a8a7a';
              ctx.fillRect(dx, gy - 35 * scale, 14, 35 * scale);
              ctx.fillRect(dx - 4, gy - 40 * scale, 22, 8);
              ctx.fillStyle = '#ffdd88';
              ctx.fillRect(dx + 3, gy - 32 * scale, 8, 6);
              break;
            case 'lotus_pond':
              ctx.fillStyle = 'rgba(100,150,180,0.4)';
              ctx.beginPath();
              ctx.ellipse(dx + 20, gy - 2, 25 * scale, 6, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#f0a0b0';
              ctx.beginPath();
              ctx.arc(dx + 15, gy - 6, 5 * scale, 0, Math.PI * 2);
              ctx.arc(dx + 28, gy - 5, 4 * scale, 0, Math.PI * 2);
              ctx.fill();
              break;

            // Autumn decorations
            case 'maple_tree':
              ctx.fillStyle = '#5a3a2a';
              ctx.fillRect(dx + 8, gy - 60 * scale, 8, 60 * scale);
              ctx.fillStyle = '#e05030';
              ctx.beginPath();
              ctx.arc(dx + 12, gy - 70 * scale, 25 * scale, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#ff6040';
              ctx.beginPath();
              ctx.arc(dx + 5, gy - 60 * scale, 15 * scale, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'fallen_leaves':
              ctx.fillStyle = '#d04020';
              for (let i = 0; i < 5; i++) {
                ctx.beginPath();
                ctx.ellipse(dx + i * 8, gy - 2, 4, 2, i * 0.5, 0, Math.PI * 2);
                ctx.fill();
              }
              break;
            case 'hay_bale':
              ctx.fillStyle = '#c4a050';
              ctx.beginPath();
              ctx.ellipse(dx + 15, gy - 12 * scale, 15 * scale, 12 * scale, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#8a7030';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(dx + 5, gy - 12 * scale);
              ctx.lineTo(dx + 25, gy - 12 * scale);
              ctx.stroke();
              break;
            case 'pumpkin':
              ctx.fillStyle = '#e07020';
              ctx.beginPath();
              ctx.ellipse(dx + 10, gy - 8 * scale, 10 * scale, 8 * scale, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#408030';
              ctx.fillRect(dx + 8, gy - 18 * scale, 4, 5);
              break;

            // Water Town decorations
            case 'willow_tree':
              ctx.fillStyle = '#4a3a2a';
              ctx.fillRect(dx + 10, gy - 70 * scale, 6, 70 * scale);
              ctx.strokeStyle = '#6a9a50';
              ctx.lineWidth = 1;
              for (let i = 0; i < 8; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + 13, gy - 60 * scale);
                ctx.quadraticCurveTo(dx + 13 + (i - 4) * 8, gy - 30 * scale, dx + 13 + (i - 4) * 12, gy - 5);
                ctx.stroke();
              }
              break;
            case 'boat':
              ctx.fillStyle = '#6a5040';
              ctx.beginPath();
              ctx.moveTo(dx, gy - 5);
              ctx.lineTo(dx + 5, gy - 12);
              ctx.lineTo(dx + 35, gy - 12);
              ctx.lineTo(dx + 40, gy - 5);
              ctx.closePath();
              ctx.fill();
              break;
            case 'fishing_net':
              ctx.strokeStyle = '#8a7a6a';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(dx, gy);
              ctx.lineTo(dx + 10, gy - 30 * scale);
              ctx.lineTo(dx + 25, gy);
              ctx.stroke();
              for (let i = 1; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + i * 6, gy - i * 7);
                ctx.lineTo(dx + 25 - i * 4, gy - i * 7);
                ctx.stroke();
              }
              break;
            case 'bridge_post':
              ctx.fillStyle = '#5a4a40';
              ctx.fillRect(dx, gy - 40 * scale, 8, 40 * scale);
              ctx.fillStyle = '#7a6a5a';
              ctx.fillRect(dx - 2, gy - 42 * scale, 12, 5);
              break;

            // Snow decorations
            case 'snow_pine':
              ctx.fillStyle = '#4a3a30';
              ctx.fillRect(dx + 12, gy - 55 * scale, 6, 55 * scale);
              ctx.fillStyle = '#2a5a3a';
              for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + 15, gy - 50 * scale + i * 12);
                ctx.lineTo(dx + 15 - 15 + i * 3, gy - 35 * scale + i * 12);
                ctx.lineTo(dx + 15 + 15 - i * 3, gy - 35 * scale + i * 12);
                ctx.closePath();
                ctx.fill();
              }
              // Snow on branches
              ctx.fillStyle = '#fff';
              ctx.fillRect(dx + 5, gy - 48 * scale, 20, 3);
              ctx.fillRect(dx + 8, gy - 36 * scale, 14, 2);
              break;
            case 'snowman':
              ctx.fillStyle = '#fff';
              ctx.beginPath();
              ctx.arc(dx + 12, gy - 10 * scale, 10 * scale, 0, Math.PI * 2);
              ctx.arc(dx + 12, gy - 25 * scale, 7 * scale, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#e07030';
              ctx.fillRect(dx + 10, gy - 26 * scale, 8, 3);
              break;
            case 'ice_rock':
              ctx.fillStyle = '#c0d0e0';
              ctx.beginPath();
              ctx.moveTo(dx, gy);
              ctx.lineTo(dx + 5, gy - 20 * scale);
              ctx.lineTo(dx + 20, gy - 15 * scale);
              ctx.lineTo(dx + 25, gy);
              ctx.closePath();
              ctx.fill();
              break;
            case 'icicle':
              ctx.fillStyle = '#d0e8f8';
              for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + i * 6, gy - 25 * scale);
                ctx.lineTo(dx + i * 6 + 2, gy - 25 * scale);
                ctx.lineTo(dx + i * 6 + 1, gy - 10 - i * 3);
                ctx.closePath();
                ctx.fill();
              }
              break;

            // Desert decorations
            case 'cactus':
              ctx.fillStyle = '#4a8a40';
              ctx.fillRect(dx + 8, gy - 40 * scale, 10, 40 * scale);
              ctx.fillRect(dx, gy - 30 * scale, 8, 5);
              ctx.fillRect(dx, gy - 30 * scale, 5, 15);
              ctx.fillRect(dx + 18, gy - 25 * scale, 8, 5);
              ctx.fillRect(dx + 21, gy - 25 * scale, 5, 12);
              break;
            case 'palm_tree':
              ctx.fillStyle = '#6a5040';
              ctx.fillRect(dx + 10, gy - 50 * scale, 8, 50 * scale);
              ctx.fillStyle = '#5a9a40';
              for (let i = 0; i < 5; i++) {
                ctx.beginPath();
                ctx.moveTo(dx + 14, gy - 48 * scale);
                const angle = (i - 2) * 0.7;
                ctx.quadraticCurveTo(dx + 14 + Math.sin(angle) * 20, gy - 55 * scale, dx + 14 + Math.sin(angle) * 30, gy - 40 * scale);
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#5a9a40';
                ctx.stroke();
              }
              break;
            case 'sand_dune':
              ctx.fillStyle = '#d8c090';
              ctx.beginPath();
              ctx.moveTo(dx, gy);
              ctx.quadraticCurveTo(dx + 20, gy - 15 * scale, dx + 40, gy);
              ctx.closePath();
              ctx.fill();
              break;
            case 'pottery':
              ctx.fillStyle = '#b07050';
              ctx.beginPath();
              ctx.ellipse(dx + 10, gy - 5, 10 * scale, 5 * scale, 0, Math.PI, 0);
              ctx.fill();
              ctx.fillRect(dx + 5, gy - 18 * scale, 10, 13 * scale);
              break;

            // Moonlit decorations
            case 'cherry_blossom':
              drawCherryTree(dx, dx, gy);
              break;
            case 'firefly_cluster':
              // Fireflies will be rendered as weather particles
              break;
            case 'moon_gate':
              ctx.strokeStyle = '#3a3a4a';
              ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.arc(dx + 25, gy, 25 * scale, Math.PI, 0);
              ctx.stroke();
              break;
            case 'incense':
              ctx.fillStyle = '#5a4a3a';
              ctx.fillRect(dx + 8, gy - 25 * scale, 4, 25 * scale);
              ctx.fillStyle = '#8a7a6a';
              ctx.fillRect(dx + 5, gy - 28 * scale, 10, 5);
              // Smoke wisps
              ctx.strokeStyle = 'rgba(200,200,200,0.3)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(dx + 10, gy - 30 * scale);
              ctx.quadraticCurveTo(dx + 15, gy - 40 * scale, dx + 8, gy - 50 * scale);
              ctx.stroke();
              break;

            // Default pine tree
            case 'pine_tree':
            default:
              ctx.fillStyle = '#4a3a2a';
              ctx.fillRect(dx + 10, gy - 50 * scale, 6, 50 * scale);
              ctx.fillStyle = '#3a6a3a';
              ctx.beginPath();
              ctx.moveTo(dx + 13, gy - 70 * scale);
              ctx.lineTo(dx - 5, gy - 30 * scale);
              ctx.lineTo(dx + 31, gy - 30 * scale);
              ctx.closePath();
              ctx.fill();
              break;
          }
        });
      }

      // === HOUSES (drawn behind platforms, theme-specific styles) ===
      stage.houses.forEach(h => {
        const hx = h.x;
        const hy = h.y;
        const theme = LOCATION_THEMES[h.themeIdx] || LOCATION_THEMES[0];
        const colors = theme.houseColors || { roof: '#6a4a3a', wall: '#a08060', wood: '#4a3020' };

        // Different house styles based on theme
        switch (h.style) {
          case 'pagoda':
          case 'temple':
          case 'shrine':
            // Pagoda/temple style with curved roof
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx + 5, hy + h.roofH - 5, h.w - 10, h.h - h.roofH + 5);
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + 3, hy + h.roofH - 5, 4, h.h - h.roofH + 5);
            ctx.fillRect(hx + h.w - 7, hy + h.roofH - 5, 4, h.h - h.roofH + 5);
            ctx.fillRect(hx + h.w / 2 - 8, hy + h.h - 30, 16, 30);
            // Curved roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 10, hy + h.roofH);
            ctx.quadraticCurveTo(hx + h.w / 2, hy - 5, hx + h.w + 10, hy + h.roofH);
            ctx.lineTo(hx + h.w + 5, hy + h.roofH + 5);
            ctx.quadraticCurveTo(hx + h.w / 2, hy + 5, hx - 5, hy + h.roofH + 5);
            ctx.closePath();
            ctx.fill();
            break;

          case 'canal_house':
          case 'stilt_house':
            // Water town style with stilts
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + 10, hy + h.h - 15, 8, 20);  // Left stilt
            ctx.fillRect(hx + h.w - 18, hy + h.h - 15, 8, 20);  // Right stilt
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH, h.w, h.h - h.roofH - 10);
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 8, hy + h.h - 35, 16, 25);
            // Sloped roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 5, hy + h.roofH + 3);
            ctx.lineTo(hx + h.w / 2, hy);
            ctx.lineTo(hx + h.w + 5, hy + h.roofH + 3);
            ctx.closePath();
            ctx.fill();
            break;

          case 'cabin':
          case 'lodge':
            // Snowy cabin with snow on roof
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH - 5, h.w, h.h - h.roofH + 5);
            ctx.strokeStyle = colors.wood;
            ctx.lineWidth = 1;
            for (let py = hy + h.roofH + 10; py < hy + h.h; py += 10) {
              ctx.beginPath();
              ctx.moveTo(hx, py);
              ctx.lineTo(hx + h.w, py);
              ctx.stroke();
            }
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 10, hy + h.h - 30, 20, 30);
            // Triangular roof with snow
            ctx.fillStyle = '#5a4a3a';
            ctx.beginPath();
            ctx.moveTo(hx - 8, hy + h.roofH);
            ctx.lineTo(hx + h.w / 2, hy - 8);
            ctx.lineTo(hx + h.w + 8, hy + h.roofH);
            ctx.closePath();
            ctx.fill();
            // Snow layer on roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 6, hy + h.roofH - 2);
            ctx.lineTo(hx + h.w / 2, hy - 5);
            ctx.lineTo(hx + h.w + 6, hy + h.roofH - 2);
            ctx.lineTo(hx + h.w + 3, hy + h.roofH + 2);
            ctx.lineTo(hx + h.w / 2, hy);
            ctx.lineTo(hx - 3, hy + h.roofH + 2);
            ctx.closePath();
            ctx.fill();
            break;

          case 'adobe':
          case 'tent':
            // Desert adobe/tent style
            if (h.style === 'tent') {
              // Tent shape
              ctx.fillStyle = colors.roof;
              ctx.beginPath();
              ctx.moveTo(hx, hy + h.h);
              ctx.lineTo(hx + h.w / 2, hy);
              ctx.lineTo(hx + h.w, hy + h.h);
              ctx.closePath();
              ctx.fill();
              // Tent opening
              ctx.fillStyle = '#3a2a20';
              ctx.beginPath();
              ctx.moveTo(hx + h.w / 2 - 10, hy + h.h);
              ctx.lineTo(hx + h.w / 2, hy + h.h - 25);
              ctx.lineTo(hx + h.w / 2 + 10, hy + h.h);
              ctx.closePath();
              ctx.fill();
            } else {
              // Adobe flat-top style
              ctx.fillStyle = colors.wall;
              ctx.fillRect(hx, hy + 5, h.w, h.h - 5);
              // Flat roof
              ctx.fillStyle = colors.roof;
              ctx.fillRect(hx - 3, hy, h.w + 6, 8);
              // Door arch
              ctx.fillStyle = colors.wood;
              ctx.beginPath();
              ctx.arc(hx + h.w / 2, hy + h.h, 12, Math.PI, 0);
              ctx.fill();
            }
            break;

          case 'farmhouse':
          case 'barn':
            // Autumn farmhouse style
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH - 5, h.w, h.h - h.roofH + 5);
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 12, hy + h.h - 35, 24, 35);
            // Barn roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 5, hy + h.roofH);
            ctx.lineTo(hx + h.w / 2, hy - 10);
            ctx.lineTo(hx + h.w + 5, hy + h.roofH);
            ctx.closePath();
            ctx.fill();
            // Hay door for barn
            if (h.style === 'barn') {
              ctx.fillStyle = '#8B7355';
              ctx.fillRect(hx + h.w / 2 - 8, hy + h.roofH + 5, 16, 14);
            }
            break;

          default:
            // Default simple wooden house (bamboo_hut, simple)
            ctx.fillStyle = colors.wall;
            ctx.fillRect(hx, hy + h.roofH - 5, h.w, h.h - h.roofH + 5);
            ctx.strokeStyle = colors.wood;
            ctx.lineWidth = 1;
            for (let py = hy + h.roofH + 10; py < hy + h.h; py += 12) {
              ctx.beginPath();
              ctx.moveTo(hx, py);
              ctx.lineTo(hx + h.w, py);
              ctx.stroke();
            }
            ctx.fillStyle = colors.wood;
            ctx.fillRect(hx + h.w / 2 - 10, hy + h.h - 35, 20, 35);
            // Triangular roof
            ctx.fillStyle = colors.roof;
            ctx.beginPath();
            ctx.moveTo(hx - 8, hy + h.roofH);
            ctx.lineTo(hx + h.w / 2, hy - 5);
            ctx.lineTo(hx + h.w + 8, hy + h.roofH);
            ctx.closePath();
            ctx.fill();
        }
      });

      // === PLATFORMS (ink brush style with types) ===
      stage.platforms.slice(1).forEach(p => {
        // Skip fallen crumbling platforms and roof platforms
        if (p.fallen) return;
        if (p.type === 'roof') return;

        const pType = PLATFORM_TYPES[p.type] || PLATFORM_TYPES.wooden;

        // Apply shake offset for crumbling platforms
        const drawX = p.x + (p.shakeOffset || 0);
        const drawY = p.y;

        // One-way platforms: semi-transparent with dashed top
        if (p.oneWay) {
          ctx.globalAlpha = 0.55;
          ctx.fillStyle = pType.color;
          ctx.fillRect(drawX, drawY, p.w, p.h);
          ctx.globalAlpha = 1;
          // Dashed top line to signal pass-through
          ctx.setLineDash([5, 4]);
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(drawX, drawY);
          ctx.lineTo(drawX + p.w, drawY);
          ctx.stroke();
          ctx.setLineDash([]);
          // Small upward arrows
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          for (let ax = drawX + 12; ax < drawX + p.w - 8; ax += 22) {
            ctx.beginPath();
            ctx.moveTo(ax, drawY - 2);
            ctx.lineTo(ax + 4, drawY - 7);
            ctx.lineTo(ax + 8, drawY - 2);
            ctx.closePath();
            ctx.fill();
          }
          return;
        }

        // Platform body (bridges draw individual planks instead)
        if (!p.isBridge) {
          ctx.fillStyle = pType.color;
          ctx.fillRect(drawX, drawY, p.w, p.h);

          // Top surface highlight
          ctx.fillStyle = pType.highlight;
          ctx.fillRect(drawX, drawY, p.w, 3);
        }

        // Crumbling platforms: crack lines when timer active
        if (p.crumble) {
          // Faint crack pattern (always visible to hint at fragility)
          ctx.strokeStyle = p.crumbleTimer >= 0 ? 'rgba(255,80,40,0.6)' : 'rgba(0,0,0,0.25)';
          ctx.lineWidth = p.crumbleTimer >= 0 ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(drawX + p.w * 0.2, drawY);
          ctx.lineTo(drawX + p.w * 0.35, drawY + p.h * 0.6);
          ctx.lineTo(drawX + p.w * 0.5, drawY + p.h);
          ctx.moveTo(drawX + p.w * 0.6, drawY);
          ctx.lineTo(drawX + p.w * 0.75, drawY + p.h * 0.5);
          ctx.stroke();
          // Warn tint when crumbling
          if (p.crumbleTimer >= 0) {
            ctx.fillStyle = `rgba(255,60,30,${Math.min(0.35, p.crumbleTimer * 0.007)})`;
            ctx.fillRect(drawX, drawY, p.w, p.h);
          }
        }

        // Type-specific decorations
        if (p.type === 'bamboo' && !p.crumble) {
          ctx.strokeStyle = '#3a6a3a';
          ctx.lineWidth = 1;
          for (let bx = drawX + 15; bx < drawX + p.w - 10; bx += 20) {
            ctx.beginPath();
            ctx.moveTo(bx, drawY);
            ctx.lineTo(bx, drawY + p.h);
            ctx.stroke();
          }
        } else if (p.type === 'stone' && !p.crumble) {
          ctx.strokeStyle = 'rgba(50,50,50,0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(drawX + p.w * 0.3, drawY + 2);
          ctx.lineTo(drawX + p.w * 0.3, drawY + p.h - 2);
          ctx.moveTo(drawX + p.w * 0.6, drawY + 2);
          ctx.lineTo(drawX + p.w * 0.6, drawY + p.h - 2);
          ctx.stroke();
        }

        // Moving platforms: subtle glow + direction arrows
        if (p.moving) {
          ctx.shadowColor = '#4af';
          ctx.shadowBlur = 6;
          ctx.strokeStyle = 'rgba(80,180,255,0.5)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(drawX, drawY, p.w, p.h);
          ctx.shadowBlur = 0;
          // Small horizontal arrow indicators on sides
          ctx.fillStyle = 'rgba(80,180,255,0.45)';
          // Left arrow
          ctx.beginPath();
          ctx.moveTo(drawX - 3, drawY + p.h / 2);
          ctx.lineTo(drawX + 4, drawY + p.h / 2 - 4);
          ctx.lineTo(drawX + 4, drawY + p.h / 2 + 4);
          ctx.closePath(); ctx.fill();
          // Right arrow
          ctx.beginPath();
          ctx.moveTo(drawX + p.w + 3, drawY + p.h / 2);
          ctx.lineTo(drawX + p.w - 4, drawY + p.h / 2 - 4);
          ctx.lineTo(drawX + p.w - 4, drawY + p.h / 2 + 4);
          ctx.closePath(); ctx.fill();
        }

        // Ink outline
        drawInkOutline(ctx, [
          { x: drawX, y: drawY },
          { x: drawX + p.w, y: drawY },
          { x: drawX + p.w, y: drawY + p.h },
          { x: drawX, y: drawY + p.h },
        ], { color: INK.inkMedium, width: 1.5, wobble: 1 });

        // Support posts (only for floating non-special platforms, not bridges)
        if (!p.isBridge && !p.moving && !p.crumble && p.y < GROUND - 30) {
          ctx.fillStyle = pType.color;
          ctx.fillRect(drawX + 4, drawY + p.h, 4, 8);
          ctx.fillRect(drawX + p.w - 8, drawY + p.h, 4, 8);
        }

        // Bridge — elaborate rope bridge with posts, planks, and rope rails
        if (p.isBridge) {
          const postH = 28; // rope post height above deck
          const ropeSag = 8; // how much rope sags in the middle
          const plankCount = Math.floor(p.w / 10);

          // Vertical rope posts at both ends
          ctx.fillStyle = '#5a3a1a';
          ctx.fillRect(drawX - 2, drawY - postH, 5, postH + 2);
          ctx.fillRect(drawX + p.w - 3, drawY - postH, 5, postH + 2);
          // Post caps (carved knobs)
          ctx.fillStyle = '#7a5a2a';
          ctx.beginPath();
          ctx.arc(drawX + 0.5, drawY - postH - 2, 3.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(drawX + p.w - 0.5, drawY - postH - 2, 3.5, 0, Math.PI * 2);
          ctx.fill();

          // Top rope rails (left and right catenary)
          for (const ropeY of [drawY - postH + 2, drawY - postH + 10]) {
            ctx.strokeStyle = '#6a4a2a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(drawX, ropeY);
            ctx.quadraticCurveTo(drawX + p.w / 2, ropeY + ropeSag, drawX + p.w, ropeY);
            ctx.stroke();
            // Rope texture (thin highlight)
            ctx.strokeStyle = 'rgba(180,150,100,0.3)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(drawX, ropeY - 1);
            ctx.quadraticCurveTo(drawX + p.w / 2, ropeY + ropeSag - 1, drawX + p.w, ropeY - 1);
            ctx.stroke();
          }

          // Vertical rope ties from rail to deck
          ctx.strokeStyle = '#5a4020';
          ctx.lineWidth = 1;
          const tieSpacing = p.w / (plankCount / 2);
          for (let tx = drawX + tieSpacing; tx < drawX + p.w - 5; tx += tieSpacing) {
            const t = (tx - drawX) / p.w;
            const sag1 = (drawY - postH + 2) + ropeSag * 4 * t * (1 - t);
            ctx.beginPath();
            ctx.moveTo(tx, sag1);
            ctx.lineTo(tx, drawY);
            ctx.stroke();
          }

          // Individual wooden planks (replace solid fill)
          ctx.fillStyle = '#8b6914';
          for (let i = 0; i < plankCount; i++) {
            const px = drawX + i * (p.w / plankCount) + 1;
            const pw = (p.w / plankCount) - 2;
            // Slight vertical offset for unevenness
            const wobble = Math.sin(i * 2.3) * 0.8;
            ctx.fillStyle = i % 3 === 0 ? '#7a5a10' : (i % 3 === 1 ? '#8b6914' : '#9a7a20');
            ctx.fillRect(px, drawY + wobble, pw, p.h - 1);
            // Plank gap line
            ctx.strokeStyle = 'rgba(0,0,0,0.3)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(px + pw, drawY + wobble);
            ctx.lineTo(px + pw, drawY + p.h - 1 + wobble);
            ctx.stroke();
          }

          // Worn nail dots on planks
          ctx.fillStyle = 'rgba(60,40,20,0.5)';
          for (let nx = drawX + 8; nx < drawX + p.w - 5; nx += 18) {
            ctx.beginPath();
            ctx.arc(nx, drawY + 3, 1, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(nx + 2, drawY + p.h - 4, 1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      });

      // === UPDATE AND RENDER PARTICLES ===
      particles.update();
      particles.render(ctx, 0);  // Canvas already translated by -camX, so don't subtract again

      // Spawn ambient dust occasionally
      if (Math.random() < 0.02) {
        particles.spawn('dust', s.camX + Math.random() * W, 100 + Math.random() * 300);
      }

      // === PERSISTENT CLOUDS ===
      if (stage.clouds) {
        ctx.save();
        stage.clouds.forEach(c => {
          // Update cloud position (parallax: move slower than camera)
          c.x += c.speed;
          if (c.x - s.camX > W + 100) c.x = s.camX - 100 - c.w;
          if (c.x + c.w - s.camX < -100) c.x = s.camX + W + 100;
          const cx = c.x - s.camX * 0.3; // Parallax
          ctx.globalAlpha = c.opacity;
          ctx.fillStyle = '#e8e8e8';
          // Multi-ellipse soft cloud shape
          ctx.beginPath();
          ctx.ellipse(cx, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(cx - c.w * 0.25, c.y + 2, c.w * 0.35, c.h * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(cx + c.w * 0.25, c.y + 1, c.w * 0.35, c.h * 0.35, 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // === WEATHER EFFECTS (persistent particle system) ===
      if (theme.weather && stage.weatherParticles) {
        const weather = theme.weather;
        const wp = stage.weatherParticles;
        ctx.save();

        // Dynamic weather event — darken sky slightly during intensity surge
        if (s.weatherEvent) {
          const evtT = s.weatherEvent.timer;
          const totalDur = 480; // approx
          const fadeIn = Math.min(1, (totalDur - evtT) / 90); // 1.5s fade in
          const fadeOut = Math.min(1, evtT / 90); // 1.5s fade out
          const intensity = fadeIn * fadeOut * 0.12;
          ctx.fillStyle = `rgba(0,0,0,${intensity})`;
          ctx.fillRect(s.camX, 0, W, H);
        }

        for (let i = 0; i < wp.length; i++) {
          const p = wp[i];
          // Update particle position
          p.x += p.vx;
          p.y += p.vy;
          p.life--;

          // Recycle dead particles
          if (p.life <= 0 || p.y > H + 10) {
            p.x = s.camX + Math.random() * W;
            p.y = -5 - Math.random() * 30;
            p.life = p.maxLife;
          }
          // Keep particles in visible range
          if (p.x < s.camX - 20) p.x = s.camX + W + Math.random() * 20;
          if (p.x > s.camX + W + 20) p.x = s.camX - Math.random() * 20;

          const screenX = p.x - s.camX;
          const alpha = Math.min(1, p.life / 30);

          switch (weather.type) {
            case 'snow':
              p.x += Math.sin(s.frame * 0.02 + p.phase) * 0.3; // drift
              ctx.fillStyle = `rgba(255,255,255,${(0.5 + Math.sin(p.phase + s.frame * 0.05) * 0.2) * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'rain':
              ctx.strokeStyle = `rgba(135,206,235,${0.35 * alpha})`;
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(screenX, p.y);
              ctx.lineTo(screenX + p.vx * 1.5, p.y + 12);
              ctx.stroke();
              break;
            case 'leaves':
              ctx.fillStyle = ['#e05030', '#ff8040', '#d04020', '#c06020'][Math.floor(p.phase * 10) % 4];
              ctx.save();
              ctx.translate(screenX, p.y);
              ctx.rotate(s.frame * 0.03 + p.phase);
              ctx.beginPath();
              ctx.ellipse(0, 0, 4, 2, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
              break;
            case 'sand':
              ctx.fillStyle = `rgba(222,184,135,${0.2 * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, p.size * 0.5, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'mist':
              ctx.fillStyle = `rgba(255,255,255,${0.06 * alpha})`;
              ctx.beginPath();
              ctx.ellipse(screenX, p.y, 30 + p.size * 10, 12, 0, 0, Math.PI * 2);
              ctx.fill();
              break;
            case 'fireflies':
              const pulse = 0.3 + Math.sin(s.frame * 0.1 + p.phase * 5) * 0.3;
              ctx.fillStyle = `rgba(255,255,136,${pulse * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, 2, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = `rgba(255,255,136,${pulse * 0.3 * alpha})`;
              ctx.beginPath();
              ctx.arc(screenX, p.y, 5, 0, Math.PI * 2);
              ctx.fill();
              break;
          }
        }
        ctx.restore();
      }

      s.scrolls.forEach(sc => { if (!sc.collected) drawScroll(ctx, sc, s.frame); });

      // ── Environmental Hazards Rendering ──
      if (s.hazards) {
        s.hazards.forEach(h => {
          if (h.shattered && h.shatterTimer < 0) return;

          if (h.type === 'barrier' && !h.shattered) {
            // Vocab Barrier: stone wall with hanzi carved on it
            const bx = h.x, by = h.y, bw = h.w, bh = h.h;
            // Shadow
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.fillRect(bx + 3, by + 3, bw, bh);
            // Stone body
            const stoneGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
            stoneGrad.addColorStop(0, '#7a6a5a');
            stoneGrad.addColorStop(0.5, '#5a4a3a');
            stoneGrad.addColorStop(1, '#4a3a2a');
            ctx.fillStyle = stoneGrad;
            ctx.fillRect(bx, by, bw, bh);
            // Crack lines
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(bx + 4, by + bh * 0.3);
            ctx.lineTo(bx + bw - 4, by + bh * 0.35);
            ctx.moveTo(bx + 2, by + bh * 0.65);
            ctx.lineTo(bx + bw - 2, by + bh * 0.7);
            ctx.stroke();
            // Top bevel
            ctx.fillStyle = 'rgba(255,255,255,0.08)';
            ctx.fillRect(bx, by, bw, 3);
            // Element color glow at top
            if (h.element) {
              ctx.fillStyle = h.element.glowColor || 'rgba(200,150,50,0.3)';
              ctx.fillRect(bx - 2, by - 2, bw + 4, 4);
            }
            // Hanzi text on barrier
            if (h.vocab) {
              const hanzi = h.vocab.hanzi;
              const fontSize = hanzi.length <= 2 ? 14 : 10;
              ctx.save();
              ctx.translate(bx + bw / 2, by + bh / 2);
              ctx.rotate(-Math.PI / 2); // vertical text orientation
              ctx.font = `bold ${fontSize}px "Noto Serif SC", serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = 'rgba(0,0,0,0.4)';
              ctx.fillText(hanzi, 1, 1);
              ctx.fillStyle = '#fff';
              ctx.fillText(hanzi, 0, 0);
              ctx.restore();
            }
          }

          if (h.type === 'boulder' && h.triggered && !h.shattered) {
            // Rolling boulder with hanzi
            ctx.save();
            ctx.translate(h.x, h.y);
            // Boulder shadow (drawn before rotation so it stays flat on the ground)
            ctx.fillStyle = 'rgba(0,0,0,0.2)';
            ctx.beginPath();
            ctx.ellipse(3, h.radius + 4, h.radius * 0.9, 4, 0, 0, Math.PI * 2);
            ctx.fill();
            // Apply rotation for the boulder body and texture
            ctx.rotate(h.rotation);
            // Boulder body
            const boulderGrad = ctx.createRadialGradient(-h.radius * 0.3, -h.radius * 0.3, 0, 0, 0, h.radius);
            boulderGrad.addColorStop(0, '#9a8a7a');
            boulderGrad.addColorStop(0.6, '#6a5a4a');
            boulderGrad.addColorStop(1, '#4a3a2a');
            ctx.fillStyle = boulderGrad;
            ctx.beginPath();
            ctx.arc(0, 0, h.radius, 0, Math.PI * 2);
            ctx.fill();
            // Stone texture lines
            ctx.strokeStyle = 'rgba(0,0,0,0.15)';
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.arc(0, 0, h.radius * 0.6, 0.3, 2.1);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(0, 0, h.radius * 0.4, 3.5, 5.2);
            ctx.stroke();
            // Hanzi text on boulder
            if (h.vocab) {
              const hanzi = h.vocab.hanzi;
              const fontSize = hanzi.length <= 2 ? Math.min(16, h.radius) : Math.min(10, h.radius * 0.6);
              ctx.rotate(-h.rotation); // un-rotate for readable text
              ctx.font = `bold ${fontSize}px "Noto Serif SC", serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = 'rgba(0,0,0,0.4)';
              ctx.fillText(hanzi, 1, 1);
              ctx.fillStyle = '#fff';
              ctx.fillText(hanzi, 0, 0);
            }
            ctx.restore();
          }

          // Shatter animation
          if (h.shatterTimer >= 0 && h.shatterTimer < 30) {
            const t = 1 - h.shatterTimer / 30;
            const cx = h.type === 'boulder' ? h.x : h.x + h.w / 2;
            const cy = h.type === 'boulder' ? h.y : h.y + h.h / 2;
            ctx.globalAlpha = 1 - t;
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.beginPath();
            ctx.arc(cx, cy, 20 + t * 30, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          }
        });
      }

      s.enemies.forEach(e => {
        ctx.save(); // anchor save — restored in finally so leaked inner saves + clips can't escape
        try { // per-enemy error isolation — one bad enemy can't kill the whole frame
        if (e.hp <= 0 && !e.dying) return;
        // During last stand, still draw all enemies (they're frozen, not vanished)

        // 3-phase death animation: flash → dissolve → burst
        if (e.dying) {
          const t = e.deathTimer;
          ctx.save();

          if (t > 40) {
            // Phase 1: Impact flash (frames 45-40) — white flash + scale pop
            const flashT = (45 - t) / 5;
            ctx.globalAlpha = 1;
            const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
            ctx.translate(cx, cy);
            ctx.scale(1 + flashT * 0.12, 1 + flashT * 0.12);
            ctx.translate(-cx, -cy);
            drawEnemy(ctx, e, s.frame, s.skills, s.isReverseStage);
            // White flash overlay
            ctx.globalCompositeOperation = 'lighter';
            ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - flashT)})`;
            ctx.fillRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8);
            ctx.globalCompositeOperation = 'source-over';
          } else if (t > 15) {
            // Phase 2: Dissolve (frames 40-15) — slice displacement + fade
            const dissolveT = 1 - (t - 15) / 25;
            ctx.globalAlpha = 1 - dissolveT * 0.7;
            const sliceH = 4;
            for (let sy = 0; sy < e.h; sy += sliceH) {
              const offset = Math.sin(sy * 0.5 + s.frame * 0.3) * dissolveT * 14;
              ctx.save();
              ctx.beginPath();
              ctx.rect(e.x - 15, e.y + sy, e.w + 30, sliceH);
              ctx.clip();
              ctx.translate(offset, -dissolveT * sy * 0.18);
              drawEnemy(ctx, e, s.frame, s.skills, s.isReverseStage);
              ctx.restore();
            }
            // Continuous rising ink particles
            if (s.frame % 3 === 0) {
              particles.spawn('ink_splash', e.x + Math.random() * e.w, e.y + Math.random() * e.h, {
                vx: (Math.random() - 0.5) * 4, vy: -1 - Math.random() * 3,
                color: ENEMY_TYPES[e.type]?.colors?.robe || '#555', size: 3 + Math.random() * 3,
              });
            }
          } else {
            // Phase 3: Final burst (frames 15-0) — rapid fade + expanding ink wash
            ctx.globalAlpha = (t / 15) * 0.3;
            drawEnemy(ctx, e, s.frame, s.skills, s.isReverseStage);
            const burstT = 1 - t / 15;
            ctx.globalAlpha = 0.35 * (1 - burstT);
            drawInkWash(ctx, e.x + e.w / 2, e.y + e.h / 2, 35 * burstT,
              ENEMY_TYPES[e.type]?.colors?.robe || '#555', 0.3);
          }

          ctx.restore();
          return;
        }

        // Apply twitch offset for electrified enemies
        const drawX = e.x + (e.ticOffset?.x || 0);
        const drawY = e.y + (e.ticOffset?.y || 0);

        // Temporarily modify e.x/e.y for drawing
        const origX = e.x, origY = e.y;
        e.x = drawX; e.y = drawY;

        // === ELITE ENEMY AURA ===
        if (e.isElite) {
          const pulse = 0.15 + Math.sin(s.frame * 0.04) * 0.08;
          const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
          // Pulsing red aura glow
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.shadowColor = '#ff2200';
          ctx.shadowBlur = 20 + Math.sin(s.frame * 0.06) * 8;
          ctx.fillStyle = '#ff2200';
          ctx.beginPath();
          ctx.ellipse(cx, cy, e.w * 0.7, e.h * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // === ATTACK TELEGRAPH VISUAL ===
        if (e.attackState === 'telegraph') {
          const pulse = Math.sin(s.frame * 0.3) * 0.3 + 0.7;
          ctx.save();
          ctx.globalAlpha = pulse;
          ctx.fillStyle = '#ff4444';
          ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('⚠', e.x + e.w / 2, e.y - 18);
          ctx.textAlign = 'left'; ctx.globalAlpha = 1;
          // Red flash on body
          ctx.fillStyle = `rgba(255, 0, 0, ${Math.sin(s.frame * 0.3) * 0.15 + 0.1})`;
          ctx.fillRect(e.x - 2, e.y - 2, e.w + 4, e.h + 4);
          ctx.restore();
        }

        // === STATUS EFFECT VISUAL OVERLAYS ===
        ctx.save();

        // Frozen overlay - blue tint and ice crystals
        if (e.frozen > 0) {
          // Ice aura
          ctx.globalAlpha = 0.3 + Math.sin(s.frame * 0.1) * 0.1;
          ctx.fillStyle = STATUS_EFFECTS.frozen.color;
          ctx.fillRect(e.x - 3, e.y - 3, e.w + 6, e.h + 6);
          ctx.globalAlpha = 1;
        }

        // Burning overlay - flickering orange/red
        if (e.burning > 0) {
          const flicker = Math.sin(s.frame * 0.3) * 0.2 + 0.3;
          ctx.globalAlpha = flicker;
          ctx.fillStyle = STATUS_EFFECTS.burning.color;
          ctx.fillRect(e.x - 2, e.y - 2, e.w + 4, e.h + 4);
          ctx.globalAlpha = 1;
        }

        // Stunned overlay - gray stone effect
        if (e.stunned > 0) {
          ctx.globalAlpha = 0.4;
          ctx.fillStyle = STATUS_EFFECTS.stunned.color;
          ctx.fillRect(e.x - 2, e.y - 2, e.w + 4, e.h + 4);
          ctx.globalAlpha = 1;
        }

        // Electrified - yellow flashes
        if (e.electrified > 0 && e.ticTick > STATUS_EFFECTS.electrified.ticInterval - 5) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = STATUS_EFFECTS.electrified.color;
          ctx.fillRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8);
          ctx.globalAlpha = 1;
        }

        ctx.restore();

        drawEnemy(ctx, e, s.frame, s.skills, s.isReverseStage);

        // Restore original position
        e.x = origX; e.y = origY;

        // === STATUS EFFECT ICONS above enemy ===
        let iconOffset = 0;
        const iconY = e.y - 24;
        const iconSize = 10;
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';

        if (e.burning > 0) {
          ctx.fillStyle = STATUS_EFFECTS.burning.color;
          ctx.fillText('🔥', e.x + e.w / 2 + iconOffset, iconY);
          iconOffset += iconSize;
        }
        if (e.frozen > 0) {
          ctx.fillStyle = STATUS_EFFECTS.frozen.color;
          ctx.fillText('❄', e.x + e.w / 2 + iconOffset, iconY);
          iconOffset += iconSize;
        }
        if (e.stunned > 0) {
          ctx.fillStyle = STATUS_EFFECTS.stunned.color;
          ctx.fillText('💫', e.x + e.w / 2 + iconOffset, iconY);
          iconOffset += iconSize;
        }
        if (e.electrified > 0) {
          ctx.fillStyle = STATUS_EFFECTS.electrified.color;
          ctx.fillText('⚡', e.x + e.w / 2 + iconOffset, iconY);
        }
        ctx.textAlign = 'left';

        // HP bar BELOW enemy
        if (e.type !== 5) {
          const hpBarW = e.isElite ? e.w + 16 : e.w + 4;
          const hpBarX = e.isElite ? e.x - 6 : e.x - 2;
          const hpBarH = e.isElite ? 8 : 6;
          ctx.fillStyle = '#222'; ctx.fillRect(hpBarX, e.y + e.h + 4, hpBarW, hpBarH);
          ctx.fillStyle = e.hp > e.maxHP * .3 ? (e.isElite ? '#ff3333' : '#e74c3c') : '#ff0000';
          ctx.fillRect(hpBarX + 2, e.y + e.h + 6, ((hpBarW - 4) * e.hp) / e.maxHP, hpBarH - 4);
        }
        // Elite title above enemy
        if (e.isElite && e.type !== 5) {
          const titleY = e.y - 28 - (iconOffset > 0 ? 12 : 0);
          ctx.save();
          ctx.font = 'bold 11px "Noto Serif SC", serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = 'rgba(0,0,0,0.7)';
          ctx.fillText(e.eliteTitle, e.x + e.w / 2 + 1, titleY + 1);
          ctx.fillStyle = '#ff4444';
          ctx.shadowColor = '#ff2200';
          ctx.shadowBlur = 6;
          ctx.fillText(e.eliteTitle, e.x + e.w / 2, titleY);
          ctx.restore();
        }
        if (e.state === 'alert' && e.type !== 5) {
          ctx.fillStyle = '#ffcc00'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText('!', e.x + e.w / 2, e.y - 16 - (iconOffset > 0 ? 12 : 0)); ctx.textAlign = 'left';
        }
        // Dialogue bubble
        if (e.showDlg && e.type !== 5) {
          const isNewCry = !encounteredDialoguesRef.current.has(e.dlg.hanzi);
          ctx.font = 'bold 13px sans-serif';
          const tw1 = ctx.measureText(e.dlg.hanzi).width;
          ctx.font = '10px sans-serif';
          const tw2 = ctx.measureText(e.dlg.pinyin).width;
          const dw = Math.max(tw1, tw2) + 28;
          const dx = e.x + e.w / 2 - dw / 2, dy = e.y - 56;
          const alpha = e.dlgDuration < 60 ? e.dlgDuration / 60 : 1;
          ctx.globalAlpha = alpha;
          // Subtle golden glow for uncollected cries
          if (isNewCry) {
            const glowPulse = 0.25 + 0.15 * Math.sin(s.frame * 0.06);
            ctx.save();
            ctx.shadowColor = '#ffd700';
            ctx.shadowBlur = 10 + 4 * Math.sin(s.frame * 0.06);
            ctx.fillStyle = `rgba(255,215,0,${glowPulse})`;
            ctx.beginPath();
            ctx.moveTo(dx + 6, dy); ctx.lineTo(dx + dw - 6, dy); ctx.arc(dx + dw - 6, dy + 6, 6, -Math.PI/2, 0);
            ctx.lineTo(dx + dw, dy + 32); ctx.arc(dx + dw - 6, dy + 32, 6, 0, Math.PI/2);
            ctx.lineTo(dx + 6, dy + 38); ctx.arc(dx + 6, dy + 32, 6, Math.PI/2, Math.PI);
            ctx.lineTo(dx, dy + 6); ctx.arc(dx + 6, dy + 6, 6, Math.PI, -Math.PI/2); ctx.closePath(); ctx.fill();
            ctx.restore();
            ctx.globalAlpha = alpha;
          }
          ctx.fillStyle = 'rgba(0,0,0,0.9)';
          ctx.beginPath();
          ctx.moveTo(dx + 6, dy); ctx.lineTo(dx + dw - 6, dy); ctx.arc(dx + dw - 6, dy + 6, 6, -Math.PI/2, 0);
          ctx.lineTo(dx + dw, dy + 32); ctx.arc(dx + dw - 6, dy + 32, 6, 0, Math.PI/2);
          ctx.lineTo(dx + 6, dy + 38); ctx.arc(dx + 6, dy + 32, 6, Math.PI/2, Math.PI);
          ctx.lineTo(dx, dy + 6); ctx.arc(dx + 6, dy + 6, 6, Math.PI, -Math.PI/2); ctx.closePath(); ctx.fill();
          // Accent bar: golden for new cries, red for collected
          ctx.fillStyle = isNewCry ? '#ffd700' : '#ff6b6b'; ctx.fillRect(dx, dy, dw, 2);
          ctx.fillStyle = 'rgba(0,0,0,0.9)'; ctx.beginPath();
          ctx.moveTo(e.x + e.w / 2 - 5, dy + 38); ctx.lineTo(e.x + e.w / 2 + 5, dy + 38); ctx.lineTo(e.x + e.w / 2, dy + 46); ctx.fill();
          ctx.fillStyle = isNewCry ? '#ffd700' : '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
          ctx.fillText(e.dlg.hanzi, e.x + e.w / 2, dy + 17);
          ctx.fillStyle = isNewCry ? '#ffe680' : '#ccc'; ctx.font = '10px sans-serif';
          ctx.fillText(e.dlg.pinyin, e.x + e.w / 2, dy + 31);
          ctx.textAlign = 'left'; ctx.globalAlpha = 1;
        }
        } catch (eErr) {
          console.error('Enemy draw error:', e?.type, eErr);
        } finally {
          // Pop anchor save (or the most recent leaked inner save on error).
          // If inner saves leaked, some remain on the stack this frame but the
          // frame-start drain loop clears them at the next frame boundary.
          ctx.restore();
          // Force-reset visual properties that leak through the save stack
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.shadowBlur = 0;
        }
      });

      ctx.save(); // anchor save for player
      try {
      if (s.iframes === 0 || s.frame % 4 < 2) {
        const playerPose = getPlayerPose(s.animState, s.animFrame, s.facing);
        drawPlayer(ctx, s.px, s.py, s.facing, s.grounded, s.frame, s.pvx, s.pvy, playerPose);
        // Running dust particles
        if (playerPose.dustSpawn && s.grounded) {
          particles.spawn('dust', s.px + s.pw / 2, s.py + s.ph, { count: 2 });
        }
      }
      } catch (pErr) {
        console.error('Player draw error:', pErr);
      } finally {
        ctx.restore();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.shadowBlur = 0;
      }

      // === LAST STAND — knowledge test overlay ===
      if (s.masterEncounter) {
        const ls = s.masterEncounter;
        const cx = W / 2, cy = H / 2;

        // Dark overlay (screen-space)
        ctx.save();
        ctx.setTransform(dpr * desktopScaleRef.current, 0, 0, dpr * desktopScaleRef.current, 0, 0);
        const introFade = ls.phase === 'intro' ? Math.min(1, ls.timer / 20) : 1;
        const resultFade = ls.phase === 'result' ? Math.max(0, 1 - ls.timer / LAST_STAND.RESULT_FRAMES) : 1;
        const overlayAlpha = introFade * resultFade * 0.65;
        ctx.fillStyle = `rgba(10,0,0,${overlayAlpha})`;
        ctx.fillRect(0, 0, W, H);

        // Red vignette for urgency
        const vig = ctx.createRadialGradient(cx, cy, W * 0.15, cx, cy, W * 0.6);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(120,0,0,${overlayAlpha * 0.5})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (ls.phase === 'intro') {
          // "LAST STAND" title
          const titleAlpha = Math.min(1, ls.timer / 15);
          ctx.globalAlpha = titleAlpha;
          ctx.font = 'bold 22px "Noto Serif SC", serif';
          ctx.fillStyle = '#ff4444';
          ctx.shadowColor = 'rgba(255,0,0,0.6)';
          ctx.shadowBlur = 15;
          ctx.fillText('LAST STAND', cx, cy - 10);
          ctx.shadowBlur = 0;
          ctx.font = '11px "Noto Serif SC", serif';
          ctx.fillStyle = 'rgba(255,200,200,0.8)';
          ctx.fillText('Match each character to survive!', cx, cy + 12);
        } else if (ls.phase === 'testing') {
          const skill = s.skills[ls.currentIdx];
          if (skill) {
            // Question number
            ctx.globalAlpha = 1;
            ctx.font = '10px sans-serif';
            ctx.fillStyle = 'rgba(255,200,200,0.6)';
            ctx.fillText(`${ls.currentIdx + 1} / 4`, cx, cy - 50);

            // Timer bar
            const barW = 120, barH = 3;
            const barX = cx - barW / 2, barY = cy - 42;
            const barFill = ls.questionTimer / LAST_STAND.QUIZ_TIME;
            ctx.fillStyle = 'rgba(255,255,255,0.15)';
            ctx.fillRect(barX, barY, barW, barH);
            ctx.fillStyle = barFill > 0.3 ? '#FFD700' : '#ff4444';
            ctx.fillRect(barX, barY, barW * barFill, barH);

            // Big character (hanzi normally, hanzi+pinyin in reverse since skills show hanzi)
            ctx.font = 'bold 36px "Noto Serif SC", serif';
            ctx.fillStyle = '#fff';
            ctx.shadowColor = 'rgba(255,200,100,0.5)';
            ctx.shadowBlur = 20;
            ctx.fillText(skill.vocab.hanzi, cx, cy);
            ctx.shadowBlur = 0;

            // Hint line — only show english on reverse stages (pinyin would spoil the visual quiz)
            if (s.isReverseStage) {
              ctx.font = '12px "Noto Serif SC", serif';
              ctx.fillStyle = 'rgba(255,200,150,0.7)';
              ctx.fillText(skill.vocab.english.split(/[,;/]/)[0].trim(), cx, cy + 26);
            }

            // Previous results
            for (let i = 0; i < ls.results.length; i++) {
              ctx.fillStyle = ls.results[i] ? '#5f5' : '#f55';
              ctx.font = '12px sans-serif';
              ctx.fillText(ls.results[i] ? '\u2713' : '\u2717', cx - 30 + i * 20, cy + 48);
            }
          }
        } else if (ls.phase === 'result') {
          const alpha = Math.min(1, ls.timer / 15);
          ctx.globalAlpha = alpha * resultFade;
          const correctCount = ls.results.filter(Boolean).length;
          if (ls.success) {
            ctx.font = 'bold 20px "Noto Serif SC", serif';
            ctx.fillStyle = '#5f5';
            ctx.shadowColor = 'rgba(0,255,0,0.4)';
            ctx.shadowBlur = 15;
            ctx.fillText('SURVIVED!', cx, cy - 12);
            ctx.shadowBlur = 0;
            ctx.font = '11px sans-serif';
            ctx.fillStyle = 'rgba(200,255,200,0.8)';
            ctx.fillText(`${correctCount}/4 correct \u2014 HP restored!`, cx, cy + 10);
          } else {
            ctx.font = 'bold 20px "Noto Serif SC", serif';
            ctx.fillStyle = '#f55';
            ctx.shadowColor = 'rgba(255,0,0,0.4)';
            ctx.shadowBlur = 15;
            ctx.fillText('FAILED', cx, cy - 12);
            ctx.shadowBlur = 0;
            ctx.font = '11px sans-serif';
            ctx.fillStyle = 'rgba(255,200,200,0.8)';
            ctx.fillText(`${correctCount}/4 correct \u2014 not enough...`, cx, cy + 10);
          }
          // Show result dots
          for (let i = 0; i < ls.results.length; i++) {
            ctx.fillStyle = ls.results[i] ? '#5f5' : '#f55';
            ctx.font = '14px sans-serif';
            ctx.fillText(ls.results[i] ? '\u2713' : '\u2717', cx - 30 + i * 20, cy + 32);
          }
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.globalAlpha = 1;
        ctx.restore();
      }

      // Skill projectiles
      s.skillProjectiles.forEach(proj => {
        drawSkillProjectile(ctx, proj, s.frame);
      });

      // Enemy projectiles (kunai, arrows, etc.)
      s.enemyProjectiles.forEach(proj => {
        ctx.save();
        ctx.translate(proj.x, proj.y);
        ctx.rotate(proj.vx > 0 ? 0 : Math.PI);
        if (proj.type === 'arrow') {
          // Arrow shaft
          ctx.fillStyle = '#8a7a50';
          ctx.fillRect(-8, -0.8, 18, 1.6);
          // Arrowhead
          ctx.fillStyle = '#707070';
          ctx.beginPath();
          ctx.moveTo(14, 0); ctx.lineTo(10, -3); ctx.lineTo(10, 3);
          ctx.closePath(); ctx.fill();
          // Fletching
          ctx.fillStyle = '#c03020';
          ctx.beginPath();
          ctx.moveTo(-8, 0); ctx.lineTo(-11, -3); ctx.lineTo(-8, -1);
          ctx.moveTo(-8, 0); ctx.lineTo(-11, 3); ctx.lineTo(-8, 1);
          ctx.fill();
        } else {
          // Kunai (ninja throwing knife)
          ctx.fillStyle = '#444';
          ctx.beginPath();
          ctx.moveTo(8, 0); ctx.lineTo(-4, -3); ctx.lineTo(-4, 3);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#8b4513';
          ctx.fillRect(-6, -1.5, 4, 3);
        }
        ctx.restore();
      });

      } finally { ctx.restore(); } // ← camera restore ALWAYS runs (matches try after camera.apply)

      // Safety net: force screen-space transform for HUD regardless of save/restore stack
      ctx.setTransform(dpr * desktopScaleRef.current, 0, 0, dpr * desktopScaleRef.current, 0, 0);

      // ===== HUD — MODERN MINIMAL FLOATING PILLS =====
      ctx.save(); // anchor save for HUD
      try {
      {
      const mob = isMobileRef.current;
      const tab = isTabletRef.current;
      const sa = safeAreaRef.current;
      const hudPad = (tab ? 12 : mob ? 10 : 8) + sa.left;
      const hudY = (tab ? 12 : mob ? 10 : 8) + sa.top;
      const hudPadR = (tab ? 12 : mob ? 10 : 8) + sa.right;
      const pillR = tab ? 14 : mob ? 12 : 10;

      // Helper: draw rounded pill background
      const drawPill = (px, py, pw, ph, alpha = 0.35) => {
        ctx.fillStyle = `rgba(0,0,0,${alpha})`;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, ph / 2);
        ctx.fill();
      };

      // --- LEFT: HP dots in a pill ---
      const dotR = tab ? 8 : mob ? 5 : 4;
      const dotGap = tab ? 20 : mob ? 14 : 12;
      const hpPillW = s.maxHP * dotGap + (tab ? 18 : mob ? 12 : 10);
      const hpPillH = tab ? 30 : mob ? 22 : 18;
      drawPill(hudPad, hudY, hpPillW, hpPillH);

      for (let i = 0; i < s.maxHP; i++) {
        const cx = hudPad + (tab ? 12 : mob ? 10 : 8) + i * dotGap;
        const cy = hudY + hpPillH / 2;
        if (i < s.hp) {
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fill();
          // Tiny highlight
          ctx.fillStyle = 'rgba(255,255,255,0.4)';
          ctx.beginPath();
          ctx.arc(cx - 1, cy - 1, dotR * 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.15)';
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // --- CENTER: Scroll + Enemy counters side by side ---
      const rem = s.scrolls.filter(sc => !sc.collected).length;
      const tot = s.scrolls.length;
      const collected = tot - rem;
      const scrollsDone = collected >= tot;
      const killedEnemies = s.enemiesKilled || 0;
      const totalEnemies = s.totalEnemyCount || (s.enemies ? s.enemies.length : 0);
      const enemiesDone = !s.isEndless && totalEnemies > 0 && killedEnemies >= totalEnemies;

      const scrollStr = `📜 ${collected}/${tot}`;
      const enemyStr = s.isEndless ? `💀 ${killedEnemies}` : `💀 ${killedEnemies}/${totalEnemies}`;
      ctx.font = tab ? 'bold 17px sans-serif' : mob ? 'bold 13px sans-serif' : 'bold 11px sans-serif';
      const scrollTW = ctx.measureText(scrollStr).width;
      const enemyTW = ctx.measureText(enemyStr).width;
      const counterGap = tab ? 12 : mob ? 8 : 6;
      const scrollPillW = scrollTW + (tab ? 24 : mob ? 18 : 14);
      const enemyPillW = enemyTW + (tab ? 24 : mob ? 18 : 14);
      const counterPillH = tab ? 30 : mob ? 22 : 18;
      const totalCounterW = scrollPillW + counterGap + enemyPillW;
      const scrollPillX = W / 2 - totalCounterW / 2;
      const enemyPillX = scrollPillX + scrollPillW + counterGap;

      // Scroll pill
      drawPill(scrollPillX, hudY, scrollPillW, counterPillH);
      ctx.fillStyle = scrollsDone ? '#4ade80' : '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(scrollStr, scrollPillX + scrollPillW / 2, hudY + counterPillH / 2 + (tab ? 6 : mob ? 4.5 : 4));

      // Enemy pill
      drawPill(enemyPillX, hudY, enemyPillW, counterPillH);
      ctx.fillStyle = enemiesDone ? '#4ade80' : '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(enemyStr, enemyPillX + enemyPillW / 2, hudY + counterPillH / 2 + (tab ? 6 : mob ? 4.5 : 4));
      ctx.textAlign = 'left';

      // Missed warning (below counters)
      if (s.passed.size > 0 && s.frame % 60 < 40) {
        ctx.fillStyle = '#fca5a5';
        ctx.font = tab ? 'bold 14px sans-serif' : mob ? 'bold 10px sans-serif' : 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${s.passed.size} missed`, W / 2, hudY + counterPillH + (tab ? 18 : mob ? 12 : 10));
        ctx.textAlign = 'left';
      }

      // --- RIGHT: Stage pill (no color dot, generous spacing) ---
      const _hskEnabled = getEnabledHskLevels(stageNumRef.current, hskLevelsRef.current);
      const hskLabel = _hskEnabled.size === 3 ? 'HSK1-3' : [..._hskEnabled].sort().map(l => l).join('+');
      const hskPrefix = _hskEnabled.size === 3 ? hskLabel : `HSK${hskLabel}`;
      const stageStr = s.isEndless ? `${hskPrefix}  ∞ W${s.endlessWave || 1}` : `${hskPrefix}  第${stageNumRef.current}關`;
      ctx.font = tab ? 'bold 16px sans-serif' : mob ? 'bold 12px sans-serif' : 'bold 10px sans-serif';
      const stageTW = ctx.measureText(stageStr).width;
      const stagePillW = stageTW + (tab ? 28 : mob ? 24 : 20);
      const stagePillH = tab ? 30 : mob ? 22 : 18;
      const stagePillX = W - hudPadR - stagePillW;
      drawPill(stagePillX, hudY, stagePillW, stagePillH);

      // Stage text (centered in pill)
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.fillText(stageStr, stagePillX + stagePillW / 2, hudY + stagePillH / 2 + (tab ? 5.5 : mob ? 4 : 3.5));
      ctx.textAlign = 'left';

      // === PROGRESS BAR (thin, bottom) ===
      const progH = tab ? 5 : mob ? 3 : 2;
      const progY = H - progH - 1 - sa.bottom;
      const progW = W;
      const progFill = progW * (s.px / s.stageW);

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(0, progY, progW, progH);

      if (progFill > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        ctx.fillRect(0, progY, progFill, progH);
      }
      }

      // ===== SKILL BAR (COMPACT INK BRUSH) — hidden on mobile (touch) and desktop (HTML bar below canvas) =====
      if (false) { // Desktop skill bar moved to HTML; mobile uses touch overlay
      const skillBarH = 30;
      const skillBarY = H - skillBarH - 4 - safeAreaRef.current.bottom;  // Bottom-anchored, just above progress bar
      const skillBarW = 360;
      const skillBarX = W / 2 - skillBarW / 2;

      // Semi-transparent paper background
      ctx.fillStyle = 'rgba(245,240,230,0.85)';
      ctx.fillRect(skillBarX, skillBarY, skillBarW, skillBarH);

      // Brush frame (thin)
      drawBrushFrame(ctx, skillBarX, skillBarY, skillBarW, skillBarH, { strokeWidth: 1.5, color: INK.inkDark });

      const skillSlotW = 82;
      const skillSlotH = 24;
      s.skills.forEach((sk, i) => {
        const sx = skillBarX + 6 + i * 88;
        const sy = skillBarY + 3;
        const elem = sk.element;
        const onCooldown = sk.cooldown > 0;
        const cdRatio = onCooldown ? sk.cooldown / SKILL_COOLDOWN : 0;
        const isCharging = s.chargingSkill === i;

        // Skill slot background
        ctx.fillStyle = onCooldown ? INK.paperDark : (isCharging ? '#fff8e8' : INK.paperLight);
        ctx.fillRect(sx, sy, skillSlotW, skillSlotH);

        // Element-colored glow (subtle)
        if (!onCooldown) {
          drawInkWash(ctx, sx + skillSlotW / 2, sy + skillSlotH / 2, isCharging ? 35 : 25, elem.glowColor, isCharging ? 0.35 : 0.15);
        }

        // Border
        ctx.strokeStyle = onCooldown ? INK.inkLight : elem.color;
        ctx.lineWidth = onCooldown ? 1 : (isCharging ? 2.5 : 1.5);
        ctx.strokeRect(sx, sy, skillSlotW, skillSlotH);

        // Key number (compact circle)
        ctx.fillStyle = onCooldown ? INK.inkLight : elem.color;
        ctx.beginPath();
        ctx.arc(sx + 9, sy + skillSlotH / 2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sk.key, sx + 9, sy + skillSlotH / 2 + 3);

        // Skill label (pinyin normally, hanzi in reverse stages)
        const skillLabel = s.isReverseStage ? sk.vocab.hanzi : sk.vocab.pinyin;
        const skillFont = s.isReverseStage ? '"Noto Serif SC", serif' : 'sans-serif';
        ctx.fillStyle = onCooldown ? INK.inkLight : INK.inkSolid;
        let labelFontSize = s.isReverseStage ? 13 : 11;
        ctx.font = `bold ${labelFontSize}px ${skillFont}`;
        while (labelFontSize > 8 && ctx.measureText(skillLabel).width > 55) {
          labelFontSize--;
          ctx.font = `bold ${labelFontSize}px ${skillFont}`;
        }
        ctx.fillText(skillLabel, sx + 46, sy + skillSlotH / 2 + 4);
        ctx.textAlign = 'left';

        // === CHARGE INDICATOR (when holding skill key) ===
        if (isCharging && s.chargeStart > 0) {
          const chargeTime = Date.now() - s.chargeStart;
          const chargeProgress = Math.min(1, chargeTime / 600);
          const chargeLevel = chargeTime > 600 ? 3 : (chargeTime > 200 ? 2 : 1);

          // Charge bar below slot
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(sx, sy + skillSlotH, skillSlotW, 4);
          const chargeColors = ['#aaa', elem.color, '#ffdd00', '#fff'];
          ctx.fillStyle = chargeColors[chargeLevel];
          ctx.fillRect(sx, sy + skillSlotH, skillSlotW * chargeProgress, 4);

          // Pulsing glow at max charge
          if (chargeLevel === 3) {
            const pulse = Math.sin(s.frame * 0.3) * 0.3 + 0.7;
            ctx.strokeStyle = `rgba(255,255,255,${pulse})`;
            ctx.lineWidth = 2.5;
            ctx.strokeRect(sx - 1, sy - 1, skillSlotW + 2, skillSlotH + 6);
          }
        }

        // Cooldown bar (bottom edge of slot)
        if (onCooldown) {
          const barH = 3;
          const barY = sy + skillSlotH - barH;
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(sx, barY, skillSlotW, barH);
          ctx.fillStyle = elem.color;
          ctx.fillRect(sx, barY, skillSlotW * cdRatio, barH);
          ctx.fillStyle = 'rgba(40,40,60,0.25)';
          ctx.fillRect(sx, sy, skillSlotW, skillSlotH);
        }
      });
      } // end skill bar (!isMobile)

      // ===== PUSH-TO-TALK LISTENING INDICATOR =====
      if (voiceModeEnabled) {
        ctx.globalAlpha = 0.7 + 0.3 * Math.sin(s.frame * 0.1);
        ctx.fillStyle = 'rgba(50,150,50,0.8)';
        const listenW = 100, listenH = 22;
        const listenX = W / 2 - listenW / 2, listenY = 130;
        ctx.beginPath();
        ctx.roundRect(listenX, listenY, listenW, listenH, 6);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🎤 Listening...', W / 2, listenY + 15);
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }

      // ===== VOICE FEEDBACK (shows recognized word) =====
      if (s.voiceFeedback && s.voiceFeedback.timer > 0) {
        const vf = s.voiceFeedback;
        const vfAlpha = Math.min(1, vf.timer / 20);
        ctx.globalAlpha = vfAlpha;

        const vfX = W / 2;
        const vfY = 160;

        // Background
        ctx.fillStyle = vf.success ? 'rgba(50,150,50,0.9)' : 'rgba(150,50,50,0.9)';
        {
          const rx = vfX - 60, ry = vfY - 20, rw = 120, rh = 45, rr = 8;
          ctx.beginPath();
          ctx.moveTo(rx + rr, ry); ctx.lineTo(rx + rw - rr, ry); ctx.arc(rx + rw - rr, ry + rr, rr, -Math.PI/2, 0);
          ctx.lineTo(rx + rw, ry + rh - rr); ctx.arc(rx + rw - rr, ry + rh - rr, rr, 0, Math.PI/2);
          ctx.lineTo(rx + rr, ry + rh); ctx.arc(rx + rr, ry + rh - rr, rr, Math.PI/2, Math.PI);
          ctx.lineTo(rx, ry + rr); ctx.arc(rx + rr, ry + rr, rr, Math.PI, -Math.PI/2); ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = vf.success ? '#8f8' : '#f88';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Recognized word
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`"${vf.word}"`, vfX, vfY + 2);

        // Status
        ctx.font = '10px sans-serif';
        ctx.fillStyle = vf.success ? '#bfb' : '#fbb';
        ctx.fillText(vf.success ? '✓ 匹配成功!' : '✗ 没有匹配', vfX, vfY + 18);

        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }

      // Scroll banners now rendered as JSX (see below canvas)

      // ===== CINEMATIC OVERLAYS (screen space, after all game rendering) =====
      // Death desaturation overlay
      if (s.deathSequence) {
        const desat = Math.min(1, s.deathFrame / 60) * 0.55;
        ctx.fillStyle = `rgba(15,5,5,${desat})`;
        ctx.fillRect(0, 0, W, H);

        // Red vignette during death
        const vigAlpha = Math.min(0.4, s.deathFrame / 80 * 0.4);
        const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.2, W / 2, H / 2, W * 0.7);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, `rgba(80,0,0,${vigAlpha})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      // Victory golden overlay
      if (s.victoryTimer >= 0 && s.victoryTimer < 90) {
        const glowT = Math.min(1, s.victoryTimer / 30);
        ctx.fillStyle = `rgba(255,240,180,${0.08 * glowT})`;
        ctx.fillRect(0, 0, W, H);
      }

      // ── Nemesis kill flash ──
      if (s.nemesisFlash && s.nemesisFlash.timer > 0) {
        s.nemesisFlash.timer--;
        const t = s.nemesisFlash.timer;
        // Fade in over first 15 frames, hold, fade out over last 30 frames
        const alpha = t > 80 ? Math.min(1, (110 - t) / 15) : t < 30 ? t / 30 : 1;
        const y = H * 0.38;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = 'bold 13px "Noto Serif SC", serif';
        ctx.fillStyle = '#ff4444';
        ctx.shadowColor = 'rgba(255,0,0,0.6)';
        ctx.shadowBlur = 12;
        ctx.fillText(`☠ 敌人克服  ${s.nemesisFlash.word}`, W / 2, y);
        ctx.font = '10px "Noto Serif SC", serif';
        ctx.fillStyle = 'rgba(255,180,180,0.9)';
        ctx.shadowBlur = 0;
        ctx.fillText('NEMESIS DEFEATED', W / 2, y + 18);
        ctx.restore();
        if (s.nemesisFlash.timer <= 0) s.nemesisFlash = null;
      }

      } catch (hudErr) {
        console.error('HUD draw error:', hudErr);
      } finally {
        ctx.restore();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.shadowBlur = 0;
      }

      // ===== STAGE INTRO CARD (tap to start) =====
      // Fade out counter after dismiss
      if (s.stageIntroFade > 0) s.stageIntroFade--;
      if (s.stageIntro || s.stageIntroFade > 0) {
        const fadeIn = s.stageIntro ? Math.min(1, s.frame / 15) : 1; // quick fade in over 0.25s
        const fadeOut = s.stageIntro ? 1 : s.stageIntroFade / 30;   // fade out over 0.5s after dismiss
        const alpha = fadeIn * fadeOut;

        // Darken background
        ctx.fillStyle = `rgba(0,0,0,${0.55 * alpha})`;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const cx = W / 2, cy = H / 2;
        const stageLabel = isEndless ? `Wave ${s.endlessWave || 1}` : `Stage ${stageNumRef.current}`;

        // Stage number (small, above)
        ctx.font = 'bold 11px "Noto Serif SC", serif';
        ctx.fillStyle = 'rgba(200,180,140,0.7)';
        ctx.fillText(stageLabel, cx, cy - 48);

        // Chinese theme name (large calligraphy)
        ctx.font = 'bold 28px "Noto Serif SC", serif';
        ctx.fillStyle = '#f0e6d0';
        ctx.shadowColor = 'rgba(255,200,100,0.4)';
        ctx.shadowBlur = 20;
        ctx.fillText(theme.name, cx, cy - 18);
        ctx.shadowBlur = 0;

        // Pinyin (medium, between Chinese and English)
        ctx.font = '14px "Noto Serif SC", serif';
        ctx.fillStyle = 'rgba(230,190,120,0.85)';
        ctx.fillText(theme.namePy || '', cx, cy + 6);

        // English name (smaller, below)
        ctx.font = '12px "Noto Serif SC", serif';
        ctx.fillStyle = 'rgba(200,180,140,0.65)';
        ctx.fillText(theme.nameEn, cx, cy + 26);

        // Decorative line
        const lineW = 60;
        ctx.strokeStyle = `rgba(200,170,100,${0.3 * alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - lineW, cy + 40); ctx.lineTo(cx + lineW, cy + 40);
        ctx.stroke();

        // "Tap to begin" prompt (only while waiting, pulsing)
        if (s.stageIntro) {
          const pulse = 0.4 + 0.6 * Math.abs(Math.sin(s.frame * 0.04));
          ctx.globalAlpha = alpha * pulse;
          ctx.font = '11px sans-serif';
          ctx.fillStyle = 'rgba(200,180,140,0.9)';
          ctx.fillText(isMobile ? 'Tap to begin' : 'Press any key to begin', cx, cy + 62);
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.restore();
      }

      // Screen fade (smooth transitions — canvas + UI overlay)
      screenFade.update();
      screenFade.draw(ctx, W, H);
      if (uiFadeRef.current) uiFadeRef.current.style.opacity = screenFade.alpha;

      } catch (err) {
        console.error('Game loop error:', err);
        // Nuclear safety: drain save stack + reset all canvas state
        try {
          for (let _d = 0; _d < 64; _d++) ctx.restore();
          ctx.setTransform(dpr * desktopScaleRef.current, 0, 0, dpr * desktopScaleRef.current, 0, 0);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'rgba(0,0,0,0)';
          ctx.filter = 'none';
        } catch (_) {}
      }
      scheduleNext();
    };
    scheduleNext();
    return () => { aborted = true; if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // stageNum and hskLevels removed from deps — read via refs to avoid
  // tearing down the RAF loop mid-gameplay (causes canvas corruption).
  // Same pattern as srsMapRef (commit b12ba61).
  }, [gameState]);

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
  if (isMobile && isPortrait && gameState !== 'menu' && gameState !== 'hskSelect' && gameState !== 'intro' && gameState !== 'vocabulary' && gameState !== 'stats' && gameState !== 'voiceChat' && gameState !== 'sentenceForge' && gameState !== 'forgeSpiceSelect' && gameState !== 'visions') {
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

  // ============================================================
  // INTRO STORY SCREEN
  // ============================================================
  if (gameState === 'intro') {
    const storyPages = [
      [
        'The year is 1555.',
        '',
        'Along the coast of Ming Dynasty China, terror reigns. The Wōkòu \u2014 ruthless smuggler bands posing as Japanese pirates \u2014 have burned villages, plundered trade routes, and left the coastal provinces in ruins.',
        '',
        'The Emperor of Japan, shamed by these outlaws who sail under his flag, makes a fateful decision.',
      ],
      [
        'He summons his finest warrior: Kōkin (光刃), "The Luminous Blade."',
        '',
        '"Cross the sea. Learn the language of our neighbors. Only then can you tell friend from foe, and restore honor to both our nations."',
        '',
        'Armed with his katana and an iron will, Kōkin sets sail for China \u2014 where every character he masters becomes a weapon in the fight ahead.',
      ],
    ];
    return (
      <div
        className="w-screen h-[100dvh] flex flex-col items-center justify-center"
        style={{
          background: '#000',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}
      >
        <IntroStoryScreen
          pages={storyPages}
          onDone={() => {
            if (introLines?.skills) setStageSkills(introLines.skills);
            setIntroLines(null);
            setGameState('skillSelect');
          }}
        />
      </div>
    );
  }

  if (gameState === 'skillSelect') {
    const allFlipped = flippedCards.slice(0, stageSkills.length).every(Boolean);
    const handleFlip = (i) => {
      if (!flippedCards[i]) {
        const next = [...flippedCards];
        next[i] = true;
        setFlippedCards(next);
        // Play word audio on first flip
        if (stageSkills[i]?.vocab?.hanzi) speakChinese(stageSkills[i].vocab.hanzi);
      }
    };
    return (
      <div className="w-screen h-[100dvh] flex flex-col items-center justify-center select-none overflow-hidden"
        style={{
          background: 'radial-gradient(ellipse at 50% 30%, #1a2744 0%, #0f172a 50%, #0a0e1a 100%)',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}>
        {/* Header */}
        <div className="text-center mb-4" style={{ animation: 'fadeInUp 0.8s ease-out' }}>
          <h1 className="text-xl md:text-2xl font-bold text-amber-400/90 mb-1" style={{ fontFamily: '"Noto Serif SC", serif', letterSpacing: '0.05em' }}>
            {isEndless ? '∞ 無盡模式' : `第 ${stageNum} 關`}
          </h1>
          <span className="text-[10px] md:text-xs px-3 py-0.5 bg-amber-900/40 text-amber-300/80 rounded-full font-medium border border-amber-700/30">
            {isEndless ? 'Review' : (() => { const e = getEnabledHskLevels(stageNum, hskLevels); return e.size === 3 ? 'HSK 1-3' : `HSK ${[...e].sort().join('+')}`; })()}
          </span>
          {!isEndless && stageNum >= 8 && stageNum % 4 === 0 && (
            <span className="text-[10px] md:text-xs px-2 py-0.5 bg-purple-900/40 text-purple-300/80 rounded-full font-medium border border-purple-700/30 ml-1">⟲ Reverse</span>
          )}
        </div>

        {/* Instruction */}
        <p className="text-stone-500 text-xs md:text-sm lg:text-sm mb-4 tracking-wide" style={{ animation: 'fadeInUp 1s ease-out 0.2s both' }}>
          {allFlipped ? 'Ready for battle' : 'Tap each card to study your skills'}
        </p>

        {/* Skill cards — 3D flip */}
        <div className="flex flex-row flex-wrap items-center justify-center gap-3 md:gap-4 px-3 mb-6">
          {stageSkills.map((skill, i) => {
            const isFlipped = flippedCards[i];
            const isLgDesktop = !isMobile && typeof window !== 'undefined' && window.innerWidth >= 1024;
            const cardW = isMobile ? 100 : (isLgDesktop ? 160 : 130);
            const cardH = isMobile ? 140 : (isLgDesktop ? 210 : 170);
            return (
              <div
                key={i}
                onClick={() => {
                  if (flippedCards[i]) {
                    // Re-tap: replay audio
                    if (stageSkills[i]?.vocab?.hanzi) speakChinese(stageSkills[i].vocab.hanzi);
                  } else {
                    handleFlip(i);
                  }
                }}
                style={{
                  width: `${cardW}px`, height: `${cardH}px`,
                  perspective: '600px',
                  cursor: 'pointer',
                  animation: `fadeInUp 0.6s ease-out ${0.15 * i + 0.3}s both`,
                }}
              >
                <div style={{
                  width: '100%', height: '100%',
                  position: 'relative',
                  transformStyle: 'preserve-3d',
                  transition: 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)',
                  transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
                }}>
                  {/* FRONT — hanzi only */}
                  <div style={{
                    position: 'absolute', inset: 0,
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    background: 'linear-gradient(145deg, #1e293b 0%, #0f172a 100%)',
                    border: `2px solid ${skill.element.color}55`,
                    borderRadius: '12px',
                    display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center',
                    boxShadow: `0 4px 24px ${skill.element.color}22, inset 0 1px 0 rgba(255,255,255,0.05)`,
                  }}>
                    {/* Element badge */}
                    <div style={{
                      position: 'absolute', top: '8px', left: '8px',
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: `${skill.element.color}cc`,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '12px', color: 'white',
                      fontFamily: '"Noto Serif SC", serif',
                      boxShadow: `0 2px 6px ${skill.element.color}44`,
                    }}>
                      {skill.element.name}
                    </div>
                    {/* Key number */}
                    <div style={{
                      position: 'absolute', top: '8px', right: '8px',
                      fontSize: '11px', color: 'rgba(255,255,255,0.25)',
                      fontWeight: 'bold',
                    }}>
                      {skill.key}
                    </div>
                    {/* Front text — hanzi (normal) or English (reverse) */}
                    {(() => {
                      const isReverse = !isEndless && stageNum >= 8 && stageNum % 4 === 0;
                      if (isReverse) {
                        // Show English on front for reverse stages
                        let eng = skill.vocab.english.split(/[,;]/)[0].replace(/^to /, '').trim();
                        if (eng.length > 14) eng = eng.slice(0, 12) + '…';
                        const fs = eng.length <= 5 ? (isMobile ? 18 : (isLgDesktop ? 28 : 22)) : eng.length <= 10 ? (isMobile ? 14 : (isLgDesktop ? 22 : 17)) : (isMobile ? 11 : (isLgDesktop ? 17 : 13));
                        return (
                          <div style={{
                            fontSize: `${fs}px`,
                            fontFamily: 'sans-serif',
                            fontWeight: 'bold',
                            color: '#e2e8f0',
                            textShadow: `0 0 20px ${skill.element.color}44`,
                            lineHeight: 1.3,
                            textAlign: 'center',
                            padding: '0 6px',
                          }}>
                            {eng}
                          </div>
                        );
                      }
                      const len = skill.vocab.hanzi.length;
                      const base = isMobile ? 36 : (isLgDesktop ? 54 : 44);
                      const fs = len <= 1 ? base : len === 2 ? base * 0.85 : len === 3 ? base * 0.6 : base * 0.48;
                      return (
                        <div style={{
                          fontSize: `${fs}px`,
                          fontFamily: '"Noto Serif SC", serif',
                          color: '#e2e8f0',
                          textShadow: `0 0 20px ${skill.element.color}44`,
                          lineHeight: 1.2,
                          letterSpacing: len >= 3 ? '0.05em' : '0',
                          textAlign: 'center',
                        }}>
                          {skill.vocab.hanzi}
                        </div>
                      );
                    })()}
                    {/* Subtle tap hint */}
                    <div style={{
                      position: 'absolute', bottom: '10px',
                      fontSize: '9px', color: 'rgba(255,255,255,0.2)',
                      letterSpacing: '0.1em',
                    }}>
                      TAP
                    </div>
                  </div>

                  {/* BACK — full info revealed */}
                  <div style={{
                    position: 'absolute', inset: 0,
                    backfaceVisibility: 'hidden',
                    WebkitBackfaceVisibility: 'hidden',
                    transform: 'rotateY(180deg)',
                    background: `linear-gradient(145deg, #f8f6f0 0%, #ede8dc 100%)`,
                    border: `2px solid ${skill.element.color}`,
                    borderRadius: '12px',
                    display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center',
                    padding: '8px 6px',
                    boxShadow: `0 4px 24px ${skill.element.color}33, inset 0 1px 0 rgba(255,255,255,0.8)`,
                  }}>
                    {/* Element badge */}
                    <div style={{
                      position: 'absolute', top: '8px', left: '8px',
                      width: '22px', height: '22px', borderRadius: '50%',
                      background: skill.element.color,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '12px', color: 'white',
                      fontFamily: '"Noto Serif SC", serif',
                      boxShadow: `0 2px 6px ${skill.element.color}66`,
                    }}>
                      {skill.element.name}
                    </div>
                    {/* Key number */}
                    <div style={{
                      position: 'absolute', top: '8px', right: '8px',
                      fontSize: '11px', fontWeight: 'bold',
                      color: skill.element.color,
                    }}>
                      {skill.key}
                    </div>
                    {/* Back content — reveal */}
                    {(() => {
                      const isReverse = !isEndless && stageNum >= 8 && stageNum % 4 === 0;
                      const len = skill.vocab.hanzi.length;
                      const base = isReverse ? (isMobile ? 32 : (isLgDesktop ? 48 : 38)) : (isMobile ? 28 : (isLgDesktop ? 44 : 34));
                      const fs = len <= 1 ? base : len === 2 ? base * 0.85 : len === 3 ? base * 0.6 : base * 0.48;
                      return (
                        <>
                          <div style={{
                            fontSize: `${fs}px`,
                            fontFamily: '"Noto Serif SC", serif',
                            color: isReverse ? skill.element.color : '#1e293b',
                            lineHeight: 1.2,
                            letterSpacing: len >= 3 ? '0.05em' : '0',
                            textAlign: 'center',
                            textShadow: isReverse ? `0 0 8px ${skill.element.color}44` : 'none',
                          }}>
                            {skill.vocab.hanzi}
                          </div>
                          <div style={{
                            fontSize: isMobile ? '13px' : (isLgDesktop ? '18px' : '15px'),
                            fontWeight: 'bold', color: isReverse ? '#1e293b' : skill.element.color,
                            marginTop: '4px',
                          }}>
                            {skill.vocab.pinyin}
                          </div>
                          {!isReverse && (
                            <div style={{
                              fontSize: isMobile ? '10px' : (isLgDesktop ? '15px' : '12px'),
                              color: '#64748b', marginTop: '2px',
                            }}>
                              {skill.vocab.english}
                            </div>
                          )}
                        </>
                      );
                    })()}
                    {/* Speaker hint */}
                    <div style={{
                      position: 'absolute', bottom: '6px', right: '8px',
                      fontSize: '10px', color: '#94a3b8', opacity: 0.5,
                    }}>🔊</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Begin button — only active when all flipped */}
        <div className="flex flex-col items-center gap-2" style={{ animation: 'fadeInUp 0.6s ease-out 0.9s both' }}>
          <button
            onClick={() => {
              if (!allFlipped) return;
              if (!musicEngine.initialized) musicEngine.init();
              if (!isEndless) saveGame(stageNum, srsMap);
              initState(stageSkills);
              setGameState('playing');
              setTimeout(() => canvasRef.current?.focus(), 100);
            }}
            style={{
              padding: '12px 44px',
              background: allFlipped ? 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)' : '#374151',
              color: allFlipped ? 'white' : '#6b7280',
              fontSize: '17px', fontWeight: 'bold',
              borderRadius: '10px', border: 'none',
              cursor: allFlipped ? 'pointer' : 'not-allowed',
              boxShadow: allFlipped ? '0 4px 20px rgba(220,38,38,0.5)' : 'none',
              transition: 'all 0.4s ease',
              fontFamily: '"Noto Serif SC", serif',
              letterSpacing: '0.05em',
            }}
          >
            {allFlipped ? 'Start' : `Study ${flippedCards.filter(Boolean).length}/${stageSkills.length}`}
          </button>
        </div>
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

  // ── Daily Visions launcher — shared by recommendation button, mode picker, post-stage nudge ──
  const startDailyVisions = (currentSrsMap = srsMap) => {
    const studiedCount = Object.keys(currentSrsMap).filter(k => currentSrsMap[k]?.lastSeen > 0).length;
    const result = buildDailyQueue(ALL_VOCAB, currentSrsMap, newWordsPerDay);
    const withGrammar = injectGrammarBatch(result.batches || [], studiedCount);
    const usedBatches = withGrammar && withGrammar.length > 0 ? withGrammar : result.batches;
    if (!usedBatches || usedBatches.length === 0) return false;
    const allCards = []; const boundaries = []; let idx = 0;
    for (const b of usedBatches) {
      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
      allCards.push(...b.cards);
      idx += b.cards.length;
    }
    setVisionsDueCount(result.dueCount);
    setVisionsNewCount(result.newCount);
    setVisionsSmartMix(true); setVisionsBatches(boundaries); setVisionsBatchIndex(0);
    setVisionsMode(boundaries[0].mode); setVisionsCards(allCards); setVisionsIndex(0);
    setVisionsFlipped(false); setVisionsTransitioning(false); setVisionsResults([]);
    setVisionsFamilyExpanded(false); setVisionsConfusExpanded(false); setVisionsUnlockAnim(null);
    setVisionsDrillIntro(null); setVisionsSessionPlan(true);
    visionsAutoPlayRef.current = -1; visionsCardStartRef.current = Date.now();
    setGameState('visions');
    return true;
  };

  // ============================================================
  // MENU SCREEN
  // ============================================================
  if (gameState === 'menu') {
    const savedGame = loadGame();
    const studiedWords = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
    const canEndless = studiedWords >= 15;
    const canForge = studiedWords >= 50;
    const isNewUser = studiedWords === 0;

    // Menu action with auto-fullscreen
    const menuAction = (fn) => () => { tryFullscreen(); fn(); };

    const now = Date.now();

    // ── Daily streak ─────────────────────────────────────────────
    const todayStr = new Date().toLocaleDateString('en-CA');
    let streakCount = 0;
    try {
      const s = JSON.parse(localStorage.getItem('hanzi_streak') || '{"count":0,"lastDate":""}');
      const yd = new Date(); yd.setDate(yd.getDate() - 1);
      const yesterdayStr = yd.toLocaleDateString('en-CA');
      if (s.lastDate === todayStr) {
        streakCount = s.count;
      } else if (s.lastDate === yesterdayStr && s.count > 0) {
        streakCount = s.count; // carry forward; will bump on session start
      }
      // else: streak broken, stays 0
    } catch { streakCount = 0; }

    // ── Queue counts ─────────────────────────────────────────────
    const reviewCount = canEndless
      ? Object.values(srsMap).filter(entry => {
          if (!entry) return false;
          return ['recall', 'recognition', 'listening'].some(sk => {
            const s = entry[sk];
            return s && s.lastSeen > 0 && s.nextReview != null && s.nextReview <= now;
          });
        }).length
      : 0;
    const newWordCount = canEndless
      ? Object.values(srsMap).filter(entry => entry?.recall?.lastSeen > 0 && (entry.recall.repetitions || 0) <= 1).length
      : 0;
    const sessionDoneToday = canEndless && reviewCount === 0;

    // ── Start Visions ────────────────────────────────────────────
    const startVisions = () => {
      try {
        const s = JSON.parse(localStorage.getItem('hanzi_streak') || '{"count":0,"lastDate":""}');
        const yd = new Date(); yd.setDate(yd.getDate() - 1);
        const yesterdayStr = yd.toLocaleDateString('en-CA');
        let newCount;
        if (s.lastDate === todayStr) newCount = s.count;
        else if (s.lastDate === yesterdayStr && s.count > 0) newCount = s.count + 1;
        else newCount = 1;
        localStorage.setItem('hanzi_streak', JSON.stringify({ count: newCount, lastDate: todayStr }));
      } catch {}
      const smartResult = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, null, { nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN, phoneticsUnlocked: stageNum > 1, tonePairs: stageNum > 1 ? getTonePairs(VOCAB_BY_ID) : null, soundConfusionPairs: stageNum > 1 ? getSoundConfusionPairs(VOCAB_BY_ID) : null, sandhiUnlocked: stageNum > 3, sandhiPairs: stageNum > 3 ? getSandhiPairs(VOCAB_BY_ID) : null, sandhiRules: stageNum > 3 ? getSandhiRules(VOCAB_BY_ID) : null, collocationPairs: COLLOCATION_PAIRS, confusableMap: CONFUSABLE_MAP, radicalDefs: RADICAL_DEFS, getRadicalsForChar });
      const smartBatches = injectGrammarBatch(smartResult.batches || [], studiedWords);
      if (!smartBatches || smartBatches.length === 0) {
        setVisionsMode(null); setVisionsCards([]); setVisionsIndex(0); setVisionsFlipped(false);
        setVisionsTransitioning(false); setVisionsResults([]); visionsAutoPlayRef.current = -1;
        setGameState('visions'); return;
      }
      const allCards = []; const boundaries = []; let idx = 0;
      for (const b of smartBatches) { boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length }); allCards.push(...b.cards); idx += b.cards.length; }
      setVisionsSmartMix(true); setVisionsBatches(boundaries); setVisionsBatchIndex(0);
      setVisionsMode(boundaries[0].mode); setVisionsCards(allCards); setVisionsIndex(0);
      setVisionsFlipped(false); setVisionsTransitioning(false); setVisionsResults([]);
      setVisionsFamilyExpanded(false); setVisionsConfusExpanded(false); setVisionsUnlockAnim(null);
      setVisionsDrillIntro(null); setVisionsSessionPlan(true);
      visionsAutoPlayRef.current = -1; visionsCardStartRef.current = Date.now();
      setGameState('visions');
    };

    // ── Start Journey ────────────────────────────────────────────
    const startJourney = () => {
      if (savedGame) {
        setIsEndless(false); setSrsMap(savedGame.srsMap); setStageNum(savedGame.stageNum);
        if (savedGame.hskLevels) setHskLevels(savedGame.hskLevels);
        masterUsedThisGame.current = false;
        const skills = selectStageSkills(ALL_VOCAB, savedGame.srsMap, savedGame.stageNum, savedGame.hskLevels);
        setStageSkills(skills); setGameState('skillSelect');
      } else {
        setIsEndless(false); clearSave(); setSrsMap({}); setStageNum(1); setHskLevels(null);
        masterUsedThisGame.current = false; setGameState('hskSelect');
      }
    };

    return (
      <div className="w-screen h-[100dvh] relative flex flex-col items-center overflow-hidden"
        style={{ background: '#2c1810', padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)' }}
        onClick={tryFullscreen}>

        {/* Layered background — warm rice paper with ink wash atmosphere */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #3d2418 0%, #2a1a12 35%, #1f1510 65%, #2d1c14 100%)' }} />
          <div className="absolute" style={{ width: '70%', height: '80%', top: '-15%', right: '-10%', background: 'radial-gradient(ellipse, rgba(180,50,30,0.12) 0%, transparent 65%)', transform: 'rotate(-15deg)' }} />
          <div className="absolute" style={{ width: '50%', height: '60%', bottom: '-10%', left: '-5%', background: 'radial-gradient(ellipse, rgba(200,160,50,0.08) 0%, transparent 60%)' }} />
          <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'1\'/%3E%3C/svg%3E")' }} />
          <div className="absolute opacity-[0.04]" style={{ width: '2px', height: '40%', top: '30%', left: '8%', background: 'linear-gradient(to bottom, transparent, #c8a050, transparent)' }} />
          <div className="absolute opacity-[0.03]" style={{ width: '1px', height: '50%', top: '20%', right: '12%', background: 'linear-gradient(to bottom, transparent, #a06030, transparent)' }} />
          <div className="absolute opacity-[0.025]" style={{ width: '180px', height: '180px', bottom: '10%', right: '8%', border: '3px solid #b03020', borderRadius: '50%' }} />
        </div>

        {/* Top-right utility buttons */}
        <div className="absolute z-20 flex flex-col items-center gap-2" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', right: 'calc(12px + env(safe-area-inset-right, 0px))' }}>
          <button onClick={() => setShowSettings(true)} className="w-9 h-9 flex items-center justify-center rounded-full" style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '16px', lineHeight: 1 }}>☀</button>
          <button onClick={(e) => { e.stopPropagation(); setShowNews(true); }} className="w-9 h-9 flex items-center justify-center rounded-full" style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '15px', lineHeight: 1 }} title="What's New">📰</button>
          <button onClick={(e) => { e.stopPropagation(); setFeedbackSource('menu'); setFeedbackCardCtx(null); setShowFeedback(true); setFeedbackText(''); setFeedbackSent(false); }} className="w-9 h-9 flex items-center justify-center rounded-full" style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '15px', lineHeight: 1 }} title="Send Feedback">💬</button>
        </div>

        {/* User indicator — top left */}
        {user ? (
          <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(14px + env(safe-area-inset-top, 0px))', left: 'calc(14px + env(safe-area-inset-left, 0px))' }}>
            {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
            <span style={{ fontSize: '10px', color: '#8a7560' }}>{user.displayName?.split(' ')[0]}</span>
            <button onClick={() => { signOutUser(); setIsGuest(false); }} style={{ fontSize: '10px', color: '#6a5540', padding: 0, border: 'none', background: 'transparent' }}>Sign out</button>
          </div>
        ) : isGuest ? (
          <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(14px + env(safe-area-inset-top, 0px))', left: 'calc(14px + env(safe-area-inset-left, 0px))' }}>
            <span style={{ fontSize: '10px', color: '#6a5540' }}>Guest</span>
            <button onClick={() => { setIsGuest(false); signInWithGoogle().then(() => setIsGuest(false)).catch(e => console.warn('Sign-in failed:', e)); }} style={{ fontSize: '10px', color: '#c8a050', padding: 0, border: 'none', background: 'transparent' }}>Sign in</button>
          </div>
        ) : null}

        {/* ── MAIN CONTENT — single centered column ── */}
        <div className="relative z-10 flex flex-col items-center w-full flex-1 overflow-y-auto" style={{ paddingTop: 'max(52px, calc(48px + env(safe-area-inset-top, 0px)))', paddingBottom: 'max(56px, calc(52px + env(safe-area-inset-bottom, 0px)))', paddingLeft: '24px', paddingRight: '60px' }}>
          <div className="flex flex-col items-center w-full max-w-sm md:max-w-md lg:max-w-lg">

            {/* ── Title ── */}
            <div className="text-center" style={{ marginBottom: streakCount > 0 || studiedWords > 0 ? '20px' : '32px' }}>
              {fontReady && (
                <h1 style={{ fontFamily: "'Zhi Mang Xing', cursive", fontSize: isPortrait ? '64px' : '88px', lineHeight: 1, color: '#e8c868', textShadow: '0 2px 28px rgba(200,160,60,0.4), 0 0 70px rgba(200,160,60,0.15)', letterSpacing: '0.05em', marginBottom: '6px' }}>
                  汉字侠
                </h1>
              )}
              <p style={{ fontFamily: '"Cinzel", serif', fontSize: '10px', letterSpacing: '0.35em', color: '#6a5030', textTransform: 'uppercase' }}>
                Hanzi Samurai
              </p>
            </div>

            {/* ── Streak + stats — returning user ── */}
            {streakCount > 0 ? (
              <div className="flex items-center gap-5" style={{ padding: '8px 22px', background: 'rgba(0,0,0,0.2)', borderRadius: '22px', border: '1px solid rgba(200,160,80,0.1)', marginBottom: '20px' }}>
                <div className="flex flex-col items-center" style={{ gap: '1px' }}>
                  <span style={{ fontSize: '14px', lineHeight: 1 }}>🔥</span>
                  <span style={{ fontSize: '22px', fontWeight: '800', color: '#e8c868', lineHeight: 1, letterSpacing: '-0.02em' }}>{streakCount}</span>
                  <span style={{ fontSize: '7px', color: '#5a4a2a', letterSpacing: '0.14em', textTransform: 'uppercase' }}>day streak</span>
                </div>
                <div style={{ width: '1px', height: '34px', background: '#2a1e10' }} />
                <div className="flex flex-col items-center" style={{ gap: '1px' }}>
                  <span style={{ fontSize: '22px', fontWeight: '800', color: '#a0b8cc', lineHeight: 1, letterSpacing: '-0.02em' }}>{studiedWords}</span>
                  <span style={{ fontSize: '7px', color: '#5a4a2a', letterSpacing: '0.14em', textTransform: 'uppercase' }}>words known</span>
                </div>
              </div>
            ) : studiedWords > 0 ? (
              <p style={{ fontSize: '11px', color: '#5a4a38', marginBottom: '18px', letterSpacing: '0.06em' }}>{studiedWords} words known</p>
            ) : null}

            {/* ── Hero CTA — Today's session ── */}
            {isNewUser ? (
              /* First-timer: journey is the entry point */
              <button
                onClick={menuAction(startJourney)}
                className="w-full text-left rounded-xl"
                style={{ background: 'linear-gradient(140deg, #7a1a18, #a32020)', border: '2px solid #b83828', padding: '18px 20px', boxShadow: '0 4px 28px rgba(160,30,20,0.28), inset 0 1px 0 rgba(255,200,180,0.06)', animation: 'gentlePulse 2.4s ease-in-out infinite', cursor: 'pointer' }}
              >
                <div style={{ fontSize: '8px', color: '#d06050', letterSpacing: '0.22em', textTransform: 'uppercase', fontFamily: 'Cinzel, serif', marginBottom: '7px', opacity: 0.8 }}>開始 · Begin</div>
                <div style={{ fontSize: '20px', fontWeight: '800', color: '#f5e6d0', marginBottom: '4px', lineHeight: 1.1 }}>Start learning</div>
                <div style={{ fontSize: '12px', color: 'rgba(245,230,208,0.5)', lineHeight: 1.3 }}>Your first lesson awaits</div>
              </button>
            ) : canEndless && !sessionDoneToday ? (
              /* Returning user with reviews due */
              <button
                onClick={menuAction(startVisions)}
                className="w-full text-left rounded-xl"
                style={{ background: 'linear-gradient(140deg, #160d30, #1e1240)', border: '2px solid #5028a0', padding: '18px 20px', boxShadow: '0 4px 32px rgba(80,40,160,0.28), inset 0 1px 0 rgba(180,140,255,0.04)', cursor: 'pointer' }}
              >
                <div style={{ fontSize: '8px', color: '#8050d0', letterSpacing: '0.22em', textTransform: 'uppercase', fontFamily: 'Cinzel, serif', marginBottom: '7px', opacity: 0.9 }}>今日練習</div>
                <div style={{ fontSize: '20px', fontWeight: '800', color: '#ddd0f8', marginBottom: '5px', lineHeight: 1.1 }}>Today's Practice</div>
                <div style={{ fontSize: '12px', color: 'rgba(180,160,240,0.6)', lineHeight: 1.3 }}>
                  {reviewCount > 0
                    ? `${reviewCount} review${reviewCount !== 1 ? 's' : ''}${newWordCount > 0 ? ` · ${newWordCount} to cement` : ''}`
                    : newWordCount > 0
                    ? `${newWordCount} words to cement`
                    : 'Mixed practice session'}
                </div>
              </button>
            ) : canEndless && sessionDoneToday ? (
              /* Queue cleared — done state */
              <div
                className="w-full rounded-xl text-center"
                style={{ background: 'linear-gradient(140deg, #0a160a, #0c1c0c)', border: '1px solid #204020', padding: '18px 20px' }}
              >
                <div style={{ fontSize: '20px', color: '#50905a', marginBottom: '5px' }}>✓</div>
                <div style={{ fontSize: '17px', fontWeight: '700', color: '#4a8050' }}>Done for today</div>
                <div style={{ fontSize: '11px', color: '#2a5030', marginTop: '5px', lineHeight: 1.4 }}>
                  {streakCount > 0 ? `🔥 ${streakCount} day streak — come back tomorrow` : 'Come back tomorrow'}
                </div>
              </div>
            ) : (
              /* Visions locked — Journey is the daily path */
              <button
                onClick={menuAction(startJourney)}
                className="w-full text-left rounded-xl"
                style={{ background: 'linear-gradient(140deg, #7a1a18, #a32020)', border: '2px solid #b83828', padding: '18px 20px', boxShadow: '0 4px 28px rgba(160,30,20,0.22), inset 0 1px 0 rgba(255,200,180,0.05)', cursor: 'pointer' }}
              >
                <div style={{ fontSize: '8px', color: '#d06050', letterSpacing: '0.22em', textTransform: 'uppercase', fontFamily: 'Cinzel, serif', marginBottom: '7px', opacity: 0.8 }}>繼續 · Continue</div>
                <div style={{ fontSize: '20px', fontWeight: '800', color: '#f5e6d0', marginBottom: '4px', lineHeight: 1.1 }}>
                  {savedGame ? `Stage ${savedGame.stageNum}` : 'Learn to unlock review'}
                </div>
                <div style={{ fontSize: '12px', color: 'rgba(245,230,208,0.45)', lineHeight: 1.3 }}>
                  {15 - studiedWords} more words to unlock daily practice
                </div>
              </button>
            )}

            {/* ── Forge — secondary ── */}
            <div className="w-full" style={{ marginTop: '10px' }}>
              <button
                onClick={menuAction(() => { if (!canForge) return; setGameState('forge'); })}
                className="w-full text-left rounded-lg"
                style={{
                  background: canForge ? 'linear-gradient(135deg, #0c1828, #0e1e38)' : '#080e18',
                  border: `1px solid ${canForge ? '#283a68' : '#141e2a'}`,
                  padding: '12px 16px',
                  opacity: canForge ? 1 : 0.5,
                  cursor: canForge ? 'pointer' : 'default',
                  boxShadow: canForge ? '0 2px 16px rgba(40,58,104,0.2)' : 'none',
                }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <span style={{ fontSize: '13px', fontWeight: '700', color: canForge ? '#7088bb' : '#2c3848' }}>⚒</span>
                    <div>
                      <span style={{ fontSize: '13px', fontWeight: '700', color: canForge ? '#7088bb' : '#2c3848' }}>Forge</span>
                      <span style={{ fontSize: '10px', color: canForge ? '#3a4e78' : '#1c2432', marginLeft: '7px' }}>Put it to use</span>
                    </div>
                  </div>
                  {!canForge && (
                    <span style={{ fontSize: '9px', color: '#2a3040', letterSpacing: '0.04em' }}>Learn {50 - studiedWords} more words</span>
                  )}
                </div>
              </button>
            </div>

            {/* ── Library — utility link ── */}
            <button
              onClick={menuAction(() => setGameState('vocabulary'))}
              style={{ background: 'none', border: 'none', padding: '6px 10px', marginTop: '10px', fontSize: '12px', color: '#5a6860', letterSpacing: '0.05em', cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.color = '#8a9890'}
              onMouseLeave={e => e.currentTarget.style.color = '#5a6860'}
            >
              📖 Library
            </button>

            {/* Divider */}
            <div style={{ height: '1px', width: '100%', background: 'linear-gradient(90deg, transparent, #2a1e10, transparent)', margin: '14px 0 10px' }} />

            {/* Support developer — quiet */}
            <button
              onClick={() => setShowExternalLinkConfirm(true)}
              style={{ background: 'none', border: 'none', padding: '2px 8px', fontSize: '10px', color: '#5a4828', letterSpacing: '0.06em', cursor: 'pointer' }}
              onMouseEnter={e => e.currentTarget.style.color = '#a07830'}
              onMouseLeave={e => e.currentTarget.style.color = '#5a4828'}
            >
              Support the Developer
            </button>

          </div>
        </div>

        {/* Bottom footer — record · guide · version */}
        <div className="absolute w-full text-center z-10 flex flex-col items-center gap-1" style={{ bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}>
          <div className="flex items-center gap-1">
            <button onClick={menuAction(() => setGameState('stats'))} style={{ fontSize: '11px', color: '#5a4a38', background: 'none', border: 'none', padding: '4px 10px', letterSpacing: '0.06em', cursor: 'pointer' }} onMouseEnter={e => e.currentTarget.style.color = '#8a7050'} onMouseLeave={e => e.currentTarget.style.color = '#5a4a38'}>戰績 Record</button>
            <span style={{ color: '#2a1e10', fontSize: '10px' }}>·</span>
            <button onClick={() => setHowToPlayStep(0)} style={{ fontSize: '11px', color: '#5a4a38', background: 'none', border: 'none', padding: '4px 10px', letterSpacing: '0.06em', cursor: 'pointer' }} onMouseEnter={e => e.currentTarget.style.color = '#8a7050'} onMouseLeave={e => e.currentTarget.style.color = '#5a4a38'}>指南 Guide</button>
          </div>
          <p style={{ fontSize: '9px', color: '#3a2a18', letterSpacing: '0.1em' }}>Accidental Learning • v0.7.2 • {BUILD_HASH}</p>
        </div>

        {/* How to Play overlay */}
        {howToPlayStep !== null && (() => {
          const slides = [
            { icon: '⚔️', title: 'Move & Jump', body: 'Swipe or use arrow keys to move your samurai. Jump over gaps and dodge enemies as you explore each stage — every stage introduces new vocabulary.' },
            { icon: '📜', title: 'Collect Scrolls', body: 'Pick up glowing scrolls scattered across each stage. Each one teaches a new hanzi character with its pinyin and meaning — building your vocabulary word by word.' },
            { icon: '🔥', title: 'Study & Attack', body: 'Before each stage, study your skill cards — each one is a word you\'ve learned. In combat, tap a skill to attack, or hold it down to charge a more powerful strike with a bigger blast radius.' },
            { icon: '🛡️', title: 'Break Shields', body: 'From stage 2, enemies carry shields with Chinese characters. Tap the matching skill to break through, or hold the 🎤 button and say the word aloud in Chinese — speaking the character shatters the shield instantly!' },
            { icon: '💬', title: 'Battle Cries', body: 'From stage 3, enemies shout Chinese phrases mid-combat. Read the phrase carefully, then defeat them — the last phrase they shouted is saved to your collection. Let them speak, study the sentence, then strike!' },
            { icon: '📖', title: 'Vocabulary', body: 'Browse every word and phrase you\'ve collected. Tap any word to see example sentences with pinyin, listen to pronunciation, and track your mastery level. Switch to the Battle Cries tab to review collected phrases.' },
            { icon: '🔮', title: 'Visions', body: 'After studying 15+ words, unlock Visions — Anki-style flashcards with Smart Mix: Active Recall, Recognition, Listening, plus bonus drills like Sentence Cloze, Measure Words, Antonyms, and Grammar rules. Rate each card to update your SRS mastery.' },
            { icon: '⚒', title: 'Forge', body: 'Once you\'ve studied 50+ words, unlock the Forge — practice combining words into sentences. Fill in blanks, arrange word tiles, pick translations, and learn Chinese grammar patterns — all using sentences built from words you\'ve already learned.' },
            { icon: '🍵', title: 'Tea House', body: 'Chat in Chinese with Yun — a friendly local from Chengdu who works at a tea house. She meets you at your level, weaves in words you\'re struggling with, and remembers what you\'ve talked about. Play games like Echo, Finish the Sentence, or What Am I? for structured practice.' },
            { icon: '🧠', title: 'Spaced Repetition', body: 'After each stage, rate how well you remembered each word. The game uses spaced repetition to prioritize words you find harder — so you review what you need most, right when you need it.' },
          ];
          const step = Math.min(howToPlayStep, slides.length - 1);
          const s = slides[step];
          const isLast = step === slides.length - 1;
          return (
            <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(6px)' }} onClick={() => isLast ? setHowToPlayStep(null) : setHowToPlayStep(step + 1)}>
              <div className="flex flex-col items-center text-center px-6 max-w-xs" onClick={e => e.stopPropagation()}>
                {/* Progress dots */}
                <div className="flex gap-1.5 mb-6">
                  {slides.map((_, i) => (
                    <div key={i} className="rounded-full transition-all" style={{ width: i === step ? '16px' : '6px', height: '6px', background: i === step ? '#c8a050' : i < step ? '#8a7050' : '#3a3025' }} />
                  ))}
                </div>
                {/* Icon */}
                <div className="text-4xl mb-3" style={{ animation: 'fadeIn 0.3s ease-out' }}>{s.icon}</div>
                {/* Title */}
                <h3 className="text-xl md:text-2xl font-bold mb-2 tracking-wide" style={{ color: '#e8c868', fontFamily: 'Cinzel, serif', animation: 'fadeIn 0.3s ease-out' }}>{s.title}</h3>
                {/* Body */}
                <p className="text-sm md:text-base leading-relaxed mb-8" style={{ color: '#b0a080', animation: 'fadeIn 0.3s ease-out 0.1s both' }}>{s.body}</p>
                {/* Navigation */}
                <div className="flex items-center gap-3">
                  {step > 0 && (
                    <button onClick={(e) => { e.stopPropagation(); setHowToPlayStep(step - 1); }} className="px-3 py-1.5 rounded text-[11px]" style={{ background: '#3a2a1a', color: '#8a7a6a', border: '1px solid #4a3a2a' }}>
                      ← Back
                    </button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); isLast ? setHowToPlayStep(null) : setHowToPlayStep(step + 1); }} className="px-5 py-1.5 rounded text-xs font-bold" style={{ background: isLast ? '#8a7050' : '#c8a050', color: '#1a1208' }}>
                    {isLast ? 'Got it!' : 'Next →'}
                  </button>
                </div>
                {/* Skip */}
                {!isLast && (
                  <button onClick={(e) => { e.stopPropagation(); setHowToPlayStep(null); }} className="mt-4 text-[10px]" style={{ color: '#5a4a3a', background: 'none', border: 'none', padding: 0 }}>
                    Skip
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Settings modal */}
        {showSettings && (
          <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.75)', backdropFilter: 'blur(4px)' }} onClick={() => setShowSettings(false)}>
            <div className="rounded-xl p-4 lg:p-5 w-72 lg:w-96 max-w-[90vw] max-h-[85dvh] overflow-y-auto" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(200,160,80,0.08)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm lg:text-base font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>Settings</h3>
                <button onClick={() => setShowSettings(false)} className="text-sm lg:text-base" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>

              {/* Volume — separate Music and Sound controls */}
              <div className="mb-3 lg:mb-4 space-y-2 lg:space-y-2.5">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] lg:text-xs font-bold" style={{ color: '#9a8a6a' }}>Audio</label>
                  <button
                    onClick={() => { if (!musicEngine.initialized) musicEngine.init(); setMusicMuted(m => !m); }}
                    className="text-sm lg:text-base" style={{ background: 'none', border: 'none', padding: 0, lineHeight: 1 }}
                  >{musicMuted ? '🔇' : '🔊'}</button>
                </div>
                <div className="flex items-center gap-2 lg:gap-3">
                  <span className="text-[10px] lg:text-xs w-11 lg:w-14 shrink-0" style={{ color: '#d4c4a0' }}>Music</span>
                  <input
                    type="range" min="0" max="100" value={Math.round(musicVolume * 100)}
                    onChange={e => { if (!musicEngine.initialized) musicEngine.init(); setMusicVolume(e.target.value / 100); }}
                    className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                  />
                  <span className="text-[10px] lg:text-xs w-7 lg:w-9 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(musicVolume * 100)}%</span>
                </div>
                <div className="flex items-center gap-2 lg:gap-3">
                  <span className="text-[10px] lg:text-xs w-11 lg:w-14 shrink-0" style={{ color: '#d4c4a0' }}>Effects</span>
                  <input
                    type="range" min="0" max="100" value={Math.round(sfxVolume * 100)}
                    onChange={e => { if (!musicEngine.initialized) musicEngine.init(); setSfxVolume(e.target.value / 100); }}
                    className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                  />
                  <span className="text-[10px] lg:text-xs w-7 lg:w-9 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(sfxVolume * 100)}%</span>
                </div>
                <div className="flex items-center gap-2 lg:gap-3">
                  <span className="text-[10px] lg:text-xs w-11 lg:w-14 shrink-0" style={{ color: '#d4c4a0' }}>Voice</span>
                  <input
                    type="range" min="0" max="100" value={Math.round(voiceVolume * 100)}
                    onChange={e => setVoiceVolume(e.target.value / 100)}
                    className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                  />
                  <span className="text-[10px] lg:text-xs w-7 lg:w-9 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(voiceVolume * 100)}%</span>
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2 lg:space-y-2.5">
                {/* Screen Shake */}
                <div className="flex items-center justify-between">
                  <span className="text-xs lg:text-sm" style={{ color: '#d4c4a0' }}>Screen Shake</span>
                  <button
                    onClick={() => setScreenShakeEnabled(v => !v)}
                    className="w-10 h-5 lg:w-12 lg:h-6 rounded-full relative transition-colors"
                    style={{ background: screenShakeEnabled ? '#5a7a3a' : '#1a120c', padding: 0 }}
                  >
                    <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: screenShakeEnabled ? '22px' : '2px' }} />
                  </button>
                </div>

                {/* Slow-Mo */}
                <div className="flex items-center justify-between">
                  <span className="text-xs lg:text-sm" style={{ color: '#d4c4a0' }}>Slow Motion</span>
                  <button
                    onClick={() => setSlowMoEnabled(v => !v)}
                    className="w-10 h-5 lg:w-12 lg:h-6 rounded-full relative transition-colors"
                    style={{ background: slowMoEnabled ? '#5a7a3a' : '#1a120c', padding: 0 }}
                  >
                    <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: slowMoEnabled ? '22px' : '2px' }} />
                  </button>
                </div>

                {/* Fullscreen */}
                <div className="flex items-center justify-between">
                  <span className="text-xs lg:text-sm" style={{ color: '#d4c4a0' }}>Fullscreen</span>
                  <button
                    onClick={() => {
                      const el = document.documentElement;
                      if (!document.fullscreenElement) {
                        (el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen)?.call(el);
                      } else {
                        (document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen)?.call(document);
                      }
                    }}
                    className="w-10 h-5 rounded-full relative transition-colors"
                    style={{ background: typeof document !== 'undefined' && document.fullscreenElement ? '#5a7a3a' : '#1a120c', padding: 0 }}
                  >
                    <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: typeof document !== 'undefined' && document.fullscreenElement ? '22px' : '2px' }} />
                  </button>
                </div>
              </div>

              {/* New words per day */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] lg:text-xs font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>New Words per Day (Visions)</label>
                <div className="flex items-center gap-1.5">
                  {[3, 5, 10].map(n => (
                    <button
                      key={n}
                      onClick={() => { setNewWordsPerDay(n); try { localStorage.setItem('hanzi_new_per_day', String(n)); } catch {} }}
                      className="flex-1 py-1.5 rounded text-[11px] lg:text-xs font-bold transition-all"
                      style={{
                        background: newWordsPerDay === n ? '#2a1a4a' : '#1a120c',
                        color: newWordsPerDay === n ? '#d0b8f0' : '#5a4a6a',
                        border: `1px solid ${newWordsPerDay === n ? '#7040b0' : '#2a1a12'}`,
                        padding: 0,
                      }}
                    >{n}</button>
                  ))}
                </div>
              </div>

              {/* HSK Vocabulary Levels — cumulative: selecting N enables 1..N */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] lg:text-xs font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Target Level</label>
                <div className="flex items-center gap-1.5 mb-1.5">
                  {[1, 2, 3].map(level => {
                    const isAuto = !hskLevels;
                    const autoMax = getMaxHsk(stageNum);
                    const currentMax = isAuto ? autoMax : (hskLevels[2] ? 3 : hskLevels[1] ? 2 : 1);
                    const isOn = isAuto ? level <= autoMax : level <= currentMax;
                    const isTarget = !isAuto && level === currentMax;
                    return (
                      <button
                        key={level}
                        onClick={() => {
                          // Cumulative: selecting level N enables HSK 1 through N
                          const next = [level >= 1, level >= 2, level >= 3];
                          setHskLevels(next);
                          saveGame(stageNum, srsMap, undefined, next);
                        }}
                        className="flex-1 py-1.5 lg:py-2 rounded text-[11px] lg:text-xs font-bold transition-all"
                        style={{
                          background: isOn ? (level === 1 ? '#2d5a1e' : level === 2 ? '#1e4a5a' : '#5a1e4a') : '#1a120c',
                          color: isOn ? '#e0f0d0' : '#5a4a3a',
                          border: `1px solid ${isTarget ? '#f0e6d0' : isOn ? (level === 1 ? '#4a8a2e' : level === 2 ? '#2e6a8a' : '#8a2e6a') : '#2a1a12'}`,
                          padding: 0,
                        }}
                      >
                        HSK {level}
                      </button>
                    );
                  })}
                </div>
                {hskLevels && (
                  <button
                    onClick={() => { setHskLevels(null); saveGame(stageNum, srsMap, undefined, null); }}
                    className="text-[9px] w-full text-center"
                    style={{ color: '#7a6a52', padding: '2px 0', background: 'none', border: 'none' }}
                  >
                    Reset to auto-progression
                  </button>
                )}
                {!hskLevels && (
                  <p className="text-[9px] text-center" style={{ color: '#5a4a3a' }}>
                    Auto: unlocks levels as you progress
                  </p>
                )}
              </div>

              {/* Account */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] lg:text-xs font-bold block mb-1" style={{ color: '#9a8a6a' }}>Account</label>
                {user ? (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
                      <span className="text-xs" style={{ color: '#d4c4a0' }}>{user.displayName?.split(' ')[0]}</span>
                    </div>
                    <button onClick={() => { signOutUser(); setIsGuest(false); }} className="text-[10px]" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>Sign out</button>
                  </div>
                ) : isGuest ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xs" style={{ color: '#7a6a52' }}>Playing as Guest</span>
                    <button onClick={() => { setShowSettings(false); setIsGuest(false); signInWithGoogle().then(() => setIsGuest(false)).catch(e => console.warn('Sign-in failed:', e)); }} className="text-[10px]" style={{ color: '#c8a050', padding: 0, background: 'none', border: 'none' }}>Sign in with Google</button>
                  </div>
                ) : (
                  <span className="text-xs" style={{ color: '#6a5a42' }}>Not signed in</span>
                )}
              </div>

              {/* New Game — opens a centered modal popup */}
              {savedGame && (
                <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                  <label className="text-[10px] lg:text-xs font-bold block mb-1" style={{ color: '#9a8a6a' }}>Reset Progress</label>
                  <button
                    onClick={() => { setShowNewGameConfirm(true); setEraseConfirmText(''); }}
                    className="text-[10px] lg:text-xs"
                    style={{ color: '#a04040', padding: 0, background: 'none', border: 'none' }}
                  >
                    Start New Game
                  </button>
                  {/* Erase confirmation modal */}
                  {showNewGameConfirm && (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={() => { setShowNewGameConfirm(false); setEraseConfirmText(''); }}>
                      <div
                        className="mx-4 w-full max-w-xs rounded-xl p-5"
                        style={{ background: '#1e1610', border: '1px solid #3a2a1a', animation: 'fadeInUp 0.2s ease-out' }}
                        onClick={e => e.stopPropagation()}
                      >
                        <h3 className="text-sm font-bold mb-2" style={{ color: '#d4442e' }}>Start New Game?</h3>
                        <p className="text-xs mb-4" style={{ color: '#8a7a6a' }}>
                          This will erase all progress ({studiedCount} words, stage {savedGame.stageNum}). Type <strong style={{ color: '#d4442e' }}>erase</strong> to confirm.
                        </p>
                        <input
                          type="text"
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          data-lpignore="true"
                          data-form-type="other"
                          value={eraseConfirmText}
                          onChange={e => setEraseConfirmText(e.target.value.toLowerCase())}
                          placeholder="type erase"
                          className="w-full text-sm px-3 py-2 rounded-lg mb-4"
                          style={{ background: '#0f0a06', color: '#d4c4a0', border: '1px solid #3a2a1a', outline: 'none' }}
                          autoFocus
                        />
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => { setShowNewGameConfirm(false); setEraseConfirmText(''); }}
                            className="text-xs px-4 py-2 rounded-lg"
                            style={{ color: '#8a7a6a', background: '#2a1a12' }}
                          >
                            Cancel
                          </button>
                          <button
                            onClick={() => {
                              if (eraseConfirmText === 'erase') {
                                setShowNewGameConfirm(false);
                                setEraseConfirmText('');
                                setShowSettings(false);
                                setIsEndless(false);
                                clearSave();
                                setSrsMap({});
                                setStageNum(1);
                                setHskLevels(null);
                                masterUsedThisGame.current = false;
                                setGameState('hskSelect');
                              }
                            }}
                            className="text-xs font-bold px-4 py-2 rounded-lg transition-all"
                            style={{
                              background: eraseConfirmText === 'erase' ? '#a52422' : '#2a1a12',
                              color: eraseConfirmText === 'erase' ? '#f5e6d0' : '#5a4a3a',
                            }}
                            disabled={eraseConfirmText !== 'erase'}
                          >
                            Erase & Reset
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Data & Privacy */}
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-[10px] lg:text-xs font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Data &amp; Privacy</label>
                <div className="flex items-center justify-between">
                  <a href="/privacy.html" target="_blank" rel="noopener" className="text-[10px] lg:text-xs" style={{ color: '#7a6a52', textDecoration: 'underline' }}>Privacy Policy</a>
                  {user && (
                    <button
                      onClick={() => {
                        if (window.confirm('This will permanently delete your account and all saved progress. This cannot be undone. Continue?')) {
                          deleteUserData().then(() => {
                            localStorage.removeItem('hanziSamurai_save');
                            setSrsMap({});
                            setStageNum(1);
                            setGameStats(defaultStats());
                            setHskLevels(null);
                            setIsGuest(false);
                            setShowSettings(false);
                            setGameState('menu');
                          }).catch(e => {
                            console.warn('Delete failed:', e);
                            window.alert('Failed to delete data. Please try again or contact hello@alvaroga.com');
                          });
                        }
                      }}
                      className="text-[10px] lg:text-xs"
                      style={{ color: '#a04040', padding: 0, background: 'none', border: 'none' }}
                    >
                      Delete My Data
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* First-open splash overlay — shown once on very first launch */}
        {showIntroSplash && (
          <div
            className="absolute inset-0 z-[200] flex items-center justify-center cursor-pointer"
            style={{ background: 'rgba(18,10,6,0.97)', animation: 'fadeIn 0.6s ease-out' }}
            onClick={() => { try { localStorage.setItem('hanzi_seen_intro', '1'); } catch {} setShowIntroSplash(false); }}
          >
            <div className="text-center px-10 max-w-sm">
              <div style={{ fontFamily: "'Zhi Mang Xing', cursive", fontSize: '72px', color: '#e8c868', textShadow: '0 0 30px rgba(200,160,40,0.8), 0 0 60px rgba(200,160,40,0.4)', lineHeight: 1, letterSpacing: '0.1em', marginBottom: '32px' }}>汉字侠</div>
              <p style={{ fontFamily: "'Cinzel', serif", fontSize: '15px', color: '#d4c4a0', letterSpacing: '0.04em', lineHeight: 1.7 }}>
                Learn Chinese through combat. Fight enemies, collect words, master them from every angle.
              </p>
              <p style={{ marginTop: '40px', fontSize: '10px', color: '#4a3a2a', letterSpacing: '0.3em', textTransform: 'uppercase' }}>Tap to begin</p>
            </div>
          </div>
        )}

        {/* News / Release Notes modal */}
        {showNews && (
          <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowNews(false)}>
            <div className="rounded-xl p-5 w-80 max-w-[90vw] max-h-[80dvh] overflow-y-auto" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>What's New</h3>
                <button onClick={() => setShowNews(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
              </div>

              <div className="space-y-4">
                {/* --- Release entries --- */}
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.8.0</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Mar 2026</span>
                    <span style={{ fontSize: '8px', fontWeight: 'bold', color: '#7040b0', background: 'rgba(112,64,176,0.15)', border: '1px solid rgba(112,64,176,0.3)', borderRadius: '4px', padding: '1px 5px', letterSpacing: '0.05em' }}>NEW</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'AI-recommended next session on home screen',
                      'Visions: smarter card backs — each drill shows only relevant info',
                      'Visions: drill intro screens redesigned (instruction · benefit · connection)',
                      'Library: long-press opens full word detail directly',
                      'Home: smooth animated mode picker',
                      'Android: fullscreen on launch with no jitter',
                      'New everyday spoken Mandarin words (没事, 辛苦了, 超…)',
                      'Multi-skill mastery: recall, recognition, listening, production',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #3a2a1a, transparent)' }} />

                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.7.2</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Feb 2026</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'HSK level selection on new game',
                      'Intro story with typewriter animation',
                      'Improved skill word diversity',
                      'Tutorial hints for new players',
                      'Voice recognition (push-to-talk)',
                      'Feedback & news from main menu',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #3a2a1a, transparent)' }} />

                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.6.0</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Jan 2026</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'Cloud saves with Google sign-in',
                      'SM-2 spaced repetition system',
                      'Endless review mode',
                      'Vocabulary browser with SRS stats',
                      'Stage progression & statistics',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div style={{ height: '1px', background: 'linear-gradient(90deg, transparent, #3a2a1a, transparent)' }} />

                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.5.0</span>
                    <span style={{ fontSize: '9px', color: '#5a4a3a', letterSpacing: '0.05em' }}>Dec 2025</span>
                  </div>
                  <ul className="space-y-1" style={{ paddingLeft: '12px', listStyleType: 'none' }}>
                    {[
                      'Core gameplay: side-scrolling action',
                      'Four elemental skills system',
                      'HSK 1-3 vocabulary (2,194 words)',
                      'Enemy types & boss encounters',
                      'Sound effects & dynamic music',
                    ].map((item, i) => (
                      <li key={i} style={{ fontSize: '10px', color: '#8a7a6a', lineHeight: 1.6, position: 'relative' }}>
                        <span style={{ position: 'absolute', left: '-10px', color: '#5a4a3a' }}>·</span>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================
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
              {/* BATTLE CRIES — hidden; tied to Journey mode. Restore by un-commenting:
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
              {/* BATTLE CRIES count — hidden with Journey. Restore by un-commenting:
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
          /* BATTLE CRIES TAB — hidden with Journey. Restore by un-commenting:
          ) : vocabTab === 'cries' ? (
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
          END BATTLE CRIES */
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
                        const weakestSkill = studied ? getLibraryWeakestSkill(srsMap[v.id]) : null;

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
                            <div className={`font-bold leading-tight ${studied ? 'text-white' : 'text-stone-500'} ${v.hanzi.length <= 2 ? 'text-xl md:text-3xl lg:text-4xl xl:text-5xl' : v.hanzi.length === 3 ? 'text-base md:text-2xl lg:text-3xl xl:text-4xl' : 'text-sm md:text-xl lg:text-2xl xl:text-3xl'}`}>{v.hanzi}</div>
                            <div className={`text-xs md:text-base lg:text-lg xl:text-xl leading-tight truncate ${studied ? 'text-amber-300' : 'text-stone-600'}`}>{v.pinyin}</div>
                            <div className={`text-[10px] md:text-sm lg:text-base xl:text-lg leading-tight truncate ${studied ? 'text-stone-400' : 'text-stone-600'}`}>{v.english}</div>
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
                            {/* Weakest skill badge */}
                            {weakestSkill && (
                              <span
                                className={`absolute bottom-1 left-1 text-[9px] leading-none px-1.5 py-0.5 rounded-full border bg-stone-950/80 ${WEAKEST_SKILL_BADGE[weakestSkill].cls}`}
                                title={`Weakest skill: ${WEAKEST_SKILL_BADGE[weakestSkill].label} — keep drilling!`}
                              >
                                {WEAKEST_SKILL_BADGE[weakestSkill].label}
                              </span>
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
              setVocabDetailTab('use');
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
                    const sibMastery = Math.min(5, Math.floor((sibCard?.repetitions || 0) / 2));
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
                      const antMastery = Math.min(5, Math.floor((antCard?.repetitions || 0) / 2));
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
                      const numMastery = Math.min(5, Math.floor((numCard?.repetitions || 0) / 2));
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
                      const sibMastery = Math.min(5, Math.floor((sibCard?.repetitions || 0) / 2));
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
                    <button onClick={() => speakChinese(dv.hanzi)} className="shrink-0 w-6 h-6 md:w-9 md:h-9 lg:w-11 lg:h-11 rounded-full bg-stone-800/60 hover:bg-stone-700/60 flex items-center justify-center text-stone-300 text-xs md:text-base lg:text-lg transition-colors">🔊</button>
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
                  const skillColors = { recall: 'bg-amber-500', recognition: 'bg-emerald-500', listening: 'bg-cyan-500', production: 'bg-violet-500', phonetics: 'bg-pink-400', writing: 'bg-rose-500' };
                  const now = Date.now();
                  return (
                    <div className="px-4 md:px-6 py-3 md:py-4 space-y-3 md:space-y-4">
                      {/* Skill Radar Chart */}
                      {(() => {
                        const radarSkills = ['recall', 'recognition', 'production', 'writing', 'phonetics', 'listening'];
                        const radarLabels = { recall: 'Recall', recognition: 'Recognition', listening: 'Listening', production: 'Production', phonetics: 'Phonetics', writing: 'Writing' };
                        const radarSub = { recall: '记忆', recognition: '辨认', listening: '听力', production: '产出', phonetics: '拼音', writing: '书写' };
                        const maxInterval = 30 * 24 * 60 * 60 * 1000;
                        const cx = 100, cy = 100, r = 65, labelR = 84.5;
                        const N = radarSkills.length;
                        const ang = i => -Math.PI / 2 + (2 * Math.PI / N) * i;
                        const pt = (i, v) => { const a = ang(i); return [cx + v * r * Math.cos(a), cy + v * r * Math.sin(a)]; };
                        const vals = radarSkills.map(sk => { const d = card?.[sk]; return d?.lastSeen ? Math.min(d.interval / maxInterval, 1) : 0; });
                        const allZero = vals.every(v => v === 0);
                        const ringPts = s => radarSkills.map((_, i) => pt(i, s)).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
                        const dataPts = vals.map((v, i) => pt(i, allZero ? 0 : Math.max(v, 0.03))).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
                        return (
                          <div className="flex flex-col items-center gap-1 pb-1">
                            <svg viewBox="-35 -25 270 250" width="200" height="185" style={{ display: 'block' }}>
                              {[0.25, 0.5, 0.75, 1].map((s, ri) => (
                                <polygon key={ri} points={ringPts(s)} fill="none"
                                  stroke={s === 1 ? 'rgba(100,85,45,0.55)' : 'rgba(70,60,38,0.3)'}
                                  strokeWidth={s === 1 ? 1 : 0.75}
                                  strokeDasharray={s < 1 ? '2.5,2.5' : undefined} />
                              ))}
                              {radarSkills.map((_, i) => { const [ex, ey] = pt(i, 1); return <line key={i} x1={cx} y1={cy} x2={ex} y2={ey} stroke="rgba(70,60,38,0.35)" strokeWidth="0.75" />; })}
                              {allZero
                                ? <circle cx={cx} cy={cy} r="3.5" fill="rgba(52,211,153,0.4)" stroke="rgba(52,211,153,0.7)" strokeWidth="1" />
                                : <>
                                    <polygon points={dataPts} fill="rgba(52,211,153,0.18)" stroke="rgba(52,211,153,0.85)" strokeWidth="1.5" strokeLinejoin="round" />
                                    {vals.map((v, i) => { if (v === 0) return null; const [dx, dy] = pt(i, v); return <circle key={i} cx={dx} cy={dy} r="2.5" fill="rgba(52,211,153,0.9)" />; })}
                                  </>
                              }
                              {radarSkills.map((sk, i) => {
                                const a = ang(i);
                                const lx = cx + labelR * Math.cos(a), ly = cy + labelR * Math.sin(a);
                                const anchor = Math.cos(a) > 0.1 ? 'start' : Math.cos(a) < -0.1 ? 'end' : 'middle';
                                return (
                                  <g key={sk}>
                                    <text x={lx} y={ly - 1} textAnchor={anchor} fontSize="9" fill="rgba(205,175,100,0.92)" fontFamily="system-ui,sans-serif" fontWeight="600">{radarLabels[sk]}</text>
                                    <text x={lx} y={ly + 9} textAnchor={anchor} fontSize="7.5" fill="rgba(125,110,70,0.75)" fontFamily="'Noto Serif SC',serif">{radarSub[sk]}</text>
                                  </g>
                                );
                              })}
                            </svg>
                            {allZero && <p className="text-stone-600 text-[10px] italic text-center -mt-2">Start practicing to see your skill profile</p>}
                          </div>
                        );
                      })()}
                      {/* Per-skill progress */}
                      <div>
                        <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">Skill Progress</p>
                        <div className="space-y-2">
                          {skills.map(sk => {
                            const skData = card?.[sk];
                            const studied = skData && skData.lastSeen;
                            const maxInterval = 30 * 24 * 60 * 60 * 1000;
                            const pct = studied ? Math.min(100, Math.round((skData.interval / maxInterval) * 100)) : 0;
                            const nextReview = studied ? skData.lastSeen + skData.interval : null;
                            const isOverdue = studied && nextReview < now;
                            const timeDiff = studied ? Math.abs(nextReview - now) : null;
                            const hours = timeDiff ? Math.floor(timeDiff / (1000 * 60 * 60)) : 0;
                            const days = Math.floor(hours / 24);
                            const timeStr = days > 0 ? `${days}d` : `${hours}h`;
                            return (
                              <div key={sk} className="flex items-center gap-2">
                                <span className={`text-[11px] md:text-sm w-20 md:w-24 shrink-0 ${studied ? 'text-stone-400' : 'text-stone-600'}`}>{skillLabels[sk]}</span>
                                <div className="flex-1 h-1.5 md:h-2 bg-stone-800 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full ${studied ? skillColors[sk] : 'bg-stone-700'}`} style={{ width: `${pct}%` }} />
                                </div>
                                <span className={`text-[10px] md:text-xs w-16 text-right ${!studied ? 'text-stone-700 italic' : isOverdue ? 'text-rose-400' : 'text-stone-500'}`}>
                                  {!studied ? 'Untouched' : isOverdue ? `${timeStr} ago` : `in ${timeStr}`}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      {/* Stats */}
                      {card && <div>
                        <p className="text-stone-500 text-[11px] md:text-sm uppercase tracking-wider font-bold mb-2">Stats</p>
                        <div className="grid grid-cols-2 gap-2 md:gap-3">
                          <div className="bg-stone-900/50 border border-stone-800/30 rounded-lg px-3 py-2 text-center">
                            <div className="text-white text-sm md:text-lg font-bold">{card.repetitions || 0}</div>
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
      // Update SRS with the rating → recall skill (post-combat review shows English → rate)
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
      // stageNum was already incremented on stage completion, so save current values
      saveGame(stageNum, srsMap);

      // ── Sentence Forge: auto-trigger after review if enough words studied ──
      const studiedCount = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
      const exerciseCount = getExerciseCount(studiedCount);
      if (exerciseCount > 0) {
        const exercises = selectSentenceExercises(srsMap, reviewData, exerciseCount);
        if (exercises.length > 0) {
          setSentenceExercises(exercises);
          setSentenceIndex(0);
          setSentenceResults([]);
          setSentenceForgeMode('postReview');
          setSentenceAnswer(null);
          setSentenceFeedback(null);
          setOrderingPlaced([]);
          setExtensionStep(0); setExtensionStepFeedback(null); setExtensionHadError(false);
          setTransformPlaced([]);
          forgeExerciseStartRef.current = Date.now();
          setGameState('sentenceForge');
          return;
        }
      }

      const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
      setStageSkills(skills);
      setGameState('skillSelect');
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
              The scrolls are returning to you in dreams… almost as if forgetting them was never an option.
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
                <span className="text-green-400 text-[10px] md:text-xs lg:text-sm font-bold">Stage {stageNum - 1}</span>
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
                onClick={() => { saveGame(stageNum, srsMap); setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('menu'); }}
                className="text-stone-600 hover:text-stone-400 text-[10px] md:text-xs lg:text-sm transition-colors"
              >Skip</button>
            </div>

            {/* Main learning area */}
            <div className="flex-1 flex flex-col px-3 overflow-y-auto min-h-0">

              {!reviewRevealed ? (
                /* ===== PRE-REVEAL: large centered hanzi ===== */
                <div
                  className="flex-1 flex flex-col items-center justify-center cursor-pointer select-none"
                  onClick={() => { setReviewRevealed(true); speakChinese(currentWord.hanzi); }}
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
                        <div className="text-xs md:text-base lg:text-lg xl:text-xl text-stone-400 leading-tight truncate">{currentWord.english}</div>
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
                      <button
                        onClick={() => speakChinese(currentWord.hanzi)}
                        className="shrink-0 w-7 h-7 md:w-10 md:h-10 lg:w-12 lg:h-12 rounded-full bg-green-800/40 hover:bg-green-700/50 flex items-center justify-center text-green-200 text-xs md:text-base lg:text-lg transition-colors"
                      >🔊</button>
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
                                <div className="text-[10px] md:text-sm lg:text-base text-stone-500 leading-snug">{ex.en}</div>
                              </div>
                              <button
                                onClick={() => speakChinese(ex.zh)}
                                className="shrink-0 w-5 h-5 md:w-8 md:h-8 lg:w-10 lg:h-10 rounded-full bg-stone-800/50 hover:bg-stone-700/50 flex items-center justify-center text-stone-500 text-[9px] md:text-sm lg:text-base transition-colors"
                              >🔊</button>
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
            <h2 className="text-lg md:text-3xl lg:text-4xl font-bold text-green-400 mb-1">Stage {stageNum - 1} Complete!</h2>
            <p className="text-stone-400 text-xs md:text-base lg:text-lg mb-3">All {reviewData.length} words reviewed</p>
            {/* Grammar unlock notification */}
            {(() => {
              const totalNow = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
              const newGrammar = HSK_GRAMMAR.filter(t => totalNow >= t.wordsRequired && totalNow - reviewData.length < t.wordsRequired);
              if (newGrammar.length === 0) return null;
              return (
                <div className="mb-3 px-4 py-2 rounded-lg bg-green-950/40 border border-green-600/30 text-center max-w-xs">
                  <p className="text-green-400 text-xs font-bold mb-0.5">New Grammar Unlocked!</p>
                  {newGrammar.map(g => <p key={g.id} className="text-green-300/70 text-[11px]">{g.title}</p>)}
                  <p className="text-stone-500 text-[10px] mt-1">Check Visions or Library → Grammar</p>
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
              Next Stage →
            </button>
            <button
              onClick={() => { saveGame(stageNum, srsMap); setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false); setGameState('menu'); }}
              className="mt-2 text-stone-600 hover:text-stone-400 text-[10px] md:text-sm lg:text-base transition-colors"
            >Back to Menu</button>

            {/* Post-stage contextual nudge */}
            {(() => {
              const totalNow = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
              const visionsJustUnlocked = totalNow >= 15 && totalNow - reviewData.length < 15;
              const forgeClose = totalNow >= 40 && totalNow < 50;
              if (visionsJustUnlocked) {
                const goToVisions = () => {
                  setReviewIndex(0); setReviewRatings({}); setReviewRevealed(false);
                  startDailyVisions();
                };
                return (
                  <button onClick={goToVisions} style={{ marginTop: '12px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: '#b090e8', fontSize: '11px', letterSpacing: '0.02em' }}>
                    Visions is now unlocked — test what you learned →
                  </button>
                );
              }
              if (forgeClose) {
                return (
                  <p style={{ marginTop: '12px', color: '#6a5a4a', fontSize: '11px' }}>
                    Forge unlocks in {50 - totalNow} more words
                  </p>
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
        if (newMap[currentCard.id] && isMultiEntry(newMap[currentCard.id])) {
          newMap[currentCard.id] = { ...newMap[currentCard.id], lastDrillType: 'phonetics' };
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
              setVisionsSessionPlan(true); // show session plan between drills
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
              setVisionsSessionPlan(true); // show session plan between drills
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
      } else if (drillType === 'collocation') {
        // Collocation: update recall skill with isContext:true (it's a production/usage test)
        srsBefore = getSkillCard(entryBefore, 'recall');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'recall', rating, { isContext: true, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'recall');
      } else if (drillType === 'writing') {
        // Writing drill: update the writing skill track (meaning-specific — not shared across siblings)
        srsBefore = getSkillCard(entryBefore, 'writing');
        newMap[currentCard.id] = updateSrsSkill(entryBefore, 'writing', rating, { isContext: false, responseTimeMs });
        srsAfter = getSkillCard(newMap[currentCard.id], 'writing');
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
      // Check if mastery level increased → trigger unlock animation
      const masteryBefore = getDisplayMastery(entryBefore);
      const masteryAfter = getDisplayMastery(newMap[currentCard.id]);
      if (masteryAfter > masteryBefore && rating >= 4) {
        setVisionsUnlockAnim({ vocab: currentCard, mastery: masteryAfter });
        setTimeout(() => setVisionsUnlockAnim(null), 2800);
      }
      // Word Discovery: after rating a well-known word ≥4, surface 1-2 unlearned related words
      if (rating >= 4 && masteryAfter >= 3) {
        const candidateMap = new Map(); // id → {vocab, relation}
        const addCandidate = (id, relation) => {
          if (candidateMap.has(id)) return;
          const v = VOCAB_BY_ID[id];
          if (v && !newMap[id]?.lastSeen) candidateMap.set(id, { vocab: v, relation });
        };
        if (ANTONYM_MAP.has(currentCard.id)) ANTONYM_MAP.get(currentCard.id).forEach(id => addCandidate(id, 'antonym of'));
        if (SYNONYM_MAP.has(currentCard.id)) SYNONYM_MAP.get(currentCard.id).forEach(id => addCandidate(id, 'variant of'));
        if (FAMILY_MAP.has(currentCard.id)) FAMILY_MAP.get(currentCard.id).forEach(fam => fam.members.forEach(id => { if (id !== currentCard.id) addCandidate(id, 'related to'); }));
        const candidates = [...candidateMap.values()].sort(() => Math.random() - 0.5);
        if (candidates.length > 0) {
          setVisionsWordDiscovery({ words: candidates.slice(0, 2), fromVocab: currentCard });
          setTimeout(() => setVisionsWordDiscovery(null), 5000);
        }
      }
      ratingCountRef.current += 1;
      if (ratingCountRef.current % 3 === 0) {
        saveGame(stageNum, newMap);
      }
      setSrsMap(newMap);
      setVisionsResults(prev => [...prev, { vocabId: currentCard.id, rating, srsBefore, srsAfter, drillType }]);
      // Save on last card so progress survives if user closes before hitting "Back to Menu"
      if (visionsIndex >= visionsCards.length - 1) saveGame(stageNum, newMap);
      if (visionsIndex < visionsCards.length - 1) {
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
            setVisionsSessionPlan(true); // show session plan between drills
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
    const recognitionCardHeight = 'clamp(148px, 28vh, 210px)'; // smaller — leaves room for MC choice buttons below

    const sessionDone = visionsResults.length >= visionsCards.length && visionsCards.length > 0;
    const currentVocab = visionsCards[visionsIndex] || null;
    const enrichment = getCardEnrichment(currentVocab);
    const antEnrichment = currentVocab?._antonymVocab ? getCardEnrichment(currentVocab._antonymVocab) : null;

    // ── MODE SELECT ──
    if (!visionsMode) {
      // Smart selection: analyze weakest skills across studied vocab
      const smartResult = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, null, { nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN, phoneticsUnlocked: stageNum > 1, tonePairs: stageNum > 1 ? getTonePairs(VOCAB_BY_ID) : null, soundConfusionPairs: stageNum > 1 ? getSoundConfusionPairs(VOCAB_BY_ID) : null, sandhiUnlocked: stageNum > 3, sandhiPairs: stageNum > 3 ? getSandhiPairs(VOCAB_BY_ID) : null, sandhiRules: stageNum > 3 ? getSandhiRules(VOCAB_BY_ID) : null, collocationPairs: COLLOCATION_PAIRS, confusableMap: CONFUSABLE_MAP, radicalDefs: RADICAL_DEFS, getRadicalsForChar });
      const { recommendedMode, skillBreakdown } = smartResult;
      const studiedCountForGrammar = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
      const smartBatches = injectGrammarBatch(smartResult.batches || [], studiedCountForGrammar);
      const totalSmartCards = smartBatches ? smartBatches.reduce((s, b) => s + b.cards.length, 0) : 0;
      const modes = [
        { id: 'activeRecall', icon: '📖', title: 'Active Recall', chineseLabel: '主动回忆', desc: 'English → Hanzi + Pinyin', gradient: 'from-violet-950/60 to-stone-950', skillKey: 'recall', accentColor: 'rgba(139,92,246,0.8)', borderColor: 'rgba(139,92,246,0.2)' },
        { id: 'recognition', icon: '👁️', title: 'Recognition', chineseLabel: '识别', desc: 'Hanzi → Pinyin + English', gradient: 'from-indigo-950/60 to-stone-950', skillKey: 'recognition', accentColor: 'rgba(99,102,241,0.8)', borderColor: 'rgba(99,102,241,0.2)' },
        { id: 'listening', icon: '🎧', title: 'Listening', chineseLabel: '听力', desc: 'Audio → Full Card', gradient: 'from-purple-950/60 to-stone-950', skillKey: 'listening', accentColor: 'rgba(168,85,247,0.8)', borderColor: 'rgba(168,85,247,0.2)' },
      ];
      const modeDescs = { activeRecall: 'Active Recall', recognition: 'Recognition', listening: 'Listening', phonetics: 'Phonetics', charDisc: 'Spot the Diff', measureWord: 'Measure Word', antonym: 'Antonym', cloze: 'Cloze', charMeaning: 'Char Meaning', grammar: 'Grammar', radicalQuiz: 'Components', context: 'In Context', collocation: 'Collocation', writing: 'Writing' };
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
          {/* Great Wall silhouette background — decorative */}
          <div className="absolute inset-0 flex items-end justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true" style={{ zIndex: 0, opacity: 0.06 }}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 200" preserveAspectRatio="xMidYMid meet" width="100%" style={{ display: 'block' }}>
              <path d="M0,180 L0,140 L15,140 L15,120 L25,120 L25,110 L35,110 L35,120 L45,120 L45,140 L60,140 Q80,130 100,118 L100,105 L110,105 L110,95 L120,95 L120,85 L130,85 L130,95 L140,95 L140,105 L155,105 Q175,98 195,88 L195,75 L205,75 L205,65 L215,65 L215,55 L225,55 L225,65 L235,65 L235,75 L250,75 Q270,72 290,70 L290,58 L300,58 L300,48 L310,48 L310,38 L320,38 L320,48 L330,48 L330,58 L345,58 Q365,60 385,65 L385,52 L395,52 L395,42 L405,42 L405,32 L415,32 L415,42 L425,42 L425,52 L440,52 Q460,58 480,68 L480,55 L490,55 L490,45 L500,45 L500,35 L510,35 L510,45 L520,45 L520,55 L535,55 Q555,65 575,78 L575,65 L585,65 L585,55 L595,55 L595,45 L605,45 L605,55 L615,55 L615,65 L630,65 Q650,75 670,88 L670,75 L680,75 L680,65 L690,65 L690,55 L700,55 L700,65 L710,65 L710,75 L725,75 Q745,85 765,98 L765,88 L775,88 L775,78 L785,78 L785,90 L800,95 L800,200 L0,200 Z" fill="#c8a87a"/>
            </svg>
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
            {/* Empty state — no cards due */}
            {totalSmartCards === 0 && studiedCountForGrammar === 0 && (
              <div className="flex flex-col items-center gap-3 text-center py-8">
                <span style={{ fontSize: 'clamp(36px, 8vw, 52px)' }}>⚔️</span>
                <p className="text-amber-400/80 text-sm md:text-base font-semibold" style={{ fontFamily: "'Cinzel', serif", letterSpacing: '0.06em' }}>No Words Yet</p>
                <p className="text-stone-400 text-xs md:text-sm max-w-xs">Play Journey to learn your first words, then come back to drill them here.</p>
                <button onClick={() => setGameState('menu')} className="mt-2 px-5 py-2 text-xs font-medium transition-all hover:brightness-110" style={{ background: 'transparent', color: '#c8a050', border: '1px solid rgba(200,160,80,0.4)', borderRadius: '6px', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}>Back to Menu</button>
              </div>
            )}
            {totalSmartCards === 0 && studiedCountForGrammar > 0 && (
              <div className="flex flex-col items-center gap-2 text-center py-4 mb-1">
                <span style={{ fontSize: 'clamp(28px, 6vw, 40px)' }}>✦</span>
                <p className="text-amber-400/70 text-sm font-semibold" style={{ fontFamily: "'Cinzel', serif", letterSpacing: '0.06em' }}>All Caught Up</p>
                <p className="text-stone-400 text-xs md:text-sm max-w-xs">No reviews are due right now. You can still drill any skill below, or come back later.</p>
              </div>
            )}
            {totalSmartCards > 0 && <p className="text-amber-400/40 text-[10px] md:text-xs mb-2 tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif" }}>Choose your training mode</p>}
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
                  setVisionsDrillIntro(null); setVisionsSessionPlan(true);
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
                    setVisionsDrillIntro({ mode: m.id, skill: m.skillKey });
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
      const ratingLabels = { 0: 'Forgot', 3: 'Barely', 4: 'Got it', 5: 'Obvious' };

      // Compute earliest upcoming review from the SRS map
      const computeNextReview = () => {
        const now = Date.now();
        let earliest = Infinity;
        for (const entry of Object.values(srsMap)) {
          if (!entry) continue;
          for (const sk of ['recall', 'recognition', 'listening', 'production', 'phonetics']) {
            const card = entry[sk];
            if (card && card.nextReview > now) earliest = Math.min(earliest, card.nextReview);
          }
        }
        if (earliest === Infinity) return null;
        const diffMs = earliest - now;
        const diffMins = Math.round(diffMs / 60000);
        const diffHours = Math.round(diffMs / 3600000);
        const diffDays = Math.round(diffMs / 86400000);
        if (diffMins < 60) return `${diffMins}m`;
        if (diffHours < 24) return `${diffHours}h`;
        return `${diffDays}d`;
      };
      const nextReviewIn = computeNextReview();

      return (
        <div className="w-screen flex flex-col relative overflow-hidden" style={{ height: vvHeight ? `${vvHeight}px` : '100dvh', background: '#0f0a06', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          <style>{`
            @keyframes scComplete {
              0%   { opacity: 0; transform: translateY(-8px) scale(0.97); }
              100% { opacity: 1; transform: translateY(0) scale(1); }
            }
            @keyframes scGlow {
              0%, 100% { text-shadow: 0 0 0px rgba(200,160,80,0); }
              50%       { text-shadow: 0 0 18px rgba(200,160,80,0.45); }
            }
            @keyframes scFadeUp {
              from { opacity: 0; transform: translateY(6px); }
              to   { opacity: 1; transform: translateY(0); }
            }
          `}</style>

          {/* Background 完 glyph */}
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none" aria-hidden="true" style={{ zIndex: 0 }}>
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(180px, 45vw, 320px)', color: 'rgba(139,92,246,0.06)', lineHeight: 1, userSelect: 'none' }}>完</span>
          </div>

          {/* ── Hero celebration block ── */}
          <div className="px-4 md:px-8 lg:px-10 pt-4 md:pt-6 pb-3 shrink-0 relative z-10">
            <div className="max-w-lg lg:max-w-2xl mx-auto">
              {/* "Session Complete!" */}
              <div className="text-center mb-3" style={{ animation: 'scComplete 0.5s cubic-bezier(0.34,1.56,0.64,1) both' }}>
                <div className="text-2xl md:text-3xl lg:text-4xl font-black tracking-tight" style={{ fontFamily: "'Cinzel', serif", color: '#c8a050', animation: 'scGlow 2.4s ease-in-out 0.5s infinite' }}>
                  Session Complete
                </div>
              </div>

              {/* Streak + Next review row */}
              <div className="flex items-center justify-center gap-4 md:gap-6" style={{ animation: 'scFadeUp 0.4s ease-out 0.2s both' }}>
                {/* Streak */}
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(251,146,60,0.1)', border: '1px solid rgba(251,146,60,0.25)' }}>
                  <span style={{ fontSize: '18px', lineHeight: 1 }}>🔥</span>
                  <div>
                    <span className="text-orange-300 font-black text-base md:text-lg leading-none">{dailyStreak}</span>
                    <span className="text-orange-400/60 text-[11px] ml-1">{dailyStreak === 1 ? 'day' : 'days'}</span>
                  </div>
                </div>

                {/* Divider */}
                <div style={{ width: '1px', height: '28px', background: 'rgba(200,160,80,0.15)' }} />

                {/* Next review */}
                {nextReviewIn ? (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.2)' }}>
                    <span style={{ fontSize: '15px', lineHeight: 1 }}>⏰</span>
                    <div>
                      <span className="text-violet-300 font-bold text-base md:text-lg leading-none">{nextReviewIn}</span>
                      <span className="text-violet-400/50 text-[11px] ml-1">next review</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(34,197,94,0.07)', border: '1px solid rgba(34,197,94,0.18)' }}>
                    <span style={{ fontSize: '15px', lineHeight: 1 }}>✓</span>
                    <span className="text-green-400/70 text-[11px]">All caught up</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── Stats bar (secondary) ── */}
          <div className="px-4 md:px-8 lg:px-10 py-1.5 shrink-0 relative z-10" style={{ animation: 'scFadeUp 0.4s ease-out 0.35s both' }}>
            <div className="max-w-lg lg:max-w-2xl mx-auto flex items-center justify-between px-1 py-1.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(200,160,80,0.1)' }}>
              <div className="flex gap-3 pl-1">
                {visionsRatingOptions.map(opt => (
                  <div key={opt.value} className="text-center">
                    <div className="text-sm md:text-base font-bold" style={{ color: opt.color }}>{ratingCounts[opt.value]}</div>
                    <div className="text-[9px] text-stone-500">{opt.label}</div>
                  </div>
                ))}
              </div>
              <div className="text-right pr-1">
                <div className="text-xs text-stone-400">Avg <span className="font-bold" style={{ color: '#c8a050' }}>{avgRating}</span><span className="text-stone-500">/5</span></div>
                <div className="text-[10px] text-stone-400">Got it <span className="text-green-400">{masteredCount}</span>/{visionsResults.length}</div>
              </div>
            </div>
          </div>

          {/* ── Scrollable word list ── */}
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

          {/* ── Action buttons ── */}
          <div className="px-4 md:px-8 lg:px-10 py-2.5 md:py-3 shrink-0 relative z-10">
            <div className="max-w-lg lg:max-w-2xl mx-auto flex gap-3">
              <button
                onClick={() => {
                  if (visionsSmartMix) {
                    const _smartR = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, null, { nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN, phoneticsUnlocked: stageNum > 1, tonePairs: stageNum > 1 ? getTonePairs(VOCAB_BY_ID) : null, soundConfusionPairs: stageNum > 1 ? getSoundConfusionPairs(VOCAB_BY_ID) : null, sandhiUnlocked: stageNum > 3, sandhiPairs: stageNum > 3 ? getSandhiPairs(VOCAB_BY_ID) : null, sandhiRules: stageNum > 3 ? getSandhiRules(VOCAB_BY_ID) : null, collocationPairs: COLLOCATION_PAIRS, confusableMap: CONFUSABLE_MAP, radicalDefs: RADICAL_DEFS, getRadicalsForChar });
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
                Practice Again
              </button>
              <button
                onClick={() => {
                  saveGame(stageNum, srsMap);
                  setVisionsMode(null);
                  setVisionsSmartMix(false);
                  setVisionsBatches(null);
                  setGameState('menu');
                }}
                className="flex-1 py-2.5 md:py-3 font-bold text-sm transition-all hover:brightness-110"
                style={{ background: 'rgba(200,160,80,0.08)', color: '#c8a050', border: '1px solid rgba(200,160,80,0.35)', borderRadius: '6px' }}
              >
                Done for Today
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
          {/* Great Wall silhouette background — decorative */}
          <div className="absolute inset-0 flex items-end justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true" style={{ zIndex: 0, opacity: 0.04 }}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 200" preserveAspectRatio="xMidYMid meet" width="100%" style={{ display: 'block' }}>
              <path d="M0,180 L0,140 L15,140 L15,120 L25,120 L25,110 L35,110 L35,120 L45,120 L45,140 L60,140 Q80,130 100,118 L100,105 L110,105 L110,95 L120,95 L120,85 L130,85 L130,95 L140,95 L140,105 L155,105 Q175,98 195,88 L195,75 L205,75 L205,65 L215,65 L215,55 L225,55 L225,65 L235,65 L235,75 L250,75 Q270,72 290,70 L290,58 L300,58 L300,48 L310,48 L310,38 L320,38 L320,48 L330,48 L330,58 L345,58 Q365,60 385,65 L385,52 L395,52 L395,42 L405,42 L405,32 L415,32 L415,42 L425,42 L425,52 L440,52 Q460,58 480,68 L480,55 L490,55 L490,45 L500,45 L500,35 L510,35 L510,45 L520,45 L520,55 L535,55 Q555,65 575,78 L575,65 L585,65 L585,55 L595,55 L595,45 L605,45 L605,55 L615,55 L615,65 L630,65 Q650,75 670,88 L670,75 L680,75 L680,65 L690,65 L690,55 L700,55 L700,65 L710,65 L710,75 L725,75 Q745,85 765,98 L765,88 L775,88 L775,78 L785,78 L785,90 L800,95 L800,200 L0,200 Z" fill="#c8a87a"/>
            </svg>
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
          {/* Great Wall silhouette background — decorative */}
          <div className="absolute inset-0 flex items-end justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true" style={{ zIndex: 0, opacity: 0.04 }}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 200" preserveAspectRatio="xMidYMid meet" width="100%" style={{ display: 'block' }}>
              <path d="M0,180 L0,140 L15,140 L15,120 L25,120 L25,110 L35,110 L35,120 L45,120 L45,140 L60,140 Q80,130 100,118 L100,105 L110,105 L110,95 L120,95 L120,85 L130,85 L130,95 L140,95 L140,105 L155,105 Q175,98 195,88 L195,75 L205,75 L205,65 L215,65 L215,55 L225,55 L225,65 L235,65 L235,75 L250,75 Q270,72 290,70 L290,58 L300,58 L300,48 L310,48 L310,38 L320,38 L320,48 L330,48 L330,58 L345,58 Q365,60 385,65 L385,52 L395,52 L395,42 L405,42 L405,32 L415,32 L415,42 L425,42 L425,52 L440,52 Q460,58 480,68 L480,55 L490,55 L490,45 L500,45 L500,35 L510,35 L510,45 L520,45 L520,55 L535,55 Q555,65 575,78 L575,65 L585,65 L585,55 L595,55 L595,45 L605,45 L605,55 L615,55 L615,65 L630,65 Q650,75 670,88 L670,75 L680,75 L680,65 L690,65 L690,55 L700,55 L700,65 L710,65 L710,75 L725,75 Q745,85 765,98 L765,88 L775,88 L775,78 L785,78 L785,90 L800,95 L800,200 L0,200 Z" fill="#c8a87a"/>
            </svg>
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
        <div className="w-screen flex flex-col relative" style={{ background: '#0f0a06', height: vvHeight ? `${vvHeight}px` : '100dvh', paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'env(safe-area-inset-bottom, 0px)', paddingLeft: 'env(safe-area-inset-left, 0px)', paddingRight: 'env(safe-area-inset-right, 0px)' }}>
          {/* Header */}
          <div className="shrink-0">
            <div className="px-4 md:px-6 lg:px-8 py-2.5">
              <div className="flex items-center gap-3">
                <button onClick={() => { saveGame(stageNum, srsMap); setVisionsMode(null); setVisionsSmartMix(false); setVisionsBatches(null); setVisionsRecoveryCard(null); setGameState('menu'); }} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
                </button>
                <div className="flex items-center gap-2.5">
                  <span className="text-lg md:text-xl lg:text-2xl">✍️</span>
                  <span className="text-sm md:text-base lg:text-xl xl:text-2xl font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: 'rgb(167,139,250)' }}>Writing</span>
                  <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: 'rgba(167,139,250,0.12)', color: 'rgba(167,139,250,0.8)' }}>
                    {batchAnswered}/{batchTotal}
                  </span>
                </div>
              </div>
            </div>
            <div className="w-full" style={{ height: '3px', background: 'rgba(120,113,108,0.15)' }}>
              <div className="h-full transition-all duration-500" style={{ width: `${progress * 100}%`, background: '#c8a050' }} />
            </div>
          </div>
          {/* Card */}
          <div className="flex-1 flex items-center justify-center px-4 md:px-8 max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto w-full">
            <div
              className="w-full rounded-2xl"
              style={{
                height: cardHeight,
                background: '#0c0906',
                border: '1px solid rgba(167,139,250,0.18)',
                boxShadow: '0 0 40px rgba(167,139,250,0.06)',
                opacity: visionsTransitioning ? 0 : 1,
                transition: 'opacity 0.2s ease-out',
              }}
            >
              <WritingCard
                key={`${currentVocab.id}-${visionsIndex}`}
                vocab={currentVocab}
                onResult={(ratingStr) => {
                  const numRating = ratingStr === 'easy' ? 5 : ratingStr === 'good' ? 4 : 2;
                  handleVisionsRate(numRating);
                }}
              />
            </div>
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
          {/* Great Wall silhouette background — decorative */}
          <div className="absolute inset-0 flex items-end justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true" style={{ zIndex: 0, opacity: 0.04 }}>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 200" preserveAspectRatio="xMidYMid meet" width="100%" style={{ display: 'block' }}>
              <path d="M0,180 L0,140 L15,140 L15,120 L25,120 L25,110 L35,110 L35,120 L45,120 L45,140 L60,140 Q80,130 100,118 L100,105 L110,105 L110,95 L120,95 L120,85 L130,85 L130,95 L140,95 L140,105 L155,105 Q175,98 195,88 L195,75 L205,75 L205,65 L215,65 L215,55 L225,55 L225,65 L235,65 L235,75 L250,75 Q270,72 290,70 L290,58 L300,58 L300,48 L310,48 L310,38 L320,38 L320,48 L330,48 L330,58 L345,58 Q365,60 385,65 L385,52 L395,52 L395,42 L405,42 L405,32 L415,32 L415,42 L425,42 L425,52 L440,52 Q460,58 480,68 L480,55 L490,55 L490,45 L500,45 L500,35 L510,35 L510,45 L520,45 L520,55 L535,55 Q555,65 575,78 L575,65 L585,65 L585,55 L595,55 L595,45 L605,45 L605,55 L615,55 L615,65 L630,65 Q650,75 670,88 L670,75 L680,75 L680,65 L690,65 L690,55 L700,55 L700,65 L710,65 L710,75 L725,75 Q745,85 765,98 L765,88 L775,88 L775,78 L785,78 L785,90 L800,95 L800,200 L0,200 Z" fill="#c8a87a"/>
            </svg>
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
        {/* Family — collapsible, collapsed by default */}
        {showFullBack && enrichment.family && (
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
        )}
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-3 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>What is this in Chinese?</p>
          <p className="text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-medium leading-relaxed" style={{ color: '#d4c4a0' }}>{currentVocab.english}</p>
          <p className="text-stone-400 text-sm md:text-base mt-3 tracking-wider">{charCountHint}</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <div className="flex items-center justify-center gap-2 w-full mb-1">
            <div className="w-7 h-7 md:w-8 md:h-8 shrink-0" />
            <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
            <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi); }} className="w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center shrink-0 hover:opacity-100 opacity-50 transition-all" style={{ background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.15)', color: '#c8a050' }}><span className="text-xs md:text-sm">🔊</span></button>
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-3 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>What does this mean?</p>
          <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
        </div>
      );
      backContent = (
        <div className="text-center w-full h-full flex flex-col items-center visions-back-scroll relative" style={{ paddingTop: '32px', paddingBottom: '12px', overflowY: 'auto' }}>
          {frontBadges}
          <div className="flex items-center justify-center gap-2 w-full mb-1">
            <div className="w-7 h-7 md:w-8 md:h-8 shrink-0" />
            <p className={`${hanziSizeClass} font-bold`} style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{currentVocab.hanzi}</p>
            <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi); }} className="w-7 h-7 md:w-8 md:h-8 rounded-full flex items-center justify-center shrink-0 hover:opacity-100 opacity-50 transition-all" style={{ background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.15)', color: '#c8a050' }}><span className="text-xs md:text-sm">🔊</span></button>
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-3 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>What measure word?</p>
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-3 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>What is the opposite?</p>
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
    } else if (visionsMode === 'cloze') {
      // Sentence Cloze drill: fill in the blank
      const sentence = currentVocab._sentence;
      const blankedZh = sentence ? sentence.zh.replace(currentVocab.hanzi, '______') : '';
      frontContent = (
        <div className="text-center px-6 relative w-full h-full flex flex-col items-center justify-center">
          {frontBadges}
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-3 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>Fill in the blank</p>
          <p className="text-xl md:text-2xl lg:text-3xl xl:text-4xl leading-relaxed mb-3" style={{ fontFamily: "'Noto Serif SC', serif", color: '#d4c4a0' }}>{blankedZh}</p>
          {sentence && <p className="text-[13px] md:text-sm lg:text-base text-stone-300 leading-relaxed">{sentence.en}</p>}
          <p className="text-stone-400 text-sm md:text-base mt-3 tracking-wider">{currentVocab.hanzi.length} 字</p>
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-3 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>{ziUnlocked ? 'What does this 字 mean?' : 'What does this character mean?'}</p>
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-2 uppercase tracking-widest font-semibold" style={{ color: gColor.accent, fontFamily: "'Cinzel', serif" }}>Grammar Rule</p>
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
          <p className="text-base md:text-lg lg:text-xl xl:text-2xl mb-4 uppercase tracking-widest font-semibold" style={{ color: enrichment.hskColor, fontFamily: "'Cinzel', serif" }}>Listen and identify</p>
          <button onClick={(e) => { e.stopPropagation(); speakChinese(currentVocab.hanzi); }} className="w-11 h-11 md:w-12 md:h-12 rounded-full flex items-center justify-center mx-auto transition-all hover:opacity-100 opacity-70" style={{ background: 'rgba(200,160,80,0.1)', color: '#c8a050', border: '1px solid rgba(200,160,80,0.2)' }}>
            <span className="text-lg md:text-xl">🔊</span>
          </button>
          <p className="text-stone-400 text-[10px] mt-3 tracking-wider uppercase">Tap to replay</p>
          <p className="text-stone-400 text-sm md:text-base mt-1 tracking-wider">{charCountHint}</p>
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
                  {visionsMode === 'activeRecall' ? 'Active Recall' : visionsMode === 'recognition' ? 'Recognition' : visionsMode === 'cloze' ? 'Sentence Cloze' : visionsMode === 'charMeaning' ? 'Char Meaning' : visionsMode === 'measureWord' ? 'Measure Word' : visionsMode === 'antonym' ? 'Antonym' : visionsMode === 'grammar' ? 'Grammar' : visionsMode === 'phonetics' ? 'Phonetics' : visionsMode === 'charDisc' ? 'Spot Difference' : visionsMode === 'radicalQuiz' ? 'Components' : visionsMode === 'context' ? 'In Context' : visionsMode === 'collocation' ? 'Collocation' : visionsMode === 'writing' ? 'Writing' : 'Listening'}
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
            activeRecall: ['📖', 'Active Recall'],     recognition: ['👁️', 'Recognition'],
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
                  {isFirstView ? 'Today\'s Session' : 'Progress'}
                </p>
                <h2 className="font-bold tracking-[0.12em]"
                  style={{ fontFamily: "'Cinzel', serif", fontSize: 'clamp(22px, 4vw, 48px)', color: '#c8a050',
                    textShadow: '0 0 24px rgba(200,160,80,0.3)' }}>
                  {isFirstView ? 'VISIONS' : `${totalCards > 0 ? Math.round((totalDone / totalCards) * 100) : 0}%`}
                </h2>
                {isFirstView && (visionsDueCount > 0 || visionsNewCount > 0) && (
                  <p className="text-xs md:text-sm mt-2" style={{ color: '#9a88c8' }}>
                    {[visionsDueCount > 0 && `${visionsDueCount} review${visionsDueCount !== 1 ? 's' : ''}`, visionsNewCount > 0 && `${visionsNewCount} new word${visionsNewCount !== 1 ? 's' : ''}`].filter(Boolean).join(' · ')} today
                  </p>
                )}
                {!isFirstView && (
                  <div className="mt-2 mx-auto rounded-full overflow-hidden" style={{ width: '120px', height: '4px', background: 'rgba(200,160,80,0.1)' }}>
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(totalDone / totalCards) * 100}%`, background: 'linear-gradient(90deg, #c8a050, #e8c060)' }} />
                  </div>
                )}
              </div>

              {/* Drill timeline */}
              <div className="flex flex-col gap-0 w-full max-w-xs mt-4 mb-4">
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
                            background: isPast || isCurrent ? `linear-gradient(to bottom, ${_modeColors[visionsBatches[i-1].mode] || '#c8a050'}60, ${accent}60)` : 'rgba(180,150,110,0.55)',
                          }} />
                        </div>
                      )}

                      {/* Drill node */}
                      <div
                        className="flex items-center gap-3 rounded-xl transition-all duration-500"
                        style={{
                          padding: isCurrent ? '8px 12px' : '7px 10px',
                          background: isCurrent ? `${accent}15` : (isPast ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.01)'),
                          border: isCurrent ? `2px solid ${accent}50` : `1px solid ${isPast ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)'}`,
                          boxShadow: isCurrent ? `0 0 24px ${accent}18, inset 0 0 16px ${accent}08` : 'none',
                          opacity: isUpcoming ? 0.82 : 1,
                          transform: 'scale(1)',
                        }}
                      >
                        {/* Status icon */}
                        <div className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-lg"
                          style={{
                            background: isDone || isPast ? `${accent}25` : (isCurrent ? `${accent}55` : 'rgba(100,80,60,0.1)'),
                            border: `2px solid ${isDone || isPast ? accent : (isCurrent ? accent : 'rgba(180,150,110,0.5)')}`,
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
                            style={{ color: isDone || isPast ? `${accent}aa` : (isCurrent ? accent : '#b8a890'),
                              textDecoration: isDone || isPast ? 'line-through' : 'none',
                              textDecorationColor: `${accent}40` }}>
                            {label}
                          </p>
                          <p className="text-[11px] lg:text-sm" style={{ color: isCurrent ? '#a09080' : '#8a7a6a' }}>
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
                className="mt-5 px-10 py-3.5 rounded-xl font-bold text-sm lg:text-base xl:text-lg tracking-wider uppercase transition-all hover:brightness-110 active:scale-95"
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
            activeRecall: ['📖', 'Active Recall'],     recognition: ['👁️', 'Recognition'],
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
            recognition:  ['See the Chinese word', 'Pick the correct meaning from 4 options'],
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
                animation: visionsDrillIntroFading ? undefined : 'fadeIn 0.35s ease-out',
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

        {/* Great Wall silhouette background — decorative */}
        <div className="absolute inset-0 flex items-end justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true" style={{ zIndex: 0, opacity: 0.055 }}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 200" preserveAspectRatio="xMidYMid meet" width="100%" style={{ display: 'block' }}>
            <path d="M0,180 L0,140 L15,140 L15,120 L25,120 L25,110 L35,110 L35,120 L45,120 L45,140 L60,140 Q80,130 100,118 L100,105 L110,105 L110,95 L120,95 L120,85 L130,85 L130,95 L140,95 L140,105 L155,105 Q175,98 195,88 L195,75 L205,75 L205,65 L215,65 L215,55 L225,55 L225,65 L235,65 L235,75 L250,75 Q270,72 290,70 L290,58 L300,58 L300,48 L310,48 L310,38 L320,38 L320,48 L330,48 L330,58 L345,58 Q365,60 385,65 L385,52 L395,52 L395,42 L405,42 L405,32 L415,32 L415,42 L425,42 L425,52 L440,52 Q460,58 480,68 L480,55 L490,55 L490,45 L500,45 L500,35 L510,35 L510,45 L520,45 L520,55 L535,55 Q555,65 575,78 L575,65 L585,65 L585,55 L595,55 L595,45 L605,45 L605,55 L615,55 L615,65 L630,65 Q650,75 670,88 L670,75 L680,75 L680,65 L690,65 L690,55 L700,55 L700,65 L710,65 L710,75 L725,75 Q745,85 765,98 L765,88 L775,88 L775,78 L785,78 L785,90 L800,95 L800,200 L0,200 Z" fill="#c8a87a"/>
          </svg>
        </div>

        {/* Card area */}
        <div className="flex-1 flex flex-col items-center justify-center px-3 md:px-6 lg:px-8 max-w-sm md:max-w-lg lg:max-w-3xl xl:max-w-4xl mx-auto w-full relative z-10">
          <div
            className={`visions-card w-full select-none ${visionsMode !== 'recognition' ? 'cursor-pointer' : ''}`}
            style={{ height: visionsMode === 'recognition' ? recognitionCardHeight : cardHeight, opacity: (visionsTransitioning || visionsDrillIntro || visionsSessionPlan || visionsNewWordIntro) ? 0 : 1, transition: 'opacity 0.2s ease-out' }}
            onClick={() => { if (visionsMode !== 'recognition' && !visionsFlipped && !visionsTransitioning) { setVisionsResponseMs(visionsCardStartRef.current > 0 ? Date.now() - visionsCardStartRef.current : null); setVisionsFlipped(true); } }}
          >
            <div className={`visions-card-inner w-full h-full ${visionsFlipped ? 'flipped' : ''}`}>
              {/* Front */}
              <div className="visions-card-front" style={{ background: 'rgba(15,10,6,0.95)', border: '1px solid rgba(217,169,78,0.18)', boxShadow: `0 0 40px rgba(217,169,78,0.06), 0 0 30px ${enrichment.hskColor}10` }}>
                {frontContent}
                {!visionsFlipped && visionsMode !== 'recognition' && <p className="absolute bottom-4 text-stone-400 text-xs lg:text-sm xl:text-base tracking-widest uppercase" style={{ fontFamily: "'Cinzel', serif", fontSize: '10px' }}>Tap to Reveal</p>}
              </div>
              {/* Back */}
              <div className="visions-card-back" style={{ background: 'rgba(15,10,6,0.95)', border: '1px solid rgba(217,169,78,0.18)', boxShadow: `0 0 40px rgba(217,169,78,0.06), 0 0 30px ${enrichment.hskColor}10` }}>
                {backContent}
              </div>
            </div>
          </div>


          {/* Recognition: multiple-choice grid — OR — flip-card rating buttons */}
          {visionsMode === 'recognition' ? (
            <div
              className="w-full mt-2 md:mt-3 grid grid-cols-2 gap-2 md:gap-3"
              style={{ opacity: (visionsTransitioning || visionsDrillIntro || visionsSessionPlan) ? 0 : 1, transition: 'opacity 0.2s ease-out' }}
            >
              {visionsChoices.map((choice, i) => {
                const answered = visionsChoiceResult !== null;
                let btnBg = 'rgba(15,10,6,0.75)';
                let btnBorder = 'rgba(167,139,250,0.25)';
                let btnColor = '#c8b89a';
                if (answered) {
                  if (choice.isCorrect) {
                    btnBg = 'rgba(74,222,128,0.12)'; btnBorder = 'rgba(74,222,128,0.55)'; btnColor = '#4ade80';
                  } else if (choice.text === visionsChoiceResult?.text) {
                    btnBg = 'rgba(248,113,113,0.12)'; btnBorder = 'rgba(248,113,113,0.55)'; btnColor = '#f87171';
                  } else {
                    btnBorder = 'rgba(167,139,250,0.08)'; btnColor = 'rgba(200,184,154,0.3)';
                  }
                }
                return (
                  <button
                    key={i}
                    disabled={answered}
                    onClick={() => {
                      if (visionsChoiceResult !== null || visionsTransitioning) return;
                      setVisionsChoiceResult({ text: choice.text, isCorrect: choice.isCorrect });
                      setTimeout(() => handleVisionsRate(choice.isCorrect ? 4 : 0), 700);
                    }}
                    className="py-3 md:py-4 px-3 md:px-4 rounded-xl text-center transition-all duration-300 hover:brightness-110 active:scale-95 disabled:active:scale-100"
                    style={{ background: btnBg, border: `1px solid ${btnBorder}`, color: btnColor }}
                  >
                    <span className="text-sm md:text-base leading-snug">{choice.text}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="w-full mt-2 md:mt-3 max-w-sm md:max-w-lg lg:max-w-2xl xl:max-w-3xl mx-auto">
              <RatingButtons options={visionsRatingOptions} onRate={handleVisionsRate} visible={visionsFlipped && !visionsTransitioning} />
            </div>
          )}
        </div>

        {/* Mastery unlock animation overlay */}
        {visionsWordDiscovery && (
          <div
            className="fixed bottom-0 left-0 right-0 z-40 flex justify-center pb-6 pointer-events-auto"
            style={{ animation: 'visions-discovery-slide 5s ease-out forwards' }}
            onClick={() => setVisionsWordDiscovery(null)}
          >
            <style>{`
              @keyframes visions-discovery-slide {
                0% { opacity: 0; transform: translateY(24px); }
                8% { opacity: 1; transform: translateY(0); }
                75% { opacity: 1; transform: translateY(0); }
                100% { opacity: 0; transform: translateY(8px); }
              }
            `}</style>
            <div className="mx-4 rounded-2xl px-4 py-3 max-w-sm w-full" style={{
              background: 'linear-gradient(135deg, rgba(15,23,42,0.96) 0%, rgba(30,27,75,0.96) 100%)',
              border: '1px solid rgba(139,92,246,0.35)',
              boxShadow: '0 8px 32px rgba(0,0,0,0.4), 0 0 20px rgba(139,92,246,0.12)',
            }}>
              <p className="text-indigo-400/70 text-[9px] uppercase tracking-[0.18em] font-bold mb-2">✦ You might also learn</p>
              <div className="flex gap-3">
                {visionsWordDiscovery.words.map(({ vocab, relation }) => (
                  <div key={vocab.id} className="flex-1 rounded-xl px-3 py-2 text-center" style={{ background: 'rgba(139,92,246,0.08)', border: '1px solid rgba(139,92,246,0.2)' }}>
                    <p className="text-white text-xl md:text-2xl font-bold" style={{ fontFamily: "'Noto Serif SC', serif" }}>{vocab.hanzi}</p>
                    <p className="text-violet-300/80 text-[10px] md:text-xs mt-0.5">{vocab.pinyin}</p>
                    <p className="text-stone-400 text-[9px] md:text-[10px] mt-0.5 leading-snug">{vocab.english}</p>
                    <p className="text-indigo-500/50 text-[8px] uppercase tracking-wide mt-1">{relation} {visionsWordDiscovery.fromVocab.hanzi}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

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
  // NEW FORGE — Production-focused practice mode
  // ============================================================
  if (gameState === 'forge') {
    return (
      <ForgeMode
        srsMap={srsMap}
        ALL_VOCAB={ALL_VOCAB}
        EXAMPLE_SENTENCES={EXAMPLE_SENTENCES}
        setGameState={setGameState}
        isMobile={isMobile}
        isPortrait={isPortrait}
      />
    );
  }

  // ============================================================
  // FORGE SPICE SELECT — disabled; replaced by new Forge above.
  // Restore by changing `false` back to `gameState === 'forgeSpiceSelect'`
  // ============================================================
  if (false /* LEGACY — gameState === 'forgeSpiceSelect' */) {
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
  // SENTENCE FORGE — disabled; replaced by new Forge above.
  // Restore by changing `false` back to `gameState === 'sentenceForge'`
  // ============================================================
  if (false /* LEGACY — gameState === 'sentenceForge' */) {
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

    // Spice color for progress bar + accents
    const SPICE_COLORS = { 1: '74,222,128', 2: '251,191,36', 3: '251,146,60', 4: '239,68,68', 5: '244,63,94' };
    const spiceRgb = SPICE_COLORS[forgeSpice] || '251,146,60';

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
      if (sentenceForgeMode === 'postReview') {
        const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
        setStageSkills(skills);
        setGameState('skillSelect');
      } else {
        setGameState('menu');
      }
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

    // Derived spice colors for the vibrant redesign
    const spiceDark = { 1: '20,60,40', 2: '50,38,10', 3: '50,28,12', 4: '50,14,14', 5: '50,12,20' };
    const darkRgb = spiceDark[forgeSpice] || '50,28,12';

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

        {/* Decorative background elements */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute" style={{ width: '300px', height: '300px', top: '-80px', right: '-60px', background: `radial-gradient(circle, rgba(${spiceRgb},0.08) 0%, transparent 70%)`, borderRadius: '50%' }} />
          <div className="absolute" style={{ width: '200px', height: '200px', bottom: '10%', left: '-40px', background: `radial-gradient(circle, rgba(${spiceRgb},0.05) 0%, transparent 70%)`, borderRadius: '50%' }} />
          {/* Ink-wash 锻 glyph */}
          <div className="absolute inset-0 flex items-center justify-center select-none" aria-hidden="true">
            <span style={{ fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif", fontSize: 'clamp(160px, 40vw, 280px)', color: `rgba(${spiceRgb},0.04)`, lineHeight: 1, userSelect: 'none' }}>锻</span>
          </div>
        </div>

        {/* Header */}
        <div className="relative z-10 px-4 md:px-6 lg:px-8 pt-3 pb-2 shrink-0 flex items-center gap-3">
          {/* Back button — TOP LEFT */}
          <button onClick={finishSentenceForge} className="text-stone-500 hover:text-stone-300 transition-colors p-1 shrink-0">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 lg:w-6 lg:h-6"><path fillRule="evenodd" d="M7.28 7.72a.75.75 0 0 1 0 1.06l-2.47 2.47H21a.75.75 0 0 1 0 1.5H4.81l2.47 2.47a.75.75 0 1 1-1.06 1.06l-3.75-3.75a.75.75 0 0 1 0-1.06l3.75-3.75a.75.75 0 0 1 1.06 0Z" clipRule="evenodd" /></svg>
          </button>
          {/* Icon + Title + Progress */}
          <div className="flex items-center gap-2.5 flex-1">
            <span className="text-lg md:text-xl lg:text-2xl" style={{ filter: `drop-shadow(0 0 8px rgba(${spiceRgb},0.5))` }}>⚒️</span>
            <span className="text-sm md:text-base lg:text-lg font-black tracking-wide" style={{ fontFamily: "'Cinzel', serif", color: `rgb(${spiceRgb})` }}>FORGE</span>
            <span className="text-xs md:text-sm lg:text-base font-medium px-2 py-0.5 rounded-full" style={{ background: `rgba(${spiceRgb},0.12)`, color: `rgba(${spiceRgb},0.8)` }}>
              {sentenceForgeMode === 'standalone' ? `${(sentenceIndex % 20) + 1}/20` : `${sentenceIndex + 1}/${totalExercises}`}
            </span>
            {sentenceIndex > 0 && sentenceIndex % 4 === 0 && !sentenceFeedback && (
              <span className="text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full" style={{ background: `rgba(${spiceRgb},0.08)`, color: `rgba(${spiceRgb},0.4)`, animation: 'forgePackLabel 2s ease-out forwards' }}>
                PACK {Math.floor(sentenceIndex / 4) + 1}
              </span>
            )}
          </div>
          {/* Spice level selector */}
          {sentenceForgeMode === 'standalone' && (
            <div className="flex items-center gap-0.5 px-2 py-1 rounded-full shrink-0" style={{ background: 'rgba(255,255,255,0.04)' }}>
              {[1,2,3,4,5].map(level => (
                <button
                  key={level}
                  onClick={() => setForgeSpice(level)}
                  className="text-sm transition-all px-0.5"
                  style={{ opacity: level <= forgeSpice ? 1 : 0.2, filter: level <= forgeSpice ? 'none' : 'grayscale(1)' }}
                >🌶</button>
              ))}
            </div>
          )}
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
                <div className="text-4xl mb-3" style={{ filter: `drop-shadow(0 0 24px rgba(${spiceRgb},0.5))` }}>⚒️</div>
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
                  Keep forging →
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

  // ============================================================
  // GAME OVER
  // ============================================================
  if (gameState === 'gameover') {
    const endlessWave = sRef.current?.endlessWave || 0;
    return (
      <div className={`${landscapeContainer} bg-gradient-to-b from-red-900 to-red-950 flex flex-col items-center justify-center p-2 md:p-4`} style={{ ...landscapeStyle, animation: 'screenFadeIn 0.8s ease-out', paddingTop: 'calc(8px + env(safe-area-inset-top, 0px))', paddingRight: 'calc(8px + env(safe-area-inset-right, 0px))', paddingBottom: 'calc(8px + env(safe-area-inset-bottom, 0px))', paddingLeft: 'calc(8px + env(safe-area-inset-left, 0px))' }}>
        <h2 className="text-2xl md:text-4xl font-bold text-red-400 mb-2 md:mb-4" style={{ animation: 'fadeInUp 0.6s ease-out 0.3s both' }}>Game Over</h2>
        <p className="text-red-200 mb-1 md:mb-2 text-sm md:text-base">{isEndless ? `Wave ${endlessWave}` : `Stage ${stageNum}`}</p>
        <p className="text-red-300 mb-4 md:mb-6 text-sm md:text-base">{isEndless ? `Enemies defeated: ${sRef.current?.enemiesKilled || 0}` : `Words collected: ${sRef.current?.collected?.length || 0}`}</p>
        <div className="flex gap-2 md:gap-4">
          <button
            onClick={() => {
              if (isEndless) {
                // Restart endless from wave 1
                const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
                setStageSkills(skills);
                setGameState('skillSelect');
              } else {
                saveGame(stageNum, srsMap);
                const skills = selectStageSkills(ALL_VOCAB, srsMap, stageNum, hskLevels);
                setStageSkills(skills);
                setGameState('skillSelect');
              }
            }}
            className="px-4 md:px-6 py-2 md:py-3 bg-red-600 text-white font-bold rounded-lg hover:bg-red-500 text-sm md:text-base min-h-[44px]"
          >
            Retry
          </button>
          <button onClick={() => { if (!isEndless) saveGame(stageNum, srsMap); setIsEndless(false); setGameState('menu'); }} className="px-4 md:px-6 py-2 md:py-3 bg-stone-600 text-white font-bold rounded-lg hover:bg-stone-500 text-sm md:text-base min-h-[44px]">
            Menu
          </button>
        </div>
      </div>
    );
  }

  // ============================================================
  // PLAYING
  // ============================================================

  // Desktop: full-viewport layout with canvas centered + HTML skill bar below
  if (!isMobile) {
    return (
      <div ref={containerRef} className="w-screen h-[100dvh] flex flex-col overflow-hidden" style={{ touchAction: 'none', background: '#1a1a2e' }}>
        {/* Centering wrapper — fills all space above skill bar */}
        <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden">
        {/* Canvas wrapper — fills available space, maintains 16:9 aspect ratio via ResizeObserver */}
        <div ref={canvasWrapperRef} className="relative overflow-hidden" style={{ aspectRatio: `${BASE_W} / ${BASE_H}`, maxWidth: '100%', maxHeight: '100%' }}>
          <canvas ref={canvasRef} className="w-full h-full block" style={{ touchAction: 'none' }} tabIndex={0} onClick={() => {
            tryFullscreen();
            const s = sRef.current;
            if (s && s.stageIntro) { s.stageIntro = false; s.stageIntroFade = 30; }
          }} />

          {/* Desktop: Mic button + hint (visible, top-right under HUD) */}
          <div className="absolute z-30 flex items-center gap-2 pointer-events-auto" style={{ top: '60px', right: '12px' }}>
            <button
              className={`w-10 h-10 rounded-full flex items-center justify-center border-2 text-lg transition-all ${voiceHeld ? 'bg-green-700/80 border-green-400/60 animate-pulse' : 'bg-black/50 border-white/20 hover:bg-black/70 hover:border-white/40'}`}
              onMouseDown={(e) => { e.preventDefault(); startVoiceRecognition(); playSound('scroll_collect'); }}
              onMouseUp={(e) => { e.preventDefault(); stopVoiceRecognition(); }}
              onMouseLeave={() => { if (voiceHeld) stopVoiceRecognition(); }}
              title="Hold to speak (or press V)"
            >🎤</button>
            <span className="text-stone-500 text-[10px] select-none pointer-events-none">[V]</span>
          </div>

          {/* Unified notification stack — top-left under HP bar */}
          {(scrollBanners.length > 0 || dialogueCapture) && (
            <div className="absolute flex flex-col gap-0.5 pointer-events-none z-20" style={{ left: '8px', top: '50px' }}>
              {scrollBanners.map((banner) => {
                const isNew = banner.isNew;
                const accent = isNew ? 'border-green-500' : 'border-blue-500';
                const highlight = isNew ? 'text-green-400' : 'text-blue-400';
                let exSentence = null;
                if (isNew) {
                  const sents = (EXAMPLE_SENTENCES[banner.id] || []).filter(s => s.zh.includes(banner.hanzi));
                  const preferred = sents.filter(s => {
                    const hits = (s.zh.match(new RegExp(banner.hanzi, 'g')) || []).length;
                    return hits === 1 && s.zh.length <= 12;
                  });
                  exSentence = (preferred.length > 0 ? preferred : sents).sort((a, b) => a.zh.length - b.zh.length)[0] || null;
                }
                return (
                  <div key={banner.id} className={`bg-black/80 ${accent} rounded px-2 py-1 flex flex-col`} style={{ width: 200, animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
                    <div className="flex items-center gap-2">
                      <span className={`text-white font-bold shrink-0 ${banner.hanzi.length <= 2 ? 'text-base' : 'text-sm'}`}>{banner.hanzi}</span>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1">
                          <span className={`${highlight} font-bold text-[10px]`}>{banner.pinyin}</span>
                          <span className={`${highlight} uppercase opacity-50 text-[7px]`}>{isNew ? 'NEW' : 'REVIEW'}</span>
                        </div>
                        <p className="text-stone-400 truncate text-[8px]">{banner.english}</p>
                      </div>
                    </div>
                    {exSentence && (
                      <div style={{ borderTop: '1px solid rgba(200,170,100,0.15)', marginTop: '3px', paddingTop: '3px' }}>
                        <p className="text-amber-100/60 truncate text-[9px]" style={{ fontFamily: '"Noto Serif SC", serif' }}>{exSentence.zh}</p>
                        <p className="text-stone-500 truncate text-[7px]">{exSentence.py}</p>
                        <p className="text-stone-600 truncate text-[7px]">{exSentence.en}</p>
                      </div>
                    )}
                  </div>
                );
              })}
              {dialogueCapture && (
                <div key={dialogueCapture.key} className="bg-black/80 border-amber-500 rounded px-2 py-1" style={{ width: 200, animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
                  <div className="text-white font-bold leading-snug text-sm">{dialogueCapture.hanzi}</div>
                  <div className="text-amber-400 text-[10px] font-medium">{dialogueCapture.pinyin}</div>
                  <div className="text-stone-300 text-[8px]">{dialogueCapture.english}</div>
                  <div className="text-amber-600 text-[7px] mt-0.5">📜 Battle Cry captured!</div>
                </div>
              )}
            </div>
          )}
        </div>
        </div>{/* /centering wrapper */}

        {/* ===== DESKTOP SKILL BAR (HTML below canvas) ===== */}
        <div className="shrink-0 flex items-center justify-center gap-3 lg:gap-4 py-2 px-4" style={{ background: 'rgba(245,240,230,0.06)', borderTop: '1px solid rgba(200,170,120,0.15)' }}>
          {stageSkills.map((skill, i) => {
            const s = sRef.current;
            const isCharging = chargingSkillIdx === i;
            const onCooldown = s && s.skills[i] && s.skills[i].cooldown > 0;
            const duringIntro = s && s.stageIntro;
            const elem = skill.element;
            const skillLabel = s?.isReverseStage ? skill.vocab.hanzi : skill.vocab.pinyin;
            const fontFamily = s?.isReverseStage ? '"Noto Serif SC", serif' : 'sans-serif';
            return (
              <button
                key={i}
                className="relative flex items-center gap-2.5 rounded-lg transition-all select-none"
                style={{
                  padding: '8px 18px',
                  background: onCooldown ? 'rgba(50,50,60,0.6)' : (isCharging ? `${elem.color}30` : 'rgba(30,25,20,0.8)'),
                  border: `2px solid ${onCooldown ? 'rgba(100,100,110,0.3)' : (isCharging ? elem.color : `${elem.color}60`)}`,
                  boxShadow: isCharging ? `0 0 20px ${elem.color}40, inset 0 0 12px ${elem.color}15` : 'none',
                  opacity: duringIntro ? 0.3 : (onCooldown ? 0.35 : 1),
                  cursor: 'default',
                  minWidth: '140px',
                }}
                onMouseDown={() => {
                  const s2 = sRef.current;
                  if (!s2 || s2.stageComplete) return;
                  if (s2.masterEncounter && s2.masterEncounter.phase === 'testing') {
                    s2.masterSkillPressed = i;
                    return;
                  }
                  if (s2.skills[i] && s2.skills[i].cooldown <= 0 && s2.chargingSkill === null) {
                    s2.chargingSkill = i;
                    s2.chargeStart = Date.now();
                    s2.chargeLevel = 0;
                    setChargingSkillIdx(i);
                  }
                }}
                onMouseUp={() => {
                  const s2 = sRef.current;
                  if (!s2 || s2.stageComplete || s2.masterEncounter) return;
                  if (s2.chargingSkill === i && s2.skills[i]) {
                    const sk = s2.skills[i];
                    const chargeTime = Date.now() - s2.chargeStart;
                    let chargeLevel = 1, size = 1, damage = 2, speed = 8;
                    if (chargeTime > 600) { chargeLevel = 3; size = 2.0; damage = 6; speed = 10; }
                    else if (chargeTime > 200) { chargeLevel = 2; size = 1.4; damage = 4; speed = 9; }
                    const newProjs = spawnElementSkill(s2, sk, i, chargeLevel, size, damage, speed, _handleEnemyKillRef);
                    newProjs.forEach(p => s2.skillProjectiles.push(p));
                    const baseCd = s2.skills[i].baseCooldown || SKILL_COOLDOWN;
                    s2.skills[i].cooldown = baseCd + (chargeLevel - 1) * 10;
                    playSound(`skill_${sk.element.id}`);
                    s2.chargingSkill = null;
                    s2.chargeStart = 0;
                    s2.attackTimer = 15;
                    setChargingSkillIdx(null);
                  }
                }}
              >
                {/* Key number badge */}
                <span className="flex items-center justify-center rounded shrink-0 font-bold text-xs"
                  style={{
                    width: '22px', height: '22px',
                    background: onCooldown ? 'rgba(100,100,110,0.4)' : elem.color,
                    color: '#fff',
                    fontSize: '12px',
                    boxShadow: isCharging ? `0 0 8px ${elem.color}` : 'none',
                  }}
                >
                  {i + 1}
                </span>
                {/* Skill label */}
                <span className="font-bold text-sm truncate" style={{
                  color: onCooldown ? 'rgba(150,150,160,0.5)' : '#f0ece4',
                  fontFamily,
                  maxWidth: '100px',
                  textShadow: isCharging ? `0 0 8px ${elem.color}` : 'none',
                }}>
                  {skillLabel}
                </span>
                {/* Charge bar */}
                {isCharging && s?.chargeStart > 0 && (() => {
                  const chargeTime = Date.now() - s.chargeStart;
                  const chargeProgress = Math.min(1, chargeTime / 600);
                  return (
                    <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-lg overflow-hidden" style={{ background: 'rgba(0,0,0,0.3)' }}>
                      <div className="h-full transition-none" style={{ width: `${chargeProgress * 100}%`, background: chargeProgress >= 1 ? '#ffdd00' : elem.color }} />
                    </div>
                  );
                })()}
                {/* Cooldown overlay */}
                {onCooldown && (
                  <div className="absolute inset-0 rounded-lg" style={{ background: 'rgba(20,20,30,0.5)' }} />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Mobile: original layout
  return (
    <div ref={containerRef} className={`${landscapeContainer} relative overflow-hidden`} style={{ ...landscapeStyle, touchAction: 'none', background: '#2a3a5c' }}>
      <canvas ref={canvasRef} className="w-full h-full block" style={{ touchAction: 'none' }} tabIndex={0} onClick={() => {
        tryFullscreen();
        const s = sRef.current;
        if (s && s.stageIntro) { s.stageIntro = false; s.stageIntroFade = 30; }
      }} />

      {/* Mobile Touch Controls */}
      {isMobile && (
        <div className="absolute inset-0 pointer-events-none z-30">
          {/* Left half: invisible joystick zone (movement + jump) */}
          <div
            className="absolute top-0 w-1/2 h-full pointer-events-auto"
            style={{ left: 'env(safe-area-inset-left, 0px)' }}
            onTouchStart={(e) => {
              e.preventDefault();
              tryFullscreen();
              const touch = e.touches[0];
              // Always initialize the joystick on touchstart so the move gesture works
              // even when it simultaneously dismisses the stage intro.
              // (Previously an early return here left active=false, causing dead movement
              // until the player lifted and re-touched.)
              joystickRef.current.active = true;
              joystickRef.current.startX = touch.clientX;
              joystickRef.current.startY = touch.clientY;
              joystickRef.current.currentX = touch.clientX;
              joystickRef.current.currentY = touch.clientY;
              joystickRef.current.jumpTriggered = false;
              // Dismiss stage intro (no early return — joystick is already initialized above)
              const s = sRef.current;
              if (s && s.stageIntro) { s.stageIntro = false; s.stageIntroFade = 30; }
            }}
            onTouchMove={(e) => {
              e.preventDefault();
              if (!joystickRef.current.active) return;
              const touch = e.touches[0];
              joystickRef.current.currentX = touch.clientX;
              joystickRef.current.currentY = touch.clientY;
              const dx = touch.clientX - joystickRef.current.startX;
              const dy = touch.clientY - joystickRef.current.startY;
              const deadzone = 12;
              // Horizontal movement
              touchRef.current.left = dx < -deadzone;
              touchRef.current.right = dx > deadzone;
              // Swipe up = jump (only trigger once per swipe)
              if (dy < -30 && !joystickRef.current.jumpTriggered) {
                joystickRef.current.jumpTriggered = true;
                handleTouchStart('jump');
                setTimeout(() => handleTouchEnd('jump'), 100);
              }
            }}
            onTouchEnd={(e) => {
              e.preventDefault();
              joystickRef.current.active = false;
              joystickRef.current.jumpTriggered = false;
              touchRef.current.left = false;
              touchRef.current.right = false;
            }}
            onTouchCancel={(e) => {
              e.preventDefault();
              joystickRef.current.active = false;
              joystickRef.current.jumpTriggered = false;
              touchRef.current.left = false;
              touchRef.current.right = false;
            }}
          />

          {/* Right side: Attack + Skill buttons */}
          <div className="absolute pointer-events-auto flex flex-col items-end gap-2" style={{ right: `calc(${isTablet ? '16px' : '8px'} + env(safe-area-inset-right, 0px))`, bottom: `calc(${isTablet ? '16px' : '8px'} + env(safe-area-inset-bottom, 0px))` }}>
            {/* Skill buttons (2x2 grid) */}
            <div className={`grid grid-cols-2 ${isTablet ? 'gap-3' : 'gap-1.5'}`}>
              {stageSkills.map((skill, i) => {
                const isCharging = chargingSkillIdx === i;
                const s = sRef.current;
                const onCooldown = s && s.skills[i] && s.skills[i].cooldown > 0;
                const duringIntro = s && s.stageIntro;
                const btnSize = isTablet ? 88 : 60;
                return (
                  <div key={i} className="relative" style={{ width: btnSize, height: btnSize }}>
                    <div
                      role="button"
                      className="w-full h-full rounded-xl flex items-center justify-center border-2"
                      style={{
                        background: onCooldown ? '#333' : (isCharging ? `${skill.element.color}ee` : `${skill.element.color}cc`),
                        borderColor: onCooldown ? '#555' : (isCharging ? '#fff' : skill.element.color),
                        borderWidth: isCharging ? '3px' : '2px',
                        boxShadow: isCharging ? `0 0 24px ${skill.element.color}, 0 0 8px ${skill.element.color}, inset 0 0 12px rgba(255,255,255,0.2)` : 'none',
                        opacity: duringIntro ? 0.3 : (onCooldown ? 0.4 : 1),
                        padding: '1px',
                        animation: isCharging ? 'chargeGlow 0.4s ease-in-out infinite, chargeReady 0.5s ease-in-out infinite 0.6s' : 'none',
                        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
                      }}
                      onTouchStart={(e) => { e.preventDefault(); e.stopPropagation(); handleTouchStart(`skill${i}`); }}
                      onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); handleTouchEnd(`skill${i}`); }}
                      onTouchCancel={(e) => { e.preventDefault(); e.stopPropagation(); handleTouchEnd(`skill${i}`); }}
                      onContextMenu={(e) => e.preventDefault()}
                    >
                      <span style={{ color: '#fff', fontSize: sRef.current?.isReverseStage ? (isTablet ? '22px' : '13px') : (isTablet ? '17px' : '11px'), lineHeight: 1.1, fontWeight: 'bold', textAlign: 'center', wordBreak: 'break-word', maxWidth: isTablet ? '78px' : '54px', overflow: 'visible', userSelect: 'none', WebkitUserSelect: 'none', pointerEvents: 'none', fontFamily: sRef.current?.isReverseStage ? '"Noto Serif SC", serif' : undefined }}>{sRef.current?.isReverseStage ? skill.vocab.hanzi : skill.vocab.pinyin}</span>
                    </div>
                    {/* Charge ring indicator — CSS animated from 0 to full over 600ms */}
                    {isCharging && (
                      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 60 60">
                        <circle
                          cx="30" cy="30" r="27"
                          fill="none"
                          stroke="#fff"
                          strokeWidth="3"
                          strokeDasharray="170"
                          strokeDashoffset="170"
                          strokeLinecap="round"
                          opacity="0.9"
                          style={{ animation: 'chargeRing 0.6s linear forwards' }}
                        />
                      </svg>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Voice push-to-talk button (right side, below HUD bar) — hold to speak */}
          <button
            className={`absolute pointer-events-auto rounded-full flex items-center justify-center border-2 ${voiceHeld ? 'bg-green-700/80 border-green-400/60 animate-pulse' : 'bg-black/60 border-white/20'}`}
            style={{ width: isTablet ? 56 : 44, height: isTablet ? 56 : 44, top: `${hudCssBottom}px`, right: `calc(${isTablet ? '16px' : '8px'} + env(safe-area-inset-right, 0px))`, padding: 0, fontSize: isTablet ? '24px' : '20px', lineHeight: 1, userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' }}
            onTouchStart={(e) => { e.preventDefault(); startVoiceRecognition(); playSound('scroll_collect'); }}
            onTouchEnd={(e) => { e.preventDefault(); stopVoiceRecognition(); }}
            onTouchCancel={(e) => { e.preventDefault(); stopVoiceRecognition(); }}
            onContextMenu={(e) => e.preventDefault()}
          >
            🎤
          </button>
        </div>
      )}

      {/* Desktop mic is now in the desktop-specific PLAYING return above */}

      {/* Unified notification stack — top-left under HP bar */}
      {(scrollBanners.length > 0 || dialogueCapture) && (
        <div className="absolute flex flex-col gap-0.5 pointer-events-none z-20" style={{ left: `calc(${isTablet ? '16px' : '8px'} + env(safe-area-inset-left, 0px))`, top: `${hudCssBottom}px` }}>
          {scrollBanners.map((banner) => {
            const isNew = banner.isNew;
            const accent = isNew ? 'border-green-500' : 'border-blue-500';
            const highlight = isNew ? 'text-green-400' : 'text-blue-400';
            // Pick best example sentence for first-encounter words
            let exSentence = null;
            if (isNew) {
              const sents = (EXAMPLE_SENTENCES[banner.id] || []).filter(s => s.zh.includes(banner.hanzi));
              const preferred = sents.filter(s => {
                const hits = (s.zh.match(new RegExp(banner.hanzi, 'g')) || []).length;
                return hits === 1 && s.zh.length <= 12;
              });
              exSentence = (preferred.length > 0 ? preferred : sents).sort((a, b) => a.zh.length - b.zh.length)[0] || null;
            }
            return (
              <div key={banner.id} className={`bg-black/80 ${accent} rounded px-2 py-1 flex flex-col`} style={{ width: isTablet ? 260 : 180, animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
                <div className="flex items-center gap-2">
                  <span className={`text-white font-bold shrink-0 ${banner.hanzi.length <= 2 ? (isTablet ? 'text-xl' : 'text-base') : (isTablet ? 'text-lg' : 'text-sm')}`}>{banner.hanzi}</span>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-1">
                      <span className={`${highlight} font-bold ${isTablet ? 'text-xs' : 'text-[10px]'}`}>{banner.pinyin}</span>
                      <span className={`${highlight} uppercase opacity-50 ${isTablet ? 'text-[9px]' : 'text-[7px]'}`}>{isNew ? 'NEW' : 'REVIEW'}</span>
                    </div>
                    <p className={`text-stone-400 truncate ${isTablet ? 'text-[10px]' : 'text-[8px]'}`}>{banner.english}</p>
                  </div>
                </div>
                {exSentence && (
                  <div style={{ borderTop: '1px solid rgba(200,170,100,0.15)', marginTop: '3px', paddingTop: '3px' }}>
                    <p className={`text-amber-100/60 truncate ${isTablet ? 'text-[10px]' : 'text-[9px]'}`} style={{ fontFamily: '"Noto Serif SC", serif' }}>{exSentence.zh}</p>
                    <p className={`text-stone-500 truncate ${isTablet ? 'text-[9px]' : 'text-[7px]'}`}>{exSentence.py}</p>
                    <p className={`text-stone-600 truncate ${isTablet ? 'text-[8px]' : 'text-[7px]'}`}>{exSentence.en}</p>
                  </div>
                )}
              </div>
            );
          })}
          {dialogueCapture && (
            <div key={dialogueCapture.key} className="bg-black/80 border-amber-500 rounded px-2 py-1" style={{ width: isTablet ? 260 : 180, animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
              <div className={`text-white font-bold leading-snug ${isTablet ? 'text-lg' : 'text-sm'}`}>{dialogueCapture.hanzi}</div>
              <div className="flex items-baseline gap-1">
                <span className={`text-amber-400 font-bold ${isTablet ? 'text-xs' : 'text-[10px]'}`}>{dialogueCapture.pinyin}</span>
                {dialogueCapture.isNew && <span className={`text-amber-400 uppercase opacity-50 ${isTablet ? 'text-[9px]' : 'text-[7px]'}`}>NEW</span>}
              </div>
              <div className={`text-stone-400 ${isTablet ? 'text-[10px]' : 'text-[8px]'}`}>{dialogueCapture.english}</div>
            </div>
          )}
        </div>
      )}

      {/* Wave 1: Passive radical intro card — top-right, 3s, fades out */}
      {radicalCard && (() => {
        const { def, examples, triggerChar } = radicalCard;
        const radical = def.form || def.hz;
        return (
          <div
            key={radicalCard.id}
            className="absolute pointer-events-none z-20 flex flex-col"
            style={{
              right: `calc(${isTablet ? '16px' : '8px'} + env(safe-area-inset-right, 0px))`,
              top: `${hudCssBottom}px`,
              width: isTablet ? 200 : 160,
              background: 'rgba(10,8,4,0.88)',
              border: '1px solid rgba(180,140,60,0.35)',
              borderLeft: '3px solid rgba(180,140,60,0.7)',
              borderRadius: '6px',
              padding: isTablet ? '8px 10px' : '6px 8px',
              animation: 'fadeInUp 0.25s ease-out',
            }}
          >
            {/* Header row: label + radical symbol */}
            <div className="flex items-center justify-between mb-1">
              <span style={{ color: 'rgba(180,140,60,0.7)', fontSize: isTablet ? '8px' : '7px', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Component
              </span>
              <span
                style={{
                  fontFamily: "'Noto Serif SC', serif",
                  fontSize: isTablet ? '22px' : '18px',
                  color: '#d9a94e',
                  lineHeight: 1,
                }}
              >
                {radical}
              </span>
            </div>

            {/* Meaning */}
            <p style={{ color: '#e5d5b0', fontSize: isTablet ? '11px' : '10px', fontWeight: 600, margin: 0, lineHeight: 1.3 }}>
              {def.meaning}
            </p>

            {/* Mnemonic */}
            <p style={{ color: 'rgba(200,185,155,0.55)', fontSize: isTablet ? '9px' : '8px', marginTop: '3px', lineHeight: 1.35 }}>
              {def.mnemonic}
            </p>

            {/* Example characters */}
            {examples.length > 0 && (
              <div style={{ borderTop: '1px solid rgba(180,140,60,0.15)', marginTop: '5px', paddingTop: '4px' }}>
                <p style={{ color: 'rgba(180,140,60,0.5)', fontSize: isTablet ? '7px' : '6px', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: '3px' }}>
                  Also in
                </p>
                <div className="flex gap-2">
                  {/* The trigger char itself */}
                  <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: isTablet ? '16px' : '14px', color: '#10b981' }}>
                    {triggerChar}
                  </span>
                  {examples.map(ch => (
                    <span key={ch} style={{ fontFamily: "'Noto Serif SC', serif", fontSize: isTablet ? '16px' : '14px', color: '#9ca3af' }}>
                      {ch}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Endless mode wave transition overlay */}
      {waveTransition && (
        <div className="absolute inset-0 flex flex-col items-center justify-center z-50 pointer-events-none" style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
            <div className="rounded-full bg-purple-500/40" style={{ width: '120px', height: '120px', animation: 'wavePulse 1.2s ease-out forwards' }} />
          </div>
          <div className="absolute inset-0 flex items-center justify-center overflow-hidden" style={{ animationDelay: '0.3s' }}>
            <div className="rounded-full bg-purple-400/30" style={{ width: '120px', height: '120px', animation: 'wavePulse 1.2s ease-out 0.3s forwards' }} />
          </div>
          <h2 className="text-3xl md:text-5xl font-bold text-purple-300 z-10" style={{ textShadow: '0 0 30px rgba(168,85,247,0.8)', animation: 'fadeInUp 0.4s ease-out' }}>
            Wave {waveTransition.wave}
          </h2>
          <p className="text-purple-200 text-sm mt-2 z-10" style={{ animation: 'fadeInUp 0.4s ease-out 0.2s both' }}>New skills incoming...</p>
        </div>
      )}

      {/* Tutorial hint overlay — top center */}
      {tutorialHint && (
        <div className="absolute inset-x-0 flex justify-center pointer-events-none z-40" style={{ top: '12%' }}>
          <div
            className="px-4 py-2 rounded-lg text-center max-w-xs"
            style={{
              background: 'rgba(0,0,0,0.8)',
              border: '1px solid rgba(200,160,80,0.3)',
              animation: 'fadeInUp 0.4s ease-out',
            }}
          >
            <p style={{ color: '#d4c4a0', fontSize: '12px', lineHeight: '1.5', letterSpacing: '0.02em' }}>
              {tutorialHint}
            </p>
          </div>
        </div>
      )}

      {/* UI fade overlay — synced to screenFade via ref for zero re-renders */}
      <div ref={uiFadeRef} className="absolute inset-0 pointer-events-none z-[60]" style={{ background: '#000', opacity: 0 }} />

      {/* Save error toast */}
      {saveWarning && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] bg-red-900/90 text-red-200 text-xs px-4 py-2 rounded-lg border border-red-700/50 shadow-lg" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
          ⚠ {saveWarning}
        </div>
      )}
    </div>
  );
}
