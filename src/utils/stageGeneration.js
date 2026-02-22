// ============================================================
// TERRAIN HEIGHTMAP SYSTEM + PROCEDURAL STAGE GENERATION
// ============================================================
import { H, GROUND, ENEMY_TYPES, PLATFORM_TYPES, CLUSTER_TEMPLATES } from '../constants/gameConfig.js';
import { LOCATION_THEMES, getLocationTheme } from '../constants/locationThemes.js';
import ENEMY_DIALOGUES from '../constants/enemyDialogues.js';

export const HEIGHTMAP_STEP = 20; // Sample every 20 world-pixels

export const generateHeightmap = (stageW, stageNum, rng) => {
  const samples = Math.ceil(stageW / HEIGHTMAP_STEP) + 1;
  const hm = new Float32Array(samples);
  // Amplitude grows with stage: gentle early, hillier later
  const amp1 = Math.min(28, 8 + stageNum * 2);   // Long rolling hills
  const amp2 = Math.min(15, 3 + stageNum * 1.2);  // Medium bumps
  const amp3 = Math.min(6, 1 + stageNum * 0.5);   // Small texture
  // Randomise phase offsets so every stage is unique
  const ph1 = rng() * Math.PI * 2, ph2 = rng() * Math.PI * 2, ph3 = rng() * Math.PI * 2;
  const freq1 = 0.003 + rng() * 0.002;  // ~200-330 px wavelength
  const freq2 = 0.008 + rng() * 0.004;  // ~80-125 px wavelength
  const freq3 = 0.02 + rng() * 0.01;    // ~30-60 px wavelength

  // Valley / peak tracking
  const valleys = [];
  const peaks = [];
  let prevY = 0;
  let prevSlope = 0;

  for (let i = 0; i < samples; i++) {
    const wx = i * HEIGHTMAP_STEP;
    let y = Math.sin(wx * freq1 + ph1) * amp1
          + Math.sin(wx * freq2 + ph2) * amp2
          + Math.sin(wx * freq3 + ph3) * amp3;
    // Flatten start zone (first 200px) and end zone (last 200px)
    if (wx < 200) y *= wx / 200;
    if (wx > stageW - 200) y *= (stageW - wx) / 200;
    hm[i] = y; // offset from GROUND (positive = lower, negative = higher)

    // Detect valleys/peaks for water placement
    if (i > 1) {
      const slope = y - prevY;
      if (prevSlope < 0 && slope >= 0 && y > 5) valleys.push({ idx: i - 1, x: (i - 1) * HEIGHTMAP_STEP, depth: y });
      if (prevSlope > 0 && slope <= 0 && y < -5) peaks.push({ idx: i - 1, x: (i - 1) * HEIGHTMAP_STEP, height: -y });
      prevSlope = slope;
    }
    prevY = y;
  }
  return { hm, valleys, peaks };
};

export const getGroundY = (worldX, heightmap) => {
  if (!heightmap) return GROUND;
  const { hm } = heightmap;
  const fi = worldX / HEIGHTMAP_STEP;
  const i0 = Math.max(0, Math.min(hm.length - 2, Math.floor(fi)));
  const i1 = i0 + 1;
  const t = Math.max(0, Math.min(1, fi - i0));
  const offset = hm[i0] + (hm[i1] - hm[i0]) * t;
  return GROUND + offset;
};

// ============================================================
// PROCEDURAL STAGE GENERATION
// ============================================================
export const seededRandom = (seed) => {
  let s = seed;
  return () => { s = (s * 16807 + 0) % 2147483647; return (s - 1) / 2147483646; };
};


