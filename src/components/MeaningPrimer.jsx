import React from 'react';
import { getSentenceTranslation, getWordTranslation as getTranslation } from '../utils/i18n.js';

const THEMES = {
  study: {
    badgeColor: '#7dd3fc',
    badgeBg: 'rgba(125,211,252,0.08)',
    badgeBorder: 'rgba(125,211,252,0.22)',
    exampleBg: 'rgba(125,211,252,0.04)',
    exampleBorder: 'rgba(125,211,252,0.12)',
    pinyin: 'rgba(125,211,252,0.9)',
    examplePy: 'rgba(125,211,252,0.6)',
    surface: 'linear-gradient(180deg, rgba(16,18,24,0.94) 0%, rgba(14,10,8,0.96) 100%)',
    surfaceBorder: '1px solid rgba(125,211,252,0.16)',
    shadow: '0 24px 60px rgba(0,0,0,0.34)',
  },
  discovery: {
    badgeColor: '#e8c868',
    badgeBg: 'rgba(200,160,80,0.08)',
    badgeBorder: 'rgba(200,160,80,0.22)',
    exampleBg: 'rgba(200,160,80,0.05)',
    exampleBorder: 'rgba(200,160,80,0.10)',
    pinyin: 'rgba(200,160,80,0.78)',
    examplePy: 'rgba(160,130,80,0.5)',
    surface: 'linear-gradient(180deg, rgba(24,16,10,0.92) 0%, rgba(14,10,8,0.96) 100%)',
    surfaceBorder: '1px solid rgba(200,160,80,0.16)',
    shadow: '0 24px 60px rgba(0,0,0,0.30)',
  },
};

export default function MeaningPrimer({
  vocab,
  uiLanguage = 'en',
  badgeLabel,
  metaBadges = [],
  exampleSentence = null,
  onReplayAudio,
  actions = null,
  variant = 'study',
  className = '',
}) {
  if (!vocab) return null;
  const theme = THEMES[variant] || THEMES.study;

  return (
    <div
      className={`relative mt-4 w-full max-w-xs md:max-w-sm rounded-[28px] px-6 pt-8 pb-6 md:px-7 md:pt-9 md:pb-7 text-center ${className}`}
      style={{
        background: theme.surface,
        border: theme.surfaceBorder,
        boxShadow: theme.shadow,
      }}
    >
      {badgeLabel && (
        <span
          className="absolute left-1/2 top-0 inline-flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-widest whitespace-nowrap"
          style={{
            color: theme.badgeColor,
            background: theme.badgeBg,
            border: `1px solid ${theme.badgeBorder}`,
            boxShadow: '0 10px 24px rgba(0,0,0,0.28)',
          }}
        >
          {badgeLabel}
        </span>
      )}

      {metaBadges.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
          {metaBadges.map((badge) => (
            <span
              key={badge.label}
              className="inline-flex items-center justify-center rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-[0.04em] whitespace-nowrap"
              style={{
                color: badge.color,
                background: badge.background,
                border: `1px solid ${badge.borderColor}`,
              }}
            >
              {badge.label}
            </span>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onReplayAudio}
        className="bg-transparent border-0 cursor-pointer p-0"
        style={{ lineHeight: 1 }}
      >
        <span
          style={{
            display: 'block',
            fontFamily: "'Noto Serif SC', 'Ma Shan Zheng', serif",
            fontSize: 'clamp(52px, 14vw, 88px)',
            color: '#f5e6c8',
            textShadow: '0 0 40px rgba(245,230,200,0.25)',
          }}
        >
          {vocab.hanzi}
        </span>
      </button>

      <p className="mt-3 mb-0 text-[clamp(16px,4vw,22px)] font-medium" style={{ color: theme.pinyin }}>
        {vocab.pinyin}
      </p>

      <p className="mt-2 mb-0 text-[clamp(13px,3vw,17px)]" style={{ color: 'rgba(220,200,170,0.78)' }}>
        {getTranslation(vocab, uiLanguage)}
      </p>

      {exampleSentence && (
        <div
          className="mt-4 rounded-lg px-3 py-2.5 text-left"
          style={{ background: theme.exampleBg, border: `1px solid ${theme.exampleBorder}` }}
        >
          <p
            className="m-0"
            style={{
              fontFamily: "'Noto Serif SC', serif",
              fontSize: 'clamp(13px, 3vw, 16px)',
              color: 'rgba(240,230,210,0.85)',
            }}
          >
            {exampleSentence.zh}
          </p>
          {exampleSentence.py && (
            <p className="m-0 mt-[3px]" style={{ fontSize: 'clamp(10px, 2.2vw, 12px)', color: theme.examplePy }}>
              {exampleSentence.py}
            </p>
          )}
          <p className="m-0 mt-px" style={{ fontSize: 'clamp(10px, 2.2vw, 12px)', color: 'rgba(160,140,120,0.65)' }}>
            {getSentenceTranslation(exampleSentence, uiLanguage, vocab)}
          </p>
        </div>
      )}

      {actions && <div className="mt-4">{actions}</div>}
    </div>
  );
}
