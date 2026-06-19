import { useEffect, useRef, useState } from 'react';
import { buildVocabContext } from '../utils/teaHouseContext.js';
import { speakYun, stopSpeaking } from './audio.js';
import { loadGame } from '../utils/saveLoad.js';
import { creditChatProduction } from './data.js';
import { authHeaders } from '../firebase';
import { loadFacts, mergeFacts, removeFact, loadHistory, saveHistory, clearHistory, takePendingYunEvents } from './yunMemory.js';
import HelpTip from './HelpTip.jsx';

// Yun's in-person congratulation for a "major development" (queued in yunMemory by
// whoever detects it) — a warm message from her, not a system toast. Kept short
// and level-appropriate; spoken aloud like any other reply. Chinese stays exact
// (no interpolated numbers, so pinyin matches), with specifics in the English.
const HSK_CONGRATS = {
  1: { content: '太棒了！你学完了 HSK 一级！', pinyin: 'Tài bàng le! Nǐ xué wán le HSK yī jí!', english: "Amazing! You've mastered HSK 1! 🎉" },
  2: { content: '哇，HSK 二级也学会了！真厉害！', pinyin: 'Wā, HSK èr jí yě xué huì le! Zhēn lìhai!', english: "Wow, HSK 2 mastered too! Seriously impressive! 🎉" },
  3: { content: '你太厉害了！HSK 三级都学完了！', pinyin: 'Nǐ tài lìhai le! HSK sān jí dōu xué wán le!', english: "You're incredible — HSK 3 mastered! 🎉" },
};
const STREAK_CONGRATS = {
  content: '哇！你坚持学习这么多天了，真厉害！',
  pinyin: 'Wā! Nǐ jiānchí xuéxí zhème duō tiān le, zhēn lìhai!',
};
// Turn a queued { kind, value } event into a chat bubble, or null if unknown.
function congratsFor(event) {
  if (!event) return null;
  if (event.kind === 'hsk') return HSK_CONGRATS[event.value] || null;
  if (event.kind === 'streak') {
    return { ...STREAK_CONGRATS, english: `${event.value}-day study streak — you're so consistent! 🔥` };
  }
  return null;
}

// Tea House — chat with Yun (云).  Calls the same /api/chat endpoint the main app
// uses, persists the transcript + what she's learned about the learner per user
// (see yunMemory.js), and speaks her replies aloud via the Grok TTS endpoint.
// Falls back gracefully if the endpoint isn't deployed (e.g. local Vite).

const GREETING = {
  role: 'assistant',
  content: '你好！我是云。',
  pinyin: 'Nǐ hǎo! Wǒ shì Yún.',
  english: 'Hi! I\'m Yun.',
};

// Voice-on preference is sticky across sessions (it's a strong personal choice).
const VOICE_KEY = 'hanzi_yun_voice_on';
const readVoicePref = () => {
  try { return localStorage.getItem(VOICE_KEY) !== '0'; } catch { return true; }
};

