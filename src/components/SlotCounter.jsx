import React from 'react';

export default function SlotCounter({ target, duration = 1200, style = {} }) {
  const digits = String(target).split('');
  const len = digits.length;
  return (
    <span style={{ display: 'inline-flex', overflow: 'hidden', verticalAlign: 'text-bottom', ...style }}>
      {digits.map((d, i) => {
        const digit = parseInt(d, 10);
        const delay = (i / len) * duration * 0.3;
        const dur = duration * (0.6 + (i / len) * 0.4);
        const cycles = 2;
        const totalTravel = (cycles * 10 + digit);
        return (
          <span key={i} style={{ display: 'inline-block', height: '1.2em', overflow: 'hidden', lineHeight: '1.2em' }}>
            <span style={{
              display: 'inline-block',
              animation: `slotRoll${i} ${dur}ms cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms both`,
            }}>
              {Array.from({ length: totalTravel + 1 }, (_, j) => (
                <span key={j} style={{ display: 'block', height: '1.2em', textAlign: 'center' }}>
                  {j % 10}
                </span>
              ))}
            </span>
            <style>{`
              @keyframes slotRoll${i} {
                from { transform: translateY(0); }
                to   { transform: translateY(-${totalTravel * 1.2}em); }
              }
            `}</style>
          </span>
        );
      })}
    </span>
  );
}
