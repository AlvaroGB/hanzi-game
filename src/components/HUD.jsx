import React from 'react';

export default function HUD({ tutorialHint, saveWarning, uiFadeRef }) {
  return (
    <>
      {/* Tutorial hint overlay — top center */}
      {tutorialHint && (
        <div className="absolute inset-x-0 flex justify-center pointer-events-none z-40" style={{ top: '12%' }}>
          <div
            className="px-4 py-2 rounded-lg text-center max-w-xs"
            style={{
              background: 'rgba(0,0,0,0.8)',
              border: '1px solid rgba(200,160,80,0.3)',
              animation: 'fadeInUp 0.4s ease-out',
            }}
          >
            <p style={{ color: '#d4c4a0', fontSize: '12px', lineHeight: '1.5', letterSpacing: '0.02em' }}>
              {tutorialHint}
            </p>
          </div>
        </div>
      )}

      {/* UI fade overlay — synced to screenFade via ref for zero re-renders */}
      <div ref={uiFadeRef} className="absolute inset-0 pointer-events-none z-[60]" style={{ background: '#000', opacity: 0 }} />

      {/* Save error toast */}
      {saveWarning && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] bg-red-900/90 text-red-200 text-xs px-4 py-2 rounded-lg border border-red-700/50 shadow-lg" style={{ animation: 'fadeInUp 0.3s ease-out' }}>
          ⚠ {saveWarning}
        </div>
      )}
    </>
  );
}
