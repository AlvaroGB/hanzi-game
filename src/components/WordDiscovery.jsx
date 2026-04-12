import React, { useState, useEffect, useRef } from 'react';
import { ALL_VOCAB } from '../constants/vocabData.js';
import { EXAMPLE_SENTENCES } from '../constants/vocabData.js';
import { newMultiSrsEntry } from '../utils/srs.js';
import { saveGame } from '../utils/saveLoad.js';
import AudioSystem from '../systems/AudioSystem.js';
import { t, getWordTranslation, getSentenceTranslation } from '../utils/i18n.js';

// HSK 1 words, shortest first (single chars and basic compounds up front)
const DISCOVER_WORDS = [...ALL_VOCAB]
  .filter(v => v.hsk === 1 && v.hanzi && v.pinyin && v.english)
  .sort((a, b) => a.hanzi.length - b.hanzi.length || a.hanzi.localeCompare(b.hanzi));

const MIN_TO_TRAIN = 3;

export default function WordDiscovery({ srsMap, setSrsMap, onClose, onStartTraining, uiLanguage = 'en' }) {
  const tt = (key, vars) => t(uiLanguage, key, vars);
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
        background: 'rgba(8,5,2,0.97)',
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center',
        padding: 'calc(env(safe-area-inset-top, 0px) + 16px) 20px calc(env(safe-area-inset-bottom, 0px) + 16px)',
        boxSizing: 'border-box',
        fontFamily: "'Cinzel', serif",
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
          style={{ background: 'none', border: 'none', color: 'rgba(160,120,60,0.55)', fontSize: '13px', cursor: 'pointer', letterSpacing: '0.06em', padding: '4px 8px' }}
        >✕ {tt('Close')}</button>
        <span style={{ color: addedCount > 0 ? 'rgba(200,160,80,0.65)' : 'rgba(120,90,50,0.45)', fontSize: '12px', letterSpacing: '0.06em', transition: 'color 0.3s' }}>
          {addedCount} {tt(addedCount === 1 ? 'word' : 'words')} {tt('added')}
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
          title={tt('Play audio')}
        >{word.hanzi}</button>

        {/* Pinyin */}
        <p style={{ margin: 0, fontSize: 'clamp(18px, 4.5vw, 24px)', color: 'rgba(200,160,80,0.72)', letterSpacing: '0.12em' }}>
          {word.pinyin}
        </p>

        {/* English */}
        <p style={{ margin: 0, fontSize: 'clamp(15px, 3.8vw, 20px)', color: '#c0a478', letterSpacing: '0.04em', textAlign: 'center' }}>
          {getWordTranslation(word, uiLanguage)}
        </p>

        {/* Example sentence */}
        {sentences.length > 0 && (
          <div style={{
            marginTop: 4, padding: 'clamp(8px, 2vw, 14px) clamp(12px, 3vw, 20px)',
            background: 'rgba(200,160,80,0.05)', borderRadius: 10,
            border: '1px solid rgba(200,160,80,0.1)', textAlign: 'center', width: '100%',
            boxSizing: 'border-box',
          }}>
            <p style={{ margin: 0, fontSize: 'clamp(14px, 3.5vw, 17px)', color: 'rgba(232,200,104,0.75)', fontFamily: "'Noto Serif SC', serif", lineHeight: 1.55 }}>
              {sentences[0].zh}
            </p>
            <p style={{ margin: '5px 0 0', fontSize: 'clamp(11px, 2.8vw, 13px)', color: 'rgba(160,130,80,0.5)', fontStyle: 'italic' }}>
              {getSentenceTranslation(sentences[0], uiLanguage, word)}
            </p>
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 12, width: '100%', marginTop: 8 }}>
          <button
            onClick={handleSkip}
            style={{
              flex: 1, padding: 'clamp(11px, 2.5vw, 15px)', borderRadius: 10,
              border: '1px solid rgba(100,75,40,0.3)', background: 'rgba(40,25,10,0.4)',
              color: 'rgba(140,105,55,0.65)', fontSize: 'clamp(13px, 3.2vw, 15px)',
              fontFamily: "'Cinzel', serif", cursor: 'pointer', letterSpacing: '0.04em',
            }}
          >{uiLanguage === 'spanish' ? 'Saltar →' : 'Skip →'}</button>
          <button
            onClick={handleAdd}
            style={{
              flex: 2, padding: 'clamp(11px, 2.5vw, 15px)', borderRadius: 10,
              border: `1px solid ${flash === 'added' ? 'rgba(100,200,100,0.5)' : 'rgba(200,160,80,0.5)'}`,
              background: flash === 'added' ? 'rgba(80,160,80,0.15)' : 'rgba(200,160,80,0.12)',
              color: flash === 'added' ? '#7dd87d' : '#e8c868',
              fontSize: 'clamp(14px, 3.5vw, 16px)', fontFamily: "'Cinzel', serif",
              cursor: 'pointer', fontWeight: 600, letterSpacing: '0.05em',
              transition: 'background 0.25s, color 0.25s, border-color 0.25s',
            }}
          >{flash === 'added' ? `✓ ${tt('Added')}` : tt('Got it →')}</button>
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
              padding: 'clamp(13px, 3vw, 17px)', borderRadius: 12,
              border: '1px solid rgba(200,160,80,0.65)',
              background: 'linear-gradient(135deg, rgba(45,26,6,0.9) 0%, rgba(26,13,3,0.9) 100%)',
              color: '#e8c868', fontSize: 'clamp(14px, 3.5vw, 17px)',
              fontFamily: "'Cinzel', serif", letterSpacing: '0.07em',
              cursor: 'pointer', fontWeight: 600,
              boxShadow: '0 0 24px rgba(200,140,40,0.18)',
            }}
          >⚡ {tt('Start Training →').replace(' →', '')} <span style={{ opacity: 0.6, fontSize: '0.82em' }}>({addedCount} {tt(addedCount === 1 ? 'word' : 'words')})</span></button>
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
