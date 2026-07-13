// ── Sound Map: the phonetic inventory + the learner's progress ───────────────
// The Library is the record of everything the learner knows — words AND sounds.
// This is the "sounds" half: a grid of every phonetic element Tone Gym trains
// (the four tones + neutral, the 21 initials, the final contrasts, the tone-pair
// patterns), each tile tinted by the learner's mastery of it and tappable to
// hear a representative sample. A small "Train" affordance on each tile drops
// them into a focused Tone Gym for exactly that element.
//
// Fed entirely by phoneticsLedger.soundMapModel(); it stays SRS-free and reads
// fresh at mount (Library remounts the view when the segmented control flips).

import { soundMapModel } from './phoneticsLedger.js';
import { speakSyllable } from './audio.js';
import { SOUND_SETS, SYLLABLES, TONE_PAIRS, CONTOUR, patternLabel } from '../constants/toneDrills.js';
import { parseSyllable } from './pinyinTone.js';

// Status → tile tint. Reuses the same four token colours the Library mastery dot
// and the skill palette use, so the map reads as one system with the rest of the
// app: unseen (dim/neutral), learning (soft phonetics), weak (warning), passed
// (success). Each returns the accent colour; the tile derives bg/border from it.
const STATUS_ACCENT = {
  unseen: 'var(--mn-text-3)',
  learning: 'var(--mn-skill-phonetics)',
  weak: 'var(--mn-warn)',
  passed: 'var(--mn-success)',
};
const STATUS_LABEL = {
  unseen: 'Not yet trained',
  learning: 'Learning',
  weak: 'Needs work',
  passed: 'Trained',
};

// The four tones' reference syllable (妈 quartet) + the neutral tone (played from
// 妈妈, whose second syllable is the light tone). tone 1–4 map to ledger elements;
// neutral has no element of its own (it only lives inside tone pairs), so it's a
// play-only tile.
const TONE_TILES = [
  { tone: 1, py: 'mā', id: 'ma1' },
  { tone: 2, py: 'má', id: 'ma2' },
  { tone: 3, py: 'mǎ', id: 'ma3' },
  { tone: 4, py: 'mà', id: 'ma4' },
  { tone: 0, py: 'ma', id: 'pair-mama' }, // neutral — from 妈妈
];

// The 4×5 tone-pair grid: first tone 1–4 down, second tone 1–4 then neutral (0)
// across.
const FIRST_TONES = [1, 2, 3, 4];
const SECOND_TONES = [1, 2, 3, 4, 0];

// A representative syllable id for an initial: the option in one of its contrast
// sets whose parsed initial matches exactly (parseSyllable disambiguates z vs zh).
function initialSampleId(initial, contrasts) {
  for (const key of contrasts) {
    const set = SOUND_SETS.find(s => s.id === key.slice(2));
    if (!set) continue;
    for (const id of set.options) {
      const syl = SYLLABLES[id];
      if (syl && parseSyllable(syl.pinyin).initial === initial) return id;
    }
  }
  return null;
}

// First option syllable id of a contrast set (finals sample).
function setSampleId(setId) {
  const set = SOUND_SETS.find(s => s.id === setId);
  return set?.options?.[0] || null;
}

// A representative pair recording id for a pattern: the first TONE_PAIRS word with
// that pattern, keyed 'pair-<id>' in the syllable manifest.
function pairSampleId(pattern) {
  const w = TONE_PAIRS.find(p => p.pattern === pattern);
  return w ? `pair-${w.id}` : null;
}

// One tile. Tapping the body plays the sample; the small "Train" chip (present
// only when the tile maps to a trainable ledger element) stops propagation and
// launches focused Tone Gym. Tinted by status.
function Tile({ glyph, glyphFont = 'mono', caption, status, sampleId, trainKey, onTrain, wide }) {
  const accent = STATUS_ACCENT[status] || STATUS_ACCENT.unseen;
  const dim = status === 'unseen';
  return (
    <div
      style={{
        display: 'flex', flexDirection: 'column',
        minWidth: wide ? 96 : 58, flex: wide ? '1 1 120px' : '0 0 auto',
        borderRadius: 'var(--mn-r-md)', overflow: 'hidden',
        background: dim ? 'var(--mn-surface-2)' : `color-mix(in oklab, ${accent} 14%, var(--mn-surface))`,
        border: `0.5px solid color-mix(in oklab, ${accent} ${dim ? 20 : 42}%, transparent)`,
        opacity: dim ? 0.7 : 1,
      }}
    >
      <button
        className="mn-row-tap"
        onClick={() => sampleId && speakSyllable(sampleId)}
        aria-label={`Play ${glyph}`}
        disabled={!sampleId}
        style={{
          display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2,
          padding: '8px 10px', textAlign: 'left', background: 'transparent',
          cursor: sampleId ? 'pointer' : 'default',
        }}
      >
        <span
          className={glyphFont === 'hanzi' ? 'mn-hanzi' : 'mn-mono'}
          style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.1, color: dim ? 'var(--mn-text-2)' : accent }}
        >{glyph}</span>
        {caption && (
          <span className="mn-caption" style={{ fontSize: 11, lineHeight: 1.2 }}>{caption}</span>
        )}
      </button>
      {trainKey && onTrain && (
        <button
          className="mn-pressable"
          onClick={(e) => { e.stopPropagation(); onTrain(trainKey); }}
          style={{
            display: 'flex', alignItems: 'center', gap: 3,
            padding: '4px 10px 7px', background: 'transparent',
            color: accent, fontSize: 11, fontWeight: 600, lineHeight: 1,
          }}
        >Train ›</button>
      )}
    </div>
  );
}

