// ── Sounds — first-class ear-training home ───────────────────────────────────
// Hosts the Sound Map (tones, initials, finals, pairs). Full syllable chart is
// opt-in (collapsed by default). Title, map, and syllables share one centered
// reading column so they line up with each other and the Your-ear rail.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import SoundMap from './SoundMap.jsx';
import SyllableChart from './SyllableChart.jsx';
import HelpTip from './HelpTip.jsx';
import InventoryLegend from './InventoryLegend.jsx';
import { masterySummary, takeSuggestions, TONE_GYM_UNITS, unitProgress, consumeSuggestion } from './phoneticsLedger.js';
import { SOUND_SETS, CONTOUR, patternLabel } from '../constants/toneDrills.js';
import { LEGAL_SYLLABLE_LIST } from '../constants/pinyinSyllables.js';
import { useUiLanguage } from './useUiLanguage.js';
import KnowledgeLenses from './KnowledgeLenses.jsx';
import PageHeader from './PageHeader.jsx';
import SoundMapDetail from './SoundMapDetail.jsx';
import { KnowledgeTabAction } from './KnowledgeDetail.jsx';

function reinforceLabel(key) {
  if (!key) return 'sounds';
  if (key.startsWith('c:')) {
    const set = SOUND_SETS.find((s) => s.id === key.slice(2));
    return set ? set.note : key.slice(2);
  }
  if (key.startsWith('tone:')) {
    const n = key.slice(5);
    return `${CONTOUR[n] || n} tone`;
  }
  if (key.startsWith('pair:')) return patternLabel(key.slice(5));
  return key;
}

