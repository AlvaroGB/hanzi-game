import React, { useState, useEffect, useRef } from 'react';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { EXAMPLE_SENTENCES } from '../constants/vocabData.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { saveGame } from '../utils/saveLoad.js';
import AudioSystem from '../systems/AudioSystem.js';

// HSK 1 words, shortest first (single chars and basic compounds up front)
const DISCOVER_WORDS = [...ALL_VOCAB]
  .filter(v => v.hsk === 1 && v.hanzi && v.pinyin && v.english)
  .sort((a, b) => a.hanzi.length - b.hanzi.length || a.hanzi.localeCompare(b.hanzi));

const MIN_TO_TRAIN = 3;

export default function WordDiscovery({ srsMap, setSrsMap, onClose, onStartTraining }) {
  const [idx, setIdx]           = useState(0);
  const [addedCount, setAddedCount] = useState(0);
  const [flash, setFlash]       = useState(null); // 'added' | 'skipped'
  const addedIdsRef             = useRef(new Set());
  const autoPlayedRef           = useRef(-1);

  const word = DISCOVER_WORDS[idx % DISCOVER_WORDS.length];

  // Auto-play audio each time word changes
  useEffect(() => {
    if (!word || autoPlayedRef.current === idx) return;
    autoPlayedRef.current = idx;
    const t = setTimeout(() => AudioSystem.speak(word.hanzi, word.id), 120);
    return () => clearTimeout(t);
  }, [idx, word]);

  const advance = () => setIdx(i => i + 1);

  const handleAdd = () => {
    if (!word || addedIdsRef.current.has(word.id)) { advance(); return; }
    addedIdsRef.current.add(word.id);
    setSrsMap(prev => {
      const fresh = newMultiSrsEntry();
      const now = Date.now();
      fresh.recall.lastSeen      = now;
      fresh.reading.lastSeen     = now;
      fresh.listening.lastSeen   = now;
      fresh.lastSeen             = now;
      const next = { ...prev, [word.id]: fresh };
      saveGame(next);
      return next;
    });
    setAddedCount(c => c + 1);
    setFlash('added');
    setTimeout(() => { setFlash(null); advance(); }, 550);
  };

  const handleSkip = () => {
    setFlash('skipped');
    setTimeout(() => { setFlash(null); advance(); }, 200);
  };

  const canTrain = addedCount >= MIN_TO_TRAIN;
  const sentences = word
    ? (EXAMPLE_SENTENCES?.[word.id] || []).filter(s => s.zh?.includes(word.hanzi)).slice(0, 1)
    : [];

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: '#0e0905',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(env(safe-area-inset-top, 0px) + 16px) 20px calc(env(safe-area-inset-bottom, 0px) + 16px)',
        boxSizing: 'border-box',
        fontFamily: "'Cormorant Garamond', serif",
      }}
    >
      {/* Header row */}
      <div style={{
        position: 'absolute', top: 'calc(env(safe-area-inset-top, 0px) + 12px)',
        left: 0, right: 0, display: 'flex', justifyContent: 'space-between',
        alignItems: 'center', padding: '0 16px',
      }}>
        <button
          onClick={onClose}
          style={{ background: 'none', border: 'none', color: '#c7b28b', fontSize: '15px', fontWeight: 600, cursor: 'pointer', letterSpacing: '0.06em', padding: '4px 8px', fontFamily: "'Cormorant Garamond', serif" }}
        >✕ CLOSE</button>
        <span style={{ color: addedCount > 0 ? '#e8c868' : '#c7b28b', fontSize: '14px', fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', transition: 'color 0.3s' }}>
          {addedCount} {addedCount === 1 ? 'word' : 'words'} added
        </span>
      </div>

      {/* Card area */}
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        gap: 'clamp(10px, 2.5vh, 18px)', maxWidth: 400, width: '100%',
        opacity: flash ? 0.7 : 1,
        transform: flash === 'added' ? 'translateY(-4px)' : 'translateY(0)',
        transition: 'opacity 0.25s, transform 0.25s',
      }}>

        {/* Hanzi — tap to replay audio */}
        <button
          onClick={() => AudioSystem.speak(word.hanzi, word.id)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: '0 0 4px',
            lineHeight: 1,
            fontSize: 'clamp(72px, 20vw, 100px)',
            color: flash === 'added' ? '#80d880' : '#e8c868',
            fontFamily: "'Noto Serif SC', 'Noto Serif', serif",
            textShadow: '0 0 48px rgba(200,160,40,0.35)',
            transition: 'color 0.3s',
          }}
          title="Tap to hear pronunciation"
        >{word.hanzi}</button>

        {/* Pinyin */}
        <p style={{ margin: 0, fontSize: 'clamp(22px, 5vw, 28px)', color: '#e8c868', letterSpacing: '0.12em', fontWeight: 600 }}>
          {word.pinyin}
        </p>

        {/* English */}
        <p style={{ margin: 0, fontSize: 'clamp(18px, 4.2vw, 22px)', color: '#eadfc4', letterSpacing: '0.04em', textAlign: 'center', fontWeight: 500 }}>
          {word.english}
        </p>

        {/* Example sentence */}
        {sentences.length > 0 && (
          <div style={{
            marginTop: 4, padding: 'clamp(10px, 2vw, 16px) clamp(14px, 3vw, 22px)',
            background: 'rgba(200,160,80,0.08)', borderRadius: 10,
            border: '1px solid rgba(200,160,80,0.25)', textAlign: 'center', width: '100%',
            boxSizing: 'border-box',
          }}>
            <p style={{ margin: 0, fontSize: 'clamp(17px, 4vw, 20px)', color: '#e8c868', fontFamily: "'Noto Serif SC', serif", lineHeight: 1.55, fontWeight: 500 }}>
              {sentences[0].zh}
            </p>
            <p style={{ margin: '6px 0 0', fontSize: 'clamp(14px, 3.2vw, 16px)', color: '#eadfc4', fontWeight: 500 }}>
              {sentences[0].en}
            </p>
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 12, width: '100%', marginTop: 8 }}>
          <button
            onClick={handleSkip}
            style={{
              flex: 1, padding: 'clamp(13px, 2.5vw, 16px)', borderRadius: 10,
              border: '1px solid rgba(200,160,80,0.35)', background: 'rgba(40,25,10,0.5)',
              color: '#eadfc4', fontSize: 'clamp(15px, 3.4vw, 17px)', fontWeight: 600,
              fontFamily: "'Cormorant Garamond', serif", cursor: 'pointer', letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >SKIP →</button>
          <button
            onClick={handleAdd}
            style={{
              flex: 2, padding: 'clamp(13px, 2.5vw, 16px)', borderRadius: 10,
              border: `1px solid ${flash === 'added' ? 'rgba(100,200,100,0.65)' : 'rgba(200,160,80,0.65)'}`,
              background: flash === 'added' ? 'rgba(80,160,80,0.2)' : 'rgba(200,160,80,0.18)',
              color: flash === 'added' ? '#7dd87d' : '#e8c868',
              fontSize: 'clamp(15px, 3.6vw, 18px)', fontFamily: "'Cormorant Garamond', serif",
              cursor: 'pointer', fontWeight: 700, letterSpacing: '0.06em',
              textTransform: 'uppercase',
              transition: 'background 0.25s, color 0.25s, border-color 0.25s',
            }}
          >{flash === 'added' ? '✓ ADDED' : 'GOT IT →'}</button>
        </div>

        {/* Start training CTA — appears after MIN_TO_TRAIN words added */}
        <div style={{
          width: '100%', overflow: 'hidden',
          maxHeight: canTrain ? '80px' : '0', opacity: canTrain ? 1 : 0,
          transition: 'max-height 0.4s ease, opacity 0.4s ease',
        }}>
          <button
            onClick={onStartTraining}
            style={{
              width: '100%', marginTop: 4,
              padding: 'clamp(15px, 3vw, 18px)', borderRadius: 12,
              border: '1px solid rgba(232,200,104,0.85)',
              background: 'linear-gradient(135deg, rgba(200,160,80,0.22) 0%, rgba(140,100,40,0.18) 100%)',
              color: '#e8c868', fontSize: 'clamp(16px, 3.8vw, 19px)',
              fontFamily: "'Cormorant Garamond', serif", letterSpacing: '0.08em',
              cursor: 'pointer', fontWeight: 700,
              textTransform: 'uppercase',
              boxShadow: '0 0 24px rgba(200,140,40,0.28)',
            }}
          >⚡ START TRAINING  <span style={{ opacity: 0.85, fontSize: '0.85em' }}>({addedCount} WORDS)</span></button>
        </div>
      </div>

      {/* Subtle progress dots */}
      <div style={{
        position: 'absolute', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)',
        display: 'flex', gap: 5,
      }}>
        {Array.from({ length: Math.min(addedCount, 10) }).map((_, i) => (
          <div key={i} style={{ width: 5, height: 5, borderRadius: '50%', background: 'rgba(200,160,80,0.5)' }} />
        ))}
      </div>
    </div>
  );
}
