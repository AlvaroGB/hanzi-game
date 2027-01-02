import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import DrillHeading from './DrillHeading.jsx';
import { CurtainBackground } from './DrillIntroCurtain.jsx';
import { speakSentence, stopSpeaking } from './audio.js';
import { creditSentenceDiscovery } from './learnerTruth.js';
import { hapticTap } from './drillCards.jsx';
import Kbd from './keyboard/Kbd.jsx';
import KbdBar from './keyboard/KbdBar.jsx';
import { usePressedKeyFlash } from './keyboard/usePressedKeyFlash.js';
import { playUiSfx, playGradeSfx } from './uiSfx.js';
import { useUiLanguage } from './useUiLanguage.js';

/** Curtain fade-out. Keep in sync with tokens.css `.mn-discover-curtain-out`. */
const CURTAIN_FADE_MS = 560;
/** Stage settle-in. Keep in sync with tokens.css `.mn-discover-stage-in`. */
const STAGE_ENTER_MS = 720;

function prefersReducedMotion() {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
  catch { return false; }
}

/** Stable ink-splash droplets for the finale burst (no Math.random in render). */
function makeFinaleDrops(count = 10) {
  const drops = [];
  const reach = 78;
  for (let i = 0; i < count; i++) {
    const jitter = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const frac = (i + 0.5) / count;
    const angle = frac * Math.PI * 2 + jitter * 0.55;
    const dist = reach * (0.55 + Math.abs(jitter) * 0.55);
    drops.push({
      tx: `${Math.cos(angle) * dist}px`,
      ty: `${Math.sin(angle) * dist}px`,
      sz: 5 + Math.abs(jitter) * 7,
      dly: Math.abs(jitter) * 70,
    });
  }
  return drops;
}

/**
 * PARKED — not mounted. Former Smart Mix finale.
 * Opens with a one-shot “bonus round” beat (confirm dismiss only), then
 * crossfades into self-check cards.
 *
 * Phase machine: intro (wait for tap/Space) → outro (curtain fading) → play.
 */
