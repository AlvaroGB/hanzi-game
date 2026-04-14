import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  collection, query, where, getDocs, updateDoc,
  doc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { DEMO_STUDENTS } from '../utils/teacherDemoData.js';
import { computeHskReadiness, computeClassReadiness, generateClassInsights } from '../utils/teacherAnalytics.js';
import HskReadinessBar from './teacher/HskReadinessBar.jsx';
import StudentDrilldown from './teacher/StudentDrilldown.jsx';
import ClassGapAnalysis from './teacher/ClassGapAnalysis.jsx';
import { t, getSkillLabel, formatRelativeLastActive } from '../utils/i18n.js';
import { postApi } from '../services/apiClient.js';

function generateJoinCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function computeStudentStats(srsData) {
  if (!srsData || typeof srsData !== 'object') {
    return { wordsInMemory: 0, weakestSkill: 'recall', studyMinutes: 0, lastActive: null, hskLevel: 1 };
  }
  const entries = Object.values(srsData);
  const SKILLS = ['recall', 'reading', 'listening', 'production', 'phonetics', 'writing'];

  let wordsInMemory = 0;
  let lastSeen = 0;
  const skillTotals = {};
  const skillCounts = {};
  SKILLS.forEach(sk => { skillTotals[sk] = 0; skillCounts[sk] = 0; });

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const anyLastSeen = Math.max(
      entry.recall?.lastSeen || 0,
      entry.reading?.lastSeen || 0,
      entry.listening?.lastSeen || 0,
    );
    if (anyLastSeen > 0) wordsInMemory++;
    if (anyLastSeen > lastSeen) lastSeen = anyLastSeen;

    for (const sk of SKILLS) {
      const card = entry[sk];
      if (card && typeof card.interval === 'number' && card.repetitions > 0) {
        skillTotals[sk] += card.interval;
        skillCounts[sk]++;
      }
    }
  }

  // Weakest = skill with lowest average interval (most needs work)
  let weakestSkill = 'recall';
  let minAvg = Infinity;
  for (const sk of SKILLS) {
    if (skillCounts[sk] === 0) { weakestSkill = sk; minAvg = -1; break; }
    const avg = skillTotals[sk] / skillCounts[sk];
    if (avg < minAvg) { minAvg = avg; weakestSkill = sk; }
  }

  // Rough study time: sum of repetitions × 1 min per rep
  const totalReps = SKILLS.reduce((sum, sk) => sum + (skillCounts[sk] || 0), 0);
  const studyMinutes = Math.round(totalReps * 1.2);

  return {
    wordsInMemory,
    weakestSkill,
    studyMinutes,
    lastActive: lastSeen > 0 ? new Date(lastSeen) : null,
    hskLevel: 1,
  };
}

