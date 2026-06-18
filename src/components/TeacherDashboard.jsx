import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  collection, query, where, getDocs, addDoc, updateDoc,
  doc, serverTimestamp, getDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { DEMO_STUDENTS } from '../utils/teacherDemoData.js';
import { computeHskReadiness, computeClassReadiness, generateClassInsights } from '../utils/teacherAnalytics.js';
import HskReadinessBar from './teacher/HskReadinessBar.jsx';
import StudentDrilldown from './teacher/StudentDrilldown.jsx';
import ClassGapAnalysis from './teacher/ClassGapAnalysis.jsx';

const SKILL_LABELS = {
  recall: 'Recall', reading: 'Reading', listening: 'Listening',
  production: 'Speaking', phonetics: 'Phonetics', writing: 'Writing',
};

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

function formatLastActive(date) {
  if (!date) return 'Never';
  const diffMs = Date.now() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
  return `${Math.floor(diffDays / 30)}mo ago`;
}

export default function TeacherDashboard({ user, onBack }) {
  const [classes, setClasses] = useState([]);          // all teacher's classes
  const [activeClassIdx, setActiveClassIdx] = useState(0); // selected class index
  const classDoc = classes[activeClassIdx] || null;
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [className, setClassName] = useState('My Class');
  const [copyToast, setCopyToast] = useState(false);
  const [updatingHsk, setUpdatingHsk] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const isDemoData = students.length > 0 && students[0].isDemo;

  // Compute class-level HSK readiness
  const classReadiness = useMemo(
    () => computeClassReadiness(students, classDoc?.hskLevel || 1),
    [students, classDoc?.hskLevel],
  );

  const classInsights = useMemo(
    () => generateClassInsights(students, classDoc?.hskLevel || 1),
    [students, classDoc?.hskLevel],
  );

  // ── Load all classes ────────────────────────────────────────────────────────
  const loadClasses = useCallback(async () => {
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
  }, [user?.uid]);

  // ── Load students for active class ─────────────────────────────────────────
  const loadStudents = useCallback(async () => {
    if (!classDoc?.id) {
      setStudents(DEMO_STUDENTS);
      return;
    }
    try {
      const memberQ = query(collection(db, 'classMemberships'), where('classId', '==', classDoc.id));
      const memberSnap = await getDocs(memberQ);

      if (memberSnap.empty) {
        setStudents(DEMO_STUDENTS);
        return;
      }

      const studentList = await Promise.all(
        memberSnap.docs.map(async (memberDoc) => {
          const m = memberDoc.data();
          try {
            const userSnap = await getDoc(doc(db, 'users', m.userId));
            if (!userSnap.exists()) return null;
            const userData = userSnap.data();
            const stats = computeStudentStats(userData.srsData);
            return {
              uid: m.userId,
              displayName: userData.displayName || 'Unknown',
              email: userData.email || '',
              joinedAt: m.joinedAt,
              srsData: userData.srsData || null,
              ...stats,
            };
          } catch {
            return null;
          }
        })
      );

      const validStudents = studentList.filter(Boolean);
      setStudents(validStudents.length > 0 ? validStudents : DEMO_STUDENTS);
    } catch (err) {
      console.error('Load students error:', err);
      setStudents(DEMO_STUDENTS);
    }
  }, [classDoc?.id]);

  useEffect(() => { loadClasses(); }, [loadClasses]);
  useEffect(() => { loadStudents(); }, [loadStudents]);

  // ── Create class ──────────────────────────────────────────────────────────
  const handleCreateClass = async () => {
    if (!user?.uid) {
      setCreateError('You must be signed in with Google to create a class.');
      return;
    }
    if (creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const joinCode = generateJoinCode();
      const newClass = {
        ownerId: user.uid,
        name: className.trim() || 'My Class',
        joinCode,
        hskLevel: 1,
        createdAt: serverTimestamp(),
      };
      console.log('Creating class with uid:', user.uid);
      const ref = await addDoc(collection(db, 'classes'), newClass);
      const created = { id: ref.id, ...newClass, joinCode };
      setClasses(prev => {
        const next = [...prev, created];
        setActiveClassIdx(next.length - 1);
        return next;
      });
      setStudents(DEMO_STUDENTS);
    } catch (err) {
      console.error('Create class error:', err, err?.code);
      setCreateError(err?.code === 'permission-denied'
        ? 'Permission denied — please sign in with Google first, then try again.'
        : (err?.message || 'Failed to create class. Check your connection and try again.'));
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
      ['Name', 'Email', 'HSK Level', 'Mastered', 'Fragile', 'Unseen', 'Weakest Skill', 'Study Time (min)', 'Last Active'],
      ...students.map(s => {
        const r = computeHskReadiness(s.srsData, s.hskLevel || 1);
        return [
          s.displayName,
          s.email,
          s.hskLevel,
          r.mastered,
          r.fragile,
          r.unseen,
          SKILL_LABELS[s.weakestSkill] || s.weakestSkill,
          s.studyMinutes,
          s.lastActive ? formatLastActive(s.lastActive) : 'Never',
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
    background: 'linear-gradient(160deg, #1a1208 0%, #0e0a06 100%)',
    border: '1px solid rgba(200,160,80,0.18)',
    borderRadius: 14,
    padding: '16px 18px',
    marginBottom: 14,
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: '#0e0905',
      color: '#d4c4a0',
      fontFamily: "'Cormorant Garamond', serif",
      padding: 'clamp(16px, 3vw, 40px) clamp(16px, 4vw, 48px)',
      paddingBottom: 80,
      boxSizing: 'border-box',
      overflowY: 'auto',
      zIndex: 50,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 24 }}>
        <button
          onClick={onBack}
          style={{ background: 'none', border: 'none', color: '#7a6a52', cursor: 'pointer', fontSize: 22, padding: 0, lineHeight: 1 }}
        >←</button>
        <div>
          <h1 style={{ margin: 0, fontSize: 'clamp(18px, 3vw, 26px)', color: '#e8c868', letterSpacing: '0.06em' }}>
            Teacher Dashboard
          </h1>
          {classDoc && (
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#7a6a52' }}>
              {classDoc.name}{classes.length > 1 ? ` (${activeClassIdx + 1}/${classes.length})` : ''}
            </p>
          )}
        </div>
      </div>

      {/* ── Class tabs ── */}
      {!loading && classes.length > 0 && (
        <div style={{ display: 'flex', gap: 6, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {classes.length > 1 && (
            <button
              onClick={() => setActiveClassIdx(i => (i - 1 + classes.length) % classes.length)}
              style={{ background: 'none', border: 'none', color: '#7a6a52', cursor: 'pointer', fontSize: 16, padding: '4px 2px' }}
            >‹</button>
          )}
          {classes.map((c, i) => (
            <button
              key={c.id}
              onClick={() => setActiveClassIdx(i)}
              style={{
                padding: '6px 14px', borderRadius: 8, fontSize: 12,
                background: i === activeClassIdx ? 'rgba(200,160,80,0.2)' : 'rgba(200,160,80,0.05)',
                border: `1px solid ${i === activeClassIdx ? 'rgba(200,160,80,0.5)' : 'rgba(200,160,80,0.15)'}`,
                color: i === activeClassIdx ? '#e8c868' : '#6a5a42',
                cursor: 'pointer', fontFamily: "'Cormorant Garamond', serif", transition: 'all 0.15s',
              }}
            >{c.name || `Class ${i + 1}`}</button>
          ))}
          {classes.length > 1 && (
            <button
              onClick={() => setActiveClassIdx(i => (i + 1) % classes.length)}
              style={{ background: 'none', border: 'none', color: '#7a6a52', cursor: 'pointer', fontSize: 16, padding: '4px 2px' }}
            >›</button>
          )}
          <button
            onClick={() => { setCreating(false); setCreateError(null); setClassName(''); setActiveClassIdx(-1); }}
            style={{
              padding: '6px 12px', borderRadius: 8, fontSize: 11,
              background: 'rgba(200,160,80,0.05)', border: '1px dashed rgba(200,160,80,0.2)',
              color: '#7a6a52', cursor: 'pointer', fontFamily: "'Cormorant Garamond', serif",
              marginLeft: 4,
            }}
          >+ New</button>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', color: '#7a6a52', paddingTop: 60 }}>
          <div style={{ fontSize: 28, marginBottom: 12 }}>⟳</div>
          <p style={{ fontSize: 14 }}>Loading class data…</p>
        </div>
      ) : !classDoc ? (
        /* ── Create Class ── */
        <div style={{ ...panel, maxWidth: 420 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: 16, color: '#e8c868' }}>
            {classes.length > 0 ? 'Create Another Class' : 'Create Your Class'}
          </h2>
          <p style={{ margin: '0 0 16px', fontSize: 13, color: '#9a8a6a', lineHeight: 1.5 }}>
            {classes.length > 0
              ? 'Add a new class with its own join code and curriculum settings.'
              : "You don't have a class yet. Create one to get a join code for your students."}
          </p>
          <input
            value={className}
            onChange={e => setClassName(e.target.value)}
            placeholder="Class name"
            style={{
              width: '100%', boxSizing: 'border-box',
              background: '#1a1208', border: '1px solid rgba(200,160,80,0.25)',
              borderRadius: 8, padding: '10px 12px', color: '#d4c4a0',
              fontSize: 14, fontFamily: "'Cormorant Garamond', serif",
              outline: 'none', marginBottom: 12,
            }}
          />
          <button
            onClick={handleCreateClass}
            disabled={creating}
            style={{
              background: 'linear-gradient(135deg, #3a2a0a, #2a1a06)',
              border: '1px solid rgba(200,160,80,0.4)',
              borderRadius: 10, color: '#e8c868',
              fontSize: 14, padding: '10px 24px',
              cursor: creating ? 'default' : 'pointer',
              opacity: creating ? 0.6 : 1,
              fontFamily: "'Cormorant Garamond', serif",
            }}
          >{creating ? 'Creating…' : 'Create Class'}</button>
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
              <div style={{ fontSize: 11, color: '#7a6a52', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 6 }}>Join Code</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{
                  fontSize: 'clamp(22px, 4vw, 32px)', letterSpacing: '0.2em', color: '#e8c868',
                  fontWeight: 700, fontFamily: 'monospace',
                }}>{classDoc.joinCode}</span>
                <button
                  onClick={handleCopy}
                  style={{
                    background: copyToast ? 'rgba(74,222,128,0.15)' : 'rgba(200,160,80,0.1)',
                    border: `1px solid ${copyToast ? 'rgba(74,222,128,0.4)' : 'rgba(200,160,80,0.3)'}`,
                    borderRadius: 7, color: copyToast ? '#4ade80' : '#c8a050',
                    fontSize: 12, padding: '6px 12px', cursor: 'pointer',
                    fontFamily: "'Cormorant Garamond', serif", transition: 'all 0.2s',
                  }}
                >{copyToast ? '✓ Copied' : 'Copy'}</button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 11, color: '#8a7a60', lineHeight: 1.5 }}>
                Share this code with students so they can join your class.
              </p>
            </div>

            {/* HSK curriculum lock */}
            <div style={{ flex: '1 1 240px' }}>
              <div style={{ fontSize: 11, color: '#7a6a52', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 6 }}>Curriculum Lock</div>
              <div style={{ display: 'flex', gap: 6 }}>
                {[1, 2, 3, 'All'].map(lvl => {
                  const active = lvl === 'All' ? classDoc.hskLevel == null : classDoc.hskLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      onClick={() => handleHskChange(lvl === 'All' ? null : lvl)}
                      disabled={updatingHsk}
                      style={{
                        flex: 1, padding: '7px 4px', borderRadius: 7, fontSize: 12,
                        background: active ? 'rgba(200,160,80,0.2)' : 'rgba(200,160,80,0.05)',
                        border: `1px solid ${active ? 'rgba(200,160,80,0.5)' : 'rgba(200,160,80,0.15)'}`,
                        color: active ? '#e8c868' : '#6a5a42',
                        cursor: updatingHsk ? 'default' : 'pointer',
                        fontFamily: "'Cormorant Garamond', serif",
                        transition: 'all 0.15s',
                      }}
                    >{lvl === 'All' ? 'All' : `HSK ${lvl}`}</button>
                  );
                })}
                <button
                  onClick={handleToggleExtra}
                  disabled={updatingHsk}
                  style={{
                    flex: 1, padding: '7px 4px', borderRadius: 7, fontSize: 12,
                    background: (classDoc.includeExtra !== false) ? 'rgba(200,160,80,0.2)' : 'rgba(200,160,80,0.05)',
                    border: `1px solid ${(classDoc.includeExtra !== false) ? 'rgba(200,160,80,0.5)' : 'rgba(200,160,80,0.15)'}`,
                    color: (classDoc.includeExtra !== false) ? '#e8c868' : '#6a5a42',
                    cursor: updatingHsk ? 'default' : 'pointer',
                    fontFamily: "'Cormorant Garamond', serif",
                    transition: 'all 0.15s',
                  }}
                >Extra</button>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 11, color: '#8a7a60' }}>
                Restricts vocabulary shown to students. Extra includes supplementary words.
              </p>
            </div>
          </div>

          {/* ── Class HSK Readiness Summary ── */}
          <div style={{ ...panel, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
            <div style={{ flex: '0 0 auto' }}>
              <div style={{ fontSize: 11, color: '#7a6a52', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 6 }}>
                Class Readiness — HSK {classDoc?.hskLevel || 1}
              </div>
              <HskReadinessBar readiness={classReadiness} />
            </div>
            <div style={{ fontSize: 11, color: '#8a7a60', lineHeight: 1.6 }}>
              <span style={{ color: '#34d399' }}>● Mastered</span>{' · '}
              <span style={{ color: '#f59e0b' }}>● Fragile</span>{' · '}
              <span style={{ color: '#8a7a60' }}>● Unseen</span>
            </div>
          </div>

          {/* ── Class Insights ── */}
          {classInsights.length > 0 && (
            <div style={{ ...panel, padding: '12px 16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {classInsights.map((ins, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, lineHeight: 1.5, color: '#d4c4a0' }}>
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
                <h2 style={{ margin: 0, fontSize: 15, color: '#e8c868' }}>Students</h2>
                <span style={{ fontSize: 12, color: '#7a6a52' }}>
                  {isDemoData ? '(demo)' : `${students.length} enrolled`}
                </span>
                {isDemoData && (
                  <span style={{
                    fontSize: 11, padding: '2px 8px', borderRadius: 99,
                    background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.2)',
                    color: '#9a8a52', letterSpacing: '0.08em', textTransform: 'uppercase',
                  }}>Demo data</span>
                )}
              </div>
              <button
                onClick={handleExportCSV}
                style={{
                  background: 'rgba(200,160,80,0.08)', border: '1px solid rgba(200,160,80,0.25)',
                  borderRadius: 8, color: '#c8a050', fontSize: 12, padding: '6px 14px',
                  cursor: 'pointer', fontFamily: "'Cormorant Garamond', serif",
                }}
              >⬇ Export CSV</button>
            </div>

            {/* Table — scroll on narrow screens */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(200,160,80,0.15)' }}>
                    {['Name', 'HSK Level', 'HSK Readiness', 'Weakest Skill', 'Study Time', 'Last Active'].map(h => (
                      <th key={h} style={{
                        textAlign: 'left', padding: '6px 12px 8px',
                        color: '#7a6a52', fontWeight: 600, fontSize: 11,
                        letterSpacing: '0.08em', textTransform: 'uppercase', whiteSpace: 'nowrap',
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
                          transition: 'background 0.15s',
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = 'rgba(200,160,80,0.04)'}
                        onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
                      >
                        <td style={{ padding: '10px 12px', color: '#d4c4a0' }}>
                          <div style={{ fontWeight: 600 }}>{s.displayName}</div>
                          <div style={{ fontSize: 11, color: '#8a7a60', marginTop: 1 }}>{s.email}</div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{
                            fontSize: 11, padding: '2px 8px', borderRadius: 99,
                            background: s.hskLevel === 1 ? 'rgba(16,185,129,0.12)' : s.hskLevel === 2 ? 'rgba(14,165,233,0.12)' : 'rgba(139,92,246,0.12)',
                            color: s.hskLevel === 1 ? '#34d399' : s.hskLevel === 2 ? '#38bdf8' : '#a78bfa',
                            border: `1px solid ${s.hskLevel === 1 ? 'rgba(16,185,129,0.25)' : s.hskLevel === 2 ? 'rgba(14,165,233,0.25)' : 'rgba(139,92,246,0.25)'}`,
                          }}>HSK {s.hskLevel}</span>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <HskReadinessBar readiness={readiness} compact />
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <span style={{ fontSize: 12, color: '#c8a050' }}>
                            {SKILL_LABELS[s.weakestSkill] || s.weakestSkill}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', color: '#9a8a6a', fontVariantNumeric: 'tabular-nums' }}>
                          {s.studyMinutes}m
                        </td>
                        <td style={{ padding: '10px 12px', color: '#7a6a52', whiteSpace: 'nowrap' }}>
                          {s.lastActive ? formatLastActive(s.lastActive) : 'Never'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {isDemoData && (
                <p style={{ margin: '14px 0 0', fontSize: 11, color: '#7a6a50', textAlign: 'center', lineHeight: 1.5 }}>
                  Share your join code <strong style={{ color: '#7a6a52' }}>{classDoc.joinCode}</strong> with students — real data will appear once they enroll.
                </p>
              )}
            </div>
          </div>

          {/* ── Class-Wide Gap Analysis ── */}
          <ClassGapAnalysis students={students} hskLevel={classDoc?.hskLevel || 1} panel={panel} />
        </>
      )}

      {/* ── Student Drilldown Modal ── */}
      {selectedStudent && (
        <StudentDrilldown
          student={selectedStudent}
          onClose={() => setSelectedStudent(null)}
        />
      )}
    </div>
  );
}
