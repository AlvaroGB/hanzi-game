/* global __BUILD_HASH__, __BUILD_DATE__ */
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { dueCount, forgottenIdsInLevels, HSK_TOTALS } from './data.js';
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
import { getDailyTier } from './dailyTiers.js';
import RankMedallion from './RankMedallion.jsx';
import HelpTip from './HelpTip.jsx';
import { getClassLevel } from './classCap.js';
import { useListNav } from './keyboard/useListNav.js';
import { masterySummary, takeSuggestions, consumeSuggestion } from './phoneticsLedger.js';
import { SOUND_SETS, CONTOUR, patternLabel } from '../constants/toneDrills.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { charProgressCounts } from './charLedger.js';
import { computeCoverage } from './charCoverage.js';
import { buildTodayPathSteps } from './todayPath.js';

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

/** Quiet always-on strip: meanings · glyphs · ear → open the right surface. */
function TerritoryStrip({
  due = 0,
  forgottenCount,
  charProg,
  charCovPct,
  gym,
  onStudy,
  onOpenLibrary,
  onOpenCharacters,
  onOpenSounds,
}) {
  // One short, scannable line per territory — actionable when something needs
  // work, a compact status otherwise. No long “· open map” clutter; labels name
  // the place, values say the number that matters.
  const known = (charProg.learned || 0) + (charProg.learning || 0);
  const textPct = Math.round((charCovPct || 0) * 100);
  const chips = [
    {
      key: 'meanings',
      label: 'Meanings',
      value: forgottenCount > 0
        ? `${forgottenCount} refresh`
        : due > 0
          ? `${due} due`
          : 'Shelf',
      accent: forgottenCount > 0 ? 'var(--mn-warn)' : due > 0 ? 'var(--mn-tint)' : 'var(--mn-tint)',
      onClick: forgottenCount > 0
        ? () => onStudy?.(null, { refreshOnly: true })
        : due > 0
          ? () => onStudy?.()
          : () => onOpenLibrary?.(),
    },
    {
      key: 'hanzi',
      label: 'Characters',
      value: known > 0
        ? (textPct > 0 ? `${known} · ${textPct}%` : `${known} known`)
        : (charProg.exposed > 0 ? `${charProg.exposed} new` : 'Map'),
      accent: 'var(--mn-skill-writing)',
      onClick: () => onOpenCharacters?.(),
      disabled: !onOpenCharacters,
    },
    {
      key: 'sounds',
      label: 'Sounds',
      // Percent of Sound Map items (tones / initials / finals / pairs) — not
      // the legal-syllable chart, and not the coarse 0–4 unit count.
      value: (() => {
        if (gym.mastered) return 'Mastered';
        const elTotal = gym.elementsTotal || 0;
        const elPassed = gym.elementsPassed || 0;
        if (elTotal > 0 && elPassed > 0) {
          return `${Math.round((elPassed / elTotal) * 100)}%`;
        }
        return 'Train';
      })(),
      accent: 'var(--mn-skill-phonetics)',
      onClick: () => onOpenSounds?.(),
      disabled: !onOpenSounds,
    },
  ];

  return (
    <div
      className="mn-territory"
      style={{ padding: 0, marginTop: 0 }}
      aria-label="Meanings, Characters, Sounds"
    >
      <div className="mn-territory-row">
        {chips.map((c) => (
          <button
            key={c.key}
            type="button"
            className="mn-pressable mn-territory-chip"
            disabled={c.disabled}
            onClick={c.onClick}
            style={{
              cursor: c.disabled ? 'default' : 'pointer',
              opacity: c.disabled ? 0.5 : 1,
              // Accent lives on the label; keep chip surface neutral.
              '--mn-territory-accent': c.accent,
            }}
          >
            <span className="mn-territory-label">{c.label}</span>
            <span className="mn-territory-value">{c.value}</span>
          </button>
        ))}
      </div>
    </div>
  );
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
// `contextValue` is an OPTIONAL second, always-larger fraction drawn as a pale
// band beneath the main fill on the SAME circle. It exists for the HSK ring,
// where two nested quantities share one track: pale = meanings discovered,
// solid = meanings mastered. Because mastered ⊆ discovered the solid arc can
// never overtake the pale one, so the containment is enforced by the geometry
// rather than by a legend — the eye reads "met this much, locked in this much",
// and the gap between the two arc ends IS the work remaining. Omit the prop and
// the ring behaves exactly as before (rank ring, unchanged).
function ProgressRing({ value, contextValue = null, size = 132, stroke = 10, label, sub, color, contextColor = null, complete = false, swept = true, emblem = null, labelSize = null, subColor = null }) {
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
  // Clamped to [v, 1]: the pale band is context for the fill, so it must never
  // render shorter than the arc it sits behind even if the caller's two numbers
  // disagree for a frame during a data refresh.
  const ctx = Number.isFinite(contextValue)
    ? Math.max(v, Math.min(1, contextValue))
    : null;
  const sealed = complete && swept;
  // Badge scales gently with the ring so it stays proportional on mobile (132) vs desktop (144).
  const badge = Math.round(size * 0.2);
  return (
    <div style={{ position: 'relative', width: size, height: size, '--mn-ring-glow': color || 'var(--mn-success)' }}>
      <svg className={sealed ? 'mn-ring mn-ring-complete' : 'mn-ring'} width={size} height={size}>
        <circle className={sealed ? 'mn-ring-track mn-ring-track-met' : 'mn-ring-track'}
                cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={stroke} />
        {ctx != null && (
          // Pale context band, same radius/width so it reads as one track. Drawn
          // before the fill so the solid arc always sits on top of it.
          <circle className="mn-ring-context" cx={size/2} cy={size/2} r={r} fill="none"
                  strokeWidth={stroke}
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={swept ? c * (1 - ctx) : c}
                  style={contextColor ? { stroke: contextColor } : undefined} />
        )}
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

export default function Home({ snapshot, progressReady = true, onStudy, onDailySession, onBloom, onToneGym, onNotebookCopy, onOpenSettings, isDesktop,
                               notifications = [], onOpenNotification, onMarkAllRead,
                               onUpgrade, overlayOpen = false, onOpenLibrary, onOpenCharacters, onOpenSounds }) {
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
  // Right hero ring — how far through the level's VOCABULARY the learner is, in
  // the sense of "how much of HSK L have I actually met yet". Both the arc and the
  // caption run on discovered (ever-seen) counts, not ever-studied: the ring's job
  // here is coverage of the level, and the number under it reads as "meanings left
  // to discover". Stats' per-level bars still use studiedByHskLevel — that's the
  // stricter "drilled correctly" measure, and the two answer different questions.
  // Target level L is the lowest of HSK 1–3 not yet fully discovered; once a level
  // is covered the ring rolls forward to the next. discoveredByHskLevel is
  // monotonic (lastSeen is never cleared), so this ring never runs backward. When
  // all three levels are done we pin to L=3 and seal the ring (100% + check).
  const hsk = useMemo(() => {
    const discovered = snapshot.discoveredByHskLevel || { 1: 0, 2: 0, 3: 0 };
    const mastered = snapshot.masteredByHskLevel || { 1: 0, 2: 0, 3: 0 };
    const beaten = new Set(snapshot.hskBeaten || []);
    const levels = [1, 2, 3];
    // The headline level holds until the level is BEATEN, not merely discovered.
    // Discovery of a level completes long before it's learned, so rolling on
    // discovery would evict HSK 1 from the dashboard while it was still the thing
    // being worked on — and the real milestone would land off-screen with nothing
    // to seal. Beaten is the existing 90%-mastered bar (HSK_BEAT_RATIO), already
    // computed on the snapshot and already driving the HSK-beat notification.
    let level = levels.find((l) => !beaten.has(l));
    const allBeaten = level == null;
    if (allBeaten) level = 3;
    const total = HSK_TOTALS[level] || 0;
    const met = Math.min(discovered[level] || 0, total);
    const learned = Math.min(mastered[level] || 0, total);
    const left = Math.max(0, total - met);
    return {
      level,
      total,
      met,
      learned,
      left,
      // Solid arc = mastery (the real climb). Pale arc = discovery (coverage).
      value: total > 0 ? learned / total : 0,
      contextValue: total > 0 ? met / total : 0,
      allMet: total > 0 && met >= total,
      complete: allBeaten || beaten.has(level),
    };
  }, [snapshot.discoveredByHskLevel, snapshot.masteredByHskLevel, snapshot.hskBeaten]);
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

  // Primary CTA = composed daily session (meanings → ear when useful). Falls back
  // to plain Smart Mix if the shell hasn't wired onDailySession yet.
  // CTA does not restate the due count — the Due stat above is the one number.
  const startPrimary = onDailySession || onStudy;
  const nextStep = useMemo(() => {
    if (due > 0) {
      return {
        kind: 'study',
        cta: 'Start today\'s session',
        run: () => startPrimary?.(),
      };
    }
    return {
      kind: 'study',
      cta: tier.atApex ? 'Free practice' : 'Continue today\'s session',
      run: () => startPrimary?.(),
    };
  }, [due, tier.atApex, startPrimary]);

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

  // One-line world state under the title — what matters *today*, not a metric dump.
  const worldLine = (() => {
    // No “N due” here — that number lives only on the Due stat.
    if (due > 0) {
      return 'Meanings are ready to review — catch them while they’re warm';
    }
    if (forgottenCount > 0) {
      return forgottenCount === 1
        ? 'A meaning slipped — a quick refresh brings it back'
        : 'Some meanings slipped — a quick refresh brings them back';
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
    // Only while the sheet is open: the log is no longer on the page, so without
    // this the arrow keys would drive an invisible list from the Today screen.
    enabled: isDesktop && notifOpen && !overlayOpen && navList.length > 0,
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
      value={progressReady ? hsk.value : 0}
      contextValue={progressReady ? hsk.contextValue : 0}
      size={ringSize}
      color="var(--mn-tint)"
      complete={progressReady && hsk.complete}
      swept={ringSwept}
      label={`HSK ${hsk.level}`}
      labelSize={isDesktop ? 28 : 24}
      // The caption names whichever number is the current bottleneck, so it only
      // ever carries ONE idea: meet the words, then learn them, then you're done.
      sub={!progressReady
        ? '…'
        : hsk.complete
          ? 'Beaten'
          : hsk.allMet
            ? `${hsk.learned} of ${hsk.total} learned`
            : `${hsk.left} to discover`}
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

      <div className={isDesktop ? 'mn-home-grid mn-home-body' : 'mn-home-body'}>
      <div className="mn-home-col">
      {/* Hero card — today's progress */}
      <div className="mn-section mn-home-hero-section" style={{ marginTop: isDesktop ? undefined : 'var(--mn-section-gap)', padding: isDesktop ? 0 : undefined }}>
        <div className="mn-card-lg" style={{
          padding: 'var(--mn-card-pad)',
          // Desktop: this card stretches to match Today's path's height (see
          // .mn-home-hero-section in tokens.css). Without this, the extra
          // room just sat as dead space below the button; space-between
          // spreads it evenly between the ring row, stats, and CTA instead —
          // existing marginTop values below still hold as a minimum gap.
          ...(isDesktop ? { display: 'flex', flexDirection: 'column', justifyContent: 'space-between' } : null),
        }}>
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
              {/* Goal status — a single light caption line, always. The old
                  goalMet state stacked a bold headline plus a second row of
                  large coloured hanzi + arrow icon; that read as a lot of
                  competing weight for what the ring's own sealed glow + check
                  badge already celebrates. One line keeps this block as calm
                  as the not-yet-met state, just with a green lead-in. */}
              <div className="mn-caption" style={{ marginTop: 'var(--mn-sp-2)' }}>
                {tier.goalMet ? (
                  <>
                    <strong style={{ color: 'var(--mn-success)' }}>Daily goal reached</strong>
                    {tier.atApex ? (
                      <> — 龙, the dragon's highest form.</>
                    ) : (
                      <>
                        {' '}·{' '}
                        <strong style={{ color: 'var(--mn-text)' }}>{tier.toNext}</strong>{' '}
                        {tier.toNext === 1 ? 'card' : 'cards'} to{' '}
                        <strong style={{ color: tier.next.color }}>{tier.next.hanzi} {tier.next.en}</strong>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <strong style={{ color: 'var(--mn-text)' }}>{tier.toNext}</strong>{' '}
                    {tier.toNext === 1 ? 'card' : 'cards'} to{' '}
                    <strong style={{ color: 'var(--mn-success)' }}>{tier.next.hanzi} {tier.next.en}</strong>
                  </>
                )}
              </div>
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
            <Stat label="Discovered" value={progressReady ? (snapshot.discoveredCount ?? studiedEverCount) : '—'}
              help="Meanings you've met in a drill across HSK 1–3. Each sense counts on its own. The shelf only ever grows — if one slips, it stays discovered and just needs a refresh." />
          </div>
          {/* Primary launch — same nextStep as Today's path (never competes). */}
          <button className="mn-cta" onClick={nextStep.run} style={{ marginTop: 'var(--mn-sp-5)' }}>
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
          {/* Territory under the CTA — keeps Meanings / Characters / Sounds reachable
              without eating height under Today's path checklist. */}
          <div style={{ marginTop: 'var(--mn-sp-4)' }}>
            <TerritoryStrip
              due={due}
              forgottenCount={forgottenCount}
              charProg={charProgressCounts(srsMap)}
              charCovPct={computeCoverage(srsMap).tokenPct}
              gym={gym}
              onStudy={onStudy}
              onOpenLibrary={onOpenLibrary}
              onOpenCharacters={onOpenCharacters}
              onOpenSounds={onOpenSounds}
            />
          </div>
        </div>
      </div>

      {/* Skills — colourful radar of the six skills' strength. Sits below the hero
          in the LEFT rail on desktop: the two tall "identity / status" surfaces
          (where you stand today, where you stand overall) anchor one column,
          leaving the growable Notifications log free to fill the other. On mobile
          it follows the hero directly, above Practice + the log. */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? undefined : 'var(--mn-sp-7)' }}>
        {/* flex, not inline-flex: an inline box sits in a line box, and the
            half-leading above it pushed this heading ~4px lower than the
            block-level heading in the opposite grid column. */}
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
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
      <div
        className="mn-section mn-home-path-section"
        style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? undefined : 'var(--mn-sp-7)' }}
      >
        {/* flex, not inline-flex: an inline box sits in a line box, and the
            half-leading above it pushed this heading ~4px lower than the
            block-level heading in the opposite grid column. */}
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          Today&apos;s path
          <HelpTip title="Today’s path">
            Smart Mix first, then at most one Characters or Sounds quest, then a couple of drills. Meanings, Characters, and Sounds stay one tap under “Start today’s session.”
          </HelpTip>
        </div>
        {/* Path fills the row height next to the hero (desktop) so free vertical
            space goes into breathing room between steps, not empty air below. */}
        {(() => {
          // Every step is the SAME row shape — no hero card. What marks "do this
          // now" is the highlight, not a different size, so the list reads as one
          // checklist you work down rather than a headline plus leftovers.
          const steps = buildTodayPathSteps({ snapshot, daySeed }).map((s) => {
            const launch = s.launch || {};
            let onClick = () => {};
            if (launch.kind === 'daily') onClick = () => (onDailySession || onStudy)?.();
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
                          <div className="mn-path-title">{s.title}</div>
                          {s.blurb && <div className="mn-caption mn-path-blurb">{s.blurb}</div>}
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
            Your drills
            <HelpTip title="Your drills">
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
          >All drills</button>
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
        aria-label="Notifications"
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
            <div className="mn-title-1">Notifications</div>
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
                >Mark all read</button>
              )}
              <button
                type="button"
                onClick={onClose}
                className={isDesktop ? 'mn-pill' : 'mn-sheet-close mn-pressable'}
                style={isDesktop ? { background: 'var(--mn-surface-2)' } : undefined}
                aria-label="Close"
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
              No notifications yet. Keep studying — new drills, tales, and streak milestones will appear here.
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
