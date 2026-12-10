// Optional typed-pinyin answer box (typedPinyin.js grades it). Used by
// "Say X in Chinese" (RecallProduceCard) as an extra beside self-grading, and by
// Say it out loud (ProductionCard) when speech recognition is unavailable.
import { useState } from 'react';
import { useUiLanguage } from './useUiLanguage.js';
import { gradeTypedPinyin, markSyllable } from './typedPinyin.js';

export function TypedPinyinBox({ word, onGraded, placeholder }) {
  const { t } = useUiLanguage();
  const [value, setValue] = useState('');
  const submit = () => {
    const result = gradeTypedPinyin(value, word.pinyin);
    if (!result) return;
    onGraded?.({ ...result, input: value.trim() });
  };
  return (
    <form
      data-typed-pinyin
      onSubmit={(e) => { e.preventDefault(); submit(); }}
      style={{ display: 'flex', gap: 8, width: '100%', maxWidth: 360 }}
    >
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder || t('Type the pinyin (optional)')}
        aria-label={t('Type the pinyin (optional)')}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        className="mn-mono"
        style={{
          flex: 1, minWidth: 0, padding: '10px 12px', borderRadius: 12, fontSize: 16,
          border: '1px solid var(--mn-separator, var(--mn-surface-2))',
          background: 'var(--mn-surface-2)', color: 'var(--mn-text)',
        }}
      />
      <button
        type="submit"
        className="mn-pill"
        disabled={!value.trim()}
        style={{
          background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)',
          border: 0, cursor: value.trim() ? 'pointer' : 'default', opacity: value.trim() ? 1 : 0.5,
        }}
      >
        {t('Check')}
      </button>
    </form>
  );
}

const TINT = { good: 'var(--mn-success)', hard: 'var(--mn-warn)', again: 'var(--mn-danger)' };

/** One calm line: exact / which tones differ / what it actually is. */
export function TypedPinyinVerdict({ result, word }) {
  const { t } = useUiLanguage();
  if (!result) return null;
  const { grade, typed, target, toneDiff } = result;
  const syl = (list, diffColor) => list.map((s, i) => (
    <span key={i} style={toneDiff.includes(i) ? { color: diffColor, fontWeight: 600 } : undefined}>
      {markSyllable(s.base, s.tone)}{i < list.length - 1 ? ' ' : ''}
    </span>
  ));
  return (
    <div data-typed-verdict={grade} className="mn-enter mn-caption"
      style={{ textAlign: 'center', color: 'var(--mn-text-2)', maxWidth: 360 }}>
      {grade === 'good' && <span style={{ color: TINT.good, fontWeight: 600 }}>{t('Exactly right')}</span>}
      {grade === 'hard' && (
        <>
          <span style={{ color: TINT.hard, fontWeight: 600 }}>{t('Right sounds, check the tones:')}</span>{' '}
          <span className="mn-mono">{syl(target, 'var(--mn-tint)')}</span>
          {' · '}{t('you typed')}{' '}
          <span className="mn-mono">{syl(typed, TINT.hard)}</span>
        </>
      )}
      {grade === 'again' && (
        <>
          <span style={{ color: TINT.again, fontWeight: 600 }}>{t('Not quite')}</span>
          {' · '}{t('you typed')} <span className="mn-mono">{result.input}</span>
          {' · '}<span className="mn-mono">{word.pinyin}</span>
        </>
      )}
    </div>
  );
}
