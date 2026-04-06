import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  createClass, getTeacherClasses, setClassCurriculum,
  getClassMemberships, getStudentSave,
} from '../firebase';

// ── Helpers ──────────────────────────────────────────────────────────────────

const SKILLS = ['recall', 'recognition', 'listening', 'production', 'phonetics'];
const SKILL_LABELS = { recall: 'Recall', recognition: 'Recognition', listening: 'Listening', production: 'Production', phonetics: 'Phonetics' };
const CURRICULUM_OPTIONS = [
  { value: null,  label: 'None' },
  { value: 'hsk1', label: 'HSK 1' },
  { value: 'hsk2', label: 'HSK 2' },
  { value: 'hsk3', label: 'HSK 3' },
];
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Derive student stats from a Firestore save document */
function parseStudentSave(save, displayName) {
  if (!save) return { displayName, wordsInMemory: 0, studyMinutesThisWeek: 0, weakestSkill: '—', lastActive: null };
  const srsMap = save.srsMap || {};
  const now = Date.now();

  let wordsInMemory = 0;
  const skillTotals = { recall: 0, recognition: 0, listening: 0 };
  const skillCounts = { recall: 0, recognition: 0, listening: 0 };

  for (const entry of Object.values(srsMap)) {
    if (!entry || entry.lastSeen <= 0) continue;
    let inMemory = false;
    for (const sk of ['recall', 'recognition', 'listening']) {
      const card = entry[sk];
      if (!card) continue;
      if ((card.interval || 0) > 0) inMemory = true;
      skillTotals[sk] += card.easeFactor || 2.5;
      skillCounts[sk] += 1;
    }
    if (inMemory) wordsInMemory++;
  }

  // Weakest = lowest average easeFactor (lower = harder for the student)
  let weakestSkill = '—';
  let lowestEase = Infinity;
  for (const sk of ['recall', 'recognition', 'listening']) {
    if (skillCounts[sk] === 0) continue;
    const avg = skillTotals[sk] / skillCounts[sk];
    if (avg < lowestEase) { lowestEase = avg; weakestSkill = SKILL_LABELS[sk]; }
  }

  return {
    displayName,
    wordsInMemory,
    studyMinutesThisWeek: save.weeklyMinutes || 0,
    weakestSkill,
    lastActive: save.timestamp ? new Date(save.timestamp) : null,
  };
}

function formatDate(date) {
  if (!date) return '—';
  const diff = Date.now() - date.getTime();
  if (diff < 60000) return 'just now';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  if (diff < ONE_WEEK_MS) return `${Math.floor(diff / 86400000)}d ago`;
  return date.toLocaleDateString();
}

function exportCSV(rows, className) {
  const header = ['Name', 'Study Min (week)', 'Words in Memory', 'Weakest Skill', 'Last Active'];
  const lines = [header, ...rows.map(r => [
    r.displayName,
    r.studyMinutesThisWeek,
    r.wordsInMemory,
    r.weakestSkill,
    r.lastActive ? r.lastActive.toISOString() : '',
  ])].map(cols => cols.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','));
  const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${className.replace(/\s+/g, '_')}_students.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Styles ────────────────────────────────────────────────────────────────────