export default function TeacherDashboard({ user, onBack, uiLanguage = 'en', previewMode = false }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const previewClass = useMemo(() => ({
    id: 'preview-class',
    name: tt('Preview Class'),
    joinCode: 'DEMO01',
    hskLevel: 1,
    includeExtra: true,
    isPreview: true,
  }), [tt]);
  const [classes, setClasses] = useState([]);          // all teacher's classes
  const [activeClassIdx, setActiveClassIdx] = useState(0); // selected class index
  const classDoc = classes[activeClassIdx] || null;
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [className, setClassName] = useState('');
  const [copyToast, setCopyToast] = useState(false);
  const [updatingHsk, setUpdatingHsk] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const isDemoData = students.length > 0 && students[0].isDemo;
  const theme = {
    bg: '#0b0906',
    panelBg: 'linear-gradient(160deg, rgba(29, 21, 12, 0.96) 0%, rgba(15, 11, 7, 0.98) 100%)',
    panelBorder: 'rgba(214, 171, 86, 0.26)',
    title: '#f1cf7a',
    body: '#eadfc4',
    muted: '#c5b088',
    subtle: '#a4885f',
    faint: '#8b6d45',
    accent: '#d7a94e',
    hover: 'rgba(214, 171, 86, 0.08)',
    panelShadow: '0 18px 40px rgba(0, 0, 0, 0.34)',
    bodyFont: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    displayFont: '"Cinzel", serif',
  };

  // Compute class-level HSK readiness
  const classReadiness = useMemo(
    () => computeClassReadiness(students, classDoc?.hskLevel || 1),
    [students, classDoc?.hskLevel],
  );

  const classInsights = useMemo(
    () => generateClassInsights(students, classDoc?.hskLevel || 1, uiLanguage),
    [students, classDoc?.hskLevel, uiLanguage],
  );

  // ── Load all classes ────────────────────────────────────────────────────────
  const loadClasses = useCallback(async () => {
    if (previewMode) {
      setClasses([previewClass]);
      setActiveClassIdx(0);
      setStudents(DEMO_STUDENTS);
      setLoading(false);
      return;
    }
    if (!user?.uid) return;
    setLoading(true);
    try {
      const classQ = query(collection(db, 'classes'), where('ownerId', '==', user.uid));
      const classSnap = await getDocs(classQ);

      if (classSnap.empty) {
        setClasses([]);
        setStudents(DEMO_STUDENTS);
        setLoading(false);
        return;
      }

      const allClasses = classSnap.docs.map(d => ({ id: d.id, ...d.data() }));
      setClasses(allClasses);
      setActiveClassIdx(0);
    } catch (err) {
      console.error('TeacherDashboard load error:', err);
      setClasses([]);
      setStudents(DEMO_STUDENTS);
    }
    setLoading(false);
  }, [previewClass, previewMode, user?.uid]);

  // ── Load students for active class ─────────────────────────────────────────
  const loadStudents = useCallback(async () => {
    if (previewMode) {
      setStudents(DEMO_STUDENTS);
      return;
    }
    if (!classDoc?.id) {
      setStudents(DEMO_STUDENTS);
      return;
    }
    try {
      const result = await postApi('/api/classes/students', { classId: classDoc.id });
      const studentList = (result.students || []).map((student) => ({
        ...student,
        ...computeStudentStats(student.srsData),
      }));

      const validStudents = studentList.filter(Boolean);
      setStudents(validStudents.length > 0 ? validStudents : DEMO_STUDENTS);
    } catch (err) {
      console.error('Load students error:', err);
      setStudents(DEMO_STUDENTS);
    }
  }, [classDoc?.id, previewMode]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { loadStudents(); }, [loadStudents]);

  // ── Create class ──────────────────────────────────────────────────────────
  const handleCreateClass = async () => {
    if (previewMode) return;
    if (!user?.uid) {
      setCreateError(tt('You must be signed in with Google to create a class.'));
      return;
    }
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const result = await postApi('/api/classes/create', {
        name: className.trim() || tt('My Class'),
        hskLevel: 1,
      });
      const created = {
        id: result.classId,
        ownerId: user.uid,
        organizationId: result.organizationId || null,
        name: result.className,
        joinCode: result.joinCode,
        hskLevel: result.hskLevel || 1,
        createdAt: Date.now(),
      };
      setClasses(prev => {
        const next = [...prev, created];
        setActiveClassIdx(next.length - 1);
        return next;
      });
      setStudents(DEMO_STUDENTS);
    } catch (err) {
      console.error('Create class error:', err, err?.code);
      setCreateError(err?.message || tt('Failed to create class. Check your connection and try again.'));
    }
    setCreating(false);
  };

  // ── Copy join code ────────────────────────────────────────────────────────
  const handleCopy = () => {
    if (!classDoc?.joinCode) return;
    navigator.clipboard.writeText(classDoc.joinCode).then(() => {
      setCopyToast(true);
      setTimeout(() => setCopyToast(false), 2000);
    }).catch(() => {
      // fallback: select text
    });
  };

  // ── Export CSV ────────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    const rows = [
      [tt('Name'), tt('Email'), tt('HSK Level'), tt('Mastered'), tt('Fragile'), tt('Unseen'), tt('Weakest Skill'), tt('Study Time (min)'), tt('Last Active')],
      ...students.map(s => {
        const r = computeHskReadiness(s.srsData, s.hskLevel || 1);
        return [
          s.displayName,
          s.email,
          s.hskLevel,
          r.mastered,
          r.fragile,
          r.unseen,
          getSkillLabel(s.weakestSkill, uiLanguage) || s.weakestSkill,
          s.studyMinutes,
          s.lastActive ? formatRelativeLastActive(s.lastActive, uiLanguage) : tt('Never'),
        ];
      }),
    ];
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${classDoc?.name || 'class'}-students.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ── HSK lock update ───────────────────────────────────────────────────────
  const handleHskChange = async (level) => {
    if (previewMode) {
      setClasses(prev => prev.map((c, i) => i === activeClassIdx ? { ...c, hskLevel: level } : c));
      return;
    }
    if (!classDoc?.id || updatingHsk) return;
    setUpdatingHsk(true);
    try {
      await updateDoc(doc(db, 'classes', classDoc.id), { hskLevel: level });
      setClasses(prev => prev.map((c, i) => i === activeClassIdx ? { ...c, hskLevel: level } : c));
    } catch (err) {
      console.error('HSK update error:', err);
    }
    setUpdatingHsk(false);
  };

  // ── Toggle Extra vocab ────────────────────────────────────────────────────
  const handleToggleExtra = async () => {
    if (previewMode) {
      const newVal = classDoc?.includeExtra === false;
      setClasses(prev => prev.map((c, i) => i === activeClassIdx ? { ...c, includeExtra: newVal } : c));
      return;
    }
    if (!classDoc?.id || updatingHsk) return;
    setUpdatingHsk(true);
    const newVal = classDoc.includeExtra === false; // toggle; default is true
    try {
      await updateDoc(doc(db, 'classes', classDoc.id), { includeExtra: newVal });
      setClasses(prev => prev.map((c, i) => i === activeClassIdx ? { ...c, includeExtra: newVal } : c));
    } catch (err) {
      console.error('Toggle extra error:', err);
    }
    setUpdatingHsk(false);
  };

  // ── Styles ────────────────────────────────────────────────────────────────
  const panel = {
    background: theme.panelBg,
    border: `1px solid ${theme.panelBorder}`,
    borderRadius: 18,
    padding: '22px 24px',
    marginBottom: 18,
    boxShadow: theme.panelShadow,
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: theme.bg,
      color: theme.body,
      fontFamily: theme.bodyFont,
      padding: 'clamp(16px, 3vw, 40px) clamp(16px, 4vw, 48px)',
      paddingBottom: 80,
      boxSizing: 'border-box',
      overflowY: 'auto',
      zIndex: 50,
    }}>
      <div style={{ maxWidth: 1480, margin: '0 auto' }}>
      {previewMode && (
        <div
          style={{
            ...panel,
            padding: '14px 18px',
            marginBottom: 20,
            background: 'linear-gradient(160deg, rgba(92,66,18,0.32) 0%, rgba(30,20,10,0.96) 100%)',
            border: '1px solid rgba(232,200,104,0.34)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 6 }}>
            <span style={{
              fontSize: 11,
              padding: '4px 10px',
              borderRadius: 999,
              background: 'rgba(232,200,104,0.12)',
              border: '1px solid rgba(232,200,104,0.26)',
              color: theme.title,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              fontFamily: theme.displayFont,
            }}>{tt('Preview mode')}</span>
          </div>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: theme.body }}>
            {tt('You are viewing demo classroom data. Teacher analytics, roster management, and real class tools are included with the teacher subscription.')}
          </p>
        </div>
      )}
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
        <button
          onClick={onBack}
          aria-label={tt('Back')}
          style={{ background: 'none', border: 'none', color: theme.muted, cursor: 'pointer', fontSize: 22, padding: 0, lineHeight: 1 }}
        >←</button>
        <div>
          <h1 style={{ margin: 0, fontSize: 'clamp(24px, 3vw, 34px)', color: theme.title, letterSpacing: '0.04em', fontFamily: theme.displayFont }}>
            {tt('Teacher Dashboard')}
          </h1>
          {classDoc && (
            <p style={{ margin: '6px 0 0', fontSize: 14, color: theme.muted }}>
              {classDoc.name}{classes.length > 1 ? ` (${activeClassIdx + 1}/${classes.length})` : ''}
            </p>
          )}
        </div>
      </div>

      {/* ── Class tabs ── */}
      {!loading && classes.length > 0 && !previewMode && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {classes.length > 1 && (
            <button
              onClick={() => setActiveClassIdx(i => (i - 1 + classes.length) % classes.length)}
              aria-label={tt('Previous class')}
              style={{ background: 'none', border: 'none', color: theme.muted, cursor: 'pointer', fontSize: 16, padding: '4px 2px' }}
            >‹</button>
          )}
          {classes.map((c, i) => (
            <button
              key={c.id}
              onClick={() => setActiveClassIdx(i)}
              style={{
                padding: '8px 15px', borderRadius: 10, fontSize: 13,
                background: i === activeClassIdx ? 'rgba(200,160,80,0.2)' : 'rgba(200,160,80,0.05)',
                border: `1px solid ${i === activeClassIdx ? 'rgba(200,160,80,0.5)' : 'rgba(200,160,80,0.15)'}`,
                color: i === activeClassIdx ? theme.title : theme.muted,
                cursor: 'pointer', fontFamily: theme.displayFont, transition: 'background-color 0.15s, border-color 0.15s, color 0.15s',
              }}
            >{c.name || `${tt('Class')} ${i + 1}`}</button>
          ))}
          {classes.length > 1 && (
            <button
              onClick={() => setActiveClassIdx(i => (i + 1) % classes.length)}
              aria-label={tt('Next class')}
              style={{ background: 'none', border: 'none', color: theme.muted, cursor: 'pointer', fontSize: 16, padding: '4px 2px' }}
            >›</button>
          )}
          <button
            onClick={() => { setCreating(false); setCreateError(null); setClassName(''); setActiveClassIdx(-1); }}
            style={{
              padding: '7px 12px', borderRadius: 10, fontSize: 12,
              background: 'rgba(200,160,80,0.05)', border: '1px dashed rgba(200,160,80,0.2)',
              color: theme.muted, cursor: 'pointer', fontFamily: theme.displayFont,
              marginLeft: 4,
            }}
          >+ {tt('New')}</button>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', color: theme.muted, paddingTop: 60 }}>
          <div style={{ fontSize: 28, marginBottom: 12 }}>⟳</div>
          <p style={{ fontSize: 15 }}>{tt('Loading class data…')}</p>
        </div>
      ) : !classDoc ? (
        /* ── Create Class ── */
        <div style={{ ...panel, maxWidth: 420 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 20, color: theme.title, fontFamily: theme.displayFont }}>
            {classes.length > 0 ? tt('Create Another Class') : tt('Create Your Class')}
          </h2>
          <p style={{ margin: '0 0 16px', fontSize: 15, color: theme.muted, lineHeight: 1.6 }}>
            {classes.length > 0
              ? tt('Add a new class with its own join code and curriculum settings.')
              : tt("You don't have a class yet. Create one to get a join code for your students.")}
          </p>
          <input
            value={className}
            onChange={e => setClassName(e.target.value)}
            aria-label={tt('Class name')}
            placeholder={tt('Class name')}
            style={{
              width: '100%', boxSizing: 'border-box',
              background: '#1a1208', border: '1px solid rgba(200,160,80,0.25)',
              borderRadius: 10, padding: '12px 14px', color: theme.body,
              fontSize: 15, fontFamily: theme.bodyFont,
              outline: 'none', marginBottom: 12,
            }}
          />
          <button
            onClick={handleCreateClass}
            disabled={creating}
            style={{
              background: 'linear-gradient(135deg, #3a2a0a, #2a1a06)',
              border: '1px solid rgba(200,160,80,0.4)',
              borderRadius: 10, color: theme.title,
              fontSize: 15, padding: '11px 24px',
              cursor: creating ? 'default' : 'pointer',
              opacity: creating ? 0.6 : 1,
              fontFamily: theme.displayFont,
            }}
          >{creating ? tt('Creating…') : tt('Create Class')}</button>
          {createError && (
            <p style={{ margin: '10px 0 0', fontSize: 12, color: '#f87171', lineHeight: 1.5 }}>
              ⚠ {createError}
            </p>
          )}
        </div>
      ) : (
        <>
          {/* ── Class info + join code ── */}
          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start' }}>
            {/* Join code */}
            <div style={{ flex: '1 1 200px' }}>
              <div style={{ fontSize: 12, color: theme.muted, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8, fontFamily: theme.displayFont }}>{tt('Join Code')}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  fontSize: 'clamp(24px, 4vw, 34px)', letterSpacing: '0.2em', color: theme.title,
                  fontWeight: 700, fontFamily: 'monospace',
                }}>{classDoc.joinCode}</span>
                <button
                  onClick={handleCopy}
                  style={{
                    background: copyToast ? 'rgba(74,222,128,0.15)' : 'rgba(200,160,80,0.1)',
                    border: `1px solid ${copyToast ? 'rgba(74,222,128,0.4)' : 'rgba(200,160,80,0.3)'}`,
                    borderRadius: 8, color: copyToast ? '#4ade80' : theme.accent,
                    fontSize: 13, padding: '7px 12px', cursor: 'pointer',
                    fontFamily: theme.displayFont, transition: 'background-color 0.2s, border-color 0.2s, color 0.2s',
                  }}
                >{copyToast ? `✓ ${tt('Copied')}` : tt('Copy')}</button>
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 13, color: theme.muted, lineHeight: 1.6, maxWidth: 520 }}>
                {tt('Share this code with students so they can join your class.')}
              </p>
            </div>

            {/* HSK curriculum lock */}
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontSize: 12, color: theme.muted, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8, fontFamily: theme.displayFont }}>{tt('Curriculum Lock')}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3, 'All'].map(lvl => {
                  const active = lvl === 'All' ? classDoc.hskLevel == null : classDoc.hskLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      onClick={() => handleHskChange(lvl === 'All' ? null : lvl)}
                      disabled={updatingHsk}
                      style={{
                        flex: 1, padding: '9px 6px', borderRadius: 8, fontSize: 13,
                        background: active ? 'rgba(200,160,80,0.2)' : 'rgba(200,160,80,0.05)',
                        border: `1px solid ${active ? 'rgba(200,160,80,0.5)' : 'rgba(200,160,80,0.15)'}`,
                        color: active ? theme.title : theme.muted,
                        cursor: updatingHsk ? 'default' : 'pointer',
                        fontFamily: theme.displayFont,
                        transition: 'background-color 0.15s, border-color 0.15s, color 0.15s',
                      }}
                    >{lvl === 'All' ? tt('All') : `HSK ${lvl}`}</button>
                  );
                })}
                <button
                  onClick={handleToggleExtra}
                  disabled={updatingHsk}
                  style={{
                    flex: 1, padding: '9px 6px', borderRadius: 8, fontSize: 13,
                    background: (classDoc.includeExtra !== false) ? 'rgba(200,160,80,0.2)' : 'rgba(200,160,80,0.05)',
                    border: `1px solid ${(classDoc.includeExtra !== false) ? 'rgba(200,160,80,0.5)' : 'rgba(200,160,80,0.15)'}`,
                    color: (classDoc.includeExtra !== false) ? theme.title : theme.muted,
                    cursor: updatingHsk ? 'default' : 'pointer',
                    fontFamily: theme.displayFont,
                    transition: 'background-color 0.15s, border-color 0.15s, color 0.15s',
                  }}
                >{tt('Extra')}</button>
              </div>
              <p style={{ margin: '8px 0 0', fontSize: 13, color: theme.muted, lineHeight: 1.6, maxWidth: 620 }}>
                {tt('Restricts vocabulary shown to students. Extra includes supplementary words.')}
              </p>
            </div>
          </div>

          {/* ── Class HSK Readiness Summary ── */}
          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <div style={{ flex: '0 0 auto' }}>
              <div style={{ fontSize: 12, color: theme.muted, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8, fontFamily: theme.displayFont }}>
                {tt('Class Readiness — HSK {level}', { level: classDoc?.hskLevel || 1 })}
              </div>
              <HskReadinessBar readiness={classReadiness} />
            </div>
            <div style={{ fontSize: 13, color: theme.muted, lineHeight: 1.6 }}>
              <span style={{ color: '#34d399' }}>● {tt('Mastered')}</span>{' · '}
              <span style={{ color: '#f59e0b' }}>● {tt('Fragile')}</span>{' · '}
              <span style={{ color: theme.faint }}>● {tt('Unseen')}</span>
            </div>
          </div>

          {/* ── Class Insights ── */}
          {classInsights.length > 0 && (
            <div style={{ ...panel, padding: '12px 16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {classInsights.map((ins, i) => (
                  <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 14, lineHeight: 1.6, color: theme.body, maxWidth: 1180 }}>
                    <span style={{ color: ins.type === 'positive' ? '#34d399' : ins.type === 'warning' ? '#f59e0b' : '#38bdf8', fontSize: 8, marginTop: 4, flexShrink: 0 }}>●</span>
                    <span>{ins.text}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Student roster ── */}
          <div style={panel}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <h2 style={{ margin: 0, fontSize: 22, color: theme.title, fontFamily: theme.displayFont }}>{tt('Students')}</h2>
                <span style={{ fontSize: 14, color: theme.muted }}>
                  {isDemoData ? tt('(demo)') : tt('{count} enrolled', { count: students.length })}
                </span>
                {isDemoData && (
                  <span style={{
                    fontSize: 11, padding: '3px 9px', borderRadius: 99,
                    background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.2)',
                    color: theme.muted, letterSpacing: '0.08em', textTransform: 'uppercase', fontFamily: theme.displayFont,
                  }}>{tt('Demo data')}</span>
                )}
              </div>
              {!previewMode && (
                <button
                  onClick={handleExportCSV}
                  style={{
                    background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.25)',
                    borderRadius: 9, color: theme.accent, fontSize: 13, padding: '8px 14px',
                    cursor: 'pointer', fontFamily: theme.displayFont,
                  }}
                >⬇ {tt('Export CSV')}</button>
              )}
            </div>

            {/* Table — scroll on narrow screens */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14, fontFamily: theme.bodyFont }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.15)' }}>
                    {[tt('Name'), tt('HSK Level'), tt('HSK Readiness'), tt('Weakest Skill'), tt('Study Time'), tt('Last Active')].map(h => (
                      <th key={h} style={{
                        textAlign: 'left', padding: '6px 12px 8px',
                        color: theme.muted, fontWeight: 600, fontSize: 12,
                        letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap',
                        fontFamily: theme.displayFont,
                      }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, i) => {
                    const readiness = computeHskReadiness(s.srsData, s.hskLevel || 1);
                    return (
                      <tr
                        key={s.uid}
                        onClick={() => setSelectedStudent(s)}
                        style={{
                          borderBottom: i < students.length - 1 ? '1px solid rgba(200,160,80,0.06)' : 'none',
                          opacity: s.isDemo ? 0.75 : 1,
                          cursor: 'pointer',
                          transition: 'background-color 0.15s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = theme.hover}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <td style={{ padding: '12px 12px', color: theme.body }}>
                          <div style={{ fontWeight: 600, fontSize: 15 }}>{s.displayName}</div>
                          <div style={{ fontSize: 12, color: theme.subtle, marginTop: 3 }}>{s.email}</div>
                        </td>
                        <td style={{ padding: '12px 12px' }}>
                          <span style={{
                            fontSize: 12, padding: '3px 9px', borderRadius: 99,
                            background: s.hskLevel === 1 ? 'rgba(16,185,129,0.12)' : s.hskLevel === 2 ? 'rgba(14,165,233,0.12)' : 'rgba(139,92,246,0.12)',
                            color: s.hskLevel === 1 ? '#34d399' : s.hskLevel === 2 ? '#38bdf8' : '#a78bfa',
                            border: `1px solid ${s.hskLevel === 1 ? 'rgba(16,185,129,0.25)' : s.hskLevel === 2 ? 'rgba(14,165,233,0.25)' : 'rgba(139,92,246,0.25)'}`,
                          }}>HSK {s.hskLevel}</span>
                        </td>
                        <td style={{ padding: '12px 12px' }}>
                          <HskReadinessBar readiness={readiness} compact />
                        </td>
                        <td style={{ padding: '12px 12px' }}>
                          <span style={{ fontSize: 13, color: theme.accent, fontWeight: 600 }}>
                            {getSkillLabel(s.weakestSkill, uiLanguage) || s.weakestSkill}
                          </span>
                        </td>
                        <td style={{ padding: '12px 12px', color: theme.muted, fontVariantNumeric: 'tabular-nums' }}>
                          {s.studyMinutes}m
                        </td>
                        <td style={{ padding: '12px 12px', color: theme.subtle, whiteSpace: 'nowrap' }}>
                          {s.lastActive ? formatRelativeLastActive(s.lastActive, uiLanguage) : tt('Never')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {isDemoData && (
                <p style={{ margin: '16px 0 0', fontSize: 13, color: theme.subtle, textAlign: 'center', lineHeight: 1.6 }}>
                  {tt('Share your join code')} <strong style={{ color: theme.title }}>{classDoc.joinCode}</strong> {tt('with students — real data will appear once they enroll.')}
                </p>
              )}
            </div>
          </div>

          {/* ── Class-Wide Gap Analysis ── */}
          <ClassGapAnalysis students={students} hskLevel={classDoc?.hskLevel || 1} panel={panel} uiLanguage={uiLanguage} />
        </>
      )}

      {/* ── Student Drilldown Modal ── */}
      {selectedStudent && (
        <StudentDrilldown
          student={selectedStudent}
          onClose={() => setSelectedStudent(null)}
          uiLanguage={uiLanguage}
        />
      )}
      </div>
    </div>
  );
}
