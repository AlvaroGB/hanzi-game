// ── Sound Map: phonetic inventory + progress ─────────────────────────────────
// Tones, initials, finals, tone-pairs — compact tiles for the Sounds inventory.

import { createContext, useContext } from 'react';
import { soundMapModel } from './phoneticsLedger.js';
import { SOUND_SETS, SYLLABLES, TONE_PAIRS, CONTOUR, patternLabel, patternArrows } from '../constants/toneDrills.js';
import { parseSyllable } from './pinyinTone.js';
import { INVENTORY_ACCENT, soundToInventory } from './inventoryStatus.js';
import { TONE_KEY, toneMarkArrow, toneName, pairMarks } from './toneNotation.js';

// Dynamic so SoundMap never pulls audio.js → Study's shared chunk on Sounds open.
function playSyllable(id) {
  if (!id) return;
  import('./audio.js').then((m) => m.speakSyllable?.(id)).catch(() => {});
}

function accentForSoundStatus(status) {
  return INVENTORY_ACCENT[soundToInventory(status)] || INVENTORY_ACCENT.unseen;
}

// Citation tones 1–4 use a single-syllable sample (mā/má/mǎ/mà). Neutral has no
// isolated baked clip — training opens pair drills with a light second syllable
// (妈妈 / 爸爸 / 朋友…), same as tapping any other tone opens Tone Gym.
const TONE_TILES = [
  { tone: 1, id: 'ma1' },
  { tone: 2, id: 'ma2' },
  { tone: 3, id: 'ma3' },
  { tone: 4, id: 'ma4' },
  { tone: 0, id: null },
];

const NEUTRAL_PAIR_PATTERNS = ['1-0', '2-0', '3-0', '4-0'];

/** Aggregate status of neutral-ending tone pairs for the · tile. */
function neutralToneStatus(pairs) {
  const statuses = (pairs || [])
    .filter((p) => NEUTRAL_PAIR_PATTERNS.includes(p.pattern))
    .map((p) => p.status);
  if (!statuses.length) return 'unseen';
  if (statuses.includes('weak')) return 'weak';
  if (statuses.includes('learning')) return 'learning';
  if (statuses.includes('heard')) return 'heard';
  if (statuses.every((s) => s === 'unseen')) return 'unseen';
  if (statuses.every((s) => s === 'passed')) return 'passed';
  return 'learning';
}

const FIRST_TONES = [1, 2, 3, 4];
const SECOND_TONES = [1, 2, 3, 4, 0];

function pairGlyph(a, b, { spoken = false } = {}) {
  return patternArrows(`${a}-${b}`, { spoken });
}

/**
 * Sandhi tile: written contours → spoken contours.
 * Separator is a small “as” chip — not a tone arrow (→ ↗ ↺ ↘) and easier to spot
 * than a thin › chevron.
 */
function SandhiGlyph({ written, spoken, compact }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: compact ? 5 : 7,
      letterSpacing: 0, lineHeight: 1.15,
    }}>
      <span style={{ letterSpacing: '0.06em' }}>{written}</span>
      <span
        aria-hidden
        title="spoken as"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: compact ? '1px 5px' : '2px 6px',
          borderRadius: 999,
          fontSize: compact ? 9 : 10,
          fontWeight: 700,
          letterSpacing: '0.04em',
          lineHeight: 1.2,
          textTransform: 'lowercase',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
          color: 'var(--mn-warn)',
          background: 'color-mix(in oklab, var(--mn-warn) 18%, var(--mn-surface))',
          border: '0.5px solid color-mix(in oklab, var(--mn-warn) 45%, transparent)',
          flexShrink: 0,
        }}
      >as</span>
      <span style={{ letterSpacing: '0.06em' }}>{spoken}</span>
    </span>
  );
}

/** 3-3 is written as third+third but spoken rising+dipping (sandhi). */
function isSandhiPair(a, b) {
  return a === 3 && b === 3;
}

function initialSampleId(initial, contrasts) {
  for (const key of contrasts) {
    const set = SOUND_SETS.find((s) => s.id === key.slice(2));
    if (!set) continue;
    for (const id of set.options) {
      const syl = SYLLABLES[id];
      if (syl && parseSyllable(syl.pinyin).initial === initial) return id;
    }
  }
  return null;
}

