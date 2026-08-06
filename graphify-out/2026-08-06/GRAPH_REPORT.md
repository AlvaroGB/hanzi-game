# Graph Report - .  (2026-08-05)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 3343 nodes · 8497 edges · 172 communities (159 shown, 13 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 63 edges (avg confidence: 0.7)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `54e1fcc9`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- charLedger.js
- HanziSamurai.jsx
- TeacherMode.jsx
- ai.js
- drillCards.jsx
- saveLoad.js
- __testReactGlobal.js
- AudioSystem.js
- generate-distractors.mjs
- Study.jsx
- MinimalApp.jsx
- data.js
- firebase.js
- plan.js
- utils/access.js
- notifications.js
- phoneticsLedger.js
- t
- Library.jsx
- ensure-audio.mjs
- MainMenu.jsx
- speak
- Settings.jsx
- ToneGym.jsx
- pinyinTone.js
- numberDictation.js
- sendJson
- mockExam.js
- srs.js
- MockExam.jsx
- saveSnapshots.js
- normalizeAccessProfile
- audit-audio-onsets.mjs
- generate-audio.mjs
- Onboarding.jsx
- Home.jsx
- devDependencies
- srs.test.js
- i18n.js
- generate-tale-audio.mjs
- wordDetailPriority.js
- MusicEngine
- SoundMap.jsx
- modeMix.js
- drills.js
- DesktopCommandCenter.jsx
- TeaHouse.jsx
- progressSideStores.js
- build-char-frequency.mjs
- generate-tale-scene-images.mjs
- SyllableChart.jsx
- clearProgressFlow.js
- Tales.jsx
- tales.js
- helpers.js
- scripts
- ProductionCard.jsx
- DrillPicker.jsx
- account.js
- generate-sentence-audio.mjs
- Stats.jsx
- dependencies
- normalize-sentence-audio.mjs
- audio-quality-suite.mjs
- audit-translation-compliance.mjs
- generate-spanish-localizations.mjs
- main.jsx
- SentenceBloom.jsx
- yunMemory.js
- admin/access.js
- useViewport
- Admin.jsx
- streak.js
- teaHouseContext.js
- audit-audio-boundaries.mjs
- _classify_transitivity.mjs
- generate-syllable-audio.mjs
- vocabData.js
- VOCAB_BY_ID
- progressGuard.js
- TalesReader.jsx
- GrammarRules.jsx
- pathProgress.js
- TierEmblem.jsx
- _lib/access.js
- marketing.js
- convert-hsk-vocab.mjs
- generate-phonetics-audio.mjs
- toneDrills.js
- HanziSamurai.word-modal.smoke.test.jsx
- teacherDemoData.js
- sentence-audio.mjs
- StudentDrilldown.jsx
- Sounds.jsx
- pickPool
- append-tales-2.mjs
- append-tales-3.mjs
- find-missing-chars.mjs
- OnboardingFlow.jsx
- segmentSentence
- isMultiEntry
- generate-music.mjs
- generate-sfx.mjs
- belts.js
- assign-topics.mjs
- compute-drill-ladder.mjs
- Study.newcomer.test.jsx
- classCap.js
- blooms.js
- index.js
- GrammarSrs.js
- VocabSelectors.js
- checkAiEntitlement
- add-conversational-vocab.cjs
- analyze-story-senses.mjs
- generate-breakdowns.mjs
- seed-dummy-students.js
- translation-consistency.mjs
- validate-distractors.mjs
- validate-stories.mjs
- postApi
- audio.exclusivity.test.js
- mockExam.test.js
- sentenceVocab.js
- taleSceneArt.js
- package.json
- add-conversational-sentences.cjs
- generate-measure-words.mjs
- index-sentence-vocab.mjs
- GuideScreen.jsx
- SkillRadarHome.jsx
- radicals.js
- tierEmblemPaths.js
- AudioSystem.test.js
- ErrorPatternEngine.js
- SessionVariability.js
- add-spanish-hsk1.js
- append-tales.mjs
- validate-tale.mjs
- ListeningCard.jsx
- Study.smart-mix-variety.test.jsx
- segmentSentence
- orderComprehensibleSentences
- split-vocab.mjs
- Home.hero-swap.test.jsx
- check-css-braces.mjs
- tale-prompt-from-story.mjs
- TeaHouse.unmount.test.jsx
- StudyEngine.js
- check-api-function-budget.mjs
- generate-icons.mjs
- import-session-scenes.mjs
- import-tale-scene.mjs
- process-icon.mjs
- highlightWordInSentence
- build-char-components.mjs
- bankDistractors.test.js
- vite.config.js
- YunAvatar.jsx
- vercel.json
- deploy.sh
- fix-git.sh
- @tailwindcss/vite
- @types/react
- vite-plugin-pwa

## God Nodes (most connected - your core abstractions)
1. `HanziSamurai()` - 98 edges
2. `MinimalApp()` - 91 edges
3. `t()` - 63 edges
4. `speak()` - 55 edges
5. `saveGame()` - 44 edges
6. `MainMenu()` - 39 edges
7. `Study()` - 38 edges
8. `loadGame()` - 38 edges
9. `pickPool()` - 35 edges
10. `normalizeAccessProfile()` - 34 edges

## Surprising Connections (you probably didn't know these)
- `assign()` --indirect_call--> `t()`  [INFERRED]
  scripts/assign-topics.mjs → src/utils/i18n.js
- `run()` --indirect_call--> `t()`  [INFERRED]
  .qa-pw.mjs → src/utils/i18n.js
- `readRawBody()` --indirect_call--> `chunk()`  [INFERRED]
  api/_lib/http.js → scripts/ensure-audio.mjs
- `splitPinyinSyllables()` --indirect_call--> `chunk()`  [INFERRED]
  src/minimal/pinyinTone.js → scripts/ensure-audio.mjs
