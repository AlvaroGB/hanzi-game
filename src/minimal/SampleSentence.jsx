// THE example-sentence block every drill uses (Chinese line = tap to hear the whole
// sentence, pinyin caption, translation in the learner's language). Guard:
// `sampleSentence.guard.test.js` fails if a drill renders sample.py / sample.en itself.
// Callers decide WHEN to mount it — drills that test the sentence mount it only
// after the answer, so nothing here may leak an answer early.
import { useState } from 'react';
import { speakSentence } from './audio.js';
import { useUiLanguage } from './useUiLanguage.js';
import { sentenceGlossForLang } from '../utils/glossLang.js';
import { highlightWordInSentence } from '../utils/highlightWord.js';

// An example-sentence line: tapping the HANZI plays the WHOLE sentence; the pinyin
// is a plain caption below. `target` paints the drilled word (ink tint, no pill).
export function SentenceLine({ zh, py, hanziStyle, style, onPlay, speaking = false, target = null, targetColor = 'var(--mn-text)' }) {
  const { t } = useUiLanguage();
  const segs = target ? highlightWordInSentence(zh, target) : null;
  return (
    <div style={style}>
      <button
        onClick={onPlay || (() => speakSentence(zh))}
        aria-label={t('Play sentence')}
        style={{ display: 'flex', alignItems: 'flex-start', background: 'transparent',
          textAlign: 'left', width: '100%', cursor: 'pointer' }}
      >
        <span className={`mn-hanzi${speaking ? ' mn-speaking' : ''}`} style={{ fontSize: 28, lineHeight: 1.45, ...hanziStyle }}>
          {segs ? segs.map((seg, i) => (seg.highlighted
            ? <span key={i} data-target style={{ color: targetColor, fontWeight: 500 }}>{seg.text}</span>
            : <span key={i}>{seg.text}</span>)) : zh}
        </span>
      </button>
      {py && (
        <div className="mn-mono" style={{ color: 'var(--mn-text-2)', fontSize: 16, fontWeight: 500, marginTop: 4 }}>{py}</div>
      )}
    </div>
  );
}

// On phones (tokens.css `.mn-sample-box`, up to 860px tall) it collapses to the one
// Chinese line with a chevron that expands pinyin + translation; elsewhere shows in full.
export default function SampleSentence({ sample, onPlay, speaking = false, style, target = null, targetColor }) {
  const { t, lang } = useUiLanguage();
  const [open, setOpen] = useState(false);
  if (!sample?.zh) return null;
  const gloss = sentenceGlossForLang(sample, lang);
  return (
    <div className={`mn-sample-box${open ? ' is-open' : ''}`} data-testid="sample-sentence" style={style}>
      <div className="mn-sample-box-row">
        <SentenceLine zh={sample.zh} py={sample.py} style={{ marginBottom: 4, minWidth: 0, flex: '1 1 auto' }}
          onPlay={onPlay} speaking={speaking} target={target} targetColor={targetColor} />
        <button
          type="button"
          className="mn-sample-box-toggle"
          aria-expanded={open}
          aria-label={open ? t('Hide pinyin and meaning') : t('Show pinyin and meaning')}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M3 5.25 7 9.25 11 5.25" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {gloss && <div className="mn-gloss">{gloss}</div>}
    </div>
  );
}
