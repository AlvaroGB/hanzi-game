import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useViewport } from './useViewport.js';
import {
  SKILLS, dueBySkill, studiedBySkill, dueCount, weakCount, getSessionLength,
} from './data.js';
import {
  drillsForSkill, liveDrillCountForSkill, unlockedDrillCountForSkill,
  liveModesForSkill, drillFocusAt, getDrill, normalizePinnedDrillIds,
} from './drills.js';
import {
  drillPickerState, isDrillContentReady, drillReadyHint, onContentGatesReady,
} from './drillContentReady.js';
import { buildStudiedIdSet } from '../utils/srs.js';
import { isDrillNew } from './notifications.js';
import HelpTip from './HelpTip.jsx';
import DrillTile from './DrillTile.jsx';
import Kbd from './keyboard/Kbd.jsx';
import { getBeltWins } from './belts.js';
import { useUiLanguage } from './useUiLanguage.js';

// A small celebratory "New" tag for a freshly-unlocked, not-yet-practised drill.
function NewTag({ color }) {
  const { t } = useUiLanguage();
  return (
    <span style={{
      fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase',
      color: '#fff', background: color, padding: '2px 7px', borderRadius: 999,
      lineHeight: 1.5, flexShrink: 0,
    }}>{t('New')}</span>
  );
}

// The drill catalogue.
//
// The Favourites tab sits before the six skills and lists pinned drills.
const FAVOURITES = 'favourites';

function FavouriteGlyph() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"
      />
    </svg>
  );
}