- `candidatePool()` --indirect_call--> `t()`  [INFERRED]
  scripts/generate-distractors.mjs → src/utils/i18n.js

## Import Cycles
- 3-file cycle: `src/minimal/Study.jsx -> src/minimal/notifications.js -> src/minimal/drillContentReady.js -> src/minimal/Study.jsx`
- 3-file cycle: `src/minimal/charLedger.js -> src/minimal/data.js -> src/utils/saveLoad.js -> src/minimal/charLedger.js`
- 4-file cycle: `src/minimal/charLedger.js -> src/minimal/data.js -> src/utils/streak.js -> src/utils/saveLoad.js -> src/minimal/charLedger.js`

## Communities (172 total, 13 thin omitted)

### Community 0 - "charLedger.js"
Cohesion: 0.05
Nodes (86): CHAR_BY_GLYPH, CHAR_LIST, CHAR_TOKEN_TOTAL, CHAR_TOTAL, COVERAGE_CURVE, _RAW, VOCAB_ENTRY_TOTAL, WORD_COVERAGE_CURVE (+78 more)

### Community 1 - "HanziSamurai.jsx"
Cohesion: 0.05
Nodes (68): MeaningPrimer(), THEMES, getTranslation(), WritingCard(), ALL_VOCAB, submitFeedback(), AMBIENT_TRACKS, _DECO_BG_POOL (+60 more)

### Community 2 - "TeacherMode.jsx"
Cohesion: 0.09
Nodes (46): ClassConfusedPairs(), ClassGapAnalysis(), easeColor(), HardestWordsTable(), SKILL_COLORS, WeakestSkillsChart(), StudentDrilldown(), TeacherDashboard() (+38 more)

### Community 3 - "ai.js"
Cohesion: 0.07
Nodes (45): buildSystemPrompt(), callDeepSeek(), coerceContent(), extractChinese(), finalizeParsed(), GAME_PROMPTS, generateYunReply(), hasChinese() (+37 more)

### Community 4 - "drillCards.jsx"
Cohesion: 0.09
Nodes (55): getConfusablesForWord(), AntonymCard(), CollocationCard(), ComponentBuildCard(), DictationCard(), hapticTap(), InContextCard(), ListenChoiceCard() (+47 more)

### Community 5 - "saveLoad.js"
Cohesion: 0.08
Nodes (42): auth, getSaveEpoch(), isProgressTombstone(), isSaveStaleForEpoch(), resetCachedProgressEpoch(), setCachedProgressEpoch(), sideProgressHasData(), applyDerivedProgressFlags() (+34 more)

### Community 6 - "__testReactGlobal.js"
Cohesion: 0.05
Nodes (21): CommandPalette(), vocab, Kbd(), isActivatable(), isKeyboardFocused(), isModifierChord(), isTextTarget(), SHORTCUT_GROUPS (+13 more)

### Community 7 - "AudioSystem.js"
Cohesion: 0.07
Nodes (31): AMBIENT_TRACKS, _audioCache, dispatchAudioPlaybackFailure(), _ensureAudioGraph(), ensureAudioManifestLoaded(), _fadeOutListeners, findChineseVoice(), _gainNodes (+23 more)

### Community 8 - "generate-distractors.mjs"
Cohesion: 0.06
Nodes (50): API_KEY, argv, buildUserPrompt(), callDeepSeek(), cleanTip(), CONFUSABLE_PAIRS, __dirname, DRY (+42 more)

### Community 9 - "Study.jsx"
Cohesion: 0.06
Nodes (45): getDailyGoal(), AUDIO_ALWAYS_GATED_MODES, AUDIO_REVEAL_GATED_MODES, audioRevealsAnswer(), AUTO_SELF_VOICED_MODES, CardReplayContext, DICTATION_DRILL, encodingHookFor() (+37 more)

### Community 10 - "MinimalApp.jsx"
Cohesion: 0.06
Nodes (36): friendlyAuthError(), onUserProfile(), signOutUser(), advanceRun(), currentPhase(), phaseLabel(), planDailySession(), getSessionLength() (+28 more)

### Community 11 - "data.js"
Cohesion: 0.11
Nodes (46): beatenHskLevels(), computeSkillMastery(), creditBloomExposure(), creditChatProduction(), discoveredByHsk(), DRILL_DEMAND_RANK, drillSkillPrefs(), dueBySkill() (+38 more)

### Community 12 - "firebase.js"
Cohesion: 0.07
Nodes (34): app, AUTH_REDIRECT_FLAG, clearProgressServer(), currentUid(), deleteCloudSave(), deleteUserData(), firebaseConfig, firebaseConfigured (+26 more)

### Community 13 - "plan.js"
Cohesion: 0.08
Nodes (38): audioFlagId(), flagAudio(), unflagAudio(), ADMIN_EMAILS, isAdmin(), addFlag(), flagKey(), flagList() (+30 more)

### Community 14 - "utils/access.js"
Cohesion: 0.10
Nodes (38): getCopy(), PricingModal(), ensureUserProfile(), onDailyUsage(), recordSmartTrainingSession(), touchUserActivity(), useAccessState(), planFromProfile() (+30 more)

### Community 15 - "notifications.js"
Cohesion: 0.12
Nodes (42): addNewDrills(), CHAR_MILESTONES, collectHskBeaten(), collectNewlyUnlockedDrills(), collectRustyReads(), collectStreakMilestone(), collectWelcome(), drillEntry() (+34 more)

### Community 16 - "phoneticsLedger.js"
Cohesion: 0.11
Nodes (36): aggregateStatus(), allMastered(), allMasteredFrom(), basesForTrial(), elementForTrial(), elementPassed(), freshLedger(), INITIAL_SERIES (+28 more)

### Community 17 - "t"
Cohesion: 0.09
Nodes (28): run(), CharDiscCard(), CharMeaningCard(), CollocationCard(), ContextCard(), ClassicPhoneticsDrillCard(), getPhoneticsHeaderLines(), getPhoneticsInstruction() (+20 more)

