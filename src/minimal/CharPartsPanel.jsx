import { useMemo, useState } from 'react';
import { CHAR_LIST } from '../constants/charFrequency.js';
import { speak } from './audio.js';
import { partitionSharing, sheetParts } from './charParts.js';
import { useUiLanguage } from './useUiLanguage.js';

const HANZI_FONT = 'var(--mn-font-hanzi, "PingFang SC", sans-serif)';

/**
 * Parts row on the character sheet, plus the read-only "shares this part" list.
 * Reads status to know which characters the learner has met. Never writes.
 */
export default function CharPartsPanel({ char, statusMap, onOpen, panelBg2 }) {
  const { t } = useUiLanguage();
  const [selected, setSelected] = useState(null);
  const parts = useMemo(() => sheetParts(char), [char]);
  const shared = useMemo(() => {
    if (!selected) return null;
    return partitionSharing(
      selected.glyph,
      CHAR_LIST,
      char,
      (glyph) => statusMap?.get(glyph) || 'unknown',
    );
  }, [selected, char, statusMap]);

  if (!parts.length) return null;

  const chip = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 6,
    padding: '5px 9px 5px 6px',
    borderRadius: 999,
    background: panelBg2,
    border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
    cursor: 'pointer',
    color: 'inherit',
    maxWidth: '100%',
  };

  const playPart = (part) => {
    const spoken = part.standalone ? part.glyph : part.full;
    if (spoken) speak(spoken);
  };

  const shown = shared ? shared.mine.slice(0, 30) : [];

  return (
    <div style={{ marginBottom: 16 }} data-testid="char-parts">
      <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Parts')}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {parts.map((part) => {
          const pressed = selected?.glyph === part.glyph;
          return (
            <button
              key={part.glyph}
              type="button"
              data-part={part.glyph}
              aria-pressed={pressed}
              onClick={() => {
                playPart(part);
                setSelected(pressed ? null : part);
              }}
              title={[part.glyph, part.full && `= ${part.full}`, part.pinyin, part.meaning].filter(Boolean).join(' ')}
              style={pressed
                ? { ...chip, border: '1px solid color-mix(in oklab, var(--mn-text) 45%, transparent)' }
                : chip}
            >
              <span style={{ fontFamily: HANZI_FONT, fontSize: 16, lineHeight: 1, fontWeight: 600 }}>
                {part.glyph}
              </span>
              {part.full && (
                <span style={{ fontFamily: HANZI_FONT, fontSize: 12, color: 'var(--mn-text-2)' }}>
                  {`= ${part.full}`}
                </span>
              )}
              {part.pinyin && (
                <span className="mn-pinyin" style={{ fontSize: 11, color: 'var(--mn-text-2)' }}>
                  {part.pinyin}
                </span>
              )}
              {part.meaning && (
                <span style={{
                  fontSize: 11, color: 'var(--mn-text-3)',
                  maxWidth: 96, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {part.meaning}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!selected && (
        <div style={{ fontSize: 10.5, color: 'var(--mn-text-3)', marginTop: 6 }}>
          {t('Tap a part to see your characters that share it')}
        </div>
      )}
      {selected && shared && (
        <div
          data-testid="char-parts-shared"
          data-shared={selected.glyph}
          style={{
            marginTop: 8, padding: '10px 10px 8px', borderRadius: 14,
            background: panelBg2,
            border: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)',
          }}
        >
          <div style={{ fontSize: 12, color: 'var(--mn-text-2)', marginBottom: 8 }}>
            <span style={{ fontFamily: HANZI_FONT, fontSize: 15, fontWeight: 600, color: 'var(--mn-text)' }}>
              {selected.glyph}
            </span>
            {selected.full ? ` = ${selected.full}` : ''}
            {selected.meaning ? ` · ${selected.meaning}` : ''}
            {' — '}
            {t('in your characters')}
            {` (${shared.mine.length})`}
          </div>
          {shown.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {shown.map((item) => (
                <button
                  key={item.char}
                  type="button"
                  data-shared-char={item.char}
                  onClick={() => {
                    speak(item.char);
                    onOpen?.(item.char);
                  }}
                  title={`${item.pinyin || ''} ${item.gloss || ''}${item.st === 'exposed' ? ` · ${t('Exposed')}` : ''}`}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1,
                    minWidth: 44, padding: '6px 6px 4px', borderRadius: 10,
                    background: 'var(--mn-surface)',
                    border: '0.5px solid color-mix(in oklab, var(--mn-text) 10%, transparent)',
                    cursor: 'pointer', color: 'inherit',
                    opacity: item.st === 'exposed' ? 0.6 : 1,
                  }}
                >
                  <span style={{ fontFamily: HANZI_FONT, fontSize: 20, lineHeight: 1.1 }}>{item.char}</span>
                  <span className="mn-pinyin" style={{ fontSize: 10, color: 'var(--mn-text-3)' }}>
                    {item.pinyin}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>
              {t('No other character you know uses this part yet.')}
            </div>
          )}
          {shared.mine.length > 30 && (
            <div style={{ fontSize: 11, color: 'var(--mn-text-3)', marginTop: 4 }}>
              {`+${shared.mine.length - 30}`}
            </div>
          )}
          {shared.rest > 0 && (
            <div style={{ fontSize: 11, color: 'var(--mn-text-3)', marginTop: 6 }}>
              {t('+{n} more on the map to learn', { n: shared.rest })}
            </div>
          )}
          {selected.standalone && selected.glyph !== char && (
            <button
              type="button"
              onClick={() => onOpen?.(selected.glyph)}
              style={{
                marginTop: 8, fontSize: 12, padding: '4px 10px', borderRadius: 999,
                background: 'transparent',
                border: '0.5px solid color-mix(in oklab, var(--mn-text) 18%, transparent)',
                color: 'inherit', cursor: 'pointer',
              }}
            >
              {t('Open {glyph}', { glyph: selected.glyph })}
              {' →'}
            </button>
          )}
        </div>
      )}
      <div data-testid="char-parts-credit" style={{ fontSize: 9.5, color: 'var(--mn-text-3)', marginTop: 6, opacity: 0.8 }}>
        {t('Parts: Make Me a Hanzi (LGPL)')}
      </div>
    </div>
  );
}
