/* global __BUILD_HASH__ */
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Settings2, BarChart2, Menu, X } from 'lucide-react';
import { ALL_VOCAB, HANZI_TO_IDS, SYNONYM_MAP } from '../constants/vocabData.js';
import { EXAMPLE_SENTENCES } from '../constants/exampleSentences.js';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { selectStudyCardsMulti, selectFocusedSession, selectFreePractice, findMemoryMomentCard, computeSkillProfile } from '../utils/srs.js';
import { getTonePairs, getSoundConfusionPairs, getSandhiPairs, getSandhiRules } from '../utils/phoneticPairs.js';
import { RADICAL_DEFS, getRadicalsForChar } from '../constants/radicals.js';
import { CONFUSABLE_MAP } from '../constants/confusables.js';
import { COLLOCATION_PAIRS } from '../constants/collocations.js';
import FAMILY_DEFS from '../constants/familyDefs.js';

import {
  loadGame,
  saveGame,
  clearSave,
  defaultStats,
  getGuestSaveKey,
  getUserSaveKey,
  LOCAL_SAVE_UPDATED_EVENT,
  readScopedStorageItem,
  writeScopedStorageItem,
} from '../utils/saveLoad.js';
import { getStreak, getDailyProgress } from '../utils/streak.js';
import { clearAllProgressSignedIn } from '../utils/clearProgressFlow.js';
import { getUserRole } from '../firebase.js';
import AudioSystem from '../systems/AudioSystem.js';
import SkillRadarHome from './SkillRadarHome.jsx';
import TeacherDashboard from './TeacherDashboard.jsx';
import JoinClass from './JoinClass.jsx';
import StudentPortal from './StudentPortal.jsx';
import TranslationEditor from './TranslationEditor.jsx';
import PricingModal from './PricingModal.jsx';
import OnboardingFlow from './OnboardingFlow.jsx';
import { t, UI_LANGUAGE_OPTIONS } from '../utils/i18n.js';
import { postApi } from '../services/apiClient.js';
import {
  ACCESS_GRANT_SOURCES,
  ACCESS_PLANS,
  ACCESS_STATUSES,
  ACCESS_TIERS,
  getSupportedAccessTiersForRole,
  getSupportedGrantSourcesForTier,
  MARKETING_CONSENT_STATUSES,
  buildFreeAccessProfile,
  getGuestDailyUsageKey,
  normalizeAccessAssignment,
  resolveAccessCapabilities,
} from '../utils/access.js';

const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
const INSTITUTIONAL_ENABLED = true;
import SlotCounter from './SlotCounter.jsx';
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const DISPLAY_FONT = '"Cinzel", serif';
const BODY = '#eadfc4';
const MUTED = '#c7b28b';
const SOFT = '#9f8057';
const LOCAL_DEBUG_ACCESS_KEY = 'hanzi_debug_access_plan';
const SMART_TRAINING_PENDING_KEY = 'hanzi_pending_smart_training';
const SMART_TRAINING_COMPLETED_EVENT = 'smart-training-completed';
const SEEN_INTRO_STORAGE_KEY = 'hanzi_seen_intro';
const ONBOARDED_STORAGE_KEY = 'hanzi_onboarded';

function SettingsInfoButton({ content, label = 'Info' }) {
  return (
    <div className="relative group shrink-0">
      <button
        type="button"
        aria-label={label}
        title={content}
        className="flex items-center justify-center w-[18px] h-[18px] rounded-full text-[10px] font-bold"
        style={{
          background: 'rgba(212,196,160,0.08)',
          color: '#d9c4a1',
          border: '1px solid rgba(212,196,160,0.12)',
        }}
      >
        i
      </button>
      <div
        className="pointer-events-none absolute left-1/2 top-[calc(100%+8px)] z-10 w-56 -translate-x-1/2 rounded-lg px-3 py-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        style={{
          background: '#120d09',
          border: '1px solid rgba(212,196,160,0.16)',
          boxShadow: '0 10px 28px rgba(0,0,0,0.35)',
        }}
      >
        <p style={{ color: '#d6c2a0', fontFamily: UI_FONT, fontSize: '11px', lineHeight: 1.5, margin: 0 }}>
          {content}
        </p>
      </div>
    </div>
  );
}

