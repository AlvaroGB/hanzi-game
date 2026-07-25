/* global __BUILD_HASH__, __BUILD_DATE__ */
import { useEffect, useMemo, useState } from 'react';
import { dueCount, dueTomorrowCount, forgottenIdsInLevels, HSK_TOTALS } from './data.js';
import { allowedHskLevels, paywallEnabled, isPro, isTrialing, isTrialEnded, trialDaysLeft } from './plan.js';
import { loadBlooms } from '../utils/blooms.js';
import SkillRadar from './SkillRadar.jsx';
import DrillPicker from './DrillPicker.jsx';
import { getDrill, drillSkillColor } from './drills.js';
import { getDailyTier } from './dailyTiers.js';
import RankMedallion from './RankMedallion.jsx';
import HelpTip from './HelpTip.jsx';
import { getClassLevel } from './classCap.js';
import { previewSessionWords } from './sessionPreview.js';
import { useListNav } from './keyboard/useListNav.js';
import { masterySummary, takeSuggestions, consumeSuggestion } from './phoneticsLedger.js';
import { SOUND_SETS, CONTOUR, patternLabel } from '../constants/toneDrills.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';

// Human-readable label for a phonetics ledger element key, for the "Reinforce"
// row: `c:<setId>` → the contrast note ("zh vs z"), `tone:N` → the contour name,
// `pair:<pattern>` → the contour-pair label.
function reinforceLabel(key) {
  if (!key) return 'sounds';
  if (key.startsWith('c:')) {
    const set = SOUND_SETS.find(s => s.id === key.slice(2));
    return set ? set.note : key.slice(2);
  }
  if (key.startsWith('tone:')) {
    const n = key.slice(5);
    return `${CONTOUR[n] || n} tone`;
  }
  if (key.startsWith('pair:')) return patternLabel(key.slice(5));
  return key;
}

// Build watermark — git short-hash + build date, both stamped at build time
// (see vite.config.js `define`). Falls back to 'dev' on `vite dev`, where the
// constants may be absent.
const BUILD_HASH = typeof __BUILD_HASH__ !== 'undefined' ? __BUILD_HASH__ : 'dev';
const BUILD_DATE = typeof __BUILD_DATE__ !== 'undefined' ? __BUILD_DATE__ : '';

// The hero progress ring. Normally a partial arc filling toward the daily goal.
// When `complete` (goal met), the ring closes into a full, glowing band of the
// tier colour and the centre gains a small check badge — so the ring itself
// unmistakably reads "goal reached" at a glance, no separate label needed.
function ProgressRing({ value, size = 132, stroke = 10, label, sub, color, complete = false, swept = true, emblem = null, labelSize = null, subColor = null }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = complete ? 1 : (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);
  // On the first paint (`swept` false) the fill sits at 0; once the parent has
  // mounted it flips to the real offset, and the .mn-ring-fill CSS transition
  // (stroke-dashoffset 600ms) sweeps today's progress in. Gated once per mount
  // by the parent, so a data refresh never restarts the sweep. If the goal is
  // met, the seal (mn-ring-complete) is likewise held until after the sweep so
  // the closing band lands into the arriving fill rather than popping at 0.
  const off = swept ? c * (1 - v) : c;
  const sealed = complete && swept;
  // Badge scales gently with the ring so it stays proportional on mobile (132) vs desktop (144).
  const badge = Math.round(size * 0.2);
  return (
    <div style={{ position: 'relative', width: size, height: size, '--mn-ring-glow': color || 'var(--mn-success)' }}>
      <svg className={sealed ? 'mn-ring mn-ring-complete' : 'mn-ring'} width={size} height={size}>
        <circle className={sealed ? 'mn-ring-track mn-ring-track-met' : 'mn-ring-track'}
                cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={stroke} />
        <circle className="mn-ring-fill"  cx={size/2} cy={size/2} r={r} fill="none"
                strokeWidth={sealed ? stroke + 1 : stroke}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={off}
                style={color ? { stroke: color } : undefined} />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center'
      }}>
        {/* The rank emblem is the hero, large and centred in the ring. The count
            lives outside now ("X cards studied"), so the ring stays clean. */}
        {emblem && <div style={{ lineHeight: 0 }}>{emblem}</div>}
        {label != null && <div style={{ fontSize: labelSize ?? (emblem ? 22 : 30), fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1, opacity: emblem ? 0.85 : 1 }}>{label}</div>}
        {sub && <div className="mn-caption" style={{ marginTop: 3, color: subColor ?? (emblem ? 'var(--mn-text-3)' : (color || undefined)) }}>{sub}</div>}
      </div>
      {sealed && (
        // Check seal anchored to the ring's top edge — a small earned mark, not
        // a sticker. Tier-coloured fill, surface-coloured glyph for crisp legibility.
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', top: -badge * 0.18, left: '50%', transform: 'translateX(-50%)',
            width: badge, height: badge, borderRadius: 999,
            background: color || 'var(--mn-success)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 1px 4px color-mix(in oklab, var(--mn-text) 22%, transparent), 0 0 0 3px var(--mn-surface)',
          }}
        >
          <svg width={badge * 0.58} height={badge * 0.58} viewBox="0 0 14 14" fill="none">
            <path d="M2.5 7.5l3 3 6-7" stroke="var(--mn-surface)" strokeWidth="2"
                  strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </div>
  );
}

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

