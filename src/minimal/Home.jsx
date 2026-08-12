/* global __BUILD_HASH__, __BUILD_DATE__ */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  dueCount,
  refreshIdsInLevels,
  HSK_BEAT_RATIO,
  HSK_TOTALS,
  currentHskTarget,
  everStudied,
  isWordLearned,
  isWordSeen,
  learningStockStats,
} from './data.js';
import { allowedHskLevels, paywallEnabled, isTrialing, isTrialEnded, trialDaysLeft } from './plan.js';
import { loadBlooms } from '../utils/blooms.js';
import SkillRadar from './SkillRadar.jsx';
import DrillPicker from './DrillPicker.jsx';
import DrillTile from './DrillTile.jsx';
import { getDrill, drillSkillColor, pickFeaturedDrills, unlockedLiveDrills } from './drills.js';
import { isDrillContentReady } from './drillContentReady.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { isToneWarmupDone } from './toneWarmup.js';
import { getPathDone } from './pathProgress.js';
import { beltFor, getBeltWins } from './belts.js';
import { getDailyTier, FIRST_TIER } from './dailyTiers.js';
import HelpTip from './HelpTip.jsx';
import TierEmblem from './TierEmblem.jsx';
import EmptyRankBadge from './EmptyRankBadge.jsx';
import { FeedbackTrigger } from './FeedbackFab.jsx';
import { getClassLevel } from './classCap.js';
import { useListNav } from './keyboard/useListNav.js';
import {
  masterySummary,
  takeSuggestions,
  consumeSuggestion,
  syllableStatuses,
} from './phoneticsLedger.js';
import { ALL_VOCAB, VOCAB_BY_ID, ensureHskLevels } from '../constants/vocabData.js';
import { buildCompoundExposureSet, charStatus, readLedger as readCharLedger } from './charLedger.js';
import { splitPinyinSyllables, stripTones } from './pinyinTone.js';
import { getTodayPathSteps } from './todayPath.js';
import { useUiLanguage } from './useUiLanguage.js';
import {
  funnelFromBreakdown,
  hskCampaignFromBreakdown,
  stackedBarPercents,
  funnelSelectedCount,
  campaignGoalCopy,
  todayEffortCopy,
  soundStageFromEvidence,
  globalDomainProgress,
} from './homeProgress.js';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { grammarRuleStrength, isGrammarRuleUnlocked } from './grammarTruth.js';


function blankBreakdown() {
  return { learned: 0, learning: 0, linedUp: 0, unseen: 0 };
}

/**
 * Short Confucian lines on learning — one per calendar day under the Today title.
 * Keep translations plain and practice-facing (not academic footnotes).
 */
const LEARNING_SAYINGS = [
  { zh: '学而时习之', en: 'Learn and practise often' },
  { zh: '温故而知新', en: 'Review the old to know the new' },
  { zh: '学而不思则罔', en: 'Learn without thinking, and you stay lost' },
  { zh: '思而不学则殆', en: 'Think without learning, and you wear out' },
  { zh: '三人行，必有我师', en: 'Among three, one can teach me' },
  { zh: '敏而好学，不耻下问', en: 'Keen to learn, never too proud to ask' },
  { zh: '知之者不如好之者', en: 'To love learning beats only knowing' },
  { zh: '学如不及，犹恐失之', en: 'Study as if you might never catch up' },
  { zh: '日知其所亡', en: 'Each day, notice what you still lack' },
  { zh: '博学而笃志', en: 'Learn widely, hold purpose firm' },
  { zh: '切问而近思', en: 'Ask closely, think on what is near' },
  { zh: '有朋自远方来，不亦乐乎', en: 'A friend from afar — is that not joy?' },
  { zh: '过则勿惮改', en: 'When wrong, do not fear to change' },
  { zh: '不怨天，不尤人', en: 'Blame neither heaven nor others' },
];

/** HSK-level grammar rules → same four funnel buckets as meanings/chars/sounds. */
function focusGrammarBreakdown(hskLevel, studiedWordCount, allowedHsk) {
  const rules = HSK_GRAMMAR.filter((r) => Number(r.hsk) === Number(hskLevel));
  const b = blankBreakdown();
  for (const rule of rules) {
    const strength = grammarRuleStrength(rule.id);
    if (strength === 'learned') b.learned += 1;
    else if (strength === 'learning' || strength === 'refresh') b.learning += 1;
    else if (strength === 'seen' || isGrammarRuleUnlocked(rule, studiedWordCount, allowedHsk)) {
      b.linedUp += 1;
    } else {
      b.unseen += 1;
    }
  }
  return b;
}

// These three inventories deliberately share the same four stages, but each
// has an honest unit: meanings are focus-level words, Characters are its unique
// glyphs, and Sounds are its distinct pinyin syllables. A word that has lapsed
// is still "learning" here; the dashboard should reflect its durable progress,
// while Today's Path carries the actionable refresh work.
function focusBreakdowns(vocab, srsMap) {
  const meanings = blankBreakdown();
  for (const word of vocab) {
    const card = srsMap?.[word.id];
    if (isWordLearned(card)) meanings.learned += 1;
    else if (everStudied(card)) meanings.learning += 1;
    else if (isWordSeen(card)) meanings.linedUp += 1;
    else meanings.unseen += 1;
  }

  const characters = blankBreakdown();
  const glyphs = new Set(vocab.flatMap((word) => (
    [...String(word.hanzi || '')].filter((char) => /[\u4e00-\u9fff]/.test(char))
  )));
  const charLedger = readCharLedger();
  const compoundExposure = buildCompoundExposureSet(srsMap);
  for (const char of glyphs) {
    const status = charStatus(char, srsMap, charLedger, compoundExposure);
    if (status === 'learned') characters.learned += 1;
    else if (status === 'learning') characters.learning += 1;
    else if (status === 'exposed') characters.linedUp += 1;
    else characters.unseen += 1;
  }

  // Sounds: toneless bases that appear in focus-level vocab. Progress is painted
  // from everyday study exposure + listening/phonetics tracks + Tone Gym — gym
  // alone under-counted real hearing progress (see soundStageFromEvidence).
  const soundWords = new Map();
  for (const word of vocab) {
    for (const raw of splitPinyinSyllables(word.pinyin)) {
      const base = stripTones(raw);
      if (!base) continue;
      if (!soundWords.has(base)) soundWords.set(base, []);
      soundWords.get(base).push(word);
    }
  }
  const sounds = blankBreakdown();
  const statuses = syllableStatuses(soundWords.keys());
  for (const [base, words] of soundWords) {
    const stage = soundStageFromEvidence({
      gymStatus: statuses.get(base),
      carrierCards: words.map((word) => srsMap?.[word.id]),
      isWordSeen,
      everStudied,
      isWordLearned,
    });
    if (stage === 'learned') sounds.learned += 1;
    else if (stage === 'learning') sounds.learning += 1;
    else if (stage === 'met') sounds.linedUp += 1;
    else sounds.unseen += 1;
  }

  return { meanings, characters, sounds };
}

