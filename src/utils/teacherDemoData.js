// ============================================================
// ENRICHED DEMO DATA — Realistic SRS entries for TeacherDashboard demo mode
// ============================================================
import { ALL_VOCAB } from '../constants/vocabData.js';

const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const DAY = 86400000;

function makeCard(interval, reps, ease, daysAgo) {
  const now = Date.now();
  return {
    interval,
    repetitions: reps,
    easeFactor: ease,
    nextReview: now + (interval - daysAgo) * DAY,
    lastSeen: now - daysAgo * DAY,
  };
}

function emptyCard() {
  return { interval: 0, repetitions: 0, easeFactor: 2.5, nextReview: 0, lastSeen: 0 };
}

function makeSrsEntry(profile, wordIndex, confusePairId) {
  const now = Date.now();
  const cards = {};

  if (profile === 'strong') {
    // Well mastered: high interval, high ease
    SKILLS.forEach(sk => {
      cards[sk] = makeCard(
        14 + Math.floor(Math.random() * 30),
        4 + Math.floor(Math.random() * 3),
        2.3 + Math.random() * 0.4,
        Math.floor(Math.random() * 10) + 5,
      );
    });
  } else if (profile === 'learning') {
    // Fragile: low interval, middling ease
    SKILLS.forEach(sk => {
      const isProductive = sk === 'production' || sk === 'writing' || sk === 'phonetics';
      cards[sk] = makeCard(
        isProductive ? 1 + Math.floor(Math.random() * 3) : 3 + Math.floor(Math.random() * 5),
        1 + Math.floor(Math.random() * 2),
        isProductive ? 1.5 + Math.random() * 0.5 : 1.8 + Math.random() * 0.4,
        Math.floor(Math.random() * 3) + 1,
      );
    });
  } else if (profile === 'weak') {
    // Struggling: very low ease, some skills barely touched
    SKILLS.forEach(sk => {
      if ((sk === 'writing' || sk === 'phonetics') && Math.random() > 0.4) {
        cards[sk] = emptyCard();
        return;
      }
      cards[sk] = makeCard(
        1 + Math.floor(Math.random() * 2),
        1,
        1.3 + Math.random() * 0.3,
        Math.floor(Math.random() * 2),
      );
    });
  } else if (profile === 'new') {
    // Just started: 1-2 reps on core skills only
    for (const sk of ['recall', 'reading', 'listening']) {
      cards[sk] = makeCard(1, 1, 2.2 + Math.random() * 0.3, 1);
    }
    cards.production = emptyCard();
    cards.phonetics = emptyCard();
    cards.writing = emptyCard();
  }

  const confusedWith = {};
  if (confusePairId) {
    confusedWith[confusePairId] = 1 + Math.floor(Math.random() * 4);
  }

  return {
    ...cards,
    context: {
      isolationHits: Math.floor(Math.random() * 10),
      isolationMisses: Math.floor(Math.random() * 3),
      contextHits: Math.floor(Math.random() * 5),
      contextMisses: Math.floor(Math.random() * 2),
    },
    speed: Object.fromEntries(SKILLS.map(sk => [sk, cards[sk]?.lastSeen > 0 ? 1500 + Math.random() * 2000 : null])),
    confusedWith,
    lastSeen: now - Math.floor(Math.random() * 5) * DAY,
  };
}

function buildDemoSrsData(hsk1Words, profile, config) {
  const { strongCount, learningCount, weakCount, newCount, confusePairs } = config;
  const srs = {};
  let idx = 0;

  // Strong words
  for (let i = 0; i < strongCount && idx < hsk1Words.length; i++, idx++) {
    const w = hsk1Words[idx];
    const pair = confusePairs.find(p => p[0] === w.id);
    srs[w.id] = makeSrsEntry('strong', idx, pair?.[1]);
  }
  // Learning words
  for (let i = 0; i < learningCount && idx < hsk1Words.length; i++, idx++) {
    const w = hsk1Words[idx];
    const pair = confusePairs.find(p => p[0] === w.id);
    srs[w.id] = makeSrsEntry('learning', idx, pair?.[1]);
  }
  // Weak words
  for (let i = 0; i < weakCount && idx < hsk1Words.length; i++, idx++) {
    const w = hsk1Words[idx];
    srs[w.id] = makeSrsEntry('weak', idx);
  }
  // New words
  for (let i = 0; i < newCount && idx < hsk1Words.length; i++, idx++) {
    const w = hsk1Words[idx];
    srs[w.id] = makeSrsEntry('new', idx);
  }

  return srs;
}

