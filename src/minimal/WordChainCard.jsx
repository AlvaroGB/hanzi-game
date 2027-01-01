import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import DrillHeading from './DrillHeading.jsx';
import { Docked } from './RatingBar.jsx';
import { hapticTap, optRowClass, useAdvanceOnKey } from './drillCards.jsx';
import { speakSentence } from './audio.js';
import { playGradeSfx } from './uiSfx.js';
import { useUiLanguage } from './useUiLanguage.js';
import { chainById, chainForWord, chainStepOptions } from './wordChainBank.js';

const OPEN_MS = 640;
const LOCK_MS = 460;

function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

// Next-word chain. One word lands, the line shifts right, three continuations
// appear, and only one can fit. A correct pick locks in and the camera moves
// again. A miss holds until Continue, then the real word is kept so the
// sentence still finishes. The whole chain is one card.
export default function WordChainCard({ word, chainId = null, onDone }) {
  const { t } = useUiLanguage();
  const chain = useMemo(
    () => chainById(chainId) || chainForWord(word),
    [chainId, word],
  );
  const [opened, setOpened] = useState(false);
  const [locked, setLocked] = useState(1);
  const [picked, setPicked] = useState(null);
  const [missed, setMissed] = useState(false);
  const [done, setDone] = useState(false);
  const lockTimer = useRef(0);
  const spoken = useRef(false);
  const stageRef = useRef(null);
  const choicesRef = useRef(null);
  const [pan, setPan] = useState(0);

  const step = locked - 1;
  const last = locked >= chain.tokens.length;
  const options = useMemo(
    () => (last ? [] : chainStepOptions(chain, step)),
    [chain, step, last],
  );
  const pickedOpt = picked != null ? options[picked] : null;
  const holdingMiss = picked != null && pickedOpt && !pickedOpt.correct;

  useEffect(() => {
    if (prefersReducedMotion()) {
      setOpened(true);
      return undefined;
    }
    const t = window.setTimeout(() => setOpened(true), OPEN_MS);
    return () => window.clearTimeout(t);
  }, [chain.id]);

  useEffect(() => () => window.clearTimeout(lockTimer.current), []);

  useEffect(() => {
    if (!done || spoken.current) return undefined;
    spoken.current = true;
    speakSentence(chain.zh);
    return undefined;
  }, [done, chain.zh]);

  const commit = (wasMiss) => {
    const next = locked + 1;
    if (wasMiss) setMissed(true);
    setPicked(null);
    if (next >= chain.tokens.length) {
      setLocked(chain.tokens.length);
      setDone(true);
      return;
    }
    setLocked(next);
  };

  const choose = (i) => {
    if (!opened || done || picked != null || !options[i]) return;
    const opt = options[i];
    setPicked(i);
    hapticTap();
    playGradeSfx(!!opt.correct);
    if (opt.correct) {
      lockTimer.current = window.setTimeout(() => commit(false), prefersReducedMotion() ? 0 : LOCK_MS);
    }
  };

  const holdContinue = () => {
    if (done) {
      onDone?.(!missed);
      return;
    }
    if (holdingMiss) commit(true);
  };
  useAdvanceOnKey(holdingMiss || done, holdContinue);

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat || picked != null || done || !opened) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key < '1' || e.key > '9') return;
      const i = e.key.charCodeAt(0) - 49;
      if (i >= options.length) return;
      e.preventDefault();
      choose(i);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const shown = chain.tokens.slice(0, locked);

  // Slide only far enough to show the choices. Stop before the word just
  // locked crosses the left edge — older words may leave, that one stays.
  useLayoutEffect(() => {
    if (done || !opened) {
      setPan(0);
      return;
    }
    const stage = stageRef.current;
    const track = stage?.querySelector('.mn-chain-track');
    const choices = choicesRef.current;
    if (!stage || !track || !choices) return;
    const pad = 12;
    const stageBox = stage.getBoundingClientRect();
    const tokens = track.querySelectorAll('.mn-chain-token');
    const prev = tokens[tokens.length - 1];
    if (!prev) return;
    const prevBox = prev.getBoundingClientRect();
    const choiceBox = choices.getBoundingClientRect();
    const minLeft = stageBox.left + pad;
    const maxRight = stageBox.right - pad;
    const clipRight = choiceBox.right - maxRight;
    const room = prevBox.left - minLeft;
    let delta = 0;
    if (clipRight > 1) delta = Math.min(clipRight, Math.max(0, room));
    else if (prevBox.left < minLeft - 1) delta = prevBox.left - minLeft;
    if (Math.abs(delta) > 1) setPan((p) => Math.max(0, Math.round(p + delta)));
  }, [opened, locked, done, options, picked]);
  const stageClass = [
    'mn-chain-stage',
    opened ? 'is-open' : '',
    done ? 'is-done' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className="mn-chain">
      <DrillHeading
        label={t('Next word')}
        color="var(--mn-skill-reading)"
        note={done ? t('That is the sentence.') : t('Only one of these can come next.')}
      />
      <div className="mn-caption mn-chain-kind">{t(chain.kind)}</div>
      <div className={stageClass} ref={stageRef}>
        {done ? (
          <div className="mn-hanzi mn-chain-sentence">{chain.zh}</div>
        ) : (
        <div className="mn-chain-track" style={{ transform: `translateX(-${pan}px)` }}>
          {shown.map((tok, i) => (
            <span key={`${tok}-${i}`} className="mn-hanzi mn-chain-token">{tok}</span>
          ))}
          {!done && (
            <div className="mn-chain-choices" ref={choicesRef} aria-hidden={!opened}>
              {options.map((opt, i) => {
                const showCorrect = picked != null && opt.correct;
                const showWrong = picked === i && !opt.correct;
                return (
                  <button
                    key={opt.text}
                    type="button"
                    data-n={i + 1}
                    className={optRowClass(showCorrect, showWrong)}
                    onClick={() => choose(i)}
                    disabled={!opened || picked != null}
                    style={{
                      borderRadius: 14,
                      background: showCorrect
                        ? 'color-mix(in oklab, var(--mn-success) 14%, var(--mn-surface-2))'
                        : showWrong
                          ? 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface-2))'
                          : 'var(--mn-surface-2)',
                      border: `2px solid ${showCorrect ? 'var(--mn-success)' : showWrong ? 'var(--mn-danger)' : 'transparent'}`,
                      transition: 'border-color 200ms ease, background 200ms ease',
                      cursor: opened && picked == null ? 'pointer' : 'default',
                    }}
                  >
                    <span className="mn-hanzi" style={{ fontSize: 26 }}>{opt.text}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        )}
      </div>
      {done && (
        <div className="mn-chain-gloss">
          <div className="mn-mono mn-caption">{chain.py}</div>
          <div className="mn-gloss">{chain.en}</div>
        </div>
      )}
      {(holdingMiss || done) && (
        <Docked>
          <button type="button" className="mn-cta" onClick={holdContinue}>
            {t('Continue')}
          </button>
        </Docked>
      )}
    </div>
  );
}
