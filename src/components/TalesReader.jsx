import React, { useState, useMemo, useEffect, useRef } from 'react';
import STORIES from '../stories.json';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import WORD_BREAKDOWN from '../constants/wordBreakdown.js';
import { segmentSentence } from '../utils/segmentSentence.js';
import { knownShare, isUnlocked, getPinyinPref, setPinyinPref } from '../utils/tales.js';
import { taleSceneAlt, taleSceneSrc } from '../utils/taleScenes.js';

// ── Tales — graded reader ────────────────────────────────────────────────────
// Connected-text mode: short dialogues/stories built entirely from HSK vocab.
// Flow: story list → line-by-line reading (pinyin shown by default, tap any word
// for a gloss, reveal the translation per line) → comprehension questions.
// Pinyin visibility is a persisted, reader-wide preference — you can read with
// pinyin support without ever revealing the English meaning.
// Accent: warm gold #d4a44c (lantern-lit parchment feel)

const GOLD = '#d4a44c';
const GOLD_BD = 'rgba(212,164,76,0.25)';
const GOLD_BG = 'rgba(212,164,76,0.08)';

function TaleSceneHero({ story, variant = 'hero' }) {
  const src = taleSceneSrc(story);
  const [failed, setFailed] = React.useState(false);
  const isCard = variant === 'card';
  const frameStyle = {
    aspectRatio: '16 / 9',
    background: 'linear-gradient(135deg, rgba(212,164,76,0.14) 0%, rgba(15,10,6,0.9) 100%)',
    border: isCard ? 'none' : `1px solid ${GOLD_BD}`,
  };
  if (!src || failed) {
    return (
      <div
        className={isCard ? 'w-full' : 'w-full rounded-xl mb-4'}
        style={frameStyle}
      />
    );
  }
  return (
    <img
      src={src}
      alt={taleSceneAlt(story)}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className={isCard ? 'w-full object-cover' : 'w-full rounded-xl mb-4 object-cover'}
      style={{ aspectRatio: '16 / 9', border: isCard ? 'none' : `1px solid ${GOLD_BD}` }}
    />
  );
}

