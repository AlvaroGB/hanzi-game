// Full legal Mandarin syllable chart (toneless bases) — compact grid by initial.
// Colors reflect Tone Gym discrimination progress only (not chart preview taps).

import { useMemo, useState, useCallback } from 'react';
import {
  LEGAL_SYLLABLE_LIST,
  syllableChartRows,
  applyTone,
  foldSyllableKey,
  syllableAudioId,
} from '../constants/pinyinSyllables.js';
import { syllableStatus } from './phoneticsLedger.js';
import { INVENTORY_ACCENT, soundToInventory } from './inventoryStatus.js';

async function playSyllable(id) {
  if (!id) return false;
  try {
    const { speakSyllable } = await import('./audio.js');
    return !!(await speakSyllable(id));
  } catch {
    return false;
  }
}

// Same contour marks as the tone-pair grid on Sound Map.
const TONE_ARROW = {
  1: '→',
  2: '↗',
  3: '↺',
  4: '↘',
};

function accentFor(status) {
  return INVENTORY_ACCENT[soundToInventory(status)] || INVENTORY_ACCENT.unseen;
}

export default function SyllableChart({ isDesktop, compact = true }) {
  const rows = useMemo(() => syllableChartRows(), []);
  const [q, setQ] = useState('');
  const [tone, setTone] = useState(1);
  const [active, setActive] = useState(null);

  const needle = useMemo(() => foldSyllableKey(q), [q]);

  const matches = useCallback((base) => {
    if (!needle) return true;
    return foldSyllableKey(base).includes(needle);
  }, [needle]);

  const filteredCount = useMemo(() => {
    if (!needle) return LEGAL_SYLLABLE_LIST.length;
    return LEGAL_SYLLABLE_LIST.filter((s) => foldSyllableKey(s).includes(needle)).length;
  }, [needle]);

  const play = async (base) => {
    setActive(base);
    const id = syllableAudioId(base, tone);
    let ok = id ? await playSyllable(id) : false;
    if (!ok && tone !== 1) {
      const fallback = syllableAudioId(base, 1);
      if (fallback) await playSyllable(fallback);
    }
    // Preview only — no ledger write. Mastery comes from Tone Gym trials.
  };

  const chipH = compact ? 30 : 36;
  const chipMin = compact ? 40 : 48;
  const chipFs = compact ? 12 : 13;

  return (
    <div style={{ padding: isDesktop ? '0 0 8px' : '0 16px 12px' }}>
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center',
        marginBottom: 10,
      }}>
        <span className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 12 }}>
          {filteredCount === LEGAL_SYLLABLE_LIST.length
            ? `${filteredCount} legal`
            : `${filteredCount} of ${LEGAL_SYLLABLE_LIST.length}`}
        </span>
        <div className="mn-search" style={{ flex: '1 1 120px', minWidth: 100, maxWidth: 180 }}>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter… ma, nǚ, lv"
            aria-label="Filter syllables"
            style={{ width: '100%', height: 32 }}
          />
        </div>
        <div style={{ display: 'flex', gap: 4 }} role="group" aria-label="Display tone">
          {[1, 2, 3, 4].map((t) => {
            const on = tone === t;
            return (
              <button
                key={t}
                type="button"
                className="mn-pressable"
                onClick={() => setTone(t)}
                aria-label={`Tone ${t}`}
                aria-pressed={on}
                title={`Show tone ${t} on every syllable`}
                style={{
                  minWidth: 34, height: 32, padding: '0 10px',
                  display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 999,
                  fontSize: 17, fontWeight: 600, lineHeight: 1,
                  fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
                  // Stay pressed so the applied display tone is obvious
                  background: on
                    ? 'color-mix(in oklab, var(--mn-skill-phonetics) 22%, var(--mn-surface))'
                    : 'var(--mn-surface-2)',
                  color: on ? 'var(--mn-skill-phonetics)' : 'var(--mn-text-3)',
                  border: on
                    ? '1.5px solid color-mix(in oklab, var(--mn-skill-phonetics) 55%, transparent)'
                    : '1.5px solid transparent',
                  boxShadow: on
                    ? 'inset 0 1px 2px color-mix(in oklab, var(--mn-skill-phonetics) 18%, transparent)'
                    : undefined,
                }}
              >
                {TONE_ARROW[t]}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? 6 : 10 }}>
        {rows.map((row) => {
          const cells = row.cells.filter(matches);
          if (!cells.length) return null;
          return (
            <div
              key={row.initialKey || 'zero'}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
              }}
            >
              <span style={{
                fontFamily: 'var(--mn-font-mono)', fontSize: 11, fontWeight: 700,
                color: 'var(--mn-text-3)', width: 22, flexShrink: 0, paddingTop: 6,
                textAlign: 'right',
              }}>
                {row.initial}
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, flex: 1, minWidth: 0 }}>
                {cells.map((base) => {
                  const label = applyTone(base, tone);
                  const status = syllableStatus(base);
                  const accent = accentFor(status);
                  const dim = status === 'unseen';
                  const isOn = active === base;
                  return (
                    <button
                      key={base}
                      type="button"
                      className="mn-pressable"
                      onClick={() => play(base)}
                      title={`Play ${label} (preview — progress from Tone Gym)`}
                      aria-label={`Play ${label}`}
                      style={{
                        minWidth: chipMin, height: chipH, padding: '0 6px',
                        borderRadius: compact ? 8 : 'var(--mn-r-md)',
                        fontFamily: 'var(--mn-font-mono)', fontSize: chipFs, fontWeight: 600,
                        border: isOn
                          ? `1px solid color-mix(in oklab, var(--mn-skill-phonetics) 55%, transparent)`
                          : `0.5px solid color-mix(in oklab, ${accent} ${dim ? 20 : 42}%, transparent)`,
                        background: isOn
                          ? 'color-mix(in oklab, var(--mn-skill-phonetics) 12%, var(--mn-surface))'
                          : dim
                            ? 'var(--mn-surface-2)'
                            : `color-mix(in oklab, ${accent} 14%, var(--mn-surface))`,
                        color: isOn
                          ? 'var(--mn-skill-phonetics)'
                          : dim ? 'var(--mn-text-2)' : accent,
                        cursor: 'pointer',
                        opacity: dim && !isOn ? 0.75 : 1,
                        boxShadow: isOn
                          ? '0 0 0 1px color-mix(in oklab, var(--mn-skill-phonetics) 22%, transparent)'
                          : undefined,
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
