import { useMemo, useState } from 'react';
import { dueCount, weakCount } from './data.js';
import { loadBlooms } from '../utils/blooms.js';
import vocabAll from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import { speak } from './audio.js';
import SkillRadar from './SkillRadar.jsx';
import DrillPicker from './DrillPicker.jsx';
import { streakBlurb } from './notifications.js';
import { getDailyTier, GOAL_TIER } from './dailyTiers.js';
import TierEmblem from './TierEmblem.jsx';
import HelpTip from './HelpTip.jsx';

// Word-of-the-day pool: HSK 1–3 only (app scope).
const WOTD_POOL = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

// Deterministic pick keyed by local date so every call within a day returns
// the same word — gives the user one steady tile to anchor on.
function pickWordOfDay() {
  const now = new Date();
  const ymd = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  // Cheap deterministic hash → index
  let h = ymd;
  h = (h ^ (h >>> 13)) * 0x5bd1e995;
  h = (h ^ (h >>> 15)) >>> 0;
  return WOTD_POOL[h % WOTD_POOL.length];
}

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

export default function Home({ snapshot, onStudy, onBloom, onOpenSettings, isDesktop,
                               unlockedTales = [], onOpenTales, onDismissUnlock,
                               unlockedDrills = [], onDismissDrillUnlocks,
                               streakMilestone = null, onDismissStreak }) {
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
  const wotd = useMemo(() => pickWordOfDay(), []);
  const wotdSample = useMemo(() => (sentences[wotd?.id] || sentences[wotd?.hanzi] || [])[0], [wotd]);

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
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <circle cx="9" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.4" />
              <path d="M9 1.5v2M9 14.5v2M16.5 9h-2M3.5 9h-2M14.3 3.7l-1.4 1.4M5.1 12.9l-1.4 1.4M14.3 14.3l-1.4-1.4M5.1 5.1L3.7 3.7"
                    stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      <div className={isDesktop ? 'mn-home-grid' : ''}>
      <div>
      {/* Hero card — today's progress */}
      <div className="mn-section" style={{ marginTop: 16, padding: isDesktop ? 0 : undefined }}>
        <div className="mn-card-lg" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <ProgressRing
              value={tier.ringValue}
              color={tier.current ? tier.current.color : undefined}
              label={`${daily.current}`}
              sub={tier.current ? tier.current.hanzi : `of ${daily.goal}`}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mn-eyebrow" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginTop: 14 }}>
                <Stat label="Streak" value={streak.count}
                  help="Consecutive days you've studied. Streaks build the daily habit that makes a language stick — miss a day and it resets to zero." />
                <Stat label="Due" value={due}
                  help="Words spaced repetition has scheduled for review right now — caught at the moment you're about to forget them, which is when a review locks the word in for longest." />
                <Stat label="Studied" value={studiedCount}
                  help="Distinct words you've encountered at least once across all six skills. Your growing vocabulary." />
              </div>
            </div>
          </div>
          <button className="mn-cta" onClick={() => onStudy()} style={{ marginTop: 18 }}>
            {due > 0 ? `Review ${due} due` : !tier.atApex ? 'Continue studying' : 'Free practice'}
          </button>
        </div>
      </div>

      {/* Newly-unlocked tales — celebratory, momentary. The Tales nav badge is
          the durable trail; this card is dismissible and doesn't reappear once
          dismissed or once Tales is opened. */}
      {unlockedTales.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
          <div
            className="mn-card-lg"
            style={{
              padding: 18,
              background: 'color-mix(in oklab, var(--mn-tint) 10%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-tint) 30%, transparent)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <div className="mn-hanzi" style={{
                width: 46, height: 46, borderRadius: 12, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'color-mix(in oklab, var(--mn-tint) 18%, transparent)',
                color: 'var(--mn-tint)', fontSize: 24, fontWeight: 400,
              }}>书</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mn-eyebrow" style={{ color: 'var(--mn-tint)' }}>
                  {unlockedTales.length > 1 ? `${unlockedTales.length} new tales unlocked` : 'New tale unlocked'}
                </div>
                {unlockedTales.length === 1 ? (
                  <>
                    <div className="mn-title-3 mn-hanzi" style={{ marginTop: 2, fontWeight: 400 }}>
                      {unlockedTales[0].title}
                    </div>
                    <div className="mn-caption" style={{ marginTop: 1 }}>{unlockedTales[0].titleEn}</div>
                  </>
                ) : (
                  <div className="mn-caption" style={{ marginTop: 2 }}>
                    You can now read {unlockedTales.slice(0, 3).map(s => s.title).join('、')}
                    {unlockedTales.length > 3 ? '…' : ''}
                  </div>
                )}
              </div>
              <button
                onClick={onDismissUnlock}
                aria-label="Dismiss"
                style={{
                  width: 26, height: 26, borderRadius: 999, flexShrink: 0,
                  color: 'var(--mn-text-3)', fontSize: 15, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >✕</button>
            </div>
            <button className="mn-cta" onClick={onOpenTales} style={{ marginTop: 16 }}>
              {unlockedTales.length === 1 ? 'Read it' : 'Browse tales'}
            </button>
          </div>
        </div>
      )}

      {/* New-drill unlock notification. Earned by climbing the items-studied
          ladder (see drills.js / notifications.js). Dismissible; "See it" opens
          the drill picker so the reward is one tap from being played. */}
      {unlockedDrills.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
          <div
            className="mn-card-lg"
            style={{
              padding: 18,
              background: 'color-mix(in oklab, var(--mn-skill-reading) 10%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-skill-reading) 30%, transparent)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <div className="mn-hanzi" style={{
                width: 46, height: 46, borderRadius: 12, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'color-mix(in oklab, var(--mn-skill-reading) 18%, transparent)',
                color: 'var(--mn-skill-reading)', fontSize: 24, fontWeight: 400,
              }}>{unlockedDrills.length === 1 ? unlockedDrills[0].glyph : '✦'}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mn-eyebrow" style={{ color: 'var(--mn-skill-reading)' }}>
                  {unlockedDrills.length > 1 ? `${unlockedDrills.length} new drills unlocked` : 'New drill unlocked'}
                </div>
                {unlockedDrills.length === 1 ? (
                  <>
                    <div className="mn-title-3" style={{ marginTop: 2 }}>{unlockedDrills[0].label}</div>
                    <div className="mn-caption" style={{ marginTop: 1 }}>{unlockedDrills[0].blurb}</div>
                  </>
                ) : (
                  <div className="mn-caption" style={{ marginTop: 2 }}>
                    {unlockedDrills.slice(0, 3).map(d => d.label).join(' · ')}
                    {unlockedDrills.length > 3 ? '…' : ''}
                  </div>
                )}
              </div>
              <button
                onClick={onDismissDrillUnlocks}
                aria-label="Dismiss"
                style={{
                  width: 26, height: 26, borderRadius: 999, flexShrink: 0,
                  color: 'var(--mn-text-3)', fontSize: 15, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >✕</button>
            </div>
            <button
              className="mn-cta"
              onClick={() => { setPickerOpen(true); onDismissDrillUnlocks?.(); }}
              style={{ marginTop: 16 }}
            >
              See it in drills
            </button>
          </div>
        </div>
      )}

      {/* Study-streak milestone — a pure celebration (no CTA), dismissible. */}
      {streakMilestone != null && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
          <div
            className="mn-card-lg"
            style={{
              padding: 18,
              background: 'color-mix(in oklab, var(--mn-gold) 12%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-gold) 32%, transparent)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <div style={{
                width: 46, height: 46, borderRadius: 12, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'color-mix(in oklab, var(--mn-gold) 20%, transparent)',
                fontSize: 24,
              }}>🔥</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mn-eyebrow" style={{ color: 'var(--mn-gold)' }}>Streak milestone</div>
                <div className="mn-title-3" style={{ marginTop: 2 }}>{streakMilestone}-day streak</div>
                <div className="mn-caption" style={{ marginTop: 1 }}>{streakBlurb(streakMilestone)}</div>
              </div>
              <button
                onClick={onDismissStreak}
                aria-label="Dismiss"
                style={{
                  width: 26, height: 26, borderRadius: 999, flexShrink: 0,
                  color: 'var(--mn-text-3)', fontSize: 15, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >✕</button>
            </div>
          </div>
        </div>
      )}

      {/* Word of the day — featured in the left rail beside the hero on desktop;
          stacks under the hero on mobile (same order as before the rebalance). */}
      {wotd && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
          <div className="mn-section-head">Word of the day</div>
          <div className="mn-card-lg" style={{ padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <button
                onClick={() => speak(wotd.hanzi)}
                aria-label={`Play ${wotd.hanzi}`}
                className="mn-hanzi"
                style={{
                  fontSize: 56, lineHeight: 1, fontWeight: 300,
                  background: 'transparent',
                  minWidth: 60, textAlign: 'left',
                }}
              >
                {wotd.hanzi}
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <button
                  onClick={() => speak(wotd.hanzi)}
                  className="mn-mono"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    fontSize: 15, color: 'var(--mn-text-2)',
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                    <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
                    <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                  </svg>
                  {wotd.pinyin}
                </button>
                <div className="mn-title-3" style={{ marginTop: 2 }}>{wotd.english}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <span className="mn-pill" style={{ fontSize: 10, padding: '0 7px', height: 19 }}>HSK {wotd.hsk}</span>
                  {wotd.type && <span className="mn-pill" style={{ fontSize: 10, padding: '0 7px', height: 19 }}>{wotd.type}</span>}
                </div>
              </div>
            </div>
            {wotdSample && (
              <div style={{
                marginTop: 14, padding: '10px 12px', borderRadius: 10,
                background: 'var(--mn-surface-2)',
              }}>
                <div className="mn-hanzi" style={{ fontSize: 15, marginBottom: 2 }}>{wotdSample.zh}</div>
                {wotdSample.py && <div className="mn-mono" style={{ color: 'var(--mn-text-3)', fontSize: 12, marginBottom: 2 }}>{wotdSample.py}</div>}
                <div className="mn-body" style={{ color: 'var(--mn-text-2)', fontSize: 13 }}>{wotdSample.en}</div>
              </div>
            )}
          </div>
        </div>
      )}
      </div>

      <div>
      {/* Skills — colourful radar of the six skills' strength */}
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

      {/* Practice — curated session shortcuts. Per-skill drills live on the
          radar above (tap a spoke) and in the "All drills" picker, and Library
          is a top-level tab, so none of those are duplicated here. What's left
          is the default adaptive session, targeted remediation, the one speaking
          mode the radar can't launch, and the full catalogue as a gateway. */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined }}>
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

      </div>
      </div>

      {pickerOpen && (
        <DrillPicker
          snapshot={snapshot}
          onClose={() => setPickerOpen(false)}
          onPick={(kind, payload) => {
            setPickerOpen(false);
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
      <span className="mn-mono" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>{value}</span>
      <div className="mn-caption" style={{ fontSize: 11, marginTop: 1, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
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
