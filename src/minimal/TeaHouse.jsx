import { useEffect, useMemo, useRef, useState } from 'react';
import { buildVocabContext } from '../utils/teaHouseContext.js';
import { speakYun, stopSpeaking } from './audio.js';
import { loadGame } from '../utils/saveLoad.js';
import { creditChatProduction, isStudied } from './data.js';
import { VOCAB_BY_ID } from '../constants/vocabData.js';
import { segmentSentence } from '../utils/segment.js';
import { authHeaders, logEvent } from '../firebase';
import { loadFacts, mergeFacts, removeFact, clearFacts, loadHistory, saveHistory, clearHistory, takePendingYunEvents } from './yunMemory.js';
import TEA_HOUSE_GLOSSARY from './teaHouseGlossary.js';
import { buildHighlightKnownSet } from './teaHouseKnown.js';
import HelpTip from './HelpTip.jsx';
import { buildSessionPersona, saveYunPrefs, loadYunSoul, saveYunSoul, clearYunSoulOverride, getCanonSoul, YUN_ATTITUDES, YUN_INTERESTS, YUN_MOODS, resolveAttitude } from './yunPrefs.js';
import { normalizeCorrection } from '../../api/_ai/yunPersona.js';
import { useUiLanguage } from './useUiLanguage.js';
import {
  MIC_UNAVAILABLE_TYPE,
  speechRecognitionCtor,
  startMicSession,
} from './micSession.js';

// How long to wait for Yun before giving up and offering a retry. Without this the
// fetch can hang forever on a stalled serverless cold-start and the typing dots
// never clear (the "Yun stopped responding" bug).
const REPLY_TIMEOUT_MS = 45000;
// Most "Yun stopped responding" failures are transient — a serverless cold start
// or a brief upstream latency spike — and clear on an immediate re-try. We attempt
// thrice before surfacing an error, so those blips stay invisible to the learner.
const REPLY_MAX_ATTEMPTS = 3;
const RETRY_BACKOFF_MS = 800;

/** Map a raw chat failure to sellable copy — never dump `API 500` at the learner. */
export function friendlyTeaHouseError(raw) {
  const s = String(raw || '');
  if (/Pro feature|paywall|sign in and start/i.test(s)) {
    return {
      title: 'This chat needs Pro',
      body: 'Upgrade to keep talking with Yun — your line is saved.',
      action: 'upgrade',
    };
  }
  if (/API key|not configured|isn't available in this build/i.test(s)) {
    return {
      title: "Yun isn't available just now",
      body: "This build can't reach the chat service. Try again later.",
      action: 'retry',
    };
  }
  if (/too long/i.test(s)) {
    return {
      title: 'Yun took a little too long',
      body: "Your line is saved. Send it again when you're ready.",
      action: 'retry',
    };
  }
  if (/busy|429/i.test(s)) {
    return {
      title: 'Yun is catching her breath',
      body: 'Wait a moment, then try that line again.',
      action: 'retry',
    };
  }
  if (/empty reply|unreadable/i.test(s)) {
    return {
      title: "Yun's reply didn't come through",
      body: 'Your line is saved. Try sending it again.',
      action: 'retry',
    };
  }
  if (/^API \d+|Could not reach|Failed to fetch|NetworkError/i.test(s)) {
    return {
      title: "Couldn't reach Yun",
      body: 'Check your connection, then try again.',
      action: 'retry',
    };
  }
  return {
    title: "Yun couldn't reply just now",
    body: 'Your line is saved. Try sending it again.',
    action: 'retry',
  };
}

