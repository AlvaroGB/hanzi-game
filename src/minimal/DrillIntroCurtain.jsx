// Shared shiny “level load” curtain for focused-drill starts.
// Confirm mode (default) requires Tap/Space so the learner reads what
// they’re about to train.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hapticTap } from './drillCards.jsx';
import Kbd from './keyboard/Kbd.jsx';
import { usePressedKeyFlash } from './keyboard/usePressedKeyFlash.js';
import { playUiSfx } from './uiSfx.js';
import { useUiLanguage } from './useUiLanguage.js';

/** Crossfade out — keep in sync with tokens.css `.mn-discover-curtain-out`. */
export const CURTAIN_FADE_MS = 560;
/** Default hold before auto-dismiss in `dismiss="hold"`. */
export const CURTAIN_HOLD_MS = 2600;

function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

/** Stable ink-splash droplets (no Math.random in render). */
export function makeCurtainDrops(count = 12) {
  const drops = [];
  const reach = 78;
  for (let i = 0; i < count; i++) {
    const jitter = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const frac = (i + 0.5) / count;
    const angle = frac * Math.PI * 2 + jitter * 0.55;
    const dist = reach * (0.55 + Math.abs(jitter) * 0.55);
    drops.push({
      tx: `${Math.cos(angle) * dist}px`,
      ty: `${Math.sin(angle) * dist}px`,
      sz: 5 + Math.abs(jitter) * 7,
      dly: Math.abs(jitter) * 70,
    });
  }
  return drops;
}

const MIX_CURTAIN_DAY_KEY = 'hanzi_mix_curtain_day';

function localDayStamp() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function smartMixCurtainPending() {
  try { return localStorage.getItem(MIX_CURTAIN_DAY_KEY) !== localDayStamp(); }
  catch { return true; }
}

export function markSmartMixCurtainShown() {
  try { localStorage.setItem(MIX_CURTAIN_DAY_KEY, localDayStamp()); } catch { /* */ }
}

/** Named / focused sittings always get a curtain. Smart Mix: at most once a day. */
export function sessionWantsDrillIntro({
  focusDrill = null,
  focusSkill = null,
  weakOnly = false,
  refreshOnly = false,
  wordId = null,
  reviewLearning = false,
} = {}) {
  if (focusDrill || focusSkill || weakOnly || refreshOnly || wordId || reviewLearning) return true;
  return smartMixCurtainPending();
}

/**
 * Per-round Endless Mode on the flash screen. Session-scoped only (never saved).
 * Hidden for closed / discovery banks where “keep pulling cards” isn’t meaningful:
 *   • char-discover — next-frontier glyphs are a finite meet set
 *   • single-word focus — fixed mini-session of modes for one meaning
 */
export function sessionAllowsEndlessMode({
  focusDrill = null,
  wordId = null,
} = {}) {
  if (wordId) return false;
  if (focusDrill === 'char-discover') return false;
  return true;
}

/**
 * @param {{
 *   title: string,
 *   sub?: string,
 *   tag?: string,
 *   glyph?: string,
 *   tint?: string,
 *   floatGlyphs?: string[],
 *   dismiss?: 'confirm' | 'hold',
 *   holdMs?: number,
 *   isDesktop?: boolean,
 *   ariaLabel?: string,
 *   allowEndless?: boolean,
 *   endless?: boolean,
 *   onEndlessChange?: (next: boolean) => void,
 *   skills?: Array<{ key: string, label: string, color?: string }>,
 *   lines?: string[],
 *   onDone: () => void,
 * }} props
 */
