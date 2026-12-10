// Shared inventory colour legend (Characters + Sounds + Meanings).
// A key, not a control: small round dots + quiet caption text, so it never
// reads as a row of checkboxes. Status *filtering* lives in the toolbar's
// Status dropdown (ui-filters skill: one axis → one control).
import { inventoryLegendItems, LEARNED_DEFINITION } from './inventoryStatus.js';
import HelpTip from './HelpTip.jsx';
import { useUiLanguage } from './useUiLanguage.js';

export default function InventoryLegend({ domain = 'characters', style }) {
  const { t } = useUiLanguage();
  const items = inventoryLegendItems(domain);
  const learned = LEARNED_DEFINITION[domain] || LEARNED_DEFINITION.meanings;
  return (
    <div
      className="mn-inv-key"
      style={style}
      role="list"
      aria-label={t('Status colour key')}
    >
      {items.map(({ key, label, accent, dim }) => (
        <span key={key} role="listitem" className="mn-inv-key-item">
          <span
            aria-hidden="true"
            className="mn-inv-key-dot"
            style={{
              background: dim
                ? 'color-mix(in oklab, var(--mn-text) 22%, transparent)'
                : accent,
            }}
          />
          {t(label)}
          {/* One line on what the last step means, the same on every map. */}
          {key === 'trained' && (
            <HelpTip title={t('Learned')} label={t('What Learned means')} size={13}>
              {t(learned)}
            </HelpTip>
          )}
        </span>
      ))}
    </div>
  );
}
