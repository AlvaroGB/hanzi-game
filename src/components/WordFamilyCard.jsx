import React, { useState } from 'react';
import RatingButtons from './RatingButtons.jsx';
import { getShortWordTranslation, t } from '../utils/i18n.js';

// ── Word Family · Spot the Intruder ──────────────────────────────────────────
// Reading (读) + Recall (记) drill — semantic grouping awareness
// Accent: teal #5eead4
//
// Shows a mix of family members + intruders as tappable chips.
// User marks which ones don't belong, confirms, sees revealed feedback,
// then self-rates with the standard 4-button row.
//
// card props: _familyDef, _familyMembers (vocab[]), _intruders (vocab[]), _allItems (shuffled vocab[])

const TL = '#5eead4';          // teal accent
const TL_BG  = 'rgba(94,234,212,0.07)';
const TL_BD  = 'rgba(94,234,212,0.22)';
const TL_DIM = 'rgba(94,234,212,0.5)';
const UI_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export default function WordFamilyCard({ card, onResult, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
  const ratingOptions = [
    { value: 0, label: tt('Forgot'),  color: '#f87171', bg: 'rgba(248,113,113,0.10)', border: 'rgba(248,113,113,0.30)' },
    { value: 3, label: tt('Barely'),  color: '#fb923c', bg: 'rgba(251,146,60,0.10)',  border: 'rgba(251,146,60,0.30)'  },
    { value: 4, label: tt('Got it'),  color: '#4ade80', bg: 'rgba(74,222,128,0.10)',  border: 'rgba(74,222,128,0.30)'  },
    { value: 5, label: tt('Obvious'), color: '#60a5fa', bg: 'rgba(96,165,250,0.10)',  border: 'rgba(96,165,250,0.30)'  },
  ];
  const [markedIds, setMarkedIds] = useState(new Set());
  const [phase, setPhase]         = useState('marking'); // 'marking' | 'revealed'

  const familyDef     = card._familyDef;
  const familyMembers = card._familyMembers;
  const intruders     = card._intruders;
  const allItems      = card._allItems;

  const intruderIds     = new Set(intruders.map(v => v.id));
  const familyMemberIds = new Set(familyMembers.map(v => v.id));

  const toggleMark = (id) => {
    if (phase !== 'marking') return;
    setMarkedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ── Chip visual state ────────────────────────────────────────────────────
  const chipStyle = (item) => {
    const isIntruder = intruderIds.has(item.id);
    const isMarked   = markedIds.has(item.id);

    if (phase === 'marking') {
      return isMarked
        ? { bg: 'rgba(239,68,68,0.12)', border: '2px solid rgba(239,68,68,0.55)', color: '#f87171', strike: true }
        : { bg: TL_BG, border: `2px solid ${TL_BD}`, color: '#f5ede0', strike: false };
    }

    // revealed
    if (isIntruder && isMarked)   return { bg: 'rgba(239,68,68,0.13)',  border: '2px solid #ef4444',              color: '#f87171', icon: '✕', iconColor: '#f87171' };
    if (isIntruder && !isMarked)  return { bg: 'rgba(239,68,68,0.07)',  border: '2px solid rgba(239,68,68,0.6)', color: '#fca5a5', icon: '✕', iconColor: '#f87171', missed: true };
    if (!isIntruder && isMarked)  return { bg: 'rgba(245,158,11,0.10)', border: '2px solid #f59e0b',              color: '#fbbf24', icon: '⚠', iconColor: '#f59e0b' };
    return { bg: TL_BG, border: `2px solid ${TL_BD}`, color: TL, icon: '✓', iconColor: TL };
  };

  // ── Result summary ───────────────────────────────────────────────────────
  const foundCount    = intruders.filter(v => markedIds.has(v.id)).length;
  const totalInt      = intruders.length;
  const falsePosCount = familyMembers.filter(v => markedIds.has(v.id)).length;
  const perfect       = foundCount === totalInt && falsePosCount === 0;

  return (
    <div className="w-full flex flex-col items-center gap-3 md:gap-4">

      {/* ── Family header ── */}
      <div className="text-center">
        {/* Skill badge */}
        <div className="flex items-center justify-center gap-2 mb-1.5">
          <span style={{ fontSize: 'clamp(18px, 4vw, 22px)' }}>{familyDef.icon}</span>
          <span
            style={{
              fontFamily: UI_FONT,
              color: TL,
              fontSize: 'clamp(14px, 3.5vw, 17px)',
              fontWeight: 700,
              letterSpacing: '0.02em',
            }}
          >
            {familyDef.name}
          </span>
        </div>
        <p className="text-[12px] md:text-sm mt-1.5" style={{ color: 'rgba(240,230,211,0.78)', fontWeight: 500 }}>
          {phase === 'marking'
            ? tt("Tap words that don't belong")
            : null}
        </p>
      </div>

      {/* ── Word chip grid ── */}
      <div className="grid grid-cols-2 gap-2 w-full">
        {allItems.map(item => {
          const st      = chipStyle(item);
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
                      fontSize: '12px',
                      color: st.color,
                      opacity: 0.82,
                      display: 'block',
                      lineHeight: 1.25,
                      fontWeight: 500,
                    }}
                  >
                    {item.pinyin}
                  </span>
                  {phase === 'revealed' && (
                    <span
                      style={{
                        fontSize: '12px',
                        color: st.color,
                        opacity: 0.9,
                        display: 'block',
                        lineHeight: 1.3,
                        marginTop: '2px',
                        fontWeight: 500,
                      }}
                    >
                      {getShortWordTranslation(item, uiLanguage)}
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
          className="px-8 py-2.5 rounded-2xl font-bold transition-all duration-150 hover:brightness-110 active:scale-95 mt-1"
          style={{
            background: TL_BG,
            border: `1px solid ${TL_BD}`,
            color: TL,
            fontFamily: UI_FONT,
            fontSize: '15px',
            letterSpacing: '0.02em',
          }}
        >
          {tt('Confirm →')}
        </button>
      )}

      {/* ── Result summary + rating (revealed phase) ── */}
      {phase === 'revealed' && (
        <>
          <div className="text-center">
            <p
              style={{
                fontWeight: 600,
                fontSize: '13px',
                color: perfect ? TL : '#f59e0b',
                marginBottom: '4px',
              }}
            >
              {perfect
                ? `✓ 正确 · ${tt(totalInt > 1 ? 'All {count} intruders found!' : 'All {count} intruder found!', { count: totalInt })}`
                : `${tt(totalInt > 1 ? 'Found {found}/{total} intruders' : 'Found {found}/{total} intruder', { found: foundCount, total: totalInt })}${falsePosCount > 0 ? ` · ${tt(falsePosCount > 1 ? '{count} false positives' : '{count} false positive', { count: falsePosCount })}` : ''}`}
            </p>
            <p className="text-[11px] md:text-sm" style={{ color: 'rgba(240,230,211,0.7)', lineHeight: 1.5 }}>
              {familyDef.name}: {familyMembers.map(v => v.hanzi).join(' · ')}
            </p>
          </div>

          <RatingButtons options={ratingOptions} onRate={onResult} />
        </>
      )}
    </div>
  );
}
