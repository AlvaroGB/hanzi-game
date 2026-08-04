// ── Grammar rules inventory ──────────────────────────────────────────────────
// Fourth Knowledge primitive: progressive HSK topic rules (word order, 是/很/吗,
// aspect, 把/被, …). Data: constants/hskGrammar.js. Unlock by words studied
// (same axis as the drill ladder). Sibling to Sounds / Characters / Meanings.

import { useMemo, useState } from 'react';
import HSK_GRAMMAR from '../constants/hskGrammar.js';
import { getItemsStudied } from './data.js';
import HelpTip from './HelpTip.jsx';
import { speakSentence } from './audio.js';

const HSK_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 1, label: 'HSK 1' },
  { key: 2, label: 'HSK 2' },
  { key: 3, label: 'HSK 3' },
];

export default function GrammarRules({ snapshot, isDesktop, onStudy }) {
  const studied = useMemo(
    () => getItemsStudied(snapshot?.srsMap || {}),
    [snapshot?.srsMap],
  );
  const [hskFilter, setHskFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);

  const rows = useMemo(() => {
    return HSK_GRAMMAR
      .filter((r) => hskFilter === 'all' || r.hsk === hskFilter)
      .map((r) => ({
        ...r,
        unlocked: studied >= (r.wordsRequired || 0),
      }));
  }, [hskFilter, studied]);

  const unlockedCount = useMemo(
    () => HSK_GRAMMAR.filter((r) => studied >= (r.wordsRequired || 0)).length,
    [studied],
  );

  const selected = useMemo(() => {
    if (selectedId) {
      const hit = rows.find((r) => r.id === selectedId);
      if (hit) return hit;
    }
    // Desktop: default to first unlocked (or first row) so the pane isn't empty.
    if (isDesktop) {
      return rows.find((r) => r.unlocked) || rows[0] || null;
    }
    return null;
  }, [selectedId, rows, isDesktop]);

  return (
    <div
      className="mn-stagger mn-inv mn-grammar"
      style={{
        padding: isDesktop ? 0 : '0 0 28px',
        minWidth: 0,
        width: '100%',
        height: isDesktop ? '100%' : undefined,
      }}
    >
      <div className="mn-inv-chrome" style={{ padding: isDesktop ? 0 : '12px 20px 0' }}>
        <div style={{
          display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px',
          marginBottom: 8,
        }}>
          <div className="mn-display" style={{
            display: 'inline-flex', alignItems: 'center', gap: 8,
            fontSize: isDesktop ? 28 : undefined,
          }}>
            Grammar rules
            <HelpTip title="Grammar rules">
              Patterns unlock as you study more words — same progress axis as
              drill unlocks. Tap a rule to see the pattern, tip, and examples.
              Study more vocabulary to open the next topics.
            </HelpTip>
          </div>
          <span className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 13 }}>
            {unlockedCount} / {HSK_GRAMMAR.length} open · {studied} words studied
          </span>
        </div>
        <div style={{
          display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: isDesktop ? 4 : 10,
        }}>
          {HSK_FILTERS.map((f) => {
            const on = hskFilter === f.key;
            return (
              <button
                key={String(f.key)}
                type="button"
                className="mn-pill mn-pressable"
                onClick={() => setHskFilter(f.key)}
                style={on ? {
                  background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
                  color: 'var(--mn-tint)',
                } : undefined}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mn-inv-body mn-grammar-body">
        <div className="mn-inv-main mn-grammar-list">
          {rows.length === 0 ? (
            <div className="mn-callout" style={{ color: 'var(--mn-text-3)', padding: isDesktop ? 12 : '12px 20px' }}>
              No rules in this filter.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: isDesktop ? 0 : '0 16px' }}>
              {rows.map((r) => {
                const active = selected?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    className="mn-row-tap mn-pressable"
                    onClick={() => setSelectedId(r.id)}
                    style={{
                      display: 'flex', alignItems: 'flex-start', gap: 12,
                      width: '100%', textAlign: 'left',
                      padding: '12px 14px', borderRadius: 14,
                      border: active
                        ? '0.5px solid color-mix(in oklab, var(--mn-tint) 40%, transparent)'
                        : '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
                      background: active
                        ? 'color-mix(in oklab, var(--mn-tint) 10%, var(--mn-surface))'
                        : 'var(--mn-surface-2)',
                      opacity: r.unlocked ? 1 : 0.72,
                    }}
                  >
                    <span style={{
                      flexShrink: 0, width: 36, height: 36, borderRadius: 10,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 12, fontWeight: 700,
                      fontFamily: 'var(--mn-font-mono)',
                      background: r.unlocked
                        ? 'color-mix(in oklab, var(--mn-tint) 14%, transparent)'
                        : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
                      color: r.unlocked ? 'var(--mn-tint)' : 'var(--mn-text-3)',
                    }}>
                      {r.unlocked ? r.hsk : '🔒'}
                    </span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <span style={{
                        display: 'block', fontWeight: 600, fontSize: 14,
                        color: 'var(--mn-text)', lineHeight: 1.3,
                      }}>
                        {r.title}
                      </span>
                      <span className="mn-caption" style={{
                        display: 'block', marginTop: 3, color: 'var(--mn-text-3)',
                        fontSize: 12, lineHeight: 1.35,
                      }}>
                        {r.unlocked
                          ? r.pattern
                          : `Opens at ${r.wordsRequired} words · HSK ${r.hsk}`}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(isDesktop || selected) && selected && (
          <aside className="mn-inv-rail mn-grammar-detail" style={{ padding: isDesktop ? 0 : '8px 16px 0' }}>
            {!isDesktop && (
              <button
                type="button"
                className="mn-pill mn-pressable"
                onClick={() => setSelectedId(null)}
                style={{ marginBottom: 10 }}
              >
                ← Back
              </button>
            )}
            <RuleDetail rule={selected} onStudy={onStudy} />
          </aside>
        )}
      </div>
    </div>
  );
}

function RuleDetail({ rule, onStudy }) {
  if (!rule) return null;
  const locked = !rule.unlocked;
  return (
    <div className="mn-card-lg" style={{
      padding: '18px 18px 20px',
      opacity: locked ? 0.9 : 1,
    }}>
      <div className="mn-eyebrow" style={{ marginBottom: 6 }}>
        HSK {rule.hsk}
        {locked ? ' · locked' : ''}
      </div>
      <div style={{
        fontSize: 18, fontWeight: 700, lineHeight: 1.3, color: 'var(--mn-text)',
        marginBottom: 10,
      }}>
        {rule.title}
      </div>

      {locked ? (
        <div style={{
          padding: '12px 14px', borderRadius: 12, marginBottom: 14,
          background: 'var(--mn-surface-2)',
          border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
        }}>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
            Opens after {rule.wordsRequired} words studied
          </div>
          <div className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 13, lineHeight: 1.4 }}>
            Keep studying meanings — this pattern unlocks automatically when you
            hit the milestone.
          </div>
          {onStudy && (
            <button
              type="button"
              className="mn-cta"
              style={{ width: '100%', height: 40, fontSize: 14, marginTop: 12 }}
              onClick={() => onStudy()}
            >
              Study now
            </button>
          )}
        </div>
      ) : (
        <>
          <div style={{
            padding: '10px 12px', borderRadius: 12, marginBottom: 12,
            background: 'color-mix(in oklab, var(--mn-tint) 8%, var(--mn-surface-2))',
            border: '0.5px solid color-mix(in oklab, var(--mn-tint) 22%, transparent)',
          }}>
            <div className="mn-eyebrow" style={{ marginBottom: 4, color: 'var(--mn-tint)' }}>Pattern</div>
            <div style={{
              fontFamily: 'var(--mn-font-mono)', fontSize: 14, fontWeight: 600,
              color: 'var(--mn-text)', lineHeight: 1.4,
            }}>
              {rule.pattern}
            </div>
          </div>

          <div className="mn-section-head" style={{ padding: 0, marginBottom: 6, fontSize: 12 }}>
            What it does
          </div>
          <div style={{ fontSize: 14, color: 'var(--mn-text-2)', lineHeight: 1.45, marginBottom: 14 }}>
            {rule.function}
          </div>

          <div className="mn-section-head" style={{ padding: 0, marginBottom: 6, fontSize: 12 }}>
            Tip
          </div>
          <div style={{ fontSize: 14, color: 'var(--mn-text)', lineHeight: 1.5, marginBottom: 16 }}>
            {rule.tip}
          </div>

          {Array.isArray(rule.examples) && rule.examples.length > 0 && (
            <>
              <div className="mn-section-head" style={{ padding: 0, marginBottom: 8, fontSize: 12 }}>
                Examples
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {rule.examples.map((ex, i) => (
                  <button
                    key={i}
                    type="button"
                    className="mn-pressable"
                    onClick={() => ex.zh && speakSentence(ex.zh)}
                    aria-label={ex.zh ? `Play: ${ex.zh}` : undefined}
                    style={{
                      display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                      gap: 3, width: '100%', textAlign: 'left',
                      padding: '10px 12px', borderRadius: 12,
                      background: 'var(--mn-surface-2)',
                      border: '0.5px solid color-mix(in oklab, var(--mn-text) 8%, transparent)',
                      cursor: 'pointer', color: 'inherit',
                    }}
                  >
                    <span className="mn-hanzi" style={{ fontSize: 17, lineHeight: 1.35 }}>{ex.zh}</span>
                    {ex.py && (
                      <span className="mn-mono mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>
                        {ex.py}
                      </span>
                    )}
                    {ex.en && (
                      <span style={{ fontSize: 13, color: 'var(--mn-text-3)', lineHeight: 1.4 }}>{ex.en}</span>
                    )}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
