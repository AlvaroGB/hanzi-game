/* global __BUILD_HASH__ */
import React, { useState, useRef, useEffect } from 'react';
import { Settings2, BarChart2, Moon, BookOpen, ScrollText } from 'lucide-react';
import { ALL_VOCAB, HANZI_TO_IDS, SYNONYM_MAP } from '../constants/vocabData.js';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { selectStudyCardsMulti, selectFocusedSession, selectFreePractice, findMemoryMomentCard, computeSkillProfile, isStruggling } from '../utils/srs.js';
import { getTonePairs, getSoundConfusionPairs } from '../utils/phoneticPairs.js';
import { RADICAL_DEFS, getRadicalsForChar } from '../constants/radicals.js';
import { CONFUSABLE_MAP } from '../constants/confusables.js';

import { loadGame, saveGame, clearSave } from '../utils/saveLoad.js';
import { clearAllProgress, clearOnSignOut } from '../utils/progressReset.js';
import { getStreak, getDailyProgress, getDailyWordProgress, getCatchUpWords } from '../utils/streak.js';
import { getUserRole, setUserRole } from '../firebase.js';
import AudioSystem from '../systems/AudioSystem.js';
import SkillRadarHome from './SkillRadarHome.jsx';
import DesktopCommandCenter from './DesktopCommandCenter.jsx';
import OnboardingFlow from './OnboardingFlow.jsx';
import WordDiscovery from './WordDiscovery.jsx';
import TeacherDashboard from './TeacherDashboard.jsx';
import JoinClass from './JoinClass.jsx';
import StudentPortal from './StudentPortal.jsx';

const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
const INSTITUTIONAL_ENABLED = false;
import SlotCounter from './SlotCounter.jsx';

// ── Weak Words helpers ─────────────────────────────────────────────
const ALL_SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

// Count words where ANY skill track has easeFactor < 2.0 OR interval < 3 days
const countWeakWords = (srsMap) => {
  let count = 0;
  for (const entry of Object.values(srsMap)) {
    if (!entry || !entry.recall) continue; // skip untouched entries
    const hasWeak = ALL_SKILLS.some(skill => {
      const card = entry[skill];
      if (!card || card.repetitions === 0) return false;
      return card.easeFactor < 2.0 || card.interval < 3;
    });
    if (hasWeak) count++;
  }
  return count;
};

// Count words where ANY skill track has easeFactor < 1.5 AND repetitions > 2 (isStruggling)
const countStrugglingWords = (srsMap) => {
  let count = 0;
  for (const entry of Object.values(srsMap)) {
    if (isStruggling(entry)) count++;
  }
  return count;
};

// Build a weak-words study session: all weak words sorted by severity (lowest ease first)
const buildWeakWordsSession = (allVocab, srsMap, drillData) => {
  const now = Date.now();
  // Collect all weak words
  const weakWords = [];
  for (const v of allVocab) {
    const entry = srsMap[v.id];
    if (!entry || !entry.recall || entry.lastSeen === 0) continue;
    const weakSkills = ALL_SKILLS.filter(skill => {
      const card = entry[skill];
      if (!card || card.repetitions === 0) return false;
      return card.easeFactor < 2.0 || card.interval < 3;
    });
    if (weakSkills.length === 0) continue;
    // Severity: sum of easeFactor across weak skills (lower = more severe)
    const severity = weakSkills.reduce((sum, skill) => sum + (entry[skill]?.easeFactor || 2.5), 0);
    weakWords.push({ v, entry, severity });
  }
  if (weakWords.length === 0) return null;

  // Sort by severity (lowest first)
  weakWords.sort((a, b) => a.severity - b.severity);

  // Build a single mixed batch with all weak words
  const cards = weakWords.map(({ v }) => ({ ...v }));
  const batch = { skill: 'weakWords', mode: 'mixed', cards };

  return { batches: [batch] };
};

// ── DrillShortcutButton: a single quick-access drill button ─────────────────
function DrillShortcutButton({ emoji, label, onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: 'clamp(8px, 1vw, 12px) clamp(10px, 1.4vw, 16px)',
        borderRadius: 10,
        border: '1px solid rgba(200,160,80,0.25)',
        background: 'rgba(200,160,80,0.06)',
        color: disabled ? 'rgba(200,160,80,0.35)' : 'rgba(245,220,160,0.88)',
        fontFamily: "'Cormorant Garamond', serif",
        fontSize: 'clamp(11px, 1vw, 13px)',
        letterSpacing: '0.05em',
        cursor: disabled ? 'default' : 'pointer',
        outline: 'none',
        transition: 'background 0.18s, border-color 0.18s, color 0.18s',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 5,
        opacity: disabled ? 0.5 : 1,
      }}
      onPointerEnter={e => {
        if (!disabled) {
          e.currentTarget.style.background = 'rgba(200,160,80,0.14)';
          e.currentTarget.style.borderColor = 'rgba(200,160,80,0.5)';
        }
      }}
      onPointerLeave={e => {
        e.currentTarget.style.background = 'rgba(200,160,80,0.06)';
        e.currentTarget.style.borderColor = 'rgba(200,160,80,0.25)';
      }}
    >
      <span style={{ fontSize: '0.9em' }}>{emoji}</span>
      <span>{label}</span>
    </button>
  );
}

