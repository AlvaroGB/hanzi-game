import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SKILLS } from './data.js';
import { useUiLanguage } from './useUiLanguage.js';
import {
  applyTodayFocus,
  focusLocked,
  nextFocusSkills,
  readFocusSkills,
} from './todayFocus.js';

const ICONS = {
  recall: (
    <>
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-1.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" />
      <path d="M9.5 20h5" />
      <path d="M10.5 22.5h3" />
    </>
  ),
  reading: (
    <>
      <path d="M3 5.5c3-1.2 6-1 9 1v13c-3-2-6-2.2-9-1z" />
      <path d="M21 5.5c-3-1.2-6-1-9 1v13c3-2 6-2.2 9-1z" />
    </>
  ),
  listening: (
    <>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <path d="M4 15a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2z" />
      <path d="M20 15a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2z" />
    </>
  ),
  production: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0" />
      <path d="M12 17v3" />
      <path d="M9 20h6" />
    </>
  ),
  phonetics: (
    <>
      <path d="M4 10v4" />
      <path d="M8 7v10" />
      <path d="M12 4v16" />
      <path d="M16 8v8" />
      <path d="M20 11v2" />
    </>
  ),
  writing: (
    <>
      <path d="M4 20l4.2-1.1L19.5 7.6a2 2 0 0 0-2.8-2.8L5.4 16.1 4 20z" />
      <path d="M14.2 6.3l3.5 3.5" />
    </>
  ),
};

function StrokeIcon({ children }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function ResetMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 12a8 8 0 1 1-2.3-5.6" />
      <path d="M20 4.5V9h-4.5" />
    </svg>
  );
}

function CheckMark() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7.5" />
    </svg>
  );
}

function Caret() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

/**
 * Today's focus — a compact secondary control that sits in the path header
 * ("Focus: Balanced ▾"). The choices live in a small popover so the numbered
 * steps, not the configuration, are the first thing the learner sees.
 */
export default function TodayFocus({ snapshot, pathDone, steps, onApplied }) {
  const { t } = useUiLanguage();
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const triggerRef = useRef(null);
  const popRef = useRef(null);
  const skills = readFocusSkills();
  const lock = focusLocked(steps, pathDone);
  const names = skills
    .map((key) => t(SKILLS.find((s) => s.key === key)?.label || key))
    .join(' + ');
  const current = skills.length ? names : t('Balanced');
  let note;
  if (lock.finished) note = t('Focus locked for today · path done');
  else if (lock.locked) note = t('Focus locked for today · path mostly done');
  else if (skills.length) note = t('Other skills rest today.');
  else note = t('Every skill, the normal path.');

  const choose = (key) => {
    if (lock.locked) return;
    const next = nextFocusSkills(readFocusSkills(), key);
    if (applyTodayFocus(next, snapshot)) onApplied?.();
  };

  // Anchor the portalled popover under the trigger, right-aligned and clamped
  // to the viewport. Portalled to .mn-root (tokens live there) so it never gets
  // trapped under a later section's stacking context.
  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const place = () => {
      const r = triggerRef.current.getBoundingClientRect();
      const width = Math.min(280, window.innerWidth - 24);
      const left = Math.max(12, Math.min(r.right - width, window.innerWidth - width - 12));
      setPos({ top: r.bottom + 6, left, width });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (popRef.current?.contains(e.target) || triggerRef.current?.contains(e.target)) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      // The popover is portalled away from its trigger, so native Tab order
      // would jump past it. Keep Tab cycling inside the dialog while open.
      if (e.key === 'Tab' && popRef.current) {
        const items = [...popRef.current.querySelectorAll('button:not([disabled])')];
        e.preventDefault();
        if (!items.length) return;
        const i = items.indexOf(document.activeElement);
        const n = e.shiftKey
          ? (i <= 0 ? items.length - 1 : i - 1)
          : (i === -1 || i === items.length - 1 ? 0 : i + 1);
        items[n].focus();
      }
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  // Move focus into the dialog once it is placed: the selected option if it
  // can take focus, else the first enabled one, else the dialog itself.
  useEffect(() => {
    if (!open || !pos || !popRef.current) return;
    if (popRef.current.contains(document.activeElement)) return;
    const pop = popRef.current;
    const target = pop.querySelector('.mn-focus-opt[aria-pressed="true"]:not([disabled])')
      || pop.querySelector('.mn-focus-opt:not([disabled])')
      || pop;
    target.focus();
  }, [open, pos]);

  const portalRoot = typeof document !== 'undefined'
    ? (document.querySelector('.mn-root') || document.body)
    : null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="mn-focus-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        title={lock.locked ? note : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="mn-focus-trigger-k">{t('Focus')}</span>
        <span className="mn-focus-trigger-v">{current}</span>
        <Caret />
      </button>
      {open && portalRoot && createPortal(
        <div
          ref={popRef}
          className="mn-focus-pop"
          role="dialog"
          tabIndex={-1}
          aria-label={t("Today's focus")}
          style={pos ? { top: pos.top, left: pos.left, width: pos.width } : { visibility: 'hidden' }}
        >
          <p className="mn-focus-pop-note">{note}</p>
          <div className="mn-focus-pop-list" role="group" aria-label={t("Today's focus")}>
            <button
              type="button"
              data-focus="balanced"
              className="mn-focus-opt"
              aria-pressed={skills.length === 0}
              disabled={lock.locked}
              onClick={() => choose('balanced')}
            >
              <span className="mn-focus-opt-icon"><ResetMark /></span>
              <span className="mn-focus-opt-label">{t('Balanced')}</span>
              {skills.length === 0 && <span className="mn-focus-opt-check"><CheckMark /></span>}
            </button>
            {SKILLS.map((skill) => {
              const on = skills.includes(skill.key);
              return (
                <button
                  key={skill.key}
                  type="button"
                  data-focus={skill.key}
                  className="mn-focus-opt"
                  aria-pressed={on}
                  disabled={lock.locked}
                  onClick={() => choose(skill.key)}
                  style={{ '--mn-focus-skill': skill.color }}
                >
                  <span className="mn-focus-opt-icon"><StrokeIcon>{ICONS[skill.key]}</StrokeIcon></span>
                  <span className="mn-focus-opt-label">{t(skill.label)}</span>
                  {on && <span className="mn-focus-opt-check"><CheckMark /></span>}
                </button>
              );
            })}
          </div>
          {!lock.locked && (
            <p className="mn-focus-pop-help">{t('Pick 1–2 skills · Balanced resets')}</p>
          )}
        </div>,
        portalRoot,
      )}
    </>
  );
}