export default function TeaHouse({ isDesktop }) {
  // Restore the prior conversation so scrolling up shows past chats (and Yun
  // picks up where she left off). Brand-new learners get just her greeting.
  const [messages, setMessages] = useState(() => {
    const saved = loadHistory();
    return saved.length ? saved : [GREETING];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPinyin, setShowPinyin] = useState(true);
  const [showEn, setShowEn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(readVoicePref);
  const [listening, setListening] = useState(false);
  const [facts, setFacts] = useState(loadFacts);
  const [showMemory, setShowMemory] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const spokenRef = useRef(null); // id of the last reply auto-spoken (avoid repeats on re-render)
  const recognitionRef = useRef(null);

  // Persist the transcript whenever it changes (capped inside yunMemory).
  useEffect(() => { saveHistory(messages); }, [messages]);

  // Scroll to bottom on new message
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, loading]);

  // Stop any audio when leaving the Tea House.
  useEffect(() => stopSpeaking, []);

  // On open, drain any queued "major development" events and let Yun celebrate
  // them in person. Each fires exactly once (the queue clears on read) and the
  // message persists into the transcript like any other turn.
  useEffect(() => {
    const events = takePendingYunEvents();
    if (!events.length) return;
    const bubbles = events
      .map(congratsFor)
      .filter(Boolean)
      .map(b => ({ role: 'assistant', ...b, newWords: [], ts: Date.now() }));
    if (!bubbles.length) return;
    setMessages(prev => [...prev, ...bubbles]);
    if (voiceOn) speakYun(bubbles[bubbles.length - 1].content);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    const userMsg = { role: 'user', content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput('');
    setLoading(true);
    setError(null);

    // Chatting is production practice — reinforce the SRS for the known words the
    // learner just used (quietly; see creditChatProduction).
    try { creditChatProduction(text); } catch { /* never block the send on this */ }

    try {
      const save = loadGame() || { srsMap: {} };
      // Feed Yun everything she's learned about this learner in past sessions so
      // she can reference it naturally ("你姐姐也喜欢猫吗？").
      const vocabContext = buildVocabContext(save.srsMap || {}, { studentFacts: loadFacts() });
      const apiMessages = next.map(m => ({ role: m.role, content: m.content }));
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: await authHeaders(),
        body: JSON.stringify({ messages: apiMessages, vocabContext }),
      });
      if (!resp.ok) throw new Error(`API ${resp.status}`);
      const data = await resp.json();
      if (data.error) throw new Error(data.error);
      // Persist any new facts she picked up this turn (deduped + capped).
      if (Array.isArray(data.learnedFacts) && data.learnedFacts.length) {
        setFacts(mergeFacts(data.learnedFacts));
      }
      const reply = {
        role: 'assistant',
        content: data.content || '',
        pinyin: data.pinyin || '',
        english: data.english || '',
        newWords: data.newWords || [],
        ts: Date.now(),
      };
      setMessages(prev => [...prev, reply]);
      // Read her reply aloud automatically (best-effort; respects the voice toggle).
      if (voiceOn && reply.content) {
        spokenRef.current = reply.ts;
        speakYun(reply.content);
      }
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

  const toggleVoice = () => {
    setVoiceOn(prev => {
      const nextOn = !prev;
      try { localStorage.setItem(VOICE_KEY, nextOn ? '1' : '0'); } catch { /* storage unavailable */ }
      if (!nextOn) stopSpeaking();
      return nextOn;
    });
  };

  // ── Mic dictation (Web Speech Recognition, zh-CN) ──────────────────────────
  // Talk to Yun instead of typing: speech is transcribed into the composer, which
  // the learner can edit before sending. Best-effort — the API is Chrome/Safari
  // only, so the button is simply hidden where it's unavailable.
  const startListening = () => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SR) return;
    stopSpeaking(); // don't let Yun talk over the learner
    const rec = new SR();
    rec.lang = 'zh-CN';
    rec.interimResults = true;
    rec.continuous = false;
    const base = input ? input + ' ' : '';
    rec.onresult = (e) => {
      let transcript = '';
      for (let i = 0; i < e.results.length; i++) transcript += e.results[i][0].transcript;
      setInput(base + transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => { setListening(false); recognitionRef.current = null; inputRef.current?.focus(); };
    recognitionRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  };
  const stopListening = () => {
    try { recognitionRef.current?.stop(); } catch { /* already stopped */ }
    setListening(false);
  };
  const toggleMic = () => (listening ? stopListening() : startListening());

  // Start a fresh conversation — clears the transcript back to Yun's greeting but
  // KEEPS her memory of the learner, so she still knows you, just begins anew.
  const newChat = () => {
    stopListening();
    stopSpeaking();
    clearHistory();
    setShowMemory(false);
    setMessages([GREETING]);
  };

  // Forget one stored fact — lets the learner correct something Yun misremembered.
  const forgetFact = (fact) => {
    const kept = removeFact(fact);
    setFacts(kept);
    if (kept.length === 0) setShowMemory(false); // nothing left to show
  };
  const micSupported = typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);

  // Tear down any live recognition when leaving the Tea House.
  useEffect(() => () => { try { recognitionRef.current?.abort(); } catch { /* ignore */ } }, []);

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
          <div style={{ display: 'flex', gap: 12, marginTop: 4, alignItems: 'center' }}>
            {facts.length > 0 && (
              <button
                onClick={() => setShowMemory(s => !s)}
                className="mn-caption"
                style={{ fontSize: 12, color: showMemory ? 'var(--mn-tint)' : 'var(--mn-text-3)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >🧠 Remembers {facts.length} about you</button>
            )}
            {messages.length > 1 && (
              <button onClick={newChat} className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-3)' }}>↺ New chat</button>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="mn-pill"
            onClick={toggleVoice}
            title={voiceOn ? 'Yun reads her replies aloud' : 'Voice off'}
            style={voiceOn
              ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' }
              : {}}
          >{voiceOn ? '🔊' : '🔇'} Voice</button>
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

      {/* Memory peek — makes Yun's per-user memory tangible, and lets the learner
          prune anything she misremembered (tap × on a fact to forget it). */}
      {showMemory && (
        <div className="mn-card" style={{
          margin: isDesktop ? '0 0 12px' : '0 16px 12px', padding: 12,
          background: 'var(--mn-surface-2)', flexShrink: 0,
        }}>
          <div className="mn-caption" style={{ fontSize: 12, marginBottom: facts.length ? 8 : 0 }}>
            What Yun remembers about you · tap × to forget
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {facts.map((f, i) => (
              <span key={i} className="mn-pill" style={{
                fontSize: 12, padding: '1px 4px 1px 9px', height: 22,
                display: 'inline-flex', alignItems: 'center', gap: 4,
                background: 'color-mix(in oklab, var(--mn-tint) 10%, transparent)',
                color: 'var(--mn-text-2)',
              }}>
                {f}
                <button
                  onClick={() => forgetFact(f)}
                  aria-label={`Forget: ${f}`}
                  style={{
                    width: 16, height: 16, borderRadius: 8, fontSize: 11, lineHeight: 1,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: 'color-mix(in oklab, var(--mn-text) 12%, transparent)',
                    color: 'var(--mn-text-3)',
                  }}
                >×</button>
              </span>
            ))}
          </div>
        </div>
      )}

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
            placeholder={listening ? 'Listening… speak in Chinese' : 'Say something to Yun…'}
            style={{ flex: 1, height: 32, fontSize: 15 }}
          />
          {micSupported && (
            <button
              onClick={toggleMic}
              aria-label={listening ? 'Stop dictation' : 'Speak to Yun'}
              title={listening ? 'Stop' : 'Speak instead of typing'}
              style={{
                height: 32, width: 32, borderRadius: 16, fontSize: 16,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: listening ? 'var(--mn-danger)' : 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
                color: listening ? '#fff' : 'var(--mn-text-2)',
                transition: 'background 120ms ease, color 120ms ease',
              }}
            >{listening ? '◼' : '🎤'}</button>
          )}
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
        <div className="mn-caption" style={{ marginTop: 6, fontSize: 12, textAlign: 'center' }}>
          {micSupported ? 'Type or tap 🎤 to speak — Yun adapts to your level' : 'Try in Chinese — Yun adapts to your level'}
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
          onClick={() => speakYun(message.content)}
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
          <div className="mn-mono" style={{ marginTop: 4, fontSize: 14, color: 'var(--mn-text-2)' }}>
            {message.pinyin}
          </div>
        )}
        {showEn && message.english && !isUser && (
          <div className="mn-body" style={{ marginTop: 4, fontSize: 14, color: 'var(--mn-text-2)' }}>
            {message.english}
          </div>
        )}
        {Array.isArray(message.newWords) && message.newWords.length > 0 && (
          <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {message.newWords.slice(0, 4).map((w, i) => (
              <span key={i} className="mn-pill" style={{
                fontSize: 12, padding: '1px 9px', height: 22,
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