### Community 18 - "Library.jsx"
Cohesion: 0.06
Nodes (25): MW_DEFS, NOUN_MW, charToInventory(), CharBreakdown(), computeConfusedIds(), Confusables(), ExampleSentences(), GrammarPocket() (+17 more)

### Community 19 - "ensure-audio.mjs"
Cohesion: 0.08
Nodes (36): args, AUDIO_ROOT, chunk(), chunkSize, collectIssues(), describeRefs(), __dirname, ffprobeDurationMs() (+28 more)

### Community 20 - "MainMenu.jsx"
Cohesion: 0.11
Nodes (28): MainMenu(), SlotCounter(), COLLOCATION_PAIRS, FAMILY_DEFS, HSK_GRAMMAR, PARTICLE_GRAMMAR, PREPOSITION_GRAMMAR, getUserRole() (+20 more)

### Community 21 - "speak"
Cohesion: 0.11
Nodes (37): claimPlayback(), getManifest(), getPhoneticsManifest(), hasPhoneticsFoil(), pickChineseVoice(), playFile(), SENTENCE_VOICES, speak() (+29 more)

### Community 22 - "Settings.jsx"
Cohesion: 0.13
Nodes (32): setSessionLength(), TrialBanner(), SyncStep(), getPlan(), isPro(), isTrialing(), paywallEnabled(), trialDaysLeft() (+24 more)

### Community 23 - "ToneGym.jsx"
Cohesion: 0.14
Nodes (30): SOUND_GUIDES, TONE_GUIDES, getSyllableManifest(), hasSyllable(), biasedTrial(), buildFocusedTrial(), buildNeutralToneTrial(), buildPairTrial() (+22 more)

### Community 24 - "pinyinTone.js"
Cohesion: 0.13
Nodes (29): TrainEarButton(), base(), vocab, elementStatus(), APPLY, applyTone(), foldPinyin(), INITIAL_RIMES (+21 more)

### Community 25 - "numberDictation.js"
Cohesion: 0.14
Nodes (29): focusPool(), NEW_MODES, srsFrom(), studiedCard(), vocab, ageItem(), CATEGORY_CORE, dateItem() (+21 more)

### Community 26 - "sendJson"
Cohesion: 0.20
Nodes (23): handler(), handler(), generateJoinCode(), handler(), handler(), handler(), claimOrganizationSeat(), ensureOrganizationForTeacher() (+15 more)

### Community 27 - "mockExam.js"
Cohesion: 0.16
Nodes (31): buildCandidates(), buildCloze(), buildListenChoice(), buildMeasureWord(), buildPickCharacter(), buildPickMeaning(), buildRelated(), buildSection() (+23 more)

### Community 28 - "srs.js"
Cohesion: 0.12
Nodes (28): allocateWeightedReviewCounts(), buildBonusBatch(), buildClassifierChunkCard(), CI_TIE_TOLERANCE, compareDiscoveryFallback(), CORE_MODE_META, CORE_REVIEW_MODES, DISCOVERY_ALLOWED_HSK_LEVELS (+20 more)

### Community 29 - "MockExam.jsx"
Cohesion: 0.10
Nodes (25): ConfirmDialog(), arraysEqual(), advance(), { captured }, clickButtonWith(), mount(), reachReadingSection(), EXAM_BLUEPRINTS (+17 more)

### Community 30 - "saveSnapshots.js"
Cohesion: 0.15
Nodes (26): countSnapshotStudied(), getAdapter(), idbAdapter, isOwnSnapshot(), listProgressSnapshots(), makeId(), memoryAdapter, memoryStore (+18 more)

### Community 31 - "normalizeAccessProfile"
Cohesion: 0.17
Nodes (26): handleBootstrap(), parseListIds(), getPlanFromLookupKey(), readRawBody(), canReceiveMarketing(), hasTrialExpired(), markLifecycleFlag(), sendLifecycleEmail() (+18 more)

### Community 32 - "audit-audio-onsets.mjs"
Cohesion: 0.08
Nodes (23): analyzeRecords(), analyzeSamples(), args, AUDIO_ROOT, buildSentenceRecords(), buildWordRecords(), decodeAudio(), __dirname (+15 more)

### Community 33 - "generate-audio.mjs"
Cohesion: 0.10
Nodes (26): apiRequest(), args, criesOnly, DEFAULT_BATTLE_VOICES, DEFAULT_VOCAB_VOICES, __dirname, dryRun, fixReadings (+18 more)

### Community 34 - "Onboarding.jsx"
Cohesion: 0.11
Nodes (14): SignInButton(), SyncStatus(), TermsPrivacyNote(), BrandMark(), DAILY_TIERS, FIRST_TIER, GOAL_TIER, tierThreshold() (+6 more)

### Community 35 - "Home.jsx"
Cohesion: 0.16
Nodes (20): computeCoverage(), getDailyTier(), dueCount(), forgottenIdsInLevels(), drillSkillColor(), groupNotifications(), Home(), NotificationRow() (+12 more)

### Community 36 - "devDependencies"
Cohesion: 0.07
Nodes (27): eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, jsdom, devDependencies, eslint (+19 more)

### Community 37 - "srs.test.js"
Cohesion: 0.10
Nodes (19): h, IN_SCOPE, studiedReading(), DISCOVERY_PRIORITY_IDS, EXPOSURE_MAX_BONUS_DAYS, getSentenceVarietySalt(), MAX_INTERVAL_DAYS, NEUTRAL_INPUT_SCORE (+11 more)

### Community 38 - "i18n.js"
Cohesion: 0.17
Nodes (23): clearStoredSourceFileHandle(), ensureWritePermission(), getStoredSourceFileHandle(), openHandleDb(), setStoredSourceFileHandle(), TranslationEditor(), ALL_UI_STRING_KEYS, emitOverridesChanged() (+15 more)