export default function Home({ snapshot, onStudy, onBloom, onToneGym, onOpenSettings, isDesktop,
                               notifications = [], onOpenNotification, onMarkAllRead,
                               onUpgrade, overlayOpen = false }) {
  const { streak, studiedCount, srsMap } = snapshot;
  // Monotonic "Studied" headline (everCorrect) — never drops on a lapse. A
  // lapsed word stays counted here and just surfaces as "to refresh" below.
  const studiedEverCount = snapshot.studiedEverCount ?? studiedCount;
  // Count only forgotten words the learner can actually refresh right now
  // (their allowed, paywall-aware HSK levels) so this CTA's number matches the
  // session it opens — pickPool intersects the refresh pool with the same
  // allowed levels. snapshot.forgottenCount spans all of HSK 1–3 and would
  // otherwise promise words the session can't include ("nothing to refresh").
  const forgottenCount = forgottenIdsInLevels(srsMap, allowedHskLevels(snapshot.hsk)).length;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
    percentage: snapshot.daily?.percentage ?? 0,
    remaining: snapshot.daily?.remaining ?? (snapshot.daily?.goal ?? 20) - (snapshot.daily?.current ?? 0),
  };
  // Daily rank ladder for the day (蛇 → 龙). Falls back to a fresh
  // compute if an older snapshot lacks the field.
  const tier = snapshot.daily?.tier ?? getDailyTier(daily.current, daily.goal);
  // Before the first card of the day the day starts EMPTY — no creature shown.
  // The 蛇 snake is earned with the very first card, and you climb the ladder
  // from there. At zero the ring, count and accent go neutral so it reads as a
  // clean "not started yet", not a dimmed rank sitting there unearned.
  const notStarted = !tier.current;
  const heroColor = notStarted ? 'var(--mn-text-3)' : tier.current.color;
  // Right hero ring — overall HSK-level progress. Target level L is the lowest
  // of HSK 1–3 not yet fully studied; once a level is complete the ring rolls
  // forward to the next. `studiedByHskLevel` is the monotonic ever-studied count
  // per level (already on the snapshot), so this ring never runs backward. When
  // all three levels are done we pin to L=3 and seal the ring (100% + check).
  const hsk = useMemo(() => {
    const studied = snapshot.studiedByHskLevel || { 1: 0, 2: 0, 3: 0 };
    const levels = [1, 2, 3];
    let level = levels.find((l) => (studied[l] || 0) < (HSK_TOTALS[l] || 0));
    const allComplete = level == null;
    if (allComplete) level = 3;
    const total = HSK_TOTALS[level] || 0;
    const done = Math.min(studied[level] || 0, total);
    const left = Math.max(0, total - done);
    return {
      level,
      left,
      value: total > 0 ? done / total : 0,
      complete: allComplete || left === 0,
    };
  }, [snapshot.studiedByHskLevel]);
  const due = useMemo(() => dueCount(srsMap), [srsMap]);
  // Quiet forecast: words that fall due tomorrow (local day) and aren't already in
  // today's Due pile. Zero → render nothing (no visual noise for an empty forecast).
  const dueTomorrow = useMemo(() => dueTomorrowCount(srsMap), [srsMap]);
  // "Next up" — a quiet, read-only peek at the words the Smart Mix CTA will lead
  // with (its most-due review head). Memoized on the srsMap snapshot so the chips
  // are stable across re-renders within a visit and only refresh once a study
  // session reschedules words (a new srsMap). Empty on a fresh account → row hidden.
  const nextUp = useMemo(() => previewSessionWords(srsMap, snapshot.hsk, 5), [srsMap, snapshot.hsk]);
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
  const showToneHero = !gym.mastered && !!onToneGym;
  const [pickerOpen, setPickerOpen] = useState(false);
  // Secondary practice rows (Bloom, trained Tone Gym, All drills) sit behind a
  // disclosure so Today leads with one path — not a menu of equally loud CTAs.
  const [morePracticeOpen, setMorePracticeOpen] = useState(false);
  // A drill id to spotlight when the picker opens from a notification, so the
  // unlocked drill is found instantly rather than hunted for in the catalogue.
  const [highlightDrill, setHighlightDrill] = useState(null);

  // One-line world state under the title — what matters *today*, not a metric dump.
  const worldLine = (() => {
    if (due > 0) {
      return due === 1
        ? '1 meaning is ready to review — catch it while it’s warm'
        : `${due} meanings are ready to review — catch them while they’re warm`;
    }
    if (forgottenCount > 0) {
      return forgottenCount === 1
        ? '1 meaning slipped — a quick refresh brings it back'
        : `${forgottenCount} meanings slipped — a quick refresh brings them back`;
    }
    if (notStarted) {
      return `Start today’s climb — first stop ${tier.next.hanzi} ${tier.next.en}`;
    }
    if (tier.goalMet) {
      return tier.atApex
        ? '龙 Dragon day — the highest form. Legendary work.'
        : `${tier.current.hanzi} ${tier.current.en} · ${tier.toNext} more to ${tier.next.hanzi} ${tier.next.en}`;
    }
    return `${tier.toNext} ${tier.toNext === 1 ? 'card' : 'cards'} to ${tier.next.hanzi} ${tier.next.en}`;
  })();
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
    enabled: isDesktop && !overlayOpen && navList.length > 0,
    onActivate: (note) => { if (note?.nav) openNotif(note); },
    getRowEl: (note, i) => document.querySelector(`[data-notif-index="${i}"]`),
  });

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 5) return 'Late night';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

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

  // Living streak flame tier — presentational only, derived from the streak
  // count already in the snapshot. Warmth scales with commitment:
  //   1 → 7+ days  (a faint ember glow),
  //   2 → 30+ days (warmer, livelier breathe),
  //   3 → 100+ days (adds a restrained shimmer sweep).
  // Below 7 there's no treatment (the plain warn-tinted number). On the exact
  // milestone days (7/30/100 — the visual set within STREAK_MILESTONES) a
  // one-time soft pulse plays on mount, then settles into the tier's ambient
  // breathe. mount-once so it doesn't re-fire on every Home re-render.
  const streakCount = streak.count || 0;
  const flameLevel = streakCount >= 100 ? 3 : streakCount >= 30 ? 2 : streakCount >= 7 ? 1 : 0;
  // Pulse once when the count *equals* a visual milestone (7/30/100 — the day
  // it's crossed). Captured once at mount via lazy init so it's stable for the
  // life of this mount: the class stays applied and the one-shot (1-iteration)
  // pulse keyframe plays exactly once, then hands off to the ambient breathe.
  // A snapshot data refresh re-renders Home without remounting, so the value
  // (and thus the pulse) never re-fires; only a fresh mount re-evaluates it.
  const [flameMilestone] = useState(() => [7, 30, 100].includes(streak.count || 0));

  // Both hero rings share one size so they read as a symmetric pair. On mobile
  // they shrink and sit together above the text (see the hero layout below) so
  // two rings never crowd the copy or force horizontal scroll on small phones.
  const ringSize = isDesktop ? 144 : 104;
  const ringDisc = ringSize - 22;
  const ringEmblem = Math.round(ringSize * 0.64);

  // Left ring — today's rank medallion (unchanged content, responsive size).
  const rankRing = (
    <ProgressRing
      value={tier.ringValue}
      size={ringSize}
      color={heroColor}
      complete={tier.goalMet}
      swept={ringSwept}
      label={null}
      sub={null}
      emblem={(
        <RankMedallion
          disc={ringDisc}
          emblemSize={ringEmblem}
          tierId={tier.current ? tier.current.id : null}
          active={tier.atApex}
        />
      )}
    />
  );

  // Right ring — overall HSK-level progress, mirrored on the far side. Distinct
  // tint accent (vs the rank ring's tier colour) and centre TEXT instead of an
  // emblem: the level on top, meanings-left as the caption beneath.
  const hskRing = (
    <ProgressRing
      value={hsk.value}
      size={ringSize}
      color="var(--mn-tint)"
      complete={hsk.complete}
      swept={ringSwept}
      label={`HSK ${hsk.level}`}
      labelSize={isDesktop ? 28 : 24}
      sub={hsk.complete ? 'Complete' : `${hsk.left} meanings left`}
      subColor="var(--mn-text-3)"
    />
  );

  return (
    <div className="mn-stagger">
      {/* Header */}
      <div style={{ padding: isDesktop ? '4px 0 12px' : '12px 20px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="mn-caption" style={{ fontSize: 13 }}>{greeting}</div>
          {/* Sole page heading — nav tab stays "Today"; rank/notifications use different labels.
              Don't set font:inherit — that wiped .mn-display (34px) and left a tiny
              title, so the header row (title vs settings gear) looked off-center. */}
          <h1 className="mn-display" style={{ margin: '2px 0 0' }}>Today</h1>
          <div className="mn-caption" style={{
            marginTop: 6, maxWidth: isDesktop ? 420 : 280, lineHeight: 1.4,
            color: 'var(--mn-text-2)',
          }}>
            {worldLine}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {onOpenSettings && (
            <button
              onClick={onOpenSettings}
              aria-label="Settings"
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

      {/* Early-product tour for free/trial learners only (hidden for paid Pro
          and admin). Surfaces that exist at unlock 0 but sit outside primary nav. */}
      <DiscoverStrip
        isDesktop={isDesktop}
        itemsStudied={snapshot.itemsStudied || studiedEverCount || 0}
        onStudy={() => onStudy?.()}
        onBloom={onBloom}
        onToneGym={onToneGym}
        onOpenDrills={() => { setHighlightDrill(null); setPickerOpen(true); }}
      />

      <div className={isDesktop ? 'mn-home-grid mn-home-body' : 'mn-home-body'}>
      <div className="mn-home-col">
      {/* Hero card — today's progress */}
      <div className="mn-section" style={{ marginTop: isDesktop ? undefined : 'var(--mn-section-gap)', padding: isDesktop ? 0 : undefined }}>
        <div className="mn-card-lg" style={{ padding: 'var(--mn-card-pad)' }}>
          <div style={
            isDesktop
              ? { display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-7)' }
              : { display: 'flex', flexDirection: 'column', gap: 'var(--mn-sp-5)' }
          }>
            {/* On mobile the two rings sit together above the copy so neither
                crowds the text nor overflows narrow phones; on desktop they flank
                it (rank left, HSK-level right). */}
            {!isDesktop && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 'var(--mn-sp-5)' }}>
                {rankRing}
                {hskRing}
              </div>
            )}
            {isDesktop && rankRing}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mn-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
                Daily rank
                <HelpTip title="Daily rank">
                  Each card you finish today raises your scholar rank, from 蛇 (snake) up to 龙 (dragon) — a card is any drill answered, so a word you review in three drills counts three. The ring fills toward your daily goal — reaching it is a strong day; climbing past it is a great one. It resets each morning, so consistency beats cramming.
                </HelpTip>
              </div>
              {/* The day's card count — the ring now shows only the rank emblem, so
                  the number lives here, right under the label. */}
              <div style={{ marginTop: 'var(--mn-sp-1)' }}>
                <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em', color: heroColor }}>{daily.current}</span>
                <span className="mn-caption" style={{ marginLeft: 6 }}>{daily.current === 1 ? 'card studied' : 'cards studied'}</span>
              </div>
              {/* Goal status. When met, the celebration lives on the ring (its
                  sealed glowing band + check badge), so here we give a calm,
                  confident headline instead of the old cramped green check-line.
                  When not met, the cue points to the NEXT rank on the ladder —
                  蛇 snake from an empty start, then 鳄鱼 alligator, and up. */}
              {tier.goalMet ? (
                <div className="mn-title-3" style={{
                  marginTop: 'var(--mn-sp-2)', fontWeight: 700,
                  color: 'var(--mn-success)', letterSpacing: '-0.01em',
                }}>
                  Daily goal reached
                </div>
              ) : (
                <div className="mn-caption" style={{ marginTop: 'var(--mn-sp-2)' }}>
                  <strong style={{ color: 'var(--mn-text)' }}>{tier.toNext}</strong>{' '}
                  {tier.toNext === 1 ? 'card' : 'cards'} to{' '}
                  <strong style={{ color: 'var(--mn-success)' }}>{tier.next.hanzi} {tier.next.en}</strong>
                </div>
              )}
              {/* Entice the next climb — only once the goal is behind you.
                  A scannable current → next rank cue: the rank you've reached,
                  a connector, and the rank you're climbing toward (tinted in its
                  own colour). The "N more" count carries the distance — no linear
                  meter, since the ring already reads as rank-toward-next. */}
              {tier.goalMet && (
                tier.atApex ? (
                  <div className="mn-caption" style={{ marginTop: 'var(--mn-sp-2)' }}>
                    龙 — the dragon, the highest form. A legendary day.
                  </div>
                ) : (
                  <div style={{
                    marginTop: 'var(--mn-sp-2)', display: 'flex', alignItems: 'center',
                    gap: 'var(--mn-sp-2)', flexWrap: 'wrap',
                  }}>
                    <span className="mn-hanzi" style={{
                      fontSize: 16, fontWeight: 500,
                      color: tier.current ? tier.current.color : 'var(--mn-text-2)',
                    }}>{tier.current ? tier.current.hanzi : ''}</span>
                    <svg width="20" height="8" viewBox="0 0 20 8" fill="none" aria-hidden="true"
                         style={{ color: 'var(--mn-text-3)', flexShrink: 0 }}>
                      <path d="M0 4h17m0 0l-3.5-3M17 4l-3.5 3" stroke="currentColor"
                            strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    <span className="mn-hanzi" style={{
                      fontSize: 16, fontWeight: 600, color: tier.next.color,
                    }}>{tier.next.hanzi}</span>
                    <span className="mn-caption" style={{ marginLeft: 'var(--mn-sp-1)' }}>
                      {tier.next.en} ·{' '}
                      <strong style={{ color: 'var(--mn-text)' }}>{tier.toNext}</strong>{' '}
                      {tier.toNext === 1 ? 'card' : 'cards'} away
                    </span>
                  </div>
                )
              )}
            </div>
            {isDesktop && hskRing}
          </div>
          {/* Stats span the full card width (not the narrow column beside the
              ring) so the three labels never collide on small phones (≤320px).
              A hairline rule above sets them apart from the rank block without
              adding a whole second card. */}
          <div style={{
            display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            gap: 'var(--mn-sp-3)', marginTop: 'var(--mn-sp-5)', paddingTop: 'var(--mn-sp-5)',
            borderTop: '0.5px solid var(--mn-divider)',
          }}>
            <Stat label="Streak" value={streak.count}
              accent={streak.count > 0 ? 'var(--mn-warn)' : undefined}
              flameLevel={flameLevel} flameMilestone={flameMilestone}
              help="Consecutive days you've studied. Streaks build the daily habit that makes a language stick — miss a day and it resets to zero." />
            {/* Due is the actionable number (it drives the CTA), so it's the one
                stat that lights up when there's work waiting. */}
            <Stat label="Due" value={due}
              accent={due > 0 ? 'var(--mn-tint)' : undefined} emphasise={due > 0}
              help="Meanings spaced repetition has scheduled for review right now — caught at the moment you're about to forget them, which is when a review locks one in for longest." />
            <Stat label="Discovered" value={snapshot.discoveredCount ?? studiedEverCount}
              help="Meanings you've met in a drill across HSK 1–3. Each sense counts on its own. The shelf only ever grows — if one slips, it stays discovered and just needs a refresh." />
          </div>
          {/* Quiet forecast of tomorrow's review load — only when there's something
              coming, so an empty forecast adds no noise. Sits just under the stats
              row, dimmer than the Due number it previews (text-3). */}
          {dueTomorrow > 0 && (
            <div
              className="mn-caption"
              style={{ marginTop: 'var(--mn-sp-3)', textAlign: 'center', color: 'var(--mn-text-3)' }}
            >
              {dueTomorrow} due tomorrow
            </div>
          )}
          <button className="mn-cta" onClick={() => onStudy()} style={{ marginTop: 'var(--mn-sp-5)' }}>
            {due > 0 ? `Review ${due} due` : !tier.atApex ? 'Continue studying' : 'Free practice'}
          </button>
          {/* "Next up" preview — a concrete peek at the first few words the CTA
              will serve, so the button isn't a black box. Display only (no tap
              handlers): a quiet label + a wrapping row of hanzi chips, most-due
              first. Hidden entirely when nothing's scheduled (fresh account). */}
          {nextUp.length > 0 && (
            <div style={{
              marginTop: 'var(--mn-sp-3)', display: 'flex', alignItems: 'center',
              justifyContent: 'center', flexWrap: 'wrap', gap: 'var(--mn-sp-2)',
            }}>
              <span className="mn-eyebrow">Next up</span>
              {nextUp.map((w) => (
                <span
                  key={w.id}
                  className="mn-hanzi"
                  title={w.pinyin || undefined}
                  style={{
                    display: 'inline-flex', alignItems: 'center',
                    padding: '2px 9px', borderRadius: 8,
                    background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
                    color: 'var(--mn-text-2)', fontSize: 17, lineHeight: 1.25,
                  }}
                >{w.hanzi}</span>
              ))}
            </div>
          )}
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
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? undefined : 'var(--mn-sp-7)' }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Skills
          <HelpTip title="The six skills">
            Knowing a word means six different things — reading it, hearing it, saying it, writing it, recalling its meaning, and nailing its tones. We track each separately so you find your blind spots instead of drilling what you already know. Tap any spoke to train that skill.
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
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? undefined : 'var(--mn-sp-7)' }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Today&apos;s path
          <HelpTip title="Today’s path">
            One recommended start — Tone Gym while your ear is new, then Smart Mix for vocabulary. Extra tools (Bloom, all drills, refresh) stay a tap away under More, so the screen stays a path, not a menu.
          </HelpTip>
        </div>
        {/* Primary path — a single raised hero so the eye lands here first. */}
        {showToneHero ? (
          <button
            className="mn-row-tap mn-practice-hero"
            onClick={() => onToneGym()}
            style={{ '--mn-tint': 'var(--mn-skill-phonetics)' }}
          >
            <div className="mn-practice-hero-icon mn-hanzi">耳</div>
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-2)', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>Tone Gym</span>
                <span className="mn-pill-recommend">Start here</span>
              </div>
              <div style={{ marginTop: 'var(--mn-sp-1)', fontSize: 13, color: 'var(--mn-text-2)', fontWeight: 500 }}>
                Warm up your ear — then Smart Mix for words
              </div>
            </div>
          </button>
        ) : (
          <button className="mn-row-tap mn-practice-hero" onClick={() => onStudy()}>
            <div className="mn-practice-hero-icon mn-hanzi">学</div>
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--mn-sp-2)', flexWrap: 'wrap' }}>
                <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>Smart Mix</span>
                <span className="mn-pill-recommend">Continue</span>
              </div>
              <div style={{ marginTop: 'var(--mn-sp-1)', fontSize: 13, color: 'var(--mn-text-2)', fontWeight: 500 }}>
                {due > 0
                  ? <>Reviews and new words — <strong style={{ color: 'var(--mn-text)' }}>{due} due</strong> now.</>
                  : 'Adaptive mix of all six skills, tuned to your radar.'}
              </div>
            </div>
            {due > 0 && (
              <div className="mn-practice-due">
                <span className="mn-mono mn-practice-due-n">{due}</span>
                <span className="mn-practice-due-l">due</span>
              </div>
            )}
          </button>
        )}

        <div className="mn-list" style={{ marginTop: 'var(--mn-sp-3)' }}>
          {/* Actionable side-paths only — reinforce, demoted Smart Mix, refresh. */}
          {onToneGym && suggestion && (
            <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }}
                    onClick={() => { consumeSuggestion(suggestion.key); onToneGym({ focus: suggestion.key }); }}>
              <IconHanzi glyph="耳" color="var(--mn-skill-phonetics)" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>Reinforce: {reinforceLabel(suggestion.key)}</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {suggestion.wordId && VOCAB_BY_ID[suggestion.wordId]
                    ? `from ${VOCAB_BY_ID[suggestion.wordId].hanzi}`
                    : 'from a missed word'}
                  {suggestions.length > 1 ? ` · +${suggestions.length - 1} more` : ''}
                </div>
              </div>
              <Chevron />
            </button>
          )}
          {showToneHero && (
            <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }} onClick={() => onStudy()}>
              <IconHanzi glyph="学" color="var(--mn-tint)" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>Smart Mix</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {due > 0
                    ? `Main vocab path · ${due} due for review`
                    : 'Main vocab path — words and the six skills'}
                </div>
              </div>
              <Chevron />
            </button>
          )}
          {forgottenCount > 0 && (
            <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }}
                    onClick={() => onStudy(null, { refreshOnly: true })}>
              <IconHanzi glyph="复" color="var(--mn-warn)" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>To refresh</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {forgottenCount} {forgottenCount === 1 ? 'meaning has' : 'meanings have'} slipped — bring {forgottenCount === 1 ? 'it' : 'them'} back
                </div>
              </div>
              <Chevron />
            </button>
          )}

          {/* Optional tools — collapsed so the path stays obvious. */}
          <button
            type="button"
            className="mn-row mn-row-tap mn-pressable"
            style={{ width: '100%' }}
            onClick={() => setMorePracticeOpen(v => !v)}
            aria-expanded={morePracticeOpen}
          >
            <IconHanzi glyph="多" color="var(--mn-text-2)" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>More practice</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                Bloom, drills{onToneGym && !showToneHero ? ', Tone Gym' : ''}
              </div>
            </div>
            <span style={{ color: 'var(--mn-text-3)', fontSize: 12, marginRight: 4 }} aria-hidden="true">
              {morePracticeOpen ? '▾' : '▸'}
            </span>
          </button>
          {morePracticeOpen && (
            <>
              {onBloom && (
                <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }} onClick={onBloom}>
                  <IconHanzi glyph="长" color="var(--mn-skill-production)" />
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <div style={{ fontSize: 16, fontWeight: 500 }}>Sentence Bloom</div>
                    <div className="mn-caption" style={{ marginTop: 2 }}>
                      {grownBlooms > 0
                        ? `${grownBlooms} sentence${grownBlooms > 1 ? 's' : ''} grown · grow another`
                        : 'Grow one word into a sentence · speak aloud'}
                    </div>
                  </div>
                  <Chevron />
                </button>
              )}
              {onToneGym && !showToneHero && (
                <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }} onClick={() => onToneGym()}>
                  <IconHanzi glyph="耳" color="var(--mn-skill-phonetics)" />
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <div style={{ fontSize: 16, fontWeight: 500 }}>Tone Gym</div>
                    <div className="mn-caption" style={{ marginTop: 2 }}>
                      Ear training ·{' '}
                      <span style={{ color: 'var(--mn-skill-phonetics)', fontWeight: 600 }}>✓ Ear trained</span>
                    </div>
                  </div>
                  <Chevron />
                </button>
              )}
              <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }} onClick={() => setPickerOpen(true)}>
                <IconHanzi glyph="练" color="var(--mn-text-2)" />
                <div style={{ flex: 1, textAlign: 'left' }}>
                  <div style={{ fontSize: 16, fontWeight: 500 }}>All drills</div>
                  <div className="mn-caption" style={{ marginTop: 2 }}>Every skill and session type</div>
                </div>
                <Chevron />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Notifications — a compact, persistent log of every unlock and milestone.
          Each entry stays put (no dismiss): tapping one jumps straight to the
          newly-unlocked item, wherever it lives (drill picker, Tales tab, …).
          A passive log, so it sits last — filling the right rail's leftover
          height on desktop (mn-home-notif-section caps it at the left column's
          bottom edge; a long log scrolls inside), at the bottom of the page on
          mobile. See notifications.js. */}
      <div className="mn-section mn-home-notif-section" style={{ padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Notifications
            {unreadCount > 0 && (
              <span className="mn-mono" style={{
                minWidth: 18, height: 18, padding: '0 5px', boxSizing: 'border-box',
                borderRadius: 999, background: 'var(--mn-tint)', color: '#fff',
                fontSize: 11, fontWeight: 700, lineHeight: 1,
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              }}>{unreadCount}</span>
            )}
            <HelpTip title="Notifications">
              As you study, you unlock new drills, reading tales, and streak milestones — they're all logged here. Tap one to jump straight to it. They stay in the list so nothing earned ever gets lost.
            </HelpTip>
          </span>
          {unreadCount > 0 && onMarkAllRead && (
            <button
              onClick={onMarkAllRead}
              className="mn-pressable"
              // nowrap + no-shrink so the label never collapses into a stacked
              // "Mark / all / read" column when the header's left side (title +
              // count badge + help) is wide; the -margin/padding keeps the
              // visual position while lifting the tap target off the 12px text.
              style={{
                flexShrink: 0, whiteSpace: 'nowrap',
                fontSize: 12, fontWeight: 500, color: 'var(--mn-tint)',
                background: 'transparent',
                margin: '-8px -6px', padding: '8px 6px', borderRadius: 8,
              }}
            >Mark all read</button>
          )}
        </div>
        {notifications.length > 0 ? (() => {
          // The Today screen is a fixed viewport frame (.mn-scroll.is-fixed — see
          // tokens.css), so the Notifications log is the one flex-growing region and
          // scrolls INSIDE its rail on BOTH desktop and mobile: .mn-home-notif-rail
          // fills the column's leftover height and scrolls internally, so every row
          // is rendered. (Mobile previously capped to a few rows behind a "Show all"
          // toggle to avoid a nested scroll while the whole page scrolled; now that
          // the page is a fixed frame, that inner scroll IS the intended mechanism.)
          const visible = notifications;
          const groups = groupNotifications(visible);
          // Flat position of each row (matches useListNav's index space), for the
          // keyboard highlight + data-notif-index scroll target.
          const flatIndex = new Map(visible.map((n, i) => [n.key, i]));
          return (
            <div className="mn-list mn-home-notif-rail">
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
                      active={isDesktop && gi === notifIndex}
                      // Timestamp only on the first row of a group: a burst of
                      // unlocks shares one stamp, so repeating it down the run
                      // is the visual noise we're cutting.
                      showTime={i === 0}
                      onClick={() => openNotif(note)}
                    />
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })() : (
          <div className={isDesktop ? 'mn-card-lg mn-home-notif-empty' : 'mn-card-lg'} style={{ padding: 'var(--mn-card-pad)', textAlign: 'center' }}>
            <div className="mn-hanzi-kai" style={{ fontSize: 30, color: 'var(--mn-text-3)', marginBottom: 'var(--mn-sp-2)' }}>静</div>
            <div className="mn-caption" style={{ maxWidth: 280, margin: '0 auto', lineHeight: 1.45 }}>No notifications yet. Keep studying — new drills, tales, and streak milestones will appear here.</div>
          </div>
        )}
      </div>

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
          }}
        />
      )}
    </div>
  );
}

