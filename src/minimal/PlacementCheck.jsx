// 12-word higher-HSK placement. Curriculum guide only — never writes SRS.

import { useEffect, useMemo, useState } from 'react';
import { ALL_VOCAB, ensureHskLevels } from '../constants/vocabData.js';
import { buildPlacementCheck, placementRecord } from './placement.js';
import { useUiLanguage } from './useUiLanguage.js';
import { clashesWithAny } from './meaningFoils.js';

// Three same-level foils whose English is clearly different from the answer and
// from each other (shared meaning-option rule: no near-synonyms, no "long time"
// next to "long ago"). Random walk that stops at three keepers.
function foilsFor(word, all) {
  const shown = [word.english];
  const seen = new Set([word.english]);
  const pool = all.filter((v) => v.hsk === word.hsk && v.id !== word.id && v.english && !seen.has(v.english));
  const picked = [];
  for (let i = pool.length - 1; i >= 0 && picked.length < 3; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const v = pool[j];
    pool[j] = pool[i];
    if (seen.has(v.english) || clashesWithAny(shown, v.english)) continue;
    seen.add(v.english);
    shown.push(v.english);
    picked.push(v);
  }
  const options = [
    { text: word.english, correct: true },
    ...picked.map((v) => ({ text: v.english, correct: false })),
  ].sort(() => Math.random() - 0.5);
  return options;
}

export default function PlacementCheck({ focusLevel, onDone }) {
  const { t } = useUiLanguage();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    ensureHskLevels([1, 2, Number(focusLevel) === 3 ? 3 : 2])
      .then(() => { if (live) setReady(true); })
      .catch(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [focusLevel]);
  const items = useMemo(
    () => (ready ? buildPlacementCheck(ALL_VOCAB, focusLevel, Date.now() % 10000) : []),
    [focusLevel, ready],
  );
  const [idx, setIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [picked, setPicked] = useState(null);
  const word = items[idx];
  const options = useMemo(
    () => (word ? foilsFor(word, ALL_VOCAB) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [word?.id],
  );

  if (!word) {
    return (
      <div className="mn-enter" style={{ textAlign: 'center' }}>
        <div className="mn-body" style={{ color: 'var(--mn-text-2)' }}>{t('Preparing…')}</div>
      </div>
    );
  }

  const choose = (i) => {
    if (picked != null) return;
    const ok = !!options[i]?.correct;
    setPicked(i);
    const nextCorrect = correct + (ok ? 1 : 0);
    setCorrect(nextCorrect);
    window.setTimeout(() => {
      if (idx + 1 >= items.length) {
        onDone?.(placementRecord({ focusLevel, correct: nextCorrect }));
        return;
      }
      setPicked(null);
      setIdx((n) => n + 1);
    }, 280);
  };

  return (
    <div className="mn-enter">
      <div className="mn-caption" style={{ textAlign: 'center', color: 'var(--mn-text-3)', marginBottom: 8 }}>
        {t('A quick check')} · {idx + 1}/{items.length}
      </div>
      <div className="mn-display" style={{ textAlign: 'center', marginBottom: 6 }}>{t('What does this mean?')}</div>
      <div className="mn-body" style={{ textAlign: 'center', color: 'var(--mn-text-2)', marginBottom: 20, lineHeight: 1.4 }}>
        {t('This only aims the curriculum. It does not unlock drills.')}
      </div>
      <div className="mn-hanzi" style={{ fontSize: 56, textAlign: 'center', fontWeight: 400, marginBottom: 20 }}>
        {word.hanzi}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {options.map((opt, i) => {
          const show = picked != null;
          const good = show && opt.correct;
          const bad = show && picked === i && !opt.correct;
          return (
            <button
              key={`${opt.text}-${i}`}
              type="button"
              className="mn-pressable"
              onClick={() => choose(i)}
              disabled={picked != null}
              style={{
                textAlign: 'left',
                padding: '14px 16px',
                borderRadius: 14,
                background: good
                  ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                  : bad
                    ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                    : 'var(--mn-surface-2)',
                border: `2px solid ${good ? 'var(--mn-success)' : bad ? 'var(--mn-danger)' : 'transparent'}`,
                color: 'var(--mn-text)',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
    </div>
  );
}
