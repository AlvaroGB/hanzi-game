import { useEffect, useRef, useState } from 'react';
import { buildVocabContext } from '../utils/teaHouseContext.js';
import { speak } from './audio.js';
import { loadGame } from '../utils/saveLoad.js';
import { authHeaders } from '../firebase';
import HelpTip from './HelpTip.jsx';

// Tea House — short chat with Yun (云).  Calls the same /api/chat endpoint
// the main app uses.  Falls back to a friendly "AI not available" message
// if the endpoint isn't deployed (e.g. local Vite without serverless).

const GREETING = {
  role: 'assistant',
  content: '你好！我是云。',
  pinyin: 'Nǐ hǎo! Wǒ shì Yún.',
  english: 'Hi! I\'m Yun.',
};

export default function TeaHouse({ isDesktop }) {
  const [messages, setMessages] = useState([GREETING]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  // Scroll to bottom on new message
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg = { role: 'user', content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput('');
    setLoading(true);
    setError(null);

    try {
      const save = loadGame() || { srsMap: {} };
      const vocabContext = buildVocabContext(save.srsMap || {});
      const apiMessages = next.map(m => ({ role: m.role, content: m.content }));
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ messages: apiMessages, vocabContext }),
      });
      if (!resp.ok) throw new Error(`API ${resp.status}`);
      const data = await resp.json();
      if (data.error) throw new Error(data.error);
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: data.content || '',
        pinyin: data.pinyin || '',
        english: data.english || '',
        newWords: data.newWords || [],
      }]);
    } catch (e) {
      setError(e.message || 'Could not reach Yun');
      // Roll back the user message? No — keep it visible so the user can retry
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="mn-enter" style={{ display: 'flex', flexDirection: 'column',
      height: isDesktop ? 'calc(100vh - 64px)' : 'calc(100dvh - 200px)',
      maxHeight: isDesktop ? 'calc(100vh - 64px)' : undefined,
      // Center the conversation in a comfortable column on desktop rather than
      // stretching bubbles + composer across the full ~1080px content width
      // (matches the Tales reader's capped measure).
      width: '100%',
      maxWidth: isDesktop ? 680 : undefined,
      margin: isDesktop ? '0 auto' : undefined,
    }}>
      {/* Header */}
      <div style={{
        padding: isDesktop ? '4px 0 16px' : '12px 20px 8px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end',
        flexShrink: 0,
      }}>
        <div>
          <div className="mn-caption" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            Tea House
            <HelpTip title="Chat with Yun">
              Yun is an AI tutor who chats with you in Chinese, leaning on the words you've actually studied so the conversation stays just within reach. Real back-and-forth is where vocabulary turns into fluency — and Yun gently introduces a few new words each time. Toggle pinyin and English if you get stuck.
            </HelpTip>
          </div>
          <div className="mn-display">Yun · 云</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="mn-pill"
            onClick={() => setShowPinyin(p => !p)}
            style={showPinyin
              ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' }
              : {}}
          >Pinyin</button>
          <button
            className="mn-pill"
            onClick={() => setShowEn(p => !p)}
            style={showEn
              ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' }
              : {}}
          >English</button>
        </div>
      </div>

      {/* Messages */}
      <div ref={listRef} style={{
        flex: 1, overflowY: 'auto',
        padding: isDesktop ? '0 4px 16px' : '0 16px 16px',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {messages.map((m, i) => (
          <Bubble
            key={i}
            message={m}
            showPinyin={showPinyin}
            showEn={showEn}
          />
        ))}
        {loading && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div className="mn-card" style={{ padding: '10px 14px', background: 'var(--mn-surface-2)' }}>
              <Typing />
            </div>
          </div>
        )}
        {error && (
          <div style={{
            padding: 12, borderRadius: 10,
            background: 'color-mix(in oklab, var(--mn-danger) 12%, transparent)',
            color: 'var(--mn-danger)', fontSize: 13, textAlign: 'center',
          }}>
            Couldn't reach Yun — {error}.
            Try again, or this build may need the chat backend.
          </div>
        )}
      </div>

      {/* Composer */}
      <div style={{
        padding: isDesktop ? '12px 0 4px' : '8px 16px 12px',
        flexShrink: 0,
        borderTop: '0.5px solid var(--mn-divider)',
      }}>
        <div style={{
          display: 'flex', gap: 8, alignItems: 'flex-end',
          background: 'color-mix(in oklab, var(--mn-text) 6%, transparent)',
          borderRadius: 18, padding: 6, paddingLeft: 14,
        }}>
          <input
            ref={inputRef}
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Say something to Yun…"
            style={{ flex: 1, height: 32, fontSize: 15 }}
          />
          <button
            onClick={send}
            disabled={!input.trim() || loading}
            style={{
              height: 32, padding: '0 14px', borderRadius: 14,
              background: input.trim() && !loading ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
              color: input.trim() && !loading ? '#fff' : 'var(--mn-text-3)',
              fontSize: 13, fontWeight: 600,
              transition: 'background 120ms ease, color 120ms ease',
            }}
          >Send</button>
        </div>
        <div className="mn-caption" style={{ marginTop: 6, fontSize: 11, textAlign: 'center' }}>
          Try in Chinese — Yun adapts to your level
        </div>
      </div>
    </div>
  );
}

function Bubble({ message, showPinyin, showEn }) {
  const isUser = message.role === 'user';
  return (
    <div style={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start' }}>
      <div className="mn-card" style={{
        padding: '10px 14px',
        maxWidth: '76%',
        background: isUser
          ? 'color-mix(in oklab, var(--mn-tint) 18%, var(--mn-surface))'
          : 'var(--mn-surface)',
        border: isUser ? '0.5px solid color-mix(in oklab, var(--mn-tint) 30%, transparent)' : 'none',
        borderRadius: isUser
          ? '18px 18px 4px 18px'
          : '18px 18px 18px 4px',
      }}>
        <button
          onClick={() => speak(message.content)}
          className="mn-hanzi"
          style={{
            fontSize: 17, lineHeight: 1.4,
            background: 'transparent', textAlign: 'left',
            display: 'block', width: '100%',
          }}
        >
          {message.content}
        </button>
        {showPinyin && message.pinyin && (
          <div className="mn-mono" style={{ marginTop: 4, fontSize: 12, color: 'var(--mn-text-2)' }}>
            {message.pinyin}
          </div>
        )}
        {showEn && message.english && !isUser && (
          <div className="mn-body" style={{ marginTop: 4, fontSize: 13, color: 'var(--mn-text-2)' }}>
            {message.english}
          </div>
        )}
        {Array.isArray(message.newWords) && message.newWords.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {message.newWords.slice(0, 4).map((w, i) => (
              <span key={i} className="mn-pill" style={{
                fontSize: 10, padding: '0 7px', height: 19,
                background: 'color-mix(in oklab, var(--mn-skill-recall) 14%, transparent)',
                color: 'var(--mn-skill-recall)',
              }}>
                <span className="mn-hanzi">{w.zh}</span> {w.en}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Typing() {
  return (
    <span style={{ display: 'inline-flex', gap: 4 }}>
      {[0, 1, 2].map(i => (
        <span key={i} style={{
          width: 6, height: 6, borderRadius: '50%',
          background: 'var(--mn-text-3)',
          animation: 'mn-typing 1.2s ease-in-out infinite',
          animationDelay: `${i * 0.18}s`,
        }} />
      ))}
    </span>
  );
}
