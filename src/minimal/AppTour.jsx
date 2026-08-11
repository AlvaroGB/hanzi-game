import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const APP_TOUR_STEPS = [
  {
    key: 'welcome',
    tab: 'home',
    title: 'You just unlocked the map',
    kicker: 'Welcome',
    body: 'Most apps only quiz words. Here you grow four kinds of knowledge — meanings, characters, sounds, and grammar — and a short daily path so you always know what to do next. Two minutes. Worth it.',
    action: 'Show me around',
  },
  {
    key: 'today',
    tab: 'home',
    target: '[data-tour="today-hero"]',
    title: 'One screen for the whole day',
    kicker: 'Today',
    body: 'Your rank climbs as you finish cards. The percentages show how solid this HSK level is getting. The big button picks the right next work when you don’t want to decide.',
  },
  {
    key: 'path',
    tab: 'home',
    target: '[data-tour="today-path"]',
    title: 'A short path, then you’re free',
    kicker: 'Today’s path',
    body: 'Tick the rows top to bottom — meet words, refresh weak ones, train the ear or the hand when it matters. When everything’s done, the day is a win. Extra rounds are optional glory, not homework.',
  },
  {
    key: 'skills',
    tab: 'home',
    target: '[data-tour="skills-radar"]',
    title: 'Six ways to actually know a word',
    kicker: 'Skills',
    body: 'Remember it, read it, hear it, say it, feel the tones, write it. Each gets its own score so the app stops re-drilling what’s easy and hunts the gaps that still trip you up.',
  },
  {
    key: 'sounds',
    tab: 'sounds',
    // Anchored on the content column (not the full-height centered stage).
    target: '[data-tour="sounds-map"]',
    spotlightMaxHeight: 420,
    title: 'Hear Chinese before it blurs',
    kicker: 'Sounds',
    body: 'Tone Gym and this map train your ear on tones and syllables — no vocabulary required. Colours only move when you listen and answer, so progress here is real hearing, not wishful browsing.',
  },
  {
    key: 'characters',
    tab: 'characters',
    target: '[data-tour="characters-map"]',
    spotlightMaxHeight: 500,
    title: 'Every character has a place',
    kicker: 'Characters',
    body: 'A map of the shapes you’ll meet, ordered by how often they show up. Mark what you already know; green “Learned” only sticks after you prove it in study — not because you saw it once in a word.',
  },
  {
    key: 'meanings',
    tab: 'library',
    target: '[data-tour="meanings-shelf"]',
    spotlightMaxHeight: 500,
    title: 'Your living word shelf',
    kicker: 'Meanings',
    body: 'Every sense of every word lives here. Browse, search, peek at breakdowns. You can flag what’s familiar; true “Learned” still has to be won in a study session so the number stays honest.',
  },
  {
    key: 'grammar',
    tab: 'grammar',
    target: '[data-tour="grammar-rules-map"]',
    spotlightMaxHeight: 500,
    title: 'Patterns you can actually use',
    kicker: 'Grammar',
    body: 'Plain-language rules for how Chinese builds sentences — with examples and a short question to check you got it. They unlock as you study, so you never drown in a textbook chapter.',
  },
  {
    key: 'practice',
    tab: 'tales',
    target: '[data-tour="tales-grid"]',
    spotlightMaxHeight: 500,
    title: 'Where it starts to feel real',
    kicker: 'Practice',
    body: 'Short stories, grow your own sentences, focused drills. They open as you get stronger so the app stays fun — not a wall of locked features on day one.',
  },
  {
    key: 'teahouse',
    tab: 'teahouse',
    target: '[data-tour="teahouse-panel"]',
    spotlightMaxHeight: 520,
    title: 'A chat partner that knows your level',
    kicker: 'Tea House',
    body: 'Yun only speaks Chinese, remembers what you’ve studied, and you can tune her mood and attitude so she feels like a friend. She’s locked with an HSK 1+ badge until that foundation is solid — some rooms open only when you’re ready.',
  },
  {
    key: 'settings',
    tab: 'home',
    target: '[data-tour="guided-tour-button"]',
    title: 'You’re ready. Go play a card.',
    kicker: 'Finish',
    body: 'Hit Today’s path and earn your first rank. Replay this tour anytime from here or Settings → Help. The only wrong move is waiting for perfect readiness — start messy, get sharp.',
    action: "Let's go",
  },
];

