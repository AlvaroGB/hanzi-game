import React from 'react';

// ── Yun (云) — the Tea House host ────────────────────────────────────────────
// A self-contained, hand-drawn SVG avatar. No external services: breathing,
// blinking, idle sway and a "talking" mouth loop are all CSS-driven. Drive it
// with `state`:
//   'idle' | 'listening' — calm, gentle smile (blinks + breathes)
//   'thinking'           — soft thought-dots float by her head
//   'speaking'           — mouth animates + a warm glow ring pulses
// When you later wire ElevenLabs/Grok audio, swap the CSS talk loop for an
// amplitude-driven mouth (Web Audio AnalyserNode) — the `mouth` group is the
// only thing that needs to change.

const PALETTE = {
  glow: 'rgba(212,164,76,0.55)',
  skin: '#f1cba6', skinShade: '#e3b387',
  hair: '#1d1812', hairHi: '#332518',
  robe: '#34655d', robeHi: '#3f7268', trim: '#d4a44c',
  mouth: '#8c453f', blush: 'rgba(214,118,108,0.34)',
  cat: '#ece0cc', catShade: '#d8c6a8',
  cup: '#caa86a', cupRim: '#e8c987',
};

export default function YunAvatar({ state = 'idle', size = 200 }) {
  const speaking = state === 'speaking';
  const thinking = state === 'thinking';
  // While thinking she glances up-and-away: shift the eyes + highlights up/right.
  const eyeCy = thinking ? 125 : 128;
  const hiCy = thinking ? 121.5 : 125.5;
  const hiDx = thinking ? 2 : 0;
  return (
    <div style={{ width: size, height: size, position: 'relative', userSelect: 'none' }}>
      <style>{`
        @keyframes yun-breathe { 0%,100%{transform:translateY(0)} 50%{transform:translateY(2px)} }
        @keyframes yun-blink { 0%,93%,100%{transform:scaleY(1)} 96%{transform:scaleY(0.08)} }
        @keyframes yun-talk {
          0%{transform:scaleY(0.28)} 18%{transform:scaleY(0.95)} 33%{transform:scaleY(0.45)}
          52%{transform:scaleY(1)} 68%{transform:scaleY(0.32)} 84%{transform:scaleY(0.72)} 100%{transform:scaleY(0.28)} }
        @keyframes yun-glow { 0%,100%{opacity:0.25;transform:scale(0.98)} 50%{opacity:0.7;transform:scale(1.04)} }
        @keyframes yun-steam { 0%{opacity:0;transform:translateY(4px) scaleX(0.9)} 35%{opacity:0.5} 100%{opacity:0;transform:translateY(-12px) scaleX(1.15)} }
        @keyframes yun-think { 0%,100%{opacity:0.2;transform:translateY(2px)} 50%{opacity:0.9;transform:translateY(-2px)} }
        @keyframes yun-tail { 0%,100%{transform:rotate(0deg)} 50%{transform:rotate(-7deg)} }
        .yun-breathe{ animation:yun-breathe 4.2s ease-in-out infinite; transform-origin:center }
        .yun-eye{ animation:yun-blink 5.4s infinite; transform-origin:center; transform-box:fill-box }
        .yun-glow{ animation:yun-glow 1.6s ease-in-out infinite; transform-origin:center; transform-box:fill-box }
        .yun-mouth-talk{ animation:yun-talk 0.5s ease-in-out infinite; transform-origin:center; transform-box:fill-box }
        .yun-steam{ transform-origin:bottom center; transform-box:fill-box }
        .yun-steam.s1{ animation:yun-steam 3.2s ease-out infinite }
        .yun-steam.s2{ animation:yun-steam 3.2s ease-out infinite 1.1s }
        .yun-steam.s3{ animation:yun-steam 3.2s ease-out infinite 2.0s }
        .yun-think{ animation:yun-think 1.4s ease-in-out infinite }
        .yun-think.d2{ animation-delay:0.25s } .yun-think.d3{ animation-delay:0.5s }
        .yun-tail{ animation:yun-tail 3.6s ease-in-out infinite; transform-origin:88px 196px }
        @media (prefers-reduced-motion: reduce){
          .yun-breathe,.yun-eye,.yun-glow,.yun-mouth-talk,.yun-steam,.yun-think,.yun-tail{ animation:none !important }
        }
      `}</style>
      <svg viewBox="0 0 240 240" width={size} height={size} xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="yun-bg" cx="50%" cy="42%" r="62%">
            <stop offset="0%" stopColor="#5a4126" />
            <stop offset="100%" stopColor="#2c1d0d" />
          </radialGradient>
          <radialGradient id="yun-back" cx="50%" cy="46%" r="56%">
            <stop offset="0%" stopColor="#7a5630" />
            <stop offset="68%" stopColor="#46311a" />
            <stop offset="100%" stopColor="rgba(70,49,26,0)" />
          </radialGradient>
          <radialGradient id="yun-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={PALETTE.glow} />
            <stop offset="100%" stopColor="rgba(212,164,76,0)" />
          </radialGradient>
          <clipPath id="yun-clip"><circle cx="120" cy="120" r="116" /></clipPath>
        </defs>

        <circle cx="120" cy="120" r="118" fill="url(#yun-bg)" stroke="rgba(212,164,76,0.35)" strokeWidth="2" />

        <g clipPath="url(#yun-clip)">
          {/* warm glow ring — intensifies while speaking */}
          <circle className={speaking ? 'yun-glow' : ''} cx="120" cy="150" r="92" fill="url(#yun-halo)"
            opacity={speaking ? 1 : 0.28} />

          {/* warm backlight so the dark hair separates from the backdrop */}
          <ellipse cx="120" cy="116" rx="80" ry="76" fill="url(#yun-back)" opacity="0.85" />

          {/* paper lanterns in the background */}
          <g opacity="0.5">
            <circle cx="38" cy="58" r="13" fill="#b5482f" />
            <rect x="36" y="44" width="4" height="6" fill="#8a3a26" />
            <circle cx="204" cy="70" r="10" fill="#b5482f" />
            <rect x="202" y="59" width="4" height="5" fill="#8a3a26" />
          </g>

          <g className="yun-breathe">
            {/* hair — back */}
            <path d="M70 118 q-14 50 6 96 h88 q20 -46 6 -96 q-6 -54 -50 -54 q-44 0 -50 54Z" fill={PALETTE.hair} />

            {/* shoulders / robe */}
            <path d="M58 240 q4 -52 62 -52 q58 0 62 52 Z" fill={PALETTE.robe} />
            <path d="M58 240 q4 -52 62 -52 q58 0 62 52 Z" fill={PALETTE.robeHi} opacity="0.0" />
            {/* robe collar / trim */}
            <path d="M120 188 l-22 16 l10 16 l12 -10 l12 10 l10 -16 Z" fill={PALETTE.trim} />
            <path d="M120 188 l-22 16 l8 6 l14 -10 l14 10 l8 -6 Z" fill={PALETTE.robe} />

            {/* neck */}
            <rect x="108" y="168" width="24" height="26" rx="10" fill={PALETTE.skinShade} />

            {/* face */}
            <ellipse cx="120" cy="132" rx="46" ry="50" fill={PALETTE.skin} />
            <ellipse cx="120" cy="142" rx="46" ry="40" fill={PALETTE.skinShade} opacity="0.18" />
            {/* ears */}
            <circle cx="76" cy="134" r="8" fill={PALETTE.skinShade} />
            <circle cx="164" cy="134" r="8" fill={PALETTE.skinShade} />

            {/* blush */}
            <ellipse cx="96" cy="146" rx="10" ry="6" fill={PALETTE.blush} />
            <ellipse cx="144" cy="146" rx="10" ry="6" fill={PALETTE.blush} />

            {/* eyebrows — quizzical, asymmetric raise while thinking */}
            <path d={`M92 ${thinking ? 106 : 116} q12 ${thinking ? -10 : -7} 24 -1`} stroke={PALETTE.hair} strokeWidth="3.2" fill="none" strokeLinecap="round" />
            <path d={`M124 ${thinking ? 114 : 115} q12 -6 24 1`} stroke={PALETTE.hair} strokeWidth="3.2" fill="none" strokeLinecap="round" />

            {/* eyes — glance up-and-away while thinking */}
            <g className="yun-eye">
              <ellipse cx="103" cy={eyeCy} rx="7.5" ry="9" fill="#2a1d12" />
              <circle cx={105.5 + hiDx} cy={hiCy} r="2.3" fill="#fff" opacity="0.9" />
            </g>
            <g className="yun-eye">
              <ellipse cx="137" cy={eyeCy} rx="7.5" ry="9" fill="#2a1d12" />
              <circle cx={139.5 + hiDx} cy={hiCy} r="2.3" fill="#fff" opacity="0.9" />
            </g>

            {/* nose */}
            <path d="M120 138 q3 6 -2 9" stroke={PALETTE.skinShade} strokeWidth="2.4" fill="none" strokeLinecap="round" />

            {/* mouth — talks while speaking · pondering 'hmm' while thinking · gentle smile otherwise */}
            <g transform="translate(120 158)">
              {speaking ? (
                <ellipse className="yun-mouth-talk" cx="0" cy="0" rx="9" ry="7" fill={PALETTE.mouth} />
              ) : thinking ? (
                <path d="M-9 1 q9 -3 18 -4" stroke={PALETTE.mouth} strokeWidth="3.2" fill="none" strokeLinecap="round" />
              ) : (
                <path d="M-11 -1 q11 10 22 0" stroke={PALETTE.mouth} strokeWidth="3.2" fill="none" strokeLinecap="round" />
              )}
            </g>

            {/* hair — front: bangs + side locks */}
            <path d="M70 118 q6 -56 50 -56 q44 0 50 56 q-18 -26 -50 -22 q-32 -4 -50 22Z" fill={PALETTE.hair} />
            <path d="M120 62 q-30 0 -44 30 q16 -16 44 -14 q28 -2 44 14 q-14 -30 -44 -30Z" fill={PALETTE.hairHi} opacity="0.5" />
            {/* hair bun + pin */}
            <circle cx="120" cy="64" r="16" fill={PALETTE.hair} />
            <rect x="138" y="58" width="22" height="3" rx="1.5" fill={PALETTE.trim} transform="rotate(18 138 58)" />
            <circle cx="160" cy="64" r="3.5" fill="#b5482f" />

            {/* Mochi the cat — dozing on her shoulder */}
            <g>
              <ellipse cx="78" cy="206" rx="20" ry="12" fill={PALETTE.cat} />
              <circle cx="64" cy="200" r="10" fill={PALETTE.cat} />
              <path d="M58 192 l3 -7 l4 6Z" fill={PALETTE.cat} />
              <path d="M68 192 l3 -7 l4 6Z" fill={PALETTE.cat} />
              <path className="yun-tail" d="M96 204 q14 -2 12 -14" stroke={PALETTE.catShade} strokeWidth="6" fill="none" strokeLinecap="round" />
              <path d="M60 200 q2 2 5 0" stroke={PALETTE.catShade} strokeWidth="1.6" fill="none" strokeLinecap="round" />
            </g>
          </g>

          {/* teacup + steam, lower right */}
          <g>
            <path className="yun-steam s1" d="M186 196 q-5 -6 0 -12 q5 -6 0 -12" stroke="rgba(255,245,225,0.8)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <path className="yun-steam s2" d="M196 196 q-5 -6 0 -12 q5 -6 0 -12" stroke="rgba(255,245,225,0.7)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <path className="yun-steam s3" d="M206 196 q-5 -6 0 -12 q5 -6 0 -12" stroke="rgba(255,245,225,0.65)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
            <path d="M178 200 h32 l-3 16 q-1 6 -13 6 q-12 0 -13 -6Z" fill={PALETTE.cup} />
            <ellipse cx="194" cy="200" rx="16" ry="4.5" fill={PALETTE.cupRim} />
          </g>

          {/* thinking — a thought bubble with pulsing dots, trailing up from her head */}
          {thinking && (
            <g>
              {/* trailing puffs */}
              <circle cx="166" cy="92" r="3.5" fill="#f3ead9" opacity="0.92" />
              <circle cx="176" cy="82" r="5" fill="#f3ead9" opacity="0.92" />
              {/* cloud body */}
              <g fill="#f6efe1" opacity="0.96">
                <circle cx="188" cy="62" r="13" />
                <circle cx="203" cy="55" r="16" />
                <circle cx="218" cy="63" r="12" />
                <circle cx="202" cy="71" r="13" />
              </g>
              {/* dots inside the cloud */}
              <g transform="translate(192 60)">
                <circle className="yun-think" cx="0" cy="0" r="2.8" fill="#8a5a22" />
                <circle className="yun-think d2" cx="10" cy="0" r="2.8" fill="#8a5a22" />
                <circle className="yun-think d3" cx="20" cy="0" r="2.8" fill="#8a5a22" />
              </g>
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