// Early "what's inside" chips — so week-1 learners find Tone Gym / Bloom / drills
// without hunting the nav (docs/PACING.md W0). Aimed at free + trialing users only:
// paid Pro, gift licenses, and the owner/admin plan already own the product and
// should not see onboarding chrome. Session-dismiss only (not permanent
// localStorage). Still auto-hides after DISCOVER_UNTIL_MEANINGS studied.
const DISCOVER_SESSION_KEY = 'hanzi_discover_dismissed_session';
const DISCOVER_UNTIL_MEANINGS = 80;
// Migrate away from the old forever-dismiss key so existing installs see the strip again.
const DISCOVER_LEGACY_KEY = 'hanzi_discover_dismissed';

function DiscoverStrip({ isDesktop, itemsStudied = 0, onStudy, onBloom, onToneGym, onOpenDrills }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      // One-time: clear the legacy permanent dismiss so trial users get another look.
      if (localStorage.getItem(DISCOVER_LEGACY_KEY) === '1') {
        localStorage.removeItem(DISCOVER_LEGACY_KEY);
      }
      return sessionStorage.getItem(DISCOVER_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Paid / gift / admin Pro (isPro && !trial) — never show the tour strip.
  // Trial still counts as pro in the cache, so isTrialing keeps the strip for them.
  if (isPro() && !isTrialing()) return null;
  if (dismissed) return null;
  if ((itemsStudied || 0) >= DISCOVER_UNTIL_MEANINGS) return null;

  const chips = [
    { key: 'study', label: 'Smart Mix', hint: 'Main vocab path', onClick: onStudy },
    { key: 'tones', label: 'Tone Gym', hint: '2-min ear warm-up', onClick: onToneGym },
    { key: 'bloom', label: 'Sentence Bloom', hint: 'Grow a sentence', onClick: onBloom },
    { key: 'drills', label: 'All drills', hint: 'Browse every exercise', onClick: onOpenDrills },
  ].filter(c => typeof c.onClick === 'function');

  if (!chips.length) return null;

  const dismiss = () => {
    try { sessionStorage.setItem(DISCOVER_SESSION_KEY, '1'); } catch {}
    setDismissed(true);
  };

  return (
    <div
      data-discover-strip="1"
      style={{ padding: isDesktop ? 0 : '0 20px', marginTop: isDesktop ? 0 : 'var(--mn-sp-3)', marginBottom: isDesktop ? 12 : 0 }}
    >
      <div className="mn-card" style={{ padding: '12px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div className="mn-eyebrow" style={{ flex: 1 }}>What&apos;s inside</div>
          <button
            type="button"
            onClick={dismiss}
            className="mn-caption"
            aria-label="Hide what's inside for this visit"
            style={{ background: 'none', border: 'none', color: 'var(--mn-text-3)', cursor: 'pointer', padding: 4 }}
          >
            Hide
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {chips.map(c => (
            <button
              key={c.key}
              type="button"
              onClick={c.onClick}
              className="mn-pressable"
              style={{
                textAlign: 'left',
                padding: '10px 12px',
                borderRadius: 12,
                background: 'color-mix(in oklab, var(--mn-tint) 10%, transparent)',
                border: '0.5px solid color-mix(in oklab, var(--mn-tint) 22%, transparent)',
                cursor: 'pointer',
                minWidth: isDesktop ? 140 : 'calc(50% - 4px)',
                flex: isDesktop ? '1 1 140px' : '1 1 calc(50% - 4px)',
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--mn-text)' }}>{c.label}</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>{c.hint}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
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
          <div className="mn-caption" style={{ marginTop: 1 }}>Everything unlocked</div>
        </div>
        <span style={{
          flexShrink: 0, padding: '8px 14px', borderRadius: 999,
          fontSize: 13, fontWeight: 600, color: '#fff', background: 'var(--mn-tint)',
        }}>Upgrade</span>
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
          Your free trial has ended
        </div>
        <div className="mn-caption" style={{ marginTop: 1 }}>
          HSK 1 and core study stay free forever.
        </div>
      </div>
      {keepBtn('var(--mn-tint)', 'Keep everything with Pro')}
      <button
        onClick={dismiss}
        aria-label="Dismiss"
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

function Stat({ label, value, help, accent, emphasise, flameLevel = 0, flameMilestone = false }) {
  // The number gets the "living flame" treatment on high streaks. The class
  // carries the warm glow (all styling in tokens.css); the warn colour comes
  // from `accent`. flameMilestone adds a one-time pulse on the milestone day.
  const flameClass = flameLevel > 0
    ? ['mn-streak-flame', `mn-streak-flame-${flameLevel}`, flameMilestone ? 'mn-streak-flame-milestone' : '']
        .filter(Boolean).join(' ')
    : '';
  return (
    <div style={{ minWidth: 0 }}>
      <div className={['mn-mono', flameClass].filter(Boolean).join(' ')} style={{
        fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1,
        color: accent || 'var(--mn-text)',
      }}>{value}</div>
      <div className="mn-caption" style={{
        fontSize: 12, marginTop: 3, display: 'flex', alignItems: 'center', gap: 3,
        color: emphasise ? accent : 'var(--mn-text-2)',
        fontWeight: emphasise ? 600 : 500,
      }}>
        {label}
        {help && <HelpTip size={13} label={`About ${label}`}>{help}</HelpTip>}
      </div>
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
