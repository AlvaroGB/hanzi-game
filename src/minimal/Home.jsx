import { useMemo } from 'react';
import { dueCount, weakCount, getSessionLength } from './data.js';
import vocabAll from '../hsk-vocabulary.json';
import sentences from '../example-sentences.json';
import { speak } from './audio.js';
import SkillRadar from './SkillRadar.jsx';

// Word-of-the-day pool: HSK 1–3 only (app scope).
const WOTD_POOL = vocabAll.filter(v => v.hsk >= 1 && v.hsk <= 3);

// Deterministic pick keyed by local date so every call within a day returns
// the same word — gives the user one steady tile to anchor on.
function pickWordOfDay() {
  const now = new Date();
  const ymd = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
  // Cheap deterministic hash → index
  let h = ymd;
  h = (h ^ (h >>> 13)) * 0x5bd1e995;
  h = (h ^ (h >>> 15)) >>> 0;
  return WOTD_POOL[h % WOTD_POOL.length];
}

function ProgressRing({ value, size = 132, stroke = 10, label, sub }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
  const off = c * (1 - v);
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg className="mn-ring" width={size} height={size}>
        <circle className="mn-ring-track" cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={stroke} />
        <circle className="mn-ring-fill"  cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={off} />
      </svg>
      <div style={{
        position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', textAlign: 'center'
      }}>
        <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: '-0.02em' }}>{label}</div>
        {sub && <div className="mn-caption" style={{ marginTop: 2 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function Home({ snapshot, onStudy, onOpenLibrary, onOpenSettings, isDesktop,
                               unlockedTales = [], onOpenTales, onDismissUnlock }) {
  const { streak, studiedCount, overallMastery, srsMap } = snapshot;
  const daily = {
    current: snapshot.daily?.current ?? 0,
    goal: snapshot.daily?.goal ?? 20,
    percentage: snapshot.daily?.percentage ?? 0,
    remaining: snapshot.daily?.remaining ?? (snapshot.daily?.goal ?? 20) - (snapshot.daily?.current ?? 0),
  };
  const due = useMemo(() => dueCount(srsMap), [srsMap]);
  const weak = useMemo(() => weakCount(srsMap), [srsMap]);
  const wotd = useMemo(() => pickWordOfDay(), []);
  const wotdSample = useMemo(() => (sentences[wotd?.id] || sentences[wotd?.hanzi] || [])[0], [wotd]);

  const greeting = useMemo(() => {
    const h = new Date().getHours();
    if (h < 5) return 'Late night';
    if (h < 12) return 'Good morning';
    if (h < 18) return 'Good afternoon';
    return 'Good evening';
  }, []);

  return (
    <div className="mn-enter">
      {/* Header */}
      <div style={{ padding: isDesktop ? '4px 0 12px' : '12px 20px 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <div>
          <div className="mn-caption" style={{ fontSize: 13 }}>{greeting}</div>
          <div className="mn-display" style={{ marginTop: 2 }}>Today</div>
        </div>
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            aria-label="Settings"
            style={{
              width: 36, height: 36, borderRadius: 999,
              background: 'color-mix(in oklab, var(--mn-text) 7%, transparent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: 'var(--mn-text-2)',
            }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <circle cx="9" cy="9" r="2.4" stroke="currentColor" strokeWidth="1.4" />
              <path d="M9 1.5v2M9 14.5v2M16.5 9h-2M3.5 9h-2M14.3 3.7l-1.4 1.4M5.1 12.9l-1.4 1.4M14.3 14.3l-1.4-1.4M5.1 5.1L3.7 3.7"
                    stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      <div className={isDesktop ? 'mn-home-grid' : ''}>
      <div>
      {/* Hero card — today's progress */}
      <div className="mn-section" style={{ marginTop: 16, padding: isDesktop ? 0 : undefined }}>
        <div className="mn-card-lg" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <ProgressRing
              value={daily.percentage / 100}
              label={`${daily.current}`}
              sub={`of ${daily.goal}`}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="mn-eyebrow">Daily goal</div>
              <div className="mn-title-2" style={{ marginTop: 2 }}>
                {daily.remaining > 0 ? `${daily.remaining} to go` : 'Goal reached'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginTop: 14 }}>
                <Stat label="Streak" value={streak.count} />
                <Stat label="Due" value={due} />
                <Stat label="Studied" value={studiedCount} />
              </div>
            </div>
          </div>
          <button className="mn-cta" onClick={() => onStudy()} style={{ marginTop: 18 }}>
            {due > 0 ? `Review ${due} due` : daily.remaining > 0 ? 'Continue studying' : 'Free practice'}
          </button>
        </div>
      </div>

      {/* Newly-unlocked tales — celebratory, momentary. The Tales nav badge is
          the durable trail; this card is dismissible and doesn't reappear once
          dismissed or once Tales is opened. */}
      {unlockedTales.length > 0 && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
          <div
            className="mn-card-lg"
            style={{
              padding: 18,
              background: 'color-mix(in oklab, var(--mn-tint) 10%, var(--mn-surface))',
              border: '0.5px solid color-mix(in oklab, var(--mn-tint) 30%, transparent)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <div className="mn-hanzi" style={{
                width: 46, height: 46, borderRadius: 12, flexShrink: 0,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: 'color-mix(in oklab, var(--mn-tint) 18%, transparent)',
                color: 'var(--mn-tint)', fontSize: 24, fontWeight: 400,
              }}>书</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="mn-eyebrow" style={{ color: 'var(--mn-tint)' }}>
                  {unlockedTales.length > 1 ? `${unlockedTales.length} new tales unlocked` : 'New tale unlocked'}
                </div>
                {unlockedTales.length === 1 ? (
                  <>
                    <div className="mn-title-3 mn-hanzi" style={{ marginTop: 2, fontWeight: 400 }}>
                      {unlockedTales[0].title}
                    </div>
                    <div className="mn-caption" style={{ marginTop: 1 }}>{unlockedTales[0].titleEn}</div>
                  </>
                ) : (
                  <div className="mn-caption" style={{ marginTop: 2 }}>
                    You can now read {unlockedTales.slice(0, 3).map(s => s.title).join('、')}
                    {unlockedTales.length > 3 ? '…' : ''}
                  </div>
                )}
              </div>
              <button
                onClick={onDismissUnlock}
                aria-label="Dismiss"
                style={{
                  width: 26, height: 26, borderRadius: 999, flexShrink: 0,
                  color: 'var(--mn-text-3)', fontSize: 15, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >✕</button>
            </div>
            <button className="mn-cta" onClick={onOpenTales} style={{ marginTop: 16 }}>
              {unlockedTales.length === 1 ? 'Read it' : 'Browse tales'}
            </button>
          </div>
        </div>
      )}

      {/* Word of the day — featured in the left rail beside the hero on desktop;
          stacks under the hero on mobile (same order as before the rebalance). */}
      {wotd && (
        <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined, marginTop: isDesktop ? 16 : undefined }}>
          <div className="mn-section-head">Word of the day</div>
          <div className="mn-card-lg" style={{ padding: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <button
                onClick={() => speak(wotd.hanzi)}
                aria-label={`Play ${wotd.hanzi}`}
                className="mn-hanzi"
                style={{
                  fontSize: 56, lineHeight: 1, fontWeight: 300,
                  background: 'transparent',
                  minWidth: 60, textAlign: 'left',
                }}
              >
                {wotd.hanzi}
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <button
                  onClick={() => speak(wotd.hanzi)}
                  className="mn-mono"
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 6,
                    fontSize: 15, color: 'var(--mn-text-2)',
                  }}
                >
                  <svg width="13" height="13" viewBox="0 0 16 16" fill="none">
                    <path d="M3 5.5h2.5l3-2.5v10l-3-2.5H3v-5z" fill="currentColor" />
                    <path d="M11 6.5c.8.8.8 2.2 0 3M12.5 5c1.5 1.5 1.5 4.5 0 6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                  </svg>
                  {wotd.pinyin}
                </button>
                <div className="mn-title-3" style={{ marginTop: 2 }}>{wotd.english}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                  <span className="mn-pill" style={{ fontSize: 10, padding: '0 7px', height: 19 }}>HSK {wotd.hsk}</span>
                  {wotd.type && <span className="mn-pill" style={{ fontSize: 10, padding: '0 7px', height: 19 }}>{wotd.type}</span>}
                </div>
              </div>
            </div>
            {wotdSample && (
              <div style={{
                marginTop: 14, padding: '10px 12px', borderRadius: 10,
                background: 'var(--mn-surface-2)',
              }}>
                <div className="mn-hanzi" style={{ fontSize: 15, marginBottom: 2 }}>{wotdSample.zh}</div>
                <div className="mn-body" style={{ color: 'var(--mn-text-2)', fontSize: 13 }}>{wotdSample.en}</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mastery summary — desktop only here; mobile renders it at bottom */}
      {isDesktop && (
        <div className="mn-section" style={{ marginBottom: 0, padding: 0 }}>
          <div className="mn-card" style={{ padding: 16 }}>
            <div className="mn-caption">Overall mastery</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
              <span className="mn-title-1 mn-mono">{Math.round(overallMastery * 100)}</span>
              <span className="mn-caption">%</span>
            </div>
            <div className="mn-skillbar" style={{ marginTop: 10 }}>
              <span style={{ width: `${overallMastery * 100}%`, background: 'var(--mn-tint)' }} />
            </div>
          </div>
        </div>
      )}
      </div>

      <div>
      {/* Skills — colourful radar of the six skills' strength */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head">Skills</div>
        <div className="mn-card" style={{ padding: '18px 16px 16px' }}>
          <SkillRadar srsMap={srsMap} size={252} onSelectSkill={(key) => onStudy(key)} />
        </div>
      </div>

      {/* Quick actions */}
      <div className="mn-section" style={{ padding: isDesktop ? 0 : undefined }}>
        <div className="mn-section-head">Practice</div>
        <div className="mn-list">
          <button className="mn-row mn-row-tap" style={{ width: '100%' }} onClick={() => onStudy()}>
            <IconCircle color="var(--mn-tint)" symbol="◐" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Smart Mix</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Adaptive blend of all six skills</div>
            </div>
            <Chevron />
          </button>
          {weak > 0 && (
            <button className="mn-row mn-row-tap" style={{ width: '100%' }}
                    onClick={() => onStudy(null, { weakOnly: true })}>
              <IconCircle color="var(--mn-danger)" symbol="!" />
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ fontSize: 16, fontWeight: 500 }}>Weak words</div>
                <div className="mn-caption" style={{ marginTop: 2 }}>
                  {weak} {weak === 1 ? 'word needs' : 'words need'} work
                </div>
              </div>
              <Chevron />
            </button>
          )}
          <button className="mn-row mn-row-tap" style={{ width: '100%' }}
                  onClick={() => onStudy('listening')}>
            <IconHanzi glyph="听" color="var(--mn-skill-listening)" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Listening drill</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Audio only · {getSessionLength()} cards</div>
            </div>
            <Chevron />
          </button>
          <button className="mn-row mn-row-tap" style={{ width: '100%' }}
                  onClick={() => onStudy('reading')}>
            <IconHanzi glyph="读" color="var(--mn-skill-reading)" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Reading drill</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Words in real sentences</div>
            </div>
            <Chevron />
          </button>
          <button className="mn-row mn-row-tap" style={{ width: '100%' }}
                  onClick={() => onStudy('phonetics')}>
            <IconHanzi glyph="声" color="var(--mn-skill-phonetics)" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Phonetics drill</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Tone discrimination</div>
            </div>
            <Chevron />
          </button>
          <button className="mn-row mn-row-tap" style={{ width: '100%' }} onClick={onOpenLibrary}>
            <IconCircle color="var(--mn-skill-recall)" symbol="字" />
            <div style={{ flex: 1, textAlign: 'left' }}>
              <div style={{ fontSize: 16, fontWeight: 500 }}>Library</div>
              <div className="mn-caption" style={{ marginTop: 2 }}>Browse and search every word</div>
            </div>
            <Chevron />
          </button>
        </div>
      </div>

      </div>
      </div>
      {/* mobile-only fallback: mastery summary moved into the left column above on desktop */}
      {!isDesktop && (
        <div className="mn-section" style={{ marginBottom: 20 }}>
          <div className="mn-card" style={{ padding: 16 }}>
            <div className="mn-caption">Overall mastery</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
              <span className="mn-title-1 mn-mono">{Math.round(overallMastery * 100)}</span>
              <span className="mn-caption">%</span>
            </div>
            <div className="mn-skillbar" style={{ marginTop: 10 }}>
              <span style={{ width: `${overallMastery * 100}%`, background: 'var(--mn-tint)' }} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div style={{ minWidth: 0 }}>
      <span className="mn-mono" style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>{value}</span>
      <div className="mn-caption" style={{ fontSize: 11, marginTop: 1 }}>{label}</div>
    </div>
  );
}

function IconCircle({ color, symbol }) {
  return (
    <div style={{
      width: 32, height: 32, borderRadius: 999,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `color-mix(in oklab, ${color} 16%, transparent)`,
      color, fontSize: 16, fontWeight: 500,
    }}>{symbol}</div>
  );
}

function IconHanzi({ glyph, color }) {
  return (
    <div className="mn-hanzi" style={{
      width: 32, height: 32, borderRadius: 8,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: `color-mix(in oklab, ${color} 18%, transparent)`,
      color, fontSize: 17, fontWeight: 500,
    }}>{glyph}</div>
  );
}

function Chevron() {
  return (
    <svg width="8" height="14" viewBox="0 0 8 14" fill="none" style={{ color: 'var(--mn-text-3)' }}>
      <path d="M1 1l6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
