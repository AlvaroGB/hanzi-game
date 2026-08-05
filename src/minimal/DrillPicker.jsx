import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useViewport } from './useViewport.js';
import {
  SKILLS, dueBySkill, studiedBySkill, dueCount, weakCount, getSessionLength,
} from './data.js';
import {
  drillsForSkill, liveDrillCountForSkill, unlockedDrillCountForSkill,
  liveModesForSkill, drillUnlockAt, getDrill,
} from './drills.js';
import {
  drillPickerState, isDrillContentReady, drillReadyHint,
} from './drillContentReady.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { isDrillNew } from './notifications.js';
import HelpTip from './HelpTip.jsx';
import DrillTile from './DrillTile.jsx';
import { getBeltWins } from './belts.js';

// A small celebratory "New" tag for a freshly-unlocked, not-yet-practised drill.
function NewTag({ color }) {
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase',
      color: '#fff', background: color, padding: '1px 6px', borderRadius: 999,
      lineHeight: 1.5, flexShrink: 0,
    }}>New</span>
  );
}

const SKILL_LABEL = Object.fromEntries(SKILLS.map(s => [s.key, s.label]));

// The drill catalogue. Two adaptive sessions at the top, then the six skills —
// each an expandable group of the drills that train it. Because a drill is
// tagged with every skill it builds (not just one), the same drill surfaces
// under each of those skills: Sentence Bloom appears under Production, Reading,
// and Recall. Each row shows live review debt so the picker doubles as a "what
// should I practise?" overview.
//
// onPick(kind, payload) — kind: 'study' | 'drill' | 'weak' | 'bloom'.
//   'study'  payload = skill key (null = Smart Mix) → blended skill session.
//   'drill'  payload = drill id → that one drill, every card.
// The parent maps these onto its goStudy / goBloom handlers.
export default function DrillPicker({ snapshot, onPick, onClose, highlightDrill = null }) {
  const { isDesktop } = useViewport();
  const { srsMap } = snapshot;
  const hskLevels = snapshot.hsk || [1, 2, 3];
  const itemsStudied = snapshot.itemsStudied || 0;
  const sessionLen = getSessionLength();
  // The learner's studied-word Set — drives explicit requiresReady predicates
  // (e.g. number-time digits). Full content readiness also needs srsMap.
  const studiedSet = useMemo(() => buildStudiedIdSet(srsMap), [srsMap]);

  // When opened from a notification, the skill group owning the highlighted
  // drill is the one to reveal — so the just-unlocked drill is on screen, not
  // hidden behind a collapsed section.
  const highlightSkill = useMemo(() => {
    if (!highlightDrill) return null;
    return getDrill(highlightDrill)?.skills?.[0] || null;
  }, [highlightDrill]);

  const due = useMemo(() => dueBySkill(srsMap), [srsMap]);
  const studied = useMemo(() => studiedBySkill(srsMap), [srsMap]);
  const totalDue = useMemo(() => dueCount(srsMap), [srsMap]);
  const weak = useMemo(() => weakCount(srsMap), [srsMap]);
  // Belt win counts so a picker tile shows the same belt band as its Today twin.
  const beltWins = useMemo(() => getBeltWins(), []);

  // Surface skills with review debt first so the most useful drills float up;
  // otherwise keep the canonical pedagogical order.
  const orderedSkills = useMemo(
    () => [...SKILLS].sort((a, b) => (due[b.key] || 0) - (due[a.key] || 0)),
    [due]
  );

  // `undefined` = show the default (top skill) expanded; a key = that skill;
  // `null` = all collapsed. A highlighted drill forces its skill open.
  const [expanded, setExpanded] = useState(highlightSkill ?? undefined);
  const activeKey = expanded === undefined ? orderedSkills[0]?.key : expanded;
  const toggle = (key) => setExpanded(activeKey === key ? null : key);

  // Collapsed summary line for a skill group: lead with review debt, fall back
  // to (unlocked) drill count + the skill's one-line hint so fresh skills still
  // read. A "+N to unlock" tail nudges toward the drills practice will earn.
  const skillSub = (s) => {
    const d = due[s.key], st = studied[s.key];
    const unlocked = unlockedDrillCountForSkill(s.key, itemsStudied);
    const locked = liveDrillCountForSkill(s.key) - unlocked;
    const drills = `${unlocked} ${unlocked === 1 ? 'drill' : 'drills'}`;
    const tail = locked > 0 ? ` · +${locked} to unlock` : '';
    if (d > 0) return `${d} due · ${drills}${tail}`;
    if (st > 0) return `${st} studied · ${drills}${tail}`;
    return `${drills}${tail} · ${s.hint}`;
  };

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
        className="mn-card-lg"
        role="dialog"
        aria-label="Choose a drill"
        style={{
          background: 'var(--mn-surface)',
          width: '100%',
          maxWidth: 560,
          margin: '0 auto',
          borderTopLeftRadius: isDesktop ? 22 : 28,
          borderTopRightRadius: isDesktop ? 22 : 28,
          borderBottomLeftRadius: isDesktop ? 22 : 0,
          borderBottomRightRadius: isDesktop ? 22 : 0,
          padding: isDesktop ? '24px 28px 28px' : '12px 20px 32px',
          maxHeight: isDesktop ? '82vh' : '88vh',
          overflowY: 'auto',
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
          boxShadow: isDesktop ? 'var(--mn-shadow-3)' : 'var(--mn-shadow-2)',
        }}
      >
        {!isDesktop && (
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <div style={{ width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)' }} />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0 4px' }}>
          <div>
            <div className="mn-title-1" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              All drills
              <HelpTip title="Drills & unlocks" size={16}>
                Each drill trains a specific skill — and most build several at once, so you'll see one drill listed under every skill it strengthens. New drills unlock as you study (the 🔒 rows show how many words away each is): this paces difficulty so beginners aren't overwhelmed and there's always a fresh reward to earn.
              </HelpTip>
            </div>
            <div className="mn-caption" style={{ marginTop: 2 }}>
              {totalDue > 0 ? `${totalDue} due across all skills` : 'Pick what to practise'}
            </div>
          </div>
          <button onClick={onClose} className="mn-pill" style={{ background: 'var(--mn-surface-2)' }}>Done</button>
        </div>

        {/* Mock Exam — a distinct top-level launcher (it's a timed test, not a
            drill). Opening it is decoupled from onPick: DrillPicker lives under
            Home, which we don't wire through, so the tile dispatches a window
            event that MinimalApp listens for (goMockExam) and we just close. */}
        <button
          className="mn-row mn-row-tap mn-pressable"
          style={{
            width: '100%', marginTop: 10, borderRadius: 16,
            background: 'color-mix(in oklab, var(--mn-tint) 10%, var(--mn-surface-2))',
            boxShadow: 'inset 0 0 0 1.5px color-mix(in oklab, var(--mn-tint) 30%, transparent)',
          }}
          onClick={() => { onClose?.(); window.dispatchEvent(new CustomEvent('hanzi-open-mock-exam')); }}
        >
          <div
            className="mn-hanzi"
            style={{
              width: 34, height: 34, borderRadius: 9, flexShrink: 0,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'color-mix(in oklab, var(--mn-tint) 20%, transparent)',
              color: 'var(--mn-tint)', fontSize: 19, fontWeight: 500,
            }}
          >考</div>
          <div style={{ flex: 1, textAlign: 'left' }}>
            <div style={{ fontSize: 16, fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              Mock exam
              <span style={{
                fontSize: 10, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase',
                color: 'var(--mn-tint)', background: 'color-mix(in oklab, var(--mn-tint) 15%, transparent)',
                padding: '1px 6px', borderRadius: 999,
              }}>Timed</span>
            </div>
            <div className="mn-caption" style={{ marginTop: 2 }}>A full HSK sitting — sections, a clock, one shot each</div>
          </div>
          <Chevron />
        </button>

        {/* Adaptive sessions */}
        <div className="mn-section-head" style={{ padding: '16px 4px 0' }}>Adaptive</div>
        <div className="mn-list">
          <Row
            glyph="◐" color="var(--mn-tint)" hanzi={false}
            title="Smart Mix"
            sub={totalDue > 0 ? `${totalDue} due · adaptive blend of all six skills` : 'Adaptive blend of all six skills'}
            onClick={() => onPick('study', null)}
          />
          {weak > 0 && (
            <Row
              glyph="!" color="var(--mn-danger)" hanzi={false}
              title="Weak words"
              sub={`${weak} ${weak === 1 ? 'word needs' : 'words need'} work`}
              onClick={() => onPick('weak')}
            />
          )}
        </div>

        {/* Skills — each an expandable group of the drills that train it */}
        <div className="mn-section-head" style={{ padding: '20px 4px 0' }}>By skill</div>
        <div className="mn-list">
          {orderedSkills.map(s => (
            <SkillGroup
              key={s.key}
              skill={s}
              sub={skillSub(s)}
              badge={due[s.key] > 0 ? due[s.key] : null}
              open={activeKey === s.key}
              onToggle={() => toggle(s.key)}
              onPick={onPick}
              itemsStudied={itemsStudied}
              studiedSet={studiedSet}
              srsMap={srsMap}
              hskLevels={hskLevels}
              highlightDrill={highlightDrill}
              beltWins={beltWins}
            />
          ))}
        </div>

        <div className="mn-caption" style={{ textAlign: 'center', marginTop: 18 }}>
          Drills run up to {sessionLen} cards · change in Settings
        </div>
      </div>
    </div>,
    // Portal up to the themed app root (an ancestor of the page-transition
    // wrapper, whose transform would otherwise trap our fixed overlay inside
    // the scroll box and push it toward the top). Staying inside .mn-root keeps
    // the theme CSS variables and component styles in scope.
    document.querySelector('.mn-root') || document.body
  );
}

// One skill: a tappable header that expands to reveal its drills. When the skill
// has more than one UNLOCKED drill, a "Mixed" launcher leads the list (it blends
// those drills). Each drill renders in one of three states: launchable, a
// "Locked" reward with the milestone still to reach, or "Soon" (not yet ported).
function SkillGroup({ skill, sub, badge, open, onToggle, onPick, itemsStudied, studiedSet = null, srsMap = null, hskLevels = [1, 2, 3], highlightDrill = null, beltWins = {} }) {
  const drills = drillsForSkill(skill.key);
  const mixable = liveModesForSkill(skill.key, itemsStudied).length > 1;

  return (
    <div>
      <button
        className="mn-row mn-row-tap mn-pressable"
        style={{ width: '100%' }}
        onClick={onToggle}
        aria-expanded={open}
      >
        <Glyph glyph={skill.glyph} color={skill.color} hanzi badge={badge} />
        <div style={{ flex: 1, textAlign: 'left' }}>
          <div style={{ fontSize: 16, fontWeight: 500 }}>{skill.label}</div>
          <div className="mn-caption" style={{ marginTop: 2 }}>{sub}</div>
        </div>
        <Chevron rotated={open} />
      </button>

      {open && (
        <div className="mn-enter" style={{ paddingLeft: 12, marginTop: 2, marginBottom: 6 }}>
          {mixable && (
            <DrillRow
              glyph="◑" color={skill.color}
              title={`Mixed ${skill.label}`}
              sub="Blend of this skill's drills"
              onClick={() => onPick('study', skill.key)}
            />
          )}
          {/* Same tile grid Today uses, so the catalogue looks like the thing it
              catalogues — but here it also carries the LOCKED drills, which is the
              point of opening it: you can see the ladder ahead, not just what you
              already have. */}
          <div className="mn-drill-grid" style={{ marginTop: 4 }}>
            {drills.map(d => {
              const state = drillPickerState(d, itemsStudied, studiedSet, srsMap, hskLevels);
              // A drill can be locked two ways: it hasn't crossed its items-studied
              // milestone (show how far off it is, with a progress count), or it's
              // crossed the count but has no content yet (show readyHint — never
              // launch into an empty session).
              const need = drillUnlockAt(d);
              const locked = state === 'locked';
              const prereqBlocked = locked && itemsStudied >= need
                && !isDrillContentReady(d, studiedSet, srsMap, hskLevels);
              const lockHint = !locked
                ? null
                : prereqBlocked
                  ? drillReadyHint(d)
                  : `Unlocks at ${need} words studied`;
              return (
                <DrillTile
                  key={d.id}
                  drill={d}
                  color={skill.color}
                  wins={beltWins[d.mode || d.id] || 0}
                  locked={locked}
                  lockLabel={locked && !prereqBlocked ? `${Math.min(itemsStudied, need)}/${need}` : null}
                  lockHint={lockHint}
                  highlight={d.id === highlightDrill}
                  isNew={!locked && isDrillNew(d.id)}
                  onClick={() => onPick(d.launch === 'bloom' ? 'bloom' : d.launch === 'tones' ? 'tones' : 'drill', d.id)}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// A drill inside an expanded skill group. 'locked' (earnable) and 'soon' (not yet
// ported) both render muted and non-tappable, with a distinguishing tag in place
// of the chevron: a progress count for locked, a "Soon" pill for soon.
function DrillRow({ glyph, color, title, sub, also = null, state = 'unlocked', lockCount = null, highlight = false, isNew = false, onClick }) {
  const disabled = state !== 'unlocked';
  const ref = useRef(null);
  // Scroll a highlighted row into view once it's mounted (it sits inside the
  // scrollable picker, possibly below the fold).
  useEffect(() => {
    if (highlight && ref.current) {
      ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [highlight]);
  return (
    <button
      ref={ref}
      className={disabled ? 'mn-row' : 'mn-row mn-row-tap mn-pressable'}
      style={{
        width: '100%', opacity: disabled ? 0.55 : 1, cursor: disabled ? 'default' : 'pointer',
        ...(highlight ? {
          background: `color-mix(in oklab, ${color} 12%, transparent)`,
          boxShadow: `inset 0 0 0 1.5px color-mix(in oklab, ${color} 55%, transparent)`,
          borderRadius: 12,
        } : null),
      }}
      onClick={onClick}
      disabled={disabled}
    >
      <div
        style={{
          width: 28, height: 28, borderRadius: 8, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `color-mix(in oklab, ${color} 16%, transparent)`,
          color, fontSize: 15, fontWeight: 500,
        }}
        className="mn-hanzi"
      >
        {state === 'locked' ? '🔒' : glyph}
      </div>
      <div style={{ flex: 1, textAlign: 'left' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <span style={{ fontSize: 15, fontWeight: 500 }}>{title}</span>
          {isNew && <NewTag color={color} />}
        </div>
        <div className="mn-caption" style={{ marginTop: 1 }}>{sub}</div>
        {also && (
          <div className="mn-caption" style={{ marginTop: 2, color: 'var(--mn-text-3)', fontSize: 12 }}>{also}</div>
        )}
      </div>
      {state === 'soon' ? (
        <span style={{
          fontSize: 11, fontWeight: 700, letterSpacing: '0.04em',
          textTransform: 'uppercase', color: 'var(--mn-text-3)',
          background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
          padding: '2px 7px', borderRadius: 999,
        }}>Soon</span>
      ) : state === 'locked' ? (
        // A count-milestone lock shows its progress pill; a data-readiness lock
        // (lockCount null) has no number to show — the 🔒 glyph + hint carry it.
        lockCount ? (
          <span className="mn-mono" style={{
            fontSize: 12, fontWeight: 600, color,
            background: `color-mix(in oklab, ${color} 12%, transparent)`,
            padding: '2px 8px', borderRadius: 999, whiteSpace: 'nowrap',
          }}>{lockCount}</span>
        ) : null
      ) : <Chevron />}
    </button>
  );
}

function Row({ glyph, color, hanzi, title, sub, badge = null, onClick }) {
  return (
    <button className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }} onClick={onClick}>
      <Glyph glyph={glyph} color={color} hanzi={hanzi} badge={badge} />
      <div style={{ flex: 1, textAlign: 'left' }}>
        <div style={{ fontSize: 16, fontWeight: 500 }}>{title}</div>
        <div className="mn-caption" style={{ marginTop: 2 }}>{sub}</div>
      </div>
      <Chevron />
    </button>
  );
}

function Glyph({ glyph, color, hanzi, badge = null }) {
  return (
    <div
      className={hanzi ? 'mn-hanzi' : undefined}
      style={{
        position: 'relative',
        width: 32, height: 32, borderRadius: hanzi ? 8 : 999, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `color-mix(in oklab, ${color} ${hanzi ? 18 : 16}%, transparent)`,
        color, fontSize: hanzi ? 17 : 16, fontWeight: 500,
      }}
    >
      {glyph}
      {badge != null && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute', top: -5, right: -6,
            minWidth: 16, height: 16, padding: '0 4px', boxSizing: 'border-box',
            borderRadius: 999, background: color, color: '#fff',
            fontSize: 10, fontWeight: 700, lineHeight: 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 0 2px var(--mn-surface)',
          }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}

function Chevron({ rotated = false }) {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" fill="none"
      style={{
        color: 'var(--mn-text-3)', flexShrink: 0,
        transform: rotated ? 'rotate(90deg)' : 'none',
        transition: 'transform 200ms cubic-bezier(.2,.7,.2,1)',
      }}>
      <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