export default function MainMenu({
  srsMap, hskLevels,
  user, isGuest,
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
  sfxVolume, setSfxVolume, voiceVolume, setVoiceVolume,
  setGameState, setSrsMap, setHskLevels,
  setStudyMode, setStudyCards, setStudyIndex, setStudyFlipped,
  setStudyTransitioning, setStudyResults, studyAutoPlayRef, studyCardStartRef,
  setStudySmartMix, setStudyBatches, setStudyBatchIndex,
  setStudyFamilyExpanded, setStudyConfusExpanded,
  setStudyUnlockAnim,
  setFeedbackSource, setFeedbackCardCtx, setShowFeedback, setFeedbackText, setFeedbackSent,
  setIsGuest, setGameStats,
  signInWithGoogle, signOutUser, deleteUserData,
  NOUN_MW, MW_DEFS, ANTONYM_MAP, VOCAB_BY_ID, WORD_BREAKDOWN,
  setStudyIsFreePractice,
  dailyGoalMinutes, setDailyGoalMinutes,
  uiLanguage, setUiLanguage,
  accessProfile,
  accessLabel,
  hasPaidAccess,
  hasTeacherAccess,
  smartTrainingGate,
  onRecordSmartTrainingStart,
  onStartCheckout,
  onOpenCustomerPortal,
  onRequestMarketingOptIn,
  onUnsubscribeMarketing,
  // ── Institutional ──
  userRole: userRoleProp,
  onRoleChange,
  classId,
  onClassIdSet,
}) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const saveKey = user?.uid ? getUserSaveKey(user.uid) : getGuestSaveKey();
  const [savedGame, setSavedGame] = useState(() => loadGame({ key: saveKey, allowLegacy: Boolean(user?.uid) }));
  const [firstSmartTrainingCompleted, setFirstSmartTrainingCompleted] = useState(() => Boolean(savedGame?.firstSmartTrainingCompleted));
  const studiedWords = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
  const studiedCount = studiedWords;
  const [burgerOpen, setBurgerOpen] = useState(false);
  const [showTranslationEditor, setShowTranslationEditor] = useState(false);
  const [showAccessAdmin, setShowAccessAdmin] = useState(false);
  const [adminLookupEmail, setAdminLookupEmail] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState(null);
  const [adminNotice, setAdminNotice] = useState(null);
  const [adminTarget, setAdminTarget] = useState(null);
  const [adminRole, setAdminRole] = useState('customer');
  const [adminAccessTier, setAdminAccessTier] = useState(ACCESS_TIERS.INDIVIDUAL);
  const [adminGrantSource, setAdminGrantSource] = useState(ACCESS_GRANT_SOURCES.GIFT);
  const [showOnboarding, setShowOnboarding] = useState(() => {
    return readScopedStorageItem(SEEN_INTRO_STORAGE_KEY, {
      key: getGuestSaveKey(),
      migrateLegacy: true,
      consumeLegacy: true,
    }) == null;
  });

  // ── Institutional: role + overlay state ──
  // Prefer prop-based role (localStorage-persisted in HanziSamurai) over Firestore lookup
  const [userRoleState, setUserRoleState] = useState(null);
  const userRole = userRoleProp !== undefined ? userRoleProp : userRoleState;
  const [showTeacherDashboard, setShowTeacherDashboard] = useState(false);
  const [showJoinClass, setShowJoinClass] = useState(false);
  const [showStudentPortal, setShowStudentPortal] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingError, setBillingError] = useState(null);
  const [localDebugAccessPlan, setLocalDebugAccessPlan] = useState(() => {
    try {
      return localStorage.getItem(LOCAL_DEBUG_ACCESS_KEY) || null;
    } catch {
      return null;
    }
  });
  const [guestDailyUsageCount, setGuestDailyUsageCount] = useState(() => {
    try {
      return Number(localStorage.getItem(getGuestDailyUsageKey()) || 0);
    } catch {
      return 0;
    }
  });
  const canEditCopy = user?.email === 'alvaro.mieres@gmail.com'
    || (typeof localStorage !== 'undefined' && localStorage.getItem('hanziSamurai_devMode') === '1');

  const guestAccessProfile = buildFreeAccessProfile({ preferredLanguage: uiLanguage });
  const localDebugAccessProfile = localDebugAccessPlan
    ? {
        ...buildFreeAccessProfile({ preferredLanguage: uiLanguage }),
        accessTier: localDebugAccessPlan === ACCESS_PLANS.PRO_TEACHER ? ACCESS_TIERS.TEACHER : localDebugAccessPlan === ACCESS_PLANS.BUSINESS ? ACCESS_TIERS.BUSINESS : localDebugAccessPlan === ACCESS_PLANS.FREE ? ACCESS_TIERS.FREE : ACCESS_TIERS.INDIVIDUAL,
        grantSource: localDebugAccessPlan === ACCESS_PLANS.GIFT ? ACCESS_GRANT_SOURCES.GIFT : localDebugAccessPlan === ACCESS_PLANS.FREE ? ACCESS_GRANT_SOURCES.FREE : ACCESS_GRANT_SOURCES.DEBUG,
        accessPlan: localDebugAccessPlan === ACCESS_PLANS.GIFT
          ? ACCESS_PLANS.PRO_INDIVIDUAL
          : localDebugAccessPlan,
        accessStatus: localDebugAccessPlan === ACCESS_PLANS.FREE ? ACCESS_STATUSES.FREE : ACCESS_STATUSES.ACTIVE,
      }
    : null;
  const effectiveAccessProfile = localDebugAccessProfile || (user ? accessProfile : guestAccessProfile);
  const signedInSessionsStarted = useMemo(() => (
    Number.isFinite(smartTrainingGate?.limit)
      ? Math.max(0, smartTrainingGate.limit - (smartTrainingGate?.remaining ?? smartTrainingGate.limit))
      : 0
  ), [smartTrainingGate?.limit, smartTrainingGate?.remaining]);
  const effectiveAccessCapabilities = useMemo(() => resolveAccessCapabilities({
    profile: effectiveAccessProfile,
    role: userRole,
    smartTrainingSessionsStarted: user ? signedInSessionsStarted : guestDailyUsageCount,
    studiedWords,
    firstSmartTrainingCompleted,
  }), [
    effectiveAccessProfile,
    firstSmartTrainingCompleted,
    guestDailyUsageCount,
    signedInSessionsStarted,
    studiedWords,
    user,
    userRole,
  ]);
  const effectiveAccessLabel = effectiveAccessCapabilities.accessLabel;
  const effectiveSmartTrainingGate = effectiveAccessCapabilities.smartTrainingGate;
  const marketingStatus = accessProfile?.marketingConsent?.status || MARKETING_CONSENT_STATUSES.UNKNOWN;
  const canOpenTeacherDashboard = effectiveAccessCapabilities.canOpenTeacherDashboard;
  const showDebugMenu = import.meta.env.DEV || canEditCopy;
  const supportedAdminTiers = useMemo(
    () => getSupportedAccessTiersForRole(adminRole === 'customer' ? null : adminRole),
    [adminRole]
  );
  const supportedAdminGrants = useMemo(
    () => getSupportedGrantSourcesForTier(adminAccessTier),
    [adminAccessTier]
  );
  const settingsHeadingStyle = {
    color: '#f0e6d3',
    fontFamily: UI_FONT,
    fontSize: '15px',
    fontWeight: 700,
    letterSpacing: '0.01em',
  };
  const settingsSectionTitleStyle = {
    color: '#d9c4a1',
    fontFamily: UI_FONT,
    fontSize: '12px',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  };
  const settingsBodyStyle = {
    color: '#b49d7d',
    fontFamily: UI_FONT,
    fontSize: '12px',
    lineHeight: 1.55,
    margin: 0,
  };
  const settingsLabelStyle = {
    color: '#eadfc4',
    fontFamily: UI_FONT,
    fontSize: '12px',
    fontWeight: 600,
  };
  const settingsMetaStyle = {
    color: '#7f6b50',
    fontFamily: UI_FONT,
    fontSize: '11px',
    lineHeight: 1.5,
    margin: 0,
  };
  const settingsInfo = {
    audio: tt('Control how the app sounds and how it uses the screen on this device.'),
    music: tt('Background music volume. Lower this if you want a calmer study session.'),
    soundEffects: tt('Short feedback sounds for taps, streaks, and study actions.'),
    voice: tt('Spoken Chinese audio volume for listening and pronunciation drills.'),
    fullscreen: tt('Enter or leave fullscreen for a more immersive mobile study view.'),
    dailyGoal: tt('Sets your daily study target in minutes. This helps pace reminders and progress.'),
    appLanguage: tt('Changes the app interface language. It does not change the Chinese content you study.'),
    internal: tt('Admin-only tools for local testing and internal copy editing. Hidden during normal learning.'),
    targetLevel: tt('Sets the highest HSK level included in your study pool. Choosing HSK 2 keeps HSK 1 and 2 active.'),
    subscription: tt('Shows your current learner plan and opens checkout or billing tools when needed.'),
    account: tt('Shows who is signed in and what learner view you are currently seeing on this device.'),
    reset: tt('Erases this learner save on this device and starts again from the beginning.'),
  };

  const resetAccessAdmin = () => {
    setAdminLookupEmail('');
    setAdminBusy(false);
    setAdminError(null);
    setAdminNotice(null);
    setAdminTarget(null);
    setAdminRole('customer');
    setAdminAccessTier(ACCESS_TIERS.INDIVIDUAL);
    setAdminGrantSource(ACCESS_GRANT_SOURCES.GIFT);
  };

  const handleAdminLookup = async () => {
    const normalizedEmail = adminLookupEmail.trim();
    if (!normalizedEmail) {
      setAdminError('Enter an email address first.');
      return;
    }

    setAdminBusy(true);
    setAdminError(null);
    setAdminNotice(null);

    try {
      const result = await postApi('/api/admin/access', {
        action: 'lookup',
        email: normalizedEmail,
      });
      const target = result.target || null;
      const normalizedAssignment = normalizeAccessAssignment({
        role: target?.role || null,
        accessTier: target?.accessTier || ACCESS_TIERS.INDIVIDUAL,
        grantSource: target?.grantSource || ACCESS_GRANT_SOURCES.GIFT,
      });
      setAdminTarget(target);
      setAdminRole(target?.role || 'customer');
      setAdminAccessTier(normalizedAssignment.accessTier);
      setAdminGrantSource(normalizedAssignment.grantSource);
      setAdminNotice(target ? 'User loaded.' : null);
    } catch (error) {
      setAdminTarget(null);
      setAdminError(error.message || 'Lookup failed.');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminAssign = async () => {
    const targetEmail = (adminTarget?.email || adminLookupEmail).trim();
    if (!targetEmail) {
      setAdminError('Enter an email address first.');
      return;
    }

    setAdminBusy(true);
    setAdminError(null);
    setAdminNotice(null);

    try {
      const normalizedAssignment = normalizeAccessAssignment({
        role: adminRole === 'customer' ? null : adminRole,
        accessTier: adminAccessTier,
        grantSource: adminGrantSource,
      });
      const result = await postApi('/api/admin/access', {
        action: 'assign',
        email: targetEmail,
        role: adminRole,
        accessTier: normalizedAssignment.accessTier,
        grantSource: normalizedAssignment.grantSource,
      });
      const target = result.target || null;
      const returnedAssignment = normalizeAccessAssignment({
        role: target?.role || null,
        accessTier: target?.accessTier || normalizedAssignment.accessTier,
        grantSource: target?.grantSource || normalizedAssignment.grantSource,
      });
      setAdminTarget(target);
      setAdminRole(target?.role || 'customer');
      setAdminAccessTier(returnedAssignment.accessTier);
      setAdminGrantSource(returnedAssignment.grantSource);
      setAdminNotice(result.pending
        ? 'License saved for that email. It will apply on first login.'
        : 'Access updated successfully.');
    } catch (error) {
      setAdminError(error.message || 'Access update failed.');
    } finally {
      setAdminBusy(false);
    }
  };

  useEffect(() => {
    const normalizedRole = adminRole === 'customer' ? null : adminRole;
    const normalizedAssignment = normalizeAccessAssignment({
      role: normalizedRole,
      accessTier: adminAccessTier,
      grantSource: adminGrantSource,
    });
    if (
      normalizedAssignment.accessTier !== adminAccessTier
      || normalizedAssignment.grantSource !== adminGrantSource
    ) {
      setAdminAccessTier(normalizedAssignment.accessTier);
      setAdminGrantSource(normalizedAssignment.grantSource);
    }
  }, [adminAccessTier, adminGrantSource, adminRole]);

  useEffect(() => {
    if (userRoleProp !== undefined) return; // prop takes priority — skip Firestore lookup
    if (!user?.uid) { setUserRoleState(null); return; }
    getUserRole(user.uid).then(role => setUserRoleState(role)).catch(() => {});
  }, [user?.uid, userRoleProp]);

  useEffect(() => {
    if (showTeacherDashboard && !canOpenTeacherDashboard) {
      setShowTeacherDashboard(false);
      setShowPricingModal(true);
    }
  }, [canOpenTeacherDashboard, showTeacherDashboard]);

  useEffect(() => {
    if (user) return;
    try {
      setGuestDailyUsageCount(Number(localStorage.getItem(getGuestDailyUsageKey()) || 0));
    } catch {
      setGuestDailyUsageCount(0);
    }
  }, [user]);

  useEffect(() => {
    const refreshCompletionFlag = () => {
      const nextSave = loadGame({ key: saveKey, allowLegacy: Boolean(user?.uid) });
      setSavedGame(nextSave);
      setFirstSmartTrainingCompleted(Boolean(nextSave?.firstSmartTrainingCompleted));
    };
    refreshCompletionFlag();
    window.addEventListener(SMART_TRAINING_COMPLETED_EVENT, refreshCompletionFlag);
    window.addEventListener(LOCAL_SAVE_UPDATED_EVENT, refreshCompletionFlag);
    window.addEventListener('storage', refreshCompletionFlag);
    return () => {
      window.removeEventListener(SMART_TRAINING_COMPLETED_EVENT, refreshCompletionFlag);
      window.removeEventListener(LOCAL_SAVE_UPDATED_EVENT, refreshCompletionFlag);
      window.removeEventListener('storage', refreshCompletionFlag);
    };
  }, [saveKey, user?.uid]);

  useEffect(() => {
    setShowOnboarding(
      readScopedStorageItem(SEEN_INTRO_STORAGE_KEY, {
        key: saveKey,
        migrateLegacy: true,
        consumeLegacy: true,
      }) == null
    );
  }, [saveKey]);

  useEffect(() => {
    const refreshGuestUsage = () => {
      if (user) return;
      try {
        setGuestDailyUsageCount(Number(localStorage.getItem(getGuestDailyUsageKey()) || 0));
      } catch {
        setGuestDailyUsageCount(0);
      }
    };
    window.addEventListener('smart-training-usage-updated', refreshGuestUsage);
    return () => window.removeEventListener('smart-training-usage-updated', refreshGuestUsage);
  }, [user]);

  // ── Retention loop ──
  const streak = getStreak({ key: saveKey });
  const dailyProgress = getDailyProgress({ key: saveKey });
  // Menu action with auto-fullscreen (passes through arguments)
  const menuAction = (fn) => (...args) => { fn(...args); };
  const setStudyFreePracticeMode = typeof setStudyIsFreePractice === 'function'
    ? setStudyIsFreePractice
    : () => {};

  // ── Holistic session launchers ──────────────────────────────────────────

  // Launch a Study session, optionally filtered to a specific skill.
  // Returns false if no cards are available.
  // skillFilter = null  → full smart mix (selectStudyCardsMulti)
  // skillFilter = skill → focused session (selectFocusedSession)
  const launchStudy = (skillFilter = null) => {
    if (!effectiveSmartTrainingGate?.allowed) {
      openPricing();
      return false;
    }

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
      // Smart mix: grammar only appears in review-only sessions.
      const result = selectStudyCardsMulti(ALL_VOCAB, srsMap, SESSION_CAP, null, drillData);
      batches = result.newWordCount > 0
        ? (result.batches || [])
        : injectGrammarBatch(result.batches || [], studiedWords);
    }

    if (!batches || batches.length === 0) {
      // Keep the player on the menu instead of navigating into an empty session.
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
    setStudyFreePracticeMode(false);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();

    if (!firstSmartTrainingCompleted || Number.isFinite(effectiveSmartTrainingGate?.limit)) {
      writeScopedStorageItem(SMART_TRAINING_PENDING_KEY, '1', { key: saveKey, removeLegacy: true });
    }

    setGameState('study');
    return true;
  };

  // ── Free Practice: capped random drill for a specific skill ──────────
  // Tapping a radar vertex launches this. Does NOT count toward daily goal.
  const launchFreePractice = (skill) => {
    if (!effectiveAccessCapabilities.hasPaidAccess) {
      openPricing();
      return false;
    }

    const FREE_PRACTICE_CAP = 20;
    let batches;

    // Skills with custom drill families should use selectFocusedSession.
    if (skill === 'reading' || skill === 'production' || skill === 'phonetics' || skill === 'writing') {
      const drillData = {
        nounMW: NOUN_MW,
        mwDefs: MW_DEFS,
        antonymMap: ANTONYM_MAP,
        synonymMap: SYNONYM_MAP,
        vocabById: VOCAB_BY_ID,
        wordBreakdown: WORD_BREAKDOWN,
        exampleSentences: EXAMPLE_SENTENCES,
        radicalDefs: RADICAL_DEFS,
        getRadicalsForChar,
        phoneticsUnlocked: true,
        tonePairs: getTonePairs(VOCAB_BY_ID),
        soundConfusionPairs: getSoundConfusionPairs(VOCAB_BY_ID),
        sandhiUnlocked: true,
        sandhiPairs: getSandhiPairs(VOCAB_BY_ID),
        sandhiRules: getSandhiRules(VOCAB_BY_ID),
        collocationPairs: COLLOCATION_PAIRS,
        confusableMap: CONFUSABLE_MAP,
        familyDefs: FAMILY_DEFS,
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
    setStudyFreePracticeMode(true);
    studyAutoPlayRef.current = -1;
    studyCardStartRef.current = Date.now();
    setGameState('study');
    return true;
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

  const openPricing = () => {
    setBillingError(null);
    setShowPricingModal(true);
  };

  const handleCheckout = async ({ plan, interval }) => {
    if (!user) {
      setBillingError('Please sign in with Google before starting a subscription.');
      return;
    }
    setBillingBusy(true);
    setBillingError(null);
    try {
      const result = await onStartCheckout?.({ plan, interval });
      if (result?.url) {
        window.location.assign(result.url);
        return;
      }
      throw new Error('Missing checkout URL');
    } catch (error) {
      console.warn('Checkout failed:', error);
      setBillingError(error?.message || 'Unable to start checkout right now.');
    } finally {
      setBillingBusy(false);
    }
  };

  const handleManageSubscription = async () => {
    setBillingBusy(true);
    setBillingError(null);
    try {
      const result = await onOpenCustomerPortal?.();
      if (result?.url) {
        window.location.assign(result.url);
        return;
      }
      throw new Error('Missing customer portal URL');
    } catch (error) {
      console.warn('Customer portal failed:', error);
      setBillingError(error?.message || 'Unable to open billing portal right now.');
    } finally {
      setBillingBusy(false);
    }
  };

  const requestMarketingOptIn = async () => {
    setBillingError(null);
    try {
      await onRequestMarketingOptIn?.();
    } catch (error) {
      console.warn('Marketing opt-in failed:', error);
      setBillingError(error?.message || 'Unable to enable marketing emails right now.');
    }
  };

  const unsubscribeMarketing = async () => {
    setBillingError(null);
    try {
      await onUnsubscribeMarketing?.();
    } catch (error) {
      console.warn('Marketing unsubscribe failed:', error);
      setBillingError(error?.message || 'Unable to update email preferences right now.');
    }
  };

  // ── Dev unlock: long-press (3s) on version string ──────────────────────────
  const [devToast, setDevToast] = useState(null);
  const [showMobileDebugPanel, setShowMobileDebugPanel] = useState(false);
  const devTimerRef = useRef(null);

  const startDevPress = () => {
    devTimerRef.current = setTimeout(() => {
      devTimerRef.current = null;
      const isDevLoaded = localStorage.getItem('hanziSamurai_devMode') === '1';
      if (isDevLoaded) {
        // Local-only: this drops the seeded DEV blob, never the account's cloud
        // save (the owner runs this on a real signed-in account).
        clearSave({ deleteCloud: false });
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

  // ── Full-screen institutional routes ──
  const devUser = user?.email === 'alvaro.mieres@gmail.com';
  const debugControls = showDebugMenu ? (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '10px', color: 'rgba(200,160,80,0.78)', letterSpacing: '0.08em', fontWeight: 700 }}>DEBUG ROLE:</span>
        {['teacher', 'student', null].map(role => (
          <button key={String(role)}
            onClick={() => {
              onRoleChange?.(role);
            }}
            style={{
              fontSize: '11px', padding: '4px 9px', borderRadius: 6, cursor: 'pointer',
              background: userRole === role ? 'rgba(200,160,80,0.25)' : 'rgba(100,70,30,0.18)',
              border: `1px solid ${userRole === role ? 'rgba(220,180,80,0.65)' : 'rgba(160,120,60,0.40)'}`,
              color: userRole === role ? 'rgba(248,200,80,1.0)' : 'rgba(255,255,255,0.75)',
              fontWeight: 700,
              lineHeight: 1.1,
            }}
          >{role === null ? 'Customer' : role.charAt(0).toUpperCase() + role.slice(1)}</button>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '10px', color: 'rgba(200,160,80,0.78)', letterSpacing: '0.08em', fontWeight: 700 }}>DEBUG ACCESS:</span>
        {[
          {
            label: 'Free',
            active: effectiveAccessProfile?.accessTier === ACCESS_TIERS.FREE || !effectiveAccessProfile?.accessTier,
            extra: {
              accessTier: ACCESS_TIERS.FREE,
              grantSource: ACCESS_GRANT_SOURCES.FREE,
              accessPlan: ACCESS_PLANS.FREE,
              accessStatus: ACCESS_STATUSES.FREE,
              subscriptionId: null,
              billingCustomerId: null,
            },
          },
          {
            label: 'Gift',
            active: effectiveAccessProfile?.grantSource === ACCESS_GRANT_SOURCES.GIFT && effectiveAccessProfile?.accessTier === ACCESS_TIERS.INDIVIDUAL && effectiveAccessProfile?.accessStatus === ACCESS_STATUSES.ACTIVE,
            extra: {
              accessTier: ACCESS_TIERS.INDIVIDUAL,
              grantSource: ACCESS_GRANT_SOURCES.GIFT,
              accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
              accessStatus: ACCESS_STATUSES.ACTIVE,
              subscriptionId: null,
              billingCustomerId: null,
            },
          },
          {
            label: 'Paid',
            active: effectiveAccessProfile?.grantSource !== ACCESS_GRANT_SOURCES.GIFT && effectiveAccessProfile?.accessTier === ACCESS_TIERS.INDIVIDUAL && effectiveAccessProfile?.accessStatus === ACCESS_STATUSES.ACTIVE,
            extra: {
              accessTier: ACCESS_TIERS.INDIVIDUAL,
              grantSource: ACCESS_GRANT_SOURCES.DEBUG,
              accessPlan: ACCESS_PLANS.PRO_INDIVIDUAL,
              accessStatus: ACCESS_STATUSES.ACTIVE,
              subscriptionId: 'debug_paid',
              billingCustomerId: 'debug_paid',
            },
          },
        ].map(({ label, active, extra }) => (
          <button key={label}
            onClick={() => {
              const nextPlan = extra.accessTier === ACCESS_TIERS.FREE
                ? ACCESS_PLANS.FREE
                : extra.grantSource === ACCESS_GRANT_SOURCES.GIFT
                  ? ACCESS_PLANS.GIFT
                  : extra.accessTier === ACCESS_TIERS.TEACHER
                    ? ACCESS_PLANS.PRO_TEACHER
                    : ACCESS_PLANS.PRO_INDIVIDUAL;
              setLocalDebugAccessPlan(nextPlan);
              try {
                if (nextPlan) localStorage.setItem(LOCAL_DEBUG_ACCESS_KEY, nextPlan);
                else localStorage.removeItem(LOCAL_DEBUG_ACCESS_KEY);
              } catch (_) {}
            }}
            style={{
              fontSize: '11px', padding: '4px 9px', borderRadius: 6, cursor: 'pointer',
              background: active ? 'rgba(200,160,80,0.25)' : 'rgba(100,70,30,0.18)',
              border: `1px solid ${active ? 'rgba(220,180,80,0.65)' : 'rgba(160,120,60,0.40)'}`,
              color: active ? 'rgba(248,200,80,1.0)' : 'rgba(255,255,255,0.75)',
              fontWeight: 700,
              lineHeight: 1.1,
            }}
          >{label}</button>
        ))}
      </div>
    </>
  ) : null;

  useEffect(() => {
    if (!isMobile || !showDebugMenu) setShowMobileDebugPanel(false);
  }, [isMobile, showDebugMenu]);

  if (showOnboarding) {
    return (
      <OnboardingFlow
        srsMap={srsMap}
        uiLanguage={uiLanguage}
        onComplete={() => {
          setShowOnboarding(false);
          writeScopedStorageItem(SEEN_INTRO_STORAGE_KEY, '1', { key: saveKey, removeLegacy: true });
          writeScopedStorageItem(ONBOARDED_STORAGE_KEY, 'true', { key: saveKey, removeLegacy: true });
        }}
      />
    );
  }

  // Student with no class → StudentPortal (first-time enrollment)
  if (userRole === 'student' && !classId) {
    return (
      <StudentPortal
        user={user}
        onEnrolled={(id) => { onClassIdSet?.(id); }}
        devUser={devUser}
        userRole={userRole}
        onRoleChange={onRoleChange}
        uiLanguage={uiLanguage}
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
        uiLanguage={uiLanguage}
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
        uiLanguage={uiLanguage}
        previewMode={!canOpenTeacherDashboard}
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

      {/* Top-right — burger on mobile, full row on desktop */}
      <div className="absolute z-20" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', right: 'calc(12px + env(safe-area-inset-right, 0px))' }}>
        {/* Desktop: full row of buttons (hidden on mobile) */}
        <div className="hidden md:flex flex-row items-center gap-2">
          <button onClick={() => setShowSettings(true)} className="w-11 h-11 flex items-center justify-center rounded-lg" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }} title={tt('Settings')}><Settings2 size={16} color="white" strokeWidth={1.75} /></button>
          <button onClick={(e) => { e.stopPropagation(); setFeedbackSource('menu'); setFeedbackCardCtx(null); setShowFeedback(true); setFeedbackText(''); setFeedbackSent(false); }} className="w-11 h-11 flex items-center justify-center rounded-lg" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0, fontSize: '15px', lineHeight: 1 }} title={tt('Send Feedback')}>💬</button>
          <button onClick={() => setGameState('stats')} className="w-11 h-11 flex items-center justify-center rounded-lg" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }} title={tt('Record')}><BarChart2 size={16} color="white" strokeWidth={1.75} /></button>
          <button onClick={() => setHowToPlayStep(0)} className="w-11 h-11 flex items-center justify-center rounded-lg" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.15)', padding: 0, fontSize: '16px', lineHeight: 1, color: 'white', fontWeight: 700 }} title={tt('Guide')}>?</button>
        </div>

        {/* Mobile: burger icon */}
        <div className="md:hidden relative">
          <button
            onClick={() => setBurgerOpen(o => !o)}
            className="w-9 h-9 flex items-center justify-center rounded-lg"
            style={{ background: 'rgba(0,0,0,0.30)', border: '1px solid rgba(255,255,255,0.15)', padding: 0 }}
          >
            {burgerOpen ? <X size={18} color="white" strokeWidth={1.75} /> : <Menu size={18} color="white" strokeWidth={1.75} />}
          </button>

          {/* Dropdown */}
          {burgerOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setBurgerOpen(false)} />
              <div className="absolute right-0 mt-1 z-20 rounded-xl overflow-hidden" style={{ background: 'rgba(20,12,6,0.95)', border: '1px solid rgba(200,160,80,0.25)', backdropFilter: 'blur(12px)', minWidth: 170 }}>
                {[
                  { label: tt('Settings'), icon: <Settings2 size={14} color="rgba(245,220,160,0.9)" strokeWidth={1.75} />, action: () => setShowSettings(true) },
                  { label: tt('Your Record'), icon: <BarChart2 size={14} color="rgba(245,220,160,0.9)" strokeWidth={1.75} />, action: () => setGameState('stats') },
                  { label: tt('Send Feedback'), icon: <span style={{ fontSize: 13 }}>💬</span>, action: () => { setFeedbackSource('menu'); setFeedbackCardCtx(null); setShowFeedback(true); setFeedbackText(''); setFeedbackSent(false); } },
                  { label: tt('Guide'), icon: <span style={{ fontSize: 13, color: 'rgba(245,220,160,0.9)', fontWeight: 700 }}>?</span>, action: () => setHowToPlayStep(0) },
                ].map(({ label, icon, action }) => (
                  <button
                    key={label}
                    onClick={() => { setBurgerOpen(false); action(); }}
                    className="w-full flex items-center gap-3 text-left transition-colors"
                    style={{ padding: '11px 16px', background: 'transparent', border: 'none', color: 'rgba(245,220,160,0.92)', fontFamily: "'Cinzel', serif", fontSize: 13, letterSpacing: '0.04em', cursor: 'pointer' }}
                    onPointerEnter={e => { e.currentTarget.style.background = 'rgba(200,160,80,0.1)'; }}
                    onPointerLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                  >
                    <span style={{ width: 20, display: 'flex', justifyContent: 'center' }}>{icon}</span>
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* User indicator — top left */}
          {user ? (
        <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
          {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
          <span className="text-[10px]" style={{ color: '#8a7560' }}>{user.displayName?.split(' ')[0]}</span>
          <span
            className="text-[10px]"
            style={{
              color: effectiveAccessCapabilities.hasPaidAccess ? '#f7dfa6' : '#d0b993',
              padding: '2px 8px',
              borderRadius: 999,
              border: '1px solid rgba(212,168,82,0.24)',
              background: 'rgba(0,0,0,0.18)',
            }}
          >
            {effectiveAccessLabel}
          </span>
          <button onClick={openPricing} className="text-[10px] hover:opacity-80" style={{ color: '#c8a050', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>{tt('See Plans')}</button>
          <button onClick={() => { signOutUser(); setIsGuest(false); }} className="text-[10px] hover:opacity-80" style={{ color: '#6a5540', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>{tt('Sign out')}</button>
        </div>
      ) : isGuest ? (
        <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
          <span className="text-[10px]" style={{ color: '#6a5540' }}>{tt('Guest')}</span>
          <span className="text-[10px]" style={{ color: '#d0b993', padding: '2px 8px', borderRadius: 999, border: '1px solid rgba(212,168,82,0.24)', background: 'rgba(0,0,0,0.18)' }}>Free</span>
          <button onClick={openPricing} className="text-[10px] hover:opacity-80" style={{ color: '#c8a050', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>{tt('See Plans')}</button>
          <button onClick={() => handleSignIn(() => setIsGuest(false))} className="text-[10px] hover:opacity-80" style={{ color: '#c8a050', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>{tt('Sign in')}</button>
          {signInError && <span className="text-[9px]" style={{ color: '#f87171' }}>{signInError}</span>}
        </div>
      ) : null}

      {/* ====== MAIN CONTENT — Skill Radar Home ====== */}
      <div className="relative z-10 flex flex-col items-center w-full">
        <SkillRadarHome
          srsMap={srsMap}
          studiedWords={studiedWords}
          fontReady={fontReady}
          streak={streak}
          dailyProgress={dailyProgress}
          accessCapabilities={effectiveAccessCapabilities}
          firstSmartTrainingCompleted={firstSmartTrainingCompleted}
          onSmartTrain={menuAction(() => {
            if (!effectiveSmartTrainingGate?.allowed) {
              return;
            }
            launchStudy(null);
          })}
          onSkillTrain={menuAction((skillName) => {
            if (!effectiveAccessCapabilities.hasPaidAccess) {
              openPricing();
              return;
            }
            if (!launchFreePractice(skillName)) launchStudy(null);
          })}
          noWords={studiedWords < 1}
          onBrowseVocab={menuAction(() => setGameState('vocabulary'))}
          onOpenPricing={openPricing}
          onSupportDeveloper={() => setShowExternalLinkConfirm(true)}
          goalMinutes={dailyGoalMinutes}
          userRole={userRole}
          onTeacherDashboard={() => {
            setShowTeacherDashboard(true);
          }}
          onJoinClass={() => setShowStudentPortal(true)}
          devUser={user?.email === 'alvaro.mieres@gmail.com'}
          uiLanguage={uiLanguage}
        />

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
              <p className="text-stone-400 text-xs mb-4">You&apos;ll be taken to an external site (ko-fi.com). Your study progress is saved automatically.</p>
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
          {(INSTITUTIONAL_ENABLED || user?.email === 'alvaro.mieres@gmail.com') && effectiveAccessCapabilities.showSecondaryTeacherDashboard && (
            <button
              onClick={() => {
                if (!canOpenTeacherDashboard) {
                  openPricing();
                  return;
                }
                setShowTeacherDashboard(true);
              }}
              style={{
                background: 'none', border: 'none',
                color: canOpenTeacherDashboard ? 'rgba(200,160,80,0.5)' : 'rgba(160,130,90,0.5)', fontFamily: "'Cinzel', serif",
                fontSize: '11px', letterSpacing: '0.08em', cursor: 'pointer', padding: '2px 0',
                transition: 'color 0.15s',
              }}
              onPointerEnter={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.8)'; }}
              onPointerLeave={e => { e.currentTarget.style.color = 'rgba(200,160,80,0.5)'; }}
            >{canOpenTeacherDashboard ? tt('Teacher Dashboard') : 'Teacher Dashboard · Locked'}</button>
          )}

          <p
            style={{ fontSize: '8px', color: 'rgba(180,145,80,0.65)', letterSpacing: '0.1em', margin: 0, userSelect: 'none', WebkitUserSelect: 'none' }}
            onMouseDown={startDevPress} onMouseUp={cancelDevPress} onMouseLeave={cancelDevPress}
            onTouchStart={startDevPress} onTouchEnd={cancelDevPress} onTouchCancel={cancelDevPress}
          >Accidental Learning • v0.7.2 • {BUILD_HASH}</p>

          {showDebugMenu && isMobile && (
            <button
              onClick={() => setShowMobileDebugPanel(prev => !prev)}
              style={{
                fontSize: '10px',
                padding: '4px 10px',
                borderRadius: 999,
                cursor: 'pointer',
                background: showMobileDebugPanel ? 'rgba(200,160,80,0.22)' : 'rgba(100,70,30,0.18)',
                border: `1px solid ${showMobileDebugPanel ? 'rgba(220,180,80,0.65)' : 'rgba(160,120,60,0.40)'}`,
                color: showMobileDebugPanel ? 'rgba(248,200,80,1)' : 'rgba(255,255,255,0.72)',
                fontWeight: 700,
                letterSpacing: '0.08em',
                lineHeight: 1.1,
              }}
            >
              DEBUG
            </button>
          )}

          {showDebugMenu && !isMobile && (
            <div style={{ marginTop: 4, paddingTop: 8, borderTop: '1px solid rgba(140,100,45,0.28)', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {debugControls}
            </div>
          )}
        </div>
      </div>

      {showDebugMenu && isMobile && showMobileDebugPanel && (
        <div
          className="fixed inset-x-3 z-20"
          style={{
            bottom: 'calc(48px + env(safe-area-inset-bottom, 0px))',
            background: 'rgba(18,11,6,0.96)',
            border: '1px solid rgba(160,120,60,0.38)',
            borderRadius: 16,
            padding: '12px 12px 10px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.45)',
            backdropFilter: 'blur(10px)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span style={{ fontSize: '11px', color: 'rgba(200,160,80,0.78)', letterSpacing: '0.12em', fontWeight: 700 }}>DEBUG</span>
            <button
              onClick={() => setShowMobileDebugPanel(false)}
              style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.72)', fontSize: '14px', cursor: 'pointer', lineHeight: 1 }}
            >
              ✕
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            {debugControls}
          </div>
        </div>
      )}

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
          fontFamily: DISPLAY_FONT, color: '#f1cf7a',
          fontSize: 'clamp(22px, 5vw, 30px)', fontWeight: 700, margin: '0 0 12px',
        };
        const bodyStyle = {
          fontSize: 'clamp(15px, 3.5vw, 18px)', color: BODY, fontFamily: UI_FONT,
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
                  <h2 style={headStyle}>{tt("You're going to remember this.")}</h2>
                  <p style={bodyStyle}>
                    {tt('Not just recognise it in a lesson.')}<br />
                    {tt('Actually remember it — tomorrow, next week, next month.')}
                  </p>
                  <p style={{ ...bodyStyle, color: MUTED, marginTop: 16, fontSize: 'clamp(13px, 3vw, 15px)' }}>
                    {tt('汉字侠 builds memory that lasts.')}
                  </p>
                </>
              )}

              {step === 1 && (
                <>
                  <h2 style={{ ...headStyle, marginBottom: 12 }}>{tt('A map of your memory.')}</h2>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, width: '100%', maxWidth: 340, marginBottom: 16 }}>
                    {[
                      { label: tt('Recall'),      color: '#d4a030', hanzi: '记' },
                      { label: tt('Read'),        color: '#34d399', hanzi: '读' },
                      { label: tt('Listen'),      color: '#38bdf8', hanzi: '听' },
                      { label: tt('Use'),         color: '#f87171', hanzi: '用' },
                      { label: tt('Pronounce'),   color: '#a78bfa', hanzi: '发' },
                      { label: tt('Write'),       color: '#fb923c', hanzi: '写' },
                    ].map(s => (
                      <div key={s.label} style={{
                        display: 'flex', flexDirection: 'column', alignItems: 'center',
                        gap: 3, padding: '6px 4px',
                        borderRadius: 8,
                        background: `${s.color}0e`,
                        border: `1px solid ${s.color}30`,
                      }}>
                        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 18, color: s.color }}>{s.hanzi}</span>
                        <span style={{ fontSize: 10, color: s.color, fontWeight: 700, fontFamily: UI_FONT }}>{s.label}</span>
                      </div>
                    ))}
                  </div>
                  <p style={bodyStyle}>
                    {tt('Your brain stores a word in 6 different ways. Most apps only train one or two.')}
                  </p>
                  <p style={{ ...bodyStyle, color: MUTED, marginTop: 10, fontSize: 'clamp(13px, 3vw, 15px)' }}>
                    {tt("The radar shows where you're weak — and puts those words first.")}
                  </p>
                </>
              )}

              {step === 2 && (
                <>
                  <h2 style={headStyle}>{tt('Not a phrasebook.')}<br />{tt('Not flashcards.')}</h2>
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
                      { label: tt('Recall'),      color: '#d4a030', angle: 270 },
                      { label: tt('Read'),        color: '#34d399', angle: 330 },
                      { label: tt('Listen'),      color: '#38bdf8', angle: 30  },
                      { label: tt('Use'),         color: '#f87171', angle: 90  },
                      { label: tt('Pronounce'),   color: '#a78bfa', angle: 150 },
                      { label: tt('Write'),       color: '#fb923c', angle: 210 },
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
                          <span style={{ fontSize: 11, color: s.color, fontFamily: UI_FONT, fontWeight: 700 }}>{s.label.slice(0, 2)}</span>
                        </div>
                      );
                    })}
                  </div>
                  <p style={bodyStyle}>
                    {tt('Most apps test you the same way, once. We track 6 dimensions of memory for every word — and surface the right one at the right moment.')}
                  </p>
                  <p style={{ ...bodyStyle, color: MUTED, marginTop: 10, fontSize: 'clamp(13px, 3vw, 15px)' }}>
                    {tt('Your brain builds real connections, not rote answers.')}
                  </p>
                </>
              )}

              {step === 3 && (
                <>
                  <h2 style={headStyle}>{tt('Native voices.')}<br />{tt('Real strokes.')}<br />{tt('Actual context.')}</h2>
                  <div style={{ display: 'flex', gap: 10, width: '100%', maxWidth: 320 }}>
                    {[
                      { icon: '🔊', label: tt('Native audio'),  desc: tt('Studio-quality Mandarin for every word') },
                      { icon: '筆', label: tt('Stroke order'),  desc: tt('Animated stroke sequences, no shortcuts'), hanzi: true },
                      { icon: '句', label: tt('Sentences'),     desc: tt('Real example sentences in full context'), hanzi: true },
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
                        <span style={{ fontSize: 11, color: '#c8a050', fontWeight: 700, fontFamily: UI_FONT }}>{f.label}</span>
                        <span style={{ fontSize: 12, color: MUTED, lineHeight: 1.45, textAlign: 'center', fontFamily: UI_FONT }}>{f.desc}</span>
                      </div>
                    ))}
                  </div>
                  <p style={{ ...bodyStyle, marginTop: 4 }}>
                    {tt('Nothing is generated or approximate — these are the words that matter, built properly.')}
                  </p>
                </>
              )}

              {step === 4 && (
                <>
                  <h2 style={headStyle}>{tt('Progress you can feel')}<br />{tt('in one session.')}</h2>
                  <p style={bodyStyle}>
                    {tt('Sessions are short by design. Each one ends with a moment — a word that clicked, a tone that finally made sense.')}
                  </p>
                  <p style={{ ...bodyStyle, color: MUTED, marginTop: 10, fontSize: 'clamp(13px, 3vw, 15px)' }}>
                    {tt("The app remembers everything so you don't have to start over.")}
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
                        fontFamily: DISPLAY_FONT,
                        boxShadow: '0 0 28px rgba(200,160,80,0.15)',
                      }}
                    >
                      {tt('Start now →')}
                    </button>
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); setHowToPlayStep(null); }}
                      style={{
                        background: 'rgba(200,160,80,0.12)', border: '1px solid rgba(200,160,80,0.35)',
                        borderRadius: 14, color: '#e8c868', fontSize: 'clamp(14px, 3.5vw, 18px)',
                        padding: 'clamp(12px, 2.5vw, 16px) clamp(24px, 5vw, 40px)',
                        cursor: 'pointer', letterSpacing: '0.04em', fontFamily: DISPLAY_FONT,
                      }}
                    >
                      {tt('Start now →')}
                    </button>
                  )}
                </>
              )}

              {step === 5 && (
                <>
                  <h2 style={headStyle}>{tt('Your first 5 minutes.')}</h2>
                  <div style={{
                    width: '100%', maxWidth: 300,
                    background: 'rgba(200,160,80,0.06)', border: '1px solid rgba(200,160,80,0.2)',
                    borderRadius: 14, padding: '14px 16px', marginBottom: 16,
                    display: 'flex', flexDirection: 'column', gap: 10,
                  }}>
                    {[
                      tt('15 words introduced'),
                      tt('Instant first drill session'),
                      tt('Your radar starts filling in'),
                    ].map((line, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#c8a050', flexShrink: 0 }} />
                        <span style={{ fontSize: 'clamp(14px, 3.5vw, 16px)', color: BODY, fontFamily: UI_FONT, fontWeight: 500 }}>{line}</span>
                      </div>
                    ))}
                  </div>
                  <p style={{ ...bodyStyle, marginBottom: 16 }}>
                    {tt('Tap Smart Train and go — the app guides you from there.')}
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
                        fontFamily: DISPLAY_FONT,
                        boxShadow: '0 0 28px rgba(200,160,80,0.15)',
                      }}
                    >
                      {tt('Start Training →')}
                    </button>
                  ) : (
                    <button
                      onClick={(e) => { e.stopPropagation(); setHowToPlayStep(null); }}
                      style={{
                        background: 'rgba(200,160,80,0.12)', border: '1px solid rgba(200,160,80,0.35)',
                        borderRadius: 14, color: '#e8c868', fontSize: 'clamp(14px, 3.5vw, 18px)',
                        padding: 'clamp(12px, 2.5vw, 16px) clamp(24px, 5vw, 40px)',
                        cursor: 'pointer', letterSpacing: '0.04em', fontFamily: DISPLAY_FONT,
                      }}
                    >
                      {tt('Got it →')}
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
                    <button onClick={() => setHowToPlayStep(step - 1)} className="text-xs px-4 py-2 rounded-lg" style={{ background: '#2a1a12', color: MUTED, border: '1px solid #3a2a1a', fontFamily: UI_FONT, fontWeight: 600 }}>
                      {uiLanguage === 'spanish' ? '← Volver' : '← Back'}
                    </button>
                  )}
                  <button onClick={() => setHowToPlayStep(step + 1)} className="text-xs font-bold px-6 py-2 rounded-lg" style={{ background: '#c8a050', color: '#1a1208', fontFamily: UI_FONT }}>
                    {step <= 1 ? tt('Show me how →') : tt('Next →')}
                  </button>
                </div>
              )}
              {(step === 4 || step === TOTAL - 1) && (
                <button onClick={() => setHowToPlayStep(null)} className="text-[10px]" style={{ color: SOFT, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontFamily: UI_FONT, fontSize: '11px' }}>
                  {tt('Skip for now')}
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Settings modal */}
      {showSettings && (
        <div className="absolute inset-0 flex items-center justify-center z-50" style={{ background: 'rgba(20,12,8,0.75)', backdropFilter: 'blur(4px)' }} onClick={() => setShowSettings(false)}>
          <div className="rounded-xl p-4 lg:p-5 w-[22rem] lg:w-[28rem] max-w-[92vw] max-h-[88dvh] overflow-y-auto" style={{ background: 'linear-gradient(160deg, #2a1c14 0%, #1e140e 100%)', border: '1px solid #4a3a2a', boxShadow: '0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(200,160,80,0.08)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4 mb-3">
              <div>
                <h3 className="mt-0 mb-0" style={settingsHeadingStyle}>{tt('Settings')}</h3>
                <p className="mt-1" style={settingsBodyStyle}>{tt('Tune your study session, app behavior, and account controls.')}</p>
              </div>
              <button onClick={() => setShowSettings(false)} className="text-sm lg:text-base" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>✕</button>
            </div>

            {/* Volume — separate Music and Sound controls */}
            <div className="mb-3 lg:mb-4 space-y-2 lg:space-y-2.5">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <label style={settingsSectionTitleStyle}>{tt('Audio')}</label>
                  <SettingsInfoButton content={settingsInfo.audio} label={tt('Audio')} />
                </div>
                <button
                  onClick={() => { AudioSystem.init(); setMusicMuted(m => !m); }}
                  className="text-sm lg:text-base" style={{ background: 'none', border: 'none', padding: 0, lineHeight: 1 }}
                >{musicMuted ? '🔇' : '🔊'}</button>
              </div>
              <div className="flex items-center gap-2 lg:gap-3">
                <div className="w-16 lg:w-20 shrink-0 flex items-center gap-1.5">
                  <span style={settingsLabelStyle}>{tt('Music')}</span>
                  <SettingsInfoButton content={settingsInfo.music} label={tt('Music')} />
                </div>
                <input
                  type="range" min="0" max="100" value={Math.round(musicVolume * 100)}
                  onChange={e => { AudioSystem.init(); setMusicVolume(e.target.value / 100); }}
                  className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                />
                <span className="w-7 lg:w-9 text-right tabular-nums" style={settingsMetaStyle}>{Math.round(musicVolume * 100)}%</span>
              </div>
              <div className="flex items-center gap-2 lg:gap-3">
                <div className="w-16 lg:w-20 shrink-0 flex items-center gap-1.5">
                  <span style={settingsLabelStyle}>{tt('Sound Effects')}</span>
                  <SettingsInfoButton content={settingsInfo.soundEffects} label={tt('Sound Effects')} />
                </div>
                <input
                  type="range" min="0" max="100" value={Math.round(sfxVolume * 100)}
                  onChange={e => { AudioSystem.init(); setSfxVolume(e.target.value / 100); }}
                  className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                />
                <span className="w-7 lg:w-9 text-right tabular-nums" style={settingsMetaStyle}>{Math.round(sfxVolume * 100)}%</span>
              </div>
              <div className="flex items-center gap-2 lg:gap-3">
                <div className="w-16 lg:w-20 shrink-0 flex items-center gap-1.5">
                  <span style={settingsLabelStyle}>{tt('Voice')}</span>
                  <SettingsInfoButton content={settingsInfo.voice} label={tt('Voice')} />
                </div>
                <input
                  type="range" min="0" max="100" value={Math.round(voiceVolume * 100)}
                  onChange={e => setVoiceVolume(e.target.value / 100)}
                  className="flex-1 h-1.5 lg:h-2 cursor-pointer" style={{ accentColor: '#c8a050' }}
                />
                <span className="w-7 lg:w-9 text-right tabular-nums" style={settingsMetaStyle}>{Math.round(voiceVolume * 100)}%</span>
              </div>
            </div>

            {/* Toggles */}
            <div className="space-y-2 lg:space-y-2.5">
              {/* Fullscreen */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span style={settingsLabelStyle}>{tt('Fullscreen')}</span>
                  <SettingsInfoButton content={settingsInfo.fullscreen} label={tt('Fullscreen')} />
                </div>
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

            {/* Daily Goal */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <div className="flex items-center gap-2 mb-2">
                <label style={settingsLabelStyle}>{tt('Daily Goal')}</label>
                <SettingsInfoButton content={settingsInfo.dailyGoal} label={tt('Daily Goal')} />
              </div>
              <div className="flex items-center gap-1.5">
                {[5, 10, 15, 20].map(mins => (
                  <button
                    key={mins}
                    onClick={() => setDailyGoalMinutes(mins)}
                    className="flex-1 py-2 rounded text-xs font-bold transition-all"
                    style={{
                      background: dailyGoalMinutes === mins ? '#2d4a5a' : '#1a120c',
                      color: dailyGoalMinutes === mins ? '#e0f0ff' : '#b8a486',
                      border: `1px solid ${dailyGoalMinutes === mins ? '#4a7a8a' : '#2a1a12'}`,
                      padding: 0,
                    }}
                  >{mins}m</button>
                ))}
              </div>
            </div>

            {/* App Language */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <div className="flex items-center gap-2 mb-2">
                <label style={settingsLabelStyle}>{tt('App Language')}</label>
                <SettingsInfoButton content={settingsInfo.appLanguage} label={tt('App Language')} />
              </div>
              <div className="flex items-center gap-1.5">
                {UI_LANGUAGE_OPTIONS.map(({ code, label }) => (
                  <button
                    key={code}
                    onClick={() => setUiLanguage(code)}
                    className="flex-1 py-2 rounded text-xs font-bold transition-all"
                    style={{
                      background: uiLanguage === code ? '#2d4a5a' : '#1a120c',
                      color: uiLanguage === code ? '#e0f0ff' : '#b8a486',
                      border: `1px solid ${uiLanguage === code ? '#4a7a8a' : '#2a1a12'}`,
                      padding: '6px 0',
                    }}
                  >{tt(label)}</button>
                ))}
              </div>
            </div>

            {canEditCopy && (
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <div className="flex items-center gap-2 mb-2">
                  <label style={settingsSectionTitleStyle}>{tt('Internal Tools')}</label>
                  <SettingsInfoButton content={settingsInfo.internal} label={tt('Internal Tools')} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    onClick={() => setShowTranslationEditor(true)}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-all"
                    style={{ background: '#17100b', color: '#f0e6d3', border: '1px solid rgba(212,196,160,0.14)' }}
                  >
                    <span>{tt('Text Editor')}</span>
                    <span style={{ color: 'rgba(212,196,160,0.45)', fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase' }}>{tt('Local only')}</span>
                  </button>
                  <button
                    onClick={() => {
                      resetAccessAdmin();
                      setShowAccessAdmin(true);
                    }}
                    disabled={!user}
                    className="w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-semibold transition-all"
                    style={{
                      background: '#17100b',
                      color: user ? '#f0e6d3' : '#6a5a42',
                      border: '1px solid rgba(212,196,160,0.14)',
                      cursor: user ? 'pointer' : 'default',
                    }}
                  >
                    <span>License Admin</span>
                    <span style={{ color: 'rgba(212,196,160,0.45)', fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase' }}>{user ? 'Server write' : 'Sign in'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* HSK Vocabulary Levels — cumulative: selecting N enables 1..N */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <div className="flex items-center gap-2 mb-2">
                <label style={settingsLabelStyle}>{tt('Target Level')}</label>
                <SettingsInfoButton content={settingsInfo.targetLevel} label={tt('Target Level')} />
              </div>
              <div className="flex flex-col gap-2">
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
                      title={`${settingsInfo.targetLevel} ${tt(level === 1 ? 'HSK 1 vocabulary only' : level === 2 ? 'HSK 1 and 2 vocabulary' : 'HSK 1, 2, and 3 vocabulary')}.`}
                      className="w-full rounded-xl px-3 py-2.5 transition-all text-left"
                      style={{
                        background: isOn ? 'linear-gradient(180deg, rgba(31,47,40,0.9) 0%, rgba(20,28,24,0.95) 100%)' : '#17100b',
                        color: '#f0e6d3',
                        border: `1px solid ${isTarget ? '#f0e6d0' : isOn ? 'rgba(124,174,141,0.38)' : 'rgba(212,196,160,0.10)'}`,
                        boxShadow: isTarget ? '0 0 0 1px rgba(240,230,208,0.14)' : 'none',
                      }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="flex items-center justify-center w-5 h-5 rounded-md text-[12px] font-bold"
                            style={{
                              background: isOn ? '#7cae8d' : 'transparent',
                              color: isOn ? '#102017' : 'transparent',
                              border: `1px solid ${isOn ? '#9fd1af' : 'rgba(212,196,160,0.22)'}`,
                            }}
                          >
                            {isOn ? '✓' : ' '}
                          </span>
                          <span>
                            <span className="block" style={{ ...settingsLabelStyle, color: '#f0e6d3' }}>HSK {level}</span>
                            <span className="block mt-0.5" style={settingsMetaStyle}>
                              {tt(level === 1 ? 'HSK 1 vocabulary only' : level === 2 ? 'HSK 1 and 2 vocabulary' : 'HSK 1, 2, and 3 vocabulary')}
                            </span>
                          </span>
                        </div>
                        <span className="text-right" style={{ ...settingsMetaStyle, color: isTarget ? '#f0e6d0' : isOn ? '#b8d2bf' : '#7f6b50' }}>
                          {tt(isAuto ? 'Auto' : isTarget ? 'Current limit' : isOn ? 'Included' : 'Off')}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
              {hskLevels && (
                <button
                  onClick={() => { setHskLevels(null); saveGame(srsMap, undefined, null); }}
                  className="w-full text-center mt-2"
                  style={{ ...settingsMetaStyle, color: '#bda98a', padding: '2px 0', background: 'none', border: 'none' }}
                >
                  Reset to auto-progression
                </button>
              )}
              {!hskLevels && (
                <p className="text-center mt-2" style={settingsMetaStyle}>
                  All HSK levels enabled
                </p>
              )}
            </div>

            {/* Account */}
            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <div className="flex items-center gap-2 mb-2">
                <label style={settingsSectionTitleStyle}>{tt('Subscription')}</label>
                <SettingsInfoButton content={settingsInfo.subscription} label={tt('Subscription')} />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="flex items-center justify-between">
                  <div>
                    <div style={settingsLabelStyle}>{effectiveAccessLabel || tt('Free')}</div>
                    {!effectiveAccessCapabilities.hasPaidAccess && (
                      <div className="mt-1" style={settingsMetaStyle}>
                        {tt('Free includes 1 Smart Training session per day. Radar free practice stays locked.')}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={openPricing}
                    className="text-[10px] lg:text-xs"
                    style={{ color: '#c8a050', padding: 0, background: 'none', border: 'none' }}
                  >
                    {tt('Upgrade')}
                  </button>
                </div>
                {user && (
                  <button
                    onClick={handleManageSubscription}
                    disabled={billingBusy}
                    className="w-full rounded-lg px-3 py-2 text-xs font-semibold transition-all"
                    style={{
                      background: '#17100b',
                      color: billingBusy ? '#7a6a52' : '#f0e6d3',
                      border: '1px solid rgba(212,196,160,0.14)',
                      cursor: billingBusy ? 'default' : 'pointer',
                    }}
                  >
                    {billingBusy ? 'Opening…' : 'Manage billing'}
                  </button>
                )}
                {billingError && (
                  <p className="text-[10px]" style={{ color: '#f87171', margin: 0 }}>{billingError}</p>
                )}
              </div>
            </div>

            <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
              <div className="flex items-center gap-2 mb-2">
                <label style={settingsSectionTitleStyle}>{tt('Account')}</label>
                <SettingsInfoButton content={settingsInfo.account} label={tt('Account')} />
              </div>
              {user ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
                    <span className="text-xs" style={{ color: '#d4c4a0' }}>{user.displayName?.split(' ')[0]}</span>
                  </div>
                  <button onClick={() => { signOutUser(); setIsGuest(false); }} className="text-[10px]" style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}>{tt('Sign out')}</button>
                </div>
              ) : isGuest ? (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs" style={{ color: '#7a6a52' }}>{tt('Guest')}</span>
                    <button onClick={() => handleSignIn(() => { setShowSettings(false); setIsGuest(false); })} className="text-[10px]" style={{ color: '#c8a050', padding: 0, background: 'none', border: 'none' }}>{tt('Sign in with Google')}</button>
                  </div>
                  {signInError && <p className="text-[9px]" style={{ color: '#f87171', margin: 0 }}>{signInError}</p>}
                </div>
              ) : (
                <span className="text-xs" style={{ color: '#6a5a42' }}>Not signed in</span>
              )}
            </div>

            {/* New Game — opens a centered modal popup */}
            {savedGame && (
              <div className="mt-3 pt-2" style={{ borderTop: '1px solid #3a2a1a' }}>
                <div className="flex items-center gap-2 mb-2">
                  <label style={settingsSectionTitleStyle}>{tt('Reset Progress')}</label>
                  <SettingsInfoButton content={settingsInfo.reset} label={tt('Reset Progress')} />
                </div>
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
                          onClick={async () => {
                            if (eraseConfirmText !== 'erase') return;
                            setShowNewGameConfirm(false);
                            setEraseConfirmText('');
                            setShowSettings(false);
                            // Signed-in: run the shared account-wide clear (server
                            // bumps progressEpoch + writes the tombstone, local keys
                            // wiped) — the same flow as the minimal Settings button,
                            // so the two can't drift. Reload for a clean slate. On
                            // failure keep local data and surface a retry hint.
                            if (user) {
                              try {
                                await clearAllProgressSignedIn();
                                window.location.reload();
                              } catch {
                                setDevToast("Couldn't clear cloud progress — check your connection and try again.");
                                setTimeout(() => setDevToast(null), 4000);
                              }
                              return;
                            }
                            // Guest: device-local wipe only (no cloud account).
                            clearSave({ deleteCloud: false });
                            setSrsMap({});
                            setHskLevels(null);
                            setGameState('hskSelect');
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
              {user && (
                <div style={{ marginBottom: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div className="flex items-center justify-between" style={{ gap: 12 }}>
                    <div>
                      <div className="text-[11px]" style={{ color: '#d4c4a0' }}>Marketing emails</div>
                      <div className="text-[10px]" style={{ color: '#7a6a52', marginTop: 2 }}>
                        {marketingStatus === MARKETING_CONSENT_STATUSES.SUBSCRIBED
                          ? 'Subscribed'
                          : marketingStatus === MARKETING_CONSENT_STATUSES.PENDING
                            ? 'Pending double opt-in confirmation'
                            : 'Not subscribed'}
                      </div>
                    </div>
                    {marketingStatus === MARKETING_CONSENT_STATUSES.SUBSCRIBED ? (
                      <button
                        onClick={unsubscribeMarketing}
                        className="text-[10px] lg:text-xs"
                        style={{ color: '#a04040', padding: 0, background: 'none', border: 'none' }}
                      >
                        Unsubscribe
                      </button>
                    ) : (
                      <button
                        onClick={requestMarketingOptIn}
                        className="text-[10px] lg:text-xs"
                        style={{ color: '#c8a050', padding: 0, background: 'none', border: 'none' }}
                      >
                        Enable marketing emails
                      </button>
                    )}
                  </div>
                  <p className="text-[10px]" style={{ color: '#7a6a52', margin: 0 }}>
                    Service emails about trial, billing and account access stay enabled because they are required to run your subscription.
                  </p>
                </div>
              )}
              <div className="flex items-center justify-between">
                <a href="/privacy.html" target="_blank" rel="noopener" className="text-[10px] lg:text-xs" style={{ color: '#7a6a52', textDecoration: 'underline' }}>Privacy Policy</a>
                {user && (
                  <button
                    onClick={() => {
                      if (window.confirm('This will permanently delete your account and all saved progress. This cannot be undone. Continue?')) {
                        deleteUserData().then(() => {
                          localStorage.removeItem('hanziSamurai_save');
                          setSrsMap({});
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

      {canEditCopy && (
        <TranslationEditor
          isOpen={showTranslationEditor}
          onClose={() => setShowTranslationEditor(false)}
          initialLanguage={uiLanguage}
        />
      )}

      {canEditCopy && showAccessAdmin && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.76)' }}
          onClick={() => {
            setShowAccessAdmin(false);
            resetAccessAdmin();
          }}
        >
          <div
            className="mx-4 w-full max-w-md rounded-2xl p-5"
            style={{
              background: 'linear-gradient(160deg, #1f1510 0%, #17100b 100%)',
              border: '1px solid rgba(200,160,80,0.22)',
              boxShadow: '0 18px 50px rgba(0,0,0,0.4)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <h3 className="text-sm font-bold tracking-wide" style={{ color: '#c8a050', fontFamily: 'Cinzel, serif' }}>License Admin</h3>
                <p className="text-[11px]" style={{ color: '#8a7a6a', marginTop: 4 }}>
                  Assign role and access to any email. It will apply immediately for existing users or on first login for new ones.
                </p>
              </div>
              <button
                onClick={() => {
                  setShowAccessAdmin(false);
                  resetAccessAdmin();
                }}
                className="text-sm"
                style={{ color: '#7a6a52', padding: 0, background: 'none', border: 'none' }}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label className="text-[10px] font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>User email</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="email"
                    value={adminLookupEmail}
                    onChange={(e) => setAdminLookupEmail(e.target.value)}
                    placeholder="user@example.com"
                    className="flex-1 rounded-lg px-3 py-2 text-sm"
                    style={{ background: '#0f0a06', color: '#d4c4a0', border: '1px solid #3a2a1a', outline: 'none' }}
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                  />
                  <button
                    onClick={handleAdminLookup}
                    disabled={adminBusy}
                    className="rounded-lg px-3 py-2 text-xs font-semibold transition-all"
                    style={{
                      background: '#2a1a12',
                      color: adminBusy ? '#6a5a42' : '#e8c868',
                      border: '1px solid rgba(200,160,80,0.28)',
                      cursor: adminBusy ? 'default' : 'pointer',
                    }}
                  >
                    {adminBusy ? 'Working…' : 'Lookup'}
                  </button>
                </div>
              </div>

              {adminTarget && (
                <div className="rounded-xl px-3 py-3" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(212,196,160,0.08)' }}>
                  <div className="text-xs font-semibold" style={{ color: '#f0e6d3' }}>
                    {adminTarget.displayName || 'Unnamed user'}
                  </div>
                  <div className="text-[11px]" style={{ color: '#8a7a6a', marginTop: 2 }}>{adminTarget.email}</div>
                  {adminTarget.uid && (
                    <div className="text-[11px]" style={{ color: '#8a7a6a', marginTop: 2 }}>UID: {adminTarget.uid}</div>
                  )}
                  <div className="text-[11px]" style={{ color: '#8a7a6a', marginTop: 4 }}>
                    Current: {(adminTarget.role || 'customer')} · {adminTarget.accessTier || 'free'} · {adminTarget.grantSource || 'free'} · {adminTarget.accessStatus}
                  </div>
                  {!adminTarget.hasSignedIn && (
                    <div className="text-[11px]" style={{ color: '#7dd3fc', marginTop: 4 }}>
                      Pending grant: this email has not logged in yet.
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                <div>
                  <label className="text-[10px] font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Role</label>
                  <select
                    value={adminRole}
                    onChange={(e) => setAdminRole(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-sm"
                    style={{ background: '#0f0a06', color: '#d4c4a0', border: '1px solid #3a2a1a', outline: 'none' }}
                  >
                    <option value="customer">Customer</option>
                    <option value="student">Student</option>
                    <option value="teacher">Teacher</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Tier</label>
                  <select
                    value={adminAccessTier}
                    onChange={(e) => setAdminAccessTier(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-sm"
                    style={{ background: '#0f0a06', color: '#d4c4a0', border: '1px solid #3a2a1a', outline: 'none' }}
                  >
                    {supportedAdminTiers.includes(ACCESS_TIERS.FREE) && (
                      <option value={ACCESS_TIERS.FREE}>Free</option>
                    )}
                    {supportedAdminTiers.includes(ACCESS_TIERS.INDIVIDUAL) && (
                      <option value={ACCESS_TIERS.INDIVIDUAL}>Individual</option>
                    )}
                    {supportedAdminTiers.includes(ACCESS_TIERS.TEACHER) && (
                      <option value={ACCESS_TIERS.TEACHER}>Teacher</option>
                    )}
                    {supportedAdminTiers.includes(ACCESS_TIERS.BUSINESS) && (
                      <option value={ACCESS_TIERS.BUSINESS}>Business</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-bold block mb-1.5" style={{ color: '#9a8a6a' }}>Grant</label>
                  <select
                    value={adminGrantSource}
                    onChange={(e) => setAdminGrantSource(e.target.value)}
                    className="w-full rounded-lg px-3 py-2 text-sm"
                    style={{ background: '#0f0a06', color: '#d4c4a0', border: '1px solid #3a2a1a', outline: 'none' }}
                  >
                    {supportedAdminGrants.includes(ACCESS_GRANT_SOURCES.FREE) && (
                      <option value={ACCESS_GRANT_SOURCES.FREE}>Free</option>
                    )}
                    {supportedAdminGrants.includes(ACCESS_GRANT_SOURCES.GIFT) && (
                      <option value={ACCESS_GRANT_SOURCES.GIFT}>Gift</option>
                    )}
                    {supportedAdminGrants.includes(ACCESS_GRANT_SOURCES.BILLING) && (
                      <option value={ACCESS_GRANT_SOURCES.BILLING}>Billing</option>
                    )}
                  </select>
                </div>
              </div>

              <p className="text-[11px]" style={{ color: '#8a7a6a', margin: 0 }}>
                Free users stay `free + free`. Gift and billing apply only to paid tiers, and Business is billing-only.
              </p>

              {adminError && (
                <p className="text-xs" style={{ color: '#f87171', margin: 0 }}>{adminError}</p>
              )}
              {adminNotice && !adminError && (
                <p className="text-xs" style={{ color: '#7dd3fc', margin: 0 }}>{adminNotice}</p>
              )}

              {!adminTarget && !adminError && (
                <p className="text-[11px]" style={{ color: '#8a7a6a', margin: 0 }}>
                  You can assign access to an email even before that person signs in. It will apply automatically on first login.
                </p>
              )}

              <button
                onClick={handleAdminAssign}
                disabled={adminBusy || !adminLookupEmail.trim()}
                className="w-full rounded-lg px-3 py-2 text-xs font-semibold transition-all"
                style={{
                  background: adminBusy || !adminLookupEmail.trim() ? '#2a1a12' : '#17100b',
                  color: adminBusy || !adminLookupEmail.trim() ? '#6a5a42' : '#f0e6d3',
                  border: '1px solid rgba(212,196,160,0.14)',
                  cursor: adminBusy || !adminLookupEmail.trim() ? 'default' : 'pointer',
                }}
              >
                {adminBusy ? 'Saving…' : 'Assign role and access'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PricingModal
        isOpen={showPricingModal}
        onClose={() => setShowPricingModal(false)}
        onCheckout={handleCheckout}
        onManageSubscription={user ? handleManageSubscription : null}
        accessProfile={user ? accessProfile : null}
        accessLabel={effectiveAccessLabel}
        user={user}
        busy={billingBusy}
        error={billingError}
        uiLanguage={uiLanguage}
      />

      {/* News / Release Notes modal */}
      {false && showNews && (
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
                    'Mind Map with SRS stats',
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
                    'Structured study sessions',
                    'Six-skill memory tracking',
                    'HSK 1-3 vocabulary (2,194 words)',
                    'Audio, writing, and sentence support',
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