// Desktop: near-fullscreen landscape — skill rail on the left, drill grid for
// the selected skill filling the rest. Adaptive launchers sit above the rail.
// Mobile: bottom sheet with expandable skill groups (same content, denser).
//
// onPick(kind, payload) — kind: 'study' | 'drill' | 'weak' | 'bloom' | 'tones' | 'notebook'.
//   'study'  payload = skill key (null = Smart Mix) → blended skill session.
//   'drill'  payload = drill id → that one drill, every card.
export default function DrillPicker({
  snapshot, onPick, onClose, highlightDrill = null, pinnedIds = [], onTogglePin = null, inline = false,
  // Today hides this when its path already starts with Smart Mix, so the
  // catalogue reads as "practise something specific", not a second start button.
  showMixLauncher = true,
}) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  const { srsMap } = snapshot;
  const hskLevels = snapshot.hsk || [1, 2, 3];
  const itemsStudied = snapshot.itemsStudied || 0;
  const sessionLen = getSessionLength();
  const studiedSet = useMemo(() => buildStudiedIdSet(srsMap), [srsMap]);
  // Content gates (Study chunk + sentence index) load lazily; re-render when
  // they land so drills aren't left locked/unlocked from the pre-load answer.
  const [, setGatesTick] = useState(0);
  useEffect(() => onContentGatesReady(() => setGatesTick((n) => n + 1)), []);

  const highlightSkill = useMemo(() => {
    if (!highlightDrill) return null;
    return getDrill(highlightDrill)?.skills?.[0] || null;
  }, [highlightDrill]);

  const due = useMemo(() => dueBySkill(srsMap), [srsMap]);
  const studied = useMemo(() => studiedBySkill(srsMap), [srsMap]);
  const totalDue = useMemo(() => dueCount(srsMap), [srsMap]);
  const weak = useMemo(() => weakCount(srsMap), [srsMap]);
  const beltWins = useMemo(() => getBeltWins(), []);

  // Skills with review debt float up; otherwise canonical pedagogical order.
  const orderedSkills = useMemo(
    () => [...SKILLS].sort((a, b) => (due[b.key] || 0) - (due[a.key] || 0)),
    [due],
  );

  // Pinned drills in pin order, for the Favourites tab.
  const pinnedDrills = useMemo(
    () => normalizePinnedDrillIds(pinnedIds).map(getDrill).filter(Boolean),
    [pinnedIds],
  );

  // Desktop: one selected tab (always). Mobile: accordion (undefined = top skill open).
  // A learner with pins lands on Favourites; a "new drill" link opens its skill.
  const [selected, setSelected] = useState(
    highlightSkill ?? (pinnedDrills.length ? FAVOURITES : (orderedSkills[0]?.key ?? 'recall')),
  );
  const [expanded, setExpanded] = useState(highlightSkill ?? undefined);
  const activeKey = expanded === undefined ? orderedSkills[0]?.key : expanded;
  const toggle = (key) => setExpanded(activeKey === key ? null : key);

  // Keep selection in sync when opened from a "new drill" notification.
  useEffect(() => {
    if (highlightSkill) {
      setSelected(highlightSkill);
      setExpanded(highlightSkill);
    }
  }, [highlightSkill]);

  useEffect(() => {
    if (inline) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, inline]);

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

  const portalRoot = document.querySelector('.mn-root') || document.body;
  const shared = {
    onPick, itemsStudied, studiedSet, srsMap, hskLevels, highlightDrill, beltWins,
    pinnedIds, onTogglePin,
  };

  const favEmpty = (
    <p className="mn-catalogue-empty">
      {t('No favourites yet. Tap the pin on any drill to keep it here.')}
    </p>
  );

  if (inline) {
    const favOpen = selected === FAVOURITES;
    const skill = favOpen ? null : (SKILLS.find((s) => s.key === selected) || SKILLS[0]);
    return (
      <div className="mn-inline-catalogue" role="region" aria-label={t('Choose a drill')}>
        {/* Start: whole-session launchers as one row of equal tiles. */}
        <div className="mn-catalogue-start">
          {showMixLauncher && (
            <StartTile
              glyph="学" hanzi color="var(--mn-tint)"
              title="Smart Mix"
              sub={totalDue > 0 ? `${totalDue} due · ${t('adaptive blend of all six skills')}` : t('Adaptive blend of all six skills')}
              onClick={() => onPick('study', null)}
            />
          )}
          {weak > 0 && (
            <StartTile
              glyph="!" color="var(--mn-danger)"
              title={t('Weak meanings')}
              sub={`${weak} ${weak === 1 ? 'meaning needs' : 'meanings need'} work`}
              onClick={() => onPick('weak')}
            />
          )}
          <StartTile
            glyph="考" hanzi color="var(--mn-tint)"
            title={t('Mock exam')}
            sub={t('A full HSK sitting — sections, a clock, one shot each')}
            onClick={() => { window.dispatchEvent(new CustomEvent('hanzi-open-mock-exam')); }}
          />
        </div>

        <div className="mn-catalogue-skills">
          <div className="mn-skill-chips" role="group" aria-label={t('Favourites')}>
            <button
              type="button"
              className="mn-skill-chip-fav"
              aria-pressed={favOpen}
              onClick={() => setSelected(FAVOURITES)}
            >
              <FavouriteGlyph />
              {t('Favourites')}
              {pinnedDrills.length > 0 && <span className="mn-skill-chip-count">{pinnedDrills.length}</span>}
            </button>
          </div>
          <div className="mn-catalogue-label">{t('By skill')}</div>
          <div className="mn-skill-chips" role="group" aria-label={t('By skill')}>
            {SKILLS.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={!favOpen && s.key === skill?.key}
                onClick={() => setSelected(s.key)}
                style={{ '--mn-chip-skill': s.color }}
              >
                {t(s.label)}
              </button>
            ))}
          </div>
        </div>
        {favOpen
          ? (pinnedDrills.length
            ? <SkillDrillGrid drills={pinnedDrills} {...shared} />
            : favEmpty)
          : skill && <SkillDrillGrid skill={skill} {...shared} pinFirst />}
      </div>
    );
  }

  if (isDesktop) {
    const favOpen = selected === FAVOURITES;
    const skill = favOpen ? null : (orderedSkills.find(s => s.key === selected) || orderedSkills[0]);
    return createPortal(
      <div className="mn-drill-picker-overlay" onClick={onClose} role="presentation">
        <div
          className="mn-drill-picker-shell"
          onClick={e => e.stopPropagation()}
          role="dialog"
          aria-label={t('Choose a drill')}
        >
          <header className="mn-drill-picker-top">
            <div>
              <div className="mn-drill-picker-title">
                {t('All drills')}
                <HelpTip title={t('Drills & unlocks')} size={14}>
                  Each drill trains a specific skill — and most build several at once. New drills unlock as you study.
                </HelpTip>
              </div>
              <div className="mn-caption mn-drill-picker-sub">
                {totalDue > 0 ? `${totalDue} due` : 'Pick a drill'}
                <span className="mn-drill-picker-dot">·</span>
                up to {sessionLen} cards
              </div>
            </div>
            <div className="mn-drill-picker-top-actions">
              <span className="mn-caption mn-drill-picker-esc" aria-hidden="true">
                <Kbd>Esc</Kbd>
              </span>
              <button type="button" onClick={onClose} className="mn-pill" style={{ background: 'var(--mn-surface-2)', height: 32 }}>
                {t('Done')}
              </button>
            </div>
          </header>

          <div className="mn-drill-picker-body">
            <aside className="mn-drill-picker-rail" aria-label={t('Skills')}>
              <div className="mn-drill-picker-rail-label">{t('Start')}</div>
              <button
                type="button"
                className="mn-drill-picker-rail-item is-action"
                onClick={() => onPick('study', null)}
              >
                <span className="mn-drill-picker-rail-glyph" style={{ '--g': 'var(--mn-tint)' }}>◐</span>
                <span className="mn-drill-picker-rail-copy">
                  <span className="mn-drill-picker-rail-name">Smart Mix</span>
                  <span className="mn-caption">
                    {totalDue > 0 ? `${totalDue} due · all skills` : 'Adaptive blend'}
                  </span>
                </span>
              </button>
              {weak > 0 && (
                <button
                  type="button"
                  className="mn-drill-picker-rail-item is-action"
                  onClick={() => onPick('weak')}
                >
                  <span className="mn-drill-picker-rail-glyph" style={{ '--g': 'var(--mn-danger)' }}>!</span>
                  <span className="mn-drill-picker-rail-copy">
                    <span className="mn-drill-picker-rail-name">{t('Weak meanings')}</span>
                    <span className="mn-caption">{weak} need work</span>
                  </span>
                </button>
              )}
              <button
                type="button"
                className="mn-drill-picker-rail-item is-action"
                onClick={() => { onClose?.(); window.dispatchEvent(new CustomEvent('hanzi-open-mock-exam')); }}
              >
                <span className="mn-drill-picker-rail-glyph mn-hanzi" style={{ '--g': 'var(--mn-tint)' }}>考</span>
                <span className="mn-drill-picker-rail-copy">
                  <span className="mn-drill-picker-rail-name">
                    {t('Mock exam')}
                    <span className="mn-drill-picker-timed">{t('Timed')}</span>
                  </span>
                  <span className="mn-caption">{t('Full HSK sitting')}</span>
                </span>
              </button>

              <button
                type="button"
                className={`mn-drill-picker-rail-item${favOpen ? ' is-active' : ''}`}
                style={favOpen ? { '--rail-accent': 'var(--mn-gold)' } : undefined}
                onClick={() => setSelected(FAVOURITES)}
                aria-current={favOpen ? 'true' : undefined}
              >
                <span className="mn-drill-picker-rail-glyph" style={{ '--g': 'var(--mn-gold)' }}>
                  <FavouriteGlyph />
                </span>
                <span className="mn-drill-picker-rail-copy">
                  <span className="mn-drill-picker-rail-name">{t('Favourites')}</span>
                  <span className="mn-caption">
                    {pinnedDrills.length
                      ? t('{n} pinned', { n: pinnedDrills.length })
                      : t('Pin drills to keep them here')}
                  </span>
                </span>
              </button>

              <div className="mn-drill-picker-rail-label" style={{ marginTop: 10 }}>{t('By skill')}</div>
              {orderedSkills.map(s => {
                const d = due[s.key] || 0;
                const unlocked = unlockedDrillCountForSkill(s.key, itemsStudied);
                const live = liveDrillCountForSkill(s.key);
                const active = skill?.key === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    className={`mn-drill-picker-rail-item${active ? ' is-active' : ''}`}
                    style={active ? { '--rail-accent': s.color } : undefined}
                    onClick={() => setSelected(s.key)}
                    aria-current={active ? 'true' : undefined}
                  >
                    <span className="mn-drill-picker-rail-glyph mn-hanzi" style={{ '--g': s.color }}>
                      {s.glyph}
                    </span>
                    <span className="mn-drill-picker-rail-copy">
                      <span className="mn-drill-picker-rail-name">
                        {s.label}
                        {d > 0 && <span className="mn-drill-picker-due" style={{ background: s.color }}>{d}</span>}
                      </span>
                      <span className="mn-caption">{unlocked}/{live} unlocked</span>
                    </span>
                  </button>
                );
              })}
            </aside>

            <main
              className="mn-drill-picker-main"
              style={skill ? { '--mn-picker-accent': skill.color } : undefined}
            >
              {favOpen && (
                <>
                  <div className="mn-drill-picker-main-head">
                    <div className="mn-drill-picker-skill-mark" aria-hidden="true" style={{ color: 'var(--mn-gold)' }}>
                      <FavouriteGlyph />
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 600 }}>{t('Favourites')}</div>
                      <div className="mn-caption" style={{ marginTop: 1 }}>
                        {t('Your pinned drills, in the order you pinned them')}
                      </div>
                    </div>
                  </div>
                  <div className="mn-drill-picker-grid-wrap">
                    {pinnedDrills.length
                      ? <SkillDrillGrid drills={pinnedDrills} {...shared} dense />
                      : favEmpty}
                  </div>
                </>
              )}
              {skill && (
                <>
                  <div className="mn-drill-picker-main-head">
                    <div className="mn-drill-picker-skill-mark mn-hanzi" aria-hidden="true">
                      {skill.glyph}
                    </div>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 600, color: skill.color }}>{skill.label}</div>
                      <div className="mn-caption" style={{ marginTop: 1 }}>{skillSub(skill)}</div>
                    </div>
                    {liveModesForSkill(skill.key, itemsStudied).length > 1 && (
                      <button
                        type="button"
                        className="mn-pill mn-drill-picker-mix"
                        style={{
                          background: `color-mix(in oklab, ${skill.color} 14%, transparent)`,
                          color: skill.color,
                        }}
                        onClick={() => onPick('study', skill.key)}
                      >
                        {t('Mixed')}
                      </button>
                    )}
                  </div>

                  <div className="mn-drill-picker-grid-wrap">
                    <SkillDrillGrid skill={skill} {...shared} dense />
                  </div>
                </>
              )}
            </main>
          </div>
        </div>
      </div>,
      portalRoot,
    );
  }

  // ── Mobile bottom sheet ────────────────────────────────────────────────────
  return createPortal(
    <div
      className="mn-drill-picker-overlay"
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        zIndex: 20,
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="mn-card-lg mn-sheet"
        role="dialog"
        aria-label={t('Choose a drill')}
        style={{
          maxWidth: 560,
          margin: '0 auto',
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          animation: 'mn-fade-up 280ms cubic-bezier(.2,.7,.2,1)',
          boxShadow: 'var(--mn-shadow-2)',
        }}
      >
        <div className="mn-sheet-chrome">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <div style={{
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div className="mn-title-1" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                {t('All drills')}
                <HelpTip title={t('Drills & unlocks')} size={16}>
                  Each drill trains a specific skill — and most build several at once. New drills unlock as you study.
                </HelpTip>
              </div>
              <div className="mn-caption" style={{ marginTop: 2 }}>
                {totalDue > 0 ? `${totalDue} due across all skills` : 'Pick what to practise'}
              </div>
            </div>
            <button type="button" onClick={onClose} className="mn-sheet-close mn-pressable" aria-label={t('Close')}>✕</button>
          </div>
        </div>

        <div className="mn-sheet-body">
        <button
          type="button"
          className="mn-row mn-row-tap mn-pressable"
          style={{
            width: '100%', marginTop: 2, borderRadius: 16,
            background: 'var(--mn-selection-bg)',
            borderColor: 'var(--mn-selection-border)',
            boxShadow: 'none',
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
              {t('Mock exam')}
              <span style={{
                fontSize: 11, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase',
                color: 'var(--mn-tint)', background: 'color-mix(in oklab, var(--mn-tint) 15%, transparent)',
                padding: '2px 7px', borderRadius: 999,
              }}>{t('Timed')}</span>
            </div>
            <div className="mn-caption" style={{ marginTop: 2 }}>{t('A full HSK sitting — sections, a clock, one shot each')}</div>
          </div>
          <Chevron />
        </button>

        <div className="mn-section-head" style={{ padding: '16px 4px 0' }}>{t('Adaptive')}</div>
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
              title={t('Weak meanings')}
              sub={`${weak} ${weak === 1 ? 'meaning needs' : 'meanings need'} work`}
              onClick={() => onPick('weak')}
            />
          )}
        </div>

        <div className="mn-section-head" style={{ padding: '20px 4px 0' }}>{t('By skill')}</div>
        <div className="mn-list">
          {orderedSkills.map(s => (
            <SkillGroup
              key={s.key}
              skill={s}
              sub={skillSub(s)}
              badge={due[s.key] > 0 ? due[s.key] : null}
              open={activeKey === s.key}
              onToggle={() => toggle(s.key)}
              {...shared}
            />
          ))}
        </div>

        <div className="mn-caption" style={{ textAlign: 'center', marginTop: 18 }}>
          Drills run up to {sessionLen} cards · change in Settings
        </div>
        </div>
      </div>
    </div>,
    portalRoot,
  );
}

/** Grid of drills for one skill (locked + unlocked). Shared by desktop pane + mobile accordion. */
// `drills` overrides the skill's own list (the Favourites tab); each tile then
// takes the colour of its drill's primary skill.
function SkillDrillGrid({
  skill = null, drills: drillsOverride = null, onPick, itemsStudied, studiedSet, srsMap, hskLevels,
  highlightDrill, beltWins, dense = false, pinnedIds = [], onTogglePin = null, pinFirst = false,
}) {
  const colorOf = (d) => skill?.color || SKILLS.find((s) => s.key === d.skills?.[0])?.color;
  const drills = (drillsOverride || drillsForSkill(skill.key)).slice().sort((a, b) => {
    if (!pinFirst) return 0;
    const ap = pinnedIds.includes(a.id) ? 0 : 1;
    const bp = pinnedIds.includes(b.id) ? 0 : 1;
    return ap - bp;
  });
  return (
    <div className={`mn-drill-grid${dense ? ' mn-drill-picker-grid' : ''}`}>
      {drills.map(d => {
        const state = drillPickerState(d, itemsStudied, studiedSet, srsMap, hskLevels);
        const need = drillFocusAt(d);
        const locked = state === 'locked';
        const prereqBlocked = locked && itemsStudied >= need
          && !isDrillContentReady(d, studiedSet, srsMap, hskLevels);
        const lockHint = !locked
          ? null
          : prereqBlocked
            ? drillReadyHint(d)
            : `Unlocks at ${need} meanings studied`;
        return (
          <DrillTile
            key={d.id}
            drill={d}
            color={colorOf(d)}
            wins={beltWins[d.mode || d.id] || 0}
            locked={locked}
            lockHint={lockHint}
            highlight={d.id === highlightDrill}
            isNew={!locked && isDrillNew(d.id)}
            pinned={pinnedIds.includes(d.id)}
            onTogglePin={onTogglePin}
            onClick={() => onPick(
              d.launch === 'bloom' ? 'bloom'
                : d.launch === 'tones' ? 'tones'
                  : d.launch === 'notebook' ? 'notebook'
                    : 'drill',
              d.id,
            )}
          />
        );
      })}
    </div>
  );
}

function SkillGroup({
  skill, sub, badge, open, onToggle, onPick, itemsStudied, studiedSet = null,
  srsMap = null, hskLevels = [1, 2, 3], highlightDrill = null, beltWins = {},
  pinnedIds = [], onTogglePin = null,
}) {
  const mixable = liveModesForSkill(skill.key, itemsStudied).length > 1;

  return (
    <div>
      <button
        type="button"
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
          <div style={{ marginTop: 4 }}>
            <SkillDrillGrid
              skill={skill}
              onPick={onPick}
              itemsStudied={itemsStudied}
              studiedSet={studiedSet}
              srsMap={srsMap}
              hskLevels={hskLevels}
              highlightDrill={highlightDrill}
              beltWins={beltWins}
              pinnedIds={pinnedIds}
              onTogglePin={onTogglePin}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function DrillRow({ glyph, color, title, sub, also = null, state = 'unlocked', lockCount = null, highlight = false, isNew = false, onClick }) {
  const { t } = useUiLanguage();
  const disabled = state !== 'unlocked';
  const ref = useRef(null);
  useEffect(() => {
    if (highlight && ref.current) {
      ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [highlight]);
  return (
    <button
      ref={ref}
      type="button"
      className={disabled ? 'mn-row' : 'mn-row mn-row-tap mn-pressable'}
      style={{
        width: '100%', opacity: disabled ? 0.55 : 1, cursor: disabled ? 'default' : 'pointer',
        ...(highlight ? {
          background: 'var(--mn-selection-bg)',
          borderColor: 'var(--mn-selection-border)',
          boxShadow: 'none',
          borderRadius: 12,
        } : null),
      }}
      onClick={onClick}
      disabled={disabled}
    >
      <div
        className="mn-hanzi"
        style={{
          width: 28, height: 28, borderRadius: 8, flexShrink: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: `color-mix(in oklab, ${color} 16%, transparent)`,
          color, fontSize: 15, fontWeight: 500,
        }}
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
          fontSize: 12, fontWeight: 700, letterSpacing: '0.04em',
          textTransform: 'uppercase', color: 'var(--mn-text-3)',
          background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
          padding: '2px 8px', borderRadius: 999,
        }}>{t('Soon')}</span>
      ) : state === 'locked' ? (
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

/** One whole-session launcher in Today's inline catalogue (Smart Mix, Weak words, Mock exam). */
function StartTile({ glyph, color, hanzi = false, title, sub, onClick }) {
  return (
    <button type="button" className="mn-catalogue-tile mn-pressable" onClick={onClick}>
      <span
        className={hanzi ? 'mn-hanzi mn-catalogue-tile-glyph' : 'mn-catalogue-tile-glyph'}
        style={{ '--mn-tile': color }}
        aria-hidden="true"
      >{glyph}</span>
      <span className="mn-catalogue-tile-text">
        <span className="mn-catalogue-tile-title">{title}</span>
        <span className="mn-catalogue-tile-sub">{sub}</span>
      </span>
      <Chevron />
    </button>
  );
}

function Row({ glyph, color, hanzi, title, sub, badge = null, onClick }) {
  return (
    <button type="button" className="mn-row mn-row-tap mn-pressable" style={{ width: '100%' }} onClick={onClick}>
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
            fontSize: 11, fontWeight: 700, lineHeight: 1,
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
