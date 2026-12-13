/* global __BUILD_HASH__, __BUILD_DATE__ */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { speakSentence } from './audio.js';
import {
  HSK_BEAT_RATIO,
  HSK_TOTALS,
  currentHskTarget,
  dueCount,
  dueTomorrowCount,
  learningStockStats,
} from './data.js';
import { allowedHskLevels, paywallEnabled, isTrialing, isTrialEnded, trialDaysLeft } from './plan.js';
import DrillPicker from './DrillPicker.jsx';
import { getDrill, drillSkillColor, readPinnedDrillIds, togglePinnedDrill } from './drills.js';
import TodayFocus from './TodayFocus.jsx';
import { getPathDone } from './pathProgress.js';
import { getDailyTier } from './dailyTiers.js';
import HelpTip from './HelpTip.jsx';
import TierEmblem from './TierEmblem.jsx';
import { GoogleMark } from './AuthUI.jsx';
import PageHeader from './PageHeader.jsx';
import { getClassLevel } from './classCap.js';
import { useListNav } from './keyboard/useListNav.js';
import {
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

export default function Home({ snapshot, progressReady = true, onStudy, onDailySession, onBloom, onToneGym, onNotebookCopy, isDesktop,
                               notifications = [], onOpenNotification, onMarkAllRead,
                               onUpgrade, overlayOpen = false, onOpenCharacters, onOpenTale,
                               user = null, onSignIn = null, signingIn = false }) {
  const { t } = useUiLanguage();
  const { srsMap } = snapshot;
  const studiedEverCount = snapshot.studiedEverCount ?? snapshot.studiedCount ?? 0;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
    percentage: snapshot.daily?.percentage ?? 0,
    remaining: snapshot.daily?.remaining ?? (snapshot.daily?.goal ?? 20) - (snapshot.daily?.current ?? 0),
  };
  // Daily rank ladder for the day (蛇 → 龙). Falls back to a fresh
  // compute if an older snapshot lacks the field.
  const tier = snapshot.daily?.tier ?? getDailyTier(daily.current, daily.goal);
  // Daily bar colour follows the earned rank; neutral before the first one.
  const heroColor = tier.current ? tier.current.color : 'var(--mn-tint)';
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
  // Which path steps are already ticked off today. Read fresh each render (cheap
  // localStorage parse) — Home remounts on return from a session, so a round just
  // finished shows as done immediately.
  const pathDone = getPathDone();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  // Tap-to-play highlight for the desktop maxim's hanzi — same fire/clear
  // shape as Study's useCardAudio: set true immediately, clear once the
  // recording actually finishes (not just once playback starts).
  const [mottoSpeaking, setMottoSpeaking] = useState(false);
  // A drill id to spotlight when the picker opens from a notification, so the
  // unlocked drill is found instantly rather than hunted for in the catalogue.
  const [highlightDrill, setHighlightDrill] = useState(null);
  // Bumped when Today's focus rewrites the local path plan.
  const [pathRev, setPathRev] = useState(0);
  // Today's path is the core content, so it is always open (no collapse
  // chrome on any width). The drill catalogue renders inline: always open on
  // desktop, collapsed by default on phones to save scroll height. The
  // learner's explicit phone choice is session-scoped.
  const [drillsOpen, setDrillsOpen] = useState(() => isDesktop || sectionIsOpen('drills', false));

  // Primary CTA delegates to MinimalApp, which launches the first unchecked item
  // from the frozen Today's Path. CTA does not restate the due count — the Due
  // stat above is the one number.
  const startPrimary = onDailySession || onStudy;
  const pathComplete = (() => {
    void pathRev;
    const steps = getTodayPathSteps({ snapshot });
    return steps.length > 0 && steps.every((step) => pathDone.has(step.key));
  })();
  const learningStock = useMemo(
    () => learningStockStats(srsMap || {}),
    [srsMap],
  );
  const nextStep = (() => {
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
  })();

  const daySeed = useMemo(() => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }, []);
  // Session-stable mix of the live catalogue (locked + unlocked, shuffled).
  // Seed is written in sessionStorage and bumped when a sitting ends, so the
  // wall changes each time the learner comes back to Today.
  const [pinnedIds, setPinnedIds] = useState(() => readPinnedDrillIds());
  const onTogglePin = (id) => setPinnedIds(togglePinnedDrill(id));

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

  // Bars hold at 0 until first paint so the fill can sweep in.
  // Reduced-motion starts full-width.
  const showBar = ringSwept && progressReady;

  // Today's path rows, with their launchers resolved. Computed once per render
  // and shared by the hero's zero-state line and the path panel.
  const steps = (() => {
    void pathRev;
    return getTodayPathSteps({ snapshot, daySeed }).map((s) => {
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
  })();
  // The first unfinished step is "now". Everything before it is ticked,
  // everything after waits its turn — finishing a round promotes the next row.
  const nowIdx = steps.findIndex((s) => !pathDone.has(s.key));
  const stepsLeft = steps.filter((s) => !pathDone.has(s.key)).length;

  // Zero state: nothing learned yet and no cards today. The hero then explains
  // what today's session does in one line, instead of showing empty bars.
  const showLevelBar = progressReady && !campaignFresh;
  const showDailyBar = todayEffort.current > 0;
  const heroLine = (() => {
    if (pathComplete) {
      // Close the day and say what's next, instead of inviting more.
      const back = dueTomorrowCount(srsMap);
      if (back === 1) return t('Done for today. 1 meaning comes back tomorrow.');
      return back > 1
        ? t('Done for today. {n} meanings come back tomorrow.', { n: back })
        : t('Done for today. See you tomorrow.');
    }
    if (campaignFresh && todayEffort.current === 0 && steps.length) {
      // The default first step meets new words; a Today's focus can put a
      // different drill first, so name it rather than promise new words.
      return steps[0].launch?.kind === 'daily'
        ? t('{n} short steps today, starting with your first HSK {lvl} meanings.', {
          n: steps.length, lvl: hsk.level,
        })
        : t('{n} short steps today, starting with {first}.', {
          n: steps.length, first: t(steps[0].title, steps[0].titleParams),
        });
    }
    return null;
  })();
  // Under the level title: the size of the level, then how much of it is Learned.
  const levelSub = hsk.total > 0
    ? ((campaign.learned || 0) > 0
      ? t('{n} of {total} meanings learned', { n: campaign.learned, total: hsk.total })
      : t('{total} meanings in this level', { total: hsk.total }))
    : null;
  // Before the first card: one honest line tying the due pile to the goal, so
  // "80 due" and "0 / 20 cards" don't read as two competing targets. Once the
  // day has started, the line under the bar is the rank note instead.
  const dueNow = useMemo(() => dueCount(srsMap), [srsMap]);
  const dueNote = !pathComplete && dueNow > 0 && todayEffort.current === 0
    ? (dueNow >= daily.goal
      ? t('{due} reviews due. A full day is {goal} cards — the rest can wait.', { due: dueNow, goal: daily.goal })
      : dueNow === 1
        ? t('1 review due — today’s {goal} cards cover it.', { goal: daily.goal })
        : t('{due} reviews due — today’s {goal} cards cover them.', { due: dueNow, goal: daily.goal }))
    : null;
  // The path already opens with Smart Mix, so Your drills doesn't repeat it.
  const pathHasMix = steps.some((s) => s.launch?.kind === 'daily');
  const drillsHelp = t('Practise something specific: one skill or one drill. Today’s path above is the plan for the day. Pin a drill to keep it in Favourites. Each drill has a level (LV) from 1 to 99 that climbs as you answer it correctly.');
  // One quiet line under the daily bar: how far to the next daily rank.
  const rankNote = tier.atApex
    ? t('Top rank for today: {rank}', { rank: '龙 Dragon' })
    : tier.next && tier.toNext > 0
      ? t('{n} more cards to reach {rank}', { n: tier.toNext, rank: `${tier.next.hanzi} ${tier.next.en}` })
      : null;
  const unlockLabel = hskNextLevel
    ? (campaign.remaining <= 0
      ? t('HSK {lvl} is ready to open', { lvl: hskNextLevel })
      : t('Unlock HSK {lvl} at {pct}% Learned', {
        lvl: hskNextLevel, pct: Math.round(HSK_BEAT_RATIO * 100),
      }))
    : t('Complete HSK {n} at {pct}% Learned', {
      n: hsk.level, pct: Math.round(HSK_BEAT_RATIO * 100),
    });

  const bell = (
    <button
      type="button"
      onClick={() => setNotifOpen(true)}
      aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      title={t('Notifications')}
      className="mn-header-icon mn-pressable"
    >
      <svg width="19" height="19" viewBox="0 0 24 24" fill="none"
           stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
      {unreadCount > 0 && (
        <span className="mn-mono mn-count-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
      )}
    </button>
  );

  return (
    <div className="mn-stagger mn-today">
      {/* One page header (title, the day's saying, actions). Phone header keeps
          only Sign in (while signed out) and the notifications bell; theme,
          settings, feedback and the guided tour live under More → Settings,
          and on desktop in the sidebar. */}
      <PageHeader
        title={t('Today')}
        // The saying is a desktop flourish: on phones it costs a line above
        // the hero for no study value.
        subtitle={isDesktop && (
          <>
            <button
              type="button"
              className={`mn-hanzi mn-pressable mn-today-saying-zh${mottoSpeaking ? ' mn-speaking' : ''}`}
              onClick={() => {
                setMottoSpeaking(true);
                Promise.resolve(speakSentence(worldLine.sayingZh, { wait: true }))
                  .catch(() => {})
                  .finally(() => setMottoSpeaking(false));
              }}
              aria-label={`${t('Play sentence')}: ${worldLine.sayingZh}`}
              title={t('Play sentence')}
            >
              {worldLine.sayingZh}
            </button>
            {' '}
            <span className="mn-mono">({worldLine.sayingPy})</span>
            {` · ${worldLine.sayingEn}`}
          </>
        )}
        actions={(
          <>
            {!isDesktop && onSignIn && !user && (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                aria-busy={signingIn}
                aria-label={t('Sign in with Google')}
                title={signingIn ? t('Signing in…') : t('Sign in with Google')}
                data-testid="home-google-signin"
                className="mn-header-icon mn-pressable mn-home-signin"
                style={{ height: 44, minHeight: 44 }}
              >
                <GoogleMark />
                <span className="mn-home-signin-label">{signingIn ? t('Signing in…') : t('Sign in')}</span>
              </button>
            )}
            {bell}
          </>
        )}
      />

      {/* Trial status / trial-ended nudge — only while the paywall is live. */}
      <TrialBanner onUpgrade={onUpgrade} />

      <div className="mn-today-grid">
        {/* Hero: level, today's goal, and the one primary action. Sizes to its
            content; it never stretches to the path's height. */}
        <section className="mn-today-hero" data-tour="today-hero" aria-label={t('Today')}>
          <div className="mn-today-hero-head">
            {/* A cinnabar seal with the level numeral — the card's identity, in
                the same red as the 多面 mark. */}
            <span className="mn-today-seal" aria-hidden="true">
              <span>{['一', '二', '三'][hsk.level - 1] || hsk.level}</span>
              <span>级</span>
            </span>
            <div className="mn-today-level-text">
              <h2 className="mn-today-level">{campaignCopy.title}</h2>
              {levelSub && <p className="mn-today-level-sub">{levelSub}</p>}
            </div>
            {tier.current && (
              <span
                className="mn-today-rank"
                title={todayEffort.rankLabel || t('Daily rank')}
                aria-label={`Rank ${todayEffort.rankLabel || ''}`}
              >
                <TierEmblem
                  variant="icon"
                  id={tier.current.id}
                  size={36}
                  active={!!tier.atApex}
                  iconColor="#fff"
                  progress={tier.atApex ? 1 : (tier.ringValue ?? 0)}
                  progressColor={tier.atApex ? 'var(--mn-gold)' : (tier.next?.color || tier.current.color)}
                />
              </span>
            )}
          </div>

          {/* Body: the line and meters stay together as one block, centred
              between the header and the button when the card is stretched. */}
          <div className="mn-today-hero-body">
          {heroLine && <p className="mn-today-lede">{heroLine}</p>}

          {showLevelBar && (
            <div className="mn-today-meter" aria-label={`${campaignScore}. ${unlockLabel}`}>
              <div className="mn-today-meter-row">
                <span className="mn-today-meter-label">
                  {t('Level progress')}
                  <HelpTip title={t('HSK {n}', { n: hsk.level })}>
                    {t('The bar moves as you study: Learned counts fully, Learning half, first meetings a little. Opening the next level still needs {pct}% of meanings Learned. Meanings, characters, sounds, and grammar live under Progress.', {
                      pct: Math.round(HSK_BEAT_RATIO * 100),
                    })}
                  </HelpTip>
                </span>
                <span className="mn-today-meter-value">{campaign.weightedPct}%</span>
              </div>
              <div className="mn-today-track" aria-hidden="true">
                <div
                  className="mn-today-fill is-level"
                  style={{ width: showBar ? `${Math.round((campaign.weightedRatio || 0) * 1000) / 10}%` : '0%' }}
                />
                <div
                  className={`mn-today-unlock-mark${campaign.remaining <= 0 ? ' is-met' : ''}`}
                  style={{ left: `${Math.round(HSK_BEAT_RATIO * 100)}%` }}
                  title={unlockLabel}
                />
              </div>
            </div>
          )}

          <div
            className="mn-today-meter"
            style={{ '--mn-today-effort-color': heroColor }}
            aria-label={t('Today\'s cards')}
          >
            <div className="mn-today-meter-row">
              <span className="mn-today-meter-label">
                {t('Daily goal')}
                <HelpTip title={t('Daily goal')}>
                  Every card you finish today counts — reviews and new meanings. Reach the goal for a strong day; climb ranks from 蛇 to 龙. Resets each morning.
                </HelpTip>
              </span>
              <span className="mn-today-meter-value mn-today-effort-count">
                <strong>{todayEffort.current}</strong> / {todayEffort.goal} {t('cards')}
              </span>
            </div>
            {showDailyBar && (
              <>
                <div className="mn-today-track" aria-hidden="true">
                  <div
                    className="mn-today-fill is-daily"
                    style={{ width: showBar ? `${Math.round(todayEffort.ratio * 100)}%` : '0%' }}
                  />
                </div>
                {rankNote && <div className="mn-today-meter-note">{rankNote}</div>}
              </>
            )}
            {dueNote && <div className="mn-today-meter-note mn-today-due-note">{dueNote}</div>}
          </div>

          </div>

          <button
            className="mn-cta mn-today-cta"
            data-tour="today-cta"
            onClick={nextStep.run}
            disabled={overlayOpen}
            aria-disabled={overlayOpen || undefined}
            style={overlayOpen ? { opacity: 0.55, cursor: 'not-allowed' } : undefined}
          >
            {nextStep.cta}
          </button>
          {classLevel != null && (
            <p className="mn-today-meter-note" style={{ textAlign: 'center', margin: 0 }}>
              Your class is focusing on HSK {classLevel}.
            </p>
          )}
        </section>

        {/* Today's path — the numbered steps are the panel's content; the focus
            picker is a compact control in its header, not a wall of toggles
            above the steps. */}
        <section className="mn-today-path mn-home-path-section" data-tour="today-path" aria-labelledby="mn-today-path-title">
          <div className="mn-today-sec-head">
            <h2 className="mn-today-sec-title" id="mn-today-path-title">
              {t('Today’s path')}
              <HelpTip title={t('Today’s path')}>
                “Take today’s path” opens the first unfinished row. Tapping a row opens that exact item, even if it is already ticked.
              </HelpTip>
            </h2>
            <span className="mn-today-sec-meta">
              {stepsLeft > 0
                ? t('{n} of {total} left', { n: stepsLeft, total: steps.length })
                : t('All done')}
            </span>
            <TodayFocus
              snapshot={snapshot}
              pathDone={pathDone}
              steps={steps}
              onApplied={() => setPathRev((n) => n + 1)}
            />
          </div>
          <ol className="mn-path" key={pathRev}>
            {steps.map((s, i) => {
              const done = pathDone.has(s.key);
              const isNow = i === nowIdx;
              return (
                <li className={`mn-path-step${done ? ' is-done' : ''}${isNow ? ' is-now' : ''}`} key={s.key}>
                  <button
                    type="button"
                    className="mn-path-row mn-pressable"
                    onClick={s.onClick}
                    aria-current={isNow ? 'step' : undefined}
                  >
                    <span className={`mn-path-num${done ? ' is-done' : isNow ? ' is-now' : ''}`} aria-hidden="true">
                      {done ? (
                        <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                          <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="2.2"
                                strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : i + 1}
                    </span>
                    <IconHanzi glyph={s.glyph} color={s.color} />
                    <span className="mn-path-text">
                      <span className="mn-path-title">{t(s.title, s.titleParams)}</span>
                      {s.blurb && <span className="mn-path-blurb">{t(s.blurb, s.blurbParams)}</span>}
                    </span>
                    {isNow ? <span className="mn-path-next">{t('Up next')}</span> : <Chevron />}
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      {/* Your drills — the full catalogue inline. Desktop: always open, a tile
          grid. Phone: collapsed until Show. */}
      <section className="mn-today-drills mn-home-drills-section" aria-labelledby="mn-today-drills-title">
        {isDesktop ? (
          <div className="mn-today-sec-head">
            <h2 className="mn-today-sec-title" id="mn-today-drills-title">
              {t('Your drills')}
              <HelpTip title={t('Your drills')}>{drillsHelp}</HelpTip>
            </h2>
            <span className="mn-today-sec-meta">{t('Practise something specific')}</span>
          </div>
        ) : (
          <SectionHead
            id="mn-today-drills-title"
            title={t('Your drills')}
            open={drillsOpen}
            onToggle={() => {
              const next = !drillsOpen;
              setDrillsOpen(next);
              writeSectionOpen('drills', next);
            }}
            help={(
              <HelpTip title={t('Your drills')}>{drillsHelp}</HelpTip>
            )}
          />
        )}
        {!isDesktop && drillsOpen && (
          <p className="mn-today-drills-lede">{t('Practise something specific')}</p>
        )}
        {(isDesktop || drillsOpen) && (
          <DrillPicker
            inline
            showMixLauncher={!pathHasMix}
            snapshot={snapshot}
            highlightDrill={highlightDrill}
            pinnedIds={pinnedIds}
            onTogglePin={onTogglePin}
            onPick={(kind, payload) => {
              if (kind === 'study') onStudy?.(payload);
              else if (kind === 'drill') onStudy?.(null, { drill: payload });
              else if (kind === 'weak') onStudy?.(null, { weakOnly: true });
              else if (kind === 'bloom') onBloom?.();
              else if (kind === 'tones') onToneGym?.();
              else if (kind === 'notebook') onNotebookCopy?.();
            }}
          />
        )}
      </section>

      {/* Build watermark — quiet, so Álvaro can tell which build is on screen.
          On desktop this lives in the sidebar foot instead. */}
      {!isDesktop && (
        <div className="mn-today-watermark">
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
function sectionIsOpen(key, defaultOpen = false) {
  try {
    const raw = JSON.parse(sessionStorage.getItem('dm_open') || '{}');
    // Tri-state: 1 → open, 0 → closed, undefined → fall back to the caller's
    // viewport-aware default. This lets desktop default to open without losing
    // the learner's explicit collapse (session-scoped).
    const stored = raw[key];
    if (stored === 1) return true;
    if (stored === 0) return false;
    return !!defaultOpen;
  } catch {
    return !!defaultOpen;
  }
}

function writeSectionOpen(key, open) {
  try {
    const raw = JSON.parse(sessionStorage.getItem('dm_open') || '{}');
    raw[key] = open ? 1 : 0;
    sessionStorage.setItem('dm_open', JSON.stringify(raw));
  } catch { /* private mode */ }
}

function SectionHead({ id, title, open, onToggle, help }) {
  const { t } = useUiLanguage();
  const label = open ? t('Hide') : t('Show');
  return (
    <div className="mn-section-head mn-collapse-head">
      <div className="mn-collapse-lead">
        <button type="button" id={id} className="mn-collapse-title" aria-expanded={open} onClick={onToggle}>
          {title}
        </button>
        {help}
      </div>
      <button
        type="button"
        className="mn-collapse-btn"
        aria-expanded={open}
        aria-label={label}
        onClick={onToggle}
      >
        <span>{label}</span>
        <svg className={open ? 'is-open' : ''} width="16" height="16" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
    </div>
  );
}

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

function TrialBanner({ onUpgrade }) {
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
    try { localStorage.setItem(TRIAL_ENDED_DISMISS_KEY, '1'); } catch { /* private mode */ }
    setEndedDismissed(true);
  };
  // The page gutter comes from the Today root (phones) or the shell (desktop),
  // so the strip lines up with the header and cards without its own padding.
  const wrap = (child) => <div className="mn-today-trial">{child}</div>;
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
      fontSize: 13, fontWeight: 600, color: 'var(--mn-on-primary)', background: color, cursor: 'pointer',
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
          fontSize: 13, fontWeight: 600, color: 'var(--mn-on-primary)', background: 'var(--mn-primary)',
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
      {keepBtn('var(--mn-primary)', 'Keep everything with Pro')}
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