export const generateStage = (stageNum) => {
  const rng = seededRandom(stageNum * 7919 + 1301);
  // Variable stage length: short early, wider range later
  const baseW = 2000 + Math.min(stageNum * 100, 1500);
  const variance = 800 + Math.min(stageNum * 50, 1000);
  const stageW = baseW + Math.floor(rng() * variance);
  const isLongStage = stageW >= 4000;

  // Generate terrain heightmap
  const heightmap = generateHeightmap(stageW, stageNum, rng);

  const platforms = [{ x: 0, y: GROUND, w: stageW, h: 60, type: 'ground' }];
  const houses = [];  // Decorative houses with walkable roofs

  // Get theme for this stage
  const theme = getLocationTheme(stageNum);
  const themeIdx = (stageNum - 1) % LOCATION_THEMES.length;

  // Generate river section (every 3rd stage starting at stage 3)
  const riverSections = [];
  if (stageNum >= 3 && stageNum % 3 === 0 && heightmap.valleys.length > 0) {
    // Pick the deepest valley for the river
    const bestValley = heightmap.valleys.reduce((a, b) => b.depth > a.depth ? b : a, heightmap.valleys[0]);
    const riverCenterX = bestValley.x;
    const riverW = 120 + Math.floor(rng() * 80); // 120-200px wide
    const startX = Math.max(250, riverCenterX - riverW / 2);
    const endX = Math.min(stageW - 250, startX + riverW);
    const bridgeW = 130 + Math.floor(rng() * 30);
    const bridgeX = startX + (endX - startX - bridgeW) / 2;
    riverSections.push({ startX, endX, bridgeX, bridgeW });
    // Add bridge as platform
    const bridgeY = getGroundY(bridgeX + bridgeW / 2, heightmap) - 2;
    platforms.push({ x: bridgeX, y: bridgeY, w: bridgeW, h: 14, type: 'wooden', isBridge: true });
  }

  // Generate puddles at minor valleys
  const puddles = [];
  for (const v of heightmap.valleys) {
    // Skip valleys used by rivers
    const inRiver = riverSections.some(r => v.x > r.startX - 30 && v.x < r.endX + 30);
    if (!inRiver && v.depth > 3 && rng() > 0.4) {
      puddles.push({ x: v.x, w: 40 + Math.floor(rng() * 40) });
    }
  }

  // Generate persistent clouds
  const clouds = [];
  const cloudCount = 4 + Math.floor(rng() * 5); // 4-8 clouds
  for (let i = 0; i < cloudCount; i++) {
    clouds.push({
      x: rng() * stageW,
      y: 30 + rng() * 100,
      w: 60 + rng() * 80,
      h: 20 + rng() * 20,
      speed: 0.15 + rng() * 0.3, // Slow parallax drift
      opacity: 0.15 + rng() * 0.2,
    });
  }

  // Generate persistent weather particles for all weather types
  const weatherParticles = [];
  if (theme.weather) {
    const wt = theme.weather.type;
    const counts = { rain: 80, snow: 50, leaves: 30, sand: 40, mist: 15, fireflies: 25 };
    const particleCount = counts[wt] || 30;
    for (let i = 0; i < particleCount; i++) {
      let vx, vy, size;
      switch (wt) {
        case 'rain':    vx = -1 - rng() * 0.5;         vy = 6 + rng() * 3;        size = 1; break;
        case 'snow':    vx = (rng() - 0.5) * 0.4;      vy = 0.5 + rng() * 0.8;    size = 2 + rng() * 2; break;
        case 'leaves':  vx = -0.5 + rng() * 0.3;       vy = 0.8 + rng() * 0.6;    size = 3 + rng() * 2; break;
        case 'sand':    vx = 1.5 + rng() * 1;          vy = -0.2 + rng() * 0.5;   size = 1 + rng() * 1.5; break;
        case 'mist':    vx = 0.1 + rng() * 0.15;       vy = (rng() - 0.5) * 0.05; size = rng(); break;
        case 'fireflies': vx = (rng() - 0.5) * 0.3;    vy = (rng() - 0.5) * 0.2;  size = 2; break;
        default:        vx = (rng() - 0.5) * 0.3;      vy = 0.5 + rng() * 0.5;    size = 2; break;
      }
      weatherParticles.push({
        x: rng() * stageW, y: wt === 'fireflies' ? 200 + rng() * 150 : (wt === 'sand' ? 200 + rng() * 180 : rng() * H),
        vx, vy, life: Math.floor(rng() * 200), maxLife: 150 + Math.floor(rng() * 100),
        size, phase: rng() * Math.PI * 2,
      });
    }
  }

  // Overlap checker — prevents platforms from being placed on top of each other
  // For moving platforms, checks the full sweep range (originX ± amplitude)
  const PAD = 20; // Minimum gap between platforms
  const overlapsExisting = (nx, ny, nw, nh, nAmp) => {
    const nLeft = (nAmp ? nx - nAmp : nx) - PAD;
    const nRight = (nAmp ? nx + nw + nAmp : nx + nw) + PAD;
    const nTop = ny - PAD;
    const nBot = ny + nh + PAD;
    for (const p of platforms) {
      if (p.type === 'ground') continue;
      const pLeft = (p.moving ? p.originX - p.amplitude : p.x) - PAD;
      const pRight = (p.moving ? p.originX + p.w + p.amplitude : p.x + p.w) + PAD;
      const pTop = p.y - PAD;
      const pBot = p.y + p.h + PAD;
      if (nLeft < pRight && nRight > pLeft && nTop < pBot && nBot > pTop) return true;
    }
    return false;
  };

  // Create vertically-varied platform clusters
  const clusterCount = 3 + Math.floor(rng() * 2);  // 3-4 clusters per stage
  const clusterSpacing = stageW / (clusterCount + 1);

  for (let c = 0; c < clusterCount; c++) {
    const clusterX = clusterSpacing * (c + 1) + Math.floor(rng() * 100 - 50);
    const clusterType = ['wooden', 'stone', 'bamboo'][Math.floor(rng() * 3)];

    // Select a cluster template for variety
    const template = CLUSTER_TEMPLATES[Math.floor(rng() * CLUSTER_TEMPLATES.length)];

    // Each cluster has 2-4 platforms at different heights
    const platInCluster = 2 + Math.floor(rng() * 3);

    // Create platforms based on template
    for (let p = 0; p < platInCluster; p++) {
      let tier, xOffset;

      switch (template) {
        case 'stairs_down':
          tier = platInCluster - 1 - p;  // Reverse: descending
          xOffset = (p - platInCluster / 2) * 80;
          break;
        case 'valley':
          // U-shape: edges high, middle low
          tier = Math.abs(p - (platInCluster - 1) / 2) < 1 ? 0 : 2;
          xOffset = (p - platInCluster / 2) * 100;
          break;
        case 'tower':
          // Vertical stack with small horizontal offset
          tier = p;
          xOffset = (p % 2) * 30 - 15;  // Alternating slight offset
          break;
        case 'bridge':
          // Long flat section
          tier = 1;  // All at same height
          xOffset = (p - platInCluster / 2) * 120;  // Wider spacing
          break;
        default:  // 'stairs_up'
          tier = p;
          xOffset = (p - platInCluster / 2) * 80;
      }

      const baseY = GROUND - 60 - tier * 55;  // Stacked vertically
      const y = baseY + Math.floor(rng() * 20 - 10);  // Slight variation
      const x = clusterX + xOffset + Math.floor(rng() * 40 - 20);
      const w = template === 'bridge' ? 100 + Math.floor(rng() * 40) : 80 + Math.floor(rng() * 60);

      const px = Math.max(100, Math.min(x, stageW - 200));
      const py = Math.max(180, y);
      if (!overlapsExisting(px, py, w, 16)) {
        platforms.push({ x: px, y: py, w, h: 16, type: clusterType, tier });
      }
    }

    // 40% chance to add a house in this cluster (use theme-specific style)
    if (rng() > 0.6 && theme.houseStyles) {
      const houseX = clusterX + Math.floor(rng() * 60 - 30);
      const houseW = 70 + Math.floor(rng() * 30);  // 70-100px wide
      const houseH = 50 + Math.floor(rng() * 30);  // 50-80px tall
      const roofH = 25 + Math.floor(rng() * 10);

      // Pick a house style from the theme
      const styleIdx = Math.floor(rng() * theme.houseStyles.length);
      const houseStyle = theme.houseStyles[styleIdx];

      const houseGroundY = getGroundY(houseX + houseW / 2, heightmap);
      houses.push({
        x: houseX,
        y: houseGroundY - houseH,
        w: houseW,
        h: houseH,
        roofH,
        style: houseStyle,
        themeIdx,  // Store theme for rendering
      });

      // Add rooftop as a platform (walkable)
      const roofPx = houseX - 10;
      const roofPy = houseGroundY - houseH - roofH + 5;
      const roofPw = houseW + 20;
      if (!overlapsExisting(roofPx, roofPy, roofPw, 12)) {
        platforms.push({ x: roofPx, y: roofPy, w: roofPw, h: 12, type: 'roof', houseIdx: houses.length - 1 });
      }
    }
  }

  // Add some floating bridge platforms between clusters
  for (let i = 0; i < clusterCount - 1; i++) {
    if (rng() > 0.5) {
      const bridgeX = clusterSpacing * (i + 1.5);
      const by = 320 + Math.floor(rng() * 40);
      const bw = 100 + Math.floor(rng() * 40);
      if (!overlapsExisting(bridgeX, by, bw, 14)) {
        platforms.push({ x: bridgeX, y: by, w: bw, h: 14, type: 'wooden', isBridge: true });
      }
    }
  }

  // ===== PROGRESSIVE PLATFORM COMPLEXITY =====
  // Stage 4+: moving platforms (horizontal oscillation)
  if (stageNum >= 4) {
    const movingCount = Math.min(3, 1 + Math.floor((stageNum - 4) / 4));
    for (let i = 0; i < movingCount; i++) {
      const mx = 300 + Math.floor(rng() * (stageW - 600));
      const my = Math.max(200, GROUND - 80 - Math.floor(rng() * 100));
      const mw = 70 + Math.floor(rng() * 30);
      const amp = 40 + Math.floor(rng() * 50);  // 40-90px amplitude
      const speed = 0.008 + rng() * 0.012;  // oscillation speed
      if (!overlapsExisting(mx, my, mw, 14, amp)) {
        platforms.push({
          x: mx, y: my, w: mw, h: 14,
          type: 'wooden', moving: true,
          originX: mx, amplitude: amp, moveSpeed: speed,
          movePhase: rng() * Math.PI * 2,
        });
      }
    }
  }

  // Stage 7+: crumbling platforms
  if (stageNum >= 7) {
    const crumbleCount = Math.min(4, 1 + Math.floor((stageNum - 7) / 3));
    for (let i = 0; i < crumbleCount; i++) {
      const cx = 200 + Math.floor(rng() * (stageW - 400));
      const cy = Math.max(200, GROUND - 50 - Math.floor(rng() * 120));
      const cw = 60 + Math.floor(rng() * 40);
      if (!overlapsExisting(cx, cy, cw, 14)) {
        platforms.push({
          x: cx, y: cy, w: cw, h: 14,
          type: 'stone', crumble: true,
          crumbleTimer: -1, shakeOffset: 0,
        });
      }
    }
  }

  // Stage 10+: one-way platforms (can jump through from below)
  if (stageNum >= 10) {
    const oneWayCount = Math.min(4, 1 + Math.floor((stageNum - 10) / 4));
    for (let i = 0; i < oneWayCount; i++) {
      const ox = 200 + Math.floor(rng() * (stageW - 400));
      const oy = Math.max(210, GROUND - 70 - Math.floor(rng() * 100));
      const ow = 70 + Math.floor(rng() * 40);
      if (!overlapsExisting(ox, oy, ow, 10)) {
        platforms.push({ x: ox, y: oy, w: ow, h: 10, type: 'bamboo', oneWay: true });
      }
    }
  }

  // Stage 15+: higher vertical reach — extra elevated platforms
  if (stageNum >= 15) {
    const highCount = 1 + Math.floor((stageNum - 15) / 5);
    for (let i = 0; i < Math.min(3, highCount); i++) {
      const hx = 300 + Math.floor(rng() * (stageW - 600));
      const hy = 150 + Math.floor(rng() * 40);
      const hw = 60 + Math.floor(rng() * 30);
      if (!overlapsExisting(hx, hy, hw, 14)) {
        platforms.push({ x: hx, y: hy, w: hw, h: 14, type: ['wooden', 'stone', 'bamboo'][Math.floor(rng() * 3)] });
      }
    }
  }

  const sortedPlats = platforms.slice(1).sort((a, b) => a.x - b.x);

  const scrollsPerStage = 4 + Math.floor(rng() * 3); // 4, 5, or 6 scrolls
  const scrollPositions = [];
  const scrollSpacing = stageW / (scrollsPerStage + 1);
  const scrollH = 38; // Must match the scroll height in drawScroll
  for (let i = 0; i < scrollsPerStage; i++) {
    const baseX = scrollSpacing * (i + 1);
    const scrollX = baseX + Math.floor(rng() * 80 - 40);
    const clampedX = Math.max(350, Math.min(scrollX, stageW - 100));

    // Find the best surface to place this scroll on
    // Priority: 1) Platform the scroll is directly above, 2) Ground
    let py = getGroundY(clampedX, heightmap) - scrollH; // Default: sit on ground (follows terrain)

    // Check if scroll is positioned above a platform (within platform width)
    const platformBelow = sortedPlats.find(p =>
      clampedX >= p.x - 10 && clampedX <= p.x + p.w + 10 && p.y < GROUND
    );

    if (platformBelow && rng() > 0.3) {
      // Place scroll on top of platform (scroll bottom touches platform top)
      py = platformBelow.y - scrollH;
    }

    scrollPositions.push({ x: clampedX, py });
  }

  // Enemy count scales with stage width + slight stage progression bonus
  const baseDensity = stageW / 280;
  const stageBonus = Math.min(stageNum * 0.5, 6);
  const enemyCount = Math.max(5, Math.min(24, Math.floor(baseDensity + stageBonus)));
  const enemySpacing = stageW / (enemyCount + 1);
  const enemies = [];

  // Helper to check if position is too close to any scroll
  const MIN_SCROLL_DISTANCE = 80;  // Minimum distance from scroll center
  const isTooCloseToScroll = (ex) => {
    return scrollPositions.some(scroll => Math.abs(ex - scroll.x) < MIN_SCROLL_DISTANCE);
  };

  const PLAYER_START_X = 60;
  const MIN_PLAYER_DISTANCE = 500; // Breathing room — no enemy within 500px of player start

  for (let i = 0; i < enemyCount; i++) {
    const baseX = enemySpacing * (i + 1);
    let x = baseX + Math.floor(rng() * 60 - 30);

    // Ensure minimum distance from player start position
    if (x < PLAYER_START_X + MIN_PLAYER_DISTANCE) {
      x = PLAYER_START_X + MIN_PLAYER_DISTANCE + Math.floor(rng() * 60);
    }

    // Adjust position if too close to a scroll (try up to 5 times)
    let attempts = 0;
    while (isTooCloseToScroll(x) && attempts < 5) {
      // Try shifting left or right
      const shift = (rng() > 0.5 ? 1 : -1) * (MIN_SCROLL_DISTANCE + Math.floor(rng() * 40));
      x = Math.max(PLAYER_START_X + MIN_PLAYER_DISTANCE, Math.min(stageW - 50, baseX + shift));
      attempts++;
    }

    let type;
    if (i === enemyCount - 1 && stageNum >= 5) type = 4; // Boss from stage 5+
    else if (stageNum >= 2 && rng() < 0.12) type = 5;    // Swarm from stage 2+
    else {
      // Gradually introduce enemy types as stages progress
      let typePool;
      if (stageNum <= 1) typePool = [0, 0, 1];                          // Mostly soldiers, some spear
      else if (stageNum <= 3) typePool = [0, 1, 1, 6];                  // Add archers
      else if (stageNum <= 5) typePool = [0, 1, 2, 3, 6];              // Add brutes + ninjas
      else if (stageNum <= 8) typePool = [0, 1, 2, 3, 6, 6, 3];        // More archers & ninjas
      else if (stageNum <= 12) typePool = [0, 1, 2, 3, 6, 3, 2, 6];    // Balanced mix
      else typePool = [0, 1, 2, 3, 6, 3, 2, 6, 2];                     // Late game: heavy variety
      type = typePool[Math.floor(rng() * typePool.length)];
    }
    const et = ENEMY_TYPES[type];
    let onGround = true;
    let platIdx = -1;
    if (type !== 5) {
      const nearPlat = sortedPlats.findIndex(p => Math.abs(p.x + p.w / 2 - x) < 80);
      if (nearPlat >= 0 && rng() > 0.6) { onGround = false; platIdx = nearPlat; }
    }
    const platY = onGround ? getGroundY(x, heightmap) : sortedPlats[platIdx].y;
    const pL = Math.max(0, x - 80 - Math.floor(rng() * 60));
    const pR = Math.min(stageW - 40, x + 80 + Math.floor(rng() * 60));
    const dlg = ENEMY_DIALOGUES[Math.floor(rng() * ENEMY_DIALOGUES.length)];

    // Calculate platform-specific bounds for platform enemies
    let enemyPL = pL;
    let enemyPR = pR;
    if (!onGround && platIdx >= 0) {
      const plat = sortedPlats[platIdx];
      enemyPL = plat.x + 5;  // Keep enemy 5px from platform edge
      enemyPR = plat.x + plat.w - et.w - 5;
    }

    // Generate appearance seed for modular wokou look
    const appearSeed = Math.floor(rng() * 100000);

    enemies.push({
      id: i + 1, x: (!onGround && platIdx >= 0) ? Math.max(enemyPL, Math.min(enemyPR, x)) : x, y: platY - et.h, w: et.w, h: et.h,
      vy: 0,  // Vertical velocity for gravity
      dir: rng() > 0.5 ? 1 : -1,
      hp: et.baseHP + (type === 5 ? 0 : Math.min(15, Math.floor(Math.sqrt(stageNum) * 1.5))),
      maxHP: et.baseHP + (type === 5 ? 0 : Math.min(15, Math.floor(Math.sqrt(stageNum) * 1.5))),
      spd: type === 5 ? 0.5 : (et.name === 'ninja' ? 1.8 : et.name === 'archer' ? 0.6 : et.name === 'brute' ? 0.7 : et.name === 'boss' ? 0.6 : 1),
      dlg, showDlg: false, dTimer: 0, dlgDuration: 0,
      pL: enemyPL, pR: enemyPR, og: onGround, platIdx, type,
      appearSeed, // deterministic modular appearance
      state: 'idle', stateTimer: Math.floor(rng() * 120) + 60,
      alertRange: type === 5 ? 150 : (et.name === 'archer' ? 260 : et.name === 'ninja' ? 180 : et.name === 'boss' ? 250 : 200),
      chaseSpeed: type === 5 ? 0.8 : (et.name === 'archer' ? 0.8 : et.name === 'ninja' ? 2.5 : et.name === 'brute' ? 1.5 : et.name === 'boss' ? 1.2 : 1.8),
      // Death animation
      dying: false, deathTimer: 0, deathParticlesSpawned: false,
      // Attack system
      attackCooldown: 0, attackState: null, attackTimer: 0, attackHitDealt: false,
      shieldSkillIdx: -1, shieldVocab: null, shieldElement: null, shieldActive: false, shieldCooldown: 0,
      swarmOffsets: type === 5 ? Array.from({ length: 10 }, () => ({
        ox: (rng() - 0.5) * 30, oy: (rng() - 0.5) * 20,
        phase: rng() * Math.PI * 2, speed: 0.05 + rng() * 0.08,
      })) : null,
      swarmBuzzTimer: 0,
    });
  }

  // ── Elite Enemy (Mini-Boss) ── Stage 6+: one random enemy becomes Elite
  if (stageNum >= 6) {
    const ELITE_TITLES = [
      '铁壁将军', '赤焰魔', '暗影刺客', '雷霆武士', '石甲巨人',
      '风暴猎手', '冰霜剑豪', '烈火鬼王', '碎骨修罗', '噬魂夜叉',
    ];
    const eliteCandidates = enemies.filter(e => e.type !== 4 && e.type !== 5); // not boss or swarm
    if (eliteCandidates.length > 0) {
      const elite = eliteCandidates[Math.floor(rng() * eliteCandidates.length)];
      elite.isElite = true;
      elite.eliteTitle = ELITE_TITLES[Math.floor(rng() * ELITE_TITLES.length)];
      // 2× size
      elite.w = Math.round(elite.w * 2);
      elite.h = Math.round(elite.h * 2);
      elite.y = elite.y - (elite.h / 2); // adjust for increased height
      // 3× HP
      elite.hp *= 3;
      elite.maxHP *= 3;
      // Double shield (requires two breaks with different elements)
      elite.doubleShield = true;
      elite.shieldBreaks = 0; // tracks how many shields have been broken
      // Guaranteed battle cry on alert
      elite.showDlg = true;
      elite.dlgDuration = 480;
    }
  }

  // ── Enemy Duel Event ── Stage 3+: occasionally two adjacent enemies duel each other
  if (stageNum >= 3 && rng() < 0.30) {
    const duelCandidates = enemies.filter(e => e.type !== 4 && e.type !== 5 && !e.isElite && e.og);
    if (duelCandidates.length >= 2) {
      // Find two enemies close together on the ground
      duelCandidates.sort((a, b) => a.x - b.x);
      let bestPair = null, bestDist = Infinity;
      for (let i = 0; i < duelCandidates.length - 1; i++) {
        const dist = Math.abs(duelCandidates[i + 1].x - duelCandidates[i].x);
        if (dist < bestDist && dist < 200) { bestDist = dist; bestPair = [duelCandidates[i], duelCandidates[i + 1]]; }
      }
      if (bestPair) {
        const [a, b] = bestPair;
        // Position them facing each other
        const midX = (a.x + b.x) / 2;
        a.x = midX - 40; b.x = midX + 40;
        a.dir = 1; b.dir = -1; // face each other
        // Mark as dueling
        const duelId = Math.floor(rng() * 99999);
        a.duel = { id: duelId, partnerId: b.id, role: 'left', phase: 'fighting', timer: 0 };
        b.duel = { id: duelId, partnerId: a.id, role: 'right', phase: 'fighting', timer: 0 };
        // Each gets a fresh dialogue to shout during the duel
        a.dlg = ENEMY_DIALOGUES[Math.floor(rng() * ENEMY_DIALOGUES.length)];
        b.dlg = ENEMY_DIALOGUES[Math.floor(rng() * ENEMY_DIALOGUES.length)];
        a.showDlg = true; a.dlgDuration = 600; // 10s
        b.showDlg = true; b.dlgDuration = 600;
        a.state = 'idle'; a.stateTimer = 999; // keep them locked in duel
        b.state = 'idle'; b.stateTimer = 999;
      }
    }
  }

  // ── Environmental Hazards ──────────────────────────────────
  const hazards = [];

  // Vocab Barriers (stage 3+): vertical walls blocking path, must use matching skill
  if (stageNum >= 3) {
    const barrierCount = Math.min(4, 1 + Math.floor((stageNum - 3) / 3));
    const barrierSpacing = stageW / (barrierCount + 2);
    for (let i = 0; i < barrierCount; i++) {
      const bx = barrierSpacing * (i + 1.5) + Math.floor(rng() * 100 - 50);
      const clampedX = Math.max(600, Math.min(bx, stageW - 300));
      // Don't place too close to scrolls or other hazards
      const tooClose = scrollPositions.some(sc => Math.abs(sc.x - clampedX) < 120)
        || hazards.some(h => Math.abs(h.x - clampedX) < 200);
      if (tooClose) continue;
      const groundY = getGroundY(clampedX, heightmap);
      const barrierH = 60 + Math.floor(rng() * 20);
      hazards.push({
        type: 'barrier',
        x: clampedX, y: groundY - barrierH, w: 18, h: barrierH,
        hp: 1, maxHP: 1,
        skillIdx: -1, // assigned at stage init (needs skills)
        shatterTimer: -1,
        shatterParticles: false,
      });
    }
  }

  // Hanzi Boulders (stage 4+): roll from right, hanzi painted on, tap skill to shatter or jump
  if (stageNum >= 4) {
    const boulderCount = Math.min(5, 1 + Math.floor((stageNum - 4) / 2));
    for (let i = 0; i < boulderCount; i++) {
      const spawnX = 800 + Math.floor(rng() * (stageW - 1200));
      const tooClose = hazards.some(h => Math.abs(h.x - spawnX) < 250);
      if (tooClose) continue;
      const radius = 18 + Math.floor(rng() * 8);
      hazards.push({
        type: 'boulder',
        x: spawnX, y: -999, // off-screen until triggered
        radius,
        vx: 0, vy: 0,
        rollSpeed: -(1.8 + rng() * 1.2), // rolls leftward
        rotation: 0,
        skillIdx: -1, // assigned at stage init
        triggered: false,
        triggerX: spawnX, // player must pass this X to trigger
        shattered: false,
        shatterTimer: -1,
      });
    }
  }

  // Generate theme-specific decorations (less dense to avoid crowding)
  const decorations = [];
  if (theme.decorations) {
    const decorSpacing = 280 + Math.floor(rng() * 120);  // Wider spacing to avoid crowding
    for (let x = 100; x < stageW - 100; x += decorSpacing) {
      const decorType = theme.decorations[Math.floor(rng() * theme.decorations.length)];
      const decorX = x + Math.floor(rng() * 60 - 30);
      decorations.push({ x: decorX, type: decorType, scale: 0.8 + rng() * 0.4 });
    }
  }

  // Keep legacy trees/lanterns for backward compatibility, but reduce density
  const trees = [];
  for (let x = 60; x < stageW; x += 350 + Math.floor(rng() * 200)) trees.push(x);
  const lanterns = [];
  for (let x = 250; x < stageW; x += 400 + Math.floor(rng() * 200)) lanterns.push(x);

  return { stageW, isLongStage, scrollsPerStage, platforms, sortedPlats, scrollPositions, enemies, hazards, trees, lanterns, houses, decorations, themeIdx, heightmap, riverSections, puddles, clouds, weatherParticles };
};