### Community 39 - "generate-tale-audio.mjs"
Cohesion: 0.12
Nodes (23): apiKey(), args, __dirname, dryRun, force, loadManifest(), main(), MANIFEST_PATH (+15 more)

### Community 40 - "wordDetailPriority.js"
Cohesion: 0.15
Nodes (19): REGISTER_PAIRS, SEPARABLE_EXAMPLES, SEPARABLE_VERBS, ANTONYM_MAP, FAMILY_MAP, MULTI_MEANING, rebuildIndexes(), SYNONYM_MAP (+11 more)

### Community 41 - "MusicEngine"
Cohesion: 0.18
Nodes (4): getAudioCtx(), loadSfxBuffers(), MusicEngine, stopVoiceRecognition()

### Community 42 - "SoundMap.jsx"
Cohesion: 0.12
Nodes (19): speakSyllable(), accentForSoundStatus(), FINAL_PLAIN, FinalContrastChip(), FIRST_TONES, initialSampleId(), isSandhiPair(), NEUTRAL_PAIR_PATTERNS (+11 more)

### Community 43 - "modeMix.js"
Cohesion: 0.19
Nodes (22): getDrillByMode(), COOLDOWN_STUDY_DAYS, emptyMeta(), ensureModeUnlockedMeta(), GUEST_STAR_HITS, GUEST_STAR_MS, isGuestStar(), isOnCooldown() (+14 more)

### Community 44 - "drills.js"
Cohesion: 0.19
Nodes (20): drillPickerState(), drillReady(), DRILLS, drillsForSkill(), drillState(), drillUnlockAt(), isDrillUnlocked(), LAST_UNLOCK (+12 more)

### Community 45 - "DesktopCommandCenter.jsx"
Cohesion: 0.12
Nodes (19): colTitleStyle, compareHskLevels(), HEAT_LEVELS, hskLabel(), isDueNow(), MindMapColumn(), panelStyle, polarToXY() (+11 more)

### Community 46 - "TeaHouse.jsx"
Cohesion: 0.17
Nodes (20): authHeaders(), speakYun(), Bubble(), congratsFor(), fetchYunReply(), glossDict(), GREETING, HSK_CONGRATS (+12 more)

### Community 47 - "progressSideStores.js"
Cohesion: 0.19
Nodes (20): collectPrefixed(), collectSideProgress(), hydratePrefixed(), isPlainObject(), JSON_KEYS, maxNumberMaps(), mergeBlooms(), mergeDateStringMaps() (+12 more)

### Community 48 - "build-char-frequency.mjs"
Cohesion: 0.10
Nodes (19): all, COVERAGE_CURVE, dest, __dirname, essayFreq, hasToneMark(), hist, list (+11 more)

### Community 49 - "generate-tale-scene-images.mjs"
Cohesion: 0.11
Nodes (20): all, apiKey(), args, __dirname, dryRun, generateImage(), ids, INCOMING (+12 more)

### Community 50 - "SyllableChart.jsx"
Cohesion: 0.14
Nodes (21): applyTone(), foldSyllableKey(), LEGAL_SYLLABLE_LIST, LEGAL_SYLLABLES, legalSyllableBakeList(), PINYIN_FINAL_GROUPS, PINYIN_INITIALS, RAW (+13 more)

### Community 51 - "clearProgressFlow.js"
Cohesion: 0.15
Nodes (17): logEvent(), clearAllProgressSignedIn(), destructiveContext(), ACCOUNT_KEYS, ADAPTIVE, clearAllProgress(), clearKeysWithScopedVariants(), clearOnSignOut() (+9 more)

### Community 52 - "Tales.jsx"
Cohesion: 0.14
Nodes (17): getTaleManifest(), playConversation(), speakTale(), stopConversation(), HSK_FILTERS, loadHighlightUnknown(), loadRead(), Reader() (+9 more)

### Community 53 - "tales.js"
Cohesion: 0.19
Nodes (20): collectNewlyUnlocked(), dismissTalesCard(), getAnnounced(), getLastUnlockTs(), getReadTaleIds(), getReleasedIds(), getTaleReadAt(), getUnseenUnlocked() (+12 more)

### Community 54 - "helpers.js"
Cohesion: 0.24
Nodes (14): advanceStudyCard(), completeOnboarding(), expectHanziBrand(), expectToday(), freshGuest(), goTab(), gradeButton(), grindStudySession() (+6 more)

### Community 55 - "scripts"
Cohesion: 0.10
Nodes (21): scripts, audio:check, audio:qa, audio:repair, audio:reprocess, audit:translations, build, check:api-budget (+13 more)

### Community 56 - "ProductionCard.jsx"
Cohesion: 0.14
Nodes (13): CardSwap(), prefersReducedMotion(), CARD_AUTOPLAY_MS, CARD_ENTER_MS, CARD_HOLD_MS, CARD_LEAVE_MS, CARD_REVEAL_AUTOPLAY_MS, CARD_REVEAL_EXPAND_MS (+5 more)

### Community 57 - "DrillPicker.jsx"
Cohesion: 0.18
Nodes (12): studiedBySkill(), DEFAULT_READY_HINT, drillPickerState(), drillReadyHint(), isDrillContentReady(), vocab, DrillPicker(), SKILL_LABEL (+4 more)

### Community 58 - "account.js"
Cohesion: 0.29
Nodes (16): fetchBackupsForUid(), handleClearProgress(), handleDeleteData(), handleListProgressBackups(), handler(), handleRestoreProgress(), tombstonePayload(), backupDocId() (+8 more)

### Community 59 - "generate-sentence-audio.mjs"
Cohesion: 0.13
Nodes (18): allHsk, args, __dirname, dryRun, force, generateAudio(), getOriginalVoice(), loadManifest() (+10 more)