function setSampleId(setId) {
  const set = SOUND_SETS.find((s) => s.id === setId);
  return set?.options?.[0] || null;
}

function pairSampleId(pattern) {
  const w = TONE_PAIRS.find((p) => p.pattern === pattern);
  return w ? `pair-${w.id}` : null;
}

// Plain labels for final contrasts — no “retroflex / -an vs” jargon; room to read.
const FINAL_PLAIN = {
  'an-ang': 'an · ang',
  'en-eng': 'en · eng',
  'in-ing': 'in · ing',
  'u-v': 'u · ü',
  'ao-ou': 'ao · ou',
  'ian-iang': 'ian · iang',
  'i-retroflex': 'shi · xi',
  'e-o': 'e · uo',
  'ie-ue': 'ie · üe',
  // Expert-backed gap set (nasals + glides)
  'an-en': 'an · en',
  'ang-eng': 'ang · eng',
  'ai-ei': 'ai · ei',
  'uan-uang': 'uan · uang',
  'eng-ong': 'eng · ong',
  'iu-ou': 'iu · ou',
  'iao-iu': 'iao · iu',
  'un-un-front': 'un · ün',
};

function plainFinalLabel(id, fallbackNote) {
  if (FINAL_PLAIN[id]) return FINAL_PLAIN[id];
  return String(fallbackNote || id)
    .replace(/-/g, '')
    .replace(/\s*vs\s*/gi, ' · ')
    .trim();
}

/**
 * Ending contrast chip — fills its grid cell (same full-width feel as tone pairs).
 * Tap plays a sample; train opens Tone Gym focused on that pair.
 */
function FinalContrastChip({
  label, status, sampleId, trainKey, onTrain, onSelect, detail, compact,
}) {
  const accent = accentForSoundStatus(status);
  const dim = status === 'unseen';
  const canSelect = !!(onSelect && detail);
  const selectedKey = useContext(SelectedSoundContext);
  const selected = canSelect && selectedKey != null && selectedKey === `${detail.key}|${detail.glyph}`;
  const canTrain = !canSelect && !!(trainKey && onTrain);
  const canPlay = !!sampleId;
  const a11y = label;

  const onActivate = (e) => {
    if (canSelect) onSelect(detail, e?.currentTarget?.getBoundingClientRect?.() || null);
    else if (canTrain) onTrain(trainKey);
    else if (canPlay) playSyllable(sampleId);
  };

  return (
    <button
      type="button"
      className="mn-row-tap mn-pressable"
      onClick={onActivate}
      disabled={!canSelect && !canTrain && !canPlay}
      aria-label={canSelect ? a11y : canTrain ? `Train ${a11y}` : `Play ${a11y}`}
      aria-haspopup={canSelect ? 'dialog' : undefined}
      aria-current={selected ? 'true' : undefined}
      title={canSelect ? undefined : canTrain ? `Train ${a11y}` : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0,
        width: '100%',
        minWidth: 0,
        minHeight: compact ? 36 : 42,
        padding: compact ? '7px 8px' : '9px 10px',
        textAlign: 'center',
        borderRadius: compact ? 10 : 12,
        background: dim
          ? 'var(--mn-surface-2)'
          : `color-mix(in oklab, ${accent} 12%, var(--mn-surface))`,
        border: `0.5px solid color-mix(in oklab, ${accent} ${dim ? 22 : 40}%, transparent)`,
        opacity: dim ? 0.85 : 1,
        boxShadow: selected ? '0 0 0 2px var(--mn-tint)' : 'none',
        cursor: (canTrain || canPlay) ? 'pointer' : 'default',
        boxSizing: 'border-box',
      }}
    >
      <span style={{
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        fontSize: compact ? 13 : 14,
        fontWeight: 600,
        lineHeight: 1.2,
        letterSpacing: '0.02em',
        color: dim ? 'var(--mn-text-2)' : accent,
        // Allow wrap on narrow cells (e.g. "ian · iang") rather than clipping.
        whiteSpace: 'normal',
        textAlign: 'center',
      }}>
        {label}
      </span>
    </button>
  );
}