function SectionHead({ children }) {
  return <div className="mn-section-head" style={{ padding: '0 4px' }}>{children}</div>;
}

// Colour key. Tiles are tinted by mastery but (except finals) carry no status
// text, so this decodes the four colours. Each swatch uses the SAME bg/border
// recipe as Tile, so it reads as the literal small version of a tile.
const LEGEND_ORDER = ['unseen', 'learning', 'weak', 'passed'];
function Legend() {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', padding: '0 4px 8px' }}>
      {LEGEND_ORDER.map(status => {
        const accent = STATUS_ACCENT[status];
        const dim = status === 'unseen';
        return (
          <span key={status} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span aria-hidden="true" style={{
              width: 13, height: 13, borderRadius: 4, flex: '0 0 auto',
              background: dim ? 'var(--mn-surface-2)' : `color-mix(in oklab, ${accent} 14%, var(--mn-surface))`,
              border: `1px solid color-mix(in oklab, ${accent} ${dim ? 30 : 55}%, transparent)`,
            }} />
            <span className="mn-caption" style={{ fontSize: 12 }}>{STATUS_LABEL[status]}</span>
          </span>
        );
      })}
    </div>
  );
}

function Grid({ children }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 4px' }}>
      {children}
    </div>
  );
}

export default function SoundMap({ onTrain, isDesktop }) {
  const model = soundMapModel();

  return (
    <div className="mn-enter">
      {/* Colour key */}
      <div className="mn-section" style={{ marginTop: 0, marginBottom: 4, padding: isDesktop ? 0 : '0 20px' }}>
        <Legend />
      </div>

      {/* Tones */}
      <div className="mn-section" style={{ marginTop: 0, padding: isDesktop ? 0 : '0 20px' }}>
        <SectionHead>Tones</SectionHead>
        <Grid>
          {TONE_TILES.map(t => {
            const el = model.tones.find(x => x.tone === t.tone); // neutral has none
            const name = CONTOUR[t.tone];
            return (
              <Tile
                key={t.tone}
                glyph={t.py}
                glyphFont="mono"
                caption={name}
                status={el ? el.status : 'unseen'}
                sampleId={t.id}
                trainKey={el ? el.key : null}
                onTrain={onTrain}
              />
            );
          })}
        </Grid>
      </div>

      {/* Initials — 21 consonants in six teaching series */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : '0 20px' }}>
        <SectionHead>Initials</SectionHead>
        {model.initials.map(group => (
          <div key={group.series} style={{ marginBottom: 6 }}>
            <Grid>
              {group.tiles.map(tile => (
                <Tile
                  key={tile.initial}
                  glyph={tile.initial}
                  glyphFont="mono"
                  status={tile.status}
                  sampleId={initialSampleId(tile.initial, tile.contrasts)}
                  trainKey={tile.contrasts[0] || null}
                  onTrain={onTrain}
                />
              ))}
            </Grid>
          </div>
        ))}
      </div>

      {/* Finals — the high-value final contrasts */}
      {model.finals.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : '0 20px' }}>
          <SectionHead>Finals</SectionHead>
          <Grid>
            {model.finals.map(f => (
              <Tile
                key={f.key}
                wide
                glyph={f.label}
                glyphFont="mono"
                caption={STATUS_LABEL[f.status]}
                status={f.status}
                sampleId={setSampleId(f.id)}
                trainKey={f.key}
                onTrain={onTrain}
              />
            ))}
          </Grid>
        </div>
      )}

      {/* Tone pairs — 4×5 pattern grid (first tone × second tone incl. neutral) */}
      {model.pairs.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : '0 20px' }}>
          <SectionHead>Tone pairs</SectionHead>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '0 4px 4px' }}>
            {FIRST_TONES.flatMap(a => SECOND_TONES.map(b => {
              const pattern = `${a}-${b}`;
              const el = model.pairs.find(p => p.pattern === pattern);
              if (!el) return null;
              return (
                <Tile
                  key={pattern}
                  glyph={pattern}
                  glyphFont="mono"
                  caption={patternLabel(pattern)}
                  status={el.status}
                  sampleId={pairSampleId(pattern)}
                  trainKey={el.key}
                  onTrain={onTrain}
                  wide
                />
              );
            }))}
          </div>
          <div className="mn-caption" style={{ padding: '4px 4px 0', lineHeight: 1.45 }}>
            Third-tone sandhi: a <span className="mn-mono">3-3</span> pair is spoken{' '}
            <span className="mn-mono">2-3</span> — the first dipping tone shifts to rising.
          </div>
        </div>
      )}
    </div>
  );
}
