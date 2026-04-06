import React from 'react';

export default function QuizOverlay({ waveTransition }) {
  if (!waveTransition) return null;
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center z-50 pointer-events-none" style={{ background: 'rgba(0,0,0,0.6)' }}>
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
        <div className="rounded-full bg-purple-500/40" style={{ width: '120px', height: '120px', animation: 'wavePulse 1.2s ease-out forwards' }} />
      </div>
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden" style={{ animationDelay: '0.3s' }}>
        <div className="rounded-full bg-purple-400/30" style={{ width: '120px', height: '120px', animation: 'wavePulse 1.2s ease-out 0.3s forwards' }} />
      </div>
      <h2 className="text-3xl md:text-5xl font-bold text-purple-300 z-10" style={{ textShadow: '0 0 30px rgba(168,85,247,0.8)', animation: 'fadeInUp 0.4s ease-out' }}>
        Wave {waveTransition.wave}
      </h2>
      <p className="text-purple-200 text-sm mt-2 z-10" style={{ animation: 'fadeInUp 0.4s ease-out 0.2s both' }}>New skills incoming...</p>
    </div>
  );
}
