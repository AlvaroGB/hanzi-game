// One calm line under an answer that TEACHES, shared by the MC drills.
//  - PickedMeaningNote: after a wrong pick on a meaning MCQ, say what the picked
//    option actually means ("同学 tóngxué = classmate") so the miss turns into a
//    word learned rather than just a red tile.
//  - ContrastLine: after any tone / sound discrimination answer, name the
//    difference ("Only the tones differ: liù vs liú") with both readings
//    tappable to replay — right or wrong, every time.
import { useUiLanguage } from './useUiLanguage.js';
import { soundContrast } from './pinyinTone.js';

function Chip({ children, onPlay, label }) {
  const style = {
    display: 'inline-flex', alignItems: 'center', gap: 4, padding: '2px 8px',
    borderRadius: 999, border: 0, fontSize: 'inherit',
    background: 'color-mix(in oklab, var(--mn-skill-phonetics) 12%, transparent)',
    color: 'var(--mn-skill-phonetics)',
  };
  if (!onPlay) return <span className="mn-mono" style={style}>{children}</span>;
  return (
    <button type="button" className="mn-mono" aria-label={label} onClick={onPlay} style={{ ...style, cursor: 'pointer' }}>
      <span aria-hidden="true">▸</span>{children}
    </button>
  );
}

export function PickedMeaningNote({ word }) {
  const { t } = useUiLanguage();
  if (!word?.hanzi || !word?.english) return null;
  return (
    <div data-picked-meaning className="mn-enter mn-caption" style={{ color: 'var(--mn-text-2)', textAlign: 'center' }}>
      {t('You picked')}{' '}
      <span className="mn-hanzi" style={{ color: 'var(--mn-text)' }}>{word.hanzi}</span>
      {word.pinyin ? <> <span className="mn-mono">{word.pinyin}</span></> : null}
      {' = '}{word.english}
    </div>
  );
}

/**
 * @param {{ a: string, b: string, playA?: ()=>void, playB?: ()=>void }} props
 *   a = the right answer's pinyin, b = the one it is contrasted with.
 *   A missing play callback renders that reading as plain text (no audio).
 */
export function ContrastLine({ a, b, playA, playB }) {
  const { t } = useUiLanguage();
  if (!a || !b) return null;
  const { kind, key } = soundContrast(a, b);
  if (kind === 'same') return null;
  return (
    <div data-contrast={kind} className="mn-enter mn-caption"
      style={{ color: 'var(--mn-text-2)', textAlign: 'center', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
      <span>{t(key)}</span>
      <Chip onPlay={playA} label={`${t('Play')} ${a}`}>{a}</Chip>
      <span>{t('vs')}</span>
      <Chip onPlay={playB} label={`${t('Play')} ${b}`}>{b}</Chip>
    </div>
  );
}