// One network attempt for Yun's reply. Returns the parsed payload, or throws with
// err.retryable set when the failure is the transient kind worth re-trying (our
// timeout abort, a network drop, rate-limit, or a 5xx). 4xx (except 429) won't improve.
async function fetchYunReply(history, yunPersona) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REPLY_TIMEOUT_MS);
  try {
    const save = loadGame() || { srsMap: {} };
    // Feed Yun everything she's learned about this learner in past sessions so
    // she can reference it naturally ("你姐姐也喜欢猫吗？").
    const vocabContext = buildVocabContext(save.srsMap || {}, {
      studentFacts: loadFacts(),
      yunPersona: yunPersona || undefined,
    });
    // Cap what we send (server also trims) — long chats + huge fact blobs were
    // stalling the model mid-thread.
    const apiMessages = history
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && m.content)
      .slice(-16)
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 800) }));
    const resp = await fetch('/api/chat', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ messages: apiMessages, vocabContext }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      // 401/402 are the Pro gate (not signed in / not entitled). Don't surface a
      // raw "API 402" — call out the paywall so the UI can hand off to upgrade.
      if (resp.status === 401 || resp.status === 402) {
        const err = new Error('Tea House is a Pro feature — sign in and start your free trial to chat with Yun.');
        err.paywall = true;
        err.retryable = false;
        throw err;
      }
      const err = new Error(
        resp.status === 429
          ? 'Yun is busy — wait a moment and try again'
          : `API ${resp.status}`,
      );
      // 429 and 5xx are worth re-trying; other 4xx usually aren't.
      err.retryable = resp.status === 429 || resp.status >= 500;
      throw err;
    }
    let data;
    try {
      data = await resp.json();
    } catch {
      const err = new Error('Yun’s reply was unreadable');
      err.retryable = true;
      throw err;
    }
    if (data.error) {
      const err = new Error(data.error);
      // Auth/billing usually won't recover by hammering; network-ish 5xx already
      // handled above. Keep retryable for generic upstream flakiness.
      err.retryable = !/auth|billing|API key|not configured/i.test(String(data.error));
      throw err;
    }
    // Coerce content (server normally sends a string; harden against arrays).
    let content = data.content;
    if (Array.isArray(content)) content = content.map((p) => (typeof p === 'string' ? p : p?.text || '')).join('');
    else if (content != null && typeof content !== 'string') content = String(content);
    content = (content || '').trim();
    data = { ...data, content };
    // Empty Chinese after model/sanitize = failed turn (retry). Broad CJK range.
    if (!content || ![...content].some((ch) => /[\u3400-\u9fff\uf900-\ufaff]/.test(ch))) {
      const err = new Error('Yun sent an empty reply');
      err.retryable = true;
      throw err;
    }
    return data;
  } catch (e) {
    // AbortError (our timeout) and fetch's network TypeError are transient.
    if (e.name === 'AbortError' || e.name === 'TypeError') e.retryable = true;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Gloss dictionary over all HSK vocab (hanzi → {py, en}), built once. Mirrors
// Sentence Bloom so the Tea House tags new words the same deterministic way, plus
// a supplementary conversational glossary (see teaHouseGlossary.js) for common
// words Yun uses that aren't in the HSK dataset — so e.g. 聊天 segments + glosses
// as one word instead of splitting into 聊 + 天.
let GLOSS_DICT = null;
function glossDict() {
  if (GLOSS_DICT) return GLOSS_DICT;
  const m = new Map();
  for (const id in VOCAB_BY_ID) {
    const v = VOCAB_BY_ID[id];
    if (v?.hanzi && !m.has(v.hanzi)) m.set(v.hanzi, { py: v.pinyin, en: v.english });
  }
  // HSK entries win on any overlap; the glossary only fills genuine gaps.
  for (const hanzi in TEA_HOUSE_GLOSSARY) {
    if (!m.has(hanzi)) m.set(hanzi, TEA_HOUSE_GLOSSARY[hanzi]);
  }
  GLOSS_DICT = m;
  return m;
}

// Segment one of Yun's replies into typed, tappable tokens. status:'new' (yellow)
// = meanings the learner may not know yet. knownSet merges SRS meanings + Characters
// map (learning/learned glyphs). Multi-char compounds stay new until that meaning
// is known. Model newWords still enrich glosses outside HSK 1–3.
function segmentReply(content, knownSet, modelNewWords) {
  if (!content) return [];
  return segmentSentence(content, { dict: glossDict(), known: knownSet, newWords: modelNewWords });
}

// A correction is worth showing only if it carries an actual improved Chinese
// phrasing. Drop anything malformed/empty so a learner's bubble never sprouts an
// empty "better way" affordance. Accepts zh|corrected (server + model aliases).
function sanitizeCorrection(c) {
  return normalizeCorrection(c);
}

// Inline word colour: unfamiliar *meanings* pop in the recall accent; known
// meanings + Characters-map glyphs stay normal ink. Soft wash when tapped.
function tokenStyle(status, picked) {
  const color = status === 'new' ? 'var(--mn-skill-recall)'
    : status === 'known' || status === 'seed' ? 'var(--mn-text)'
    : 'var(--mn-text-2)';
  return {
    color,
    cursor: 'pointer',
    borderRadius: 5,
    padding: '0 1px',
    background: picked ? 'color-mix(in oklab, var(--mn-tint) 18%, transparent)' : 'transparent',
    transition: 'background 140ms ease',
    fontWeight: status === 'new' ? 500 : 400,
  };
}

// Yun's in-person congratulation for a "major development" (queued in yunMemory by
// whoever detects it) — a warm message from her, not a system toast. Kept short
// and level-appropriate; spoken aloud like any other reply. Chinese stays exact
// (no interpolated numbers, so pinyin matches), with specifics in the English.
const HSK_CONGRATS = {
  1: { content: '你的 HSK 一级基础很扎实。可以开始 HSK 二级了！', pinyin: 'Nǐ de HSK yī jí jīchǔ hěn zhāshi. Kěyǐ kāishǐ HSK èr jí le!', english: "Your HSK 1 foundation is strong. You're ready for HSK 2!" },
  2: { content: '你的 HSK 二级基础很扎实。可以开始 HSK 三级了！', pinyin: 'Nǐ de HSK èr jí jīchǔ hěn zhāshi. Kěyǐ kāishǐ HSK sān jí le!', english: "Your HSK 2 foundation is strong. You're ready for HSK 3!" },
  3: { content: 'HSK 三级已经学会了九成。把剩下的意思学扎实，就圆满了！', pinyin: 'HSK sān jí yǐjīng xuéhuì le jiǔ chéng. Bǎ shèngxià de yìsi xué zhāshi, jiù yuánmǎn le!', english: 'HSK 3 is 90% learned. Make the remaining meanings solid for full completion.' },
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
  // Starter replies so a first-time learner has something to tap right away.
  suggestions: [
    { zh: '你好！', py: 'Nǐ hǎo!', en: 'Hello!' },
    { zh: '我很好，你呢？', py: 'Wǒ hěn hǎo, nǐ ne?', en: "I'm good, you?" },
    { zh: '你叫什么名字？', py: 'Nǐ jiào shénme míngzi?', en: "What's your name?" },
  ],
};

// Display toggles are sticky across Tea House visits (Voice already was;
// Pinyin / English match that so learners don't re-hide glosses every open).
const VOICE_KEY = 'hanzi_yun_voice_on';
const PINYIN_KEY = 'hanzi_yun_pinyin_on';
const ENGLISH_KEY = 'hanzi_yun_english_on';
const readBoolPref = (key, defaultOn = true) => {
  try {
    const v = localStorage.getItem(key);
    if (v == null) return defaultOn;
    return v !== '0';
  } catch {
    return defaultOn;
  }
};
const writeBoolPref = (key, on) => {
  try { localStorage.setItem(key, on ? '1' : '0'); } catch { /* storage unavailable */ }
};

// One-time coachmark: tapping individual words to hear + gloss them is the most
// powerful learning gesture here, but it isn't obvious. Show a hint once, then
// never again after the learner taps their first word (or dismisses it).
const TAP_HINT_KEY = 'hanzi_yun_tap_hint_seen';
const readTapHintSeen = () => {
  try { return localStorage.getItem(TAP_HINT_KEY) === '1'; } catch { return true; }
};

export default function TeaHouse({ isDesktop, onUpgrade }) {
  const { t } = useUiLanguage();
  // Restore the prior conversation so scrolling up shows past chats (and Yun
  // picks up where she left off). Brand-new learners get just her greeting.
  const [messages, setMessages] = useState(() => {
    const saved = loadHistory();
    return saved.length ? saved : [GREETING];
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [showPinyin, setShowPinyin] = useState(() => readBoolPref(PINYIN_KEY, true));
  const [showEn, setShowEn] = useState(() => readBoolPref(ENGLISH_KEY, true));
  const [voiceOn, setVoiceOn] = useState(() => readBoolPref(VOICE_KEY, true));
  const [listening, setListening] = useState(false);
  const [micMessage, setMicMessage] = useState(() => (
    speechRecognitionCtor() ? '' : MIC_UNAVAILABLE_TYPE
  ));
  const [facts, setFacts] = useState(loadFacts);
  const [showMemory, setShowMemory] = useState(false);
  const [showWords, setShowWords] = useState(false);
  const [tapHintSeen, setTapHintSeen] = useState(readTapHintSeen);
  // Mood + day crumb freeze for this visit; attitude/interests stay live so the
  // Vibe panel can change how she talks without remounting.
  const [persona, setPersona] = useState(() => buildSessionPersona());
  const [showVibe, setShowVibe] = useState(false);
  const [showSoul, setShowSoul] = useState(false);
  const [soulDraft, setSoulDraft] = useState(() => loadYunSoul().text);
  const [soulDirty, setSoulDirty] = useState(false);
  const [soulSavedFlash, setSoulSavedFlash] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const spokenRef = useRef(null); // id of the last reply auto-spoken (avoid repeats on re-render)
  const recognitionRef = useRef(null);
  const micBaseRef = useRef('');
  // True while this instance is mounted. requestReply's fetch + retry chain can
  // resolve after the learner leaves the Tea House; once we're unmounted we must
  // not setState (React warning), append a stray reply, or speak over another tab.
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  // Meanings met in SRS + Characters map (learning/learned). Drives yellow highlight.
  const knownSet = useMemo(() => {
    const srsMap = loadGame()?.srsMap || {};
    return buildHighlightKnownSet(srsMap);
    // Recompute as the conversation grows so mid-session study drops the tint;
    // loadGame() / char ledger read fresh each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages.length]);

  // Every new word Yun has used across this whole conversation, deduped in order
  // of first appearance — a running "vocabulary you're picking up just by talking"
  // haul. Reuses the same deterministic segmenter as the inline highlighting, so
  // the list and the tinting always agree.
  const newWordsMet = useMemo(() => {
    const seen = new Map();
    for (const m of messages) {
      if (m.role !== 'assistant' || !m.content) continue;
      for (const t of segmentReply(m.content, knownSet, m.newWords)) {
        if (t.kind === 'word' && t.status === 'new' && !seen.has(t.text)) {
          seen.set(t.text, { zh: t.text, py: t.gloss?.py || '', en: t.gloss?.en || '' });
        }
      }
    }
    return [...seen.values()];
  }, [messages, knownSet]);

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

  // In-flight guard: ignore concurrent requestReply (rapid Enter / double-tap).
  const inFlightRef = useRef(false);

  // Fetch Yun's reply for a conversation that already ends in the learner's turn,
  // append it, and speak it. Shared by send() and retry() so a timed-out turn can
  // be re-tried without re-appending the user's message.
  const requestReply = async (history) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    // Hard safety: never leave typing dots up forever even if something swallows the catch.
    const safety = setTimeout(() => {
      if (!mountedRef.current) return;
      if (inFlightRef.current) {
        inFlightRef.current = false;
        setLoading(false);
        setError('Yun took too long to reply');
      }
    }, REPLY_TIMEOUT_MS * REPLY_MAX_ATTEMPTS + RETRY_BACKOFF_MS * REPLY_MAX_ATTEMPTS + 2000);
    try {
      // Attempt up to REPLY_MAX_ATTEMPTS, transparently re-trying transient faults
      // (timeout / network drop / 5xx / empty body) so a cold-start blip doesn't look
      // like Yun "stopped responding".
      let data = null, lastErr = null;
      for (let attempt = 1; attempt <= REPLY_MAX_ATTEMPTS; attempt += 1) {
        try { data = await fetchYunReply(history, persona); lastErr = null; break; }
        catch (e) {
          lastErr = e;
          if (attempt < REPLY_MAX_ATTEMPTS && e.retryable) {
            await new Promise(r => setTimeout(r, RETRY_BACKOFF_MS * attempt));
            if (!mountedRef.current) return; // left the Tea House mid-backoff — bail
            continue;
          }
          break;
        }
      }
      // Bailed out after leaving the Tea House: don't touch state or speak. (The
      // learner's turn is already persisted; a fresh mount can retry cleanly.)
      if (!mountedRef.current) return;
      if (lastErr || !data) {
        if (lastErr?.paywall) {
          setError(lastErr.message);
          onUpgrade?.();
          return;
        }
        const msg = lastErr?.name === 'AbortError' ? 'Yun took too long to reply' : (lastErr?.message || 'Could not reach Yun');
        setError(msg);
        return; // keep the learner's message visible so they can retry
      }
      // Persist any new facts she picked up this turn (deduped + capped).
      if (Array.isArray(data.learnedFacts) && data.learnedFacts.length) {
        setFacts(mergeFacts(data.learnedFacts));
      }
      const content = (data.content || '').trim();
      const reply = {
        role: 'assistant',
        content,
        pinyin: data.pinyin || '',
        english: data.english || '',
        newWords: data.newWords || [],
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
        ts: Date.now(),
      };
      logEvent('teahouse_turn', { newWords: (data.newWords || []).length });
      // A gentle correction of the learner's last message, if Yun flagged one.
      // She also recasts the right form into her reply (per the prompt), so this
      // is purely on-demand: it rides on the learner's own bubble and only shows
      // when they tap to see it.
      const correction = sanitizeCorrection(data.correction);
      setMessages(prev => {
        const next = [...prev];
        if (correction) {
          // Attach to the most recent learner turn (the one Yun just answered).
          for (let i = next.length - 1; i >= 0; i -= 1) {
            if (next[i].role === 'user') { next[i] = { ...next[i], correction }; break; }
          }
        }
        next.push(reply);
        return next;
      });
      // Read her reply aloud automatically (best-effort; respects the voice toggle).
      if (voiceOn && reply.content) {
        spokenRef.current = reply.ts;
        speakYun(reply.content);
      }
    } finally {
      clearTimeout(safety);
      inFlightRef.current = false;
      if (mountedRef.current) {
        setLoading(false);
        inputRef.current?.focus();
      }
    }
  };

  // Mark the tap-to-learn coachmark as seen — fired once the learner taps any word
  // (so the hint vanishes the moment they discover the gesture) or dismisses it.
  const dismissTapHint = () => {
    if (tapHintSeen) return;
    setTapHintSeen(true);
    try { localStorage.setItem(TAP_HINT_KEY, '1'); } catch { /* storage unavailable */ }
  };

  // Append a learner turn and ask Yun for a reply. Shared by the composer and the
  // tappable suggested replies.
  const submitText = async (raw) => {
    const text = (raw || '').trim();
    if (!text || loading) return;
    const next = [...messages, { role: 'user', content: text }];
    setMessages(next);
    setInput('');

    // Chatting is production practice — reinforce the SRS for the known words the
    // learner just used (quietly; see creditChatProduction).
    try { creditChatProduction(text); } catch { /* never block the send on this */ }

    await requestReply(next);
  };

  const send = () => submitText(input);

  // Re-ask for a reply after a failure/timeout. The transcript already ends in the
  // learner's turn, so we just re-run the request against the existing messages.
  const retry = () => {
    if (loading) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'user') return;
    requestReply(messages);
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
      writeBoolPref(VOICE_KEY, nextOn);
      if (!nextOn) stopSpeaking();
      return nextOn;
    });
  };
  const togglePinyin = () => {
    setShowPinyin(prev => {
      const next = !prev;
      writeBoolPref(PINYIN_KEY, next);
      return next;
    });
  };
  const toggleEnglish = () => {
    setShowEn(prev => {
      const next = !prev;
      writeBoolPref(ENGLISH_KEY, next);
      return next;
    });
  };

  // ── Mic dictation (Web Speech Recognition, zh-CN) ──────────────────────────
  // Talk to Yun instead of typing: speech is transcribed into the composer, which
  // the learner can edit before sending. Same session as the pronunciation card
  // (tap to stop, restart until speech, a real error shows a message). Firefox
  // has no API — the caption says so and the learner types. No paid STT.
  const startListening = () => {
    if (!speechRecognitionCtor()) {
      setMicMessage(MIC_UNAVAILABLE_TYPE);
      setListening(false);
      return;
    }
    stopSpeaking(); // don't let Yun talk over the learner
    micBaseRef.current = input ? `${input} ` : '';
    setMicMessage('');
    recognitionRef.current?.stop();
    recognitionRef.current = startMicSession({
      unavailableMessage: MIC_UNAVAILABLE_TYPE,
      onListening: (on) => setListening(on),
      onTranscript: ({ text }) => setInput(micBaseRef.current + text),
      onMessage: (msg) => setMicMessage(msg),
      onEnd: ({ reason }) => {
        if (reason === 'speech' || reason === 'user') inputRef.current?.focus();
      },
    });
  };
  const stopListening = () => {
    recognitionRef.current?.stop();
    recognitionRef.current = null;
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
  // Wipe everything Yun remembers about the learner — a clean-slate / privacy
  // control (she keeps chatting, just without any stored facts).
  const clearAllMemory = () => {
    clearFacts();
    setFacts([]);
    setShowMemory(false);
  };

  const setAttitude = (id) => {
    const next = saveYunPrefs({ attitude: id, interests: persona.interests });
    setPersona((p) => ({ ...p, attitude: next.attitude, interests: next.interests }));
  };
  const toggleInterest = (id) => {
    const on = persona.interests.includes(id);
    const interests = on
      ? persona.interests.filter((x) => x !== id)
      : [...persona.interests, id];
    const next = saveYunPrefs({ attitude: persona.attitude, interests });
    setPersona((p) => ({ ...p, attitude: next.attitude, interests: next.interests }));
  };

  const openSoulEditor = () => {
    const cur = loadYunSoul();
    setSoulDraft(cur.text);
    setSoulDirty(false);
    setShowSoul(true);
    setShowVibe(false);
    setShowMemory(false);
    setShowWords(false);
  };
  const applySoulDraft = () => {
    const next = saveYunSoul(soulDraft);
    setSoulDraft(next.text);
    setSoulDirty(false);
    setPersona((p) => {
      const out = { ...p };
      if (next.isOverride) out.soul = next.text;
      else delete out.soul;
      return out;
    });
    setSoulSavedFlash(true);
    setTimeout(() => setSoulSavedFlash(false), 1600);
  };
  const resetSoulToCanon = () => {
    const next = clearYunSoulOverride();
    setSoulDraft(next.text);
    setSoulDirty(false);
    setPersona((p) => {
      const out = { ...p };
      delete out.soul;
      return out;
    });
  };

  const attitude = resolveAttitude(persona.attitude);
  const micSupported = !!speechRecognitionCtor();

  // Tear down any live recognition when leaving the Tea House.
  useEffect(() => () => { recognitionRef.current?.stop(); }, []);

  const soulEditor = showSoul ? (
    <div
      className="mn-card"
      style={{
        flex: isDesktop ? '0 0 340px' : undefined,
        width: isDesktop ? 340 : undefined,
        margin: isDesktop ? 0 : '0 16px 12px',
        padding: 12,
        background: 'var(--mn-surface-2)',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        maxHeight: isDesktop ? '100%' : 320,
        flexShrink: 0,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Soul.md</div>
          <div className="mn-caption" style={{ fontSize: 11, marginTop: 2 }}>
            {persona.soul ? 'Custom (device)' : 'Canon'} · next reply
          </div>
        </div>
        <button
          type="button"
          className="mn-pill"
          onClick={() => setShowSoul(false)}
          style={{ fontSize: 12, height: 22, padding: '0 9px' }}
        >{t('Close')}</button>
      </div>
      <textarea
        value={soulDraft}
        onChange={(e) => { setSoulDraft(e.target.value); setSoulDirty(true); }}
        spellCheck={false}
        aria-label="Edit Yun soul"
        style={{
          flex: 1,
          minHeight: isDesktop ? 200 : 140,
          width: '100%',
          resize: 'vertical',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          fontSize: 12,
          lineHeight: 1.45,
          padding: 10,
          borderRadius: 10,
          border: '0.5px solid var(--mn-line)',
          background: 'var(--mn-bg)',
          color: 'var(--mn-text)',
        }}
      />
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          className="mn-pill mn-pressable"
          onClick={applySoulDraft}
          style={{
            background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)',
            color: 'var(--mn-tint)',
            fontWeight: 600,
          }}
        >{soulSavedFlash ? 'Saved' : 'Save for chat'}</button>
        <button
          type="button"
          className="mn-pill"
          onClick={resetSoulToCanon}
          style={{ fontSize: 12 }}
        >{t('Reset to canon')}</button>
      </div>
      <div className="mn-caption" style={{ marginTop: 8, fontSize: 11, lineHeight: 1.4 }}>
        Edits stay on this device and ride with each chat request. Repo file: api/_ai/yunSoul.md
      </div>
    </div>
  ) : null;

  return (
    <div style={{
      display: 'flex',
      flexDirection: isDesktop && showSoul ? 'row' : 'column',
      flex: '1 1 auto',
      minHeight: 0,
      height: '100%',
      width: '100%',
      maxWidth: isDesktop ? (showSoul ? 1040 : 680) : undefined,
      margin: isDesktop ? '0 auto' : undefined,
      gap: isDesktop && showSoul ? 16 : 0,
      overflow: 'hidden',
    }}>
    <div className="mn-enter mn-teahouse" data-tour="teahouse-panel" style={{
      display: 'flex', flexDirection: 'column',
      // Fill the fixed `.mn-scroll.is-teahouse` frame — never grow past it
      // (that would re-enable outer page scroll). Only `.mn-teahouse-thread` scrolls.
      flex: '1 1 auto',
      minHeight: 0,
      height: '100%',
      overflow: 'hidden',
      width: '100%',
      minWidth: 0,
    }}>
      {/* Header — mobile keeps one tight row so the thread owns the viewport */}
      <div style={{
        padding: isDesktop ? '4px 0 12px' : '8px 16px 6px',
        display: 'flex', justifyContent: 'space-between',
        alignItems: isDesktop ? 'flex-end' : 'center',
        flexShrink: 0,
        gap: 8,
      }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          {isDesktop && (
            <div className="mn-caption" style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              Tea House
              <HelpTip title="Chat with Yun">
                Yun chats in Chinese using words near your level. Yellow marks meanings you may not know yet — senses you haven&apos;t drilled, not every unfamiliar glyph. Characters you&apos;ve trained on the Characters map won&apos;t light up alone; a multi-character word still will until that whole sense is known. Tap any word to hear it and see a gloss.
              </HelpTip>
            </div>
          )}
          <div className="mn-display" style={{
            fontSize: isDesktop ? undefined : 22, lineHeight: 1.15,
            display: 'inline-flex', alignItems: 'center', gap: 6,
          }}>
            Yun · 云
            {!isDesktop && (
              <HelpTip title="Chat with Yun" size={14}>
                Yun chats in Chinese near your level. Yellow = meanings you may not know yet. Tap any word to hear it.
              </HelpTip>
            )}
          </div>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap',
            marginTop: 4,
          }}>
            {isDesktop && YUN_MOODS[persona?.mood] && (
              <span className="mn-caption" style={{ fontSize: 12 }}>
                Feeling {YUN_MOODS[persona.mood].label.toLowerCase()}
              </span>
            )}
            <button
              type="button"
              onClick={() => { setShowVibe((v) => !v); setShowSoul(false); setShowMemory(false); setShowWords(false); }}
              className="mn-pill"
              aria-expanded={showVibe}
              title={attitude.hint}
              style={{
                fontSize: 12, height: 22, padding: '0 9px',
                background: showVibe
                  ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                  : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
                color: showVibe ? 'var(--mn-tint)' : 'var(--mn-text-2)',
              }}
            >
              {attitude.label}{showVibe ? ' ·' : ' ▾'}
            </button>
            {isDesktop && (
              <button
                type="button"
                onClick={() => (showSoul ? setShowSoul(false) : openSoulEditor())}
                className="mn-pill"
                aria-expanded={showSoul}
                title="Edit Yun's soul.md"
                style={{
                  fontSize: 12, height: 22, padding: '0 9px',
                  background: showSoul
                    ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                    : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
                  color: showSoul ? 'var(--mn-tint)' : 'var(--mn-text-2)',
                }}
              >
                Soul{persona.soul ? ' ·' : ''}
              </button>
            )}
            {!isDesktop && (
              <button
                type="button"
                onClick={() => (showSoul ? setShowSoul(false) : openSoulEditor())}
                className="mn-pill"
                aria-expanded={showSoul}
                title={t('Soul')}
                style={{
                  fontSize: 12, height: 22, padding: '0 8px',
                  background: showSoul
                    ? 'color-mix(in oklab, var(--mn-tint) 16%, transparent)'
                    : 'color-mix(in oklab, var(--mn-text) 8%, transparent)',
                  color: showSoul ? 'var(--mn-tint)' : 'var(--mn-text-2)',
                }}
              >
                {t('Soul')}
              </button>
            )}
            {isDesktop && newWordsMet.length > 0 && (
              <button
                onClick={() => { setShowWords(s => !s); setShowMemory(false); setShowVibe(false); }}
                className="mn-caption"
                style={{ fontSize: 12, color: showWords ? 'var(--mn-tint)' : 'var(--mn-text-2)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >✨ {newWordsMet.length} new</button>
            )}
            {isDesktop && facts.length > 0 && (
              <button
                onClick={() => { setShowMemory(s => !s); setShowWords(false); setShowVibe(false); }}
                className="mn-caption"
                style={{ fontSize: 12, color: showMemory ? 'var(--mn-tint)' : 'var(--mn-text-2)', display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >🧠 {facts.length}</button>
            )}
            {messages.length > 1 && (
              <button onClick={newChat} className="mn-caption" style={{ fontSize: 12, color: 'var(--mn-text-2)' }}>↺ New</button>
            )}
          </div>
        </div>
        <div style={{
          display: 'flex', gap: 4, flexShrink: 0,
          flexWrap: isDesktop ? 'nowrap' : 'nowrap',
        }}>
          <button
            className="mn-pill"
            onClick={toggleVoice}
            title={voiceOn ? 'Yun reads her replies aloud' : 'Voice off'}
            style={{
              fontSize: 12, height: 28, padding: isDesktop ? undefined : '0 8px',
              ...(voiceOn
                ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' }
                : {}),
            }}
          >{voiceOn ? '🔊' : '🔇'}{isDesktop ? ' Voice' : ''}</button>
          <button
            className="mn-pill"
            onClick={togglePinyin}
            style={{
              fontSize: 12, height: 28, padding: isDesktop ? undefined : '0 8px',
              ...(showPinyin
                ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' }
                : {}),
            }}
          >{isDesktop ? 'Pinyin' : '拼'}</button>
          <button
            className="mn-pill"
            onClick={toggleEnglish}
            style={{
              fontSize: 12, height: 28, padding: isDesktop ? undefined : '0 8px',
              ...(showEn
                ? { background: 'color-mix(in oklab, var(--mn-tint) 14%, transparent)', color: 'var(--mn-tint)' }
                : {}),
            }}
          >{isDesktop ? 'English' : 'EN'}</button>
        </div>
      </div>

      {/* Vibe — attitude + interests live here (not buried in Settings). Mood
          stays session-flavored above; these knobs change how she talks next turn. */}
      {showVibe && (
        <div className="mn-card" style={{
          margin: isDesktop ? '0 0 12px' : '0 16px 12px', padding: 12,
          background: 'var(--mn-surface-2)', flexShrink: 0,
          maxHeight: isDesktop ? 220 : 200, overflowY: 'auto',
        }}>
          <div className="mn-caption" style={{ fontSize: 12, marginBottom: 8 }}>
            {t('How she talks · applies to the next reply')}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {YUN_ATTITUDES.map((a) => {
              const on = persona.attitude === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  className="mn-pill"
                  title={a.hint}
                  aria-pressed={on}
                  onClick={() => setAttitude(a.id)}
                  style={on
                    ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
                    : { background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)' }}
                >{a.label}</button>
              );
            })}
          </div>
          <div className="mn-caption" style={{ fontSize: 12, marginBottom: 8 }}>
            {t('Topics she can lean on')}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {YUN_INTERESTS.map((interest) => {
              const on = persona.interests.includes(interest.id);
              return (
                <button
                  key={interest.id}
                  type="button"
                  className="mn-pill"
                  aria-pressed={on}
                  onClick={() => toggleInterest(interest.id)}
                  style={on
                    ? { background: 'color-mix(in oklab, var(--mn-tint) 16%, transparent)', color: 'var(--mn-tint)' }
                    : { background: 'color-mix(in oklab, var(--mn-text) 8%, transparent)' }}
                >{interest.label}</button>
              );
            })}
          </div>
          <div className="mn-caption" style={{ marginTop: 8, fontSize: 12 }}>
            {attitude.hint}
          </div>
        </div>
      )}

      {!isDesktop && soulEditor}

      {/* Memory peek — makes Yun's per-user memory tangible, and lets the learner
          prune anything she misremembered (tap × on a fact to forget it). */}
      {showMemory && (
        <div className="mn-card" style={{
          margin: isDesktop ? '0 0 12px' : '0 16px 12px', padding: 12,
          background: 'var(--mn-surface-2)', flexShrink: 0,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, marginBottom: facts.length ? 8 : 0 }}>
            <span className="mn-caption" style={{ fontSize: 12 }}>
              What Yun remembers about you · tap × to forget
            </span>
            {facts.length > 0 && (
              <button
                onClick={clearAllMemory}
                className="mn-caption"
                style={{ fontSize: 12, color: 'var(--mn-danger)', flexShrink: 0 }}
              >{t('Clear all')}</button>
            )}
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
                    width: 18, height: 18, borderRadius: 9, fontSize: 13, lineHeight: 1,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                    background: 'color-mix(in oklab, var(--mn-text) 12%, transparent)',
                    color: 'var(--mn-text-2)',
                  }}
                >×</button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* New-words haul — every word Yun has introduced this conversation, as a
          running review list. Tap any to hear it; meanings shown inline. Makes the
          vocabulary you're absorbing just by chatting feel tangible. */}
      {showWords && newWordsMet.length > 0 && (
        <div className="mn-card" style={{
          margin: isDesktop ? '0 0 12px' : '0 16px 12px', padding: 12,
          background: 'var(--mn-surface-2)', flexShrink: 0, maxHeight: 180, overflowY: 'auto',
        }}>
          <div className="mn-caption" style={{ fontSize: 12, marginBottom: 8 }}>
            {t('New words from this chat · tap to hear')}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {newWordsMet.map((w, i) => (
              <button
                key={i}
                onClick={() => speakYun(w.zh)}
                title={[w.py, w.en].filter(Boolean).join(' · ') || 'Hear it'}
                className="mn-pill"
                style={{
                  fontSize: 12, padding: '2px 9px', height: 'auto',
                  display: 'inline-flex', alignItems: 'baseline', gap: 5,
                  background: 'color-mix(in oklab, var(--mn-skill-recall) 13%, transparent)',
                  color: 'var(--mn-skill-recall)',
                }}
              >
                <span className="mn-hanzi" style={{ fontSize: 17 }}>{w.zh}</span>
                {w.en && <span style={{ color: 'var(--mn-text-2)', fontSize: 13 }}>{w.en}</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* One-time tap-to-learn coachmark — teaches the most valuable gesture
          (tap a word → hear it + see its meaning). Vanishes the moment the learner
          taps any word, or when they dismiss it; never shown again. */}
      {!tapHintSeen && messages.some(m => m.role === 'assistant' && m.content) && (
        <div style={{
          flexShrink: 0,
          margin: isDesktop ? '0 0 10px' : '0 16px 10px',
          padding: '8px 12px', borderRadius: 12,
          display: 'flex', alignItems: 'center', gap: 8,
          background: 'color-mix(in oklab, var(--mn-tint) 10%, transparent)',
          color: 'var(--mn-text-2)', fontSize: 13,
        }}>
          <span style={{ flex: 1 }}>💡 Tap any word in Yun's replies to hear it and see what it means.</span>
          <button
            onClick={dismissTapHint}
            aria-label="Dismiss hint"
            style={{
              width: 20, height: 20, borderRadius: 10, fontSize: 13, lineHeight: 1, flexShrink: 0,
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              background: 'color-mix(in oklab, var(--mn-text) 12%, transparent)', color: 'var(--mn-text-2)',
            }}
          >×</button>
        </div>
      )}

      {/* Messages — the only vertical scroller in this viewport */}
      <div ref={listRef} className="mn-teahouse-thread" style={{
        flex: '1 1 auto',
        minHeight: 0,
        overflowX: 'hidden',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        overscrollBehavior: 'contain',
        padding: isDesktop ? '0 4px 16px' : '0 16px 16px',
        display: 'flex', flexDirection: 'column', gap: 10,
      }}>
        {messages.map((m, i) => (
          <Bubble
            key={i}
            message={m}
            showPinyin={showPinyin}
            showEn={showEn}
            knownSet={knownSet}
            onWordTapped={dismissTapHint}
          />
        ))}
        {loading && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div className="mn-card" style={{ padding: '10px 14px', background: 'var(--mn-surface-2)' }}>
              <Typing />
            </div>
          </div>
        )}
        {error && (() => {
          const view = friendlyTeaHouseError(error);
          const canRetry = messages[messages.length - 1]?.role === 'user';
          const upgrade = view.action === 'upgrade' && typeof onUpgrade === 'function';
          return (
            <div
              data-testid="teahouse-error"
              style={{
                padding: '14px 16px', borderRadius: 12,
                background: 'color-mix(in oklab, var(--mn-danger) 10%, var(--mn-surface-2))',
                color: 'var(--mn-text)',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 650 }}>{view.title}</div>
              <div className="mn-caption" style={{ lineHeight: 1.45, color: 'var(--mn-text-2)' }}>
                {view.body}
              </div>
              {upgrade ? (
                <button
                  type="button"
                  className="mn-cta"
                  data-testid="teahouse-upgrade"
                  onClick={onUpgrade}
                  style={{ height: 40, fontSize: 14, minWidth: 160 }}
                >
                  Upgrade to Pro
                </button>
              ) : canRetry ? (
                <button
                  type="button"
                  className="mn-cta"
                  data-testid="teahouse-retry"
                  onClick={retry}
                  disabled={loading}
                  style={{ height: 40, fontSize: 14, minWidth: 160 }}
                >
                  Try again
                </button>
              ) : null}
            </div>
          );
        })()}
      </div>

      {/* Suggested replies — tappable things the learner could say back, so they're
          never stuck at a blank box. Only the latest Yun turn's; tapping sends it.
          The single biggest lever for keeping a beginner talking. */}
      {(() => {
        const last = messages[messages.length - 1];
        const suggestions = !loading && !error && last?.role === 'assistant' && Array.isArray(last.suggestions)
          ? last.suggestions : [];
        if (!suggestions.length) return null;
        return (
          <div style={{
            flexShrink: 0,
            padding: isDesktop ? '0 0 4px' : '0 16px 4px',
            display: 'flex', gap: 6, flexWrap: 'wrap',
          }}>
            {suggestions.map((s, i) => (
              <button
                key={i}
                onClick={() => submitText(s.zh)}
                title={[s.py, s.en].filter(Boolean).join(' · ')}
                className="mn-pill"
                style={{
                  display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start',
                  gap: 0, padding: '4px 12px', height: 'auto', textAlign: 'left',
                  background: 'color-mix(in oklab, var(--mn-tint) 12%, transparent)',
                  color: 'var(--mn-tint)', borderRadius: 14,
                }}
              >
                <span className="mn-hanzi" style={{ fontSize: 18, lineHeight: 1.3 }}>{s.zh}</span>
                {s.en && <span style={{ fontSize: 13, color: 'color-mix(in oklab, var(--mn-tint) 75%, var(--mn-text-2))', lineHeight: 1.3 }}>{s.en}</span>}
              </button>
            ))}
          </div>
        );
      })()}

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
            placeholder={listening ? t('Listening… tap to stop') : t('Say something to Yun…')}
            style={{ flex: 1, height: 36, fontSize: 16 }}
          />
          {micSupported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label={listening ? t('Listening… tap to stop') : t('Speak to Yun')}
              title={listening ? t('Listening… tap to stop') : t('Speak instead of typing')}
              style={{
                height: 36, width: 36, borderRadius: 18, fontSize: 17,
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
              height: 36, padding: '0 16px', borderRadius: 16,
              background: input.trim() && !loading ? 'var(--mn-tint)' : 'color-mix(in oklab, var(--mn-text) 10%, transparent)',
              color: input.trim() && !loading ? '#fff' : 'var(--mn-text-2)',
              fontSize: 16, fontWeight: 600,
              transition: 'background 120ms ease, color 120ms ease',
            }}
          >{t('Send')}</button>
        </div>
        <div className="mn-caption" role={micMessage ? 'status' : undefined} style={{ marginTop: 6, fontSize: 12, textAlign: 'center' }}>
          {micMessage
            ? t(micMessage)
            : (micSupported ? t('Type or tap 🎤 to speak — Yun adapts to your level') : t('Try in Chinese — Yun adapts to your level'))}
        </div>
      </div>
    </div>
    {isDesktop && soulEditor}
    </div>
  );
}

function Bubble({ message, showPinyin, showEn, knownSet, onWordTapped }) {
  const { t } = useUiLanguage();
  const isUser = message.role === 'user';
  // Tapped word (token.start) → inline gloss. Local per-bubble so each message
  // shows at most one open gloss.
  const [picked, setPicked] = useState(null);
  // Whether this learner bubble's "better way" correction is expanded.
  const [showFix, setShowFix] = useState(false);
  const fix = isUser ? message.correction : null;
  // Yellow = unfamiliar meanings (SRS + Characters map). User turns stay plain.
  const tokens = useMemo(
    () => (isUser ? [] : segmentReply(message.content, knownSet, message.newWords)),
    [isUser, message.content, message.newWords, knownSet],
  );
  const pickedTok = picked != null ? tokens.find(t => t.start === picked && t.kind === 'word') : null;
  // Tap a word: hear just that word and toggle its gloss.
  const onWordTap = (t) => {
    speakYun(t.text);
    setPicked(p => (p === t.start ? null : t.start));
    onWordTapped?.(); // retire the one-time tap coachmark
  };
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
        {isUser ? (
          <div className="mn-hanzi" style={{ fontSize: 22, lineHeight: 1.5 }}>
            {message.content}
          </div>
        ) : null}
        {/* "Better way" — Yun's correction of this learner turn, shown on demand so
            it teaches without interrupting the flow or feeling like a red-pen mark. */}
        {fix && (
          <div style={{ marginTop: 6 }}>
            <button
              onClick={() => setShowFix(s => !s)}
              className="mn-pill"
              style={{
                fontSize: 12, padding: '1px 9px', height: 22,
                background: 'color-mix(in oklab, var(--mn-skill-recall) 16%, transparent)',
                color: 'var(--mn-skill-recall)',
              }}
            >{showFix ? '✦ Hide' : '✦ Better way'}</button>
            {showFix && (
              <div style={{
                marginTop: 6, padding: '8px 10px', borderRadius: 10,
                background: 'color-mix(in oklab, var(--mn-bg) 55%, transparent)',
                textAlign: 'left',
              }}>
                <button
                  onClick={() => speakYun(fix.corrected)}
                  className="mn-hanzi"
                  style={{ fontSize: 20, lineHeight: 1.5, background: 'transparent', textAlign: 'left', display: 'block', width: '100%' }}
                  title="Hear it"
                >{fix.corrected}</button>
                {fix.pinyin && (
                  <div className="mn-mono" style={{ marginTop: 3, fontSize: 15, color: 'var(--mn-text-2)' }}>{fix.pinyin}</div>
                )}
                {fix.note && (
                  <div className="mn-body" style={{ marginTop: 4, fontSize: 15, color: 'var(--mn-text-2)' }}>{fix.note}</div>
                )}
              </div>
            )}
          </div>
        )}
        {!isUser && (
          // Word-by-word: each word tinted by what the learner knows and tappable
          // to hear it + reveal its gloss. New words pop in the recall accent.
          <div className="mn-hanzi" style={{ fontSize: 23, lineHeight: 1.6 }}>
            {tokens.map((t, i) => (
              t.kind === 'word'
                ? <span key={i} onClick={() => onWordTap(t)} style={tokenStyle(t.status, picked === t.start)}>{t.text}</span>
                : <span key={i} style={{ color: 'var(--mn-text-2)' }}>{t.text}</span>
            ))}
          </div>
        )}
        {/* Tapped-word gloss — hanzi · pinyin · meaning, shown only on tap. */}
        {pickedTok && (
          <div className="mn-body" style={{ marginTop: 6, fontSize: 15 }}>
            <span className="mn-hanzi" style={{ color: 'var(--mn-text)', fontSize: 17 }}>{pickedTok.text}</span>
            {pickedTok.gloss?.py && <span className="mn-mono" style={{ color: 'var(--mn-text-2)', marginLeft: 8 }}>{pickedTok.gloss.py}</span>}
            <span style={{ color: 'var(--mn-text-2)', marginLeft: 8 }}>
              {pickedTok.gloss?.en || 'not in your word list yet'}
            </span>
          </div>
        )}
        {showPinyin && message.pinyin && (
          <div className="mn-mono" style={{ marginTop: 4, fontSize: 16, color: 'var(--mn-text-2)' }}>
            {message.pinyin}
          </div>
        )}
        {showEn && message.english && !isUser && (
          <div className="mn-body" style={{ marginTop: 4, fontSize: 16, color: 'var(--mn-text-2)' }}>
            {message.english}
          </div>
        )}
        {/* Replay controls — hear the whole line again. Slow re-synthesises at 0.7×
            for catching tones. Yun's turns only. */}
        {!isUser && message.content && (
          <div style={{ marginTop: 6, display: 'flex', gap: 6 }}>
            <button
              onClick={() => speakYun(message.content)}
              aria-label={t('Replay')}
              className="mn-pill"
              style={{ fontSize: 12, padding: '1px 9px', height: 22, color: 'var(--mn-text-2)' }}
            >🔊 Replay</button>
            <button
              onClick={() => speakYun(message.content, { rate: 0.7 })}
              aria-label="Replay slowly"
              className="mn-pill"
              style={{ fontSize: 12, padding: '1px 9px', height: 22, color: 'var(--mn-text-2)' }}
            >🐢 Slow</button>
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