// Build demo data using real vocab IDs from the vocabulary file
const HSK1_WORDS = ALL_VOCAB.filter(v => v.hsk === 1).slice(0, 80);
const HSK2_WORDS = ALL_VOCAB.filter(v => v.hsk === 2).slice(0, 80);

// Confusable pairs: words that are genuinely similar
const CONFUSE_PAIRS_1 = [
  [HSK1_WORDS[0]?.id, HSK1_WORDS[1]?.id],
  [HSK1_WORDS[5]?.id, HSK1_WORDS[6]?.id],
  [HSK1_WORDS[10]?.id, HSK1_WORDS[11]?.id],
].filter(p => p[0] && p[1]);

const CONFUSE_PAIRS_2 = [
  [HSK2_WORDS[0]?.id, HSK2_WORDS[1]?.id],
  [HSK2_WORDS[3]?.id, HSK2_WORDS[4]?.id],
].filter(p => p[0] && p[1]);

// Li Wei: HSK 1 student, ~60% mastered, solid learner
const DEMO_SRS_LI_WEI = buildDemoSrsData(HSK1_WORDS, 'learning', {
  strongCount: 30,
  learningCount: 12,
  weakCount: 5,
  newCount: 3,
  confusePairs: CONFUSE_PAIRS_1,
});

// Maria Santos: HSK 2 student, ~40% mastered, many fragile
const DEMO_SRS_MARIA = {
  ...buildDemoSrsData(HSK1_WORDS, 'good', {
    strongCount: 45,
    learningCount: 15,
    weakCount: 8,
    newCount: 5,
    confusePairs: CONFUSE_PAIRS_1,
  }),
  ...buildDemoSrsData(HSK2_WORDS, 'learning', {
    strongCount: 10,
    learningCount: 20,
    weakCount: 10,
    newCount: 5,
    confusePairs: CONFUSE_PAIRS_2,
  }),
};

// James Park: HSK 1 beginner, ~10% mastered, mostly unseen
const DEMO_SRS_JAMES = buildDemoSrsData(HSK1_WORDS, 'new', {
  strongCount: 3,
  learningCount: 4,
  weakCount: 2,
  newCount: 3,
  confusePairs: CONFUSE_PAIRS_1,
});

// Compute stats from srsData so demo students have studyMinutes, weakestSkill, lastActive
function computeDemoStats(srsData) {
  const entries = Object.values(srsData);
  let wordsInMemory = 0;
  let lastSeen = 0;
  const skillTotals = {};
  const skillCounts = {};
  SKILLS.forEach(sk => { skillTotals[sk] = 0; skillCounts[sk] = 0; });

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const anyLastSeen = Math.max(
      entry.recall?.lastSeen || 0, entry.reading?.lastSeen || 0, entry.listening?.lastSeen || 0,
    );
    if (anyLastSeen > 0) wordsInMemory++;
    if (anyLastSeen > lastSeen) lastSeen = anyLastSeen;
    for (const sk of SKILLS) {
      const card = entry[sk];
      if (card && typeof card.interval === 'number' && card.repetitions > 0) {
        skillTotals[sk] += card.interval;
        skillCounts[sk]++;
      }
    }
  }

  let weakestSkill = 'recall';
  let minAvg = Infinity;
  for (const sk of SKILLS) {
    if (skillCounts[sk] === 0) { weakestSkill = sk; minAvg = -1; break; }
    const avg = skillTotals[sk] / skillCounts[sk];
    if (avg < minAvg) { minAvg = avg; weakestSkill = sk; }
  }

  const totalReps = SKILLS.reduce((sum, sk) => sum + (skillCounts[sk] || 0), 0);
  return {
    wordsInMemory,
    weakestSkill,
    studyMinutes: Math.round(totalReps * 1.2),
    lastActive: lastSeen > 0 ? new Date(lastSeen) : null,
  };
}

export const DEMO_STUDENTS = [
  {
    uid: 'demo-1',
    displayName: 'Li Wei',
    email: 'liwei@demo.example',
    hskLevel: 1,
    srsData: DEMO_SRS_LI_WEI,
    isDemo: true,
    ...computeDemoStats(DEMO_SRS_LI_WEI),
  },
  {
    uid: 'demo-2',
    displayName: 'Maria Santos',
    email: 'maria@demo.example',
    hskLevel: 2,
    srsData: DEMO_SRS_MARIA,
    isDemo: true,
    ...computeDemoStats(DEMO_SRS_MARIA),
  },
  {
    uid: 'demo-3',
    displayName: 'James Park',
    email: 'james@demo.example',
    hskLevel: 1,
    srsData: DEMO_SRS_JAMES,
    isDemo: true,
    ...computeDemoStats(DEMO_SRS_JAMES),
  },
];
