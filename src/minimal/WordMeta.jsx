// The metadata row that sits directly under the focus word in a drill: the
// word's HSK level and its part of speech, shown as two quiet pills side by side.
// Keeping them in one component means every drill renders the same row, in the
// same order, with the same spacing — so the learner always finds a word's level
// and type in exactly the same place.
//
// `showType` lets a drill suppress the type tag when it would mislead — e.g. the
// character drill, where the focus glyph is only a *component* of a longer word
// and word.type describes the whole word, not the part.
import WordTypePill from './WordTypePill.jsx';
import HskPill from './HskPill.jsx';

export default function WordMeta({ word, showType = true }) {
  if (!word) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, flexWrap: 'wrap' }}>
      <HskPill level={word.hsk} />
      {showType && <WordTypePill type={word.type} />}
    </div>
  );
}
