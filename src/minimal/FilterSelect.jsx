// Compact native <select> for inventory chrome (Meanings, Characters).
// One axis per control; options compose with AND. Styled to match Grammar's
// filter field so dropdowns replace pill walls without a third widget.

export default function FilterSelect({
  ariaLabel,
  value,
  onChange,
  options,
  style,
}) {
  return (
    <select
      aria-label={ariaLabel}
      className="mn-filter-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={style}
    >
      {options.map((o) => (
        <option
          key={o.value === '' || o.value == null ? '__empty' : String(o.value)}
          value={o.value}
          disabled={!!o.disabled}
        >
          {o.label}
        </option>
      ))}
    </select>
  );
}