export default function TalesReader({ srsMap, playAudio, onExit }) {
  const [story, setStory] = useState(null);
  const [view, setView] = useState('list'); // 'list' | 'read' | 'quiz' | 'done'
  const [lineIdx, setLineIdx] = useState(0);
  const [openLines, setOpenLines] = useState(new Set()); // lines with the translation revealed
  const [showPinyin, setShowPinyin] = useState(getPinyinPref); // reader-wide, persisted
  const [gloss, setGloss] = useState(null); // tapped word token
  const [qIdx, setQIdx] = useState(0);
  const [qSelected, setQSelected] = useState(null);
  const [qCorrect, setQCorrect] = useState(0);
  const bottomRef = useRef(null);

  const togglePinyin = () => setShowPinyin(prev => { const next = !prev; setPinyinPref(next); return next; });

  const lines = useMemo(
    () => (story ? story.sentences.map(l => ({ ...l, tokens: segmentSentence(l.zh) })) : []),
    [story]
  );

  // Auto-play each newly revealed line; keep the latest line in view
  useEffect(() => {
    if (view !== 'read' || !lines[lineIdx]) return;
    playAudio?.(lines[lineIdx].zh);
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [view, lineIdx, lines, playAudio]);

  const openStory = (s) => {
    setStory(s); setView('read'); setLineIdx(0);
    setOpenLines(new Set()); setGloss(null);
    setQIdx(0); setQSelected(null); setQCorrect(0);
  };

  const advance = () => {
    setGloss(null);
    if (lineIdx < lines.length - 1) setLineIdx(lineIdx + 1);
    else setView(story.questions?.length ? 'quiz' : 'done');
  };

  const answerQuestion = (i) => {
    if (qSelected !== null) return;
    setQSelected(i);
    if (i === story.questions[qIdx].answerIndex) setQCorrect(c => c + 1);
    setTimeout(() => {
      setQSelected(null);
      if (qIdx < story.questions.length - 1) setQIdx(qIdx + 1);
      else setView('done');
    }, 1200);
  };

  const SpeakerIcon = ({ size = 14 }) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" width={size} height={size}>
      <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06Z" />
      <path d="M18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
    </svg>
  );

  // ── Story list ─────────────────────────────────────────────────────────────
  if (view === 'list') {
    return (
      <div className="min-h-screen w-full flex flex-col items-center px-4 py-6" style={{ background: '#0f0a06', color: '#f5ede0' }}>
        <div className="w-full max-w-md flex items-center justify-between mb-6">
          <button onClick={onExit} className="px-3 py-1.5 rounded-lg text-sm text-stone-400 hover:text-stone-200" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.12)' }}>← Menu</button>
          <h1 className="text-lg font-semibold" style={{ color: GOLD }}>Tales 故事</h1>
          <div className="w-16" />
        </div>
        <div className="w-full max-w-md flex flex-col gap-3">
          {STORIES.map(s => {
            const share = knownShare(s, srsMap);
            const unlocked = isUnlocked(s, srsMap);
            return (
              <button key={s.id} onClick={() => unlocked && openStory(s)} disabled={!unlocked}
                className="w-full text-left rounded-xl overflow-hidden transition-colors"
                style={{ background: unlocked ? GOLD_BG : 'rgba(255,255,255,0.02)', border: `1px solid ${unlocked ? GOLD_BD : 'rgba(255,255,255,0.06)'}`, cursor: unlocked ? 'pointer' : 'default', opacity: unlocked ? 1 : 0.75 }}>
                <TaleSceneHero story={s} variant="card" />
                <div className="p-4 pt-0 -mt-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xl flex items-center gap-2" style={{ fontFamily: "'Noto Serif SC', serif", color: unlocked ? '#f5ede0' : '#78716c' }}>
                    {!unlocked && <span className="text-sm">🔒</span>}{s.title}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full" style={{ background: 'rgba(0,0,0,0.3)', color: GOLD }}>HSK {s.hsk}</span>
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-sm text-stone-400">{s.titleEn} · {s.sentences.length} lines</span>
                  {unlocked
                    ? <span className="text-[11px] text-stone-500">{Math.round(share * 100)}% words known</span>
                    : <span className="text-[11px]" style={{ color: GOLD }}>{Math.round(share * 100)}% — keep studying</span>}
                </div>
                {!unlocked && (
                  <div className="mt-2 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.07)' }}>
                    <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round(share / 0.6 * 100))}%`, background: GOLD }} />
                  </div>
                )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── Completion ─────────────────────────────────────────────────────────────
  if (view === 'done') {
    const total = story.questions?.length ?? 0;
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center px-4" style={{ background: '#0f0a06', color: '#f5ede0' }}>
        <div className="text-4xl mb-3" style={{ fontFamily: "'Noto Serif SC', serif", color: GOLD }}>{story.title}</div>
        <div className="text-stone-300 mb-1">Story complete!</div>
        {total > 0 && <div className="text-sm text-stone-400 mb-6">{qCorrect} / {total} questions correct</div>}
        <div className="flex gap-3">
          <button onClick={() => setView('list')} className="px-4 py-2 rounded-lg text-sm" style={{ background: GOLD_BG, border: `1px solid ${GOLD_BD}`, color: GOLD }}>More Tales</button>
          <button onClick={onExit} className="px-4 py-2 rounded-lg text-sm text-stone-300" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.12)' }}>Menu</button>
        </div>
      </div>
    );
  }

  // ── Quiz ───────────────────────────────────────────────────────────────────
  if (view === 'quiz') {
    const q = story.questions[qIdx];
    const btnStyle = (i) => {
      if (qSelected === null) return { border: `2px solid ${GOLD_BD}`, background: GOLD_BG, color: '#f5ede0' };
      if (i === q.answerIndex) return { border: '2px solid #10b981', background: 'rgba(16,185,129,0.10)', color: '#34d399' };
      if (i === qSelected) return { border: '2px solid #ef4444', background: 'rgba(239,68,68,0.08)', color: '#f87171' };
      return { border: '2px solid rgba(80,80,80,0.18)', background: 'rgba(15,10,6,0.4)', color: '#44403c' };
    };
    return (
      <div className="min-h-screen w-full flex flex-col items-center justify-center px-4" style={{ background: '#0f0a06', color: '#f5ede0' }}>
        <div className="text-[11px] uppercase tracking-widest mb-4" style={{ color: GOLD }}>Question {qIdx + 1} / {story.questions.length}</div>
        <p className="text-lg text-center mb-6 max-w-md">{q.q}</p>
        <div className="w-full max-w-md flex flex-col gap-2.5">
          {q.options.map((opt, i) => (
            <button key={i} onClick={() => answerQuestion(i)} className="w-full py-3 px-4 rounded-xl text-base transition-colors" style={btnStyle(i)}>{opt}</button>
          ))}
        </div>
      </div>
    );
  }

  // ── Reading view ───────────────────────────────────────────────────────────
  const glossEntries = gloss ? gloss.vocabIds.map(id => VOCAB_BY_ID[id]).filter(Boolean) : [];
  const glossBreakdown = gloss && [...gloss.text].length > 1 ? WORD_BREAKDOWN[gloss.text] : null;

  return (
    <div className="min-h-screen w-full flex flex-col items-center px-4 py-6" style={{ background: '#0f0a06', color: '#f5ede0' }}>
      <div className="w-full max-w-md flex items-center justify-between mb-5">
        <button onClick={() => setView('list')} className="px-3 py-1.5 rounded-lg text-sm text-stone-400 hover:text-stone-200" style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.12)' }}>← Tales</button>
        <div className="text-base" style={{ fontFamily: "'Noto Serif SC', serif", color: GOLD }}>{story.title} <span className="text-stone-500 text-xs">{story.titleEn}</span></div>
        <div className="flex items-center gap-2">
          <button onClick={togglePinyin}
            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors"
            style={{ background: showPinyin ? GOLD_BG : 'rgba(0,0,0,0.25)', border: `1px solid ${showPinyin ? GOLD_BD : 'rgba(255,255,255,0.12)'}`, color: showPinyin ? GOLD : '#78716c' }}
            title={showPinyin ? 'Hide pinyin' : 'Show pinyin'}>
            拼 Pinyin {showPinyin ? 'ON' : 'OFF'}
          </button>
          <div className="text-[11px] text-stone-500">{lineIdx + 1}/{lines.length}</div>
        </div>
      </div>

      <div className="w-full max-w-md flex flex-col gap-3 pb-36">
        {lineIdx === 0 && <TaleSceneHero story={story} />}
        {lines.slice(0, lineIdx + 1).map((line, li) => {
          const open = openLines.has(li);
          return (
            <div key={li} className="rounded-xl p-3" style={{ background: li === lineIdx ? GOLD_BG : 'rgba(255,255,255,0.03)', border: `1px solid ${li === lineIdx ? GOLD_BD : 'rgba(255,255,255,0.07)'}` }}>
              {line.speaker && <div className="text-[11px] mb-1" style={{ color: GOLD, fontFamily: "'Noto Serif SC', serif" }}>{line.speaker}</div>}
              <div className="flex items-start gap-2">
                <p className="flex-1 leading-relaxed" style={{ fontFamily: "'Noto Serif SC', serif", fontSize: 'clamp(20px, 5.5vw, 26px)', letterSpacing: '0.04em' }}>
                  {line.tokens.map((tok, ti) =>
                    tok.type === 'word' ? (
                      <span key={ti} onClick={() => setGloss(tok)} className="cursor-pointer rounded transition-colors"
                        style={gloss?.text === tok.text ? { background: 'rgba(212,164,76,0.25)' } : undefined}>{tok.text}</span>
                    ) : (
                      <span key={ti} className={tok.type === 'unknown' ? 'text-stone-500' : undefined}>{tok.text}</span>
                    )
                  )}
                </p>
                <div className="flex flex-col gap-1.5 shrink-0 mt-1">
                  <button onClick={() => playAudio?.(line.zh)} className="w-7 h-7 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-200" style={{ background: 'rgba(0,0,0,0.3)' }} title="Play line"><SpeakerIcon /></button>
                  <button onClick={() => setOpenLines(prev => { const next = new Set(prev); next.has(li) ? next.delete(li) : next.add(li); return next; })}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold" style={{ background: 'rgba(0,0,0,0.3)', color: open ? GOLD : '#8a857c' }} title={open ? 'Hide meaning' : 'Reveal meaning'}>EN</button>
                </div>
              </div>
              {showPinyin && (
                <p className="text-sm mt-1.5" style={{ color: GOLD }}>{line.py}</p>
              )}
              {open && (
                <div className="mt-1.5 pt-1.5" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                  <p className="text-sm text-stone-300">{line.en}</p>
                </div>
              )}
            </div>
          );
        })}
        <button onClick={advance} className="w-full py-3 rounded-xl text-base font-semibold mt-1" style={{ background: GOLD_BG, border: `2px solid ${GOLD_BD}`, color: GOLD }}>
          {lineIdx < lines.length - 1 ? 'Continue ↓' : story.questions?.length ? 'Questions →' : 'Finish'}
        </button>
        <div ref={bottomRef} />
      </div>

      {/* Word gloss sheet */}
      {gloss && (
        <div className="fixed bottom-0 left-0 right-0 flex justify-center px-3 pb-3 z-20" onClick={() => setGloss(null)}>
          <div className="w-full max-w-md rounded-2xl p-4 backdrop-blur-md" style={{ background: 'rgba(26,18,10,0.96)', border: `1px solid ${GOLD_BD}`, boxShadow: '0 -8px 30px rgba(0,0,0,0.5)' }} onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-2">
              <span className="text-3xl" style={{ fontFamily: "'Noto Serif SC', serif" }}>{gloss.text}</span>
              <button onClick={() => playAudio?.(gloss.text, gloss.vocabIds[0])} className="w-8 h-8 rounded-full flex items-center justify-center text-stone-300" style={{ background: 'rgba(0,0,0,0.35)' }}><SpeakerIcon size={15} /></button>
              <button onClick={() => setGloss(null)} className="ml-auto text-stone-500 text-lg px-2">✕</button>
            </div>
            {glossEntries.map(v => (
              <div key={v.id} className="mb-1.5">
                <span className="text-sm mr-2" style={{ color: GOLD }}>{v.pinyin}</span>
                <span className="text-sm text-stone-300">{v.english}</span>
                {v.hsk != null && <span className="text-[11px] ml-2 px-1.5 py-0.5 rounded-full text-stone-400" style={{ background: 'rgba(255,255,255,0.06)' }}>HSK {v.hsk}</span>}
              </div>
            ))}
            {glossBreakdown && (
              <div className="flex gap-2 mt-2 pt-2 flex-wrap" style={{ borderTop: '1px solid rgba(255,255,255,0.07)' }}>
                {glossBreakdown.map((b, i) => (
                  <span key={i} className="text-xs px-2 py-1 rounded-lg text-stone-400" style={{ background: 'rgba(255,255,255,0.05)' }}>
                    <span style={{ fontFamily: "'Noto Serif SC', serif", color: '#f5ede0' }}>{b.char}</span> {b.meaning}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
