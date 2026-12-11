// ── Knowledge detail: one action pattern for all four lenses ────────────────
// Meanings, Characters, Sounds and Grammar detail panes share one reading
// order so a learner never has to re-learn where "do something" lives:
//
//   item + listen  →  ONE status line  →  ONE primary  →  ≤2 secondaries  →  reference
//
// The status line speaks the unified ladder (Not yet → Seen/Heard → Learning →
// Learned) and, on Meanings and Characters, carries the only status control:
// "I know this" / "Undo". The primary always names what you'll practise and is
// tied to the selected item. The tab-level action (Study new words, Learn new
// characters, …) lives once per tab in the PageHeader actions slot.

import { INVENTORY_ACCENT, INVENTORY_LEGEND } from './inventoryStatus.js';
import { useUiLanguage } from './useUiLanguage.js';

/**
 * Status line: coloured dot + ladder label + optional detail, with the status
 * control ("I know this" or "Undo") pushed to the right.
 *
 * @param {'unseen'|'exposed'|'learning'|'trained'} level inventory ladder key
 * @param {'meanings'|'characters'|'sounds'} domain ladder wording (Sounds says Heard)
 * @param {string} [label] override the ladder label (e.g. "To refresh", "Locked")
 * @param {string} [detail] short evidence ("seen 36×", "4 of 6 right")
 * @param {'know'|'undo'|null} control which status control to show
 */
export function KnowledgeStatusLine({
  level = 'unseen',
  domain = 'meanings',
  label = null,
  detail = null,
  accent = null,
  control = null,
  onKnow,
  onUndo,
  testId = 'knowledge-status',
}) {
  const { t } = useUiLanguage();
  const color = accent || INVENTORY_ACCENT[level] || INVENTORY_ACCENT.unseen;
  const ladder = INVENTORY_LEGEND[domain] || INVENTORY_LEGEND.meanings;
  const text = label || ladder[level] || ladder.unseen;
  return (
    <div className="mn-kd-status" data-testid={testId} data-level={level}>
      <span className="mn-kd-status-dot" aria-hidden="true" style={{ background: color }} />
      <span className="mn-kd-status-text">
        <span className="mn-kd-status-label" style={{ color }}>{t(text)}</span>
        {detail ? <span className="mn-kd-status-detail">{' · '}{detail}</span> : null}
      </span>
      {control === 'know' && onKnow && (
        <button
          type="button"
          className="mn-kd-know mn-pressable"
          data-testid="knowledge-know"
          onClick={onKnow}
        >
          {t('I know this')}
        </button>
      )}
      {control === 'undo' && onUndo && (
        <button
          type="button"
          className="mn-kd-know mn-pressable"
          data-testid="knowledge-undo"
          onClick={onUndo}
        >
          {t('Undo')}
        </button>
      )}
    </div>
  );
}

/**
 * One primary (.mn-cta, names what you'll practise) + at most two tonal
 * secondaries on one row. `hint` is a one-line caption under the primary
 * (e.g. which word a character session runs through).
 */
export function KnowledgeActions({ primary = null, secondary = [] }) {
  const sec = (secondary || []).filter(Boolean).slice(0, 2);
  if (!primary && sec.length === 0) return null;
  return (
    <div className="mn-kd-actions">
      {primary && (
        <button
          type="button"
          className="mn-cta mn-kd-primary"
          data-testid={primary.testId || 'knowledge-primary'}
          disabled={!!primary.disabled}
          onClick={primary.onClick}
        >
          {primary.label}
        </button>
      )}
      {primary?.hint ? <div className="mn-kd-hint">{primary.hint}</div> : null}
      {sec.length > 0 && (
        <div className="mn-kd-secondary-row">
          {sec.map((s) => (
            <button
              key={s.key || s.label}
              type="button"
              className={`mn-kd-secondary mn-pressable${s.active ? ' is-active' : ''}`}
              data-testid={s.testId}
              aria-expanded={s.expandable ? !!s.active : undefined}
              disabled={!!s.disabled}
              onClick={s.onClick}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The single tab-level action. Rendered in the PageHeader actions slot (top
 * right) on every Knowledge lens, so it sits in the same place on each tab.
 */
export function KnowledgeTabAction({ label, onClick, disabled = false }) {
  if (!onClick) return null;
  return (
    <button
      type="button"
      className="mn-cta mn-kn-tab-action"
      data-testid="knowledge-tab-action"
      disabled={disabled}
      onClick={() => onClick()}
    >
      {label}
    </button>
  );
}

/** Small round listen button used beside the item on every detail. */
export function ListenButton({ onClick, label = 'Listen', size = 36 }) {
  const { t } = useUiLanguage();
  return (
    <button
      type="button"
      className="mn-kd-listen mn-pressable"
      data-testid="knowledge-listen"
      onClick={onClick}
      aria-label={t(label)}
      title={t(label)}
      style={{ width: size, height: size }}
    >
      <svg width={15} height={15} viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
        <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      </svg>
    </button>
  );
}
