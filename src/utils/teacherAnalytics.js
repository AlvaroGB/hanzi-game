// ============================================================
// TEACHER DASHBOARD ANALYTICS — Pure functions for dashboard metrics
// ============================================================
import { ALL_VOCAB, VOCAB_BY_ID } from '../constants/vocabData.js';
import { t, getSkillLabel } from './i18n.js';

const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const RECEPTIVE_SKILLS = ['recall', 'reading', 'listening'];
const PRODUCTIVE_SKILLS = ['production', 'phonetics', 'writing'];

// ── HSK Vocabulary Index (computed once) ─────────────────────────────────────

let _vocabByHskCache = null;

/** Returns { 1: [id, ...], 2: [id, ...], 3: [id, ...] } */
export function getVocabByHsk() {
  if (_vocabByHskCache) return _vocabByHskCache;
  const map = { 1: [], 2: [], 3: [] };
  for (const v of ALL_VOCAB) {
    const level = v.hsk;
    if (level >= 1 && level <= 3) map[level].push(v.id);
  }
  _vocabByHskCache = map;
  return map;
}

// ── Word-level classification ────────────────────────────────────────────────

function classifyWord(entry) {
  if (!entry || typeof entry !== 'object') return 'unseen';

  // Check if any skill has been seen
  let seenCount = 0;
  let totalInterval = 0;
  let totalEase = 0;

  for (const sk of SKILLS) {
    const card = entry[sk];
    if (card && card.lastSeen > 0) {
      seenCount++;
      totalInterval += card.interval || 0;
      totalEase += card.easeFactor || 2.5;
    }
  }

  if (seenCount === 0) return 'unseen';

  const avgInterval = totalInterval / seenCount;
  const avgEase = totalEase / seenCount;

  // Mastered: solid interval + healthy ease factor
  if (avgInterval > 7 && avgEase > 2.0) return 'mastered';

  return 'fragile';
}

// ── Per-student summary stats (roster row) ───────────────────────────────────

/**
 * Compute the lightweight per-student summary the roster shows: how many words
 * are in memory, the weakest skill ("Needs work"), a rough study-minutes figure,
 * and the last-active date. Pure — used by both the classic dashboard and the
 * minimal Teacher mode so the two never drift.
 */
