import { useMemo, useState } from 'react';
import { dueCount, weakCount } from './data.js';
import { loadBlooms } from '../utils/blooms.js';
import SkillRadar from './SkillRadar.jsx';
import DrillPicker from './DrillPicker.jsx';
import { getDailyTier, GOAL_TIER } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import HelpTip from './HelpTip.jsx';

// Past this many notifications the list becomes an inner scroll area instead of
// growing the whole rail: ~6 full rows show with the next peeking to signal
// there's more, and the rest are reachable by scrolling within the list.
const NOTIF_DISPLAY = 6;
// Approx height of one .mn-row (14px×2 padding + 34px glyph + 0.5px border).
const NOTIF_ROW_H = 63;

function ProgressRing({ value, size = 132, stroke = 10, label, sub, color }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const off = c * (1 - v);
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg className="mn-ring" width={size} height={size}>
        <circle className="mn-ring-track" cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={stroke} />
        <circle className="mn-ring-fill"  cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={off}
                style={color ? { stroke: color } : undefined} />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center'
      }}>
        <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>{label}</div>
        {sub && <div className="mn-caption" style={{ marginTop: 2, color: color || undefined }}>{sub}</div>}
      </div>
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
function NotificationRow({ note, onClick }) {
  const accent = note.accent || 'var(--mn-text-2)';
  const clickable = !!note.nav;
  return (
    <button
      className={clickable ? 'mn-row mn-row-tap' : 'mn-row'}
      style={{ width: '100%', cursor: clickable ? 'pointer' : 'default', opacity: note.read ? 0.66 : 1 }}
      onClick={clickable ? onClick : undefined}
      disabled={!clickable}
    >
      <div
        className={note.glyphHanzi ? 'mn-hanzi' : undefined}
        style={{
          width: 34, height: 34, borderRadius: 9, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `color-mix(in oklab, ${accent} 16%, transparent)`,
          color: accent, fontSize: 18, fontWeight: 400,
        }}
      >{note.glyph}</div>
      <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {!note.read && (
            <span style={{ width: 7, height: 7, borderRadius: 999, background: accent, flexShrink: 0 }} />
          )}
          <span style={{
            fontSize: 14, fontWeight: note.read ? 500 : 600,
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          }}>{note.title}</span>
        </div>
        <div className="mn-caption" style={{
          marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>{note.body}</div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
        <span className="mn-caption" style={{ fontSize: 11, color: 'var(--mn-text-3)' }}>{timeAgo(note.ts)}</span>
        {clickable && <Chevron />}
      </div>
    </button>
  );
}

export default function Home({ snapshot, onStudy, onBloom, onOpenSettings, isDesktop,
                               notifications = [], onOpenNotification, onMarkAllRead }) {
  const { streak, studiedCount, srsMap } = snapshot;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
    percentage: snapshot.daily?.percentage ?? 0,
    remaining: snapshot.daily?.remaining ?? (snapshot.daily?.goal ?? 20) - (snapshot.daily?.current ?? 0),
  };
  // Daily rank ladder for the day (蛇 → 龙). Falls back to a fresh
  // compute if an older snapshot lacks the field.
  const tier = snapshot.daily?.tier ?? getDailyTier(daily.current, daily.goal);
  const due = useMemo(() => dueCount(srsMap), [srsMap]);
  const weak = useMemo(() => weakCount(srsMap), [srsMap]);
  // Lifetime sentences grown in Bloom — turns the Bloom row into a quiet
  // accomplishment surface (and nudges return visits). Read fresh each render
  // (cheap localStorage parse) so a just-grown bloom shows on return to Home.
  const grownBlooms = (() => {
    const store = loadBlooms();
    let n = 0;
    for (const id in store) if (Array.isArray(store[id])) n += store[id].length;
    return n;
  })();
  const [pickerOpen, setPickerOpen] = useState(false);
  // A drill id to spotlight when the picker opens from a notification, so the
  // unlocked drill is found instantly rather than hunted for in the catalogue.
  const [highlightDrill, setHighlightDrill] = useState(null);
  // Mobile-only: the Notifications log collapses to NOTIF_DISPLAY rows behind a
  // "Show all" toggle rather than a nested inner-scroll (a scroll-within-scroll
  // is awkward on touch). Desktop keeps the capped, inner-scrolling rail.
  const [showAllNotifs, setShowAllNotifs] = useState(false);
  const unreadCount = useMemo(() => notifications.reduce((n, x) => n + (x.read ? 0 : 1), 0), [notifications]);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 5) return 'Late night';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <div className="mn-enter">
      {/* Header */}
      <div style={{ padding: isDesktop ? '4px 0 12px' : '12px 20px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="mn-caption" style={{ fontSize: 13 }}>{greeting}</div>
          <div className="mn-display" style={{ marginTop: 2 }}>Today</div>
        </div>
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            aria-label="Settings"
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

      <div className={isDesktop ? 'mn-home-grid' : ''}>
      <div>
      {/* Hero card — today's progress */}
      <div className="mn-section" style={{ marginTop: 16, padding: isDesktop ? 0 : undefined }}>
        <div className="mn-card-lg" style={{ padding: isDesktop ? 24 : 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: isDesktop ? 28 : 20 }}>
            <ProgressRing
              value={tier.ringValue}
              size={isDesktop ? 144 : 132}
              color={tier.current ? tier.current.color : undefined}
              label={`${daily.current}`}
              sub={tier.current ? tier.current.hanzi : `of ${daily.goal}`}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mn-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, whiteSpace: 'nowrap' }}>
                Today's rank
                <HelpTip title="Today's rank">
                  Every word you study today raises your imperial scholar rank, from 蛇 (snake) up to 龙 (dragon). The ring fills toward your daily goal — reaching it is a strong day; climbing past it is a great one. It resets each morning, so consistency beats cramming.
                </HelpTip>
              </div>
              {/* Goal status — unmistakable: hit the goal, or how far to it. */}
              {tier.goalMet ? (
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 6,
                  color: 'var(--mn-success)', fontWeight: 600, fontSize: 13,
                }}>
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                    <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8"
                          strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  Daily goal reached
                </div>
              ) : (
                <div className="mn-caption" style={{ marginTop: 6 }}>
                  <strong style={{ color: 'var(--mn-text)' }}>
                    {Math.max(0, daily.goal - daily.current)}
                  </strong>{' '}
                  {Math.max(0, daily.goal - daily.current) === 1 ? 'word' : 'words'} to {GOAL_TIER.hanzi} {GOAL_TIER.en}
                </div>
              )}
              <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 11 }}>
                <TierEmblem
                  id={tier.current ? tier.current.id : '_locked'}
                  size={46}
                  active={tier.atApex}
                />
                <div className="mn-title-2" style={{
                  display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap',
                  color: tier.current ? tier.current.color : undefined,
                }}>
                  <span>{tier.current ? tier.current.hanzi : '未入'}</span>
                  <span className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>
                    {tier.current ? tier.current.en : 'Not started'}
                  </span>
                </div>
              </div>
              {/* Entice the next climb — only once the goal is behind you. */}
              {tier.goalMet && (
                <div className="mn-caption" style={{ marginTop: 3 }}>
                  {tier.atApex
                    ? '龙 — the dragon, the highest form. A legendary day.'
                    : `${tier.toNext} more to ${tier.next.hanzi} ${tier.next.en} →`}
                </div>
              )}
            </div>
          </div>
          {/* Stats span the full card width (not the narrow column beside the
              ring) so the three labels never collide on small phones (≤320px). */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginTop: 16 }}>
            <Stat label="Streak" value={streak.count}
              help="Consecutive days you've studied. Streaks build the daily habit that makes a language stick — miss a day and it resets to zero." />
            <Stat label="Due" value={due}
              help="Words spaced repetition has scheduled for review right now — caught at the moment you're about to forget them, which is when a review locks the word in for longest." />
            <Stat label="Studied" value={studiedCount}
              help="Distinct words you've encountered at least once across all six skills. Your growing vocabulary." />
          </div>
          <button className="mn-cta" onClick={() => onStudy()} style={{ marginTop: 18 }}>
            {due > 0 ? `Review ${due} due` : !tier.atApex ? 'Continue studying' : 'Free practice'}
          </button>
        </div>
      </div>

      {/* Skills — colourful radar of the six skills' strength. Paired with the
          hero in the left rail on desktop so the two "status" surfaces balance
          the action rail on the right; on mobile it sits right under the hero,
          above the longer Practice + Notifications lists. */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Skills
          <HelpTip title="The six skills">
            Knowing a word means six different things — reading it, hearing it, saying it, writing it, recalling its meaning, and nailing its tones. We track each separately so you find your blind spots instead of drilling what you already know. Tap any spoke to train that skill.
          </HelpTip>
        </div>
        <div className="mn-card" style={{ padding: '18px 16px 16px' }}>
          <SkillRadar srsMap={srsMap} size={252} onSelectSkill={(key) => onStudy(key)} />
        </div>
      </div>
      </div>

      <div>
      {/* Practice — curated session shortcuts. The right rail leads with the
          actions (so they're never buried below the Notifications log on mobile).
          Per-skill drills live on the radar (tap a spoke) and in the "All drills"
          picker, and Library is a top-level tab, so none of those are duplicated
          here. What's left is the default adaptive session, targeted remediation,
          the one speaking mode the radar can't launch, and the full catalogue. */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : 28 }}>
        <div className="mn-section-head" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          Practice
          <HelpTip title="Smart Mix">
            Our adaptive session picks what to show you next — blending words due for review with the skills your radar says are weakest. You don't plan a study session; the algorithm does, so every minute targets what moves your Chinese forward fastest.
          </HelpTip>
        </div>
        <div className="mn-list">
          <button className="mn-row mn-row-tap" style={{ width: '100%' }} onClick={() => onStudy()}>
            <IconCircle color="var(--mn-tint)" symbol="◐" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Smart Mix</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                {due > 0 ? `${due} due · adaptive blend of all six skills` : 'Adaptive blend of all six skills'}
              </div>
            </div>
            <Chevron />
          </button>
          {weak > 0 && (
            <button className="mn-row mn-row-tap" style={{ width: '100%' }}
                    onClick={() => onStudy(null, { weakOnly: true })}>
              <IconCircle color="var(--mn-danger)" symbol="!" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>Weak words</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {weak} {weak === 1 ? 'word needs' : 'words need'} work
                </div>
              </div>
              <Chevron />
            </button>
          )}
          {onBloom && (
            <button className="mn-row mn-row-tap" style={{ width: '100%' }} onClick={onBloom}>
              <IconHanzi glyph="长" color="var(--mn-skill-production)" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>Sentence Bloom</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {grownBlooms > 0
                    ? `🌸 ${grownBlooms} sentence${grownBlooms > 1 ? 's' : ''} grown · grow another`
                    : 'Grow one word into a sentence · speak aloud'}
                </div>
              </div>
              <Chevron />
            </button>
          )}
          <button className="mn-row mn-row-tap" style={{ width: '100%' }} onClick={() => setPickerOpen(true)}>
            <IconCircle color="var(--mn-text-2)" symbol="⊞" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>All drills</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Every skill and session type</div>
            </div>
            <Chevron />
          </button>
        </div>
      </div>

      {/* Notifications — a compact, persistent log of every unlock and milestone.
          Each entry stays put (no dismiss): tapping one jumps straight to the
          newly-unlocked item, wherever it lives (drill picker, Tales tab, …).
          A passive log, so it sits last — under Practice in the right rail on
          desktop, at the bottom of the page on mobile. See notifications.js. */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
        <div className="mn-section-head" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            Notifications
            {unreadCount > 0 && (
              <span style={{
                minWidth: 17, height: 17, padding: '0 5px', boxSizing: 'border-box',
                borderRadius: 999, background: 'var(--mn-tint)', color: '#fff',
                fontSize: 10, fontWeight: 700, lineHeight: 1,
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
              style={{ fontSize: 12, fontWeight: 500, color: 'var(--mn-tint)', background: 'transparent' }}
            >Mark all read</button>
          )}
        </div>
        {notifications.length > 0 ? (() => {
          const overLimit = notifications.length > NOTIF_DISPLAY;
          // Desktop shows every row inside a height-capped, inner-scrolling rail.
          // Mobile collapses to NOTIF_DISPLAY rows (toggle to expand inline) so
          // there's no nested scroll region competing with the page scroll.
          const visible = (isDesktop || showAllNotifs) ? notifications : notifications.slice(0, NOTIF_DISPLAY);
          return (
            <>
              <div
                className="mn-list"
                style={(isDesktop && overLimit) ? {
                  maxHeight: Math.round((NOTIF_DISPLAY + 0.5) * NOTIF_ROW_H),
                  overflowY: 'auto',
                  WebkitOverflowScrolling: 'touch',
                } : undefined}
              >
                {visible.map(note => (
                  <NotificationRow
                    key={note.key}
                    note={note}
                    onClick={() => {
                      onOpenNotification?.(note);
                      if (note.nav?.type === 'drill') { setHighlightDrill(note.nav.id); setPickerOpen(true); }
                    }}
                  />
                ))}
              </div>
              {!isDesktop && overLimit && (
                <button
                  onClick={() => setShowAllNotifs(v => !v)}
                  style={{
                    width: '100%', marginTop: 8, padding: '11px',
                    fontSize: 13, fontWeight: 600, color: 'var(--mn-tint)',
                    background: 'color-mix(in oklab, var(--mn-text) 5%, transparent)',
                    borderRadius: 12,
                  }}
                >
                  {showAllNotifs ? 'Show less' : `Show all ${notifications.length}`}
                </button>
              )}
            </>
          );
        })() : (
          <div className="mn-card-lg" style={{ padding: '22px 18px', textAlign: 'center' }}>
            <div className="mn-hanzi" style={{ fontSize: 30, color: 'var(--mn-text-3)', marginBottom: 6 }}>静</div>
            <div className="mn-caption">No notifications yet. Keep studying — new drills, tales, and streak milestones will appear here.</div>
          </div>
        )}
      </div>

      </div>
      </div>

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
          }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, help }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div className="mn-mono" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{value}</div>
      <div className="mn-caption" style={{ fontSize: 12, marginTop: 2, display: 'flex', alignItems: 'center', gap: 3 }}>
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
