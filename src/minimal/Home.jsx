/* global __BUILD_HASH__, __BUILD_DATE__ */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { speakSentence } from './audio.js';
import {
  dueCount,
  refreshIdsInLevels,
  HSK_BEAT_RATIO,
  HSK_TOTALS,
  currentHskTarget,
  learningStockStats,
} from './data.js';
import { allowedHskLevels, paywallEnabled, isTrialing, isTrialEnded, trialDaysLeft } from './plan.js';
import { loadBlooms } from '../utils/blooms.js';
import DrillPicker from './DrillPicker.jsx';
import DrillTile from './DrillTile.jsx';
import { getDrill, drillSkillColor, pickHomeDrillShelf, getHomeDrillShelfSeed, drillFocusAt, readPinnedDrillIds, togglePinnedDrill } from './drills.js';
import { isToneWarmupDone } from './toneWarmup.js';
import { getPathDone } from './pathProgress.js';
import { getBeltWins } from './belts.js';
import { getDailyTier, FIRST_TIER } from './dailyTiers.js';
import HelpTip from './HelpTip.jsx';
import TierEmblem from './TierEmblem.jsx';
import EmptyRankBadge from './EmptyRankBadge.jsx';
import { FeedbackTrigger } from './FeedbackFab.jsx';
import { GoogleMark } from './AuthUI.jsx';
import { getClassLevel } from './classCap.js';
import { useListNav } from './keyboard/useListNav.js';
import {
  masterySummary,
  takeSuggestions,
  consumeSuggestion,
} from './phoneticsLedger.js';
import { ALL_VOCAB, VOCAB_BY_ID, ensureHskLevels } from '../constants/vocabData.js';
import { getTodayPathSteps } from './todayPath.js';
import { useUiLanguage } from './useUiLanguage.js';
import {
  hskCampaignFromBreakdown,
  campaignGoalCopy,
  campaignScoreCopy,
  todayEffortCopy,
  pipelineShapeFromDomainFunnels,
} from './homeProgress.js';
import {
  inventoryBreakdowns,
  grammarInventoryBreakdown,
  domainFunnelsFromBreakdowns,
} from './inventoryFunnels.js';

/**
 * Short Confucian lines on learning — one per calendar day under the Today title.
 * Keep translations plain and practice-facing (not academic footnotes).
 */