### Community 60 - "Stats.jsx"
Cohesion: 0.15
Nodes (12): SKILLS, topConfusedPairs(), HelpTip(), easeRadius(), ringPoints(), SkillRadar(), vertex(), HEAT_LABEL_FMT (+4 more)

### Community 61 - "dependencies"
Cohesion: 0.11
Nodes (19): firebase, firebase-admin, hanzi-writer, lucide-react, dependencies, firebase, firebase-admin, hanzi-writer (+11 more)

### Community 62 - "normalize-sentence-audio.mjs"
Cohesion: 0.13
Nodes (14): buildSpeechPostprocessFilter(), postprocessSpeechFile(), probeDurationSec(), SPEECH_POSTPROCESS_DEFAULTS, args, checkOnly, __dirname, dryRun (+6 more)

### Community 63 - "audio-quality-suite.mjs"
Cohesion: 0.13
Nodes (15): args, boundaries, buildDurationCandidates(), countHanziUnits(), countPinyinTokens(), __dirname, duration, ffprobeDurationMs() (+7 more)

### Community 64 - "audit-translation-compliance.mjs"
Cohesion: 0.16
Nodes (16): consonantSkeleton(), __dirname, __filename, getGlossVariants(), isMetaGloss(), NON_LITERAL_TYPES, normalize(), rootDir (+8 more)

### Community 65 - "generate-spanish-localizations.mjs"
Cohesion: 0.18
Nodes (18): cachePath, ensureCache(), examplesPath, extractTranslatedText(), main(), normalizeTranslation(), preserveCase, readJson() (+10 more)

### Community 66 - "main.jsx"
Cohesion: 0.16
Nodes (11): App(), HanziSamurai, MinimalApp, useLegacyUI(), ErrorBoundary, bootstrapStandaloneLaunch(), initSentry(), isStandaloneShell() (+3 more)

### Community 67 - "SentenceBloom.jsx"
Cohesion: 0.16
Nodes (14): stopSpeaking(), creditBloomPractice(), FALLBACK_SEED_IDS, glossDict(), panelStyle(), pickSeeds(), SentenceBloom(), TYPE_ABBR (+6 more)

### Community 68 - "yunMemory.js"
Cohesion: 0.27
Nodes (17): chatKey(), clearFacts(), clearHistory(), eventId(), eventsKey(), factsKey(), loadHistory(), noteHskBeaten() (+9 more)

### Community 69 - "admin/access.js"
Cohesion: 0.23
Nodes (17): ALLOWED_GRANT_VALUES, ALLOWED_RECORDING_TYPES, ALLOWED_ROLE_VALUES, ALLOWED_TIER_VALUES, assertAdminEmail(), buildResponseTarget(), buildSentenceKey(), coerceMillis() (+9 more)

### Community 70 - "useViewport"
Cohesion: 0.17
Nodes (9): TYPE_STYLES, HskPill(), LEVEL_COLOR, ListeningCard(), useViewport(), WordMeta(), WordTypePill(), pickAppearsIn() (+1 more)

### Community 71 - "Admin.jsx"
Cohesion: 0.18
Nodes (14): Admin(), badgeAccent(), DURATION_OPTIONS, durationLabel(), expiresLabel(), GRANT_PRO, isGiftOrPaid(), LicenseBadge() (+6 more)

### Community 72 - "streak.js"
Cohesion: 0.27
Nodes (15): getActiveSaveKey(), getScopedStorageKey(), addDailyMinutes(), DAILY_WORD_GOAL_DEFAULT, getCatchUpWords(), getDailyProgress(), getDailyWordProgress(), getStreak() (+7 more)

### Community 73 - "teaHouseContext.js"
Cohesion: 0.22
Nodes (15): buildVocabContext(), card(), detectProducedWords(), isMature(), isProductionReady(), isWeak(), SPEAK_SKILLS, startOfToday() (+7 more)

### Community 74 - "audit-audio-boundaries.mjs"
Cohesion: 0.17
Nodes (15): analyzeSamples(), args, AUDIO_ROOT, buildSentenceRecords(), buildWordRecords(), decodeAudio(), __dirname, hskRaw (+7 more)

### Community 75 - "_classify_transitivity.mjs"
Cohesion: 0.15
Nodes (16): classifyVerb(), counts, __dirname, isSeparableVerb(), results, samples, SEED_VI, SEED_VT (+8 more)

### Community 76 - "generate-syllable-audio.mjs"
Cohesion: 0.15
Nodes (14): args, buildJobs(), chartOnly, __dirname, dryRun, gymOnly, incremental, main() (+6 more)

### Community 77 - "vocabData.js"
Cohesion: 0.18
Nodes (10): TOPIC_DEFS, ANTONYM_PAIRS, ensureFullVocab(), ensureHskLevels(), loadedLevels, TOPIC_MAP, WordCombinations(), combinationsFor() (+2 more)

### Community 78 - "VOCAB_BY_ID"
Cohesion: 0.15
Nodes (10): VOCAB_BY_ID, dueScore(), PREVIEW_SKILLS, previewSessionWords(), entry(), idsByHsk, track(), now (+2 more)

### Community 79 - "progressGuard.js"
Cohesion: 0.29
Nodes (14): evaluateProgressShrink(), guardCloudPush(), hwmStorageKey(), isAutomatedDestructiveBlocked(), isLocalHostname(), LOCAL_HOSTNAMES, nextProgressMark(), num() (+6 more)

### Community 80 - "TalesReader.jsx"
Cohesion: 0.21
Nodes (11): TalesReader(), TalesLocked(), TaleSceneImage(), getPinyinPref(), isKnown(), isUnlocked(), knownShare(), setPinyinPref() (+3 more)

### Community 81 - "GrammarRules.jsx"
Cohesion: 0.28
Nodes (9): HSK_GRAMMAR_ES, GrammarRules(), RuleDetail(), getUiLanguage(), grammarUiLabels(), localizeGrammarRule(), normalizeUiLanguage(), UI_LABELS (+1 more)

