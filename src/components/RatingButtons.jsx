import React from 'react';

// Props: options (array of {value, label, color, bg, border}), onRate (fn), visible (bool), className
export default function RatingButtons({ options, onRate, visible = true, className = '' }) {
  return (
    <div className={`grid grid-cols-2 gap-1.5 md:gap-2 transition-all duration-200 ${visible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'} ${className}`}>
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          disabled={!visible}
          onClick={() => onRate(opt.value)}
          className="relative z-10 py-2.5 md:py-3 rounded-2xl text-center transition-all duration-150 hover:brightness-110 active:scale-95 disabled:pointer-events-none"
          style={{ background: opt.bg, border: `1px solid ${opt.border}`, boxShadow: `0 2px 12px ${opt.color}15` }}
        >
          <span className="block text-base md:text-lg font-bold" style={{ color: opt.color }}>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}