const S = {
  overlay: {
    position: 'fixed', inset: 0, zIndex: 9000, overflow: 'auto',
    background: 'rgba(8,4,2,0.92)', backdropFilter: 'blur(8px)',
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    paddingTop: 'env(safe-area-inset-top, 0px)',
    paddingBottom: 'env(safe-area-inset-bottom, 0px)',
  },
  page: {
    width: '100%', maxWidth: 900, padding: '20px 16px 40px',
    boxSizing: 'border-box',
  },
  header: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 24,
  },
  title: {
    fontFamily: "'Cinzel', serif", color: '#c8a050',
    fontSize: 18, fontWeight: 700, margin: 0, letterSpacing: '0.06em',
  },
  closeBtn: {
    background: 'none', border: 'none', color: '#7a6a52',
    fontSize: 18, cursor: 'pointer', padding: 4,
  },
  sectionTitle: {
    fontFamily: "'Cinzel', serif", color: '#9a8a6a',
    fontSize: 12, fontWeight: 700, letterSpacing: '0.1em',
    textTransform: 'uppercase', margin: '0 0 12px',
  },
  card: {
    background: '#1a1008', border: '1px solid #3a2a1a', borderRadius: 12,
    padding: '16px 18px', marginBottom: 16,
  },
  classRow: {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
    gap: 16, flexWrap: 'wrap',
  },
  codeBig: {
    fontFamily: 'monospace', fontSize: 28, fontWeight: 700,
    color: '#c8a050', letterSpacing: '0.15em', cursor: 'pointer',
    userSelect: 'all',
  },
  codeHint: { fontSize: 10, color: '#5a4a38', marginTop: 2 },
  pill: (active) => ({
    display: 'inline-block', padding: '2px 10px', borderRadius: 999,
    fontSize: 11, fontWeight: 600,
    background: active ? 'rgba(200,160,80,0.15)' : 'rgba(42,28,14,0.5)',
    color: active ? '#c8a050' : '#5a4a38',
    border: `1px solid ${active ? 'rgba(200,160,80,0.3)' : '#2a1a0a'}`,
    cursor: 'pointer', transition: 'all 0.15s',
  }),
  inputSmall: {
    background: '#0f0a06', color: '#f0e6d3', border: '1px solid #3a2a1a',
    borderRadius: 6, padding: '6px 10px', fontSize: 13, outline: 'none',
    boxSizing: 'border-box',
  },
  btnPrimary: {
    background: '#7c5c28', color: '#f5e6d0', border: 'none',
    borderRadius: 8, padding: '8px 16px', fontSize: 12, fontWeight: 700,
    fontFamily: "'Cinzel', serif", letterSpacing: '0.05em',
    cursor: 'pointer', transition: 'opacity 0.15s',
  },
  btnGhost: {
    background: 'none', color: '#8a7a62', border: '1px solid #3a2a1a',
    borderRadius: 8, padding: '6px 12px', fontSize: 11,
    cursor: 'pointer', transition: 'opacity 0.15s',
  },
  table: {
    width: '100%', borderCollapse: 'collapse', fontSize: 13,
  },
  th: {
    textAlign: 'left', padding: '8px 10px', fontSize: 11,
    color: '#7a6a52', fontWeight: 600, letterSpacing: '0.04em',
    borderBottom: '1px solid #2a1a0a', cursor: 'pointer', userSelect: 'none',
    whiteSpace: 'nowrap',
  },
  td: {
    padding: '9px 10px', color: '#d4c4a0',
    borderBottom: '1px solid #1e1408', verticalAlign: 'middle',
  },
  emptyNote: { fontSize: 13, color: '#5a4a38', margin: '12px 0 0' },
};

// ── Sub-component: create class form ─────────────────────────────────────────

function CreateClassForm({ onCreated }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const uid = typeof window !== 'undefined' && window.__teacherUid;

  // uid is passed via prop instead
  return null; // rendered inline below
}

// ── Sub-component: students table ────────────────────────────────────────────

