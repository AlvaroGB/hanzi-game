/* global __BUILD_HASH__ */
import React, { useState, useRef } from 'react';
import { ALL_VOCAB, HANZI_TO_IDS } from '../constants/vocabData.js';
import PARTICLE_GRAMMAR from '../constants/particleGrammar.js';
import PREPOSITION_GRAMMAR from '../constants/prepositionGrammar.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { selectStageSkills, selectVisionsCardsMulti, getEnabledHskLevels, getMaxHsk, computeSkillProfile } from '../utils/srs.js';
import { loadGame, saveGame, clearSave, defaultStats } from '../utils/saveLoad.js';
import { getStreak } from '../utils/streak.js';
import AudioSystem from '../systems/AudioSystem.js';

const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
import SlotCounter from './SlotCounter.jsx';

export default function MainMenu({
  srsMap, stageNum, isEndless, hskLevels,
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
  screenShakeEnabled, setScreenShakeEnabled,
  slowMoEnabled, setSlowMoEnabled,
  setGameState, setIsEndless, setSrsMap, setStageNum, setHskLevels, setStageSkills,
  masterUsedThisGame,
  setVisionsMode, setVisionsCards, setVisionsIndex, setVisionsFlipped,
  setVisionsTransitioning, setVisionsResults, visionsAutoPlayRef, visionsCardStartRef,
  setVisionsSmartMix, setVisionsBatches, setVisionsBatchIndex,
  setVisionsDrillIntro, setVisionsFamilyExpanded, setVisionsConfusExpanded,
  setVisionsUnlockAnim,
  setFeedbackSource, setFeedbackCardCtx, setShowFeedback, setFeedbackText, setFeedbackSent,
  setIsGuest, setGameStats,
  tryFullscreen,
  signInWithGoogle, signOutUser, deleteUserData,
  NOUN_MW, MW_DEFS, ANTONYM_MAP, VOCAB_BY_ID, EXAMPLE_SENTENCES, WORD_BREAKDOWN,
}) {
  const savedGame = loadGame();
  const studiedCount = savedGame ? Object.keys(savedGame.srsMap).filter(k => savedGame.srsMap[k]?.lastSeen > 0).length : 0;
  const studiedWords = Object.keys(srsMap).filter(k => srsMap[k]?.lastSeen > 0).length;
  const canEndless = studiedWords >= 15;

  // ── Retention loop ──
  const streak = getStreak();
  const _now = Date.now();
  const CORE_SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics'];
  const dueCount = Object.values(srsMap).filter(card =>
    card?.lastSeen > 0 &&
    CORE_SKILLS.some(s => card[s]?.lastSeen > 0 && card[s]?.nextReview <= _now)
  ).length;
  const canForge = studiedWords >= 50;

  // Menu action with auto-fullscreen
  const menuAction = (fn) => () => { tryFullscreen(); fn(); };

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

  // ── Dev unlock: long-press (3s) on version string ──────────────────────────
  const [devToast, setDevToast] = useState(null);
  const devTimerRef = useRef(null);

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
        let recall, recognition, listening, production, phonetics;
        if (state === 'untouched') {
          const b = makeSkill(0, 0, 2.5, 0.5);
          recall = b; recognition = { ...b }; listening = { ...b }; production = { ...b }; phonetics = { ...b };
        } else if (state === 'learning') {
          recall      = makeSkill(2, 2, 2.0, 1);
          recognition = makeSkill(4, 2, 2.2, 1);
          listening   = makeSkill(1, 1, 1.8, 2);
          production  = makeSkill(1, 1, 1.7, 2);
          phonetics   = makeSkill(2, 1, 2.0, 3);
        } else if (state === 'good') {
          recall      = makeSkill(10, 3, 2.3, 3);
          recognition = makeSkill(14, 4, 2.5, 4);
          listening   = makeSkill(8,  3, 2.2, 5);
          production  = makeSkill(6,  3, 2.1, 4);
          phonetics   = makeSkill(10, 3, 2.3, 6);
        } else {
          recall      = makeSkill(60,  6, 2.8, 10);
          recognition = makeSkill(90,  7, 3.0, 12);
          listening   = makeSkill(45,  5, 2.6,  8);
          production  = makeSkill(30,  5, 2.5,  9);
          phonetics   = makeSkill(60,  6, 2.7, 11);
        }
        const ls = Math.max(recall.lastSeen, recognition.lastSeen, listening.lastSeen);
        return {
          recall, recognition, listening, production, phonetics,
          context: { isolationHits: 0, isolationMisses: 0, contextHits: 0, contextMisses: 0 },
          speed:   { recall: null, recognition: null, listening: null, production: null, phonetics: null },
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
      const mockStats = {
        gamesPlayed: 12, stagesCompleted: 4, timePlayed: 3600000,
        enemiesDefeated: 47, highestWave: 8, longestCombo: 5,
      };
      const mockSave = {
        version: 7, stageNum: 5, srsMap: mockSrsMap, stats: mockStats,
        sentenceStats: { attempted: 24, correct: 18, streak: 3 },
        chatStats: { messagesExchanged: 0, sessionsStarted: 0 },
        grammarMap: {}, encounteredDialogues: [], hskLevels: null,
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
      setStageNum(5);
      setGameStats(mockStats);
      setDevToast('Dev mode: save state injected');
      setTimeout(() => setDevToast(null), 3000);
    }, 3000);
  };
  const cancelDevPress = () => {
    if (devTimerRef.current) { clearTimeout(devTimerRef.current); devTimerRef.current = null; }
  };
  // ────────────────────────────────────────────────────────────────────────────

  return (
    <div className="w-screen h-[100dvh] relative flex items-center justify-center overflow-hidden"
      style={{ background: '#2c1810', padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)' }}
      onClick={tryFullscreen}>

      {/* Layered background — warm rice paper with ink wash atmosphere */}
      <div className="absolute inset-0 pointer-events-none">
        {/* Base warm gradient */}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, #3d2418 0%, #2a1a12 35%, #1f1510 65%, #2d1c14 100%)' }} />
        {/* Vermilion accent wash — top right */}
        <div className="absolute" style={{ width: '70%', height: '80%', top: '-15%', right: '-10%', background: 'radial-gradient(ellipse, rgba(180,50,30,0.12) 0%, transparent 65%)', transform: 'rotate(-15deg)' }} />
        {/* Gold accent wash — bottom left */}
        <div className="absolute" style={{ width: '50%', height: '60%', bottom: '-10%', left: '-5%', background: 'radial-gradient(ellipse, rgba(200,160,50,0.08) 0%, transparent 60%)' }} />
        {/* Subtle paper texture noise (CSS pattern) */}
        <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg viewBox=\'0 0 256 256\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'0.9\' numOctaves=\'4\' stitchTiles=\'stitch\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\' opacity=\'1\'/%3E%3C/svg%3E")' }} />
        {/* Vertical ink stroke decorations */}
        <div className="absolute opacity-[0.04]" style={{ width: '2px', height: '40%', top: '30%', left: '8%', background: 'linear-gradient(to bottom, transparent, #c8a050, transparent)' }} />
        <div className="absolute opacity-[0.03]" style={{ width: '1px', height: '50%', top: '20%', right: '12%', background: 'linear-gradient(to bottom, transparent, #a06030, transparent)' }} />
        {/* Circular seal/chop watermark */}
        <div className="absolute opacity-[0.025]" style={{ width: '180px', height: '180px', bottom: '10%', right: '8%', border: '3px solid #b03020', borderRadius: '50%' }} />
      </div>

      {/* Top-right utility buttons — settings, news, feedback */}
      <div className="absolute z-20 flex flex-col items-center gap-2 lg:gap-3" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', right: 'calc(12px + env(safe-area-inset-right, 0px))' }}>
        <button
          onClick={() => setShowSettings(true)}
          className="w-9 h-9 lg:w-11 lg:h-11 flex items-center justify-center rounded-full"
          style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '16px', lineHeight: 1 }}
        >
          ☀
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setShowNews(true); }}
          className="w-9 h-9 lg:w-11 lg:h-11 flex items-center justify-center rounded-full"
          style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '15px', lineHeight: 1 }}
          title="What's New"
        >
          📰
        </button>
        <button
          onClick={(e) => { e.stopPropagation(); setFeedbackSource('menu'); setFeedbackCardCtx(null); setShowFeedback(true); setFeedbackText(''); setFeedbackSent(false); }}
          className="w-9 h-9 lg:w-11 lg:h-11 flex items-center justify-center rounded-full"
          style={{ background: 'rgba(0,0,0,0.25)', border: 'none', padding: 0, fontSize: '15px', lineHeight: 1 }}
          title="Send Feedback"
        >
          💬
        </button>
      </div>

      {/* User indicator — top left */}
      {user ? (
        <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
          {user.photoURL && <img src={user.photoURL} alt="" className="w-5 h-5 rounded-full" referrerPolicy="no-referrer" />}
          <span className="text-[10px]" style={{ color: '#8a7560' }}>{user.displayName?.split(' ')[0]}</span>
          <button onClick={() => { signOutUser(); setIsGuest(false); }} className="text-[10px] hover:opacity-80" style={{ color: '#6a5540', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>Sign out</button>
        </div>
      ) : isGuest ? (
        <div className="absolute flex items-center gap-2 z-10" style={{ top: 'calc(12px + env(safe-area-inset-top, 0px))', left: 'calc(12px + env(safe-area-inset-left, 0px))' }}>
          <span className="text-[10px]" style={{ color: '#6a5540' }}>Guest</span>
          <button onClick={() => { setIsGuest(false); signInWithGoogle().then(() => setIsGuest(false)).catch(e => console.warn('Sign-in failed:', e)); }} className="text-[10px] hover:opacity-80" style={{ color: '#c8a050', padding: 0, border: 'none', background: 'transparent', borderRadius: 0, fontSize: '10px' }}>Sign in</button>
        </div>
      ) : null}

      {/* ====== MAIN CONTENT: Left buttons + Right title ====== */}
      <div className={`relative z-10 flex items-center justify-center w-full max-w-[700px] lg:max-w-[1100px] xl:max-w-[1200px] px-4 lg:px-8 ${isPortrait ? 'flex-col-reverse gap-8 pt-6' : 'flex-row gap-8 lg:gap-16 xl:gap-20'}`}>

        {/* LEFT SIDE — Navigation */}
        <div className={`flex flex-col shrink-0 ${isPortrait ? 'gap-2.5 w-full max-w-[340px]' : 'gap-2 w-60 lg:w-80 xl:w-96 lg:gap-2.5'}`}>
          {/* 2x2 grid — all modes */}
          <div className={`grid grid-cols-2 grid-rows-2 ${isPortrait ? 'gap-2.5' : 'gap-2'}`}>
            {/* JOURNEY — hidden from menu; restore by un-commenting the blocks below.
            {!savedGame && (
              <button
                onClick={menuAction(() => {
                  setIsEndless(false);
                  clearSave();
                  setSrsMap({});
                  setStageNum(1);
                  setHskLevels(null);
                  masterUsedThisGame.current = false;
                  setGameState('hskSelect');
                })}
                className={`h-full ${isPortrait ? 'py-2.5' : 'py-2 lg:py-3'} text-sm lg:text-base font-bold rounded transition-all text-left px-3 lg:px-4`}
                style={{ background: '#a52422', color: '#f5e6d0', borderLeft: '3px solid #d4442e', ...(studiedWords === 0 ? { animation: 'gentlePulse 2s ease-in-out infinite' } : {}) }}
              >
                <span className="block">⚔️ Journey</span>
                <span className="block font-normal" style={{ fontSize: '10px', color: 'rgba(245,230,208,0.6)', marginTop: '1px' }}>Progress through stages, unlock new vocabulary</span>
                {studiedWords === 0 && <span className="block text-[9px] font-normal opacity-70">← Start here</span>}
              </button>
            )}
            {savedGame && (
              <button
                onClick={menuAction(() => {
                  setIsEndless(false);
                  setSrsMap(savedGame.srsMap);
                  setStageNum(savedGame.stageNum);
                  if (savedGame.hskLevels) setHskLevels(savedGame.hskLevels);
                  masterUsedThisGame.current = false;
                  const skills = selectStageSkills(ALL_VOCAB, savedGame.srsMap, savedGame.stageNum, savedGame.hskLevels);
                  setStageSkills(skills);
                  setGameState('skillSelect');
                })}
                className={`h-full ${isPortrait ? 'py-2.5' : 'py-2 lg:py-3'} text-sm lg:text-base font-bold rounded transition-all text-left px-3 lg:px-4`}
                style={{ background: '#a52422', color: '#f5e6d0', borderLeft: '3px solid #d4442e' }}
              >
                <span className="block">⚔️ Journey</span>
                <span className="block text-[9px] font-normal" style={{ color: '#d4a080' }}>
                  Stage {savedGame.stageNum} • {studiedCount} words
                </span>
              </button>
            )}
            END JOURNEY */}

            {/* Visions — soft violet — auto-starts Smart Mix */}
            <button
              onClick={menuAction(() => {
                if (!canEndless) return;
                // Auto-start Smart Mix directly
                const smartResult = selectVisionsCardsMulti(ALL_VOCAB, srsMap, 45, null, { nounMW: NOUN_MW, mwDefs: MW_DEFS, antonymMap: ANTONYM_MAP, vocabById: VOCAB_BY_ID, exampleSentences: EXAMPLE_SENTENCES, wordBreakdown: WORD_BREAKDOWN });
                const smartBatches = injectGrammarBatch(smartResult.batches || [], studiedWords);
                if (!smartBatches || smartBatches.length === 0) {
                  // Fallback: open mode selection if no smart cards
                  setVisionsMode(null);
                  setVisionsCards([]);
                  setVisionsIndex(0);
                  setVisionsFlipped(false);
                  setVisionsTransitioning(false);
                  setVisionsResults([]);
                  visionsAutoPlayRef.current = -1;
                  setGameState('visions');
                  return;
                }
                const allCards = [];
                const boundaries = [];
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
                setVisionsFamilyExpanded(false); setVisionsConfusExpanded(false);
                setVisionsUnlockAnim(null);
                setVisionsDrillIntro({ mode: boundaries[0].mode, skill: boundaries[0].skill });
                // Drill intro dismissed by tap (see overlay onClick)
                visionsAutoPlayRef.current = -1;
                visionsCardStartRef.current = Date.now();
                setGameState('visions');
              })}
              disabled={!canEndless}
              className={`h-full ${isPortrait ? 'py-2.5' : 'py-2 lg:py-3'} text-sm lg:text-base font-bold rounded transition-all text-left px-3 lg:px-4`}
              style={{
                background: canEndless ? '#2a1a4a' : '#1a1220',
                color: canEndless ? '#d0b8f0' : '#9080a8',
                borderLeft: canEndless ? '3px solid #7040b0' : '3px solid #4a3a5a',
                cursor: canEndless ? 'pointer' : 'not-allowed',
              }}
            >
              <span className="block">🔮 Visions</span>
              <span className="block font-normal" style={{ fontSize: '10px', color: canEndless ? '#9a88c8' : '#7a6a8a', marginTop: '1px' }}>Multi-dimensional review — recall, listening, and recognition in one session</span>
              {!canEndless && (
                <>
                  <div style={{ marginTop: '5px', background: '#2a1a3a', borderRadius: '3px', height: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${Math.min((studiedWords / 15) * 100, 100)}%`, background: '#c8a050', borderRadius: '3px', height: '100%' }} />
                  </div>
                  <span className="block font-normal" style={{ fontSize: '9px', color: '#8a7a68', marginTop: '3px' }}>🔒 {15 - studiedWords} more words to unlock</span>
                </>
              )}
            </button>

            {/* Forge — dark indigo */}
            {(() => {
              return (
                <button
                  onClick={menuAction(() => {
                    if (!canForge) return;
                    setGameState('forge');
                  })}
                  disabled={!canForge}
                  className={`h-full ${isPortrait ? 'py-2.5' : 'py-2 lg:py-3'} text-sm lg:text-base font-bold rounded transition-all text-left px-3 lg:px-4`}
                  style={{
                    background: canForge ? '#1a2a4a' : '#101820',
                    color: canForge ? '#c0d0f0' : '#8090a8',
                    borderLeft: canForge ? '3px solid #4060a0' : '3px solid #2a3a5a',
                    cursor: canForge ? 'pointer' : 'not-allowed',
                  }}
                >
                  <span className="block">⚒️ Forge</span>
                  <span className="block font-normal" style={{ fontSize: '10px', color: canForge ? '#8090c0' : '#6a7888', marginTop: '1px' }}>Build real sentences. Move from knowing words to using them</span>
                  {!canForge && (
                    <>
                      <div style={{ marginTop: '5px', background: '#1a2a3a', borderRadius: '3px', height: '3px', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min((studiedWords / 50) * 100, 100)}%`, background: '#c8a050', borderRadius: '3px', height: '100%' }} />
                      </div>
                      <span className="block font-normal" style={{ fontSize: '9px', color: '#8a7a68', marginTop: '3px' }}>🔒 {50 - studiedWords} more words to unlock</span>
                    </>
                  )}
                </button>
              );
            })()}

            {/* Library — forest green */}
            <button
              onClick={menuAction(() => setGameState('vocabulary'))}
              className={`h-full ${isPortrait ? 'py-2.5' : 'py-2 lg:py-3'} text-sm lg:text-base font-bold rounded transition-all text-left px-3 lg:px-4`}
              style={{ background: '#1a3a2a', color: '#a0d0b0', borderLeft: '3px solid #308050' }}
            >
              <span className="block">📖 Library</span>
              <span className="block font-normal" style={{ fontSize: '10px', color: '#6aa080', marginTop: '1px' }}>Browse all your learned words and review progress</span>
            </button>
          </div>

          {/* Support the Developer — unobtrusive text link */}
          <button
            onClick={() => setShowExternalLinkConfirm(true)}
            className="w-full text-center py-1 transition-all hover:opacity-80"
            style={{ background: 'none', border: 'none', color: 'rgba(200,160,80,0.38)', fontSize: '10px', letterSpacing: '0.08em', cursor: 'pointer' }}
          >
            Support the Developer
          </button>

          {/* External link confirmation modal */}
          {showExternalLinkConfirm && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={() => setShowExternalLinkConfirm(false)}>
              <div className="mx-4 p-5 rounded-xl max-w-sm w-full text-center" style={{ background: '#1a0f0a', border: '1px solid rgba(200,160,80,0.3)' }} onClick={e => e.stopPropagation()}>
                <p className="text-amber-400 font-bold text-sm mb-2">Leaving Hanzi Samurai</p>
                <p className="text-stone-400 text-xs mb-4">You'll be taken to an external site (ko-fi.com). Your game progress is saved automatically.</p>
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

        {/* RIGHT SIDE — Title & branding */}
        <div className="flex flex-col items-center text-center flex-1">
          {/* Chinese title — calligraphy font (hidden until font loaded to prevent FOUT) */}
          {fontReady && <h1 style={{
            fontFamily: '"Zhi Mang Xing", cursive',
            fontSize: isPortrait ? '72px' : window.innerWidth >= 1280 ? '140px' : window.innerWidth >= 1024 ? '120px' : '96px',
            lineHeight: 1,
            color: '#e8c868',
            textShadow: '0 0 30px rgba(200,160,40,0.9), 0 0 60px rgba(200,160,40,0.5), 0 0 100px rgba(200,160,40,0.2), 0 2px 4px rgba(0,0,0,0.8)',
            letterSpacing: '0.05em',
            marginBottom: '6px',
          }}>
            汉字侠
          </h1>}

          {/* English subtitle — elegant serif */}
          <p style={{
            fontFamily: '"Cinzel", serif',
            fontSize: isPortrait ? '15px' : window.innerWidth >= 1280 ? '24px' : window.innerWidth >= 1024 ? '20px' : '17px',
            letterSpacing: '0.3em',
            color: '#a08050',
            textTransform: 'uppercase',
            marginBottom: isPortrait ? '8px' : '12px',
          }}>
            Hanzi Samurai
          </p>

          {/* Decorative line */}
          <div style={{ width: '80px', height: '1px', background: 'linear-gradient(90deg, transparent, #8a6a40, transparent)', marginBottom: isPortrait ? '8px' : '10px' }} />

          {/* Streak + Due count */}
          {(streak.count > 0 || dueCount > 0) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: isPortrait ? '8px' : '10px' }}>
              {streak.count > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ fontSize: '13px', lineHeight: 1 }}>🔥</span>
                  <span style={{ fontSize: '12px', color: '#c8a050', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}>{streak.count}</span>
                  <span style={{ fontSize: '10px', color: '#6a5540', letterSpacing: '0.05em' }}>{streak.count === 1 ? 'day' : 'days'}</span>
                </div>
              )}
              {streak.count > 0 && dueCount > 0 && (
                <div style={{ width: '1px', height: '12px', background: '#3a2a1a' }} />
              )}
              {dueCount > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <span style={{ fontSize: '11px', lineHeight: 1, opacity: 0.7 }}>牌</span>
                  <span style={{ fontSize: '12px', color: '#9a88c8', fontFamily: "'Cinzel', serif", letterSpacing: '0.05em' }}>{dueCount}</span>
                  <span style={{ fontSize: '10px', color: '#6a5540', letterSpacing: '0.05em' }}>due</span>
                </div>
              )}
            </div>
          )}

          {/* Tagline */}
          <p style={{ fontSize: window.innerWidth >= 1024 ? '16px' : '13px', color: '#7a6a55', letterSpacing: '0.08em' }}>
            Learn Chinese through discipline
          </p>
          <p style={{ fontSize: window.innerWidth >= 1024 ? '13px' : '11px', color: '#5a4a3a', marginTop: '4px' }}>
            HSK 1–3 and Beyond • <SlotCounter target={ALL_VOCAB.length} duration={1400} /> Meanings
          </p>
          {/* Motivational unlock line */}
          {(() => {
            if (studiedWords < 15) {
              return <p style={{ fontSize: '11px', color: '#c8a050', marginTop: '6px', letterSpacing: '0.05em' }}>Only {15 - studiedWords} meanings left to unlock Visions!</p>;
            }
            if (studiedWords < 50) {
              return <p style={{ fontSize: '11px', color: '#c8a050', marginTop: '6px', letterSpacing: '0.05em' }}>Only {50 - studiedWords} meanings left to unlock Forge!</p>;
            }
            const hsk1Total = ALL_VOCAB.filter(v => (v.hsk ?? 1) === 1).length;
            const hsk1Studied = ALL_VOCAB.filter(v => (v.hsk ?? 1) === 1 && srsMap[v.id]?.lastSeen > 0).length;
            if (hsk1Studied < hsk1Total) {
              return <p style={{ fontSize: '11px', color: '#c8a050', marginTop: '6px', letterSpacing: '0.05em' }}>{hsk1Total - hsk1Studied} word{(hsk1Total - hsk1Studied) !== 1 ? 's' : ''} left to complete HSK 1</p>;
            }
            const hsk2Total = ALL_VOCAB.filter(v => (v.hsk ?? 1) === 2).length;
            const hsk2Studied = ALL_VOCAB.filter(v => (v.hsk ?? 1) === 2 && srsMap[v.id]?.lastSeen > 0).length;
            if (hsk2Studied < hsk2Total) {
              return <p style={{ fontSize: '11px', color: '#c8a050', marginTop: '6px', letterSpacing: '0.05em' }}>{hsk2Total - hsk2Studied} word{(hsk2Total - hsk2Studied) !== 1 ? 's' : ''} left to complete HSK 2</p>;
            }
            const hsk3Total = ALL_VOCAB.filter(v => (v.hsk ?? 1) === 3).length;
            const hsk3Studied = ALL_VOCAB.filter(v => (v.hsk ?? 1) === 3 && srsMap[v.id]?.lastSeen > 0).length;
            if (hsk3Studied < hsk3Total) {
              return <p style={{ fontSize: '11px', color: '#c8a050', marginTop: '6px', letterSpacing: '0.05em' }}>{hsk3Total - hsk3Studied} word{(hsk3Total - hsk3Studied) !== 1 ? 's' : ''} left to complete HSK 3</p>;
            }
            return <p style={{ fontSize: '11px', color: '#e8c868', marginTop: '6px', letterSpacing: '0.05em' }}>HSK 1–3 Complete!</p>;
          })()}

          {/* Skill gap insight — shown once ≥10 words studied */}
          {studiedWords >= 10 && (() => {
            const profile = computeSkillProfile(srsMap);
            if (!profile.weakestSkill) return null;
            const SKILL_DRILL = {
              recall: 'Recall drills',
              recognition: 'Recognition drills',
              listening: 'Listening drills',
              production: 'Fill the Gap drills',
              phonetics: 'Phonetics drills',
              writing: 'Char Breakdown drills',
            };
            const SKILL_LABEL = {
              recall: 'Recall', recognition: 'Recognition', listening: 'Listening',
              production: 'Production', phonetics: 'Phonetics', writing: 'Writing',
            };
            const tested = ['recall', 'recognition', 'listening', 'production', 'phonetics', 'writing'].filter(s => profile[s] > 0);
            const isBalanced = tested.length >= 3 &&
              Math.max(...tested.map(s => profile[s])) - Math.min(...tested.map(s => profile[s])) < 0.15;
            if (isBalanced) {
              return <p style={{ fontSize: '11px', color: '#4a8a4a', marginTop: '8px', letterSpacing: '0.04em' }}>Great balance across all skills — keep it up!</p>;
            }
            return (
              <p style={{ fontSize: '11px', color: '#c8a050', marginTop: '8px', letterSpacing: '0.04em' }}>
                {SKILL_LABEL[profile.weakestSkill]} is your weakest skill — today&apos;s session prioritizes {SKILL_DRILL[profile.weakestSkill]}.
              </p>
            );
          })()}
        </div>
      </div>


      {/* Bottom footer — secondary nav + attribution */}
      <div className="absolute w-full text-center z-10 flex flex-col items-center gap-1" style={{ bottom: 'calc(8px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex items-center gap-3">
          <button onClick={menuAction(() => setGameState('stats'))} className="transition-all" style={{ fontSize: window.innerWidth >= 1024 ? '13px' : '11px', color: '#8a7a6a', background: 'rgba(60,45,30,0.4)', border: '1px solid rgba(100,80,60,0.3)', borderRadius: '4px', cursor: 'pointer', padding: window.innerWidth >= 1024 ? '6px 16px' : '4px 12px', letterSpacing: '0.05em' }} onMouseEnter={e => { e.target.style.color = '#c0a080'; e.target.style.borderColor = 'rgba(160,120,80,0.5)'; e.target.style.background = 'rgba(80,60,40,0.5)'; }} onMouseLeave={e => { e.target.style.color = '#8a7a6a'; e.target.style.borderColor = 'rgba(100,80,60,0.3)'; e.target.style.background = 'rgba(60,45,30,0.4)'; }}>戰績 Record</button>
          <button onClick={() => setHowToPlayStep(0)} className="transition-all" style={{ fontSize: window.innerWidth >= 1024 ? '13px' : '11px', color: '#8a7a6a', background: 'rgba(60,45,30,0.4)', border: '1px solid rgba(100,80,60,0.3)', borderRadius: '4px', cursor: 'pointer', padding: window.innerWidth >= 1024 ? '6px 16px' : '4px 12px', letterSpacing: '0.05em' }} onMouseEnter={e => { e.target.style.color = '#c0a080'; e.target.style.borderColor = 'rgba(160,120,80,0.5)'; e.target.style.background = 'rgba(80,60,40,0.5)'; }} onMouseLeave={e => { e.target.style.color = '#8a7a6a'; e.target.style.borderColor = 'rgba(100,80,60,0.3)'; e.target.style.background = 'rgba(60,45,30,0.4)'; }}>指南 Guide</button>
        </div>
        <p
          style={{ fontSize: '9px', color: '#4a3a2a', letterSpacing: '0.1em', userSelect: 'none', WebkitUserSelect: 'none' }}
          onMouseDown={startDevPress} onMouseUp={cancelDevPress} onMouseLeave={cancelDevPress}
          onTouchStart={startDevPress} onTouchEnd={cancelDevPress} onTouchCancel={cancelDevPress}
        >Accidental Learning • v0.7.2 • {BUILD_HASH}</p>
        {devToast && (
          <div style={{
            position: 'fixed', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
            background: 'rgba(20,12,8,0.95)', border: '1px solid rgba(200,160,80,0.5)',
            color: '#d4c4a0', fontSize: '13px', padding: '10px 20px', borderRadius: '6px',
            letterSpacing: '0.05em', pointerEvents: 'none', zIndex: 9999,
          }}>{devToast}</div>
        )}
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
          /* Tea House — hidden from feature list until re-enabled */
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