/**
 * Single-action tile: tap opens focused Tone Gym when a train target exists.
 * Fills its grid cell so rows distribute evenly.
 */
function Tile({
  glyph, glyphFont = 'mono', caption, status, sampleId, trainKey, onTrain, compact,
  highlight = false, title, playLabel, center = false, dense = false,
  onSelect, detail,
}) {
  const accent = highlight ? 'var(--mn-warn)' : accentForSoundStatus(status);
  const dim = status === 'unseen' && !highlight;
  const pad = dense
    ? (compact ? '6px 4px' : '8px 5px')
    : (compact ? '7px 6px' : '9px 8px');
  // With onSelect (the Sounds tab), a tap opens the sound's detail panel —
  // never an instant session. ToneGym's overlay map still trains on tap.
  const canSelect = !!(onSelect && detail);
  const selectedKey = useContext(SelectedSoundContext);
  const selected = canSelect && selectedKey != null && selectedKey === `${detail.key}|${detail.glyph}`;
  const canTrain = !canSelect && !!(trainKey && onTrain);
  const canPlay = !!sampleId;
  const a11y = playLabel || (typeof glyph === 'string' ? glyph : title) || 'sound';
  const glyphLen = typeof glyph === 'string' ? glyph.length : 1;
  // Initials wrap across rows — keep zh/ch/sh readable (no single-row squeeze).
  const glyphSize = dense
    ? (compact
      ? (glyphLen > 1 ? 12 : 14)
      : (glyphLen > 1 ? 13 : 15))
    : (compact ? 15 : 17);

  const onActivate = (e) => {
    if (canSelect) {
      onSelect(detail, e?.currentTarget?.getBoundingClientRect?.() || null);
      return;
    }
    if (canTrain) {
      onTrain(trainKey);
      return;
    }
    if (canPlay) playSyllable(sampleId);
  };

  return (
    <button
      type="button"
      className="mn-row-tap mn-pressable"
      onClick={onActivate}
      disabled={!canSelect && !canTrain && !canPlay}
      aria-label={canSelect ? a11y : canTrain ? `Train ${a11y}` : `Play ${a11y}`}
      aria-haspopup={canSelect ? 'dialog' : undefined}
      aria-current={selected ? 'true' : undefined}
      title={title || (canTrain ? `Train ${a11y}` : undefined)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: center ? 'center' : 'flex-start',
        justifyContent: 'center',
        gap: dense ? 0 : 2,
        width: '100%',
        minWidth: 0,
        minHeight: dense ? (compact ? 34 : 40) : (compact ? 40 : 46),
        padding: pad,
        textAlign: center ? 'center' : 'left',
        borderRadius: dense ? (compact ? 8 : 10) : (compact ? 8 : 'var(--mn-r-md)'),
        background: highlight
          ? 'var(--mn-selection-bg)'
          : dim
            ? 'var(--mn-surface-2)'
            : `color-mix(in oklab, ${accent} 14%, var(--mn-surface))`,
        border: highlight
          ? '1px solid var(--mn-selection-border)'
          : `0.5px solid color-mix(in oklab, ${accent} ${dim ? 20 : 42}%, transparent)`,
        opacity: dim ? 0.7 : 1,
        boxShadow: selected ? '0 0 0 2px var(--mn-tint)' : 'none',
        cursor: (canTrain || canPlay) ? 'pointer' : 'default',
        boxSizing: 'border-box',
      }}
    >
      <span
        className={glyphFont === 'hanzi' ? 'mn-hanzi' : undefined}
        style={{
          fontFamily: glyphFont === 'mono'
            ? 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif'
            : undefined,
          fontSize: glyphSize, fontWeight: dense ? 600 : 500, lineHeight: 1.1,
          letterSpacing: typeof glyph === 'string' ? (dense ? 0 : '0.04em') : undefined,
          color: dim ? 'var(--mn-text-2)' : accent,
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'clip',
          whiteSpace: 'nowrap',
        }}
      >{glyph}</span>
      {caption && !compact && (
        <span className="mn-caption" style={{ fontSize: 12, lineHeight: 1.2 }}>{caption}</span>
      )}
      {caption && compact && (
        <span className="mn-caption" style={{ fontSize: 12, lineHeight: 1.15, opacity: 0.9 }}>{caption}</span>
      )}
    </button>
  );
}