### Community 82 - "pathProgress.js"
Cohesion: 0.29
Nodes (13): clearPathDone(), getPathDone(), markPathStepDone(), PATH_CHAR_MARKS, PATH_MIN_STUDY_CARDS, progressKey(), read(), readProgress() (+5 more)

### Community 83 - "TierEmblem.jsx"
Cohesion: 0.17
Nodes (10): BIG, CHINA_RED, FLAG_BIG_STAR, FLAG_SMALL_STARS, RANK_ICON_SRC, RANK_IDS, SMALL, STAR_GOLD (+2 more)

### Community 84 - "_lib/access.js"
Cohesion: 0.30
Nodes (14): lookupTargetByEmail(), buildAccessGrantUpdates(), consumePendingAccessGrant(), DEFAULT_ADMIN_EMAILS, ensureUserProfileServer(), getPendingAccessGrantByEmail(), getPendingAccessGrantRef(), getSeatLimitForPlan() (+6 more)

### Community 85 - "marketing.js"
Cohesion: 0.31
Nodes (13): buildBrevoAttributes(), brevoEnabled(), brevoFetch(), createDoubleOptInContact(), hasBrevoConfig(), sendTransactionalTemplate(), upsertBrevoContact(), handleConfirm() (+5 more)

### Community 86 - "convert-hsk-vocab.mjs"
Cohesion: 0.14
Nodes (14): byLevel, clusterAndShuffle(), __dirname, firstChars, hsk1, levelCounts, lines, outPath (+6 more)

### Community 87 - "generate-phonetics-audio.mjs"
Cohesion: 0.17
Nodes (12): args, buildFoils(), __dirname, dryRun, incremental, main(), md5(), NATIVE_VOICES (+4 more)

### Community 88 - "toneDrills.js"
Cohesion: 0.28
Nodes (12): ALL_SYLLABLE_IDS, CONTOUR, INITIALS, patternFromPinyin(), syllableTone(), TONE_MARK, PAIR_PATTERNS, soundSetAllIds() (+4 more)

### Community 89 - "HanziSamurai.word-modal.smoke.test.jsx"
Cohesion: 0.15
Nodes (4): createSkillCard(), createStudiedEntry(), seedGuestSave(), GUEST_SAVE_KEY

### Community 90 - "teacherDemoData.js"
Cohesion: 0.16
Nodes (13): buildDemoSrsData(), CONFUSE_PAIRS_1, CONFUSE_PAIRS_2, DEMO_SRS_JAMES, DEMO_SRS_LI_WEI, DEMO_SRS_MARIA, DEMO_STUDENTS, emptyCard() (+5 more)

### Community 91 - "sentence-audio.mjs"
Cohesion: 0.14
Nodes (11): args, __dirname, exact, limit, manifest, MANIFEST_PATH, normalizedQuery, play (+3 more)

### Community 92 - "StudentDrilldown.jsx"
Cohesion: 0.19
Nodes (10): COLORS, HskReadinessBar(), ConfusablePairsList(), hexPoints(), polarToXY(), ReceptiveVsProductive(), SKILL_COLORS, SKILL_HANZI (+2 more)

### Community 93 - "Sounds.jsx"
Cohesion: 0.26
Nodes (12): patternLabel(), SOUND_SETS, focusTrainLabel(), reinforceLabel(), InventoryLegend(), inventoryLegendItems(), consumeSuggestion(), TONE_GYM_UNITS (+4 more)

### Community 94 - "pickPool"
Cohesion: 0.15
Nodes (9): isFocusDrillEligible(), NEWCOMER_MODES, pickPool(), hsk1, now, forgottenCard(), hsk1, makeForgottenSrsMap() (+1 more)

### Community 95 - "append-tales-2.mjs"
Cohesion: 0.15
Nodes (10): existing, H2I, HSK, NEW, path, report, root, stories (+2 more)

### Community 96 - "append-tales-3.mjs"
Cohesion: 0.15
Nodes (10): existing, H2I, HSK, NEW, path, report, root, stories (+2 more)

### Community 97 - "find-missing-chars.mjs"
Cohesion: 0.15
Nodes (12): additions, bdBlock, bdStart, charMeanings, charToWords, __dirname, jsx, missingWords (+4 more)

### Community 98 - "OnboardingFlow.jsx"
Cohesion: 0.19
Nodes (9): FAKE_PROFILE, FAKE_SKILL_COLORS, fakePolyStr, OnboardingFlow(), rHexPoints(), rPolarToXY(), s, Screen3() (+1 more)

### Community 99 - "segmentSentence"
Cohesion: 0.27
Nodes (8): HANZI_TO_IDS, blankAnchorTokens(), analyzeSentence(), isCjk(), maxLenCache, maxWordLen(), segmentSentence(), studyEverything()

### Community 100 - "isMultiEntry"
Cohesion: 0.24
Nodes (13): adjustQualityForSpeed(), ALL_SKILLS, applyCrossWordBonus(), applyExposureCredit(), collectOrthographicNeighbours(), healSrsCard(), healSrsIntervals(), isMultiEntry() (+5 more)

### Community 101 - "generate-music.mjs"
Cohesion: 0.18
Nodes (10): args, __dirname, generateAll, generateTrack(), main(), OUTPUT_DIR, promptOverride, ROOT (+2 more)

### Community 102 - "generate-sfx.mjs"
Cohesion: 0.18
Nodes (10): args, __dirname, generateAll, generateSfx(), main(), OUTPUT_DIR, promptOverride, ROOT (+2 more)

### Community 103 - "belts.js"
Cohesion: 0.33
Nodes (8): beltFor(), BELTS, clearBeltWins(), getBeltWins(), readAll(), recordBeltWin(), writeAll(), DrillTile()