export default function DrillIntroCurtain({
  title,
  sub = '',
  tag = 'Drill',
  glyph = '练',
  tint = 'var(--mn-tint)',
  floatGlyphs = [],
  dismiss = 'confirm',
  holdMs = CURTAIN_HOLD_MS,
  isDesktop = false,
  ariaLabel,
  allowEndless = false,
  endless = false,
  onEndlessChange,
  skills = [],
  lines = [],
  onDone,
}) {
  const { t } = useUiLanguage();
  const [phase, setPhase] = useState('intro'); // intro | outro
  const drops = useMemo(() => makeCurtainDrops(12), []);
  const { pressedKey, flashKey } = usePressedKeyFlash();
  // Keep onDone out of the outro effect deps — an inline () => setX(true) from
  // the parent would otherwise clear/restart the fade timer every render and
  // leave the curtain stuck (or fire late / never).
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const floats = useMemo(() => {
    const glyphs = (floatGlyphs || []).filter(Boolean).slice(0, 5);
    const n = Math.max(1, glyphs.length);
    return glyphs.map((g, i) => {
      const angle = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
      const dist = 118 + (i % 2) * 18;
      return {
        g,
        x: `${Math.cos(angle) * dist}px`,
        y: `${Math.sin(angle) * dist}px`,
        dly: 220 + i * 70,
      };
    });
  }, [floatGlyphs]);

  const beginOutro = useCallback(() => {
    setPhase((p) => (p === 'intro' ? 'outro' : p));
  }, []);

  const dismissCurtain = useCallback(() => {
    if (phase !== 'intro') return;
    try { hapticTap(); } catch { /* */ }
    playUiSfx('curtain');
    beginOutro();
  }, [phase, beginOutro]);

  // Hold mode: auto-advance (tap/Space only accelerates). Confirm: wait for user.
  useEffect(() => {
    if (phase !== 'intro' || dismiss !== 'hold') return undefined;
    if (prefersReducedMotion()) {
      beginOutro();
      return undefined;
    }
    const t = setTimeout(beginOutro, holdMs);
    return () => clearTimeout(t);
  }, [phase, dismiss, holdMs, beginOutro]);

  useEffect(() => {
    if (phase !== 'outro') return undefined;
    const t = setTimeout(() => onDoneRef.current?.(), CURTAIN_FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'intro' || !isDesktop) return undefined;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flashKey(e.key === 'Enter' ? 'enter' : 'space');
        dismissCurtain();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, isDesktop, dismissCurtain, flashKey]);

  const hint = isDesktop
    ? (dismiss === 'hold' ? t('Space to continue') : t('Space to start'))
    : (dismiss === 'hold' ? t('Tap to continue') : t('Tap to start'));

  return (
    <div
      className={`mn-discover-curtain${phase === 'outro' ? ' is-leaving' : ''}`}
      style={{ '--mn-curtain-tint': tint, color: tint }}
      onClick={dismissCurtain}
      role="dialog"
      aria-label={ariaLabel || title}
      aria-hidden={phase === 'outro'}
    >
      <div className="mn-discover-curtain-wash" aria-hidden="true" />
      <div className="mn-discover-curtain-scan" aria-hidden="true" />

      <div className="mn-discover-curtain-burst" aria-hidden="true">
        <span className="mn-burst-ring" />
        <span className="mn-burst-ring" style={{ '--dly': '180ms' }} />
        {drops.map((d, i) => (
          <span
            key={i}
            className="mn-burst-drop"
            style={{
              '--tx': d.tx,
              '--ty': d.ty,
              '--sz': `${d.sz}px`,
              '--dur': '720ms',
              '--dly': `${d.dly}ms`,
            }}
          />
        ))}
      </div>

      <div className="mn-discover-curtain-mark mn-hanzi-kai" aria-hidden="true">{glyph}</div>

      {floats.map((f) => (
        <span
          key={f.g + f.dly}
          className="mn-discover-float mn-hanzi"
          style={{ '--fx': f.x, '--fy': f.y, '--dly': `${f.dly}ms` }}
          aria-hidden="true"
        >
          {f.g}
        </span>
      ))}

      <div className="mn-discover-curtain-copy">
        {tag ? <div className="mn-discover-finale-tag">{tag}</div> : null}
        <div className="mn-discover-slam mn-display">{title}</div>
        {sub ? <div className="mn-discover-curtain-sub">{sub}</div> : null}
        {skills.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 12 }}>
            {skills.map((s) => (
              <span
                key={s.key}
                className="mn-pill"
                style={{
                  color: s.color || 'var(--mn-text-2)',
                  background: `color-mix(in oklab, ${s.color || 'var(--mn-text)'} 14%, transparent)`,
                }}
              >
                {s.label}
              </span>
            ))}
          </div>
        )}
        {lines.length > 0 && (
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 320 }}>
            {lines.map((line) => (
              <div key={line} className="mn-caption" style={{ color: 'var(--mn-text-2)', lineHeight: 1.4, textAlign: 'center' }}>
                {line}
              </div>
            ))}
          </div>
        )}
        <div className="mn-discover-curtain-bar" aria-hidden="true">
          <span />
        </div>
        <div className="mn-caption mn-discover-curtain-hint">
          {isDesktop
            ? <span><Kbd active={pressedKey === 'space' || pressedKey === 'enter'}>Space</Kbd> {dismiss === 'hold' ? t('continue') : t('start')}</span>
            : hint}
        </div>
        {allowEndless ? (
          <button
            type="button"
            className={`mn-discover-endless${endless ? ' is-on' : ''}`}
            aria-pressed={endless}
            onClick={(e) => {
              // Curtain root also listens for click-to-dismiss — keep this local.
              e.stopPropagation();
              onEndlessChange?.(!endless);
            }}
          >
            {endless ? t('Endless Mode on') : t('Enable Endless Mode')}
          </button>
        ) : null}
      </div>
    </div>
  );
}