export default function MainMenu({
  srsMap, hskLevels,
  user, isGuest, saveLoaded = true,
  showSettings, setShowSettings,
  showNews, setShowNews,
  isMobile, isPortrait, isTablet,
  fontReady,
  gameStats,
  showExternalLinkConfirm, setShowExternalLinkConfirm,
  howToPlayStep, setHowToPlayStep,
  showNewGameConfirm, setShowNewGameConfirm,
  eraseConfirmText, setEraseConfirmText,
  musicMuted, setMusicMuted, musicVolume, setMusicVolume,
  sfxVolume, setSfxVolume, sfxSilentMode, setSfxSilentMode, voiceVolume, setVoiceVolume,
  setGameState, setSrsMap, setHskLevels,
  setStudyMode, setStudyCards, setStudyIndex, setStudyFlipped,
  setStudyTransitioning, setStudyResults, studyAutoPlayRef, studyCardStartRef,
  setStudySmartMix, setStudyBatches, setStudyBatchIndex,
  setStudyDrillIntro, setStudySessionPlan, setStudyFamilyExpanded, setStudyConfusExpanded,
  setStudyUnlockAnim,
  setFeedbackSource, setFeedbackCardCtx, setShowFeedback, setFeedbackText, setFeedbackSent,
  setIsGuest, setGameStats,
  signInWithGoogle, signOutUser, deleteUserData,
  NOUN_MW, MW_DEFS, ANTONYM_MAP, VOCAB_BY_ID, EXAMPLE_SENTENCES, WORD_BREAKDOWN,
  setStudyIsFreePractice,
  dailyGoalMinutes, setDailyGoalMinutes,
  dailyWordGoal, setDailyWordGoal,
  uiLanguage, setUiLanguage,
  darkMode, setDarkMode,
  // ── Institutional ──
  userRole: userRoleProp,
  onRoleChange,
  classId,
  onClassIdSet,
}) {
  const savedGame = loadGame();
  const studiedCount = savedGame ? Object.keys(savedGame.srsMap).filter(k => savedGame.srsMap[k]?.lastSeen > 0).length : 0;
  const studiedWords = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
  const [showDiscovery, setShowDiscovery] = useState(false);
  // Onboarding gate. The `hanzi_seen_intro` flag alone is unreliable: a returning
  // user signing in on a fresh device has no flag yet, so it would wrongly fire
  // the new-user flow. We therefore *also* require that the user has no existing
  // progress, and we wait for the save to finish loading (`saveLoaded`) so cloud
  // data has a chance to populate srsMap before we decide. Once any of these
  // conditions reveals an existing learner, the overlay never shows.
  const [onboardingDismissed, setOnboardingDismissed] = useState(() => !!localStorage.getItem('hanzi_seen_intro'));
  const showOnboarding = saveLoaded && !onboardingDismissed && studiedWords === 0 && studiedCount === 0;

  // ── Institutional: role + overlay state ──
  // Prefer prop-based role (localStorage-persisted in HanziSamurai) over Firestore lookup
  const [userRoleState, setUserRoleState] = useState(null);
  const userRole = userRoleProp !== undefined ? userRoleProp : userRoleState;
  const [showTeacherDashboard, setShowTeacherDashboard] = useState(false);
  const [showJoinClass, setShowJoinClass] = useState(false);
  const [showStudentPortal, setShowStudentPortal] = useState(false);

  // Weak words: show button when >= 5 weak words exist
  const weakWordCount = countWeakWords(srsMap);
  const strugglingWordCount = countStrugglingWords(srsMap);
  const showWeakWordsButton = weakWordCount >= 5;

  useEffect(() => {
    if (userRoleProp !== undefined) return; // prop takes priority — skip Firestore lookup
    if (!user?.uid) { setUserRoleState(null); return; }
    getUserRole(user.uid).then(role => setUserRoleState(role)).catch(() => {});
  }, [user?.uid, userRoleProp]);

  // ── Retention loop ──
  const streak = getStreak();
  const dailyProgress = getDailyProgress();
  const dailyWordProgress = getDailyWordProgress();
  const catchUpWords = getCatchUpWords();
  // Menu action with auto-fullscreen (passes through arguments)
  const menuAction = (fn) => (...args) => { fn(...args); };

  // ── Holistic session launchers ──────────────────────────────────────────

  // Launch a Study session, optionally filtered to a specific skill.
  // Returns false if no cards are available.
  // skillFilter = null  → full smart mix (selectStudyCardsMulti)
  // skillFilter = skill → focused session (selectFocusedSession)
  const launchStudy = (skillFilter = null) => {
    const drillData = {
      nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, synonymMap: SYNONYM_MAP,
      vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN,
      phoneticsUnlocked: true,
      tonePairs: getTonePairs(VOCAB_BY_ID),
      soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
      radicalDefs: RADICAL_DEFS,
      getRadicalsForChar,
      confusableMap: CONFUSABLE_MAP,
    };

    const SESSION_CAP = 20; // Smart Train sessions: 20 cards max

    let batches;
    if (skillFilter) {
      // Focused session: build drills exclusively for this skill
      const result = selectFocusedSession(skillFilter, ALL_VOCAB, srsMap, SESSION_CAP, drillData);
      batches = result.batches || [];
    } else {
      // Smart mix: full cross-skill selection with grammar injection
      const result = selectStudyCardsMulti(ALL_VOCAB, srsMap, SESSION_CAP, null, drillData);
      batches = injectGrammarBatch(result.batches || [], studiedWords);
    }

    if (!batches || batches.length === 0) {
      // Fallback: open study with empty state
      setStudyMode(null); setStudyCards([]); setStudyIndex(0);
      setStudyFlipped(false); setStudyTransitioning(false); setStudyResults([]);
      studyAutoPlayRef.current = -1;
      setGameState('study');
      return false;
    }

    const allCards = [];
    const boundaries = [];
    let idx = 0;
    for (const b of batches) {
      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
      allCards.push(...b.cards);
      idx += b.cards.length;
    }

    // 1-in-20 sessions: prepend a memory moment card (no SRS update, just a reveal)
    if (Math.random() < 0.05 && studiedWords >= 10) {
      const moment = findMemoryMomentCard(ALL_VOCAB, srsMap);
      if (moment) {
        allCards.unshift(moment);
        // Shift all batch startIdx by 1
        boundaries.forEach(b => { b.startIdx += 1; });
        boundaries.unshift({ startIdx: 0, mode: 'memoryMoment', skill: 'reading', count: 1 });
      }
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
    setStudyFamilyExpanded(false); setStudyConfusExpanded(false);
    setStudyUnlockAnim(null);
    setStudyDrillIntro(null);
    setStudySessionPlan(false);
    setStudyIsFreePractice(false);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();
    setGameState('study');
    return true;
  };

  // ── Weak Words session launcher ──────────────────────────────────
  const launchWeakWords = () => {
    const drillData = {
      nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, synonymMap: SYNONYM_MAP,
      vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN,
      phoneticsUnlocked: true,
      tonePairs: getTonePairs(VOCAB_BY_ID),
      soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
      radicalDefs: RADICAL_DEFS,
      getRadicalsForChar,
      confusableMap: CONFUSABLE_MAP,
    };

    const result = buildWeakWordsSession(ALL_VOCAB, srsMap, drillData);
    if (!result || result.batches.length === 0 || result.batches[0].cards.length === 0) {
      // Fallback: no weak words — go to normal smart train
      launchStudy(null);
      return;
    }

    const WEAK_SESSION_CAP = 30;
    const batches = result.batches;
    // Flatten all cards, respecting cap
    const allCards = [];
    for (const b of batches) {
      const remaining = WEAK_SESSION_CAP - allCards.length;
      if (remaining <= 0) break;
      allCards.push(...b.cards.slice(0, remaining));
    }

    if (allCards.length === 0) {
      launchStudy(null);
      return;
    }

    const boundaries = [{ startIdx: 0, mode: 'mixed', skill: 'weakWords', count: allCards.length }];
    setStudySmartMix(false);
    setStudyBatches(boundaries);
    setStudyBatchIndex(0);
    setStudyMode('mixed');
    setStudyCards(allCards);
    setStudyIndex(0);
    setStudyFlipped(false);
    setStudyTransitioning(false);
    setStudyResults([]);
    setStudyFamilyExpanded(false); setStudyConfusExpanded(false);
    setStudyUnlockAnim(null);
    setStudyDrillIntro(null);
    setStudySessionPlan(false);
    setStudyIsFreePractice(false);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();
    setGameState('study');
  };

  // ── Free Practice: capped random drill for a specific skill ──────────
  // Tapping a radar vertex launches this. Does NOT count toward daily goal.
  const launchFreePractice = (skill) => {
    const FREE_PRACTICE_CAP = 20;
    let batches;

    // Writing and phonetics need typed cards — use selectFocusedSession
    if (skill === 'phonetics' || skill === 'writing') {
      const drillData = {
        vocabById: VOCAB_BY_ID,
        wordBreakdown: WORD_BREAKDOWN,
        exampleSentences: EXAMPLE_SENTENCES,
        radicalDefs: RADICAL_DEFS,
        getRadicalsForChar,
        phoneticsUnlocked: true,
        tonePairs: getTonePairs(VOCAB_BY_ID),
        soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
      };
      const result = selectFocusedSession(skill, ALL_VOCAB, srsMap, FREE_PRACTICE_CAP, drillData);
      batches = result.batches || [];
    }

    // Fall back to simple free practice for other skills (or if focused session returned nothing)
    if (!batches || batches.length === 0) {
      const result = selectFreePractice(skill, ALL_VOCAB, srsMap, FREE_PRACTICE_CAP);
      if (!result.batches || result.batches.length === 0) return false;
      batches = result.batches;
    }

    const allCards = [];
    const boundaries = [];
    let idx = 0;
    for (const b of batches) {
      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
      allCards.push(...b.cards);
      idx += b.cards.length;
    }
    if (allCards.length === 0) return false;

    setStudySmartMix(false);
    setStudyBatches(boundaries);
    setStudyBatchIndex(0);
    setStudyMode(boundaries[0].mode);
    setStudyCards(allCards);
    setStudyIndex(0);
    setStudyFlipped(false);
    setStudyTransitioning(false);
    setStudyResults([]);
    setStudyFamilyExpanded(false); setStudyConfusExpanded(false);
    setStudyUnlockAnim(null);
    setStudyDrillIntro(null);
    setStudySessionPlan(false);
    setStudyIsFreePractice(true);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();
    setGameState('study');
    return true;
  };

  // ── Quick Drill: launch a specific drill type directly, no batch selector ──
  // Cap = 10 cards for listening/writing, 8 for charDisc/context.
  // Does NOT count toward daily goal (setStudyIsFreePractice=true, setStudySessionPlan=false).
  const launchQuickDrill = (drillType) => {
    if (studiedWords < 10) { setShowDiscovery(true); return; }

    const CAPS = { listening: 10, writing: 10, charDisc: 8, context: 8 };
    const cap = CAPS[drillType] || 10;

    const drillData = {
      nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, synonymMap: SYNONYM_MAP,
      vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN,
      phoneticsUnlocked: true,
      tonePairs: getTonePairs(VOCAB_BY_ID),
      soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
      radicalDefs: RADICAL_DEFS,
      getRadicalsForChar,
      confusableMap: CONFUSABLE_MAP,
    };

    // Use buildBonusBatch via selectFocusedSession for the specific drill type.
    // skill='reading' with type=drillType in buildBonusBatch handles charDisc & context.
    // skill=drillType handles listening & writing (they use corePool paths).
    const skillForSession = (drillType === 'listening' || drillType === 'writing') ? drillType : 'reading';
    const result = selectFocusedSession(skillForSession, ALL_VOCAB, srsMap, cap, drillData);

    let batches = result.batches || [];
    // Filter to only the matching drill type batches
    const drillTypeModeMap = {
      listening: 'listening',
      writing: 'writing',
      charDisc: 'charDisc',
      context: 'context',
    };
    const targetMode = drillTypeModeMap[drillType];
    batches = batches.filter(b => b.mode === targetMode);

    if (!batches || batches.length === 0 || batches.every(b => b.cards.length === 0)) {
      return false; // No cards available for this drill type
    }

    const allCards = [];
    const boundaries = [];
    let idx = 0;
    for (const b of batches) {
      if (b.cards.length === 0) continue;
      boundaries.push({ startIdx: idx, mode: b.mode, skill: b.skill, count: b.cards.length });
      allCards.push(...b.cards);
      idx += b.cards.length;
    }
    if (allCards.length === 0) return false;

    setStudySmartMix(false);
    setStudyBatches(boundaries);
    setStudyBatchIndex(0);
    setStudyMode(boundaries[0].mode);
    setStudyCards(allCards);
    setStudyIndex(0);
    setStudyFlipped(false);
    setStudyTransitioning(false);
    setStudyResults([]);
    setStudyFamilyExpanded(false); setStudyConfusExpanded(false);
    setStudyUnlockAnim(null);
    setStudyDrillIntro(null);
    setStudySessionPlan(false);
    setStudyIsFreePractice(true);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();
    setGameState('study');
    return true;
  };

  // ── Quick Revise: 5 most overdue words, no scoring, just revise & continue ──
  const launchQuickRevise = () => {
    if (studiedWords < 1) return;

    const now = Date.now();
    // Get 5 most overdue cards across all skills (lowest interval = most overdue)
    const overdue = ALL_VOCAB
      .filter(v => { const e = srsMap[v.id]; return e && e.lastSeen > 0; })
      .map(v => {
        const entry = srsMap[v.id];
        // Find the skill card with the earliest next review
        const earliestNext = Math.min(
          ...ALL_SKILLS.map(s => entry[s]?.nextReview || 0).filter(Boolean)
        );
        const overdueDays = earliestNext > 0 ? (earliestNext - now) / 86400000 : 999;
        return { v, overdueDays };
      })
      .filter(x => x.overdueDays <= 0)
      .sort((a, b) => a.overdueDays - b.overdueDays)
      .slice(0, 5)
      .map(x => ({ ...x.v }));

    if (overdue.length === 0) return;

    // Build a simple mixed review session (no SRS update = no scoring)
    const boundary = { startIdx: 0, mode: 'quickRevise', skill: 'mixed', count: overdue.length };
    setStudySmartMix(false);
    setStudyBatches([boundary]);
    setStudyBatchIndex(0);
    setStudyMode('quickRevise');
    setStudyCards(overdue);
    setStudyIndex(0);
    setStudyFlipped(false);
    setStudyTransitioning(false);
    setStudyResults([]);
    setStudyFamilyExpanded(false); setStudyConfusExpanded(false);
    setStudyUnlockAnim(null);
    setStudyDrillIntro(null);
    setStudySessionPlan(false);
    setStudyIsFreePractice(true);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();
    setGameState('study');
  };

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

  // ── Auth error state ──────────────────────────────────────────────────────
  const [signInError, setSignInError] = useState(null);
  // ── Dev unlock: long-press (3s) on version string ──────────────────────────
  const [devToast, setDevToast] = useState(null);
  const devTimerRef = useRef(null);
  const handleSignIn = (onSuccess) => {
    setSignInError(null);
    signInWithGoogle()
      .then(() => { onSuccess?.(); })
      .catch(e => {
        console.warn('Sign-in failed:', e);
        setSignInError('Sign-in failed. Please try again.');
        setTimeout(() => setSignInError(null), 5000);
      });
  };

  const startDevPress = () => {
    devTimerRef.current = setTimeout(() => {
      devTimerRef.current = null;
      const isDevLoaded = localStorage.getItem('hanziSamurai_devMode') === '1';
      if (isDevLoaded) {
        clearSave();
        localStorage.removeItem('hanziSamurai_devMode');
        setDevToast('Dev data cleared — reloading…');
        setTimeout(() => window.location.reload(), 1200);
        return;
      }
      const now = Date.now();
      const day = 86400000;
      const makeSkill = (interval, reps, ease, daysAgo) => ({
        interval, repetitions: reps, easeFactor: ease,
        nextReview: now + interval * day,
        lastSeen: now - daysAgo * day,
      });
      const makeCard = (state) => {
        let recall, reading, listening, production, phonetics;
        if (state === 'untouched') {
          const b = makeSkill(0, 0, 2.5, 0.5);
          recall = b; reading = { ...b }; listening = { ...b }; production = { ...b }; phonetics = { ...b };
        } else if (state === 'learning') {
          recall      = makeSkill(2, 2, 2.0, 1);
          reading     = makeSkill(4, 2, 2.2, 1);
          listening   = makeSkill(1, 1, 1.8, 2);
          production  = makeSkill(1, 1, 1.7, 2);
          phonetics   = makeSkill(2, 1, 2.0, 3);
        } else if (state === 'good') {
          recall      = makeSkill(10, 3, 2.3, 3);
          reading     = makeSkill(14, 4, 2.5, 4);
          listening   = makeSkill(8,  3, 2.2, 5);
          production  = makeSkill(6,  3, 2.1, 4);
          phonetics   = makeSkill(10, 3, 2.3, 6);
        } else {
          recall      = makeSkill(60,  6, 2.8, 10);
          reading     = makeSkill(90,  7, 3.0, 12);
          listening   = makeSkill(45,  5, 2.6,  8);
          production  = makeSkill(30,  5, 2.5,  9);
          phonetics   = makeSkill(60,  6, 2.7, 11);
        }
        const ls = Math.max(recall.lastSeen, reading.lastSeen, listening.lastSeen);
        return {
          recall, reading, listening, production, phonetics,
          context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
          speed:   { recall: null, reading: null, listening: null, production: null, phonetics: null },
          confusedWith: {},
          lastSeen: ls,
        };
      };
      const untouchedIds = ['中学生','半年','看病','请坐','记得','上班','这儿','起床','一点儿','那里'];
      const learningIds  = ['听到','回去','哪里','西边','东边','哪些','路上','北边','车上','你们','下边','一起','帮忙','下班','一边'];
      const goodIds      = ['星期日','常常','电视','女孩儿','忘记','左边','前边','有些','杯子','真的','家里','新年','时间','国家','外国'];
      const strongIds    = ['坐下','没什么','睡觉','汉字','南边','唱歌','男孩儿','小朋友','右边','学'];
      const mockSrsMap = {};
      untouchedIds.forEach(id => { mockSrsMap[id] = makeCard('untouched'); });
      learningIds.forEach(id  => { mockSrsMap[id] = makeCard('learning');  });
      goodIds.forEach(id      => { mockSrsMap[id] = makeCard('good');      });
      strongIds.forEach(id    => { mockSrsMap[id] = makeCard('strong');    });
      const mockStats = { gamesPlayed: 12, timePlayed: 3600000 };
      const mockSave = {
        version: 7, srsMap: mockSrsMap, stats: mockStats,
        chatStats: { messagesExchanged: 0, sessionsStarted: 0 },
        grammarMap: {}, hskLevels: null,
        timestamp: now, _devState: true,
      };
      try {
        localStorage.setItem('hanziSamurai_save', JSON.stringify(mockSave));
        localStorage.setItem('hanziSamurai_devMode', '1');
      } catch (e) {
        setDevToast('Error: could not write to localStorage');
        return;
      }
      setSrsMap(mockSrsMap);
      setGameStats(mockStats);
      setDevToast('Dev mode: save state injected');
      setTimeout(() => setDevToast(null), 3000);
    }, 3000);
  };
  const cancelDevPress = () => {
    if (devTimerRef.current) { clearTimeout(devTimerRef.current); devTimerRef.current = null; }
  };
  // ────────────────────────────────────────────────────────────────────────────

  // ── Shared session-launch handlers (mobile radar home + desktop command center) ──
  const handleSmartTrain = menuAction(() => {
    if (studiedWords < 10) { setShowDiscovery(true); return; }
    const profile = computeSkillProfile(srsMap);
    launchStudy(profile.weakestSkill || null);
  });
  const handleSkillTrain = menuAction((skillName) => {
    if (studiedWords < 10) { setShowDiscovery(true); return; }
    launchFreePractice(skillName);
  });

  // ── Full-screen institutional routes ──
  const devUser = user?.email === 'alvaro.mieres@gmail.com';

  // Student with no class → StudentPortal (first-time enrollment)
  if (userRole === 'student' && !classId) {
    return (
      <StudentPortal
        user={user}
        onEnrolled={(id) => { onClassIdSet?.(id); }}
        devUser={devUser}
        userRole={userRole}
        onRoleChange={onRoleChange}
      />
    );
  }

  // In-app student portal (re-enrollment from home)
  if (showStudentPortal) {
    return (
      <StudentPortal
        user={user}
        onEnrolled={(id) => { onClassIdSet?.(id); setShowStudentPortal(false); }}
        onBack={() => setShowStudentPortal(false)}
        devUser={devUser}
        userRole={userRole}
        onRoleChange={onRoleChange}
      />
    );
  }

  // Teacher dashboard full screen
  if (showTeacherDashboard) {
    return (
      <TeacherDashboard
        user={user}
        onBack={() => setShowTeacherDashboard(false)}
        onClose={() => setShowTeacherDashboard(false)}
        onRoleGranted={(role) => setUserRoleState(role)}
      />
    );
  }

  return (
    <div className="w-screen h-[100dvh] relative overflow-hidden"
      style={{ background: '#0e0905' }}>

      {/* Layered background — warm rice paper with ink wash atmosphere */}
      <div className="absolute inset-0 pointer-events-none">
        {/* Base warm gradient */}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #3d2418 0%, #2a1a12 35%, #1f1510 65%, #2d1c14 100%)' }} />
        {/* Vermilion accent wash — top right */}
        <div className="absolute" style={{ width: '70%', height: '80%', top: '-15%', right: '-10%', background: 'radial-gradient(ellipse, rgba(180,50,30,0.12) 0%, transparent 65%)', transform: 'rotate(-15deg)' }} />
        {/* Gold accent wash — bottom left */}
        <div className="absolute" style={{ width: '50%', height: '60%', bottom: '-10%', left: '-5%', background: 'radial-gradient(ellipse, rgba(200,160,50,0.08) 0%, transparent 60%)' }} />
        {/* Subtle paper texture noise */}
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'1\'/%3E%3C/svg%3E")' }} />
        {/* Vertical ink stroke decorations */}
        <div className="absolute opacity-[0.04]" style={{ width: '2px', height: '40%', top: '30%', left: '8%', background: 'linear-gradient(to bottom, transparent, #c8a050, transparent)' }} />
        <div className="absolute opacity-[0.03]" style={{ width: '1px', height: '50%', top: '20%', right: '12%', background: 'linear-gradient(to bottom, transparent, #a06030, transparent)' }} />
        {/* Circular seal/chop watermark */}
        <div className="absolute opacity-[0.025]" style={{ width: '180px', height: '180px', bottom: '10%', right: '8%', border: '3px solid #b03020', borderRadius: '50%' }} />
        {/* Subtle vignette */}
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 40%, transparent 45%, rgba(0,0,0,0.4) 100%)' }} />
      </div>

      {/* Top-right utility buttons — settings, news, feedback */}
      <div className="absolute z-20 flex flex-row items-center gap-1.5 lg:gap-2" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', right: 'calc(12px + env(safe-area-inset-right, 0px))' }}>
        <button
          onClick={() => setShowSettings(true)}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }}
          title="Settings"
        >
          <Settings2 size={16} color="white" strokeWidth={1.75} />
        </button>
        {false && (
        <button
          onClick={(e) => { e.stopPropagation(); setShowNews(true); }}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0, fontSize: '15px', lineHeight: 1 }}
          title="What's New"
        >
          📰
        </button>
        )}
        <button
          onClick={(e) => { e.stopPropagation(); setFeedbackSource('menu'); setFeedbackCardCtx(null); setShowFeedback(true); setFeedbackText(''); setFeedbackSent(false); }}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0, fontSize: '15px', lineHeight: 1 }}
          title="Send Feedback"
        >
          💬
        </button>
        <button
          onClick={() => setGameState('vocabulary')}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }}
          title="Mind Map"
        >
          <BookOpen size={16} color="white" strokeWidth={1.75} />
        </button>
        <button
          onClick={() => setGameState('stats')}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }}
          title="Record"
        >
          <BarChart2 size={16} color="white" strokeWidth={1.75} />
        </button>
        <button
          onClick={() => setGameState('tales')}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }}
          title="Tales"
        >
          <ScrollText size={16} color="white" strokeWidth={1.75} />
        </button>
        <button
          onClick={() => setHowToPlayStep(0)}
          className="w-8 h-8 lg:w-11 lg:h-11 flex items-center justify-center rounded-lg"
          style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0, fontSize: '16px', lineHeight: 1, color: 'white', fontWeight: 700 }}
          title="Guide"
        >
          ?
        </button>
      </div>

      {/* User indicator — top left */}
      {user ? (
        <div className="absolute flex items-center gap-2 z-20" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
          {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
          <span className="text-[13px]" style={{ color: '#c7b28b' }}>{user.displayName?.split(' ')[0]}</span>
          <button onClick={async () => { try { await signOutUser(); } catch {} clearOnSignOut(); window.location.reload(); }} className="text-[13px] hover:opacity-80" style={{ color: '#9f8057', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '13px' }}>Sign out</button>
        </div>
      ) : isGuest ? (
        <div className="absolute flex items-center gap-2 z-20" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
          <span className="text-[13px]" style={{ color: '#9f8057' }}>Guest</span>
          <button onClick={() => handleSignIn(() => setIsGuest(false))} className="text-[13px] hover:opacity-80" style={{ color: '#e8c870', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '13px', fontWeight: 600 }}>Sign in</button>
          {signInError && <span className="text-[11px]" style={{ color: '#f87171' }}>{signInError}</span>}
        </div>
      ) : null}

      {/* ====== MAIN CONTENT — desktop command center / mobile radar home ====== */}
      {!isMobile ? (
        <DesktopCommandCenter
          srsMap={srsMap}
          studiedWords={studiedWords}
          noWords={studiedWords < 10}
          streak={streak}
          dailyProgress={dailyProgress}
          goalMinutes={dailyGoalMinutes}
          dailyWordGoal={dailyWordGoal}
          dailyWordProgress={dailyWordProgress}
          catchUpWords={catchUpWords}
          onSmartTrain={handleSmartTrain}
          onSkillTrain={handleSkillTrain}
          onQuickRevise={menuAction(() => launchQuickRevise())}
          onQuickDrill={(t) => launchQuickDrill(t)}
          onBrowseVocab={menuAction(() => setGameState('vocabulary'))}
          onOpenStats={() => setGameState('stats')}
          onOpenSettings={() => setShowSettings(true)}
          onOpenGuide={() => setHowToPlayStep(0)}
          onOpenTales={() => setGameState('tales')}
          onOpenTeaHouse={() => setGameState('voiceChat')}
          userRole={userRole}
          devUser={devUser}
          onTeacherDashboard={() => setShowTeacherDashboard(true)}
        />
      ) : (
      <div className="relative z-10 flex flex-col items-center w-full">
        <SkillRadarHome
          srsMap={srsMap}
          studiedWords={studiedWords}
          fontReady={fontReady}
          streak={streak}
          dailyProgress={dailyProgress}
          onSmartTrain={handleSmartTrain}
          onSkillTrain={handleSkillTrain}
          noWords={studiedWords < 10}
          onBrowseVocab={menuAction(() => setGameState('vocabulary'))}
          goalMinutes={dailyGoalMinutes}
          dailyWordGoal={dailyWordGoal}
          setDailyWordGoal={setDailyWordGoal}
          dailyWordProgress={dailyWordProgress}
          catchUpWords={catchUpWords}
          userRole={userRole}
          onTeacherDashboard={() => setShowTeacherDashboard(true)}
          onJoinClass={() => setShowStudentPortal(true)}
          devUser={user?.email === 'alvaro.mieres@gmail.com'}
          weakWordCount={weakWordCount}
          strugglingWordCount={strugglingWordCount}
          onWeakWords={menuAction(() => launchWeakWords())}
          onQuickRevise={menuAction(() => launchQuickRevise())}
        />

        {/* ── Quick Drill shortcuts — 4 drill-type buttons ── */}
        <div style={{
          width: '100%',
          maxWidth: 380,
          padding: '0 clamp(16px, 4vw, 24px)',
          marginTop: 'clamp(10px, 1.5vw, 18px)',
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 'clamp(6px, 1vw, 10px)',
        }}>
          <DrillShortcutButton
            emoji="🔊"
            label="Listening"
            onClick={() => launchQuickDrill('listening')}
            disabled={studiedWords < 10}
          />
          <DrillShortcutButton
            emoji="✍️"
            label="Writing"
            onClick={() => launchQuickDrill('writing')}
            disabled={studiedWords < 10}
          />
          <DrillShortcutButton
            emoji="🎯"
            label="Char Disc"
            onClick={() => launchQuickDrill('charDisc')}
            disabled={studiedWords < 10}
          />
          <DrillShortcutButton
            emoji="📖"
            label="Context"
            onClick={() => launchQuickDrill('context')}
            disabled={studiedWords < 10}
          />
        </div>
      </div>
      )}

      <div className="relative z-10 flex flex-col items-center w-full">
        {/* ── JoinClass modal (legacy — shown when showJoinClass) ── */}
        {showJoinClass && (
          <JoinClass
            user={user}
            onClose={() => setShowJoinClass(false)}
            onRoleGranted={(role) => setUserRoleState(role)}
          />
        )}

        {/* External link confirmation modal */}
        {showExternalLinkConfirm && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={() => setShowExternalLinkConfirm(false)}>
            <div className="mx-4 p-5 rounded-xl max-w-sm w-full text-center" style={{ background: '#1a0f0a', border: '1px solid rgba(200,160,80,0.3)' }} onClick={e => e.stopPropagation()}>
              <p className="text-amber-400 font-bold text-sm mb-2">Leaving Hanzi Samurai</p>
              <p className="text-stone-400 text-xs mb-4">You&apos;ll be taken to an external site (ko-fi.com). Your game progress is saved automatically.</p>
              <div className="flex gap-3 justify-center">
                <button
                  onClick={() => setShowExternalLinkConfirm(false)}
                  className="px-4 py-2 rounded-lg text-xs font-bold transition-all"
                  style={{ background: 'rgba(60,45,30,0.5)', color: '#8a7a6a', border: '1px solid rgba(100,80,60,0.3)' }}
                >
                  Stay
                </button>
                <button
                  onClick={() => { setShowExternalLinkConfirm(false); window.open('https://ko-fi.com/alvarogarcia3724', '_blank', 'noopener'); }}
                  className="px-4 py-2 rounded-lg text-xs font-bold transition-all"
                  style={{ background: 'rgba(200,160,80,0.25)', color: '#e8c868', border: '1px solid rgba(200,160,80,0.4)' }}
                >
                  Continue to Ko-fi
                </button>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* Onboarding overlay — shown on first launch until hanzi_seen_intro is set */}
      {showOnboarding && (
        <OnboardingFlow
          srsMap={srsMap}
          onComplete={() => {
            setOnboardingDismissed(true);
            setShowDiscovery(true);
          }}
        />
      )}

      {/* Word Discovery overlay — shown when user has < 10 words and taps Smart Train */}
      {showDiscovery && (
        <WordDiscovery
          srsMap={srsMap}
          setSrsMap={setSrsMap}
          onClose={() => setShowDiscovery(false)}
          onStartTraining={() => {
            setShowDiscovery(false);
            launchStudy(null);
          }}
        />
      )}

      {/* Bottom bar — attribution + support */}
      <div
        className="fixed w-full z-10 flex items-center justify-center"
        style={{
          bottom: 0,
          left: 0,
          right: 0,
          padding: '6px calc(12px + env(safe-area-inset-right, 0px)) calc(10px + env(safe-area-inset-bottom, 0px)) calc(12px + env(safe-area-inset-left, 0px))',
          background: 'linear-gradient(to top, rgba(14,9,5,0.85) 0%, transparent 100%)',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
          {/* Teacher Dashboard — only when role is teacher */}
          {(INSTITUTIONAL_ENABLED || user?.email === 'alvaro.mieres@gmail.com') && userRole === 'teacher' && (
            <button
              onClick={() => setShowTeacherDashboard(true)}
              style={{
                background: 'none', border: 'none',
                color: 'rgba(200,160,80,0.5)', fontFamily: "'Cormorant Garamond', serif",
                fontSize: '11px', letterSpacing: '0.08em', cursor: 'pointer', padding: '2px 0',
                transition: 'color 0.15s',
              }}
              onPointerEnter={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.8)'; }}
              onPointerLeave={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.5)'; }}
            >Teacher Dashboard</button>
          )}

          <button
            onClick={() => setShowExternalLinkConfirm(true)}
            className="transition-all"
            style={{
              background: 'rgba(200,160,60,0.08)',
              border: '1px solid rgba(200,160,60,0.60)',
              borderRadius: 20,
              color: 'rgba(245,220,160,0.95)',
              fontSize: '10px',
              letterSpacing: '0.07em',
              cursor: 'pointer',
              padding: '4px 12px',
              fontFamily: "'Cormorant Garamond', serif",
              display: 'flex', alignItems: 'center', gap: 6,
              transition: 'border-color 0.15s, background 0.15s, color 0.15s',
            }}
            onPointerEnter={e => {
              e.currentTarget.style.borderColor = 'rgba(230,185,70,0.80)';
              e.currentTarget.style.background = 'rgba(200,160,60,0.16)';
              e.currentTarget.style.color = '#fff';
            }}
            onPointerLeave={e => {
              e.currentTarget.style.borderColor = 'rgba(200,160,60,0.60)';
              e.currentTarget.style.background = 'rgba(200,160,60,0.08)';
              e.currentTarget.style.color = 'rgba(245,220,160,0.95)';
            }}
          ><span style={{ fontSize: '12px' }}>☕</span> Support the Developer</button>

          <p
            style={{ fontSize: '11px', color: 'rgba(190,155,90,0.75)', letterSpacing: '0.08em', margin: 0, userSelect: 'none', WebkitUserSelect: 'none' }}
            onMouseDown={startDevPress} onMouseUp={cancelDevPress} onMouseLeave={cancelDevPress}
            onTouchStart={startDevPress} onTouchEnd={cancelDevPress} onTouchCancel={cancelDevPress}
          >Accidental Learning • v0.7.2 • {BUILD_HASH}</p>

          {user?.email === 'alvaro.mieres@gmail.com' && (
            <div style={{ marginTop: 2, paddingTop: 6, borderTop: '1px solid rgba(140,100,45,0.28)', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <span style={{ fontSize: '7px', color: 'rgba(200,160,80,0.70)', letterSpacing: '0.1em' }}>DEBUG ROLE:</span>
              {['teacher', 'student', null].map(role => (
                <button key={String(role)}
                  onClick={() => {
                    onRoleChange?.(role);
                    setUserRole(user.uid, role, user.displayName || null)
                      .catch(err => console.error('[debug role] Firestore write failed:', err));
                  }}
                  style={{
                    fontSize: '7px', padding: '2px 6px', borderRadius: 4, cursor: 'pointer',
                    background: userRole === role ? 'rgba(200,160,80,0.25)' : 'rgba(100,70,30,0.18)',
                    border: `1px solid ${userRole === role ? 'rgba(220,180,80,0.65)' : 'rgba(160,120,60,0.40)'}`,
                    color: userRole === role ? 'rgba(248,200,80,1.0)' : 'rgba(255,255,255,0.75)',
                  }}
                >{role === null ? 'Customer' : role.charAt(0).toUpperCase() + role.slice(1)}</button>
              ))}
            </div>
          )}
        </div>
      </div>

      {devToast && (
        <div style={{
          position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
          background: 'rgba(20,12,8,0.95)', border: '1px solid rgba(200,160,80,0.5)',
          color: '#d4c4a0', fontSize: '13px', padding: '10px 20px', borderRadius: '6px',
          letterSpacing: '0.05em', pointerEvents: 'none', zIndex: 9999,
        }}>{devToast}</div>
      )}

      {/* Guide overlay — 3 screens */}
      {howToPlayStep !== null && (() => {
        const TOTAL = 6;
        const step = Math.min(howToPlayStep, TOTAL - 1);

        const screenStyle = {
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center', width: '100%', maxWidth: 400,
          gap: 24,
          animation: 'fadeInUp 0.3s ease-out',
        };
        const headStyle = {
          fontFamily: 'Cormorant Garamond, serif', color: '#e8c868',
          fontSize: 'clamp(22px, 5vw, 30px)', fontWeight: 700, margin: '0 0 12px',
        };
        const bodyStyle = {
          fontSize: 'clamp(14px, 3.5vw, 17px)', color: '#b0a080',
          lineHeight: 1.65, maxWidth: 340,
        };

        return (
          <div
            style={{
              position: 'fixed', inset: 0, zIndex: 50,
              display: 'flex', flexDirection: 'column',
              background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(6px)',
            }}
            onClick={() => step < TOTAL - 1 ? setHowToPlayStep(step + 1) : setHowToPlayStep(null)}
          >
            {/* Progress dots — top zone */}
            <div style={{ flexShrink: 0, paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)', display: 'flex', justifyContent: 'center', gap: 8, width: '100%' }}>
              {Array.from({ length: TOTAL }).map((_, i) => (
                <div key={i} className="rounded-full transition-all" style={{
                  width: i === step ? 20 : 7, height: 7,
                  background: i === step ? '#c8a050' : i < step ? '#7a6040' : '#2a1e12',
                }} />
              ))}
            </div>

            {/* Middle zone — vertically centered, never scrolls */}
            <div style={{ flex: 1, overflow: 'hidden', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 24px' }}>
            <div style={screenStyle} onClick={e => e.stopPropagation()}>
              {step === 0 && (
                <>
                  <div style={{
                    fontSize: 'clamp(64px, 18vw, 100px)', lineHeight: 1,
                    color: '#e8c868', fontFamily: "'Noto Serif SC', serif",
                    textShadow: '0 0 48px rgba(232,200,104,0.4)',
                    marginBottom: 16,
                  }}>好</div>
                  <h2 style={headStyle}>You're going to remember this.</h2>
                  <p style={bodyStyle}>
                    Not just recognise it in a lesson.<br />
                    Actually remember it — tomorrow, next week, next month.
                  </p>
                  <p style={{ ...bodyStyle, color: '#6a5a3a', marginTop: 16, fontSize: 'clamp(12px, 3vw, 14px)' }}>
                    汉字侠 builds memory that lasts.
                  </p>
                </>
              )}

              {step === 1 && (
                <>
                  <h2 style={{ ...headStyle, marginBottom: 12 }}>A map of your memory.</h2>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, width: '100%', maxWidth: 340, marginBottom: 16 }}>
                    {[
                      { label: 'Recall',      color: '#d4a030', hanzi: '记' },
                      { label: 'Reading',     color: '#34d399', hanzi: '读' },
                      { label: 'Listening',   color: '#38bdf8', hanzi: '听' },
                      { label: 'Output',      color: '#f87171', hanzi: '说' },
                      { label: 'Phonetics',   color: '#a78bfa', hanzi: '音' },
                      { label: 'Writing',     color: '#fb923c', hanzi: '写' },
                    ].map(s => (
                      <div key={s.label} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        gap: 3, padding: '6px 4px',
                        borderRadius: 8,
                        background: `${s.color}0e`,
                        border: `1px solid ${s.color}30`,
                      }}>
                        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 18, color: s.color }}>{s.hanzi}</span>
                        <span style={{ fontSize: 10, color: s.color, letterSpacing: '0.05em', textTransform: 'uppercase', fontFamily: 'Cormorant Garamond, serif' }}>{s.label}</span>
                      </div>
                    ))}
                  </div>
                  <p style={bodyStyle}>
                    Your brain stores a word in 6 different ways. Most apps only train one or two.
                  </p>
                  <p style={{ ...bodyStyle, color: '#7a6a52', marginTop: 10, fontSize: 'clamp(12px, 3vw, 14px)' }}>
                    The radar shows where you're weak — and puts those words first.
                  </p>
                </>
              )}

              {step === 2 && (
                <>
                  <h2 style={headStyle}>Not a phrasebook.<br />Not flashcards.</h2>
                  {/* 6 skill dots arranged around a central hanzi */}
                  <div style={{ position: 'relative', width: 180, height: 180, flexShrink: 0 }}>
                    <div style={{
                      position: 'absolute', top: '50%', left: '50%',
                      transform: 'translate(-50%, -50%)',
                      fontSize: 56, color: '#e8c868',
                      fontFamily: "'Noto Serif SC', serif",
                      textShadow: '0 0 32px rgba(232,200,104,0.35)',
                      lineHeight: 1,
                    }}>字</div>
                    {[
                      { label: 'Recall',      color: '#d4a030', angle: 270 },
                      { label: 'Reading',     color: '#34d399', angle: 330 },
                      { label: 'Listening',   color: '#38bdf8', angle: 30  },
                      { label: 'Output',      color: '#f87171', angle: 90  },
                      { label: 'Phonetics',   color: '#a78bfa', angle: 150 },
                      { label: 'Writing',     color: '#fb923c', angle: 210 },
                    ].map(s => {
                      const rad = (s.angle * Math.PI) / 180;
                      const r = 72;
                      return (
                        <div key={s.label} style={{
                          position: 'absolute',
                          top: '50%', left: '50%',
                          transform: `translate(calc(-50% + ${Math.cos(rad) * r}px), calc(-50% + ${Math.sin(rad) * r}px))`,
                          width: 28, height: 28, borderRadius: '50%',
                          background: `${s.color}22`,
                          border: `2px solid ${s.color}`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                        }}>
                          <span style={{ fontSize: 10, color: s.color, fontFamily: 'Cormorant Garamond, serif', letterSpacing: '0.03em' }}>{s.label.slice(0, 2)}</span>
                        </div>
                      );
                    })}
                  </div>
                  <p style={bodyStyle}>
                    Most apps test you the same way, once. We track 6 dimensions of memory for every word — and surface the right one at the right moment.
                  </p>
                  <p style={{ ...bodyStyle, color: '#6a5a3a', marginTop: 10, fontSize: 'clamp(12px, 3vw, 14px)' }}>
                    Your brain builds real connections, not rote answers.
                  </p>
                </>
              )}

              {step === 3 && (
                <>
                  <h2 style={headStyle}>Native voices.<br />Real strokes.<br />Actual context.</h2>
                  <div style={{ display: 'flex', gap: 10, width: '100%', maxWidth: 320 }}>
                    {[
                      { icon: '🔊', label: 'Native audio',  desc: 'Studio-quality Mandarin for every word' },
                      { icon: '筆', label: 'Stroke order',  desc: 'Animated stroke sequences, no shortcuts', hanzi: true },
                      { icon: '句', label: 'Sentences',     desc: 'Real example sentences in full context', hanzi: true },
                    ].map(f => (
                      <div key={f.label} style={{
                        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
                        gap: 6, padding: '12px 8px',
                        background: 'rgba(200,160,80,0.05)',
                        border: '1px solid rgba(200,160,80,0.18)',
                        borderRadius: 12,
                      }}>
                        <span style={{
                          fontSize: f.hanzi ? 22 : 20,
                          fontFamily: f.hanzi ? "'Noto Serif SC', serif" : undefined,
                          color: '#c8a050', lineHeight: 1,
                        }}>{f.icon}</span>
                        <span style={{ fontSize: 11, color: '#d4ac58', letterSpacing: '0.07em', textTransform: 'uppercase', fontFamily: 'Cormorant Garamond, serif' }}>{f.label}</span>
                        <span style={{ fontSize: 11, color: '#9a8a6a', lineHeight: 1.4, textAlign: 'center' }}>{f.desc}</span>
                      </div>
                    ))}
                  </div>
                  <p style={{ ...bodyStyle, marginTop: 4 }}>
                    Nothing is generated or approximate — these are the words that matter, built properly.
                  </p>
                </>
              )}

              {step === 4 && (
                <>
                  <h2 style={headStyle}>Progress you can feel<br />in one session.</h2>
                  <p style={bodyStyle}>
                    Sessions are short by design. Each one ends with a moment — a word that clicked, a tone that finally made sense.
                  </p>
                  <p style={{ ...bodyStyle, color: '#6a5a3a', marginTop: 10, fontSize: 'clamp(12px, 3vw, 14px)' }}>
                    The app remembers everything so you don't have to start over.
                  </p>
                  {studiedWords >= 1 ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setHowToPlayStep(null);
                        const profile = computeSkillProfile(srsMap);
                        const weakest = profile.weakestSkill;
                        if (weakest) {
                          launchStudy(weakest);
                        } else {
                          launchStudy(null);
                        }
                      }}
                      style={{
                        background: 'linear-gradient(135deg, rgba(200,160,80,0.2), rgba(200,160,80,0.1))',
                        border: '1px solid rgba(200,160,80,0.5)',
                        borderRadius: 14, color: '#e8c868',
                        fontSize: 'clamp(16px, 4vw, 20px)',
                        padding: 'clamp(14px, 3vw, 20px) clamp(28px, 6vw, 48px)',
                        cursor: 'pointer', letterSpacing: '0.06em',
                        fontFamily: 'Cormorant Garamond, serif',
                        boxShadow: '0 0 28px rgba(200,160,80,0.15)',
                      }}
                    >
                      Start now →
                    </button>
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); setHowToPlayStep(null); }}
                      style={{
                        background: 'rgba(200,160,80,0.12)', border: '1px solid rgba(200,160,80,0.35)',
                        borderRadius: 14, color: '#e8c868', fontSize: 'clamp(14px, 3.5vw, 18px)',
                        padding: 'clamp(12px, 2.5vw, 16px) clamp(24px, 5vw, 40px)',
                        cursor: 'pointer', letterSpacing: '0.05em', fontFamily: 'Cormorant Garamond, serif',
                      }}
                    >
                      Start now →
                    </button>
                  )}
                </>
              )}

              {step === 5 && (
                <>
                  <h2 style={headStyle}>Your first 5 minutes.</h2>
                  <div style={{
                    width: '100%', maxWidth: 300,
                    background: 'rgba(200,160,80,0.06)', border: '1px solid rgba(200,160,80,0.2)',
                    borderRadius: 14, padding: '14px 16px', marginBottom: 16,
                    display: 'flex', flexDirection: 'column', gap: 10,
                  }}>
                    {[
                      '15 words introduced',
                      'Instant first drill session',
                      'Your radar starts filling in',
                    ].map((line, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#c8a050', flexShrink: 0 }} />
                        <span style={{ fontSize: 'clamp(13px, 3.5vw, 15px)', color: '#d4c4a0' }}>{line}</span>
                      </div>
                    ))}
                  </div>
                  <p style={{ ...bodyStyle, marginBottom: 16 }}>
                    Tap <strong style={{ color: '#e8c868' }}>Smart Train</strong> and go — the app guides you from there.
                  </p>
                  {studiedWords >= 1 ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setHowToPlayStep(null);
                        const profile = computeSkillProfile(srsMap);
                        const weakest = profile.weakestSkill;
                        if (weakest) {
                          launchStudy(weakest);
                        } else {
                          launchStudy(null);
                        }
                      }}
                      style={{
                        background: 'linear-gradient(135deg, rgba(200,160,80,0.2), rgba(200,160,80,0.1))',
                        border: '1px solid rgba(200,160,80,0.5)',
                        borderRadius: 14, color: '#e8c868',
                        fontSize: 'clamp(16px, 4vw, 20px)',
                        padding: 'clamp(14px, 3vw, 20px) clamp(28px, 6vw, 48px)',
                        cursor: 'pointer', letterSpacing: '0.06em',
                        fontFamily: 'Cormorant Garamond, serif',
                        boxShadow: '0 0 28px rgba(200,160,80,0.15)',
                      }}
                    >
                      Start Training →
                    </button>
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); setHowToPlayStep(null); }}
                      style={{
                        background: 'rgba(200,160,80,0.12)', border: '1px solid rgba(200,160,80,0.35)',
                        borderRadius: 14, color: '#e8c868', fontSize: 'clamp(14px, 3.5vw, 18px)',
                        padding: 'clamp(12px, 2.5vw, 16px) clamp(24px, 5vw, 40px)',
                        cursor: 'pointer', letterSpacing: '0.05em', fontFamily: 'Cormorant Garamond, serif',
                      }}
                    >
                      Got it →
                    </button>
                  )}
                </>
              )}
            </div>
            </div>{/* end middle zone */}

            {/* Bottom zone — nav buttons */}
            <div style={{ flexShrink: 0, width: '100%', display: 'flex', justifyContent: 'center', padding: '16px 24px', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
              onClick={e => e.stopPropagation()}>
              {step < TOTAL - 1 && step < 4 && (
                <div className="flex items-center gap-3">
                  {step > 0 && (
                    <button onClick={() => setHowToPlayStep(step - 1)} className="text-xs px-4 py-2 rounded-lg" style={{ background: '#2a1a12', color: '#7a6a52', border: '1px solid #3a2a1a' }}>
                      ← Back
                    </button>
                  )}
                  <button onClick={() => setHowToPlayStep(step + 1)} className="text-xs font-bold px-6 py-2 rounded-lg" style={{ background: '#c8a050', color: '#1a1208' }}>
                    {step <= 1 ? 'Show me how →' : 'Next →'}
                  </button>
                </div>
              )}
              {(step === 4 || step === TOTAL - 1) && (
                <button onClick={() => setHowToPlayStep(null)} className="text-[10px]" style={{ color: '#4a3a2a', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>
                  Skip for now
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
              <h3 className="text-sm lg:text-base font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cormorant Garamond, serif' }}>Settings</h3>
              <button onClick={() => setShowSettings(false)} className="text-sm lg:text-base" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
            </div>

            {/* Volume — separate Music and Sound controls */}
            <div className="mb-3 lg:mb-4 space-y-2 lg:space-y-2.5">
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs lg:text-sm font-bold" style={{ color: '#c7b28b' }}>Audio</label>
                <button
                  onClick={() => { AudioSystem.init(); setMusicMuted(m => !m); }}
                  className="text-sm lg:text-base" style={{ background: 'none', border: 'none', padding: 0, lineHeight: 1 }}
                >{musicMuted ? '🔇' : '🔊'}</button>
              </div>
              <div className="flex items-center gap-2 lg:gap-3">
                <span className="text-[10px] lg:text-xs w-11 lg:w-14 shrink-0" style={{ color: '#d4c4a0' }}>Music</span>
                <input
                  type="range" min="0" max="100" value={Math.round(musicVolume * 100)}
                  onChange={e => { AudioSystem.init(); setMusicVolume(e.target.value / 100); }}
                  className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                />
                <span className="text-[10px] lg:text-xs w-7 lg:w-9 text-right tabular-nums" style={{ color: '#7a6a52' }}>{Math.round(musicVolume * 100)}%</span>
              </div>
              <div className="flex items-center gap-2 lg:gap-3">
                <span className="text-[10px] lg:text-xs w-11 lg:w-14 shrink-0" style={{ color: '#d4c4a0' }}>Effects</span>
                <input
                  type="range" min="0" max="100" value={Math.round(sfxVolume * 100)}
                  onChange={e => { AudioSystem.init(); setSfxVolume(e.target.value / 100); }}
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
              {/* Dark Mode */}
              <div className="flex items-center justify-between">
                <span className="text-xs lg:text-sm flex items-center gap-1.5" style={{ color: '#d4c4a0' }}>
                  <Moon size={13} style={{ color: '#9a8a6a' }} />
                  Dark Mode
                </span>
                <button
                  onClick={() => setDarkMode(d => !d)}
                  className="w-10 h-5 rounded-full relative transition-colors"
                  style={{ background: darkMode ? '#5a7a3a' : '#1a120c', padding: 0 }}
                >
                  <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: darkMode ? '22px' : '2px' }} />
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

              {/* Sound Effects (Silent Mode) */}
              <div className="flex items-center justify-between">
                <span className="text-xs lg:text-sm flex items-center gap-1.5" style={{ color: '#d4c4a0' }}>
                  🔇 Silent Mode
                </span>
                <button
                  onClick={() => { AudioSystem.init(); setSfxSilentMode(s => !s); }}
                  className="w-10 h-5 rounded-full relative transition-colors"
                  style={{ background: sfxSilentMode ? '#5a7a3a' : '#1a120c', padding: 0 }}
                >
                  <div className="w-4 h-4 rounded-full absolute top-0.5 transition-all" style={{ background: '#f0e6d0', left: sfxSilentMode ? '22px' : '2px' }} />
                </button>
              </div>
            </div>

            {/* Daily Goal */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <label className="text-xs lg:text-sm font-bold block mb-1.5" style={{ color: '#c7b28b' }}>Daily Goal</label>
              <div className="flex items-center gap-1.5">
                {[5, 10, 15, 20].map(mins => (
                  <button
                    key={mins}
                    onClick={() => setDailyGoalMinutes(mins)}
                    className="flex-1 py-1.5 lg:py-2 rounded text-[11px] lg:text-xs font-bold transition-all"
                    style={{
                      background: dailyGoalMinutes === mins ? '#2d4a5a' : '#1a120c',
                      color: dailyGoalMinutes === mins ? '#e0f0ff' : '#5a4a3a',
                      border: `1px solid ${dailyGoalMinutes === mins ? '#4a7a8a' : '#2a1a12'}`,
                      padding: 0,
                    }}
                  >{mins}m</button>
                ))}
              </div>
            </div>

            {/* Translation Language */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <label className="text-xs lg:text-sm font-bold block mb-1.5" style={{ color: '#c7b28b' }}>Translation Language</label>
              <div className="flex items-center gap-1.5">
                {[{ code: 'en', label: 'English' }, { code: 'spanish', label: 'Español' }].map(({ code, label }) => (
                  <button
                    key={code}
                    onClick={() => setUiLanguage(code)}
                    className="flex-1 py-1.5 lg:py-2 rounded text-[11px] lg:text-xs font-bold transition-all"
                    style={{
                      background: uiLanguage === code ? '#2d4a5a' : '#1a120c',
                      color: uiLanguage === code ? '#e0f0ff' : '#5a4a3a',
                      border: `1px solid ${uiLanguage === code ? '#4a7a8a' : '#2a1a12'}`,
                      padding: '6px 0',
                    }}
                  >{label}</button>
                ))}
              </div>
            </div>

            {/* HSK Vocabulary Levels — cumulative: selecting N enables 1..N */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <label className="text-xs lg:text-sm font-bold block mb-1.5" style={{ color: '#c7b28b' }}>Target Level</label>
              <div className="flex items-center gap-1.5 mb-1.5">
                {[1, 2, 3].map(level => {
                  const isAuto = !hskLevels;
                  const currentMax = isAuto ? 3 : (hskLevels[2] ? 3 : hskLevels[1] ? 2 : 1);
                  const isOn = level <= currentMax;
                  const isTarget = !isAuto && level === currentMax;
                  return (
                    <button
                      key={level}
                      onClick={() => {
                        const next = [level >= 1, level >= 2, level >= 3];
                        setHskLevels(next);
                        saveGame(srsMap, undefined, next);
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
                  onClick={() => { setHskLevels(null); saveGame(srsMap, undefined, null); }}
                  className="text-[11px] w-full text-center"
                  style={{ color: '#9a8a6a', padding: '2px 0', background: 'none', border: 'none' }}
                >
                  Reset to auto-progression
                </button>
              )}
              {!hskLevels && (
                <p className="text-[11px] text-center" style={{ color: '#8a7a60' }}>
                  All HSK levels enabled
                </p>
              )}
            </div>

            {/* Account */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <label className="text-xs lg:text-sm font-bold block mb-1" style={{ color: '#c7b28b' }}>Account</label>
              {user ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
                    <span className="text-xs" style={{ color: '#d4c4a0' }}>{user.displayName?.split(' ')[0]}</span>
                  </div>
                  <button onClick={async () => { try { await signOutUser(); } catch {} clearOnSignOut(); window.location.reload(); }} className="text-[12px]" style={{ color: '#c7b28b', padding: 0, background: 'none', border: 'none' }}>Sign out</button>
                </div>
              ) : isGuest ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm" style={{ color: '#c7b28b' }}>Playing as Guest</span>
                    <button onClick={() => handleSignIn(() => { setShowSettings(false); setIsGuest(false); })} className="text-[12px]" style={{ color: '#e8c870', padding: 0, background: 'none', border: 'none', fontWeight: 600 }}>Sign in with Google</button>
                  </div>
                  {signInError && <p className="text-[11px]" style={{ color: '#f87171', margin: 0 }}>{signInError}</p>}
                </div>
              ) : (
                <span className="text-xs" style={{ color: '#6a5a42' }}>Not signed in</span>
              )}
            </div>

            {/* New Game — opens a centered modal popup */}
            {savedGame && (
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <label className="text-xs lg:text-sm font-bold block mb-1" style={{ color: '#c7b28b' }}>Reset Progress</label>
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
                        This will erase all progress ({studiedCount} words). Type <strong style={{ color: '#d4442e' }}>erase</strong> to confirm.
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
                              clearAllProgress();   // SRS + streak/daily/drills/tales/etc.
                              // Reload to drop every derived bit of in-memory state
                              // (grammarMap, chatStudentFacts, gameStats, chatStats…).
                              // Without this, the grammarMap-sync effect can re-inject
                              // the just-erased grammar progress into the next save blob.
                              window.location.reload();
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
              <label className="text-xs lg:text-sm font-bold block mb-1.5" style={{ color: '#c7b28b' }}>Data &amp; Privacy</label>
              <div className="flex items-center justify-between">
                <a href="/privacy.html" target="_blank" rel="noopener" className="text-[11px] lg:text-xs" style={{ color: '#9a8a6a', textDecoration: 'underline' }}>Privacy Policy</a>
                {user && (
                  <button
                    onClick={() => {
                      if (window.confirm('This will permanently delete your account and all saved progress. This cannot be undone. Continue?')) {
                        deleteUserData().then(() => {
                          // Account deleted server-side → also drop the local
                          // account-scoped keys (Pro/role/class), then reload so no
                          // stale in-memory state (grammarMap, chatStudentFacts,
                          // gameStats…) can re-write the just-cleared storage.
                          clearOnSignOut();
                          window.location.reload();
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

      {/* News / Release Notes modal */}
      {false && showNews && (
        <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.85)', backdropFilter: 'blur(4px)' }} onClick={() => setShowNews(false)}>
          <div className="rounded-xl p-5 w-80 max-w-[90vw] max-h-[80dvh] overflow-y-auto" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cormorant Garamond, serif' }}>What's New</h3>
              <button onClick={() => setShowNews(false)} className="text-sm" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
            </div>

            <div className="space-y-4">
              {/* --- Release entries --- */}
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#d4c4a0' }}>v0.7.2</span>
                  <span style={{ fontSize: '10px', color: '#8a7a60', letterSpacing: '0.05em' }}>Feb 2026</span>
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
                  <span style={{ fontSize: '10px', color: '#8a7a60', letterSpacing: '0.05em' }}>Jan 2026</span>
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
                  <span style={{ fontSize: '10px', color: '#8a7a60', letterSpacing: '0.05em' }}>Dec 2025</span>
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
