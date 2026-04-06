import React, { useState, useMemo } from 'react';
import RatingButtons from './RatingButtons.jsx';

const BG_CHARS = '龙風雲山水火木金土日月星國字書道學問心力美善真'.split('');

// ── Word Family · Spot the Intruder ───────────────────────────────────────────
// Shows a mix of family members + intruders as tappable chips.
// User marks which ones don't belong, confirms, sees revealed feedback,
// then self-rates with the standard 4-button row.
//
// card props: _familyDef, _familyMembers (vocab[]), _intruders (vocab[]), _allItems (shuffled vocab[])

const RATING_OPTIONS = [
  { value: 0, label: 'Forgot',  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
  { value: 3, label: 'Barely',  color: '#fb923c', bg: 'rgba(251,146,60,0.10)',  border: 'rgba(251,146,60,0.30)'  },
  { value: 4, label: 'Got it',  color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
  { value: 5, label: 'Obvious', color: '#60a5fa', bg: 'rgba(96,165,250,0.10)',  border: 'rgba(96,165,250,0.30)'  },
];

export default function WordFamilyCard({ card, onResult }) {
  const [markedIds, setMarkedIds] = useState(new Set());
  const [phase, setPhase]         = useState('marking'); // 'marking' | 'revealed'
  const bgChar = useMemo(() => BG_CHARS[Math.floor(Math.random() * BG_CHARS.length)], []);

  const familyDef     = card._familyDef;
  const familyMembers = card._familyMembers; // vocab objects that belong
  const intruders     = card._intruders;     // vocab objects that are intruders
  const allItems      = card._allItems;      // shuffled mix shown to user

  const intruderIds      = new Set(intruders.map(v => v.id));
  const familyMemberIds  = new Set(familyMembers.map(v => v.id));

  const toggleMark = (id) => {
    if (phase !== 'marking') return;
    setMarkedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ── Chip visual state ──────────────────────────────────────────────────────
  const chipStyle = (item) => {
    const isIntruder = intruderIds.has(item.id);
    const isMarked   = markedIds.has(item.id);

    if (phase === 'marking') {
      return isMarked
        ? { bg: 'rgba(239,68,68,0.12)', border: '2px solid rgba(239,68,68,0.55)', color: '#f87171', strike: true }
        : { bg: 'rgba(217,169,78,0.07)', border: '2px solid rgba(217,169,78,0.22)', color: '#f5ede0', strike: false };
    }

    // revealed
    if (isIntruder && isMarked)   return { bg: 'rgba(239,68,68,0.13)',  border: '2px solid #ef4444',              color: '#f87171', icon: '✕', iconColor: '#f87171' };  // correctly found
    if (isIntruder && !isMarked)  return { bg: 'rgba(239,68,68,0.07)',  border: '2px solid rgba(239,68,68,0.6)', color: '#fca5a5', icon: '✕', iconColor: '#f87171', missed: true }; // missed intruder
    if (!isIntruder && isMarked)  return { bg: 'rgba(245,158,11,0.10)', border: '2px solid #f59e0b',              color: '#fbbf24', icon: '⚠', iconColor: '#f59e0b' };  // false positive
    return { bg: 'rgba(16,185,129,0.08)', border: '2px solid rgba(16,185,129,0.45)', color: '#34d399', icon: '✓', iconColor: '#34d399' }; // correct family member
  };

  // ── Result summary ─────────────────────────────────────────────────────────
  const foundCount    = intruders.filter(v => markedIds.has(v.id)).length;
  const totalInt      = intruders.length;
  const falsePosCount = familyMembers.filter(v => markedIds.has(v.id)).length;
  const perfect       = foundCount === totalInt && falsePosCount === 0;

  return (
    <div className="w-full flex flex-col items-center gap-3 md:gap-4 relative">

      {/* Decorative background character */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden" aria-hidden="true">
        <span style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(120px,28vw,190px)', color: 'rgba(217,169,78,0.030)', lineHeight: 1, userSelect: 'none' }}>{bgChar}</span>
      </div>

      {/* ── Zone label + family header ── */}
      <div className="text-center relative z-10">
        <span
          className="inline-block text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full mb-2"
          style={{ background: 'rgba(217,169,78,0.10)', color: 'rgba(217,169,78,0.65)', border: '1px solid rgba(217,169,78,0.22)', fontFamily: "'Cinzel', serif", letterSpacing: '0.1em' }}
        >
          Word Family · 词族
        </span>
        <div className="flex items-center justify-center gap-2 mb-0.5">
          <span style={{ fontSize: 'clamp(18px, 4vw, 22px)' }}>{familyDef.icon}</span>
          <span
            style={{
              fontFamily: "'Cinzel', serif",
              color: '#d9a94e',
              fontSize: 'clamp(13px, 3.5vw, 17px)',
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            {familyDef.name}
          </span>
        </div>
        <p className="text-stone-500 text-xs md:text-sm">
          {phase === 'marking'
            ? 'Tap the words that don\'t belong · 找出入侵者'
            : 'Revealed · 答案揭晓'}
        </p>
      </div>

      {/* ── Word chip grid ── */}
      <div className="grid grid-cols-2 gap-2 w-full relative z-10">
        {allItems.map(item => {
          const st       = chipStyle(item);
          const isMarked = markedIds.has(item.id);
          const isIntruder = intruderIds.has(item.id);

          return (
            <button
              key={item.id}
              onClick={() => toggleMark(item.id)}
              disabled={phase === 'revealed'}
              className="rounded-xl px-3 py-2.5 text-left transition-all duration-200 active:scale-95"
              style={{
                background: st.bg,
                border: st.border,
                cursor: phase === 'revealed' ? 'default' : 'pointer',
                opacity: phase === 'revealed' && st.missed ? 0.9 : 1,
              }}
            >
              <div className="flex items-start justify-between gap-1">
                <div className="min-w-0">
                  <span
                    style={{
                      fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
                      fontSize: 'clamp(20px, 5vw, 28px)',
                      color: st.color,
                      textDecoration:
                        (phase === 'marking' && isMarked) ||
                        (phase === 'revealed' && isIntruder)
                          ? 'line-through'
                          : 'none',
                      lineHeight: 1.1,
                      display: 'block',
                    }}
                  >
                    {item.hanzi}
                  </span>
                  <span
                    style={{
                      fontSize: '11px',
                      color: st.color,
                      opacity: 0.65,
                      display: 'block',
                      lineHeight: 1.2,
                    }}
                  >
                    {item.pinyin}
                  </span>
                  {phase === 'revealed' && (
                    <span
                      style={{
                        fontSize: '10px',
                        color: st.color,
                        opacity: 0.75,
                        display: 'block',
                        lineHeight: 1.2,
                        marginTop: '2px',
                      }}
                    >
                      {item.english?.split(/[,;]/)[0].trim()}
                    </span>
                  )}
                </div>
                {phase === 'revealed' && st.icon && (
                  <span style={{ color: st.iconColor, fontSize: '13px', flexShrink: 0, marginTop: '2px', fontWeight: 700 }}>
                    {st.icon}
                  </span>
                )}
                {phase === 'marking' && isMarked && (
                  <span style={{ color: '#f87171', fontSize: '12px', flexShrink: 0, marginTop: '2px', fontWeight: 700 }}>✕</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* ── Confirm button (marking phase, only when something is marked) ── */}
      {phase === 'marking' && markedIds.size > 0 && (
        <button
          onClick={() => setPhase('revealed')}
          className="px-8 py-2.5 rounded-2xl font-bold transition-all duration-150 hover:brightness-110 active:scale-95 mt-1 relative z-10"
          style={{
            background: 'rgba(217,169,78,0.14)',
            border: '1px solid rgba(217,169,78,0.40)',
            color: '#d9a94e',
            fontFamily: "'Cinzel', serif",
            fontSize: '14px',
            letterSpacing: '0.05em',
          }}
        >
          Confirm →
        </button>
      )}

      {/* ── Result summary + rating (revealed phase) ── */}
      {phase === 'revealed' && (
        <div className="w-full relative z-10">
          <div className="text-center mb-3">
            <p
              style={{
                fontWeight: 600,
                fontSize: '13px',
                color: perfect ? '#34d399' : '#f59e0b',
                marginBottom: '4px',
                fontFamily: "'Cinzel', serif",
                letterSpacing: '0.04em',
              }}
            >
              {perfect
                ? `✓ 正确 · All ${totalInt} intruder${totalInt > 1 ? 's' : ''} found!`
                : `Found ${foundCount}/${totalInt} intruder${totalInt > 1 ? 's' : ''}${falsePosCount > 0 ? ` · ${falsePosCount} false positive${falsePosCount > 1 ? 's' : ''}` : ''}`}
            </p>
            <p className="text-stone-600 text-[10px] md:text-xs">
              {familyDef.name}: {familyMembers.map(v => v.hanzi).join(' · ')}
            </p>
          </div>

          <RatingButtons options={RATING_OPTIONS} onRate={onResult} />
        </div>
      )}
    </div>
  );
}
