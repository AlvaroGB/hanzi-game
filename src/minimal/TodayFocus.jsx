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

export default function TodayFocus({ snapshot, pathDone, steps, onApplied }) {
  const { t } = useUiLanguage();
  const skills = readFocusSkills();
  const lock = focusLocked(steps, pathDone);
  const names = skills
    .map((key) => t(SKILLS.find((s) => s.key === key)?.label || key))
    .join(' + ');
  let caption;
  if (lock.finished) caption = t('Focus locked for today · path done');
  else if (lock.locked) caption = t('Focus locked for today · path mostly done');
  else if (skills.length) caption = `${t("Today's focus")} · ${names} — ${t('other skills rest today')}`;
  else caption = `${t("Today's focus")} · ${t('Every skill, the normal path')}`;

  const choose = (key) => {
    if (lock.locked) return;
    const next = nextFocusSkills(readFocusSkills(), key);
    if (applyTodayFocus(next, snapshot)) onApplied?.();
  };

  return (
    <div className="mn-today-focus">
      <p className="mn-caption mn-today-focus-caption">{caption}</p>
      <div className="mn-today-focus-grid" role="group" aria-label={t("Today's focus")}>
        <button
          type="button"
          data-focus="balanced"
          className="mn-focus-btn mn-focus-balanced"
          aria-pressed={skills.length === 0}
          disabled={lock.locked}
          onClick={() => choose('balanced')}
        >
          {skills.length === 0 ? <CheckMark /> : <ResetMark />}
          {t('Balanced')}
        </button>
        {SKILLS.map((skill) => {
          const on = skills.includes(skill.key);
          return (
            <button
              key={skill.key}
              type="button"
              data-focus={skill.key}
              className="mn-focus-btn"
              aria-pressed={on}
              disabled={lock.locked}
              onClick={() => choose(skill.key)}
            >
              <StrokeIcon>{ICONS[skill.key]}</StrokeIcon>
              <span className="mn-focus-label">{t(skill.label)}</span>
              <span className={`mn-focus-box${on ? ' is-on' : ''}`} aria-hidden="true">
                {on ? <CheckMark /> : null}
              </span>
            </button>
          );
        })}
      </div>
      {!lock.locked && (
        <p className="mn-today-focus-help">{t('Pick 1–2 skills · Balanced resets')}</p>
      )}
    </div>
  );
}