export function computeStudentStats(srsData) {
  if (!srsData || typeof srsData !== 'object') {
    return { wordsInMemory: 0, weakestSkill: 'recall', studyMinutes: 0, lastActive: null, hskLevel: 1 };
  }
  const entries = Object.values(srsData);

  let wordsInMemory = 0;
  let lastSeen = 0;
  const skillTotals = {};
  const skillCounts = {};
  SKILLS.forEach(sk => { skillTotals[sk] = 0; skillCounts[sk] = 0; });

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const anyLastSeen = Math.max(
      entry.recall?.lastSeen || 0,
      entry.reading?.lastSeen || 0,
      entry.listening?.lastSeen || 0,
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

  // Weakest = skill with lowest average interval (most needs work)
  let weakestSkill = 'recall';
  let minAvg = Infinity;
  for (const sk of SKILLS) {
    if (skillCounts[sk] === 0) { weakestSkill = sk; minAvg = -1; break; }
    const avg = skillTotals[sk] / skillCounts[sk];
    if (avg < minAvg) { minAvg = avg; weakestSkill = sk; }
  }

  // Rough study time: sum of repetitions × 1.2 min per rep
  const totalReps = SKILLS.reduce((sum, sk) => sum + (skillCounts[sk] || 0), 0);
  const studyMinutes = Math.round(totalReps * 1.2);

  return {
    wordsInMemory,
    weakestSkill,
    studyMinutes,
    lastActive: lastSeen > 0 ? new Date(lastSeen) : null,
    hskLevel: 1,
  };
}

// ── Feature 1: HSK Exam Readiness ────────────────────────────────────────────

/**
 * Compute readiness stats for a student against a target HSK level.
 * HSK readiness is cumulative: HSK 2 includes HSK 1 + HSK 2 words.
 */
export function computeHskReadiness(srsData, targetHskLevel) {
  const vocabByHsk = getVocabByHsk();
  const targetIds = [];
  for (let lvl = 1; lvl <= targetHskLevel; lvl++) {
    targetIds.push(...(vocabByHsk[lvl] || []));
  }

  let mastered = 0;
  let fragile = 0;
  let unseen = 0;

  for (const id of targetIds) {
    const status = classifyWord(srsData?.[id]);
    if (status === 'mastered') mastered++;
    else if (status === 'fragile') fragile++;
    else unseen++;
  }

  return { mastered, fragile, unseen, total: targetIds.length };
}

/**
 * Compute class-level readiness by averaging across students.
 */
export function computeClassReadiness(students, hskLevel) {
  const target = hskLevel || 1;
  let totalMastered = 0, totalFragile = 0, totalUnseen = 0, totalWords = 0;

  for (const s of students) {
    if (s.isDemo && !s.srsData) continue;
    const r = computeHskReadiness(s.srsData, target);
    totalMastered += r.mastered;
    totalFragile += r.fragile;
    totalUnseen += r.unseen;
    totalWords += r.total;
  }

  const count = students.length || 1;
  return {
    mastered: Math.round(totalMastered / count),
    fragile: Math.round(totalFragile / count),
    unseen: Math.round(totalUnseen / count),
    total: totalWords > 0 ? Math.round(totalWords / count) : 0,
  };
}

// ── Feature 2: Student Drilldown Analytics ───────────────────────────────────

/**
 * Compute 0-1 skill scores for radar chart.
 * Normalizes average interval to a 14-day ceiling.
 */
export function computeSkillRadarData(srsData) {
  if (!srsData || typeof srsData !== 'object') {
    return Object.fromEntries(SKILLS.map(s => [s, 0]));
  }

  const MAX_INTERVAL = 14;
  const sums = {};
  const counts = {};
  SKILLS.forEach(sk => { sums[sk] = 0; counts[sk] = 0; });

  for (const entry of Object.values(srsData)) {
    if (!entry || typeof entry !== 'object') continue;
    for (const sk of SKILLS) {
      const card = entry[sk];
      if (card && card.lastSeen > 0) {
        sums[sk] += Math.min((card.interval || 0) / MAX_INTERVAL, 1);
        counts[sk]++;
      }
    }
  }

  const scores = {};
  for (const sk of SKILLS) {
    scores[sk] = counts[sk] > 0 ? +(sums[sk] / counts[sk]).toFixed(3) : 0;
  }
  return scores;
}

/**
 * Compare receptive vs productive skill averages.
 */
export function computeReceptiveVsProductive(radarData) {
  const avg = (skills) => {
    const vals = skills.map(s => radarData[s] || 0);
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };
  return {
    receptive: +avg(RECEPTIVE_SKILLS).toFixed(3),
    productive: +avg(PRODUCTIVE_SKILLS).toFixed(3),
  };
}

/**
 * Get top 10 most overdue words for a student.
 */
export function getOverdueWords(srsData, limit = 10) {
  if (!srsData) return [];
  const now = Date.now();
  const results = [];

  for (const [id, entry] of Object.entries(srsData)) {
    if (!entry || typeof entry !== 'object') continue;
    let maxOverdue = 0;
    const overdueSkills = [];

    for (const sk of SKILLS) {
      const card = entry[sk];
      if (card && card.nextReview > 0 && card.lastSeen > 0) {
        const overdueDays = (now - card.nextReview) / 86400000;
        if (overdueDays > 0) {
          overdueSkills.push(sk);
          if (overdueDays > maxOverdue) maxOverdue = overdueDays;
        }
      }
    }

    if (maxOverdue > 0) {
      const vocab = VOCAB_BY_ID[id];
      if (vocab) {
        results.push({
          id,
          hanzi: vocab.hanzi,
          pinyin: vocab.pinyin,
          english: vocab.english,
          daysOverdue: Math.round(maxOverdue),
          overdueSkills,
        });
      }
    }
  }

  results.sort((a, b) => b.daysOverdue - a.daysOverdue);
  return results.slice(0, limit);
}

/**
 * Get top confused character pairs from confusedWith data.
 */
export function getConfusablePairs(srsData, limit = 10) {
  if (!srsData) return [];
  const pairs = [];

  for (const [id, entry] of Object.entries(srsData)) {
    if (!entry?.confusedWith) continue;
    const vocabA = VOCAB_BY_ID[id];
    if (!vocabA) continue;

    for (const [otherId, count] of Object.entries(entry.confusedWith)) {
      if (count <= 0) continue;
      const vocabB = VOCAB_BY_ID[otherId];
      if (!vocabB) continue;
      // Avoid duplicates: only keep where id < otherId
      if (id < otherId) {
        pairs.push({
          wordA: { id, hanzi: vocabA.hanzi, pinyin: vocabA.pinyin },
          wordB: { id: otherId, hanzi: vocabB.hanzi, pinyin: vocabB.pinyin },
          count,
        });
      }
    }
  }

  pairs.sort((a, b) => b.count - a.count);
  return pairs.slice(0, limit);
}

/**
 * Detailed per-HSK-level breakdown of mastered/fragile/unseen.
 */
export function computeHskCoverageBreakdown(srsData) {
  const vocabByHsk = getVocabByHsk();
  const breakdown = {};

  for (const level of [1, 2, 3]) {
    const ids = vocabByHsk[level] || [];
    let mastered = 0, fragile = 0, unseen = 0;
    for (const id of ids) {
      const status = classifyWord(srsData?.[id]);
      if (status === 'mastered') mastered++;
      else if (status === 'fragile') fragile++;
      else unseen++;
    }
    breakdown[level] = { mastered, fragile, unseen, total: ids.length };
  }

  return breakdown;
}

// ── Feature 3: Class-Wide Gap Analysis ───────────────────────────────────────

/**
 * Top hardest words across the class (lowest average ease factor).
 */
export function getHardestWords(students, limit = 15) {
  const wordStats = {}; // id → { totalEase, count }

  for (const s of students) {
    if (!s.srsData) continue;
    for (const [id, entry] of Object.entries(s.srsData)) {
      if (!entry || typeof entry !== 'object') continue;
      let seenCount = 0, easeSum = 0;
      for (const sk of SKILLS) {
        const card = entry[sk];
        if (card && card.lastSeen > 0) {
          seenCount++;
          easeSum += card.easeFactor || 2.5;
        }
      }
      if (seenCount > 0) {
        const avgEase = easeSum / seenCount;
        if (!wordStats[id]) wordStats[id] = { totalEase: 0, count: 0 };
        wordStats[id].totalEase += avgEase;
        wordStats[id].count++;
      }
    }
  }

  const results = [];
  for (const [id, stats] of Object.entries(wordStats)) {
    if (stats.count < 2) continue; // need at least 2 students to be meaningful
    const vocab = VOCAB_BY_ID[id];
    if (!vocab) continue;
    results.push({
      id,
      hanzi: vocab.hanzi,
      pinyin: vocab.pinyin,
      english: vocab.english,
      avgEase: +(stats.totalEase / stats.count).toFixed(2),
      studentCount: stats.count,
    });
  }

  results.sort((a, b) => a.avgEase - b.avgEase);
  return results.slice(0, limit);
}

/**
 * Most confused pairs aggregated across the class.
 */
export function getClassConfusedPairs(students, limit = 10) {
  const pairMap = {}; // "idA|idB" → { wordA, wordB, totalCount, studentSet }

  for (const s of students) {
    if (!s.srsData) continue;
    for (const [id, entry] of Object.entries(s.srsData)) {
      if (!entry?.confusedWith) continue;
      const vocabA = VOCAB_BY_ID[id];
      if (!vocabA) continue;

      for (const [otherId, count] of Object.entries(entry.confusedWith)) {
        if (count <= 0) continue;
        const vocabB = VOCAB_BY_ID[otherId];
        if (!vocabB) continue;
        // Canonical key (sorted)
        const key = id < otherId ? `${id}|${otherId}` : `${otherId}|${id}`;
        if (!pairMap[key]) {
          const [aId, bId] = id < otherId ? [id, otherId] : [otherId, id];
          const a = VOCAB_BY_ID[aId];
          const b = VOCAB_BY_ID[bId];
          pairMap[key] = {
            wordA: { hanzi: a.hanzi, pinyin: a.pinyin },
            wordB: { hanzi: b.hanzi, pinyin: b.pinyin },
            totalConfusions: 0,
            studentUids: new Set(),
          };
        }
        pairMap[key].totalConfusions += count;
        pairMap[key].studentUids.add(s.uid);
      }
    }
  }

  const results = Object.values(pairMap).map(p => ({
    ...p,
    studentCount: p.studentUids.size,
    studentUids: undefined,
  }));
  results.sort((a, b) => b.studentCount - a.studentCount || b.totalConfusions - a.totalConfusions);
  return results.slice(0, limit);
}

/**
 * Weakest skills across the class (average proficiency per skill).
 */
export function getWeakestClassSkills(students) {
  const sums = {};
  const counts = {};
  SKILLS.forEach(sk => { sums[sk] = 0; counts[sk] = 0; });

  for (const s of students) {
    if (!s.srsData) continue;
    const radar = computeSkillRadarData(s.srsData);
    for (const sk of SKILLS) {
      if (radar[sk] > 0) {
        sums[sk] += radar[sk];
        counts[sk]++;
      }
    }
  }

  return SKILLS.map(sk => ({
    skill: sk,
    avgScore: counts[sk] > 0 ? +(sums[sk] / counts[sk]).toFixed(3) : 0,
  })).sort((a, b) => a.avgScore - b.avgScore);
}

/**
 * Words unseen by >50% of students in the target HSK level.
 */
export function getCoverageGaps(students, hskLevel) {
  const vocabByHsk = getVocabByHsk();
  const targetIds = [];
  for (let lvl = 1; lvl <= (hskLevel || 1); lvl++) {
    targetIds.push(...(vocabByHsk[lvl] || []));
  }

  const realStudents = students.filter(s => s.srsData);
  if (realStudents.length === 0) return [];

  const results = [];
  for (const id of targetIds) {
    let unseenCount = 0;
    for (const s of realStudents) {
      if (classifyWord(s.srsData?.[id]) === 'unseen') unseenCount++;
    }
    const pct = unseenCount / realStudents.length;
    if (pct > 0.5) {
      const vocab = VOCAB_BY_ID[id];
      if (vocab) {
        results.push({
          id,
          hanzi: vocab.hanzi,
          pinyin: vocab.pinyin,
          english: vocab.english,
          hsk: vocab.hsk,
          pctUnseen: Math.round(pct * 100),
        });
      }
    }
  }

  results.sort((a, b) => b.pctUnseen - a.pctUnseen);
  return results.slice(0, 30);
}

// ── Student Best & Worst Words ────────────��──────────────────────────────────

function wordStrength(entry) {
  if (!entry || typeof entry !== 'object') return 0;
  let total = 0, count = 0;
  for (const sk of SKILLS) {
    const card = entry[sk];
    if (card && card.lastSeen > 0) {
      // Combine interval and ease into a single strength score
      total += (card.interval || 0) * (card.easeFactor || 2.5);
      count++;
    }
  }
  return count > 0 ? total / count : 0;
}

/**
 * Student's strongest words (highest combined interval × ease).
 */
export function getBestWords(srsData, limit = 8) {
  if (!srsData) return [];
  const results = [];
  for (const [id, entry] of Object.entries(srsData)) {
    if (!entry || typeof entry !== 'object') continue;
    const strength = wordStrength(entry);
    if (strength <= 0) continue;
    const vocab = VOCAB_BY_ID[id];
    if (!vocab) continue;
    results.push({ id, hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english, strength: +strength.toFixed(1) });
  }
  results.sort((a, b) => b.strength - a.strength);
  return results.slice(0, limit);
}

/**
 * Student's weakest words (lowest combined interval × ease, but seen).
 */
export function getWorstWords(srsData, limit = 8) {
  if (!srsData) return [];
  const results = [];
  for (const [id, entry] of Object.entries(srsData)) {
    if (!entry || typeof entry !== 'object') continue;
    const strength = wordStrength(entry);
    if (strength <= 0) continue; // skip unseen
    const vocab = VOCAB_BY_ID[id];
    if (!vocab) continue;
    results.push({ id, hanzi: vocab.hanzi, pinyin: vocab.pinyin, english: vocab.english, strength: +strength.toFixed(1) });
  }
  results.sort((a, b) => a.strength - b.strength);
  return results.slice(0, limit);
}

// ── Insight Generation ───────────────────────────────────────────────────────

/**
 * Generate actionable text insights for a student.
 */
export function generateStudentInsights(srsData, hskLevel, uiLanguage = 'en') {
  const insights = [];
  if (!srsData) return insights;

  const radar = computeSkillRadarData(srsData);
  const balance = computeReceptiveVsProductive(radar);
  const readiness = computeHskReadiness(srsData, hskLevel || 1);
  const overdue = getOverdueWords(srsData, 100);
  const confusables = getConfusablePairs(srsData, 5);

  // Readiness insight
  if (readiness.total > 0) {
    const pct = Math.round((readiness.mastered / readiness.total) * 100);
    if (pct >= 70) insights.push({ type: 'positive', text: t(uiLanguage, 'Strong HSK {level} progress — {pct}% mastered', { level: hskLevel || 1, pct }) });
    else if (pct < 30) insights.push({ type: 'warning', text: t(uiLanguage, 'Only {pct}% of HSK {level} vocab mastered — needs focused study', { level: hskLevel || 1, pct }) });
  }

  // Skill imbalance
  if (balance.receptive > 0 && balance.productive > 0) {
    const ratio = balance.receptive / balance.productive;
    if (ratio > 2.5) insights.push({ type: 'warning', text: t(uiLanguage, 'Strong receptive skills but weak production — assign more speaking/writing practice') });
    else if (ratio < 0.5) insights.push({ type: 'info', text: t(uiLanguage, 'Unusual pattern: productive skills stronger than receptive — may need more reading/listening input') });
  }

  // Weakest skill
  const tested = SKILLS.filter(s => radar[s] > 0);
  if (tested.length >= 3) {
    const weakest = tested.reduce((a, b) => radar[a] <= radar[b] ? a : b);
    const strongest = tested.reduce((a, b) => radar[a] >= radar[b] ? a : b);
    if (radar[strongest] > 0 && radar[weakest] / radar[strongest] < 0.4) {
      insights.push({ type: 'warning', text: t(uiLanguage, '{weakest} is significantly weaker than {strongest} — targeted drills recommended', { weakest: getSkillLabel(weakest, uiLanguage), strongest: getSkillLabel(strongest, uiLanguage) }) });
    }
  }

  // Overdue words
  if (overdue.length > 15) insights.push({ type: 'warning', text: t(uiLanguage, '{count} overdue words — retention at risk without review', { count: overdue.length }) });
  else if (overdue.length === 0 && readiness.mastered > 10) insights.push({ type: 'positive', text: t(uiLanguage, 'No overdue words — great review discipline') });

  // Confusable pairs
  if (confusables.length >= 3) insights.push({ type: 'info', text: t(uiLanguage, 'Confusing {count} character pairs — consider explicit contrast drills', { count: confusables.length }) });

  // Fragile words
  if (readiness.fragile > readiness.mastered && readiness.fragile > 5) {
    insights.push({ type: 'warning', text: t(uiLanguage, '{fragile} fragile words vs {mastered} mastered — needs more repetition before exam', { fragile: readiness.fragile, mastered: readiness.mastered }) });
  }

  return insights;
}

/**
 * Generate class-level insights.
 */
export function generateClassInsights(students, hskLevel, uiLanguage = 'en') {
  const insights = [];
  const real = students.filter(s => s.srsData);
  if (real.length === 0) return insights;

  const classReadiness = computeClassReadiness(students, hskLevel || 1);
  const weakSkills = getWeakestClassSkills(students);
  const gaps = getCoverageGaps(students, hskLevel);
  const hardest = getHardestWords(students, 5);

  // Class readiness
  if (classReadiness.total > 0) {
    const pct = Math.round((classReadiness.mastered / classReadiness.total) * 100);
    if (pct >= 60) insights.push({ type: 'positive', text: t(uiLanguage, 'Class is {pct}% ready for HSK {level} — on track', { pct, level: hskLevel || 1 }) });
    else if (pct < 25) insights.push({ type: 'warning', text: t(uiLanguage, 'Only {pct}% class readiness for HSK {level} — consider slowing pace', { pct, level: hskLevel || 1 }) });
  }

  // Weakest class skill
  if (weakSkills.length > 0 && weakSkills[0].avgScore > 0) {
    const weakest = weakSkills[0];
    insights.push({ type: 'info', text: t(uiLanguage, 'Class-wide weakness: {skill} ({pct}%) — consider group exercises', { skill: getSkillLabel(weakest.skill, uiLanguage), pct: Math.round(weakest.avgScore * 100) }) });
  }

  // Coverage gaps
  if (gaps.length > 20) insights.push({ type: 'warning', text: t(uiLanguage, '{count} words unseen by most students — introduce in upcoming lessons', { count: gaps.length }) });

  // Hardest words
  if (hardest.length > 0 && hardest[0].avgEase < 1.8) {
    const names = hardest.slice(0, 3).map(w => w.hanzi).join(', ');
    insights.push({ type: 'warning', text: t(uiLanguage, 'Hardest words for the class: {names} — review in next session', { names }) });
  }

  // Inactive students
  const now = Date.now();
  const inactive = students.filter(s => {
    if (!s.lastActive) return true;
    return (now - s.lastActive.getTime()) > 5 * 86400000;
  });
  if (inactive.length > 0) {
    insights.push({ type: 'warning', text: t(uiLanguage, inactive.length > 1 ? '{count} students inactive for 5+ days' : '{count} student inactive for 5+ days', { count: inactive.length }) });
  }

  return insights;
}
