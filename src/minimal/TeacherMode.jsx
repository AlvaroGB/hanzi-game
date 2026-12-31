import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { updateDoc, doc } from 'firebase/firestore';
import { db, getTeacherClasses } from '../firebase';
import { postApi } from '../services/apiClient.js';
import {
  computeStudentStats,
  computeHskReadiness,
  computeSkillRadarData,
  computeReceptiveVsProductive,
  getOverdueWords,
  computeHskCoverageBreakdown,
  getBestWords,
  getWorstWords,
  getConfusablePairs,
  getHardestWords,
  getWeakestClassSkills,
  getCoverageGaps,
  getClassConfusedPairs,
} from '../utils/teacherAnalytics.js';
import { getSkillLabel, formatRelativeLastActive } from '../utils/i18n.js';
import { glossForLang } from '../utils/glossLang.js';
import { useViewport } from './useViewport.js';

// The six SRS skills, in radar order. `reading` is the util's key for the
// recognition skill — labelled via getSkillLabel so copy stays consistent.
const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];
const SKILL_VAR = {
  recall: 'var(--mn-skill-recall)',
  reading: 'var(--mn-skill-reading)',
  listening: 'var(--mn-skill-listening)',
  production: 'var(--mn-skill-production)',
  phonetics: 'var(--mn-skill-phonetics)',
  writing: 'var(--mn-skill-writing)',
};

const GENERIC_ERROR = 'Something went wrong. Please try again.';

// Curriculum-lock options. `level: null` === "All levels", mirroring the classic
// dashboard's convention (class doc `hskLevel == null` means all three levels).
const LEVEL_OPTIONS = [
  { level: 1, label: 'HSK 1' },
  { level: 2, label: 'HSK 2' },
  { level: 3, label: 'HSK 3' },
  { level: null, label: 'All levels' },
];

