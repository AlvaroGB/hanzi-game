// ── Sound detail: what a Sound Map tile opens on the Sounds tab ──────────────
// Tapping a tile used to launch a Tone gym session at once, with no chance to
// hear the sound first. Now it opens this detail in the shared Knowledge
// container (side pane on desktop, bottom sheet on phones) and order:
//
//   sound + listen → status line (Heard / Learning …, accuracy) → Practise this
//   sound → Confused with… (minimal pairs) → example words
//
// Read-only: accuracy comes from the Tone gym ledger in localStorage; nothing
// here writes progress.

import { useEffect, useMemo, useState } from 'react';
import {
  elementKeysFor, playSoundId as play, soundAccuracy, soundExamples, soundMinimalPairs,
} from './soundDetail.js';
import { soundToInventory } from './inventoryStatus.js';
import { useUiLanguage } from './useUiLanguage.js';
import {
  KnowledgeStatusLine, KnowledgeActions, ListenButton, KnowledgeDetailShell, KnowledgeColumns,
} from './KnowledgeDetail.jsx';

function Chip({ chip }) {
  return (
    <button
      type="button"
      className="mn-sound-chip mn-pressable"
      onClick={() => play(chip.playId)}
      aria-label={`Play ${chip.hanzi} ${chip.pinyin}`}
    >
      <span className="mn-hanzi mn-sound-chip-hanzi">{chip.hanzi}</span>
      <span className="mn-mono mn-sound-chip-py">{chip.pinyin}</span>
    </button>
  );
}

function SoundDetailBody({ sel, onPractise }) {
  const { t } = useUiLanguage();
  const [pairsOpen, setPairsOpen] = useState(false);
  const examples = useMemo(() => soundExamples(sel), [sel]);
  const pairs = useMemo(() => soundMinimalPairs(sel), [sel]);
  const acc = useMemo(() => soundAccuracy(elementKeysFor(sel)), [sel]);
  const level = soundToInventory(sel.status);
  const detail = acc.tries > 0
    ? t('{right} of {tries} right lately', { right: acc.right, tries: acc.tries })
    : t('no Tone gym tries yet');

  const lead = (
    <>
      <div className="mn-sound-detail-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mn-sound-detail-glyph">{sel.glyph}</div>
          <div className="mn-sound-detail-sub">{t(sel.title)}</div>
        </div>
        {sel.sampleId && <ListenButton onClick={() => play(sel.sampleId)} />}
      </div>

      <KnowledgeStatusLine
        level={level}
        domain="sounds"
        label={sel.status === 'weak' ? 'To refresh' : null}
        detail={detail}
        testId="sound-status"
      />

      <KnowledgeActions
        primary={{
          label: t('Practise this sound'),
          onClick: () => onPractise(sel.key),
          testId: 'sound-practise',
        }}
        secondary={[pairs.length > 0 && {
          key: 'pairs',
          label: t('Confused with…'),
          onClick: () => setPairsOpen((v) => !v),
          active: pairsOpen,
          expandable: true,
          testId: 'sound-pairs-btn',
        }]}
      />

      {pairsOpen && (
        <div className="mn-sound-pairs" data-testid="sound-pairs">
          {pairs.map((r) => (
            <div key={r.key} className="mn-sound-pair-row">
              <Chip chip={r.a} />
              <span className="mn-sound-pair-vs">{t('vs')}</span>
              <Chip chip={r.b} />
            </div>
          ))}
        </div>
      )}

    </>
  );

  const reference = examples.length > 0 ? (
    <>
      <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Examples')}</div>
      <div className="mn-sound-chips">
        {examples.map((c) => <Chip key={c.key} chip={c} />)}
      </div>
    </>
  ) : null;

  return <KnowledgeColumns lead={lead} reference={reference} />;
}

export default function SoundMapDetail({ sel, isDesktop, onClose, onPractise }) {
  const { t } = useUiLanguage();

  // Hear it on open — the whole point of opening before practising.
  useEffect(() => {
    if (sel?.sampleId) play(sel.sampleId);
  }, [sel?.key, sel?.sampleId]);

  if (!sel) return null;
  // Esc is handled by the shell (capture + stop, so the app shell's Esc never
  // also leaves the tab).
  return (
    <KnowledgeDetailShell
      isDesktop={isDesktop}
      eyebrow={t('Sound')}
      label={t(sel.title)}
      onClose={onClose}
      testId="sound-detail"
    >
      <SoundDetailBody key={sel.key} sel={sel} onPractise={onPractise} />
    </KnowledgeDetailShell>
  );
}
