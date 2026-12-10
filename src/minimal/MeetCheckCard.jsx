// Quick check — a 3-option meaning check of a word taught a moment ago
// (meetCheck.js decides where these go). Self-graded MC (model B): tap, see the
// answer, Continue. The runner grades it SRS-gently (a miss writes no lapse).
import { useState } from 'react';
import { speak, SLOW_RATE } from './audio.js';
import DrillHeading from './DrillHeading.jsx';
import { useViewport } from './useViewport.js';
import { useUiLanguage } from './useUiLanguage.js';
import { useGradedAdvance, optFeedbackClass } from './drillCards.jsx';
import {
  useCardAudio, ContinueButton, HanziHero, PinyinLabel, RecallCard,
} from './Study.jsx';
import { meetCheckOptions } from './meetCheck.js';
import { PickedMeaningNote } from './FeedbackLines.jsx';

export default function MeetCheckCard({ word, onDone }) {
  const { t } = useUiLanguage();
  const { isDesktop } = useViewport();
  // Built once per card (the runner keys the card by word): stable option order.
  const [options] = useState(() => meetCheckOptions(word));
  const { picked, choose, advance } = useGradedAdvance(onDone, options);
  const audio = useCardAudio({
    word: () => speak(word.hanzi, { wait: true }),
    sentence: null,
    slow: () => speak(word.hanzi, { rate: SLOW_RATE, wait: true }),
    slowTarget: 'word',
  });
  if (!options) return <RecallCard word={word} revealed />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: isDesktop ? 14 : 10 }}>
      <DrillHeading label={t('Quick check')} color="var(--mn-teach)" note={t('Which meaning did you just meet?')} />
      <HanziHero hanzi={word.hanzi} onPlay={audio.playWord} speaking={audio.playing === 'word'} />
      <PinyinLabel hanzi={word.hanzi} pinyin={word.pinyin} onPlay={audio.playWord} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', marginTop: 4 }}>
        {options.map((opt, i) => {
          const showCorrect = picked != null && opt.correct;
          const showWrong = picked === i && !opt.correct;
          const border = showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent';
          const bg = showCorrect
            ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
            : showWrong
              ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
              : 'var(--mn-surface-2)';
          return (
            <button
              key={`${opt.text}-${i}`}
              type="button"
              onClick={() => choose(i, opt.correct)}
              disabled={picked != null}
              className={optFeedbackClass(showCorrect, showWrong)}
              data-n={i + 1}
              style={{
                textAlign: 'left', padding: '14px 16px', borderRadius: 14,
                background: bg, border: `2px solid ${border}`, color: 'var(--mn-text)',
                transition: 'border-color 200ms ease, background 200ms ease',
                cursor: picked != null ? 'default' : 'pointer',
              }}
            >
              {opt.text}
            </button>
          );
        })}
      </div>
      {picked != null && !options[picked]?.correct && <PickedMeaningNote word={options[picked]?.word} />}
      {picked != null && <ContinueButton onClick={advance} />}
    </div>
  );
}