function StudentsTable({ students, loading, className }) {
  const [sortKey, setSortKey] = useState('displayName');
  const [sortAsc, setSortAsc] = useState(true);

  const sorted = useMemo(() => {
    const arr = [...students];
    arr.sort((a, b) => {
      let av = a[sortKey], bv = b[sortKey];
      if (av instanceof Date) av = av.getTime();
      if (bv instanceof Date) bv = bv.getTime();
      if (av == null) av = sortAsc ? Infinity : -Infinity;
      if (bv == null) bv = sortAsc ? Infinity : -Infinity;
      if (typeof av === 'string') return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
      return sortAsc ? av - bv : bv - av;
    });
    return arr;
  }, [students, sortKey, sortAsc]);

  const handleSort = (key) => {
    if (key === sortKey) setSortAsc(a => !a);
    else { setSortKey(key); setSortAsc(true); }
  };

  const cols = [
    { key: 'displayName', label: 'Name' },
    { key: 'studyMinutesThisWeek', label: 'Min this week' },
    { key: 'wordsInMemory', label: 'Words in memory' },
    { key: 'weakestSkill', label: 'Weakest skill' },
    { key: 'lastActive', label: 'Last active' },
  ];

  if (loading) return <p style={{ fontSize: 13, color: '#5a4a38', marginTop: 12 }}>Loading students…</p>;
  if (!students.length) return <p style={S.emptyNote}>No students yet — share the join code above.</p>;

  return (
    <>
      <div style={{ overflowX: 'auto', marginTop: 8 }}>
        <table style={S.table}>
          <thead>
            <tr>
              {cols.map(c => (
                <th key={c.key} style={S.th} onClick={() => handleSort(c.key)}>
                  {c.label}{sortKey === c.key ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((s, i) => (
              <tr key={i} style={{ background: i % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.015)' }}>
                <td style={S.td}>{s.displayName}</td>
                <td style={S.td}>{s.studyMinutesThisWeek ?? '—'}</td>
                <td style={S.td}>{s.wordsInMemory}</td>
                <td style={S.td}>{s.weakestSkill}</td>
                <td style={{ ...S.td, color: '#7a6a52' }}>{formatDate(s.lastActive)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
        <button style={S.btnGhost} onClick={() => exportCSV(sorted, className)}>
          ↓ Export CSV
        </button>
      </div>
    </>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function TeacherDashboard({ user, onClose }) {
  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [selectedClass, setSelectedClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [copied, setCopied] = useState(null);

  // Create class
  const [showCreate, setShowCreate] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [creating, setCreating] = useState(false);

  // Load teacher's classes
  useEffect(() => {
    if (!user) return;
    setClassesLoading(true);
    getTeacherClasses(user.uid)
      .then(cls => { setClasses(cls); setClassesLoading(false); })
      .catch(() => setClassesLoading(false));
  }, [user]);

  // Load students when a class is selected
  useEffect(() => {
    if (!selectedClass) return;
    setStudentsLoading(true);
    setStudents([]);
    getClassMemberships(selectedClass.id).then(async (members) => {
      const rows = await Promise.all(members.map(async (m) => {
        const save = await getStudentSave(m.uid).catch(() => null);
        return parseStudentSave(save, m.displayName || m.uid);
      }));
      setStudents(rows);
      setStudentsLoading(false);
    }).catch(() => setStudentsLoading(false));
  }, [selectedClass]);

  const handleCreate = useCallback(async () => {
    if (!newClassName.trim() || !user) return;
    setCreating(true);
    try {
      const cls = await createClass(user.uid, newClassName.trim());
      setClasses(prev => [...prev, { ...cls, studentCount: 0 }]);
      setNewClassName('');
      setShowCreate(false);
    } catch (e) {
      console.warn('createClass error:', e);
    } finally {
      setCreating(false);
    }
  }, [newClassName, user]);

  const handleCurriculumChange = useCallback(async (classId, value) => {
    const curriculum = value === '' ? null : value;
    try {
      await setClassCurriculum(classId, curriculum);
      setClasses(prev => prev.map(c => c.id === classId ? { ...c, curriculum } : c));
      if (selectedClass?.id === classId) setSelectedClass(prev => ({ ...prev, curriculum }));
    } catch (e) {
      console.warn('setClassCurriculum error:', e);
    }
  }, [selectedClass]);

  const copyCode = (code, classId) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(classId);
    setTimeout(() => setCopied(null), 1800);
  };

  return (
    <div style={S.overlay}>
      <div style={S.page}>
        {/* Header */}
        <div style={S.header}>
          <p style={S.title}>Teacher Dashboard</p>
          <button style={S.closeBtn} onClick={onClose}>✕</button>
        </div>

        {/* My Classes */}
        <div style={{ marginBottom: 32 }}>
          <p style={S.sectionTitle}>My Classes</p>
          {classesLoading && <p style={S.emptyNote}>Loading…</p>}

          {classes.map(cls => (
            <div
              key={cls.id}
              style={{
                ...S.card,
                borderColor: selectedClass?.id === cls.id ? 'rgba(200,160,80,0.4)' : '#3a2a1a',
                cursor: 'pointer',
              }}
              onClick={() => setSelectedClass(cls.id === selectedClass?.id ? null : cls)}
            >
              <div style={S.classRow}>
                {/* Left: name + code */}
                <div>
                  <p style={{ margin: '0 0 6px', color: '#d4c4a0', fontWeight: 600, fontSize: 15 }}>{cls.name}</p>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={S.codeBig} title="Click to copy" onClick={e => { e.stopPropagation(); copyCode(cls.code, cls.id); }}>
                      {cls.code}
                    </span>
                    <button
                      style={{ ...S.btnGhost, padding: '3px 10px', fontSize: 11 }}
                      onClick={e => { e.stopPropagation(); copyCode(cls.code, cls.id); }}
                    >
                      {copied === cls.id ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                  <p style={S.codeHint}>Share this code with students</p>
                </div>

                {/* Right: curriculum picker */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }} onClick={e => e.stopPropagation()}>
                  <label style={{ fontSize: 11, color: '#7a6a52' }}>Curriculum</label>
                  <select
                    style={{ ...S.inputSmall, minWidth: 110 }}
                    value={cls.curriculum ?? ''}
                    onChange={e => handleCurriculumChange(cls.id, e.target.value)}
                  >
                    {CURRICULUM_OPTIONS.map(o => (
                      <option key={String(o.value)} value={o.value ?? ''}>{o.label}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ))}

          {/* Create class */}
          {showCreate ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
              <input
                style={{ ...S.inputSmall, flex: 1 }}
                placeholder="Class name…"
                value={newClassName}
                autoFocus
                onChange={e => setNewClassName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handleCreate(); if (e.key === 'Escape') setShowCreate(false); }}
              />
              <button style={{ ...S.btnPrimary, opacity: creating ? 0.6 : 1 }} onClick={handleCreate} disabled={creating || !newClassName.trim()}>
                {creating ? '…' : 'Create'}
              </button>
              <button style={S.btnGhost} onClick={() => { setShowCreate(false); setNewClassName(''); }}>Cancel</button>
            </div>
          ) : (
            <button style={{ ...S.btnGhost, marginTop: 8 }} onClick={() => setShowCreate(true)}>
              + Create class
            </button>
          )}
        </div>

        {/* Students table */}
        {selectedClass && (
          <div>
            <p style={S.sectionTitle}>
              Students — {selectedClass.name}
              {students.length > 0 && <span style={{ color: '#5a4a38', fontWeight: 400 }}> ({students.length})</span>}
            </p>
            <div style={S.card}>
              <StudentsTable students={students} loading={studentsLoading} className={selectedClass.name} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
