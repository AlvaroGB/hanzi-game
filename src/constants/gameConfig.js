// ============================================================
// GAME CONFIGURATION CONSTANTS
// ============================================================

// Base design resolution — height is fixed, width adapts to screen aspect ratio
const BASE_W = 800, BASE_H = 450;
const H = BASE_H;
const _isMobileInit = typeof window !== 'undefined' && (
  (window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(hover: hover)').matches) || window.innerWidth < 768
);
const _screenAR = typeof window !== 'undefined' ? Math.max(window.innerWidth, window.innerHeight) / Math.min(window.innerWidth, window.innerHeight) : (16/9);
const GROUND = 395;
const SKILL_COOLDOWN = 30; // 0.5s at 60fps

// Last-stand mechanic
const LAST_STAND = {
  QUIZ_TIME: 300,      // 5 seconds per question (300 frames)
  INTRO_FRAMES: 60,    // 1s dramatic intro
  RESULT_FRAMES: 90,   // 1.5s result display
  HEAL_AMOUNT: 2,      // heal 2HP on success (1→3)
  MIN_CORRECT: 3,      // need 3/4 to pass
};

// ============================================================
// ELEMENTS (for visual effects)
// ============================================================
const ELEMENTS = [
  { id: 'fire', key: '1', color: '#cc4422', glowColor: 'rgba(204,68,34,0.4)', name: '火' },
  { id: 'ice', key: '2', color: '#6699cc', glowColor: 'rgba(102,153,204,0.4)', name: '冰' },
  { id: 'lightning', key: '3', color: '#cccc44', glowColor: 'rgba(204,204,68,0.4)', name: '雷' },
  { id: 'stone', key: '4', color: '#7a6644', glowColor: 'rgba(122,102,68,0.4)', name: '石' },
];

// ============================================================
// ELEMENTAL STATUS EFFECTS
// ============================================================
const STATUS_EFFECTS = {
  burning: {
    duration: 180,      // 3 seconds
    tickInterval: 30,   // Damage every 0.5s
    damage: 0.25,       // Damage per tick
    color: '#ff6600',
    particleColor: '#ff4400',
  },
  frozen: {
    duration: 120,      // 2 seconds
    speedMult: 0.2,     // 80% slower
    color: '#aaddff',
    particleColor: '#88ccff',
  },
  stunned: {
    duration: 90,       // 1.5 seconds
    color: '#887755',
    particleColor: '#665544',
  },
  electrified: {
    duration: 150,      // 2.5 seconds
    ticInterval: 15,    // Twitch every 0.25s
    color: '#ffff00',
    particleColor: '#ffee44',
  },
};

// ============================================================
// INK BRUSH COLOR PALETTE
// ============================================================
const INK = {
  // Paper tones
  paper: '#f5e6d3',
  paperDark: '#e8dcc8',
  paperLight: '#faf3e8',

  // Ink tones (for strokes and washes)
  inkLight: 'rgba(40,40,60,0.15)',
  inkMedium: 'rgba(40,40,60,0.35)',
  inkDark: 'rgba(40,40,60,0.55)',
  inkSolid: '#1a1a2e',
  inkFaint: 'rgba(40,40,60,0.08)',

  // Traditional accents
  vermilion: '#c0392b',
  vermilionLight: '#e74c3c',
  gold: '#c9a227',
  jade: '#4a8a4a',
  indigo: '#4a4a8a',
  ochre: '#8b7355',

  // Mountain layers (far to near)
  mountainFar: 'rgba(120,140,160,0.25)',
  mountainMid1: 'rgba(100,120,140,0.35)',
  mountainMid2: 'rgba(80,100,120,0.45)',
  mountainNear: 'rgba(60,90,70,0.55)',

  // Mist/fog
  mist: 'rgba(245,230,211,0.4)',
  mistLight: 'rgba(250,243,232,0.25)',
};

// ============================================================
// ENEMY TYPES — 1500s Chinese wokou pirates / smugglers
// ============================================================
const ENEMY_TYPES = [
  { name:'soldier', colors:{robe:'#5a4a3a',sash:'#8b2020',skin:'#d4a574',hair:'#2a1a0a',pants:'#3a3028'}, w:36, h:44, baseHP:3 },
  { name:'spear',   colors:{robe:'#4a5a3a',sash:'#6a6a2a',skin:'#c89860',hair:'#1a1a0a',pants:'#2a3020'}, w:36, h:44, baseHP:2 },
  { name:'brute',   colors:{robe:'#6a4030',sash:'#4a2a1a',skin:'#c4905a',hair:'#3a2010',pants:'#3a2820'}, w:40, h:48, baseHP:4 },
  { name:'ninja',   colors:{robe:'#2a2a3a',sash:'#4a3050',skin:'#cca070',hair:'#1a1a1a',pants:'#1a1a28'}, w:32, h:40, baseHP:2 },
  { name:'boss',    colors:{robe:'#3a0a0a',sash:'#c8a020',skin:'#d0a070',hair:'#1a0a0a',pants:'#2a1010'}, w:46, h:54, baseHP:8 },
  { name:'swarm',   colors:{robe:'#3a5a1a',sash:'#4a6a2a',skin:'#c89860',hair:'#2a2a0a',pants:'#2a3a18'}, w:48, h:36, baseHP:1 },
  { name:'archer',  colors:{robe:'#4a4a30',sash:'#6a5a2a',skin:'#c89860',hair:'#2a1a0a',pants:'#3a3a20'}, w:34, h:42, baseHP:2 },
];

// Modular appearance parts — combined via enemy seed for visual variety
// Each enemy gets a deterministic seed at spawn → picks hat, face, beard, robe style, accessory
const WOKOU_PARTS = {
  // Hat styles: 0=conical straw, 1=bandana, 2=topknot, 3=wide-brim hat, 4=bare head, 5=hood
  hats: 6,
  // Facial hair: 0=none, 1=thin mustache, 2=goatee, 3=full beard, 4=stubble
  beards: 5,
  // Robe patterns: 0=plain, 1=cross-collar wrap, 2=patched, 3=open chest, 4=layered
  robeStyles: 5,
  // Accessories: 0=none, 1=earring, 2=scar, 3=eyepatch
  accessories: 4,
  // Alternate robe colors for variety within same type
  robeVariants: [
    ['#5a4a3a','#4a3a2a','#6a5a4a','#5a5040'], // earth browns
    ['#3a4a4a','#4a5a5a','#2a3a3a','#3a4a3a'], // sea greens
    ['#5a3a3a','#6a3030','#4a2a2a','#5a3828'], // dark reds
    ['#4a4a3a','#3a3a2a','#5a5a4a','#4a4a38'], // olive/khaki
    ['#3a3040','#4a3a4a','#2a2030','#3a3038'], // dark indigo
  ],
};

// Enemy attack configurations (forgiving: long telegraphs, generous dodge windows)
const ENEMY_ATTACKS = {
  soldier: { telegraph: 40, attack: 15, recovery: 15, range: 45,  dmg: 1,   cd: 60  },
  spear:   { telegraph: 45, attack: 12, recovery: 15, range: 60,  dmg: 1,   cd: 70  },
  brute:   { telegraph: 55, attack: 20, recovery: 20, range: 50,  dmg: 1.5, cd: 90  },
  ninja:   { telegraph: 30, attack: 8,  recovery: 12, range: 180, dmg: 1,   cd: 80, projectile: true, projSpeed: 5, projLife: 60 },
  boss:    { telegraph: 50, attack: 25, recovery: 25, range: 60,  dmg: 2,   cd: 100 },
  swarm:   { telegraph: 25, attack: 15, recovery: 10, range: 45,  dmg: 0.5, cd: 50  },
  archer:  { telegraph: 45, attack: 10, recovery: 20, range: 220, dmg: 1,   cd: 90, projectile: true, projSpeed: 5.5, projLife: 80 },
};

// Platform types for visual variety
const PLATFORM_TYPES = {
  wooden: { color: '#8b6914', highlight: 'rgba(255,255,255,0.2)' },
  stone: { color: '#6b6b6b', highlight: 'rgba(255,255,255,0.1)' },
  bamboo: { color: '#5a8a4a', highlight: 'rgba(255,255,255,0.15)' },
};

// Platform cluster layout templates for variety
const CLUSTER_TEMPLATES = [
  'stairs_up',    // Ascending platforms (classic)
  'stairs_down',  // Descending platforms
  'valley',       // High-low-high pattern
  'tower',        // Vertical stack
  'bridge',       // Long horizontal stretch
];

export { BASE_W, BASE_H, H, GROUND, SKILL_COOLDOWN, LAST_STAND,
  ELEMENTS, STATUS_EFFECTS, INK,
  ENEMY_TYPES, WOKOU_PARTS, ENEMY_ATTACKS,
  PLATFORM_TYPES, CLUSTER_TEMPLATES,
  _isMobileInit, _screenAR };
