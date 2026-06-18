import React from 'react';

// Props: options (array of {value, label, color, bg, border}), onRate (fn), visible (bool), className
export default function RatingButtons({ options, onRate, visible = true, className = '' }) {
  return (
    <div className={`grid grid-cols-2 gap-1.5 md:gap-2 transition-all duration-200 ${visible ? 'opacity-100' : 'opacity-0 pointer-events-none'} ${className}`}>
      {options.map(opt => (
        <button
          key={opt.value}
          onClick={() => onRate(opt.value)}
          className="py-2.5 md:py-3 text-center transition-all duration-150 hover:brightness-110 active:scale-95"
          style={{ background: opt.bg, border: `1px solid ${opt.border}`, borderRadius: 12, boxShadow: `0 2px 12px ${opt.color}15` }}
        >
          <span className="block text-[15px] md:text-[17px] font-bold uppercase" style={{ color: opt.color, fontFamily: "'Cormorant Garamond', serif", letterSpacing: '0.08em' }}>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}