const LEARNING_SAYINGS = [
  { zh: '学而时习之', py: 'Xué ér shí xí zhī', en: 'Learn and practise often' },
  { zh: '温故而知新', py: 'Wēn gù ér zhī xīn', en: 'Review the old to know the new' },
  { zh: '学而不思则罔', py: 'Xué ér bù sī zé wǎng', en: 'Learn without thinking, and you stay lost' },
  { zh: '思而不学则殆', py: 'Sī ér bù xué zé dài', en: 'Think without learning, and you wear out' },
  { zh: '三人行，必有我师', py: 'Sān rén xíng, bì yǒu wǒ shī', en: 'Among three, one can teach me' },
  { zh: '敏而好学，不耻下问', py: 'Mǐn ér hào xué, bù chǐ xià wèn', en: 'Keen to learn, never too proud to ask' },
  { zh: '知之者不如好之者', py: 'Zhī zhī zhě bù rú hào zhī zhě', en: 'To love learning beats only knowing' },
  { zh: '学如不及，犹恐失之', py: 'Xué rú bù jí, yóu kǒng shī zhī', en: 'Study as if you might never catch up' },
  { zh: '日知其所亡', py: 'Rì zhī qí suǒ wú', en: 'Each day, notice what you still lack' },
  { zh: '博学而笃志', py: 'Bó xué ér dǔ zhì', en: 'Learn widely, hold purpose firm' },
  { zh: '切问而近思', py: 'Qiè wèn ér jìn sī', en: 'Ask closely, think on what is near' },
  { zh: '有朋自远方来，不亦乐乎', py: 'Yǒu péng zì yuǎn fāng lái, bù yì lè hū', en: 'A friend from afar — is that not joy?' },
  { zh: '过则勿惮改', py: 'Guò zé wù dàn gǎi', en: 'When wrong, do not fear to change' },
  { zh: '不怨天，不尤人', py: 'Bù yuàn tiān, bù yóu rén', en: 'Blame neither heaven nor others' },
];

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
                               onUpgrade, overlayOpen = false, onOpenLibrary, onOpenCharacters, onOpenSounds, onOpenGrammar, onOpenTale,
                               user = null, onSignIn = null, onSignOut = null, signingIn = false }) {
  const { t } = useUiLanguage();
  const { srsMap } = snapshot;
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
    return inventoryBreakdowns(focusVocab, srsMap);
  }, [hsk.level, srsMap, focusVocabVersion]);
  const grammarBreakdown = useMemo(() => {
    const studied = snapshot.itemsStudied ?? studiedEverCount;
    return grammarInventoryBreakdown(hsk.level, studied, allowedHskLevels(snapshot.hsk));
  }, [hsk.level, snapshot.itemsStudied, studiedEverCount, snapshot.hsk]);
  const hskNextLevel = hsk.level < 3 ? hsk.level + 1 : null;
  const campaign = useMemo(
    () => hskCampaignFromBreakdown(territoryBreakdowns.meanings, hsk.total, HSK_BEAT_RATIO),
    [territoryBreakdowns.meanings, hsk.total],
  );
  const domainFunnels = useMemo(
    () => domainFunnelsFromBreakdowns(territoryBreakdowns, grammarBreakdown, hsk.total),
    [territoryBreakdowns, grammarBreakdown, hsk.total],
  );
  const campaignCopy = useMemo(
    () => campaignGoalCopy(
      hsk.level,
      hskNextLevel,
      campaign.remaining,
      campaign.target,
      campaign.learned,
      t,
      Math.round(HSK_BEAT_RATIO * 100),
    ),
    [hsk.level, hskNextLevel, campaign.remaining, campaign.target, campaign.learned, t],
  );
  const campaignFresh = progressReady
    && (campaign.weightedPct || 0) === 0
    && (campaign.learned || 0) === 0;
  const campaignScore = useMemo(
    () => campaignScoreCopy(hsk.level, t, { fresh: campaignFresh }),
    [hsk.level, t, campaignFresh],
  );
  // Cross-domain Learning load — used only to pick the digesting CTA, not shown as a lecture.
  const pipelineShape = useMemo(
    () => pipelineShapeFromDomainFunnels(domainFunnels),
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
  // Tap-to-play highlight for the desktop maxim's hanzi — same fire/clear
  // shape as Study's useCardAudio: set true immediately, clear once the
  // recording actually finishes (not just once playback starts).
  const [mottoSpeaking, setMottoSpeaking] = useState(false);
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
    // Smart Mix still uses meaning stock; CTA also digests when the full
    // cross-domain pipeline is elevated (chars/sounds/grammar backlog).
    const digesting = learningStock.level === 'overload' || learningStock.level === 'elevated'
      || pipelineShape.level === 'overload' || pipelineShape.level === 'elevated';
    if (pathComplete) {
      return {
        kind: 'study',
        cta: digesting
          ? t('Continue learning')
          : t('Keep studying'),
        run: () => onStudy?.(null, { endless: true, postPathExtra: true }),
      };
    }
    return {
      kind: 'study',
      cta: digesting
        ? t('Continue learning')
        : t("Take today's path"),
      run: () => startPrimary?.(),
    };
  }, [pathComplete, onStudy, startPrimary, t, learningStock.level, pipelineShape.level]);

  const itemsStudied = snapshot.itemsStudied || studiedEverCount || 0;
  const daySeed = useMemo(() => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }, []);
  // Session-stable mix of the live catalogue (locked + unlocked, shuffled).
  // Seed is written in sessionStorage and bumped when a sitting ends, so the
  // wall changes each time the learner comes back to Today.
  const [shelfSeed] = useState(() => getHomeDrillShelfSeed());
  const [pinnedIds, setPinnedIds] = useState(() => readPinnedDrillIds());
  const homeDrills = useMemo(
    () => pickHomeDrillShelf(itemsStudied, { seed: shelfSeed, pinnedIds }),
    [itemsStudied, shelfSeed, pinnedIds],
  );
  const onTogglePin = (id) => setPinnedIds(togglePinnedDrill(id));
  // Correct-answer counts, read fresh each render (cheap localStorage parse) so a
  // drill just finished shows its new level on return. Same pattern as pathDone.
  const beltWins = getBeltWins();

  const launchFeaturedDrill = (drill) => {
    if (!drill) return;
    if (drill.launch === 'bloom') { onBloom?.(); return; }
    if (drill.launch === 'tones') { onToneGym?.(); return; }
    if (drill.launch === 'notebook') { onNotebookCopy?.(); return; }
    if (drill.launch === 'study') { onStudy?.(null, { drill: drill.id }); }
  };

  // One Confucian line under the title, stable for the calendar day.
  // Rank / due / refresh live on the hero — not here.
  const worldLine = useMemo(() => {
    const saying = LEARNING_SAYINGS[Math.abs(daySeed) % LEARNING_SAYINGS.length];
    return {
      text: `${saying.zh} · ${saying.py} · ${t(saying.en)}`,
      sayingZh: saying.zh,
      sayingPy: saying.py,
      sayingEn: t(saying.en),
    };
  }, [daySeed, t]);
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
      {/* Header. Title and the daily saying stay stacked on the left.
          The round controls sit beside that block, vertically centered —
          not on their own row, and not to the left of the saying. */}
      <div style={{
        padding: isDesktop ? '4px 0 16px' : '12px 20px 4px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
        // On narrow phones (~390px), let the control cluster wrap onto a second
        // line so it never overlaps the big "Today" title. Keeps all controls at
        // ≥44px targets while preserving the existing chrome.
        flexWrap: 'wrap',
        rowGap: 8,
      }}>
        <div style={{ flex: '1 1 auto', minWidth: 0 }}>
          {/* Sole page heading — nav tab stays "Today"; rank/notifications use different labels.
              Don't set font:inherit — that wiped .mn-display (34px) and left a tiny
              title, so the header row (title vs settings gear) looked off-center. */}
          <h1 className="mn-display" style={{ margin: 0 }}>{t('Today')}</h1>
          <div className="mn-caption" style={{
            marginTop: 6, fontSize: isDesktop ? 16 : 14, lineHeight: 1.4,
            color: 'var(--mn-text-2)',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>
            <button
              type="button"
              className={`mn-hanzi mn-pressable${mottoSpeaking ? ' mn-speaking' : ''}`}
              onClick={() => {
                setMottoSpeaking(true);
                Promise.resolve(speakSentence(worldLine.sayingZh, { wait: true }))
                  .catch(() => {})
                  .finally(() => setMottoSpeaking(false));
              }}
              aria-label={`${t('Play sentence')}: ${worldLine.sayingZh}`}
              style={{
                fontSize: 'inherit', lineHeight: 'inherit', background: 'transparent',
                border: 0, padding: 0, cursor: 'pointer', display: 'inline',
              }}
            >
              {worldLine.sayingZh}
            </button>
            {' '}
            <span className="mn-mono" style={{ color: 'var(--mn-text-3)', fontSize: '0.92em' }}>
              ({worldLine.sayingPy})
            </span>
            {` · ${worldLine.sayingEn}`}
          </div>
        </div>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
          // When the header wraps, keep the controls right-aligned on their line.
          marginLeft: 'auto',
        }}>
          {!isDesktop && onSignIn && !user && (
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              aria-busy={signingIn}
              aria-label={t('Sign in with Google')}
              data-testid="home-google-signin"
              className="mn-pressable"
              style={{
                height: 44, minHeight: 44, padding: '0 12px', borderRadius: 999,
                background: 'color-mix(in oklab, var(--mn-text) 7%, transparent)',
                display: 'flex', alignItems: 'center', gap: 8,
                color: 'var(--mn-text)', fontSize: 13, fontWeight: 600,
              }}
            >
              <GoogleMark />
              <span>{signingIn ? t('Signing in…') : t('Sign in')}</span>
            </button>
          )}
          {!isDesktop && user && (
            <button
              type="button"
              onClick={onOpenSettings || onSignOut}
              aria-label={user.displayName || t('Account')}
              data-testid="home-google-account"
              className="mn-pressable"
              style={{
                width: 44, height: 44, minHeight: 44, borderRadius: 999,
                background: 'color-mix(in oklab, var(--mn-text) 7%, transparent)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                overflow: 'hidden', padding: 0,
              }}
            >
              {user.photoURL ? (
                <img src={user.photoURL} alt="" referrerPolicy="no-referrer" style={{ width: 44, height: 44 }} />
              ) : (
                <span style={{ fontSize: 14, fontWeight: 650, color: 'var(--mn-tint)' }}>
                  {(user.displayName || user.email || '?').trim()[0]?.toUpperCase()}
                </span>
              )}
            </button>
          )}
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
                width: 44, height: 44, minHeight: 44, borderRadius: 999,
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
              width: 44, height: 44, minHeight: 44, borderRadius: 999,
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
                width: 44, height: 44, minHeight: 44, borderRadius: 999,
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
          Stripe Checkout; Ko-fi only if checkout 503s). */}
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
            </div>
            <div className="mn-hero-rank-cluster">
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

          <div className="mn-campaign" aria-label={t('HSK {n} target', { n: hsk.level })}>
            <div
              className="mn-campaign-target"
              aria-label={progressReady
                ? `${campaignScore}. ${
                    hskNextLevel
                      ? (campaign.remaining <= 0
                        ? t('HSK {lvl} is ready to open', { lvl: hskNextLevel })
                        : t('Next level unlocks at {pct}% Learned meanings', {
                          pct: Math.round(HSK_BEAT_RATIO * 100),
                        }))
                      : t('Complete this level at {pct}% Learned meanings', {
                        pct: Math.round(HSK_BEAT_RATIO * 100),
                      })
                  }`
                : t('HSK {n} target', { n: hsk.level })}
            >
              <div className="mn-campaign-target-copy">
                {progressReady ? campaignScore : '—'}
                <HelpTip title={t('HSK {n}', { n: hsk.level })}>
                  {campaignFresh
                    ? t('The bar moves as you study: Learned counts fully, Learning half, first meetings a little. Opening the next level still needs {pct}% of meanings Learned.', {
                      pct: Math.round(HSK_BEAT_RATIO * 100),
                    })
                    : t('The bar moves as you study: Learned counts fully, Learning half, first meetings a little. Opening the next level still needs {pct}% of meanings Learned. Meanings, characters, sounds, and grammar live under Progress.', {
                      pct: Math.round(HSK_BEAT_RATIO * 100),
                    })}
                </HelpTip>
              </div>
              <div
                className="mn-campaign-target-meter"
                style={campaignFresh ? { gridTemplateColumns: '1fr' } : undefined}
              >
                <div className="mn-campaign-target-track-wrap">
                  <div className="mn-campaign-target-track" aria-hidden="true">
                    <div
                      className="mn-campaign-target-fill"
                      style={{ width: showBar ? `${Math.round((campaign.weightedRatio || 0) * 1000) / 10}%` : '0%' }}
                    />
                  </div>
                  {/* Fixed notch at beat ratio — unlock is Learned-meanings, not weighted fill.
                      Hidden on a fresh account so day one isn't a 90% debt mark. */}
                  {!campaignFresh && (
                  <div
                    className={`mn-campaign-unlock-mark${campaign.remaining <= 0 ? ' is-met' : ''}`}
                    style={{ left: `${Math.round(HSK_BEAT_RATIO * 100)}%` }}
                    title={
                      hskNextLevel
                        ? (campaign.remaining <= 0
                          ? t('HSK {lvl} is ready to open', { lvl: hskNextLevel })
                          : t('Unlock HSK {lvl} at {pct}% Learned', {
                            lvl: hskNextLevel,
                            pct: Math.round(HSK_BEAT_RATIO * 100),
                          }))
                        : t('Complete HSK {n} at {pct}% Learned', {
                          n: hsk.level,
                          pct: Math.round(HSK_BEAT_RATIO * 100),
                        })
                    }
                    role="img"
                    aria-label={
                      hskNextLevel
                        ? (campaign.remaining <= 0
                          ? t('HSK {lvl} is ready to open', { lvl: hskNextLevel })
                          : t('Unlock HSK {lvl} at {pct}% Learned', {
                            lvl: hskNextLevel,
                            pct: Math.round(HSK_BEAT_RATIO * 100),
                          }))
                        : t('Complete HSK {n} at {pct}% Learned', {
                          n: hsk.level,
                          pct: Math.round(HSK_BEAT_RATIO * 100),
                        })
                    }
                  />
                  )}
                </div>
                {!campaignFresh && (
                <span className="mn-campaign-target-pct">
                  {progressReady ? `${campaign.weightedPct}%` : '—'}
                </span>
                )}
              </div>
            </div>
          </div>

          <div
            className="mn-today-effort"
            style={{ '--mn-today-effort-color': heroColor }}
            aria-label={t('Today\'s cards')}
          >
            <div className="mn-today-effort-label">
              {t('Your goal today (cards studied)')}
              <HelpTip title={t('Your goal today (cards studied)')}>
                Every card you finish today counts — reviews and new words. Reach the goal for a strong day; climb ranks from 蛇 to 龙. Resets each morning.
              </HelpTip>
            </div>
            <div className="mn-today-effort-meter">
              <div className="mn-today-effort-track" aria-hidden="true">
                <div
                  className="mn-today-effort-fill"
                  style={{ width: showBar ? `${Math.round(todayEffort.ratio * 100)}%` : '0%' }}
                />
              </div>
              <span className="mn-today-effort-count">
                <strong>{todayEffort.current}</strong>/{todayEffort.goal}
              </span>
            </div>
          </div>

          <button
            className="mn-cta"
            data-tour="today-cta"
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

      </div>

      <div className="mn-home-col">
      {/* Practice — curated session shortcuts. Heads the RIGHT rail on desktop,
          above the Notifications log: pairing the short action card with the one
          growable element (the log) lets that column stretch to match the taller
          Hero + Skills column on the left. On mobile it follows Skills, above the
          log. Per-skill drills live on the radar (tap a spoke) and in the "All
          drills" picker, and Meanings lives under Knowledge, so none are duplicated. */}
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
            else if (launch.kind === 'tale') onClick = () => onOpenTale?.(launch.opts || {});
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
                          <div className="mn-path-title">{t(s.title, s.titleParams)}</div>
                          {s.blurb && <div className="mn-caption mn-path-blurb">{t(s.blurb, s.blurbParams)}</div>}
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

      </div>

      {/* Your drills — full-width band under hero + path (2-over-1). */}
      <div className="mn-section mn-home-drills-section" style={{ padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            {t('Your drills')}
            <HelpTip title={t('Your drills')}>
              A rotating sample of the catalogue — some you can play, some still locked. Pin up to six from All drills to keep them in the first row. Each open drill shows a level from 1 to 99, which climbs when you get that drill right. The rest reshuffles after each sitting.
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
          {/* Skill colour owns the tile (what it trains). The level under the name
              is how far you've taken that drill, in the same ink. Same component
              the All-drills picker uses, so the catalogue looks like the thing
              it catalogues. */}
          {homeDrills.map(({ drill: d, locked }) => {
            const need = drillFocusAt(d);
            return (
              <DrillTile
                key={d.id}
                drill={d}
                color={drillSkillColor(d)}
                wins={beltWins[d.mode || d.id] || 0}
                locked={locked}
                lockHint={locked ? `Unlocks at ${need} words studied` : null}
                pinned={pinnedIds.includes(d.id)}
                onTogglePin={onTogglePin}
                onClick={() => launchFeaturedDrill(d)}
              />
            );
          })}
        </div>
      </div>

      {/* Notifications now live in a sheet behind the header bell — see
          NotificationsSheet below. Keeping the log always-rendered here cost ~600px
          of a 748px phone viewport for a passive changelog. */}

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
          pinnedIds={pinnedIds}
          onTogglePin={onTogglePin}
          onPick={(kind, payload) => {
            // Leave the picker up when a drill actually starts, so it fades out
            // with the page. Close it when the launch is refused.
            let started = false;
            if (kind === 'study') started = onStudy(payload) !== false;
            else if (kind === 'drill') started = onStudy(null, { drill: payload }) !== false;
            else if (kind === 'weak') started = onStudy(null, { weakOnly: true }) !== false;
            else if (kind === 'bloom') started = !!onBloom && onBloom() !== false;
            else if (kind === 'tones') started = !!onToneGym && onToneGym() !== false;
            else if (kind === 'notebook') started = !!onNotebookCopy && onNotebookCopy() !== false;
            if (!started) {
              setPickerOpen(false);
              setHighlightDrill(null);
            }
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
          onStudy={() => { setNotifOpen(false); setNotifIndex(-1); onStudy?.(); }}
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
function NotificationsSheet({ notifications, unreadCount, isDesktop, activeIndex = -1, onMarkAllRead, onOpen, onClose, onStudy }) {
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
          <div
            data-testid="today-notif-empty"
            style={{ padding: '28px 16px 16px', textAlign: 'center' }}
          >
            <div className="mn-hanzi-kai" style={{ fontSize: 30, color: 'var(--mn-text-3)', marginBottom: 'var(--mn-sp-2)' }}>静</div>
            <div className="mn-title-1" style={{ fontSize: 18, marginBottom: 8 }}>
              {t('All quiet for now')}
            </div>
            <div className="mn-caption" style={{ maxWidth: 280, margin: '0 auto 16px', lineHeight: 1.45 }}>
              {t('New drills, tales, and streak milestones will land here. Take today’s path while the log is empty.')}
            </div>
            {typeof onStudy === 'function' && (
              <button
                type="button"
                className="mn-cta"
                data-testid="today-notif-study"
                onClick={onStudy}
                style={{ height: 40, minWidth: 160, fontSize: 14 }}
              >
                {t("Take today's path")}
              </button>
            )}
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
// than linking a payment provider directly — the Paywall sheet owns checkout.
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
