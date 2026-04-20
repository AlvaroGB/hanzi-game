import React from 'react';

const THEMES = {
  study: {
    badgeColor: '#7dd3fc',
    badgeBg: 'linear-gradient(180deg, rgba(125,211,252,0.12) 0%, rgba(56,189,248,0.08) 100%)',
    badgeBorder: 'rgba(125,211,252,0.30)',
    pinyin: 'rgba(125,211,252,0.9)',
    surface: `
      radial-gradient(circle at 50% -10%, rgba(168,221,255,0.18) 0%, rgba(125,211,252,0.08) 24%, transparent 58%),
      radial-gradient(circle at 50% 42%, rgba(89,168,255,0.08) 0%, transparent 52%),
      linear-gradient(180deg, rgba(16,22,33,0.98) 0%, rgba(10,16,26,0.985) 48%, rgba(7,12,20,0.995) 100%)
    `,
    surfaceBorder: '1px solid rgba(125,211,252,0.20)',
    shadow: '0 32px 84px rgba(0,0,0,0.42), 0 0 0 1px rgba(125,211,252,0.05)',
  },
  discovery: {
    badgeColor: '#e8c868',
    badgeBg: 'linear-gradient(180deg, rgba(200,160,80,0.12) 0%, rgba(200,160,80,0.08) 100%)',
    badgeBorder: 'rgba(200,160,80,0.28)',
    pinyin: 'rgba(200,160,80,0.78)',
    surface: `
      radial-gradient(circle at 50% -8%, rgba(229,194,118,0.18) 0%, rgba(200,160,80,0.07) 26%, transparent 56%),
      radial-gradient(circle at 50% 42%, rgba(208,164,84,0.08) 0%, transparent 52%),
      linear-gradient(180deg, rgba(26,18,11,0.98) 0%, rgba(18,13,10,0.985) 48%, rgba(13,10,8,0.995) 100%)
    `,
    surfaceBorder: '1px solid rgba(200,160,80,0.20)',
    shadow: '0 32px 84px rgba(0,0,0,0.38), 0 0 0 1px rgba(200,160,80,0.05)',
  },
};

export default function MeaningPrimer({
  vocab,
  badgeLabel,
  metaBadges = [],
  narrative = null,
  onReplayAudio,
  actions = null,
  variant = 'study',
  className = '',
}) {
  if (!vocab) return null;
  const theme = THEMES[variant] || THEMES.study;

  return (
    <div className={`w-full max-w-xs md:max-w-sm text-center ${className}`}>
      {badgeLabel && (
        <div className="mb-3 flex justify-center">
          <span
            className="inline-flex items-center justify-center rounded-full px-5 py-2 text-[12px] md:text-[13px] font-bold uppercase tracking-[0.22em] whitespace-nowrap"
            style={{
              color: theme.badgeColor,
              background: theme.badgeBg,
              border: `1px solid ${theme.badgeBorder}`,
              boxShadow: '0 12px 28px rgba(0,0,0,0.24)',
            }}
          >
            {badgeLabel}
          </span>
        </div>
      )}

      <div
        className="relative isolate overflow-hidden rounded-[30px] px-6 pt-7 pb-6 md:px-7 md:pt-8 md:pb-7"
        style={{
          background: theme.surface,
          border: theme.surfaceBorder,
          boxShadow: theme.shadow,
          transform: 'translateZ(0)',
          backfaceVisibility: 'hidden',
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-8 top-0 h-24 rounded-full blur-3xl"
          style={{ background: 'radial-gradient(circle at 50% 0%, rgba(235,246,255,0.24) 0%, rgba(125,211,252,0.11) 36%, transparent 78%)' }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32"
          style={{ background: 'radial-gradient(ellipse 90% 70% at 50% 0%, rgba(255,255,255,0.075) 0%, rgba(255,255,255,0.02) 42%, transparent 78%)' }}
        />
        <div
          className="pointer-events-none absolute inset-[1px] rounded-[29px]"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.01) 18%, transparent 34%, transparent 100%)',
            mixBlendMode: 'screen',
          }}
        />
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(circle at 50% 120%, rgba(0,0,0,0.24) 0%, transparent 42%)' }}
        />

        {metaBadges.length > 0 && (
          <div className="relative z-10 mb-6 flex flex-wrap items-center justify-center gap-2.5">
            {metaBadges.map((badge) => (
              <span
                key={badge.label}
                className="inline-flex min-h-[38px] items-center justify-center rounded-full px-4 py-2 text-[12px] md:text-[13px] font-semibold tracking-[0.05em] whitespace-nowrap"
                style={{
                  color: badge.color,
                  background: badge.background,
                  border: `1px solid ${badge.borderColor}`,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
                }}
              >
                {badge.label}
              </span>
            ))}
          </div>
        )}

        <div className="relative z-10 mx-auto mb-4 flex min-h-[142px] w-full max-w-[248px] items-center justify-center">
          <div
            className="pointer-events-none absolute inset-x-8 top-1/2 h-20 -translate-y-1/2 rounded-full blur-2xl"
            style={{ background: 'radial-gradient(circle, rgba(223,240,255,0.16) 0%, rgba(125,211,252,0.12) 42%, rgba(96,165,250,0.05) 62%, transparent 80%)' }}
          />
          <button
            type="button"
            onClick={onReplayAudio}
            className="relative z-10 bg-transparent border-0 cursor-pointer p-0"
            style={{ lineHeight: 1 }}
          >
            <span
              style={{
                display: 'block',
                fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
                fontSize: 'clamp(62px, 16vw, 96px)',
                color: '#f5e6c8',
                textShadow: '0 0 46px rgba(245,230,200,0.28)',
                WebkitFontSmoothing: 'antialiased',
                MozOsxFontSmoothing: 'grayscale',
                transform: 'translateZ(0)',
              }}
            >
              {vocab.hanzi}
            </span>
          </button>
        </div>

        {narrative && (
          <p
            className="relative z-10 mx-auto mb-0 max-w-[18.5rem] text-[clamp(15px,3.45vw,18px)] leading-[1.72] font-medium"
            style={{ color: 'rgba(232,240,252,0.86)' }}
          >
            {narrative}
          </p>
        )}

        {actions && <div className="relative z-10 mt-5">{actions}</div>}
      </div>
    </div>
  );
}