### Community 104 - "assign-topics.mjs"
Cohesion: 0.18
Nodes (10): assign(), __dirname, sorted, TOPIC_DEFS, topicCounts, topicDefsPath, topicMap, unassignedWords (+2 more)

### Community 105 - "compute-drill-ladder.mjs"
Cohesion: 0.18
Nodes (9): baselines, drillsPath, gaps, here, milestones, plan, problems, ranked (+1 more)

### Community 106 - "Study.newcomer.test.jsx"
Cohesion: 0.22
Nodes (5): STARTER_WORD_IDS, byId, hsk1, hsk1Ids, NOW

### Community 107 - "classCap.js"
Cohesion: 0.38
Nodes (9): applyClassLevel(), clearClassState(), effectiveStudyLevels(), getClassLevel(), hasClassLevelOverride(), markClassLevelOverride(), readInt(), resetClassCap() (+1 more)

### Community 108 - "blooms.js"
Cohesion: 0.36
Nodes (8): WordBlooms(), addBloom(), bloomsForWord(), deleteBloom(), loadBlooms(), persist(), saveBloom(), splitAdded()

### Community 109 - "index.js"
Cohesion: 0.18
Nodes (5): useGameStore, usePlayerStore, useSettingsStore, useSrsStore, useUiStore

### Community 110 - "GrammarSrs.js"
Cohesion: 0.35
Nodes (8): getGrammarCard(), isGrammarDue(), loadGrammarSrs(), markGrammarShown(), pickGrammarCard(), saveGrammarSrs(), updateGrammarCard(), sm2Update()

### Community 111 - "VocabSelectors.js"
Cohesion: 0.27
Nodes (7): ADVANCED_GRAMMAR_PATTERNS, classifySentenceComplexity(), computeHskCoverage(), filterSentencesByLevel(), _getVocab(), pickBestSentence(), _segmentSentence()

### Community 112 - "checkAiEntitlement"
Cohesion: 0.31
Nodes (8): aiGatingEnabled(), capFor(), checkAiEntitlement(), dayKey(), truthy(), fake, FREE_DOC, PRO_DOC

### Community 113 - "add-conversational-vocab.cjs"
Cohesion: 0.20
Nodes (8): added, existing, existingIds, FILE, fs, NEW, path, vocab

### Community 114 - "analyze-story-senses.mjs"
Cohesion: 0.22
Nodes (9): formCounts, HANZI_TO_IDS, isCjk(), MAX_LEN, root, segment(), STORIES, VOCAB (+1 more)

### Community 115 - "generate-breakdowns.mjs"
Cohesion: 0.20
Nodes (9): breakdowns, charMeanings, __dirname, lines, multiCharWords, OVERRIDES, ROOT, SUPPLEMENT (+1 more)

### Community 116 - "seed-dummy-students.js"
Cohesion: 0.27
Nodes (8): buildSrsData(), db, DUMMY_USERS, makeSkillCard(), makeSrsEntry(), seed(), SEED_WORDS, SKILLS

### Community 117 - "translation-consistency.mjs"
Cohesion: 0.22
Nodes (8): byHsk, ex, flags, forms(), IRREG, present(), STOP, vocab

### Community 118 - "validate-distractors.mjs"
Cohesion: 0.22
Nodes (9): ALL_VOCAB, BANK, BY_ID, __dirname, errors, isSynonym(), primaryMeaning(), ROOT (+1 more)

### Community 119 - "validate-stories.mjs"
Cohesion: 0.22
Nodes (8): HANZI_TO_IDS, isCjk(), MAX_LEN, root, segment(), STORIES, VOCAB, VOCAB_BY_ID

### Community 120 - "postApi"
Cohesion: 0.38
Nodes (6): AudioDebugFlagButton(), enrollByCode(), JoinClass(), StudentPortal(), buildHeaders(), postApi()

### Community 122 - "mockExam.test.js"
Cohesion: 0.22
Nodes (7): allItems(), gradeItem(), PASS_RATIO, scoreExam(), LEVELS, SEEDS, VOCAB_BY_ID

### Community 123 - "sentenceVocab.js"
Cohesion: 0.40
Nodes (8): getLoadedSentenceVocab(), getSentenceVocab(), getSentenceVocabIndex(), isSentenceVocabLoaded(), loadSentenceVocabRaw(), preloadSentenceVocab(), sentenceKey(), __setLoadedSentenceVocabForTest()

### Community 124 - "taleSceneArt.js"
Cohesion: 0.33
Nodes (9): topicMeta(), buildTaleSceneArt(), scoreLine(), taleSceneBackground(), taleSceneCaption(), taleSceneProps(), taleSpeakers(), TOPIC_BG (+1 more)

### Community 125 - "package.json"
Cohesion: 0.22
Nodes (8): author, description, homepage, license, name, private, type, version

### Community 126 - "add-conversational-sentences.cjs"
Cohesion: 0.22
Nodes (8): added, data, FILE, fs, NEW, path, s(), loadSentences()

### Community 127 - "generate-measure-words.mjs"
Cohesion: 0.25
Nodes (8): assignByPattern(), data, EXPLICIT, mapping, MW, nouns, SKIP_IDS, sorted

### Community 128 - "index-sentence-vocab.mjs"
Cohesion: 0.33
Nodes (8): buildHanziToIds(), __dirname, __filename, indexSentence(), isCjk(), loadJson(), main(), rootDir

### Community 130 - "SkillRadarHome.jsx"
Cohesion: 0.36
Nodes (8): dataPoints(), hexPoints(), polarToXY(), SKILL_COLORS, SKILL_HANZI, SKILL_LABELS, SkillRadarHome(), SKILLS

### Community 131 - "radicals.js"
Cohesion: 0.28
Nodes (7): CHAR_COMPONENTS_OF, CHAR_TO_RADICALS, getRadicalsForChar(), RADICAL_DEFS, SpotRadicalCard(), radicalForWord(), RadicalRecallCard()

