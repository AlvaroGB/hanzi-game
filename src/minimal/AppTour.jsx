import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const APP_TOUR_STEPS = [
  {
    key: 'welcome',
    tab: 'home',
    title: 'A quick map of the app',
    kicker: 'Guided tour',
    body: 'Hanzi Samurai is deeper than one flashcard deck. This tour shows where daily study, knowledge maps, grammar, and practice experiences live.',
    action: 'Start tour',
  },
  {
    key: 'today',
    tab: 'home',
    target: '[data-tour="today-hero"]',
    title: 'Today is your cockpit',
    kicker: 'Today',
    body: 'The hero keeps the day simple: daily rank, HSK progress, and one clear button. Use it when you want the app to choose the right next work.',
  },
  {
    key: 'path',
    tab: 'home',
    target: '[data-tour="today-path"]',
    title: 'Follow the path, then stop',
    kicker: 'Today’s path',
    body: 'This is the daily proposal. Work down the rows until they are ticked off. After that, extra Smart Mix is optional, not homework.',
  },
  {
    key: 'skills',
    tab: 'home',
    target: '[data-tour="skills-radar"]',
    title: 'Six skills, one meaning',
    kicker: 'Skills',
    body: 'Recall, Read, Listen, Use, Pronounce, and Write are tracked separately. That is how the app finds blind spots instead of repeating what already feels easy.',
  },
  {
    key: 'sounds',
    tab: 'sounds',
    target: '[data-tour="sounds-map"]',
    spotlightMaxHeight: 520,
    title: 'Sounds are ear training',
    kicker: 'Sounds',
    body: 'Tone Gym and the Sound Map train perception first: tones, initials, finals, and tricky contrasts. Colours come from listening trials, not browsing.',
  },
  {
    key: 'characters',
    tab: 'characters',
    target: '[data-tour="characters-map"]',
    spotlightMaxHeight: 500,
    title: 'Characters are their own map',
    kicker: 'Characters',
    body: 'Here you see glyph coverage, components, and handwriting work. A character becomes Learned through real study evidence, not just because a compound used it.',
  },
  {
    key: 'meanings',
    tab: 'library',
    target: '[data-tour="meanings-shelf"]',
    spotlightMaxHeight: 500,
    title: 'Meanings are the main shelf',
    kicker: 'Meanings',
    body: 'This is the browsable inventory of semantic entries. Manual marks can organise what feels familiar, while Learned stays earned through Study.',
  },
  {
    key: 'grammar',
    tab: 'grammar',
    target: '[data-tour="grammar-rules-map"]',
    spotlightMaxHeight: 500,
    title: 'Grammar is a knowledge track too',
    kicker: 'Grammar rules',
    body: 'Grammar rules use the same learning language: Seen, Learning, Learned, plus review when they are due. Short explanations keep patterns bounded.',
  },
  {
    key: 'practice',
    tab: 'tales',
    target: '[data-tour="tales-grid"]',
    spotlightMaxHeight: 500,
    title: 'Practice turns knowledge into context',
    kicker: 'Practice',
    body: 'Tales, Tea House, Sentence Bloom, and focused drills are where studied material starts feeling alive. They unlock gradually so the app stays learnable.',
  },
  {
    key: 'settings',
    tab: 'home',
    target: '[data-tour="guided-tour-button"]',
    title: 'You can replay this anytime',
    kicker: 'Help',
    body: 'Use the tour button on Today, or open Settings → Help & about. When in doubt, take Today’s path; the rest is there when curiosity wakes up.',
    action: 'Finish',
  },
];

const CARD_W = 340;

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function targetRectFor(step) {
  const selector = step?.target;
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  const margin = 14;
  const viewportBottom = window.innerHeight - margin;
  const visibleTop = clamp(rect.top, margin, viewportBottom);
  const visibleBottom = clamp(rect.bottom, margin, viewportBottom);
  const visibleHeight = Math.max(0, visibleBottom - visibleTop);
  const maxHeight = step?.spotlightMaxHeight || Infinity;
  const height = Math.min(rect.height, visibleHeight || rect.height, maxHeight);
  const top = clamp(visibleTop, margin, Math.max(margin, viewportBottom - height));
  return {
    top,
    left: rect.left,
    width: rect.width,
    height,
    right: rect.right,
    bottom: top + height,
  };
}

function placeCard(rect) {
  if (typeof window === 'undefined') return { left: 16, top: 80 };
  const margin = 16;
  const width = Math.min(CARD_W, window.innerWidth - margin * 2);
  if (!rect) {
    return {
      width,
      left: (window.innerWidth - width) / 2,
      top: Math.max(64, Math.min(window.innerHeight - 320, window.innerHeight * 0.22)),
    };
  }
  const below = rect.bottom + 14;
  const above = rect.top - 236;
  const estimatedCardH = 260;
  const useBelow = below + estimatedCardH < window.innerHeight || above < margin;
  const left = clamp(rect.left + rect.width / 2 - width / 2, margin, window.innerWidth - width - margin);
  const rawTop = useBelow ? below : above;
  const top = clamp(rawTop, margin, Math.max(margin, window.innerHeight - estimatedCardH - margin));
  return { width, left, top };
}

