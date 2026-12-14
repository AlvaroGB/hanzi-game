// Knowledge is one place with four lenses. This switcher lives on inventory
// chrome so Meanings / Characters / Sounds / Grammar are not four buried maps.
// Data models stay separate — the parent just changes tab.
//
// Visual contract (identical on all four screens): underline tabs on a full-
// width hairline. `trailing` sits right after the tabs (help tip); `end` is
// pushed to the far right of the same row (status colour key on desktop).

import { useUiLanguage } from './useUiLanguage.js';
import { SHOW_SOUNDS_SECTION } from './sectionFlags.js';

export const KNOWLEDGE_LENSES = [
  { key: 'library', label: 'Meanings' },
  { key: 'characters', label: 'Characters' },
  { key: 'sounds', label: 'Sounds' },
  { key: 'grammar', label: 'Grammar' },
];

/**
 * Lenses shown in the row. Sounds is gated by SHOW_SOUNDS_SECTION; when hidden
 * it still appears while it is the active lens (opened via the palette's
 * "Sound map" entry) so the row never shows nothing selected.
 */
export function visibleKnowledgeLenses(active, showSounds = SHOW_SOUNDS_SECTION) {
  return KNOWLEDGE_LENSES.filter((l) => l.key !== 'sounds' || showSounds || active === 'sounds');
}

export default function KnowledgeLenses({ active, onSelect, trailing = null, end = null }) {
  const { t } = useUiLanguage();
  return (
    <div className="mn-knowledge-lenses-row">
      <div
        className="mn-knowledge-lenses"
        role="tablist"
        aria-label={t('Knowledge')}
        data-testid="knowledge-lenses"
      >
        {visibleKnowledgeLenses(active).map((lens) => {
          const selected = active === lens.key;
          return (
            <button
              key={lens.key}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={t(lens.label)}
              data-testid={`knowledge-lens-${lens.key}`}
              className={`mn-knowledge-lens${selected ? ' is-active' : ''}`}
              onClick={() => { if (!selected) onSelect?.(lens.key); }}
            >
              {t(lens.label)}
            </button>
          );
        })}
      </div>
      {trailing ? (
        <div className="mn-knowledge-lenses-trailing">{trailing}</div>
      ) : null}
      {end ? (
        <div className="mn-knowledge-lenses-end">{end}</div>
      ) : null}
    </div>
  );
}