const CARD_W = 340;
/** Content text fade (card shell stays put — avoids the tooltip flicker). */
const CONTENT_FADE_MS = 150;
/** Extra settle after a tab hop so the page enter + lazy paint can land. */
const TAB_SETTLE_MS = 300;
// Tabs that live under mobile "More" when their own nav button is missing.
const MORE_TABS = new Set(['grammar', 'tales', 'teahouse', 'stats']);

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function padBox(box, padX = 0, padY = padX) {
  if (!box) return null;
  return {
    left: box.left - padX,
    top: box.top - padY,
    width: box.width + padX * 2,
    height: box.height + padY * 2,
    right: box.left - padX + box.width + padX * 2,
    bottom: box.top - padY + box.height + padY * 2,
  };
}

function boxRight(box) {
  return box.left + box.width;
}

function boxBottom(box) {
  return box.top + box.height;
}

/** True if `inner` sits fully inside `outer` (for evenodd hole nesting). */
function boxContains(outer, inner, slack = 2) {
  if (!outer || !inner) return false;
  return (
    inner.left >= outer.left - slack
    && inner.top >= outer.top - slack
    && boxRight(inner) <= boxRight(outer) + slack
    && boxBottom(inner) <= boxBottom(outer) + slack
  );
}

function rectFromEl(el, { maxHeight = Infinity, pad = 0 } = {}) {
  if (!el || typeof window === 'undefined') return null;
  const r = el.getBoundingClientRect();
  if (!r || r.width <= 0 || r.height <= 0) return null;
  const margin = 8;
  const viewportBottom = window.innerHeight - margin;
  const rawTop = r.top;
  const height = Math.min(
    r.height,
    maxHeight,
    Math.max(0, viewportBottom - Math.max(rawTop, margin)),
  );
  const top = clamp(rawTop, margin, Math.max(margin, viewportBottom - height));
  const left = r.left;
  const width = r.width;
  return padBox(
    {
      top,
      left,
      width,
      height,
      right: left + width,
      bottom: top + height,
    },
    pad,
  );
}

function targetRectFor(step) {
  const selector = step?.target;
  if (!selector || typeof document === 'undefined') return null;
  const el = document.querySelector(selector);
  return rectFromEl(el, { maxHeight: step?.spotlightMaxHeight || Infinity, pad: 0 });
}

/** Desktop sidebar or mobile tab bar — kept clear of the blur. */
function chromeRectFor() {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector('.mn-sidebar') || document.querySelector('.mn-tabbar');
  return rectFromEl(el, { pad: 4 });
}

/** Nav button for the step’s tab (or “More” on mobile). */
function navElFor(step) {
  if (typeof document === 'undefined') return null;
  const tab = step?.tab || 'home';
  const direct = document.querySelector(`[data-tour="nav-${tab}"]`);
  if (direct) return direct;
  if (MORE_TABS.has(tab)) return document.querySelector('[data-tour="nav-more"]');
  return document.querySelector('[data-tour="nav-home"]');
}

function navRectFor(step) {
  return rectFromEl(navElFor(step), { pad: 2 });
}

/**
 * Full-screen dim/blur with even-odd holes so content + chrome stay sharp.
 * @param {{ left: number, top: number, width: number, height: number, r?: number }[]} holes
 */