function SectionHead({ children, compact }) {
  return (
    <div
      className="mn-section-head"
      style={{
        padding: compact ? '0 2px' : '0 4px',
        marginBottom: compact ? 6 : 8,
        fontSize: compact ? 12 : undefined,
      }}
    >
      {children}
    </div>
  );
}

/** Even CSS grid — columns share width so rows look balanced. */
function EvenGrid({ children, cols, compact, min = 0, tight = false }) {
  const gap = tight ? (compact ? 2 : 3) : (compact ? 5 : 7);
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: min
        ? `repeat(auto-fill, minmax(${min}px, 1fr))`
        : `repeat(${cols}, minmax(0, 1fr))`,
      gap,
      width: '100%',
      padding: compact ? '0 0 2px' : '0 2px 2px',
      boxSizing: 'border-box',
    }}>
      {children}
    </div>
  );
}

// The tile whose detail is open (Sounds tab side pane) wears the same tint
// ring as a selected Meanings / Characters tile.
const SelectedSoundContext = createContext(null);

export default function SoundMap({ onTrain, onSelect = null, isDesktop, compact = false, selectedKey = null }) {
  const model = soundMapModel();
  const pad = isDesktop ? 0 : (compact ? '0 16px' : '0 20px');
  const sectionGap = compact ? 16 : 20;
  // Display order: alphabetical (b, c, ch, d…), not traditional series order.
  // Series grouping still lives in the ledger model for teaching metadata.
  const initialTiles = model.initials
    .flatMap((group) => group.tiles)
    .slice()
    .sort((a, b) => String(a.initial).localeCompare(String(b.initial), 'en'));

  return (
    <SelectedSoundContext.Provider value={selectedKey}>
    <div
      className="mn-enter mn-sound-map"
      style={{ display: 'flex', flexDirection: 'column', gap: sectionGap, width: '100%' }}
    >
      {/* Tones — 5 equal columns */}
      <div style={{ padding: pad }}>
        <SectionHead compact={compact}>Tones</SectionHead>
        <EvenGrid cols={5} compact={compact}>
          {TONE_TILES.map((t) => {
            const el = model.tones.find((x) => x.tone === t.tone);
            const name = CONTOUR[t.tone];
            // "ā →": the pinyin mark beside its contour arrow.
            const markArrow = toneMarkArrow(t.tone);
            const isNeutral = t.tone === 0;
            const status = isNeutral
              ? neutralToneStatus(model.pairs)
              : (el ? el.status : 'unseen');
            // All five tones train on tap (including neutral → light-syllable pairs).
            const trainKey = isNeutral
              ? 'tone:0'
              : (el ? el.key : `tone:${t.tone}`);
            return (
              <Tile
                key={t.tone}
                compact={compact}
                center
                glyph={markArrow}
                glyphFont="mono"
                caption={compact ? null : toneName(t.tone)}
                status={status}
                sampleId={t.id}
                trainKey={trainKey}
                onTrain={onTrain}
                onSelect={onSelect}
                detail={{
                  kind: 'tone', key: trainKey, tone: t.tone, status, sampleId: t.id,
                  glyph: markArrow, title: name ? `${toneName(t.tone)} tone` : 'Neutral tone',
                }}
                title={name ? `${toneName(t.tone)} tone (${markArrow})` : 'Neutral tone'}
                playLabel={name ? `${name} tone` : 'neutral tone'}
              />
            );
          })}
        </EvenGrid>
      </div>

      {/* Initials — wrap across rows (auto-fill); never force a single cramped row */}
      <div style={{ padding: pad }}>
        <SectionHead compact={compact}>Initials</SectionHead>
        <EvenGrid min={compact ? 40 : 44} compact={compact} tight>
          {initialTiles.map((tile) => (
            <Tile
              key={tile.initial}
              compact={compact}
              dense
              center
              glyph={tile.initial}
              glyphFont="mono"
              status={tile.status}
              sampleId={initialSampleId(tile.initial, tile.contrasts)}
              trainKey={tile.contrasts[0] || null}
              onTrain={onTrain}
              onSelect={onSelect}
              detail={tile.contrasts[0] ? {
                kind: 'initial', key: tile.contrasts[0], initial: tile.initial,
                contrasts: tile.contrasts, status: tile.status,
                sampleId: initialSampleId(tile.initial, tile.contrasts),
                glyph: tile.initial, title: `Initial ${tile.initial}`,
              } : null}
            />
          ))}
        </EvenGrid>
      </div>

      {model.finals.length > 0 && (
        <div style={{ padding: pad }}>
          <SectionHead compact={compact}>Endings</SectionHead>
          {/* Full-width chips in an even grid — same presence as tone pairs */}
          <EvenGrid min={compact ? 108 : 120} compact={compact}>
            {model.finals.map((f) => (
              <FinalContrastChip
                key={f.key}
                compact={compact}
                label={plainFinalLabel(f.id, f.label)}
                status={f.status}
                sampleId={setSampleId(f.id)}
                trainKey={f.key}
                onTrain={onTrain}
                onSelect={onSelect}
                detail={{
                  kind: 'final', key: f.key, setId: f.id, status: f.status,
                  sampleId: setSampleId(f.id),
                  glyph: plainFinalLabel(f.id, f.label), title: 'Ending',
                }}
              />
            ))}
          </EvenGrid>
        </div>
      )}

      {/* Tone pairs — 5 columns (2nd tone: 1 2 3 4 0), 4 rows */}
      <div style={{ padding: pad }}>
        <SectionHead compact={compact}>Tone pairs</SectionHead>
        <EvenGrid cols={5} compact={compact}>
          {FIRST_TONES.flatMap((a) => SECOND_TONES.map((b) => {
            const pattern = `${a}-${b}`;
            const el = model.pairs.find((p) => p.pattern === pattern);
            const sandhi = isSandhiPair(a, b);
            const status = el?.status || 'unseen';
            const arrows = pairGlyph(a, b);
            const spoken = sandhi ? pairGlyph(a, b, { spoken: true }) : null;
            return (
              <Tile
                key={pattern}
                compact={compact}
                center
                glyph={
                  sandhi
                    ? <SandhiGlyph written={arrows} spoken={spoken} compact={compact} />
                    : arrows
                }
                glyphFont="mono"
                // The pinyin marks under the arrows ("à á"); written marks for 3-3.
                caption={pairMarks(pattern)}
                status={status}
                sampleId={pairSampleId(pattern)}
                trainKey={el?.key || `pair:${pattern}`}
                onTrain={onTrain}
                onSelect={onSelect}
                detail={{
                  kind: 'pair', key: el?.key || `pair:${pattern}`, pattern, status,
                  sampleId: pairSampleId(pattern), glyph: pairMarks(pattern),
                  title: sandhi ? 'Third-tone sandhi pair' : patternLabel(pattern),
                }}
                highlight={sandhi}
                title={
                  sandhi
                    ? `Third-tone sandhi: written ${pairMarks('3-3')} (↺ ↺), spoken ${pairMarks('3-3', { spoken: true })} (↗ ↺)`
                    : `${patternLabel(pattern)} (${pairMarks(pattern)})`
                }
                playLabel={sandhi ? 'third-tone sandhi pair' : patternLabel(pattern)}
              />
            );
          }))}
        </EvenGrid>
        {/* Key: each contour arrow next to the pinyin mark it stands for. */}
        <div
          className="mn-caption mn-tone-key"
          aria-label="Tone marks key"
          style={{
            padding: compact ? '8px 2px 0' : '8px 4px 0',
            lineHeight: 1.4,
            fontSize: 12,
            color: 'var(--mn-text-3)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: compact ? '2px 12px' : '2px 16px',
          }}
        >
          {TONE_KEY.map((k) => (
            <span key={k.tone} style={{ whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--mn-text-2)', fontWeight: 600 }}>{k.mark}</span>
              {' '}{k.name}
            </span>
          ))}
        </div>
      </div>
    </div>
    </SelectedSoundContext.Provider>
  );
}