export default function Sounds({ isDesktop, onToneGym, overlayOpen = false, onSelectLens = null }) {
  const { t } = useUiLanguage();
  // Fresh read on each visit (Tone Gym updates ledger while overlay is open).
  const summary = useMemo(() => masterySummary(), [overlayOpen]);
  const units = useMemo(
    () => TONE_GYM_UNITS.map((u) => ({ ...u, ...unitProgress(u.id) })),
    [overlayOpen],
  );
  const suggestions = useMemo(() => takeSuggestions().slice().reverse().slice(0, 3), []);
  const nextLabel = summary.nextUnits?.length
    ? summary.nextUnits.map((id) => TONE_GYM_UNITS.find((u) => u.id === id)?.label || id).join(' · ')
    : null;
  // Syllable chart is dense preview reference — collapsed until asked for.
  const [syllablesOpen, setSyllablesOpen] = useState(false);
  // Mobile: full “Your ear” card lives in a sheet so the map owns the viewport.
  const [earOpen, setEarOpen] = useState(false);
  // Tapping a map tile opens its detail (hear it, accuracy, examples) — the
  // session starts only from "Practise this sound".
  const [soundSel, setSoundSel] = useState(null); // { sel } | null
  const practiseSound = (key) => {
    setSoundSel(null);
    if (overlayOpen) return;
    try { if (key) consumeSuggestion(key); } catch { /* */ }
    onToneGym?.({ focus: key });
  };
  const closeSound = useCallback(() => setSoundSel(null), []);
  const soundDetail = soundSel ? (
    <SoundMapDetail
      sel={soundSel.sel}
      isDesktop={isDesktop}
      onClose={closeSound}
      onPractise={practiseSound}
    />
  ) : null;
  const helpCopy = t('Tap any tile (tones, initials, endings, pairs) to hear it and see how you’re doing; Practise this sound opens Tone gym on it. Arrows = contours; highlighted pair = third-tone sandhi. Open All possible syllables for audio preview of every base — colours there update from Tone gym answers, not browsing.');
  const tabAction = (
    <KnowledgeTabAction
      label={t('Continue Tone gym')}
      onClick={onToneGym ? () => onToneGym() : null}
      disabled={overlayOpen}
    />
  );

  // Phone toolbar: the ear sheet. Tone gym itself is the tab-level action in
  // the header (same place on every Knowledge lens).
  const mobileActions = (
    <button
      type="button"
      className="mn-inv-btn mn-pressable"
      data-testid="sounds-ear-btn"
      onClick={() => setEarOpen(true)}
      style={{ height: 44, minHeight: 44, fontVariantNumeric: 'tabular-nums' }}
    >
      {t('Your ear')} {summary.passed}/{summary.total}
    </button>
  );

  const rail = (
    <>
      <div className="mn-card" style={{ padding: '12px 14px' }}>
        <div className="mn-eyebrow" style={{ marginBottom: 8 }}>Your ear</div>
        <div style={{
          fontSize: 24, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
          color: summary.mastered ? 'var(--mn-success)' : 'var(--mn-skill-phonetics)',
          lineHeight: 1.1,
        }}>
          {summary.passed}
          <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--mn-text-3)' }}>
            {' '}/ {summary.total}
          </span>
        </div>
        <div className="mn-callout" style={{ color: 'var(--mn-text-3)', marginTop: 2, fontSize: 12 }}>
          {summary.mastered ? 'All units passed' : 'Units passed'}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10 }}>
          {units.map((u) => {
            const pct = u.totalElements ? u.passedElements / u.totalElements : 0;
            return (
              <div key={u.id}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span className="mn-callout" style={{ color: 'var(--mn-text-2)', fontWeight: 600, fontSize: 12 }}>{u.label}</span>
                  <span className="mn-callout" style={{
                    fontFamily: 'var(--mn-font-mono)', fontSize: 11,
                    color: u.passed ? 'var(--mn-success)' : 'var(--mn-text-3)',
                  }}>
                    {u.passedElements}/{u.totalElements}
                  </span>
                </div>
                <div style={{
                  height: 4, borderRadius: 99,
                  background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%', width: `${Math.round(pct * 100)}%`, borderRadius: 99,
                    background: u.passed ? 'var(--mn-success)' : 'var(--mn-skill-phonetics)',
                  }} />
                </div>
              </div>
            );
          })}
          {/* Bases sticky-passed via Tone Gym trials (not chart preview taps) */}
          {(() => {
            const passed = summary.syllablesPassed ?? summary.syllablesHeard ?? 0;
            const total = summary.syllablesTotal || 1;
            const pct = total ? passed / total : 0;
            const done = total > 0 && passed >= total;
            return (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                  <span className="mn-callout" style={{ color: 'var(--mn-text-2)', fontWeight: 600, fontSize: 12 }}>
                    Syllables
                  </span>
                  <span className="mn-callout" style={{
                    fontFamily: 'var(--mn-font-mono)', fontSize: 11,
                    color: done ? 'var(--mn-success)' : 'var(--mn-text-3)',
                  }}>
                    {passed}/{total}
                  </span>
                </div>
                <div style={{
                  height: 4, borderRadius: 99,
                  background: 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    height: '100%', width: `${Math.round(pct * 100)}%`, borderRadius: 99,
                    background: done ? 'var(--mn-success)' : 'var(--mn-skill-phonetics)',
                  }} />
                </div>
              </div>
            );
          })()}
        </div>
        {nextLabel && !summary.mastered && (
          <div className="mn-callout" style={{ marginTop: 8, color: 'var(--mn-text-3)', fontSize: 12 }}>
            Next: {nextLabel}
          </div>
        )}
      </div>

      {suggestions.length > 0 && (
        <div className="mn-card" style={{ padding: '12px 14px' }}>
          <div className="mn-eyebrow" style={{ marginBottom: 8 }}>Reinforce</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {suggestions.map((s) => (
              <button
                key={s.key}
                type="button"
                className="mn-row-tap mn-pressable"
                data-testid="sounds-reinforce-row"
                disabled={overlayOpen}
                onClick={() => {
                  try { consumeSuggestion(s.key); } catch { /* */ }
                  onToneGym?.({ focus: s.key });
                }}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 12px', borderRadius: 10, textAlign: 'left', width: '100%',
                  minHeight: 44, height: 44, boxSizing: 'border-box',
                  border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
                  background: 'var(--mn-surface-2)', cursor: 'pointer',
                }}
              >
                <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--mn-skill-phonetics)' }}>
                  {reinforceLabel(s.key)}
                </span>
                <span className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 12 }}>Train ›</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div
      className="mn-stagger mn-inv"
      style={{
        padding: isDesktop ? 0 : '0 0 12px',
        minWidth: 0,
        width: '100%',
        height: isDesktop ? '100%' : undefined,
      }}
    >
      {onSelectLens && (
        <div className="mn-inv-chrome mn-knowledge-chrome mn-kn-head">
          <PageHeader
            title={t('Knowledge')}
            actions={(
              <>
                {tabAction}
                <HelpTip title={t('Sounds')}>{helpCopy}</HelpTip>
              </>
            )}
          />
          <div className="mn-inv-title-row">
            <KnowledgeLenses
              active="sounds"
              onSelect={onSelectLens}
              end={isDesktop ? <InventoryLegend domain="sounds" /> : null}
            />
          </div>
          {!isDesktop && (
            <div className="mn-inv-toolbar-compact">{mobileActions}</div>
          )}
        </div>
      )}
      <div className={`mn-inv-body mn-sounds-body${syllablesOpen ? ' is-syllables-open' : ''}${!isDesktop ? ' is-mobile-compact' : ''}${isDesktop && soundSel ? ' mn-kd-split' : ''}`}>
        <div className="mn-inv-main mn-sounds-main">
          <div className="mn-sounds-map-stage">
            {/* Tour spotlight targets the content column, not the full-height
                stage (which uses justify-content:center and leaves empty air). */}
            <div className="mn-sounds-map-col" data-tour="sounds-map">
              {!onSelectLens && (
              <header className="mn-sounds-head">
                <div className="mn-sounds-title-row">
                  {!onSelectLens && (
                    <div className="mn-display" style={{
                      display: 'inline-flex', alignItems: 'center', gap: 8,
                      fontSize: isDesktop ? 28 : 22, lineHeight: 1.15,
                    }}>
                      {t('Sounds')}
                      <HelpTip title={t('Sounds')}>{helpCopy}</HelpTip>
                    </div>
                  )}
                  {!onSelectLens && (
                    <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center' }}>{tabAction}</div>
                  )}
                  {!isDesktop && !onSelectLens && (
                    <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', alignItems: 'center' }}>
                      {mobileActions}
                    </div>
                  )}
                </div>
                {isDesktop && !onSelectLens && <InventoryLegend domain="sounds" />}
              </header>
              )}

              <SoundMap
                onSelect={(sel) => { if (!overlayOpen) setSoundSel({ sel }); }}
                // key|glyph: an initial pair (b·p) shares one Tone gym key.
                selectedKey={isDesktop && soundSel ? `${soundSel.sel.key}|${soundSel.sel.glyph}` : null}
                isDesktop={isDesktop}
                compact
              />

              <div className="mn-sounds-syllables">
                <button
                  type="button"
                  className="mn-sounds-syllables-toggle mn-pressable"
                  aria-expanded={syllablesOpen}
                  onClick={() => setSyllablesOpen((v) => !v)}
                >
                  <span className="mn-sounds-syllables-toggle-text">
                    <span className="mn-sounds-syllables-title">All possible syllables</span>
                    <span className="mn-callout" style={{ color: 'var(--mn-text-3)', fontSize: 12 }}>
                      {LEGAL_SYLLABLE_LIST.length} bases · preview · progress from Tone gym
                    </span>
                  </span>
                  <span className="mn-sounds-syllables-chevron" aria-hidden="true">
                    {syllablesOpen ? '▾' : '▸'}
                  </span>
                </button>
                {syllablesOpen && (
                  <div className="mn-sounds-syllables-panel">
                    <SyllableChart isDesktop={isDesktop} compact />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        {/* Desktop: a tile's detail takes the Your-ear rail's column (same
            side pane as every Knowledge lens); ✕ brings the rail back. */}
        {isDesktop && !soundSel && (
          <aside className="mn-inv-rail mn-sounds-rail" style={{ padding: 0 }}>
            {rail}
          </aside>
        )}
        {isDesktop && soundDetail}
      </div>

      {!isDesktop && soundDetail}

      {earOpen && !isDesktop && (
        <SoundsEarSheet onClose={() => setEarOpen(false)} rail={rail} />
      )}
    </div>
  );
}

function SoundsEarSheet({ onClose, rail }) {
  const { t } = useUiLanguage();
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); onClose?.(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 40,
        background: 'rgba(0,0,0,0.32)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        animation: 'mn-fade-up 200ms ease-out',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Your ear"
        onClick={(e) => e.stopPropagation()}
        className="mn-card-lg mn-sheet"
        style={{
          maxWidth: 640,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          borderBottomLeftRadius: 0,
          borderBottomRightRadius: 0,
          boxShadow: 'var(--mn-shadow-3)',
        }}
      >
        <div className="mn-sheet-chrome">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
            <div style={{
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="mn-title-3" style={{ flex: 1 }}>Your ear</div>
            <button type="button" onClick={onClose} aria-label={t('Close')}
              className="mn-sheet-close mn-pressable">✕</button>
          </div>
        </div>
        <div className="mn-sheet-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rail}
          <button type="button" className="mn-cta" onClick={onClose} style={{ marginTop: 4 }}>{t('Done')}</button>
        </div>
      </div>
    </div>,
    document.querySelector('.mn-root') || document.body,
  );
}