export default function TeacherMode({ user, onClose }) {
  const { isDesktop } = useViewport();

  const [classes, setClasses] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const [students, setStudents] = useState([]);
  const [rosterLoading, setRosterLoading] = useState(false);

  const [className, setClassName] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);

  const [copied, setCopied] = useState(false);
  const [savedLevel, setSavedLevel] = useState(false);
  const [savingLevel, setSavingLevel] = useState(false);

  // Which class sub-view is showing, and which student (if any) is drilled into.
  const [tab, setTab] = useState('roster'); // 'roster' | 'insights'
  const [drilldownUid, setDrilldownUid] = useState(null);

  const activeClass = classes[activeIdx] || null;
  const drilldownStudent = drilldownUid
    ? students.find(s => s.uid === drilldownUid) || null
    : null;

  // ── Load the admin's classes (query by ownerId, same as classic) ──────────
  // `reloadKey` lets the "Try again" button re-run the load effect.
  const [reloadKey, setReloadKey] = useState(0);
  const loadClasses = useCallback(() => setReloadKey(k => k + 1), []);

  useEffect(() => {
    if (!user?.uid) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setLoadError(false);
    getTeacherClasses(user.uid)
      .then(list => {
        if (cancelled) return;
        list.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
        setClasses(list);
        setActiveIdx(0);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(true);
        setClasses([]);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.uid, reloadKey]);

  // Switching class resets the sub-view: close any drilldown and return to the
  // roster tab. Done in the handler (not an effect) so it's a clean event-driven
  // reset rather than a render-cascading setState-in-effect.
  const switchClass = useCallback((idx) => {
    setActiveIdx(idx);
    setDrilldownUid(null);
    setTab('roster');
  }, []);

  // ── Load the active class's roster ────────────────────────────────────────
  useEffect(() => {
    if (!activeClass?.id) { setStudents([]); return; }
    let cancelled = false;
    setRosterLoading(true);
    postApi('/api/classes/students', { classId: activeClass.id })
      .then(res => {
        if (cancelled) return;
        const list = (res.students || [])
          .filter(Boolean)
          .map(s => ({ ...s, ...computeStudentStats(s.srsData) }));
        setStudents(list);
      })
      .catch(() => { if (!cancelled) setStudents([]); })
      .finally(() => { if (!cancelled) setRosterLoading(false); });
    return () => { cancelled = true; };
  }, [activeClass?.id]);

  // ── Create a class ────────────────────────────────────────────────────────
  const handleCreate = async () => {
    const name = className.trim();
    if (!name || creating) return;
    setCreating(true);
    setCreateError(false);
    try {
      // New classes default to "All levels" (null); the teacher can restrict
      // afterward via the Study level selector.
      const res = await postApi('/api/classes/create', { name });
      const created = {
        id: res.classId,
        ownerId: user?.uid,
        organizationId: res.organizationId || null,
        name: res.className || name,
        joinCode: res.joinCode,
        hskLevel: res.hskLevel ?? null,
        createdAt: Date.now(),
      };
      setClasses(prev => {
        const next = [...prev, created];
        setActiveIdx(next.length - 1);
        return next;
      });
      setClassName('');
    } catch {
      setCreateError(true);
    }
    setCreating(false);
  };

  // ── Copy join code ────────────────────────────────────────────────────────
  const handleCopy = () => {
    if (!activeClass?.joinCode) return;
    const done = () => { setCopied(true); setTimeout(() => setCopied(false), 2000); };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(activeClass.joinCode).then(done).catch(done);
    } else {
      done();
    }
  };

  // ── Curriculum lock (persists to the class doc; field name: hskLevel) ──────
  const handleSetLevel = async (level) => {
    if (!activeClass?.id || savingLevel) return;
    if ((activeClass.hskLevel ?? null) === level) return;
    setSavingLevel(true);
    setSavedLevel(false);
    try {
      await updateDoc(doc(db, 'classes', activeClass.id), { hskLevel: level });
      setClasses(prev => prev.map((c, i) => (i === activeIdx ? { ...c, hskLevel: level } : c)));
      setSavedLevel(true);
      setTimeout(() => setSavedLevel(false), 2000);
    } catch {
      // leave UI on previous level; brief, non-blocking
    }
    setSavingLevel(false);
  };

  // ── Layout shell — full-screen overlay, mn tokens throughout ──────────────
  return (
    <div
      className="mn-root"
      data-theme={undefined}
      style={{
        position: 'fixed', inset: 0, zIndex: 40,
        background: 'var(--mn-bg)',
        display: 'flex', flexDirection: 'column',
        animation: 'mn-fade-up 240ms cubic-bezier(.2,.7,.2,1)',
      }}
    >
      {/* Header bar */}
      <div style={{
        flexShrink: 0,
        display: 'flex', alignItems: 'center', gap: 12,
        padding: isDesktop
          ? '20px 40px'
          : `calc(env(safe-area-inset-top, 0px) + 14px) 18px 14px`,
        borderBottom: '0.5px solid var(--mn-divider)',
        background: 'color-mix(in oklab, var(--mn-surface) 92%, var(--mn-bg))',
      }}>
        <button
          onClick={onClose}
          aria-label="Back to settings"
          className="mn-pill"
          style={{ background: 'var(--mn-surface-2)', height: 32, paddingLeft: 8 }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Back
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mn-title-3">Teacher mode</div>
        </div>
      </div>

      {/* Scrollable body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <div style={{
          maxWidth: 880, margin: '0 auto',
          padding: isDesktop ? '32px 40px 64px' : '20px 18px 64px',
        }}>
          {loading ? (
            <Centered>
              <div className="mn-caption">Loading…</div>
            </Centered>
          ) : loadError ? (
            <Centered>
              <div className="mn-callout" style={{ marginBottom: 8 }}>{GENERIC_ERROR}</div>
              <button onClick={loadClasses} className="mn-pill" style={{ background: 'var(--mn-surface-2)' }}>
                Try again
              </button>
            </Centered>
          ) : classes.length === 0 ? (
            <EmptyState
              value={className}
              onChange={setClassName}
              onCreate={handleCreate}
              creating={creating}
              error={createError}
            />
          ) : (
            <ClassView
              classes={classes}
              activeIdx={activeIdx}
              onSwitch={switchClass}
              activeClass={activeClass}
              students={students}
              rosterLoading={rosterLoading}
              copied={copied}
              onCopy={handleCopy}
              onSetLevel={handleSetLevel}
              savingLevel={savingLevel}
              savedLevel={savedLevel}
              isDesktop={isDesktop}
              tab={tab}
              onTab={setTab}
              onOpenStudent={setDrilldownUid}
            />
          )}
        </div>
      </div>

      {/* Student drilldown — nested overlay above the roster */}
      {drilldownStudent && (
        <StudentDrilldown
          student={drilldownStudent}
          isDesktop={isDesktop}
          onClose={() => setDrilldownUid(null)}
        />
      )}
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────────
function EmptyState({ value, onChange, onCreate, creating, error }) {
  return (
    <div style={{ maxWidth: 440, margin: '0 auto', paddingTop: 32, textAlign: 'center' }}>
      <div className="mn-title-2" style={{ marginBottom: 8 }}>No classes yet</div>
      <div className="mn-body" style={{ color: 'var(--mn-text-2)', marginBottom: 24, lineHeight: 1.5 }}>
        Create a class to get a join code and start tracking your students.
      </div>
      <div className="mn-card" style={{ padding: 16, textAlign: 'left' }}>
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') onCreate(); }}
          placeholder="Class name (e.g. Period 3 Chinese)"
          aria-label="Class name"
          style={{
            width: '100%', height: 44, padding: '0 14px',
            fontSize: 16, borderRadius: 10,
            background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
            marginBottom: 12,
          }}
        />
        <button
          onClick={onCreate}
          disabled={creating || !value.trim()}
          className="mn-cta"
          style={{ opacity: creating || !value.trim() ? 0.55 : 1 }}
        >
          {creating ? 'Creating…' : 'Create class'}
        </button>
        {error && (
          <div className="mn-caption" style={{ color: 'var(--mn-danger)', textAlign: 'center', marginTop: 10 }}>
            {GENERIC_ERROR}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Class view ───────────────────────────────────────────────────────────────
function ClassView({
  classes, activeIdx, onSwitch, activeClass, students, rosterLoading,
  copied, onCopy, onSetLevel, savingLevel, savedLevel, isDesktop,
  tab, onTab, onOpenStudent,
}) {
  return (
    <>
      {/* Class switcher — only when more than one */}
      {classes.length > 1 && (
        <div style={{ marginBottom: 20 }}>
          <div className="mn-section-head" style={{ padding: '0 4px' }}>Class</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {classes.map((c, i) => {
              const on = i === activeIdx;
              return (
                <button
                  key={c.id}
                  onClick={() => onSwitch(i)}
                  aria-pressed={on}
                  className="mn-pill"
                  style={{
                    height: isDesktop ? 34 : 40,
                    maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'inline-block',
                    lineHeight: isDesktop ? '34px' : '40px',
                    ...(on
                      ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
                      : { background: 'var(--mn-surface-2)' }),
                  }}
                >
                  {c.name || `Class ${i + 1}`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Join code */}
      <div className="mn-card" style={{ padding: isDesktop ? 24 : 18, marginBottom: 20 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 10 }}>Join code</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <span className="mn-mono" style={{
            fontSize: 'clamp(28px, 7vw, 40px)', fontWeight: 600,
            letterSpacing: '0.18em', lineHeight: 1,
          }}>
            {activeClass.joinCode}
          </span>
          <button
            onClick={onCopy}
            className="mn-pill"
            aria-live="polite"
            style={{
              height: isDesktop ? 36 : 44, paddingLeft: 14, paddingRight: 16, fontWeight: 600,
              ...(copied
                ? { background: 'color-mix(in oklab, var(--mn-success) 16%, transparent)', color: 'var(--mn-success)' }
                : { background: 'color-mix(in oklab, var(--mn-tint) 12%, transparent)', color: 'var(--mn-tint)' }),
            }}
          >
            {copied ? (
              <>
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M2.5 7.5l3 3 6-7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Code copied
              </>
            ) : 'Copy code'}
          </button>
        </div>
        <div className="mn-caption" style={{ marginTop: 12, lineHeight: 1.5, maxWidth: 480 }}>
          Share this code with your students so they can join the class.
        </div>
      </div>

      {/* Study level (curriculum lock) */}
      <div style={{ marginBottom: 20 }}>
        <div className="mn-section-head" style={{ padding: '0 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
          Study level
          <span aria-live="polite">
            {savedLevel && (
              <span className="mn-caption" style={{ color: 'var(--mn-success)' }}>Saved</span>
            )}
          </span>
        </div>
        <div className="mn-card" style={{ padding: 16 }}>
          {/* iOS-style segmented control: one track, raised active segment. */}
          <div
            role="group"
            aria-label="Study level"
            style={{
              display: 'flex', gap: 2, marginBottom: 12, padding: 3,
              borderRadius: 11,
              background: 'color-mix(in oklab, var(--mn-text) 7%, transparent)',
            }}
          >
            {LEVEL_OPTIONS.map(opt => {
              const on = (activeClass.hskLevel ?? null) === opt.level;
              return (
                <button
                  key={opt.label}
                  onClick={() => onSetLevel(opt.level)}
                  disabled={savingLevel}
                  aria-pressed={on}
                  style={{
                    flex: 1, height: isDesktop ? 34 : 40,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: 8, padding: '0 4px', whiteSpace: 'nowrap',
                    fontSize: 13, fontWeight: on ? 600 : 500,
                    color: on ? 'var(--mn-tint)' : 'var(--mn-text-2)',
                    background: on ? 'var(--mn-selection-bg)' : 'transparent',
                    border: `1px solid ${on ? 'var(--mn-selection-border)' : 'transparent'}`,
                    boxShadow: 'none',
                    transition: 'color 150ms ease, background 150ms ease, border-color 150ms ease',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <div className="mn-caption" style={{ lineHeight: 1.5 }}>
            Limit this class to one HSK level, or let students study all three.
          </div>
        </div>
      </div>

      {/* Roster / Class insights tabs */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 8,
        marginBottom: 12, padding: '0 4px', flexWrap: 'wrap',
      }}>
        <div role="tablist" aria-label="Class data" style={{ display: 'flex', gap: 6 }}>
          {[
            { key: 'roster', label: 'Students' },
            { key: 'insights', label: 'Class insights' },
          ].map(t => {
            const on = tab === t.key;
            return (
              <button
                key={t.key}
                role="tab"
                aria-selected={on}
                onClick={() => onTab(t.key)}
                className="mn-pill"
                style={{
                  height: isDesktop ? 34 : 40, padding: '0 14px',
                  fontSize: 13, fontWeight: on ? 600 : 500,
                  ...(on
                    ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
                    : { background: 'var(--mn-surface-2)' }),
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        {tab === 'roster' && students.length > 0 && (
          <span className="mn-caption" style={{ marginLeft: 'auto' }}>{students.length} enrolled</span>
        )}
      </div>

      {rosterLoading ? (
        <div className="mn-card" style={{ padding: 28, textAlign: 'center' }}>
          <div className="mn-caption">Loading…</div>
        </div>
      ) : students.length === 0 ? (
        <div className="mn-card" style={{ padding: '32px 24px', textAlign: 'center' }}>
          <div className="mn-title-3" style={{ marginBottom: 6 }}>No students yet</div>
          <div className="mn-caption" style={{ lineHeight: 1.5, maxWidth: 360, margin: '0 auto' }}>
            Share the join code above and students will appear here once they join.
          </div>
        </div>
      ) : tab === 'insights' ? (
        <ClassInsights students={students} level={activeClass.hskLevel} />
      ) : isDesktop ? (
        <RosterTable students={students} level={activeClass.hskLevel} onOpenStudent={onOpenStudent} />
      ) : (
        <RosterCards students={students} level={activeClass.hskLevel} onOpenStudent={onOpenStudent} />
      )}
    </>
  );
}

// ── Roster: desktop table ────────────────────────────────────────────────────
function RosterTable({ students, level, onOpenStudent }) {
  return (
    <div className="mn-card" style={{ padding: '6px 4px', overflow: 'hidden' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
        <thead>
          <tr>
            {['Name', 'HSK level', 'Needs work', 'Last active', ''].map((h, i) => (
              <th key={h || `sp${i}`} style={{
                textAlign: 'left', padding: '10px 16px',
                fontSize: 12, fontWeight: 600, color: 'var(--mn-text-3)',
                whiteSpace: 'nowrap',
              }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {students.map((s) => {
            const readiness = computeHskReadiness(s.srsData, level || 1);
            return (
              <tr
                key={s.uid}
                onClick={() => onOpenStudent(s.uid)}
                tabIndex={0}
                role="button"
                aria-label={`View ${s.displayName}'s details`}
                onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenStudent(s.uid); } }}
                className="mn-row-tap"
                style={{ borderTop: '0.5px solid var(--mn-divider)', cursor: 'pointer' }}
              >
                <td style={{ padding: '12px 16px' }}>
                  <div style={{ fontWeight: 500 }}>{s.displayName}</div>
                  {s.email && (
                    <div className="mn-caption" style={{ marginTop: 2 }}>{s.email}</div>
                  )}
                </td>
                <td style={{ padding: '12px 16px', minWidth: 200 }}>
                  <ReadinessBar readiness={readiness} />
                </td>
                <td style={{ padding: '12px 16px' }}>
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--mn-text-2)' }}>
                    {getSkillLabel(s.weakestSkill)}
                  </span>
                </td>
                <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', color: 'var(--mn-text-2)', fontSize: 13 }}>
                  {s.lastActive ? formatRelativeLastActive(s.lastActive) : 'Never'}
                </td>
                <td style={{ padding: '12px 16px', width: 24, textAlign: 'right' }}>
                  <Chevron />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// Right-pointing chevron used as the "drill in" affordance on roster rows.
function Chevron() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ color: 'var(--mn-text-3)', flexShrink: 0 }}>
      <path d="M6 3l5 5-5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Roster: mobile stacked cards ─────────────────────────────────────────────
function RosterCards({ students, level, onOpenStudent }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {students.map(s => {
        const readiness = computeHskReadiness(s.srsData, level || 1);
        return (
          <button
            key={s.uid}
            onClick={() => onOpenStudent(s.uid)}
            aria-label={`View ${s.displayName}'s details`}
            className="mn-card mn-row-tap"
            style={{ padding: 16, width: '100%', display: 'block', textAlign: 'left' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {s.displayName}
                </div>
                {s.email && (
                  <div className="mn-caption" style={{ marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {s.email}
                  </div>
                )}
              </div>
              <div className="mn-caption" style={{ flexShrink: 0, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}>
                {s.lastActive ? formatRelativeLastActive(s.lastActive) : 'Never'}
                <Chevron />
              </div>
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="mn-caption" style={{ marginBottom: 6 }}>
                HSK level {level ? `· HSK ${level}` : ''}
              </div>
              <ReadinessBar readiness={readiness} />
            </div>
            <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
              <span className="mn-caption">Needs work</span>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--mn-text-2)' }}>
                {getSkillLabel(s.weakestSkill)}
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// STUDENT DRILLDOWN — nested full-screen overlay (portaled to .mn-root)
// ═══════════════════════════════════════════════════════════════════════════

function StudentDrilldown({ student, isDesktop, onClose }) {
  const srsData = useMemo(() => student.srsData || {}, [student.srsData]);
  const radar = useMemo(() => computeSkillRadarData(srsData), [srsData]);
  const balance = useMemo(() => computeReceptiveVsProductive(radar), [radar]);
  const overdue = useMemo(() => getOverdueWords(srsData, 8), [srsData]);
  const breakdown = useMemo(() => computeHskCoverageBreakdown(srsData), [srsData]);
  const bestWords = useMemo(() => getBestWords(srsData, 6), [srsData]);
  const worstWords = useMemo(() => getWorstWords(srsData, 6), [srsData]);
  const confusables = useMemo(() => getConfusablePairs(srsData, 8), [srsData]);

  // Best & worst skill (only among those that have been practised).
  const tested = SKILLS.filter(s => radar[s] > 0);
  const bestSkill = tested.length ? tested.reduce((a, b) => (radar[a] >= radar[b] ? a : b)) : null;
  const worstSkill = tested.length ? tested.reduce((a, b) => (radar[a] <= radar[b] ? a : b)) : null;

  // Esc closes the drilldown.
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;

  const body = (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 50,
        background: 'var(--mn-bg)',
        display: 'flex', flexDirection: 'column',
        animation: 'mn-fade-up 240ms cubic-bezier(.2,.7,.2,1)',
      }}
    >
      {/* Header */}
      <div style={{
        flexShrink: 0, display: 'flex', alignItems: 'center', gap: 12,
        padding: isDesktop ? '20px 40px' : `calc(env(safe-area-inset-top, 0px) + 14px) 18px 14px`,
        borderBottom: '0.5px solid var(--mn-divider)',
        background: 'color-mix(in oklab, var(--mn-surface) 92%, var(--mn-bg))',
      }}>
        <button
          onClick={onClose}
          aria-label="Back to roster"
          className="mn-pill"
          style={{ background: 'var(--mn-surface-2)', height: 32, paddingLeft: 8 }}
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M10 3L5 8l5 5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Roster
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mn-title-3" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {student.displayName}
          </div>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch' }}>
        <div style={{
          maxWidth: 880, margin: '0 auto',
          padding: isDesktop ? '28px 40px 64px' : '18px 18px 64px',
        }}>
          {/* Meta line. The email sits on its own row so a long address can wrap
              or ellipsis without orphaning the "·" separators that join the
              activity + overdue figures below it. */}
          <div className="mn-caption" style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 18 }}>
            {student.email && (
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>
                {student.email}
              </span>
            )}
            <span>
              {student.lastActive ? formatRelativeLastActive(student.lastActive) : 'Never active'}
              {overdue.length > 0 && (
                <>
                  <span style={{ color: 'var(--mn-text-3)' }}>{'  ·  '}</span>
                  <span style={{ color: 'var(--mn-warn)' }}>{overdue.length} overdue</span>
                </>
              )}
            </span>
          </div>

          {/* Radar + best/worst skill */}
          <div style={{
            display: 'grid', gap: 14,
            gridTemplateColumns: isDesktop ? '220px 1fr' : '1fr',
            marginBottom: 16, alignItems: 'stretch',
          }}>
            <div className="mn-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div className="mn-eyebrow" style={{ alignSelf: 'flex-start', marginBottom: 8 }}>Skill profile</div>
              <SkillRadar radar={radar} />
            </div>
            <div className="mn-card" style={{ padding: 18 }}>
              <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Receptive vs productive</div>
              <BalanceBar label="Receptive" sub="recall · recognition · listening" value={balance.receptive} skill="reading" />
              <div style={{ height: 12 }} />
              <BalanceBar label="Productive" sub="production · phonetics · writing" value={balance.productive} skill="production" />

              <div style={{ display: 'flex', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
                {bestSkill && (
                  <SkillTag label="Best" skill={bestSkill} score={radar[bestSkill]} tone="success" />
                )}
                {worstSkill && worstSkill !== bestSkill && (
                  <SkillTag label="Needs work" skill={worstSkill} score={radar[worstSkill]} tone="warn" />
                )}
                {!bestSkill && (
                  <span className="mn-caption">No practice data yet.</span>
                )}
              </div>
            </div>
          </div>

          {/* HSK coverage breakdown */}
          <div className="mn-card" style={{ padding: 18, marginBottom: 16 }}>
            <div className="mn-eyebrow" style={{ marginBottom: 12 }}>HSK coverage</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[1, 2, 3].map(lvl => {
                const d = breakdown[lvl];
                if (!d || d.total === 0) return null;
                return (
                  <div key={lvl} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span className="mn-pill" style={{ minWidth: 56, justifyContent: 'center', background: 'var(--mn-surface-2)' }}>
                      HSK {lvl}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <ReadinessBar readiness={d} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Strongest / weakest words */}
          <div style={{
            display: 'grid', gap: 14,
            gridTemplateColumns: isDesktop ? '1fr 1fr' : '1fr',
            marginBottom: 16,
          }}>
            <div className="mn-card" style={{ padding: 18 }}>
              <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Strongest meanings</div>
              <WordChips words={bestWords} accent="var(--mn-success)" />
            </div>
            <div className="mn-card" style={{ padding: 18 }}>
              <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Weakest meanings</div>
              <WordChips words={worstWords} accent="var(--mn-warn)" />
            </div>
          </div>

          {/* Overdue words */}
          <div className="mn-card" style={{ padding: 18, marginBottom: 16 }}>
            <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Most overdue</div>
            {overdue.length === 0 ? (
              <div className="mn-caption">No overdue meanings — reviews are on track.</div>
            ) : (
              <WordList
                words={overdue}
                right={w => (
                  <span className="mn-mono" style={{ fontSize: 12, color: w.daysOverdue > 7 ? 'var(--mn-danger)' : 'var(--mn-warn)' }}>
                    {w.daysOverdue}d
                  </span>
                )}
              />
            )}
          </div>

          {/* Confused pairs (renders graceful empty) */}
          <div className="mn-card" style={{ padding: 18 }}>
            <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Confused pairs</div>
            <ConfusedPairs pairs={confusables} getCount={p => p.count} />
          </div>
        </div>
      </div>
    </div>
  );

  return root ? createPortal(body, root) : body;
}

// ── Minimal skill radar (rebuilt SVG, token-coloured) ────────────────────────
const R_CENTER = 70;
const R_RADIUS = 52;
const R_MIN = R_RADIUS * 0.06;

function radarXY(i, r) {
  const angle = ((360 / 6) * i - 90) * Math.PI / 180;
  return { x: R_CENTER + r * Math.cos(angle), y: R_CENTER + r * Math.sin(angle) };
}

function radarPoly(pct) {
  return SKILLS.map((_, i) => {
    const { x, y } = radarXY(i, R_RADIUS * pct);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

function SkillRadar({ radar }) {
  const points = SKILLS.map((s, i) => radarXY(i, Math.max((radar[s] || 0) * R_RADIUS, R_MIN)));
  const dataPath = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  // Horizontal gutters so the longest side labels (e.g. "Pronounce") render in
  // full instead of clipping at the card edge. The geometry stays centred on
  // (R_CENTER, R_CENTER); only the viewBox is widened to expose the gutters.
  const PAD_X = 30;
  const PAD_Y = 8;
  return (
    <svg
      viewBox={`${-PAD_X} ${-PAD_Y} ${R_CENTER * 2 + PAD_X * 2} ${R_CENTER * 2 + PAD_Y * 2}`}
      width="100%"
      style={{ maxWidth: 240, display: 'block' }}
      role="img"
      aria-label="Skill profile radar"
    >
      {/* grid rings */}
      {[0.33, 0.66, 1].map(pct => (
        <polygon key={pct} points={radarPoly(pct)} fill="none"
          stroke="color-mix(in oklab, var(--mn-text) 12%, transparent)" strokeWidth={0.6} />
      ))}
      {/* axes */}
      {SKILLS.map((_, i) => {
        const p = radarXY(i, R_RADIUS);
        return <line key={i} x1={R_CENTER} y1={R_CENTER} x2={p.x} y2={p.y}
          stroke="color-mix(in oklab, var(--mn-text) 8%, transparent)" strokeWidth={0.6} />;
      })}
      {/* data polygon */}
      <polygon points={dataPath}
        fill="color-mix(in oklab, var(--mn-tint) 16%, transparent)"
        stroke="var(--mn-tint)" strokeWidth={1.4} strokeLinejoin="round" />
      {/* vertices */}
      {points.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={2.4} fill={SKILL_VAR[SKILLS[i]]} />
      ))}
      {/* labels */}
      {SKILLS.map((s, i) => {
        const lp = radarXY(i, R_RADIUS + 13);
        return (
          <text key={s} x={lp.x} y={lp.y} textAnchor="middle" dominantBaseline="central"
            fontSize={7.5} fontWeight="600" fill="var(--mn-text-2)"
            style={{ fontFamily: 'var(--mn-font-ui)' }}>
            {getSkillLabel(s)}
          </text>
        );
      })}
    </svg>
  );
}

function BalanceBar({ label, sub, value, skill }) {
  const pct = Math.round((value || 0) * 100);
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 5 }}>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{label}</span>
        <span className="mn-caption mn-mono">{pct}%</span>
      </div>
      <div className="mn-skillbar">
        <span style={{ width: `${Math.max(pct, 2)}%`, background: SKILL_VAR[skill] }} />
      </div>
      <div className="mn-caption" style={{ marginTop: 4, color: 'var(--mn-text-3)' }}>{sub}</div>
    </div>
  );
}

function SkillTag({ label, skill, score, tone }) {
  const color = tone === 'success' ? 'var(--mn-success)' : 'var(--mn-warn)';
  return (
    <span className="mn-pill" style={{
      height: 28, gap: 6,
      background: `color-mix(in oklab, ${color} 12%, transparent)`,
      color,
    }}>
      <span style={{ fontSize: 11, opacity: 0.85 }}>{label}</span>
      <span style={{ fontWeight: 600 }}>{getSkillLabel(skill)}</span>
      <span className="mn-mono" style={{ fontSize: 11, opacity: 0.85 }}>{Math.round((score || 0) * 100)}%</span>
    </span>
  );
}

// Compact hanzi/pinyin/gloss chips, used for best/worst words.
function WordChips({ words, accent }) {
  if (!words || words.length === 0) {
    return <div className="mn-caption">Not enough data yet.</div>;
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {words.map(w => (
        <span key={w.id} style={{
          display: 'inline-flex', alignItems: 'baseline', gap: 6,
          padding: '6px 10px', borderRadius: 10,
          background: 'var(--mn-surface-2)',
          border: `0.5px solid color-mix(in oklab, ${accent} 30%, transparent)`,
        }}>
          <span className="mn-hanzi" style={{ fontSize: 18 }}>{w.hanzi}</span>
          <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{w.pinyin}</span>
        </span>
      ))}
    </div>
  );
}

// Vertical word list (hanzi · pinyin · gloss) with a custom right slot.
function WordList({ words, right }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {words.map((w, i) => (
        <div key={w.id} style={{
          display: 'flex', alignItems: 'center', gap: 12,
          padding: '9px 0',
          borderTop: i === 0 ? 'none' : '0.5px solid var(--mn-divider)',
        }}>
          <span className="mn-hanzi" style={{ fontSize: 20, minWidth: 44 }}>{w.hanzi}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mn-caption" style={{ color: 'var(--mn-text-2)' }}>{w.pinyin}</div>
            <div className="mn-caption" style={{ color: 'var(--mn-text-3)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {glossForLang(w, 'en')}
            </div>
          </div>
          {right && <div style={{ flexShrink: 0 }}>{right(w)}</div>}
        </div>
      ))}
    </div>
  );
}

// Confused-pair chips. Renders a tidy empty state when there's no data —
// the minimal drills may never populate `confusedWith`, so this must look
// intentional when empty rather than crash or show NaN.
function ConfusedPairs({ pairs, getCount, sub }) {
  if (!pairs || pairs.length === 0) {
    return <div className="mn-caption">No confusion data yet.</div>;
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {pairs.map((p, i) => (
        <span key={i} style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '6px 12px', borderRadius: 10,
          background: 'var(--mn-surface-2)',
          border: '0.5px solid var(--mn-divider)',
        }}>
          <span className="mn-hanzi" style={{ fontSize: 18 }}>{p.wordA.hanzi}</span>
          <span style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>↔</span>
          <span className="mn-hanzi" style={{ fontSize: 18 }}>{p.wordB.hanzi}</span>
          <span className="mn-caption mn-mono" style={{ color: 'var(--mn-text-3)' }}>
            {sub ? sub(p) : `${getCount(p)}×`}
          </span>
        </span>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// CLASS INSIGHTS — class-wide gap analysis, computed from the fetched roster
// ═══════════════════════════════════════════════════════════════════════════

function ClassInsights({ students, level }) {
  const hardest = useMemo(() => getHardestWords(students, 12), [students]);
  const weakSkills = useMemo(() => getWeakestClassSkills(students), [students]);
  const gaps = useMemo(() => getCoverageGaps(students, level), [students, level]);
  const confused = useMemo(() => getClassConfusedPairs(students, 10), [students]);

  const maxSkill = Math.max(0.001, ...weakSkills.map(s => s.avgScore));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Weakest class-wide skills */}
      <div className="mn-card" style={{ padding: 18 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Weakest skills · class average</div>
        {weakSkills.every(s => s.avgScore === 0) ? (
          <div className="mn-caption">Not enough practice data yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {weakSkills.map(s => (
              <div key={s.skill} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 13, fontWeight: 500, minWidth: 92, color: 'var(--mn-text-2)' }}>
                  {getSkillLabel(s.skill)}
                </span>
                <div className="mn-skillbar" style={{ flex: 1 }}>
                  <span style={{
                    width: `${Math.max((s.avgScore / maxSkill) * 100, 2)}%`,
                    background: SKILL_VAR[s.skill], opacity: 0.85,
                  }} />
                </div>
                <span className="mn-caption mn-mono" style={{ minWidth: 34, textAlign: 'right' }}>
                  {Math.round(s.avgScore * 100)}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Hardest words across the class */}
      <div className="mn-card" style={{ padding: 18 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Hardest meanings · class-wide</div>
        {hardest.length === 0 ? (
          <div className="mn-caption">Not enough shared data yet — needs at least two students on a meaning.</div>
        ) : (
          <WordList
            words={hardest}
            right={w => (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>{w.studentCount} students</span>
                <span className="mn-mono" style={{
                  fontSize: 12,
                  color: w.avgEase < 1.8 ? 'var(--mn-danger)' : w.avgEase < 2.1 ? 'var(--mn-warn)' : 'var(--mn-text-2)',
                }}>
                  {w.avgEase.toFixed(2)}
                </span>
              </div>
            )}
          />
        )}
      </div>

      {/* Coverage gaps */}
      <div className="mn-card" style={{ padding: 18 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 4 }}>Coverage gaps</div>
        <div className="mn-caption" style={{ color: 'var(--mn-text-3)', marginBottom: 12 }}>
          Words most of the class hasn’t reached yet.
        </div>
        {gaps.length === 0 ? (
          <div className="mn-caption">No major gaps — the class is keeping pace.</div>
        ) : (
          <WordList
            words={gaps.slice(0, 12)}
            right={w => (
              <span className="mn-mono" style={{
                fontSize: 12, color: w.pctUnseen > 75 ? 'var(--mn-danger)' : 'var(--mn-warn)',
              }}>
                {w.pctUnseen}% unseen
              </span>
            )}
          />
        )}
      </div>

      {/* Confused pairs (graceful empty) */}
      <div className="mn-card" style={{ padding: 18 }}>
        <div className="mn-eyebrow" style={{ marginBottom: 12 }}>Confused pairs · class-wide</div>
        <ConfusedPairs
          pairs={confused}
          sub={p => `${p.studentCount}${p.studentCount === 1 ? ' student' : ' students'} · ${p.totalConfusions}×`}
        />
      </div>
    </div>
  );
}

// ── Minimal readiness bar (rebuilt in mn tokens) ─────────────────────────────
// Stacked: mastered (success) → fragile (warn) → unseen (neutral track).
function ReadinessBar({ readiness }) {
  if (!readiness || readiness.total === 0) {
    return <span className="mn-caption">No data</span>;
  }
  const { mastered, fragile, total } = readiness;
  const pctM = (mastered / total) * 100;
  const pctF = (fragile / total) * 100;
  const pctReady = Math.round(pctM);

  return (
    <div style={{ minWidth: 140 }}>
      <div style={{
        display: 'flex', height: 8, borderRadius: 999, overflow: 'hidden',
        background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
      }}>
        {pctM > 0 && <span style={{ width: `${pctM}%`, background: 'var(--mn-success)', transition: 'width 600ms cubic-bezier(.2,.7,.2,1)' }} />}
        {pctF > 0 && <span style={{ width: `${pctF}%`, background: 'var(--mn-warn)', transition: 'width 600ms cubic-bezier(.2,.7,.2,1)' }} />}
      </div>
      <div className="mn-caption mn-mono" style={{ marginTop: 5, fontSize: 11 }}>
        {pctReady}% ready
        <span style={{ color: 'var(--mn-text-3)' }}> · {mastered}/{total}</span>
      </div>
    </div>
  );
}

function Centered({ children }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 4, padding: '64px 0', textAlign: 'center',
    }}>
      {children}
    </div>
  );
}
