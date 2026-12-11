// ── Sound detail: what a Sound Map tile opens on the Sounds tab ──────────────
// Tapping a tile used to launch a Tone gym session at once, with no chance to
// hear the sound first. Now it opens this small panel (popover beside the tile
// on desktop, bottom sheet on phones) in the shared Knowledge detail order:
//
//   sound + listen → status line (Heard / Learning …, accuracy) → Practise this
//   sound → Confused with… (minimal pairs) → example words
//
// Read-only: accuracy comes from the Tone gym ledger in localStorage; nothing
// here writes progress.

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  elementKeysFor, playSoundId as play, soundAccuracy, soundExamples, soundMinimalPairs,
} from './soundDetail.js';
import { soundToInventory } from './inventoryStatus.js';
import { useUiLanguage } from './useUiLanguage.js';
import { KnowledgeStatusLine, KnowledgeActions, ListenButton } from './KnowledgeDetail.jsx';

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

function SoundDetailBody({ sel, onPractise, onClose }) {
  const { t } = useUiLanguage();
  const [pairsOpen, setPairsOpen] = useState(false);
  const examples = useMemo(() => soundExamples(sel), [sel]);
  const pairs = useMemo(() => soundMinimalPairs(sel), [sel]);
  const acc = useMemo(() => soundAccuracy(elementKeysFor(sel)), [sel]);
  const level = soundToInventory(sel.status);
  const detail = acc.tries > 0
    ? t('{right} of {tries} right lately', { right: acc.right, tries: acc.tries })
    : t('no Tone gym tries yet');

  return (
    <>
      <div className="mn-sound-detail-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mn-sound-detail-glyph">{sel.glyph}</div>
          <div className="mn-sound-detail-sub">{t(sel.title)}</div>
        </div>
        {sel.sampleId && <ListenButton onClick={() => play(sel.sampleId)} />}
        <button
          type="button"
          className="mn-sheet-close mn-pressable"
          onClick={onClose}
          aria-label={t('Close')}
        >
          ✕
        </button>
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

      {examples.length > 0 && (
        <>
          <div className="mn-eyebrow" style={{ marginBottom: 8 }}>{t('Examples')}</div>
          <div className="mn-sound-chips">
            {examples.map((c) => <Chip key={c.key} chip={c} />)}
          </div>
        </>
      )}
    </>
  );
}

/** Popover beside the tile: below it if there's room, else above; clamped. */
function popoverPosition(rect) {
  const W = 300;
  const H = 320;
  const vw = window.innerWidth || 1024;
  const vh = window.innerHeight || 768;
  if (!rect) return { left: Math.max(12, (vw - W) / 2), top: Math.max(12, (vh - H) / 2) };
  const left = Math.min(Math.max(12, rect.left + rect.width / 2 - W / 2), vw - W - 12);
  const below = rect.bottom + 8;
  const top = below + H < vh - 12 ? below : Math.max(12, rect.top - H - 8);
  return { left, top };
}

export default function SoundMapDetail({ sel, anchorRect = null, isDesktop, onClose, onPractise }) {
  const { t } = useUiLanguage();

  // Hear it on open — the whole point of opening before practising.
  useEffect(() => {
    if (sel?.sampleId) play(sel.sampleId);
  }, [sel?.key, sel?.sampleId]);

  // Capture phase + stopPropagation: Esc closes this panel only — it must not
  // also reach the app shell's Esc (which leaves the tab for Home).
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  if (!sel) return null;
  const root = (typeof document !== 'undefined' && document.querySelector('.mn-root')) || document.body;

  if (isDesktop) {
    const pos = popoverPosition(anchorRect);
    return createPortal(
      <>
        <div
          onClick={onClose}
          data-testid="sound-detail-scrim"
          style={{ position: 'fixed', inset: 0, zIndex: 71, background: 'transparent' }}
        />
        <div
          role="dialog"
          aria-label={t(sel.title)}
          data-testid="sound-detail"
          className="mn-sound-pop"
          style={{ left: pos.left, top: pos.top }}
        >
          <SoundDetailBody key={sel.key} sel={sel} onPractise={onPractise} onClose={onClose} />
        </div>
      </>,
      root,
    );
  }

  return createPortal(
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, zIndex: 70,
        background: 'rgba(0,0,0,0.32)',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        animation: 'mn-scrim-in 200ms ease-out both',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(sel.title)}
        data-testid="sound-detail"
        onClick={(e) => e.stopPropagation()}
        className="mn-card-lg mn-sheet"
        style={{
          width: '100%',
          maxWidth: 640,
          borderRadius: '28px 28px 0 0',
          boxShadow: 'var(--mn-shadow-3)',
          animation: 'mn-sheet-up 320ms cubic-bezier(.2,.7,.2,1) both',
        }}
      >
        <div className="mn-sheet-chrome">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
            <div style={{
              width: 36, height: 5, borderRadius: 3,
              background: 'color-mix(in oklab, var(--mn-text) 16%, transparent)',
            }} />
          </div>
        </div>
        <div className="mn-sheet-body">
          <SoundDetailBody key={sel.key} sel={sel} onPractise={onPractise} onClose={onClose} />
        </div>
      </div>
    </div>,
    root,
  );
}