### Community 132 - "tierEmblemPaths.js"
Cohesion: 0.22
Nodes (8): ALLIGATOR_PATH, DRAGON_PATH, EMBLEMS, LOCKED_LAYERS, LOCKED_PATH, MONK_PATH, PANDA_PATH, SNAKE_PATH

### Community 134 - "ErrorPatternEngine.js"
Cohesion: 0.39
Nodes (7): errorPairBoost(), getErrorPairWordIds(), getLearnedPairs(), hasLearnedPair(), loadErrorPairs(), recordErrorPair(), saveErrorPairs()

### Community 135 - "SessionVariability.js"
Cohesion: 0.25
Nodes (4): batchUrgencyScore(), DRILL_TYPES, reorderBatchesByPersonality(), SESSION_PERSONALITIES

### Community 136 - "add-spanish-hsk1.js"
Cohesion: 0.25
Nodes (7): __dirname, fs, missing, result, SPANISH, vocab, VOCAB_PATH

### Community 137 - "append-tales.mjs"
Cohesion: 0.25
Nodes (6): existing, NEW, path, root, stories, toAdd

### Community 138 - "validate-tale.mjs"
Cohesion: 0.29
Nodes (7): analyze(), HANZI_TO_IDS, HSK_OF, root, segment(), stories, VOCAB

### Community 139 - "ListeningCard.jsx"
Cohesion: 0.36
Nodes (6): getToneNum(), getToneNumber(), PinyinWithToneColors(), splitPinyin(), TONE_BG, TONE_COLORS

### Community 140 - "Study.smart-mix-variety.test.jsx"
Cohesion: 0.25
Nodes (3): hsk1, NOW, VOCAB_BY_ID

### Community 141 - "segmentSentence"
Cohesion: 0.43
Nodes (6): sanitizeCorrection(), isHanzi(), isPunct(), readingStats(), segmentSentence(), dict

### Community 142 - "orderComprehensibleSentences"
Cohesion: 0.32
Nodes (8): comprehensibleInputScore(), countOccurrences(), leadingGroupSize(), orderComprehensibleSentences(), pickSentenceShadowSentence(), rotateLeadingGroup(), scoreSentenceByIndex(), varietyHash()

### Community 144 - "split-vocab.mjs"
Cohesion: 0.29
Nodes (6): all, hsk1, hsk2, hsk3, outDir, root

### Community 145 - "Home.hero-swap.test.jsx"
Cohesion: 0.43
Nodes (4): freshSnapshot(), render(), clearToneWarmupDone(), markToneWarmupDone()

### Community 147 - "tale-prompt-from-story.mjs"
Cohesion: 0.60
Nodes (5): buildTalePrompt(), formatCast(), inferSetting(), pickVisualBeats(), visualScore()

### Community 148 - "TeaHouse.unmount.test.jsx"
Cohesion: 0.33
Nodes (3): saveHistory, speakYun, stopSpeaking

### Community 149 - "StudyEngine.js"
Cohesion: 0.53
Nodes (5): drillTypeToSkill(), getCardUrgency(), rateCard(), RATING_LABELS, recordConfusion()

### Community 150 - "check-api-function-budget.mjs"
Cohesion: 0.40
Nodes (3): API, files, rel

### Community 151 - "generate-icons.mjs"
Cohesion: 0.40
Nodes (3): configs, __dirname, outDir

### Community 152 - "import-session-scenes.mjs"
Cohesion: 0.40
Nodes (4): args, importArgs, pairs, ROOT

### Community 153 - "import-tale-scene.mjs"
Cohesion: 0.40
Nodes (4): args, __dirname, incoming, root

### Community 154 - "process-icon.mjs"
Cohesion: 0.40
Nodes (4): __dirname, maskBuf, outDir, stdBuf

### Community 155 - "highlightWordInSentence"
Cohesion: 0.70
Nodes (4): findSplitHighlight(), findWordIndex(), highlightWordInSentence(), isChineseChar()

### Community 156 - "build-char-components.mjs"
Cohesion: 0.50
Nodes (3): __dirname, r, root

## Knowledge Gaps
- **774 isolated node(s):** `GAME_PROMPTS`, `MODE_HINT`, `_hits`, `PRICE_LOOKUP_TO_PLAN`, `DEFAULT_ADMIN_EMAILS` (+769 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `chunk()` connect `ensure-audio.mjs` to `pinyinTone.js`, `normalizeAccessProfile`?**
  _High betweenness centrality (0.036) - this node is a cross-community bridge._
- **Why does `splitPinyinSyllables()` connect `pinyinTone.js` to `Study.jsx`, `ensure-audio.mjs`?**
  _High betweenness centrality (0.033) - this node is a cross-community bridge._
- **Why does `t()` connect `t` to `HanziSamurai.jsx`, `OnboardingFlow.jsx`, `SkillRadarHome.jsx`, `TeacherMode.jsx`, `Home.jsx`, `drillCards.jsx`, `i18n.js`, `assign-topics.mjs`, `generate-distractors.mjs`, `Library.jsx`, `MainMenu.jsx`, `Tales.jsx`, `ToneGym.jsx`, `postApi`, `StudentDrilldown.jsx`?**
  _High betweenness centrality (0.032) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `HanziSamurai()` (e.g. with `getRadicalsForChar()` and `t()`) actually correct?**
  _`HanziSamurai()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Are the 10 inferred relationships involving `t()` (e.g. with `run()` and `assign()`) actually correct?**
  _`t()` has 10 INFERRED edges - model-reasoned connections that need verification._
- **What connects `GAME_PROMPTS`, `MODE_HINT`, `_hits` to the rest of the system?**
  _774 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `charLedger.js` be split into smaller, more focused modules?**
  _Cohesion score 0.053296703296703295 - nodes in this community are weakly interconnected._