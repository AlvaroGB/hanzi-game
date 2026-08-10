import React from 'react';

import { chineseTargetLengthLabel } from './chineseTargetLength.js';

export default function ChineseTargetLengthHint({ hanzi }) {
  return (
    <div className="mn-caption" style={{ color: 'var(--mn-text-3)', textAlign: 'center' }}>
      {chineseTargetLengthLabel(hanzi)}
    </div>
  );
}
