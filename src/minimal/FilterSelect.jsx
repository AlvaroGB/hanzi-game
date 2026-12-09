// Compact native <select> for inventory chrome (Meanings, Characters, Grammar).
// One axis per control; options compose with AND. Same height/radius as the
// search field and toolbar buttons (.mn-inv-btn) so the row reads as one strip.

export default function FilterSelect({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  style,
}) {
  return (
    <select
      id={id}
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
