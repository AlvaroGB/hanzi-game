// One calm line under an answer that TEACHES, shared by the MC drills.
//  - PickedMeaningNote: after a wrong pick on a meaning MCQ, say what the picked
//    option actually means ("同学 tóngxué = classmate") so the miss turns into a
//    word learned rather than just a red tile.
// (No "sounds differ" contrast line after discrimination answers — removed on
// purpose; guard: `noSoundsDifferHint.guard.test.jsx`.)
import { useUiLanguage } from './useUiLanguage.js';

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
