// Shared inventory colour legend (Characters + Sounds + Meanings).
// A key, not a control: small round dots + quiet caption text, so it never
// reads as a row of checkboxes. Status *filtering* lives in the toolbar's
// Status dropdown (ui-filters skill: one axis → one control).
import { inventoryLegendItems } from './inventoryStatus.js';

export default function InventoryLegend({ domain = 'characters', style }) {
  const items = inventoryLegendItems(domain);
  return (
    <div
      className="mn-inv-key"
      style={style}
      role="list"
      aria-label="Status colour key"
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
          {label}
        </span>
      ))}
    </div>
  );
}