/** One domain row: label + stacked funnel bar + compact counts. */
function DomainFunnelRow({
  label,
  accent,
  funnel,
  showBar,
  onClick,
  ready = true,
  selectedStages = null,
}) {
  const pct = stackedBarPercents(funnel || {});
  // Legend multi-select drives X in X/Y (default Learning+Learned). Full bar still paints all layers.
  const selectedN = selectedStages
    ? funnelSelectedCount(funnel, selectedStages)
    : (funnel?.learned ?? 0);
  return (
    <button
      type="button"
      className="mn-domain-funnel mn-pressable"
      onClick={() => onClick?.()}
      disabled={!onClick}
      style={{ '--mn-domain-accent': accent }}
    >
      <span className="mn-domain-funnel-label">{label}</span>
      <span className="mn-domain-funnel-track" aria-hidden="true">
        <span className="mn-domain-funnel-layer is-met" style={{ width: showBar ? `${pct.metPct}%` : '0%' }} />
        <span className="mn-domain-funnel-layer is-working" style={{ width: showBar ? `${pct.workingPct}%` : '0%' }} />
        <span className="mn-domain-funnel-layer is-learned" style={{ width: showBar ? `${pct.learnedPct}%` : '0%' }} />
      </span>
      <span className="mn-domain-funnel-n">
        {ready
          ? <><strong>{selectedN}</strong>/{funnel?.total ?? 0}</>
          : '—'}
      </span>
    </button>
  );
}

// Build watermark — git short-hash + build date, both stamped at build time
// (see vite.config.js `define`). Falls back to 'dev' on `vite dev`, where the
// constants may be absent.
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
const BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';

// Compact relative time for a notification's timestamp ("now", "3h", "2d").
function timeAgo(ts) {
  if (!ts) return '';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return 'now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d`;
  const w = Math.floor(d / 7);
  return `${w}w`;
}

