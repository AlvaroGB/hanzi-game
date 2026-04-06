import React from 'react';

export default function DialogueBox({ scrollBanners, dialogueCapture, isTablet, hudCssBottom }) {
  if (scrollBanners.length === 0 && !dialogueCapture) return null;
  return (
    <div className="absolute flex flex-col gap-0.5 pointer-events-none z-20" style={{ left: `calc(${isTablet ? '16px' : '8px'} + env(safe-area-inset-left, 0px))`, top: `${hudCssBottom}px` }}>
      {scrollBanners.map((banner) => {
        const isNew = banner.isNew;
        const accent = isNew ? 'border-green-500' : 'border-blue-500';
        const highlight = isNew ? 'text-green-400' : 'text-blue-400';
        return (
          <div key={banner.id} className={`bg-black/80 ${accent} rounded px-2 py-0.5 flex items-center gap-2`} style={{ width: isTablet ? 260 : 180, animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
            <span className={`text-white font-bold shrink-0 ${banner.hanzi.length <= 2 ? (isTablet ? 'text-xl' : 'text-base') : (isTablet ? 'text-lg' : 'text-sm')}`}>{banner.hanzi}</span>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1">
                <span className={`${highlight} font-bold ${isTablet ? 'text-xs' : 'text-[10px]'}`}>{banner.pinyin}</span>
                <span className={`${highlight} uppercase opacity-50 ${isTablet ? 'text-[9px]' : 'text-[7px]'}`}>{isNew ? 'NEW' : 'REVIEW'}</span>
              </div>
              <p className={`text-stone-400 truncate ${isTablet ? 'text-[10px]' : 'text-[8px]'}`}>{banner.english}</p>
            </div>
          </div>
        );
      })}
      {dialogueCapture && (
        <div key={dialogueCapture.key} className="bg-black/80 border-amber-500 rounded px-2 py-1" style={{ width: isTablet ? 260 : 180, animation: 'fadeInUp 0.2s ease-out', borderLeftWidth: '3px', borderLeftStyle: 'solid' }}>
          <div className={`text-white font-bold leading-snug ${isTablet ? 'text-lg' : 'text-sm'}`}>{dialogueCapture.hanzi}</div>
          <div className="flex items-baseline gap-1">
            <span className={`text-amber-400 font-bold ${isTablet ? 'text-xs' : 'text-[10px]'}`}>{dialogueCapture.pinyin}</span>
            {dialogueCapture.isNew && <span className={`text-amber-400 uppercase opacity-50 ${isTablet ? 'text-[9px]' : 'text-[7px]'}`}>NEW</span>}
          </div>
          <div className={`text-stone-400 ${isTablet ? 'text-[10px]' : 'text-[8px]'}`}>{dialogueCapture.english}</div>
        </div>
      )}
    </div>
  );
}
