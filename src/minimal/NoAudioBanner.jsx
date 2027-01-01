// Visible "no audio" state for sentence playback (last link of the
// speakSentence fallback chain). Retry replays; Show text reveals the sentence
// so a listening drill can still be solved by reading.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getNoAudio, subscribeNoAudio, retryNoAudio, dismissNoAudio } from './audio.js';
import { useUiLanguage } from './useUiLanguage.js';

export default function NoAudioBanner() {
  const { t } = useUiLanguage();
  const [state, setState] = useState(() => getNoAudio());
  const [showText, setShowText] = useState(false);
  // Never cover the pinned action dock (rating bar / Continue): sit just above it.
  const [lift, setLift] = useState(0);
  useEffect(() => subscribeNoAudio((next) => { setState(next); setShowText(false); }), []);
  const open = !!state;
  useEffect(() => {
    if (!open) return undefined;
    const measure = () => {
      const foot = document.querySelector('.mn-stage-foot');
      const r = foot ? foot.getBoundingClientRect() : null;
      const next = r && r.height > 0 && r.top < window.innerHeight ? Math.ceil(window.innerHeight - r.top) : 0;
      setLift((prev) => (prev === next ? prev : next));
    };
    measure();
    const id = window.setInterval(measure, 250);
    window.addEventListener('resize', measure);
    return () => { window.clearInterval(id); window.removeEventListener('resize', measure); };
  }, [open]);
  if (!state) return null;

  const btn = {
    border: '0.5px solid color-mix(in oklab, var(--mn-text) 18%, transparent)',
    background: 'transparent', color: 'var(--mn-text)', borderRadius: 10,
    padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
  };
  const node = (
    <div
      role="alert"
      data-testid="no-audio-banner"
      style={{
        position: 'fixed', left: 0, right: 0, zIndex: 101, display: 'flex', justifyContent: 'center',
        bottom: lift > 0 ? `${lift + 8}px` : 'calc(env(safe-area-inset-bottom, 0px) + 84px)', padding: '0 20px', pointerEvents: 'none',
      }}
    >
      <div style={{
        pointerEvents: 'auto', maxWidth: 420, width: '100%', background: 'var(--mn-surface)',
        color: 'var(--mn-text)', boxShadow: 'var(--mn-shadow-3)', borderRadius: 14, padding: '12px 16px',
        border: '0.5px solid color-mix(in oklab, var(--mn-text) 12%, transparent)',
        display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14,
      }}>
        <div>{t('No audio for this sentence right now.')}</div>
        {showText && (
          <div lang="zh-Hans" data-testid="no-audio-text" style={{ fontSize: 20, fontWeight: 600 }}>{state.text}</div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" style={btn} onClick={() => retryNoAudio()}>{t('Retry')}</button>
          {!showText && <button type="button" style={btn} onClick={() => setShowText(true)}>{t('Show text')}</button>}
          <button type="button" style={btn} onClick={() => dismissNoAudio()}>{t('Dismiss')}</button>
        </div>
      </div>
    </div>
  );
  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
