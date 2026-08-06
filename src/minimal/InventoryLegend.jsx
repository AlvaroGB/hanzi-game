// Shared inventory colour legend (Characters + Sounds + Meanings).
import { inventoryLegendItems } from './inventoryStatus.js';

export default function InventoryLegend({ domain = 'characters', style }) {
  const items = inventoryLegendItems(domain);
  return (
    <div
      style={{
        display: 'flex', flexWrap: 'wrap', gap: '8px 16px',
        padding: '0 4px 8px',
        ...style,
      }}
      role="list"
      aria-label="Status colour key"
    >
      {items.map(({ key, label, accent, dim }) => (
        <span key={key} role="listitem" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            aria-hidden="true"
            style={{
              width: 13, height: 13, borderRadius: 4, flex: '0 0 auto',
              background: dim
                ? 'var(--mn-surface-2)'
                : `color-mix(in oklab, ${accent} 14%, var(--mn-surface))`,
              border: `1px solid color-mix(in oklab, ${accent} ${dim ? 30 : 55}%, transparent)`,
            }}
          />
          <span className="mn-caption" style={{ fontSize: 12 }}>{label}</span>
        </span>
      ))}
    </div>
  );
}