// One row in the Today notifications log. Compact: a kind-tinted glyph chip, the
// title + one-line body, an unread dot, and a relative timestamp. Rows with a
// `nav` target are tappable (chevron) and jump to the unlocked item; pure
// celebrations (a streak milestone) render as a quiet, non-tappable line.
function NotificationRow({ note, onClick, showTime = true, index, active = false }) {
  // Drill-unlock icons always take their drill's skill colour (matching the
  // All-drills menu), derived at render so entries logged before this — which
  // baked a single hardcoded colour — display correctly too.
  const accent = (note.kind === 'drill-unlock' && note.nav?.id)
    ? drillSkillColor(getDrill(note.nav.id))
    : (note.accent || 'var(--mn-text-2)');
  const clickable = !!note.nav;
  const unread = !note.read;
  return (
    <button
      className={[
        clickable ? 'mn-row mn-row-tap mn-pressable' : 'mn-row',
        unread ? 'mn-notif-row-unread' : '',
      ].filter(Boolean).join(' ')}
      data-notif-index={index}
      style={{
        width: '100%', cursor: clickable ? 'pointer' : 'default', opacity: note.read ? 0.7 : 1,
        // Keyboard highlight — a tint outline layered over the row's own styling.
        ...(active ? { outline: '2px solid var(--mn-tint)', outlineOffset: -2 } : {}),
      }}
      onClick={clickable ? onClick : undefined}
      disabled={!clickable}
    >
      {/* Unread rail — a 3px accent edge so unread vs read is legible at a glance
          across a long run of similar rows, beyond the title weight + dot. */}
      <span aria-hidden="true" style={{
        width: 3, alignSelf: 'stretch', flexShrink: 0, borderRadius: 999,
        margin: '-2px 0', background: unread ? accent : 'transparent',
      }} />
      <div
        className={note.glyphHanzi ? 'mn-hanzi' : undefined}
        style={{
          width: 32, height: 32, borderRadius: 8, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `color-mix(in oklab, ${accent} ${unread ? 20 : 12}%, transparent)`,
          color: accent, fontSize: 17, fontWeight: 400,
        }}
      >{note.glyph}</div>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <span style={{
          display: 'block',
          fontSize: 14, fontWeight: note.read ? 500 : 600,
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>{note.title}</span>
        <div className="mn-caption" style={{
          marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>{note.body}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        {/* Timestamp repeats heavily on a fresh account (a burst of unlocks all
            stamped the same minute), so it's only shown on the first row of each
            time-group — see groupNotifications. Quiet, monospaced, tertiary. */}
        {showTime && (
          <span className="mn-caption mn-mono" style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>{timeAgo(note.ts)}</span>
        )}
        {clickable && <Chevron />}
      </div>
    </button>
  );
}

// Bucket notifications into coarse date groups for a scannable log.
// Labels stay unique from the page title "Today" and the nav tab (a11y + clarity).
// Order is preserved (newest-first). Within a group, the timestamp is shown only
// on the first row, since a burst of unlocks share the same stamp.
function groupNotifications(list) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86400000;
  const labelFor = (ts) => {
    if (!ts || ts >= startOfToday) return 'Updates today';
    if (ts >= startOfYesterday) return 'Yesterday';
    return 'Earlier';
  };
  const groups = [];
  let cur = null;
  for (const note of list) {
    const label = labelFor(note.ts);
    if (!cur || cur.label !== label) {
      cur = { label, items: [] };
      groups.push(cur);
    }
    cur.items.push(note);
  }
  return groups;
}

export default function Home({ snapshot, progressReady = true, onStudy, onDailySession, onBloom, onToneGym, onNotebookCopy, onOpenSettings, onStartTour, onOpenFeedback, isDesktop,
                               notifications = [], onOpenNotification, onMarkAllRead,
                               onUpgrade, overlayOpen = false, onOpenLibrary, onOpenCharacters, onOpenSounds, onOpenGrammar }) {
  const { t } = useUiLanguage();
  const { srsMap } = snapshot;
  // Hero funnel lens: multi-select chips drive X in each domain’s X/Y.
  // Default Learning + Learned (digestion view), not Met-only expansion.
  const [funnelLens, setFunnelLens] = useState(() => new Set(['learned', 'learning']));
  const toggleFunnelLens = (stage) => {
    setFunnelLens((prev) => {
      const next = new Set(prev);
      if (next.has(stage)) {
        if (next.size <= 1) return prev; // keep at least one selected
        next.delete(stage);
      } else {
        next.add(stage);
      }
      return next;
    });
  };
  const studiedEverCount = snapshot.studiedEverCount ?? snapshot.studiedCount ?? 0;
  // Count only forgotten words the learner can actually refresh right now
  // (their allowed, paywall-aware HSK levels) so this CTA's number matches the
  // session it opens — pickPool intersects the refresh pool with the same
  // allowed levels. snapshot.forgottenCount spans all of HSK 1–3 and would
  // otherwise promise words the session can't include ("nothing to refresh").
  const forgottenCount = refreshIdsInLevels(srsMap, allowedHskLevels(snapshot.hsk)).length;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
    percentage: snapshot.daily?.percentage ?? 0,
    remaining: snapshot.daily?.remaining ?? (snapshot.daily?.goal ?? 20) - (snapshot.daily?.current ?? 0),
  };
  // Daily rank ladder for the day (蛇 → 龙). Falls back to a fresh
  // compute if an older snapshot lacks the field.
  const tier = snapshot.daily?.tier ?? getDailyTier(daily.current, daily.goal);
  // Before the first rank of the day the seal is empty (ghost + progress arc).
  // 蛇 unlocks at 0.5× the daily goal — empty slot invites filling it.
  const notStarted = !tier.current;
  const heroColor = notStarted ? 'var(--mn-text-3)' : tier.current.color;
  // Progress toward the next unearned crest (snake while empty).
  const rankToward = useMemo(() => {
    if (tier.current) return null;
    const need = Math.max(1, tier.nextThreshold || tier.toNext || 1);
    const have = Math.max(0, daily.current);
    return {
      progress: Math.min(1, have / need),
      toNext: Math.max(0, need - have),
      next: tier.next || FIRST_TIER,
    };
  }, [tier.current, tier.nextThreshold, tier.toNext, tier.next, daily.current]);
  // Right hero ring — every met meaning (seen, learning, or learned) fills the
  // light-blue arc; untouched meanings stay dark on the track.
  // Home normally starts with HSK 1 bundled. A learner focused on a later level
  // needs that level's exact vocabulary before the three breakdown cards can
  // truthfully use its own denominator.
  const [focusVocabVersion, setFocusVocabVersion] = useState(0);
  const hsk = useMemo(() => {
    const discovered = snapshot.discoveredByHskLevel || { 1: 0, 2: 0, 3: 0 };
    const level = snapshot.activeHskFocus
      || currentHskTarget(srsMap, snapshot.hskFocusLevel);
    const total = HSK_TOTALS[level] || 0;
    const discoveredCount = Math.min(discovered[level] || 0, total);
    return {
      level,
      total,
      discovered: discoveredCount,
      value: total > 0 ? discoveredCount / total : 0,
    };
  }, [snapshot.discoveredByHskLevel, snapshot.activeHskFocus, snapshot.hskFocusLevel, srsMap, focusVocabVersion]);
  useEffect(() => {
    let cancelled = false;
    ensureHskLevels([hsk.level]).then(() => {
      if (!cancelled) setFocusVocabVersion((version) => version + 1);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [hsk.level]);
  const territoryBreakdowns = useMemo(() => {
    const focusVocab = ALL_VOCAB.filter((word) => word.hsk === hsk.level);
    return focusBreakdowns(focusVocab, srsMap);
  }, [hsk.level, srsMap, focusVocabVersion]);
  const grammarBreakdown = useMemo(() => {
    const studied = snapshot.itemsStudied ?? studiedEverCount;
    return focusGrammarBreakdown(hsk.level, studied, allowedHskLevels(snapshot.hsk));
  }, [hsk.level, snapshot.itemsStudied, studiedEverCount, snapshot.hsk]);
  const hskNextLevel = hsk.level < 3 ? hsk.level + 1 : null;
  const campaign = useMemo(
    () => hskCampaignFromBreakdown(territoryBreakdowns.meanings, hsk.total, HSK_BEAT_RATIO),
    [territoryBreakdowns.meanings, hsk.total],
  );
  const domainFunnels = useMemo(() => ({
    meanings: funnelFromBreakdown(territoryBreakdowns.meanings, hsk.total),
    // Characters / Sounds / Grammar: denominator is their own inventory at this HSK.
    characters: funnelFromBreakdown(territoryBreakdowns.characters),
    sounds: funnelFromBreakdown(territoryBreakdowns.sounds),
    grammar: funnelFromBreakdown(grammarBreakdown),
  }), [territoryBreakdowns, grammarBreakdown, hsk.total]);
  const campaignCopy = useMemo(
    () => campaignGoalCopy(hsk.level, hskNextLevel, campaign.remaining, campaign.target, campaign.learned, t),
    [hsk.level, hskNextLevel, campaign.remaining, campaign.target, campaign.learned, t],
  );
  // Equal-weight blend of Meanings / Characters / Sounds / Grammar at focus HSK.
  const hskDomainPct = useMemo(
    () => globalDomainProgress(domainFunnels),
    [domainFunnels],
  );
  const todayEffort = useMemo(
    () => todayEffortCopy(daily.current, daily.goal, tier),
    [daily.current, daily.goal, tier],
  );
  const due = useMemo(() => dueCount(srsMap), [srsMap]);
  // Quiet forecast: words that fall due tomorrow (local day) and aren't already in
  // today's Due pile. Zero → render nothing (no visual noise for an empty forecast).
  // Lifetime sentences grown in Bloom — turns the Bloom row into a quiet
  // accomplishment surface (and nudges return visits). Read fresh each render
  // (cheap localStorage parse) so a just-grown bloom shows on return to Home.
  const grownBlooms = (() => {
    const store = loadBlooms();
    let n = 0;
    for (const id in store) if (Array.isArray(store[id])) n += store[id].length;
    return n;
  })();
  // Tone Gym mastery + reinforce suggestions, read fresh each render (cheap
  // localStorage parse; Home remounts on return from ToneGym, same freshness
  // pattern as grownBlooms). While unmastered, Tone Gym takes the hero slot.
  const gym = masterySummary();
  const suggestions = takeSuggestions();
  // The freshest weak-element suggestion (newest last), surfaced as a Reinforce
  // row; the rest are folded into a compact "+N more" caption.
  const suggestion = suggestions.length ? suggestions[suggestions.length - 1] : null;
  // Ear not fully mastered — but after one Tone Gym round this session we hand
  // the primary CTA to Smart Mix so newcomers can learn words (not loop forever).
  const earStillLearning = !gym.mastered && !!onToneGym;
  const toneWarmupDone = isToneWarmupDone();
  // Which path steps are already ticked off today. Read fresh each render (cheap
  // localStorage parse) — Home remounts on return from a session, so a round just
  // finished shows as done immediately. Same freshness pattern as grownBlooms.
  const pathDone = getPathDone();
  const showToneHero = earStillLearning && !toneWarmupDone;
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  // A drill id to spotlight when the picker opens from a notification, so the
  // unlocked drill is found instantly rather than hunted for in the catalogue.
  const [highlightDrill, setHighlightDrill] = useState(null);

  // Primary CTA delegates to MinimalApp, which launches the first unchecked item
  // from the frozen Today's Path. CTA does not restate the due count — the Due
  // stat above is the one number.
  const startPrimary = onDailySession || onStudy;
  const pathComplete = (() => {
    const steps = getTodayPathSteps({ snapshot });
    return steps.length > 0 && steps.every((step) => pathDone.has(step.key));
  })();
  const learningStock = useMemo(
    () => learningStockStats(srsMap || {}),
    [srsMap],
  );
  const nextStep = useMemo(() => {
    const digesting = learningStock.level === 'overload' || learningStock.level === 'elevated';
    if (pathComplete) {
      return {
        kind: 'study',
        cta: digesting
          ? t('Double down on Learning')
          : t('Long Smart Mix · 80 cards'),
        run: () => onStudy?.(null, { extraSmartMix: true }),
      };
    }
    return {
      kind: 'study',
      cta: digesting
        ? t('Double down on Learning')
        : t("Take today's path"),
      run: () => startPrimary?.(),
    };
  }, [pathComplete, onStudy, startPrimary, t, learningStock.level]);

  const itemsStudied = snapshot.itemsStudied || studiedEverCount || 0;
  // Every live drill the ladder has unlocked so far, in unlock order — the grid
  // that replaced the "Browse all drills" text link.
  const allUnlockedDrills = useMemo(() => unlockedLiveDrills(itemsStudied), [itemsStudied]);
  // Today shows WHOLE ROWS only. The grid's columns are fixed per breakpoint (see
  // .mn-drill-grid), so a count that isn't a multiple of them leaves one tile
  // stranded on its own row — very obvious now that the rows stretch to fill the
  // column. Trim to the last complete row and cap the block at three rows; the
  // ladder reaches 30 drills, which was never going to fit here anyway. "All
  // drills" shows the rest, locked ones included.
  const unlockedDrills = useMemo(() => {
    const cols = isDesktop ? 4 : 3;
    const n = allUnlockedDrills.length;
    if (n <= cols) return allUnlockedDrills;          // first partial row: show it
    const rows = Math.min(3, Math.floor(n / cols));
    return allUnlockedDrills.slice(0, rows * cols);
  }, [allUnlockedDrills, isDesktop]);
  // Belt win counts, read fresh each render (cheap localStorage parse) so a drill
  // just finished shows its new belt on return. Same pattern as pathDone.
  const beltWins = getBeltWins();
  // 1–2 day-stable featured drills for the numbered path (keeps the path alive
  // beyond Smart Mix without re-listing every tab).
  const daySeed = useMemo(() => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }, []);
  const featuredDrills = useMemo(() => {
    const studiedSet = buildStudiedIdSet(srsMap);
    return pickFeaturedDrills(itemsStudied, studiedSet, {
      count: 2,
      excludeIds: ['tone-gym'], // ear already handled as map/sounds step
      seed: daySeed,
      isContentReady: (d) => isDrillContentReady(d, studiedSet, srsMap, snapshot.hsk || [1, 2, 3]),
    });
  }, [itemsStudied, srsMap, daySeed, snapshot.hsk]);

  const launchFeaturedDrill = (drill) => {
    if (!drill) return;
    if (drill.launch === 'bloom') { onBloom?.(); return; }
    if (drill.launch === 'tones') { onToneGym?.(); return; }
    if (drill.launch === 'notebook') { onNotebookCopy?.(); return; }
    if (drill.launch === 'study') { onStudy?.(null, { drill: drill.id }); }
  };

  // One-line under the title. When reviews are due, a day-stable Confucian
  // maxim on learning (hanzi + translation) — not a “N due” dump (that’s the Due stat).
  const worldLine = useMemo(() => {
    if (due > 0) {
      const saying = LEARNING_SAYINGS[Math.abs(daySeed) % LEARNING_SAYINGS.length];
      return `${saying.zh} · ${t(saying.en)}`;
    }
    if (forgottenCount > 0) {
      return forgottenCount === 1
        ? t('A meaning slipped — a quick refresh brings it back')
        : t('Some meanings slipped — a quick refresh brings them back');
    }
    if (notStarted) {
      return t('Start today’s climb — first stop {rank}', { rank: `${tier.next.hanzi} ${tier.next.en}` });
    }
    if (tier.goalMet) {
      return tier.atApex
        ? t('龙 Dragon day — the highest form. Legendary work.')
        : t('{rank} · {n} more to {next}', { rank: `${tier.current.hanzi} ${tier.current.en}`, n: tier.toNext, next: `${tier.next.hanzi} ${tier.next.en}` });
    }
    return t(tier.toNext === 1 ? '{n} card to {next}' : '{n} cards to {next}', { n: tier.toNext, next: `${tier.next.hanzi} ${tier.next.en}` });
  }, [due, forgottenCount, notStarted, tier, daySeed, t]);
  const unreadCount = useMemo(() => notifications.reduce((n, x) => n + (x.read ? 0 : 1), 0), [notifications]);
  // Curriculum soft-cap note: when the student's class is pinned to an HSK level,
  // their study defaults to it (see classCap.js). A null value (all levels / not
  // enrolled / consumer) renders nothing — the default Today screen is unchanged.
  const classLevel = getClassLevel();

  // Open a notification: jump to its target (and, for a drill, spotlight it in
  // the picker). Shared by the row's onClick and keyboard Enter so both behave
  // identically.
  const openNotif = (note) => {
    onOpenNotification?.(note);
    if (note.nav?.type === 'drill') { setHighlightDrill(note.nav.id); setPickerOpen(true); }
    else if (note.nav?.type === 'study') { onStudy(); }
  };

  // Keyboard navigation over the notification log (desktop). The flat list mirrors
  // exactly what's rendered — every notification row, since both desktop and mobile
  // now render the full log inside a scrolling rail (see the render below).
  // ↑↓ / j k / Home / End highlight a row; Enter opens a clickable one. Stands
  // down under any overlay so arrows never drive the log hidden behind a modal.
  const navList = notifications;
  const [notifIndex, setNotifIndex] = useState(-1);
  useListNav({
    items: navList,
    index: notifIndex,
    setIndex: setNotifIndex,
    // Only while the sheet is open: the log is no longer on the page, so without
    // this the arrow keys would drive an invisible list from the Today screen.
    enabled: isDesktop && notifOpen && !overlayOpen && navList.length > 0,
    onActivate: (note) => { if (note?.nav) openNotif(note); },
    getRowEl: (note, i) => document.querySelector(`[data-notif-index="${i}"]`),
  });

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 5) return t('Late night');
    if (h < 12) return t('Good morning');
    if (h < 18) return t('Good afternoon');
    return t('Good evening');
  }, [t]);

  // Sweep the hero ring in on mount so returning users see today's progress
  // *arrive*. Same discipline as the skill radar: an rAF-gated `swept` flag
  // that flips once on first paint, so React re-renders from a data refresh
  // never restart the sweep. The .mn-ring-fill stroke-dashoffset transition
  // does the actual 0→fill motion. Under prefers-reduced-motion the ring
  // starts already-swept (no 0-state flash) — the global transition reset
  // then keeps the fill instant.
  const reduceMotion = useMemo(() => (
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  ), []);
  const [ringSwept, setRingSwept] = useState(reduceMotion);
  useEffect(() => {
    if (reduceMotion) return undefined;
    const t = requestAnimationFrame(() => setRingSwept(true));
    return () => cancelAnimationFrame(t);
  }, [reduceMotion]);

  // Funnel bars: hold at 0 until first paint so the fill can sweep in.
  // Reduced-motion starts full-width.
  const showBar = ringSwept && progressReady;
  // Language flag + rank icon share one size so the pair reads as matched badges.
  const heroBadgeSize = isDesktop ? 72 : 60;

  return (
    <div className="mn-stagger">
      {/* Header */}
      <div style={{ padding: isDesktop ? '4px 0 12px' : '12px 20px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="mn-caption" style={{ fontSize: 13 }}>{greeting}</div>
          {/* Sole page heading — nav tab stays "Today"; rank/notifications use different labels.
              Don't set font:inherit — that wiped .mn-display (34px) and left a tiny
              title, so the header row (title vs settings gear) looked off-center. */}
          <h1 className="mn-display" style={{ margin: '2px 0 0' }}>{t('Today')}</h1>
          <div className="mn-caption" style={{
            marginTop: 6, maxWidth: isDesktop ? 420 : 280, lineHeight: 1.4,
            color: 'var(--mn-text-2)',
          }}>
            {worldLine}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onOpenFeedback && (
            <FeedbackTrigger onOpen={onOpenFeedback} />
          )}
          {onStartTour && (
            <button
              onClick={onStartTour}
              aria-label={t('Guided tour')}
              data-tour="guided-tour-button"
              className="mn-pressable"
              style={{
                width: 36, height: 36, borderRadius: 999,
                background: 'color-mix(in oklab, var(--mn-tint) 10%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'var(--mn-tint)',
              }}
            >
              {/* Compass — “show me around” without looking like Settings or Maps. */}
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M14.5 9.5l-1.8 4.7-4.7 1.8 1.8-4.7 4.7-1.8z" fill="currentColor" stroke="none" opacity="0.9" />
                <path d="M12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21" opacity="0.55" />
              </svg>
            </button>
          )}
          {/* Notifications moved off the page and behind this bell. As an always-
              rendered log it ate ~600px — 80% of a phone screen — for what is
              essentially a changelog you read once. Here it costs 36px and keeps
              its unread badge visible. */}
          <button
            onClick={() => setNotifOpen(true)}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
            className="mn-pressable"
            style={{
              position: 'relative',
              width: 36, height: 36, borderRadius: 999,
              background: 'color-mix(in oklab, var(--mn-text) 7%, transparent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--mn-text-2)',
            }}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none"
                 stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unreadCount > 0 && (
              <span
                className="mn-mono"
                style={{
                  position: 'absolute', top: -2, right: -2,
                  minWidth: 17, height: 17, padding: '0 4px', boxSizing: 'border-box',
                  borderRadius: 999, background: 'var(--mn-tint)', color: '#fff',
                  fontSize: 10, fontWeight: 700, lineHeight: 1,
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 0 0 2px var(--mn-bg)',
                }}
              >{unreadCount > 9 ? '9+' : unreadCount}</span>
            )}
          </button>
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              aria-label={t('Settings')}
              className="mn-pressable"
              style={{
                width: 36, height: 36, borderRadius: 999,
                background: 'color-mix(in oklab, var(--mn-text) 7%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                color: 'var(--mn-text-2)',
              }}
            >
              {/* Gear (not a circle-with-rays — that reads as "brightness" and now
                  collides with the Today tab's sun icon). */}
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Trial status / trial-ended nudge — a quiet strip above the grid, shown
          only while the paywall is live. Opens the upgrade Paywall (which carries
          the Ko-fi path + how-it-works); we never link Ko-fi from here directly. */}
      <TrialBanner isDesktop={isDesktop} onUpgrade={onUpgrade} />

      <div className={isDesktop ? 'mn-home-grid mn-home-body' : 'mn-home-body'}>
      <div className="mn-home-col">
      {/* Hero — rank flag + titles, then full-width domain funnels under the flag */}
      <div className="mn-section mn-home-hero-section" style={{ marginTop: isDesktop ? undefined : 'var(--mn-section-gap)', padding: isDesktop ? 0 : undefined }}>
        <div className="mn-card-lg mn-home-hero-card" data-tour="today-hero" style={{
          padding: 'var(--mn-card-pad)',
        }}>
          <div className="mn-hero-head">
            {/* Language being studied (China flag for now; multi-language later). */}
            <div
              className="mn-hero-lang"
              title={t('Studying Chinese')}
              aria-label={t('Language: Chinese')}
            >
              <TierEmblem variant="flag" size={heroBadgeSize} />
            </div>
            <div className="mn-campaign-titles" aria-label={campaignCopy.title}>
              <div className="mn-campaign-title">{campaignCopy.title}</div>
              <div className="mn-campaign-rank">
                {todayEffort.notStarted && rankToward
                  ? (rankToward.toNext > 0
                    ? t('Study {n} more cards to {rank}', {
                        n: rankToward.toNext,
                        rank: rankToward.next.en,
                      })
                    : t('Study a card to reach {rank}', { rank: rankToward.next.en }))
                  : todayEffort.goalMet && tier.atApex
                    ? `${todayEffort.rankLabel} · ${t('Apex')}`
                    : todayEffort.rankLabel}
              </div>
            </div>
            {/* Domain-blend Learned/Learning % + rank seal (shared mid-line). */}
            <div className="mn-hero-rank-cluster">
              {progressReady && (
                <div
                  className="mn-campaign-level-pcts"
                  title={t('Average of Meanings, Characters, Sounds, and Grammar at HSK {level}. Learned = solid; Learning = in progress only.', {
                    level: hsk.level,
                  })}
                >
                  <div className="mn-campaign-level-pct is-learned">
                    <strong>{hskDomainPct.learnedPct}%</strong>
                    <span>{t('Learned')}</span>
                  </div>
                  <div className="mn-campaign-level-pct is-learning">
                    <strong>{hskDomainPct.learningPct}%</strong>
                    <span>{t('Learning')}</span>
                  </div>
                </div>
              )}
              <div
                className="mn-hero-rank"
                title={todayEffort.rankLabel || (rankToward
                  ? rankToward.next.en
                  : t('Daily rank'))}
                aria-label={todayEffort.notStarted
                  ? (rankToward
                    ? t('Study {n} more cards to {rank}', {
                        n: rankToward.toNext,
                        rank: rankToward.next.en,
                      })
                    : t('Daily rank not started'))
                  : `Rank ${todayEffort.rankLabel || ''}`}
              >
                {tier.current ? (
                  <TierEmblem
                    variant="icon"
                    id={tier.current.id}
                    size={heroBadgeSize}
                    active={!!tier.atApex}
                    // White animal on a circular seal — rank colour lives on the
                    // progress ring (toward next creature), not the glyph.
                    iconColor="#fff"
                    progress={tier.atApex ? 1 : (tier.ringValue ?? 0)}
                    progressColor={
                      tier.atApex
                        ? 'var(--mn-gold)'
                        : (tier.next?.color || tier.current.color)
                    }
                  />
                ) : (
                  <EmptyRankBadge
                    size={heroBadgeSize}
                    progress={rankToward?.progress ?? 0}
                    nextTierId={rankToward?.next?.id || FIRST_TIER.id}
                  />
                )}
              </div>
            </div>
          </div>

          <div className="mn-campaign" aria-label={`HSK ${hsk.level} knowledge funnels`}>
            <div
              className="mn-campaign-legend"
              role="group"
              aria-label={t('Count which funnel stages in the totals')}
            >
              {[
                { id: 'learned', label: t('Learned'), dot: 'is-learned' },
                { id: 'learning', label: t('Learning'), dot: 'is-working' },
                { id: 'met', label: t('Met'), dot: 'is-met' },
              ].map((chip) => {
                const on = funnelLens.has(chip.id);
                return (
                  <button
                    key={chip.id}
                    type="button"
                    className={`mn-campaign-lens-chip mn-pressable${on ? ' is-on' : ''}`}
                    aria-pressed={on}
                    onClick={() => toggleFunnelLens(chip.id)}
                  >
                    <i className={`mn-campaign-stat-dot ${chip.dot}`} aria-hidden="true" />
                    {chip.label}
                  </button>
                );
              })}
            </div>
            <div className="mn-domain-funnels" aria-label={t('Meanings, characters, sounds, and grammar')}>
              <DomainFunnelRow
                label={t('Meanings')}
                accent="var(--mn-skill-recall)"
                funnel={domainFunnels.meanings}
                showBar={showBar}
                ready={progressReady}
                selectedStages={funnelLens}
                onClick={onOpenLibrary}
              />
              <DomainFunnelRow
                label={t('Characters')}
                accent="var(--mn-skill-writing)"
                funnel={domainFunnels.characters}
                showBar={showBar}
                ready={progressReady}
                selectedStages={funnelLens}
                onClick={onOpenCharacters}
              />
              <DomainFunnelRow
                label={t('Sounds')}
                accent="var(--mn-skill-phonetics)"
                funnel={domainFunnels.sounds}
                showBar={showBar}
                ready={progressReady}
                selectedStages={funnelLens}
                onClick={onOpenSounds}
              />
              <DomainFunnelRow
                label={t('Grammar')}
                accent="var(--mn-skill-reading)"
                funnel={domainFunnels.grammar}
                showBar={showBar}
                ready={progressReady}
                selectedStages={funnelLens}
                onClick={onOpenGrammar}
              />
            </div>
          </div>

          <div
            className="mn-today-effort"
            style={{ '--mn-today-effort-color': heroColor }}
            aria-label={t('Today\'s cards')}
          >
            <div className="mn-today-effort-row">
              <div className="mn-today-effort-label">
                {t('Today')} · <strong>{todayEffort.current}</strong>
                {' / '}
                {todayEffort.goal}
                {' '}{t('cards')}
                <HelpTip title={t('Today')}>
                  Every card you finish today counts — reviews and new words. Reach the goal for a strong day; climb ranks from 蛇 to 龙. Resets each morning.
                </HelpTip>
              </div>
              {/* English-only here on purpose: this sits directly on the daily
                  card-count bar, where `todayEffort.rankLabel` (shared with the
                  campaign-rank badge above, which keeps its hanzi) would repeat
                  the glyph a second time on screen — worse once .atApex also
                  appended a bare '龙', producing "龙 Dragon · 龙". Built locally
                  from `tier.current`/`tier.next` rather than the shared
                  rankLabel/nextLabel fields, so the hanzi badge next to the HSK
                  title (line ~732, same data) is untouched. */}
              <div className="mn-today-effort-rank" style={{ color: heroColor }}>
                {todayEffort.goalMet ? (
                  <strong style={{ color: 'var(--mn-success)' }}>
                    {tier.current ? tier.current.en : t('Goal met')}
                    {tier.atApex ? ` · ${t('Apex')}` : ''}
                  </strong>
                ) : todayEffort.notStarted ? (
                  t('Not started')
                ) : (
                  <>
                    {tier.current?.en}
                    {tier.next
                      ? ` · ${t('{n} to {rank}', { n: tier.toNext, rank: tier.next.en })}`
                      : ''}
                  </>
                )}
              </div>
            </div>
            <div className="mn-today-effort-track" aria-hidden="true">
              <div
                className="mn-today-effort-fill"
                style={{ width: showBar ? `${Math.round(todayEffort.ratio * 100)}%` : '0%' }}
              />
            </div>
          </div>

          <button
            className="mn-cta"
            onClick={nextStep.run}
            disabled={overlayOpen}
            aria-disabled={overlayOpen || undefined}
            style={{
              marginTop: 'var(--mn-sp-5)',
              ...(overlayOpen ? { opacity: 0.55, cursor: 'not-allowed' } : null),
            }}
          >
            {nextStep.cta}
          </button>
          {classLevel != null && (
            <div
              className="mn-caption"
              style={{ marginTop: 'var(--mn-sp-3)', textAlign: 'center', opacity: 0.85 }}
            >
              Your class is focusing on HSK {classLevel}.
            </div>
          )}
        </div>
      </div>

      {/* Skills — colourful radar of the six skills' strength. Sits below the hero
          in the LEFT rail on desktop: the two tall "identity / status" surfaces
          (where you stand today, where you stand overall) anchor one column,
          leaving the growable Notifications log free to fill the other. On mobile
          it follows the hero directly, above Practice + the log. */}
      <div className="mn-section mn-home-skills-section" data-tour="skills-radar" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? undefined : 'var(--mn-sp-7)' }}>
        {/* flex, not inline-flex: an inline box sits in a line box, and the
            half-leading above it pushed this heading ~4px lower than the
            block-level heading in the opposite grid column. */}
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {t('Skills')}
          <HelpTip title={t('The six skills')}>
            {t('Knowing a word means six different things — reading it, hearing it, saying it, writing it, recalling its meaning, and nailing its tones. We track each separately so you find your blind spots instead of drilling what you already know. Tap any spoke to train that skill.')}
          </HelpTip>
        </div>
        <div className="mn-card" style={{ padding: 'var(--mn-card-pad)' }}>
          {/* Desktop: a more compact radar so the tall left column (Hero + Skills)
              comes down to roughly the right column's height and the screen reads
              as one snug viewport. Mobile keeps the larger, breathable size. */}
          <SkillRadar srsMap={srsMap} size={isDesktop ? 208 : 252} onSelectSkill={(key) => onStudy(key)} />
        </div>
      </div>
      </div>

      <div className="mn-home-col">
      {/* Practice — curated session shortcuts. Heads the RIGHT rail on desktop,
          above the Notifications log: pairing the short action card with the one
          growable element (the log) lets that column stretch to match the taller
          Hero + Skills column on the left. On mobile it follows Skills, above the
          log. Per-skill drills live on the radar (tap a spoke) and in the "All
          drills" picker, and Library is a top-level tab, so none are duplicated. */}
      <div
        className="mn-section mn-home-path-section"
        data-tour="today-path"
        style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? undefined : 'var(--mn-sp-7)' }}
      >
        {/* flex, not inline-flex: an inline box sits in a line box, and the
            half-leading above it pushed this heading ~4px lower than the
            block-level heading in the opposite grid column. */}
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {t('Today’s path')}
          <HelpTip title={t('Today’s path')}>
            “Take today’s path” opens the first unfinished row. Tapping a row opens that exact item, even if it is already ticked.
          </HelpTip>
        </div>
        {/* The path is the primary daily plan: every row keeps enough room for
            its full explanation instead of being compressed to hero height. */}
        {(() => {
          // Every step is the SAME row shape — no hero card. What marks "do this
          // now" is the highlight, not a different size, so the list reads as one
          // checklist you work down rather than a headline plus leftovers.
          const steps = getTodayPathSteps({ snapshot, daySeed }).map((s) => {
            const launch = s.launch || {};
            let onClick = () => {};
            if (launch.kind === 'daily') onClick = () => onStudy?.();
            else if (launch.kind === 'study') onClick = () => onStudy?.(null, launch.opts || {});
            else if (launch.kind === 'tones') {
              onClick = () => {
                if (launch.opts?.focus) consumeSuggestion?.(launch.opts.focus);
                onToneGym?.(launch.opts || {});
              };
            } else if (launch.kind === 'characters') onClick = () => onOpenCharacters?.(launch.opts || {});
            else if (launch.kind === 'notebook') onClick = () => onNotebookCopy?.();
            else if (launch.kind === 'bloom') onClick = () => onBloom?.();
            return { ...s, onClick };
          });

          // The first unfinished step is "now". Everything before it is ticked,
          // everything after waits its turn — so finishing a round automatically
          // promotes the next row without any extra state.
          const nowIdx = steps.findIndex(s => !pathDone.has(s.key));

          return (
            <ol className="mn-path">
              {steps.map((s, i) => {
                const done = pathDone.has(s.key);
                const isNow = i === nowIdx;
                return (
                  <li className={`mn-path-step${done ? ' is-done' : ''}`} key={s.key}>
                    <div className="mn-path-rail" aria-hidden="true">
                      <span className={`mn-path-num${done ? ' is-done' : isNow ? ' is-now' : ''}`}>
                        {done ? (
                          <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                            <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2"
                                  strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        ) : i + 1}
                      </span>
                    </div>
                    <div className="mn-path-body">
                      <button
                        type="button"
                        className={`mn-row mn-row-tap mn-pressable${isNow ? ' mn-path-row-now' : ''}`}
                        style={{ width: '100%' }}
                        onClick={s.onClick}
                        aria-current={isNow ? 'step' : undefined}
                      >
                        <IconHanzi glyph={s.glyph} color={s.color} />
                        <div style={{ flex: 1, textAlign: 'left', minWidth: 0 }}>
                          <div className="mn-path-title">{t(s.title)}</div>
                          {s.blurb && <div className="mn-caption mn-path-blurb">{t(s.blurb)}</div>}
                        </div>
                        <Chevron />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          );
        })()}
      </div>

      {/* Your drills — free picks (not numbered path steps). */}
      <div className="mn-section mn-home-drills-section" style={{ padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {t('Your drills')}
            <HelpTip title={t('Your drills')}>
              Every drill you&apos;ve unlocked so far, coloured by the skill it trains. More appear as you study — tap “All drills” to see what&apos;s still locked and how far off it is.
            </HelpTip>
          </span>
          <button
            type="button"
            onClick={() => { setHighlightDrill(null); setPickerOpen(true); }}
            className="mn-pressable mn-tap-slop"
            // No negative margin here (the pattern the notification header used):
            // pulling the button up by 8px made this whole heading box start
            // higher than "Skills" opposite it, so the two column headings sat on
            // different baselines. mn-tap-slop already carries the 44px touch
            // target without touching layout.
            style={{
              flexShrink: 0, whiteSpace: 'nowrap',
              fontSize: 12, fontWeight: 500, color: 'var(--mn-tint)',
              background: 'transparent',
              padding: '0 2px', borderRadius: 8,
            }}
          >{t('All drills')}</button>
        </div>
        <div className="mn-drill-grid">
          {/* Skill colour owns the tile (what it trains); the belt is a separate
              band along the bottom (how far you've taken it), so the two signals
              never fight for the same ink. Same component the All-drills picker
              uses, so the catalogue looks like the thing it catalogues. */}
          {unlockedDrills.map((d) => (
            <DrillTile
              key={d.id}
              drill={d}
              color={drillSkillColor(d)}
              wins={beltWins[d.mode || d.id] || 0}
              onClick={() => launchFeaturedDrill(d)}
            />
          ))}
        </div>
      </div>

      {/* Notifications now live in a sheet behind the header bell — see
          NotificationsSheet below. Keeping the log always-rendered here cost ~600px
          of a 748px phone viewport for a passive changelog. */}

      </div>
      </div>

      {/* Build watermark — quiet, so Álvaro can tell which build is on screen.
          On desktop this lives in the sidebar (above Settings) instead, so it
          doesn't overlap the nav — see MinimalApp's mn-sidebar-foot. */}
      {!isDesktop && (
        <div
          className="mn-caption"
          style={{
            marginTop: 'var(--mn-section-gap)',
            padding: '0 20px 8px',
            textAlign: 'center',
            fontSize: 11,
            color: 'var(--mn-text-3)',
            opacity: 0.55,
            userSelect: 'text',
          }}
        >
          v0.7.2 · {BUILD_HASH}{BUILD_DATE ? ` · ${BUILD_DATE}` : ''}
        </div>
      )}

      {pickerOpen && (
        <DrillPicker
          snapshot={snapshot}
          highlightDrill={highlightDrill}
          onClose={() => { setPickerOpen(false); setHighlightDrill(null); }}
          onPick={(kind, payload) => {
            setPickerOpen(false);
            setHighlightDrill(null);
            if (kind === 'study') onStudy(payload);
            else if (kind === 'drill') onStudy(null, { drill: payload });
            else if (kind === 'weak') onStudy(null, { weakOnly: true });
            else if (kind === 'bloom') onBloom?.();
            else if (kind === 'tones') onToneGym?.();
            else if (kind === 'notebook') onNotebookCopy?.();
          }}
        />
      )}

      {notifOpen && (
        <NotificationsSheet
          notifications={notifications}
          unreadCount={unreadCount}
          isDesktop={isDesktop}
          activeIndex={notifIndex}
          onMarkAllRead={onMarkAllRead}
          onOpen={(note) => { setNotifOpen(false); openNotif(note); }}
          onClose={() => { setNotifOpen(false); setNotifIndex(-1); }}
        />
      )}
    </div>
  );
}

// The notification log, lifted off the page into a sheet behind the header bell.
// Same rows and grouping as before — only the container changed. Portals into
// `.mn-root` rather than <body>: the design tokens are scoped to .mn-root, and
// .mn-root carries no transform, so a position:fixed child anchors to the
// viewport instead of to an animated page wrapper.
function NotificationsSheet({ notifications, unreadCount, isDesktop, activeIndex = -1, onMarkAllRead, onOpen, onClose }) {
  const { t } = useUiLanguage();
  const groups = groupNotifications(notifications);
  // Flat position of each row, matching useListNav's index space — it's what the
  // keyboard highlight and its scroll-into-view target key off.
  const flatIndex = new Map(notifications.map((n, i) => [n.key, i]));
  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: isDesktop ? 'center' : 'flex-end',
        justifyContent: 'center',
        zIndex: 20,
        animation: 'mn-fade-up 200ms ease-out',
        padding: isDesktop ? 24 : 0,
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className={`mn-card-lg${isDesktop ? '' : ' mn-sheet'}`}
        role="dialog"
        aria-label={t('Notifications')}
        style={{
          background: 'var(--mn-surface)',
          width: '100%',
          maxWidth: 560,
          margin: '0 auto',
          borderTopLeftRadius: isDesktop ? 22 : 28,
          borderTopRightRadius: isDesktop ? 22 : 28,
          borderBottomLeftRadius: isDesktop ? 22 : 0,
          borderBottomRightRadius: isDesktop ? 22 : 0,
          padding: isDesktop ? '24px 28px 28px' : undefined,
          maxHeight: isDesktop ? '82vh' : undefined,
          overflowY: isDesktop ? 'auto' : undefined,
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
          boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
        }}
      >
        <div className={isDesktop ? undefined : 'mn-sheet-chrome'}>
          {!isDesktop && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
              <div style={{ width: 36, height: 5, borderRadius: 3,
                background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: isDesktop ? '4px 0' : 0 }}>
            <div className="mn-title-1">{t('Notifications')}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {unreadCount > 0 && onMarkAllRead && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="mn-pressable mn-tap-slop"
                  style={{
                    whiteSpace: 'nowrap', fontSize: 12, fontWeight: 500,
                    color: 'var(--mn-tint)', background: 'transparent',
                    padding: '8px 6px', borderRadius: 8,
                  }}
                >{t('Mark all read')}</button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={isDesktop ? 'mn-pill' : 'mn-sheet-close mn-pressable'}
                style={isDesktop ? { background: 'var(--mn-surface-2)' } : undefined}
                aria-label={t('Close')}
              >{isDesktop ? 'Done' : '✕'}</button>
            </div>
          </div>
        </div>

        <div className={isDesktop ? undefined : 'mn-sheet-body'}>
        {notifications.length > 0 ? (
          <div className="mn-list" style={{ marginTop: isDesktop ? 'var(--mn-sp-2)' : 0 }}>
            {groups.map(group => (
              <div key={group.label}>
                <div className="mn-notif-group">{group.label}</div>
                {group.items.map((note, i) => {
                  const gi = flatIndex.get(note.key);
                  return (
                    <NotificationRow
                      key={note.key}
                      note={note}
                      index={gi}
                      active={isDesktop && gi === activeIndex}
                      // Timestamp only on the first row of a group: a burst of
                      // unlocks shares one stamp, so repeating it is pure noise.
                      showTime={i === 0}
                      onClick={() => onOpen(note)}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ padding: '28px 0 12px', textAlign: 'center' }}>
            <div className="mn-hanzi-kai" style={{ fontSize: 30, color: 'var(--mn-text-3)', marginBottom: 'var(--mn-sp-2)' }}>静</div>
            <div className="mn-caption" style={{ maxWidth: 280, margin: '0 auto', lineHeight: 1.45 }}>
              {t('No notifications yet. Keep studying — new drills, tales, and streak milestones will appear here.')}
            </div>
          </div>
        )}
        </div>
      </div>
    </div>,
    document.querySelector('.mn-root') || document.body,
  );
}

// Trial lifecycle strip above the Home grid. Three quiet states, all gated on
// the paywall being live and read fresh each render (so the refresh() cycle that
// follows an entitlement change re-evaluates them):
//   • active trial, ≥3 days  → calm tint pill, whole thing taps to the Paywall.
//   • active trial, ≤2 days   → warn tone + an explicit "Keep Pro" button.
//   • trial ended (not Pro)   → quiet, dismissable "keep everything" nudge.
// Every path opens the upgrade Paywall (setPaywallFor('pro') upstream) rather
// than linking Ko-fi directly — the Paywall sheet explains the manual grant flow.
const TRIAL_ENDED_DISMISS_KEY = 'hanzi_trial_ended_dismissed';

function TrialBanner({ isDesktop, onUpgrade }) {
  const { t } = useUiLanguage();
  const paywallOn = paywallEnabled();
  const trialing = paywallOn && isTrialing();
  const ended = paywallOn && !trialing && isTrialEnded();
  const [endedDismissed, setEndedDismissed] = useState(() => {
    try { return localStorage.getItem(TRIAL_ENDED_DISMISS_KEY) === '1'; } catch { return false; }
  });

  if (!paywallOn) return null;
  if (!trialing && !(ended && !endedDismissed)) return null;

  const open = () => onUpgrade?.();
  const dismiss = () => {
    try { localStorage.setItem(TRIAL_ENDED_DISMISS_KEY, '1'); } catch {}
    setEndedDismissed(true);
  };
  // Align the strip with the header + grid: a 20px gutter on phones, flush to
  // the grid on desktop (the page's outer padding lives on .mn-scroll there).
  const wrap = (child) => (
    <div style={{ padding: isDesktop ? 0 : '0 20px', marginTop: isDesktop ? 0 : 'var(--mn-sp-4)' }}>
      {child}
    </div>
  );
  const chip = (color) => (
    <div className="mn-hanzi" aria-hidden="true" style={{
      width: 34, height: 34, borderRadius: 9, flexShrink: 0,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `color-mix(in oklab, ${color} 16%, transparent)`,
      color, fontSize: 18, fontWeight: 500,
    }}>侠</div>
  );
  const keepBtn = (color, label) => (
    <button onClick={open} className="mn-pressable" style={{
      flexShrink: 0, padding: '8px 14px', borderRadius: 999,
      fontSize: 13, fontWeight: 600, color: '#fff', background: color, cursor: 'pointer',
    }}>{label}</button>
  );

  if (trialing) {
    const days = Math.max(1, trialDaysLeft());
    const dayWord = days === 1 ? 'day' : 'days';
    if (days <= 2) {
      // Warning tone — the trial is nearly up. Explicit CTA (per spec).
      return wrap(
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-3)', flexWrap: 'wrap',
          padding: '12px 14px', borderRadius: 14,
          background: 'color-mix(in oklab, var(--mn-warn) 12%, transparent)',
          border: '0.5px solid color-mix(in oklab, var(--mn-warn) 30%, transparent)',
        }}>
          {chip('var(--mn-warn)')}
          <div style={{ flex: 1, minWidth: 150 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--mn-text)' }}>
              Only {days} {dayWord} left in your free trial
            </div>
            <div className="mn-caption" style={{ marginTop: 1 }}>
              Keep Tea House, Sentence Bloom and HSK 2–3 with Pro.
            </div>
          </div>
          {keepBtn('var(--mn-warn)', 'Keep Pro')}
        </div>
      );
    }
    // Calm state — the whole pill taps through to the Paywall. It carries an
    // explicit "Upgrade" affordance so it reads as an upgrade invitation, not just
    // a status chip. The outer element is already a <button>, so the affordance is
    // a NON-interactive <span> styled to match keepBtn (tint fill, white text) —
    // nesting a real <button> here would be invalid; the whole row is the target.
    return wrap(
      <button onClick={open} className="mn-pressable" style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-3)',
        padding: '10px 12px', borderRadius: 14, cursor: 'pointer', textAlign: 'left',
        background: 'color-mix(in oklab, var(--mn-tint) 9%, transparent)',
        border: '0.5px solid color-mix(in oklab, var(--mn-tint) 22%, transparent)',
      }}>
        {chip('var(--mn-tint)')}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--mn-text)' }}>
            Free trial — {days} {dayWord} left
          </div>
          <div className="mn-caption" style={{ marginTop: 1 }}>{t('Everything unlocked')}</div>
        </div>
        <span style={{
          flexShrink: 0, padding: '8px 14px', borderRadius: 999,
          fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--mn-tint)',
        }}>{t('Upgrade')}</span>
      </button>
    );
  }

  // Trial ended — a gentle, dismissable offer (core study stays free forever).
  return wrap(
    <div style={{
      display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-3)', flexWrap: 'wrap',
      padding: '12px 14px', borderRadius: 14,
      background: 'color-mix(in oklab, var(--mn-text) 5%, transparent)',
      border: '0.5px solid var(--mn-divider)',
    }}>
      {chip('var(--mn-text-2)')}
      <div style={{ flex: 1, minWidth: 150 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--mn-text)' }}>
          {t('Your free trial has ended')}
        </div>
        <div className="mn-caption" style={{ marginTop: 1 }}>
          {t('HSK 1 and core study stay free forever.')}
        </div>
      </div>
      {keepBtn('var(--mn-tint)', 'Keep everything with Pro')}
      <button
        onClick={dismiss}
        aria-label={t('Dismiss')}
        className="mn-pressable"
        style={{
          flexShrink: 0, width: 28, height: 28, borderRadius: 999,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: 'var(--mn-text-3)', background: 'transparent', cursor: 'pointer', fontSize: 17, lineHeight: 1,
        }}
      >×</button>
    </div>
  );
}

function IconCircle({ color, symbol }) {
  return (
    <div style={{
      width: 32, height: 32, borderRadius: 999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `color-mix(in oklab, ${color} 16%, transparent)`,
      color, fontSize: 16, fontWeight: 500,
    }}>{symbol}</div>
  );
}

function IconHanzi({ glyph, color }) {
  return (
    <div className="mn-hanzi" style={{
      width: 32, height: 32, borderRadius: 8,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `color-mix(in oklab, ${color} 18%, transparent)`,
      color, fontSize: 17, fontWeight: 500,
    }}>{glyph}</div>
  );
}

function Chevron() {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
      <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