function TourScrim({ rect }) {
  if (!rect || typeof window === 'undefined') {
    return <div className="mn-tour-scrim mn-tour-scrim-full" aria-hidden="true" />;
  }
  const pad = 10;
  const top = Math.max(0, rect.top - pad);
  const left = Math.max(0, rect.left - pad);
  const right = Math.min(window.innerWidth, rect.right + pad);
  const bottom = Math.min(window.innerHeight, rect.bottom + pad);
  const pieces = [
    { key: 'top', left: 0, top: 0, width: window.innerWidth, height: top },
    { key: 'bottom', left: 0, top: bottom, width: window.innerWidth, height: Math.max(0, window.innerHeight - bottom) },
    { key: 'left', left: 0, top, width: left, height: Math.max(0, bottom - top) },
    { key: 'right', left: right, top, width: Math.max(0, window.innerWidth - right), height: Math.max(0, bottom - top) },
  ];
  return pieces.map((piece) => (
    <div
      key={piece.key}
      className="mn-tour-scrim mn-tour-scrim-piece"
      aria-hidden="true"
      style={piece}
    />
  ));
}

export default function AppTour({ open, onClose, onNavigate }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const cardRef = useRef(null);
  const step = APP_TOUR_STEPS[index] || APP_TOUR_STEPS[0];
  const total = APP_TOUR_STEPS.length;

  const refreshRect = () => {
    setRect(targetRectFor(step));
  };

  useEffect(() => {
    if (!open) return;
    setIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    onNavigate?.(step.tab || 'home');
    let raf = 0;
    const update = () => {
      refreshRect();
      raf = requestAnimationFrame(refreshRect);
    };
    raf = requestAnimationFrame(update);
    const poll = setInterval(refreshRect, 180);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIndex((i) => Math.min(total - 1, i + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    const onWindow = () => refreshRect();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onWindow);
    window.addEventListener('scroll', onWindow, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onWindow);
      window.removeEventListener('scroll', onWindow, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, total, onClose, step.target]);

  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => cardRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [open, index]);

  const card = useMemo(() => placeCard(rect), [rect]);
  if (!open) return null;

  const canBack = index > 0;
  const isLast = index >= total - 1;
  const nextLabel = step.action || (isLast ? 'Finish' : 'Next');

  const node = (
    <div className="mn-tour-layer" aria-live="polite">
      <TourScrim rect={rect} />
      {rect && (
        <div
          className="mn-tour-spotlight"
          aria-hidden="true"
          style={{
            left: rect.left - 8,
            top: rect.top - 8,
            width: rect.width + 16,
            height: rect.height + 16,
          }}
        />
      )}
      <section
        ref={cardRef}
        className="mn-tour-card"
        role="dialog"
        aria-modal="false"
        aria-label={`${step.kicker}: ${step.title}`}
        tabIndex={-1}
        style={{ left: card.left, top: card.top, width: card.width }}
      >
        <div className="mn-tour-progress" aria-label={`Step ${index + 1} of ${total}`}>
          {APP_TOUR_STEPS.map((s, i) => (
            <span key={s.key} className={i <= index ? 'is-on' : ''} />
          ))}
        </div>
        <div className="mn-eyebrow" style={{ color: 'var(--mn-tint)' }}>{step.kicker}</div>
        <h2 className="mn-title-2" style={{ margin: '6px 0 8px' }}>{step.title}</h2>
        <p className="mn-body" style={{ margin: 0, color: 'var(--mn-text-2)', lineHeight: 1.45 }}>
          {step.body}
        </p>
        <div className="mn-tour-actions">
          <button type="button" className="mn-pill mn-pressable" onClick={onClose}>
            Skip
          </button>
          <div style={{ display: 'flex', gap: 8, marginLeft: 'auto' }}>
            {canBack && (
              <button
                type="button"
                className="mn-pill mn-pressable"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
              >
                Back
              </button>
            )}
            <button
              type="button"
              className="mn-cta"
              style={{ height: 34, padding: '0 14px', fontSize: 14 }}
              onClick={() => {
                if (isLast) onClose?.();
                else setIndex((i) => Math.min(total - 1, i + 1));
              }}
            >
              {nextLabel}
            </button>
          </div>
        </div>
      </section>
    </div>
  );

  const root = typeof document !== 'undefined' ? document.querySelector('.mn-root') : null;
  return root ? createPortal(node, root) : node;
}
