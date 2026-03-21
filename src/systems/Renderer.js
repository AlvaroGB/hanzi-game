// src/systems/Renderer.js
// Canvas drawing system — extracted from HanziSamurai.jsx (Phase 3 refactor)

import { INK, ENEMY_TYPES, WOKOU_PARTS, STATUS_EFFECTS, ELEMENTS } from '../constants/gameConfig.js';

// ── Private drawing primitives ──

// Seeded random for consistent procedural textures
const seededNoise = (x, y, seed = 0) => {
  const n = Math.sin(x * 12.9898 + y * 78.233 + seed) * 43758.5453;
  return n - Math.floor(n);
};

// Draw a brush stroke with variable width (simulates brush pressure)
const _inkStroke = (ctx, points, options = {}) => {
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
const _inkWash = (ctx, x, y, radius, color = INK.inkLight, irregularity = 0.3) => {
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
const _drawPaperTexture = (ctx, x, y, w, h, intensity = 0.03) => {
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
const _inkFrame = (ctx, x, y, w, h, options = {}) => {
  const { strokeWidth = 3, color = INK.inkDark, padding = 2 } = options;

  const x1 = x - padding, y1 = y - padding;
  const x2 = x + w + padding, y2 = y + h + padding;

  // Top stroke (left to right, slightly wavy)
  _inkStroke(ctx, [
    { x: x1 - 4, y: y1 },
    { x: x1 + w * 0.3, y: y1 - 1 },
    { x: x1 + w * 0.7, y: y1 + 1 },
    { x: x2 + 4, y: y1 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.2, pressureEnd: 0.5 });

  // Right stroke (top to bottom)
  _inkStroke(ctx, [
    { x: x2, y: y1 - 2 },
    { x: x2 + 1, y: y1 + h * 0.4 },
    { x: x2 - 1, y: y1 + h * 0.7 },
    { x: x2, y: y2 + 2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.4, pressureEnd: 0.3 });

  // Bottom stroke (right to left)
  _inkStroke(ctx, [
    { x: x2 + 4, y: y2 },
    { x: x1 + w * 0.6, y: y2 + 1 },
    { x: x1 + w * 0.3, y: y2 - 1 },
    { x: x1 - 4, y: y2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.3, pressureEnd: 0.5 });

  // Left stroke (bottom to top)
  _inkStroke(ctx, [
    { x: x1, y: y2 + 2 },
    { x: x1 - 1, y: y1 + h * 0.6 },
    { x: x1 + 1, y: y1 + h * 0.3 },
    { x: x1, y: y1 - 2 },
  ], { baseWidth: strokeWidth, color, pressureStart: 0.4, pressureEnd: 0.2 });
};

// Draw ink outline around a path (hand-drawn look)
const _inkOutline = (ctx, pathPoints, options = {}) => {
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

// ── Particle system ──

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
        _inkWash(ctx, screenX, p.y, p.size, p.color, 0.2);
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
export const particles = new ParticlePool(500);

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

// ── Game engine classes ──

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

// Global instances
export const screenShake = new ScreenShake();
export const hitstop = new HitstopManager();
export const camera = new CameraManager();

// ── Game object drawing functions ──

// Player animation pose system
export const getPlayerPose = (animState, animFrame, facing) => {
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

// Scarf physics state (persists between frames)
let scarfSegments = null;
const initScarf = () => {
  scarfSegments = [];
  for (let i = 0; i < 6; i++) {
    scarfSegments.push({ x: 0, y: 0, vx: 0, vy: 0 });
  }
};

// Deterministic hash from seed for modular part selection
const seedPart = (seed, mod) => ((seed * 2654435761) >>> 0) % mod;
const seedPart2 = (seed, mod) => ((seed * 340573321 + 7919) >>> 0) % mod;
const seedPart3 = (seed, mod) => ((seed * 1103515245 + 12345) >>> 0) % mod;
const seedPart4 = (seed, mod) => ((seed * 6364136223 + 1442695) >>> 0) % mod;

// Player position reference for shield facing (updated each frame by game loop)
let _playerPosRef = null;

const _drawPlayer = (ctx, x, y, f, gnd, frame, pvx = 0, pvy = 0, pose = null) => {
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

const _drawEnemy = (ctx, e, frame, skills, isReverse) => {
  if (e.type === 5) { _drawSwarm(ctx, e, frame, skills, isReverse); return; }

  const et = ENEMY_TYPES[e.type], c = et.colors;
  const seed = e.appearSeed || 0;
  // Derive modular parts from seed
  const hatStyle = e.type === 4 ? 3 : seedPart(seed, WOKOU_PARTS.hats);       // boss always wide-brim
  const beardStyle = e.type === 3 ? 0 : seedPart2(seed, WOKOU_PARTS.beards);  // ninja no beard
  const robeStyle = seedPart3(seed, WOKOU_PARTS.robeStyles);
  const accessory = seedPart4(seed, WOKOU_PARTS.accessories);
  const robeVariant = WOKOU_PARTS.robeVariants[seedPart(seed + 7, WOKOU_PARTS.robeVariants.length)];
  const robeColor = robeVariant[seedPart2(seed + 3, robeVariant.length)];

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

    // Subtle ground aura (mystical glow)
    const auraRadius = e.w * 0.7;
    const auraPulse = 1 + Math.sin(frame * 0.03) * 0.1;
    ctx.fillStyle = 'rgba(120,80,60,0.15)';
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

const _drawSwarm = (ctx, e, frame, skills, isReverse) => {
  if (!e.swarmOffsets) return;

  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;

  // When shielded, draw swarm as ghostly (50% opacity)
  ctx.save();
  if (e.shieldActive) {
    ctx.globalAlpha = 0.5;
  }

  // Organic ink cloud base
  _inkWash(ctx, cx, cy, 35, 'rgba(80,120,60,0.25)', 0.4);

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
const _drawScroll = (ctx, s, frame) => {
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
  ctx.font = `bold ${hanziFontSize}px "Noto Serif SC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.hanzi, centerX, sy + scrollH / 2 + 2);  // +2 accounts for rod offset
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';  // Reset to default
};

// Draw skill projectile with elemental brush stroke effects
const _drawSkillProjectile = (ctx, proj, frame) => {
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
    _inkWash(ctx, 0, 0, 22, 'rgba(204,68,34,0.4)', 0.5);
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
    _inkWash(ctx, 0, 0, 25 * frostPulse, 'rgba(120,180,230,0.4)', 0.3);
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
    _inkWash(ctx, 0, 0, 22 * auraPulse, 'rgba(255,255,120,0.5)', 0.4);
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
    _inkWash(ctx, x, y, auraSize * size * pulseScale, elem.glowColor, 0.5);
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
    _inkWash(ctx, x, y, 18 * size, 'rgba(204,68,34,0.3)', 0.4);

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
    _inkStroke(ctx, flamePoints, {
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
    _inkWash(ctx, x, y, 16 * size, elem.glowColor, 0.3);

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
    _inkWash(ctx, x, y, 14 * size, elem.glowColor, 0.4);

    // Main bolt with brush stroke (scaled)
    const jitter1 = Math.sin(frame * 0.8) * 3 * size;
    const jitter2 = Math.cos(frame * 1.2) * 3 * size;

    const boltPoints = [
      { x: x - dir * 14 * size, y: y + jitter1 },
      { x: x - dir * 6 * size, y: y - 4 * size + jitter2 },
      { x: x + dir * 2 * size, y: y + 3 * size - jitter1 },
      { x: x + dir * 12 * size, y: y + jitter2 * 0.5 },
    ];

    _inkStroke(ctx, boltPoints, {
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
    _inkWash(ctx, x, y, 16 * size, elem.glowColor, 0.35);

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

// ── Public Renderer singleton ──
const Renderer = {
  // Canvas state
  _canvas: null,
  _ctx: null,

  init(canvas) {
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');
  },

  clear(W, H) {
    if (!this._ctx) return;
    this._ctx.clearRect(0, 0, W, H);
  },

  // Update the player position reference (call each frame before drawing enemies)
  setPlayerPos(pos) {
    _playerPosRef = pos;
  },

  // Drawing methods
  drawPlayer(ctx, x, y, facing, grounded, frame, pvx, pvy, pose) {
    _drawPlayer(ctx, x, y, facing, grounded, frame, pvx, pvy, pose);
  },

  drawEnemy(ctx, e, frame, skills, isReverse) {
    if (e.type === 5) _drawSwarm(ctx, e, frame, skills, isReverse);
    else _drawEnemy(ctx, e, frame, skills, isReverse);
  },

  drawScroll(ctx, sc, frame) {
    _drawScroll(ctx, sc, frame);
  },

  drawProjectile(ctx, proj, frame) {
    _drawSkillProjectile(ctx, proj, frame);
  },

  drawParticles(ctx, camX) {
    particles.update();
    particles.render(ctx, camX);
  },

  spawnExplosion(x, y, color, size) {
    spawnExplosion(x, y, color, size);
  },

  spawnParticle(type, x, y, options) {
    particles.spawn(type, x, y, options);
  },

  // Expose primitives for use in HanziSamurai.jsx inline sections
  inkStroke(ctx, points, options) { _inkStroke(ctx, points, options); },
  inkWash(ctx, x, y, radius, color, irregularity) { _inkWash(ctx, x, y, radius, color, irregularity); },
  paperTexture(ctx, x, y, w, h, intensity) { _drawPaperTexture(ctx, x, y, w, h, intensity); },
  inkFrame(ctx, x, y, w, h, options) { _inkFrame(ctx, x, y, w, h, options); },
  inkOutline(ctx, pathPoints, options) { _inkOutline(ctx, pathPoints, options); },
  seededNoise(x, y, seed) { return seededNoise(x, y, seed); },
};

export default Renderer;