export default function SentenceDiscovery({
  items = [],
  onDone,
  isDesktop = false,
}) {
  const { t } = useUiLanguage();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [grades, setGrades] = useState([]); // { wordId, correct }[]
  const [phase, setPhase] = useState(() => (prefersReducedMotion() ? 'play' : 'intro'));
  // Keep `is-entering` for the full settle animation — do not tie it to `phase`,
  // or removing the class when outro→play lands cuts the CSS animation short.
  const [stageEntering, setStageEntering] = useState(false);
  const playedRef = useRef('');
  const finaleSfxPlayed = useRef(false);
  const drops = useMemo(() => makeFinaleDrops(12), []);
  const { pressedKey, flashKey } = usePressedKeyFlash();

  const item = items[index] || null;
  const total = items.length;
  const done = index >= total;
  const showCurtain = phase === 'intro' || phase === 'outro';
  // Sequential, not simultaneous — see the phase-effect comment above. The
  // stage only mounts once the curtain has completely finished fading out.
  const showPlay = phase === 'play';

  const floatGlyphs = useMemo(() => {
    const seen = new Set();
    const glyphs = [];
    for (const it of items) {
      const g = it.wordHanzi || '';
      if (!g || seen.has(g)) continue;
      seen.add(g);
      glyphs.push(g);
      if (glyphs.length >= 5) break;
    }
    const n = Math.max(1, glyphs.length);
    return glyphs.map((g, i) => {
      const angle = ((i + 0.5) / n) * Math.PI * 2 - Math.PI / 2;
      const dist = 118 + (i % 2) * 18;
      return {
        g,
        x: `${Math.cos(angle) * dist}px`,
        y: `${Math.sin(angle) * dist}px`,
        dly: 220 + i * 70,
      };
    });
  }, [items]);

  const beginOutro = useCallback(() => {
    setPhase((p) => (p === 'intro' ? 'outro' : p));
  }, []);

  const skipCurtain = useCallback(() => {
    if (phase !== 'intro') return;
    try { hapticTap(); } catch { /* */ }
    // Ominous sting already played on curtain mount — no cheerful confirm.
    beginOutro();
  }, [phase, beginOutro]);

  // Final trial flash — ominous sting when the curtain first appears.
  useEffect(() => {
    if (phase !== 'intro' || finaleSfxPlayed.current) return;
    finaleSfxPlayed.current = true;
    playUiSfx('finale');
  }, [phase]);

  // Confirm dismiss only — no auto-hold. Intro waits for tap/Space/click, then
  // outro fades the curtain fully away BEFORE the stage mounts — sequential,
  // not a crossfade. This used to set `showPlay` (further down) as soon as
  // outro began, mounting the stage and starting its own entrance animation
  // WHILE the curtain was still overlaid on top, still fading out — a real,
  // working animation, just a different shape of one: the two motions
  // happened on top of each other instead of handing off. Every other
  // curtain in the app (DrillIntroCurtain — Study.jsx sessions, Handwriting,
  // Sentence Bloom, …) only calls its onDone once the fade-out has fully
  // finished, so content never mounts until the screen is genuinely clear.
  // Matching that: the stage now mounts (and its own entrance starts) only
  // once phase flips to 'play', after the curtain is completely gone.
  useEffect(() => {
    if (phase !== 'outro') return undefined;
    const t = setTimeout(() => setPhase('play'), CURTAIN_FADE_MS);
    return () => clearTimeout(t);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'play') return undefined;
    setStageEntering(true);
    const t = setTimeout(() => setStageEntering(false), STAGE_ENTER_MS);
    return () => clearTimeout(t);
  }, [phase]);

  // Audio only once the card is fully in play — not under a fading curtain.
  useEffect(() => {
    if (phase !== 'play' || !item?.zh) return undefined;
    if (playedRef.current === item.zh) return undefined;
    playedRef.current = item.zh;
    speakSentence(item.zh);
    return () => { stopSpeaking(); };
  }, [item?.zh, phase]);

  useEffect(() => {
    setRevealed(false);
  }, [index]);

  const finish = useCallback((finalGrades) => {
    let summary = { understood: 0, missed: 0 };
    try {
      summary = creditSentenceDiscovery(finalGrades);
    } catch { /* */ }
    onDone?.(summary);
  }, [onDone]);

  const grade = useCallback((correct) => {
    if (!item) return;
    playGradeSfx(!!correct);
    const nextGrades = [...grades, { wordId: item.wordId, correct }];
    setGrades(nextGrades);
    if (index + 1 >= total) {
      finish(nextGrades);
    } else {
      setIndex((i) => i + 1);
    }
  }, [item, grades, index, total, finish]);

  // Desktop keys — same shape as Study: Space reveal, then 1/2 grade; Q replay.
  // Curtain: Space/Enter skips the hold. flashKey lights the shared KbdBar chips.
  // Keys are live as soon as the play stage is painted (phase play OR outro) so the
  // 560ms curtain fade doesn't leave a "dead keyboard" window over visible CTAs.
  useEffect(() => {
    if (!isDesktop) return undefined;
    const onKey = (e) => {
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;

      const fk = e.key;
      if (fk === ' ') flashKey('space');
      else if (fk === 'Enter') flashKey('enter');
      else if (/^[1-9]$/.test(fk)) flashKey(fk);
      else if (fk === 'q' || fk === 'Q') flashKey('q');

      if (phase === 'intro') {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          skipCurtain();
        }
        return;
      }
      // Stage is interactive in both outro (curtain leaving) and play.
      if (phase !== 'play' && phase !== 'outro') return;

      const k = e.key.toLowerCase();
      if (k === 'q' && item?.zh) {
        e.preventDefault();
        speakSentence(item.zh);
        return;
      }
      if (!revealed && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        playUiSfx('reveal');
        setRevealed(true);
        return;
      }
      if (revealed && (e.key === '1' || e.key === '2')) {
        e.preventDefault();
        grade(e.key === '2');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isDesktop, phase, revealed, item?.zh, skipCurtain, grade, flashKey]);

  if (!total || done || !item) {
    return null;
  }

  return (
    <div className="mn-discover-shell" style={{ '--mn-stage-tint': 'var(--mn-skill-reading)' }}>
      {showPlay && (
        <div
          className={`mn-stage mn-discover-stage${stageEntering ? ' is-entering' : ''}`}
          aria-hidden={phase !== 'play'}
        >
          <div style={{ flex: '0 0 auto', padding: isDesktop ? '8px 0 4px' : '4px 12px' }}>
            <div className="mn-discover-progress-label">
              <span className="mn-discover-finale-pill">Finale</span>
              <span className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>
                Final trial · {index + 1} / {total}
              </span>
            </div>
            <div className="mn-discover-progress-track">
              <div
                className="mn-discover-progress-fill"
                style={{ width: `${((index) / Math.max(1, total)) * 100}%` }}
              />
            </div>
          </div>

          <div className="mn-stage-card" style={{ width: '100%', maxWidth: isDesktop ? 560 : undefined, margin: '0 auto' }}>
            <div className="mn-drill-slot">
              <div className="mn-card-lg mn-discover-card" style={{
                padding: isDesktop ? '40px 28px 28px' : '24px 18px 20px',
                textAlign: 'center', width: '100%', maxWidth: 520, marginInline: 'auto',
              }}>
                <DrillHeading
                  label="Final trial"
                  color="var(--mn-skill-reading)"
                  note="From words you just practised — a little denser. Listen, then check you got it."
                />

                <button
                  type="button"
                  className="mn-pressable mn-discover-sentence"
                  onClick={() => speakSentence(item.zh)}
                  disabled={phase !== 'play'}
                  style={{
                    marginTop: 18, border: 'none', background: 'transparent', cursor: 'pointer',
                    padding: '8px 4px', width: '100%', textAlign: 'center',
                  }}
                  aria-label={t('Play sentence')}
                >
                  <div className="mn-hanzi" style={{ fontSize: item.zh.length > 10 ? 26 : 32, lineHeight: 1.4 }}>
                    {item.zh}
                  </div>
                  {item.py ? (
                    <div className="mn-mono mn-caption" style={{ marginTop: 8, color: 'var(--mn-text-2)' }}>
                      {item.py}
                    </div>
                  ) : null}
                </button>

                {!revealed ? (
                  <button
                    type="button"
                    className="mn-cta"
                    style={{ marginTop: 28 }}
                    disabled={phase !== 'play'}
                    onClick={() => { playUiSfx('reveal'); setRevealed(true); }}
                  >
                    {t('Show meaning')}
                  </button>
                ) : (
                  <div style={{ marginTop: 22, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
                    {item.en ? (
                      <div className="mn-body" style={{ color: 'var(--mn-text-2)', lineHeight: 1.45, maxWidth: 360 }}>
                        {item.en}
                      </div>
                    ) : null}
                    {item.wordHanzi ? (
                      <div className="mn-caption" style={{ color: 'var(--mn-text-3)' }}>
                        Built around {item.wordHanzi}
                      </div>
                    ) : null}
                    <div style={{
                      display: 'flex', gap: 10, marginTop: 4, width: '100%',
                      flexDirection: 'row',
                    }}>
                      <button
                        type="button"
                        className="mn-cta mn-cta-tonal"
                        style={{
                          flex: 1,
                          width: 'auto',
                          background: 'color-mix(in oklab, var(--mn-danger) 14%, var(--mn-surface))',
                          color: 'var(--mn-danger)',
                          border: '0.5px solid color-mix(in oklab, var(--mn-danger) 40%, transparent)',
                        }}
                        onClick={() => grade(false)}
                      >
                        Missed
                      </button>
                      <button
                        type="button"
                        className="mn-cta"
                        style={{
                          flex: 1,
                          width: 'auto',
                          background: 'color-mix(in oklab, var(--mn-success) 16%, var(--mn-surface))',
                          color: 'var(--mn-success)',
                          border: '0.5px solid color-mix(in oklab, var(--mn-success) 40%, transparent)',
                        }}
                        onClick={() => grade(true)}
                      >
                        {t('Got it')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            {/* Under the card — mounted for the whole outro→play window so the
                reserved slot never pops the card when shortcuts become active. */}
            {isDesktop ? (
              <div className="mn-discover-kbd-slot">
                <KbdBar>
                  {!revealed ? (
                    <span><Kbd active={pressedKey === 'space'}>Space</Kbd> reveal</span>
                  ) : (
                    <>
                      <span><Kbd active={pressedKey === '1'}>1</Kbd> missed</span>
                      <span><Kbd active={pressedKey === '2'}>2</Kbd> got it</span>
                    </>
                  )}
                  <span><Kbd active={pressedKey === 'q'}>Q</Kbd> sentence</span>
                </KbdBar>
              </div>
            ) : null}
          </div>
          <div className="mn-stage-tail" aria-hidden="true" />
        </div>
      )}

      {showCurtain && (
        <div
          className={`mn-discover-curtain${phase === 'outro' ? ' is-leaving' : ''}`}
          style={{ '--mn-curtain-tint': 'var(--mn-skill-reading)', color: 'var(--mn-skill-reading)' }}
          onClick={skipCurtain}
          role="dialog"
          aria-label="Final trial — Smart Mix finale"
          aria-hidden={phase === 'outro'}
        >
          <div className="mn-discover-curtain-wash" aria-hidden="true" />
          <CurtainBackground />

          <div className="mn-discover-curtain-burst" aria-hidden="true">
            <span className="mn-burst-ring" />
            <span className="mn-burst-ring" style={{ '--dly': '180ms' }} />
            {drops.map((d, i) => (
              <span
                key={i}
                className="mn-burst-drop"
                style={{
                  '--tx': d.tx,
                  '--ty': d.ty,
                  '--sz': `${d.sz}px`,
                  '--dur': '720ms',
                  '--dly': `${d.dly}ms`,
                }}
              />
            ))}
          </div>

          <div className="mn-discover-curtain-mark mn-hanzi-kai" aria-hidden="true">句</div>

          {floatGlyphs.map((f) => (
            <span
              key={f.g}
              className="mn-discover-float mn-hanzi"
              style={{ '--fx': f.x, '--fy': f.y, '--dly': `${f.dly}ms` }}
              aria-hidden="true"
            >
              {f.g}
            </span>
          ))}

          <div className="mn-discover-curtain-copy">
            <div className="mn-discover-finale-tag">Smart Mix · Finale</div>
            <div className="mn-discover-slam mn-display">Final trial</div>
            <div className="mn-discover-curtain-sub">
              Densier Chinese — from words you just practised
            </div>
            <div className="mn-discover-curtain-bar" aria-hidden="true">
              <span />
            </div>
            <div className="mn-caption mn-discover-curtain-hint">
              {isDesktop
                ? <span><Kbd active={pressedKey === 'space' || pressedKey === 'enter'}>Space</Kbd> start</span>
                : 'Tap to start'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
