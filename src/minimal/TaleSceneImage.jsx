import { useState } from 'react';
import { taleSceneAlt, taleSceneSrc, taleSceneAppSrc } from '../utils/taleScenes.js';
import { retryImageOnFallback } from '../utils/mediaHost.js';

function SceneFallback({ story, aspectRatio = '16 / 9', rounded = 14 }) {
  const topic = story?.topic || 'story';
  return (
    <div
      aria-hidden
      style={{
        aspectRatio,
        borderRadius: rounded,
        background: `linear-gradient(135deg,
          color-mix(in oklab, var(--mn-tint) 18%, var(--mn-surface-2)) 0%,
          color-mix(in oklab, var(--mn-tint) 6%, var(--mn-surface)) 100%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <span className="mn-caption" style={{ fontSize: 12, opacity: 0.55, textTransform: 'capitalize' }}>
        {topic}
      </span>
    </div>
  );
}

export default function TaleSceneImage({
  story,
  aspectRatio = '16 / 9',
  rounded = 14,
  style,
  className,
  sizes = '(max-width: 680px) 100vw, 680px',
}) {
  const src = taleSceneSrc(story);
  const [failed, setFailed] = useState(false);

  const rejectImage = () => setFailed(true);
  const handleLoad = (e) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (!naturalWidth || !naturalHeight || naturalWidth < 64 || naturalHeight < 64) rejectImage();
  };

  if (!src || failed) {
    return <SceneFallback story={story} aspectRatio={aspectRatio} rounded={rounded} />;
  }

  return (
    <div
      className={className}
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: rounded,
        aspectRatio,
        background: 'var(--mn-surface-2)',
        ...style,
      }}
    >
      <img
        key={src}
        src={src}
        alt={taleSceneAlt(story)}
        loading="lazy"
        decoding="async"
        sizes={sizes}
        onLoad={handleLoad}
        onError={(e) => { if (!retryImageOnFallback(e.currentTarget, taleSceneAppSrc(story))) rejectImage(); }}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
    </div>
  );
}