function TourScrim({ holes }) {
  if (typeof window === 'undefined') return null;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const valid = (holes || []).filter((box) => box && box.width > 0 && box.height > 0);

  // path(evenodd): outer rect minus each hole.
  let d = `M0,0 H${w} V${h} H0 Z`;
  for (const box of valid) {
    const x = Math.max(0, box.left);
    const y = Math.max(0, box.top);
    const bw = Math.min(w - x, box.width);
    const bh = Math.min(h - y, box.height);
    if (bw <= 0 || bh <= 0) continue;
    // Rounded-ish hole via simple rect (clip-path path doesn't need perfect radii).
    d += ` M${x},${y} h${bw} v${bh} h${-bw} Z`;
  }

  return (
    <div
      className="mn-tour-scrim mn-tour-scrim-full"
      aria-hidden="true"
      style={{ clipPath: `path(evenodd, "${d}")` }}
    />
  );
}

/** Curved guide from nav item → content spotlight. */
function TourConnector({ from, to }) {
  if (!from || !to || typeof window === 'undefined') return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const edge = 10; // keep dots fully on-screen
  // Prefer right edge of nav → left edge of content (desktop sidebar).
  // On mobile tab bar, go upward from top-center of the tab.
  const navIsBottom = from.top > vh * 0.7;
  let x1;
  let y1;
  let x2;
  let y2;
  let c1x;
  let c1y;
  let c2x;
  let c2y;
  if (navIsBottom) {
    x1 = from.left + from.width / 2;
    y1 = from.top + 2;
    x2 = to.left + to.width / 2;
    y2 = boxBottom(to) - 2;
    c1x = x1;
    c1y = y1 - 48;
    c2x = x2;
    c2y = y2 + 48;
  } else {
    // Start just inside the nav chip so the endpoint is clearly visible,
    // not flush against the left viewport / sidebar edge.
    x1 = boxRight(from) - 6;
    y1 = from.top + from.height / 2;
    x2 = to.left + 8;
    y2 = to.top + Math.min(to.height * 0.35, 72);
    const gap = Math.max(48, x2 - x1);
    const mid = x1 + gap * 0.45;
    c1x = mid;
    c1y = y1;
    c2x = mid;
    c2y = y2;
  }
  x1 = clamp(x1, edge, vw - edge);
  y1 = clamp(y1, edge, vh - edge);
  x2 = clamp(x2, edge, vw - edge);
  y2 = clamp(y2, edge, vh - edge);
  const d = `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
  return (
    <svg
      className="mn-tour-connector"
      aria-hidden="true"
      width={vw}
      height={vh}
    >
      <path d={d} className="mn-tour-connector-line" />
      <circle cx={x1} cy={y1} r={5} className="mn-tour-connector-dot" />
      <circle cx={x2} cy={y2} r={5} className="mn-tour-connector-dot" />
    </svg>
  );
}

function placeCard(rect, navRect) {
  if (typeof window === 'undefined') return { left: 16, top: 80 };
  const margin = 16;
  const width = Math.min(CARD_W, window.innerWidth - margin * 2);
  // Keep card out of the sidebar strip when present.
  const leftMin = navRect && navRect.left < window.innerWidth * 0.4
    ? Math.max(margin, Math.ceil(navRect.right + 12))
    : margin;
  if (!rect) {
    return {
      width,
      left: clamp((window.innerWidth - width) / 2, leftMin, window.innerWidth - width - margin),
      top: Math.max(64, Math.min(window.innerHeight - 320, window.innerHeight * 0.22)),
    };
  }
  const below = rect.bottom + 14;
  const above = rect.top - 236;
  const estimatedCardH = 260;
  const useBelow = below + estimatedCardH < window.innerHeight || above < margin;
  const left = clamp(
    rect.left + rect.width / 2 - width / 2,
    leftMin,
    window.innerWidth - width - margin,
  );
  const rawTop = useBelow ? below : above;
  const top = clamp(rawTop, margin, Math.max(margin, window.innerHeight - estimatedCardH - margin));
  return { width, left, top };
}

export default function AppTour({ open, onClose, onNavigate }) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [navRect, setNavRect] = useState(null);
  const [chromeRect, setChromeRect] = useState(null);
  /** True while the card body is faded for a step handoff (shell stays solid). */
  const [bodyFading, setBodyFading] = useState(false);
  /** One-shot entrance pop when the tour first opens. */
  const [cardEnter, setCardEnter] = useState(false);
  /** True while a tab hop is settling (spotlight may lag; keep last card pos). */
  const [tabSettling, setTabSettling] = useState(false);
  const cardRef = useRef(null);
  const movingRef = useRef(false);
  const timersRef = useRef([]);
  const lastCardPosRef = useRef(null);
  const step = APP_TOUR_STEPS[index] || APP_TOUR_STEPS[0];
  const total = APP_TOUR_STEPS.length;

  const clearTimers = () => {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
  };

  const refreshRects = () => {
    setRect(targetRectFor(step));
    setNavRect(navRectFor(step));
    setChromeRect(chromeRectFor());
  };

  useEffect(() => {
    if (!open) return;
    setIndex(0);
    setBodyFading(false);
    setTabSettling(false);
    setCardEnter(true);
    movingRef.current = false;
    lastCardPosRef.current = null;
    clearTimers();
    const t = setTimeout(() => setCardEnter(false), 320);
    timersRef.current.push(t);
  }, [open]);

  useEffect(() => () => clearTimers(), []);

  useEffect(() => {
    if (!open) return undefined;
    onNavigate?.(step.tab || 'home');
    let raf = 0;
    const update = () => {
      refreshRects();
      raf = requestAnimationFrame(refreshRects);
    };
    // After a tab hop, wait a beat for the page enter animation + lazy paint.
    const delay = tabSettling ? 60 : 0;
    const kick = setTimeout(() => {
      raf = requestAnimationFrame(update);
    }, delay);
    const poll = setInterval(refreshRects, 200);
    return () => {
      clearTimeout(kick);
      cancelAnimationFrame(raf);
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, index]);

  const goTo = (nextIndex) => {
    const next = clamp(nextIndex, 0, total - 1);
    if (next === index || movingRef.current) return;
    const nextStep = APP_TOUR_STEPS[next];
    const tabChanging = (nextStep?.tab || 'home') !== (step.tab || 'home');

    movingRef.current = true;
    // Fade only the copy — the card chrome stays put so it never "pops" again.
    setBodyFading(true);
    if (tabChanging) {
      setTabSettling(true);
      // Start the shell transition while the body is already dimming.
      onNavigate?.(nextStep.tab || 'home');
    }

    const t1 = setTimeout(() => {
      setIndex(next);
      // Same-tab: reveal new copy quickly. Tab hop: hold fade until page settles.
      const settle = tabChanging ? TAB_SETTLE_MS : 40;
      const t2 = setTimeout(() => {
        setBodyFading(false);
        setTabSettling(false);
        movingRef.current = false;
      }, settle);
      timersRef.current.push(t2);
    }, CONTENT_FADE_MS);
    timersRef.current.push(t1);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (index >= total - 1) onClose?.();
        else goTo(index + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(index - 1);
      }
    };
    const onWindow = () => refreshRects();
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onWindow);
    window.addEventListener('scroll', onWindow, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onWindow);
      window.removeEventListener('scroll', onWindow, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, total, onClose, index, step.target, step.tab]);

  // Focus once on open — re-focusing every step can scroll/jump the layer.
  useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => cardRef.current?.focus());
    return () => cancelAnimationFrame(raf);
  }, [open]);

  // Mark the live nav button so CSS can emphasize it under the clear chrome.
  useEffect(() => {
    if (!open) return undefined;
    const el = navElFor(step);
    el?.classList.add('is-tour-nav');
    return () => { el?.classList.remove('is-tour-nav'); };
  }, [open, index, step]);

  const card = useMemo(() => {
    const next = placeCard(rect, chromeRect || navRect);
    // While a tab is settling the target may be missing — hold the previous
    // placement so the tooltip doesn't jump to the viewport centre and back.
    if (!rect && tabSettling && lastCardPosRef.current) {
      return lastCardPosRef.current;
    }
    lastCardPosRef.current = next;
    return next;
  }, [rect, chromeRect, navRect, tabSettling]);
  if (!open) return null;

  const canBack = index > 0;
  const isLast = index >= total - 1;
  const nextLabel = step.action || (isLast ? 'Finish' : 'Next');
  const swapping = bodyFading || tabSettling;
  const cardClass = [
    'mn-tour-card',
    cardEnter ? 'is-enter' : '',
  ].filter(Boolean).join(' ');

  // Holes in the blur: full sidebar/tabbar + content target.
  // IMPORTANT: evenodd flips fill for nested holes — never punch the nav chip
  // on top of the chrome hole (that re-blurs the active item, the inverse of
  // what we want). Nav stays clear via the chrome hole + is-tour-nav styles.
  const holes = [];
  if (chromeRect) {
    holes.push({
      left: chromeRect.left,
      top: chromeRect.top,
      width: chromeRect.width,
      height: chromeRect.height,
    });
  }
  if (rect) {
    holes.push({
      left: rect.left - 10,
      top: rect.top - 10,
      width: rect.width + 20,
      height: rect.height + 20,
    });
  }
  // Only cut a nav hole when chrome isn't already covering it (e.g. rare
  // layouts where the tab lives outside the measured chrome rect).
  if (navRect && !boxContains(chromeRect, navRect)) {
    holes.push({
      left: navRect.left - 6,
      top: navRect.top - 4,
      width: navRect.width + 12,
      height: navRect.height + 8,
    });
  }

  const contentSpotlight = rect
    ? padBox(rect, 8)
    : null;
  const navSpotlight = navRect
    ? padBox(navRect, 4, 3)
    : null;

  const node = (
    <div className={`mn-tour-layer${swapping ? ' is-swapping' : ''}`} aria-live="polite">
      <TourScrim holes={holes} />
      {contentSpotlight && (
        <div
          className="mn-tour-spotlight"
          aria-hidden="true"
          style={{
            ...contentSpotlight,
            opacity: tabSettling && bodyFading ? 0.25 : 1,
          }}
        />
      )}
      {navSpotlight && (
        <div
          className="mn-tour-spotlight mn-tour-spotlight-nav"
          aria-hidden="true"
          style={{
            ...navSpotlight,
            opacity: tabSettling && bodyFading ? 0.45 : 1,
          }}
        />
      )}
      {navSpotlight && contentSpotlight && !(tabSettling && bodyFading) && (
        <TourConnector from={navSpotlight} to={contentSpotlight} />
      )}
      <section
        ref={cardRef}
        className={cardClass}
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
        {/* Body fades between steps; chrome (progress + actions) stays solid. */}
        <div className={`mn-tour-card-body${bodyFading ? ' is-fading' : ''}`}>
          <div className="mn-eyebrow" style={{ color: 'var(--mn-tint)' }}>{step.kicker}</div>
          <h2 className="mn-title-2" style={{ margin: '6px 0 8px' }}>{step.title}</h2>
          <p className="mn-body" style={{ margin: 0, color: 'var(--mn-text-2)', lineHeight: 1.45 }}>
            {step.body}
          </p>
        </div>
        <div className="mn-tour-actions">
          <button type="button" className="mn-pill mn-pressable" onClick={onClose} disabled={swapping}>
            Skip
          </button>
          <div className="mn-tour-actions-end">
            {canBack && (
              <button
                type="button"
                className="mn-pill mn-pressable"
                disabled={swapping}
                onClick={() => goTo(index - 1)}
              >
                Back
              </button>
            )}
            <button
              type="button"
              className="mn-cta mn-tour-cta"
              disabled={swapping}
              onClick={() => {
                if (isLast) onClose?.();
                else goTo(index + 1);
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
