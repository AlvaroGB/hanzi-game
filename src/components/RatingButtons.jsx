import React, { useEffect } from 'react';

// Props: options (array of {value, label, color, bg, border}), onRate (fn), visible (bool), className
export default function RatingButtons({ options, onRate, visible = true, className = '' }) {
  useEffect(() => {
    if (!visible) return undefined;

    const handleKeyDown = (event) => {
      const target = event.target;
      const tagName = target?.tagName?.toLowerCase();
      if (
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        target?.isContentEditable ||
        tagName === 'input' ||
        tagName === 'textarea' ||
        tagName === 'select' ||
        tagName === 'button'
      ) {
        return;
      }

      const shortcutIndex = ['1', '2', '3', '4'].indexOf(event.key);
      if (shortcutIndex === -1 || shortcutIndex >= options.length) return;

      event.preventDefault();
      onRate(options[shortcutIndex].value);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onRate, options, visible]);

  return (
    <div className={`grid grid-cols-4 gap-2 md:gap-3 transition-all duration-200 ${visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'} ${className}`}>
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          disabled={!visible}
          onClick={() => onRate(opt.value)}
          className="relative z-10 min-w-[72px] md:min-w-[92px] px-3 md:px-4 py-2 md:py-2.5 rounded-xl text-center transition-all duration-150 hover:brightness-110 active:scale-95 disabled:pointer-events-none"
          style={{ background: opt.bg, border: `1px solid ${opt.border}`, boxShadow: `0 2px 12px ${opt.color}15` }}
        >
          <span className="block text-[13px] md:text-base font-bold leading-none whitespace-nowrap" style={{ color: opt.color }}>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}
