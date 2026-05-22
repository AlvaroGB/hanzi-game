# Tea House (茶馆) — Design Document

> **Status:** Design specification. Not yet implemented.
> **Context:** Hanzi Samurai has a dormant Tea House feature (hard-disabled `if (false && gameState === 'voiceChat')`). An `/api/chat.js` Haiku integration exists and is production-ready. This doc defines the full experience.

---

## Vision

The Tea House is a voice-first conversational practice space where the AI (Yun, 云) speaks with you like a friend who happens to be made of SRS data. It knows what you know, what you're weak at, and which grammar rules are due — and uses all of it in real time to create comprehensible input that pushes your edges without breaking the flow.

The Tea House is not a lesson. It's a conversation with a Sichuan cat-owner named Yun who happens to have perfect knowledge of your learning state and a professional interest in making you a better Mandarin speaker — without you noticing that's what's happening.

---

## The AI User Model

Yun has a persistent, structured model of the learner built from Hanzi Samurai's SRS data. This is passed in `vocabContext` on every API call.

### What Yun knows about you

```
studiedCount       — total words learned (0–2449)
hskLevel           — current HSK level (1, 2, or 3)
knownWords[]        — full vocabulary as hanzi strings
weakWords[]         — words with easeFactor < 2.0 OR interval < 3 days (active struggle zone)
recentWords[]       — last 20 words studied (for recency targeting)
studentFacts[]     — things you've told Yun across conversations (persists across sessions)
                    e.g., ["has a sister", "lives in Madrid", "likes spicy food", "works as engineer"]

// Per-skill counts (from srsMap):
knownBySkill: { recall, reading, listening, production, phonetics, writing }
  → each is a count of words with that skill interval > 7 days (mature)

// Grammar state:
grammarRulesSeen[]     — IDs of grammar rules already introduced
grammarRulesDue[]      — grammar rule IDs with nextReview <= now (due for exposure)

// Error patterns:
errorPairs[][]         — learned confusion pairs (wordA, wordB, count >= 2)
  → e.g., [[很, 挺], [的, 得], [做, 作]]

// Timing profile:
avgResponseTimeMs       — EMA of user response speed per session
processingSpeedLabel    — 'fast' | 'normal' | 'slow' (derived from avgResponseTimeMs)
```

### How vocabulary state maps to what Yun says

| State | SRS interval | What Yun does |
|---|---|---|
| **New** | never seen | Never uses the word in speech unless student brings it up |
| **Learning** | 1–7 days | Uses it naturally; treats it as "known" for comprehension |
| **Mature** | 7–21 days | Uses freely in complex sentences |
| **Struggling** | ease < 2.0 | Intentionally weaves into responses as reinforcement |
| **Weak skill** | listening < 5 | Increases tone-bearing words in speech; asks more questions requiring short answers |

Yun's grammar introduction is gated by `wordsRequired` — it won't introduce a grammar rule until the student has studied enough words for it to make sense in context.

---

## Conversational Mechanics

### Turn structure

```
User (voice or text) → Speech recognition → parse → route
                                                      ↓
                                         update conversation state
                                                      ↓
                                         Yun selects response strategy:
                                         - recast correction (grammar error)
                                         - new word introduction (weak/learning)
                                         - comprehension check question
                                         - natural continuation (mature vocab)
                                                      ↓
                                         generate response JSON
                                                      ↓
                                         TTS playback + display
```

### How Yun adjusts in real time

**Pacing (response speed):**
- Yun tracks `avgResponseTimeMs` — the EMA of how long the user takes to respond
- If user responds faster than usual: Yun can add complexity (longer sentences, newer vocabulary)
- If user takes longer: Yun keeps responses shorter, reduces new words, uses more familiar phrasing
- Visual cue: the "thinking" indicator (Yun is typing...) is shown proportionally

**Error correction (graduated):**
- **First slip** (typo, minor grammar): Yun ignores it, responds naturally
- **Repeated error** (same mistake 2+ times): Yun recasts — uses the correct form in the next response without pointing it out. e.g., user says "我非常好吃" (wrong) → Yun responds "哈哈，那你觉得四川菜怎么样？好吃的东西太多了！" (models correct placement without correcting)
- **Pattern error** (systematic confusion from errorPairs): Yun gently introduces a distinction. "你觉得这件衣服怎么样？很漂亮 (liàng) — 不是亮 (liàng) 哦，是用在衣服上的那个。"
- **Breakdown** (user is stuck): Yun offers a choice to scaffold: "你想说…还是…？"

**New word introduction:**
- Yun introduces 0–2 new words per response, always naturally
- New words are chosen from: (a) words in the user's learning zone (interval 3–7 days), (b) weak skills, (c) grammar-appropriate vocabulary
- New words are never forced — if the conversation flows without them, that's perfect
- When a new word is used, `newWords[]` in the response tells Hanzi Samurai to create a shadow entry (the word gets passive exposure without being forced into the SRS schedule)

**Comprehension scaffolding:**
- Yun uses the "i+1" principle: known structure + one slightly ahead item
- If user is HSK 1, Yun speaks HSK 1 + occasional HSK 2 vocabulary with enough context that it's guessable

### Conversation phases

**Opening (first 1–3 turns):**
- Greeting based on time of day: "早上好！今天怎么样？" / "晚上好！吃了吗？"
- Uses known recent words to establish continuity
- Asks a genuine question that the user can answer with known vocabulary

**Mid-conversation:**
- Yun shares small personal details (cat, food, weather, a customer story) to give the user real things to ask about
- Turns alternate between: user's turn (question answered or statement made), Yun's turn (response + new question)
- The user's production of known words is tracked silently (each hanzi in the user's speech updates the production skill via the post-session SRS update)

**Skill testing (unobtrusive):**
- Occasionally Yun will ask a question that specifically uses a word the user is weak at
- The user doesn't know this is a drill — it's just a natural conversation question
- e.g., if "工作" (work) is a weak word, Yun might ask: "你做什么工作？" naturally

**Closing (session end):**
- Yun wraps up naturally: "好了，我要去喂 Mochi 了。改天再聊！"
- Hanzi Samurai then shows a brief overlay: "你在这次聊天中练习了 X 个词，Y 个词是新学的"
- Words used in the conversation that were new get a lightweight SRS entry (listening skill only — they're not forced into the main study queue)

---

## Skill Integration

### How chat updates SRS

After each Tea House session ends, Hanzi Samurai processes the conversation log:

```
conversation log = [{ role, content, timestamp, newWords[] }, ...]
```

For each message where `role === 'assistant'` and `content` contains known vocabulary words:
- Update `srsMap[wordId].listening` with quality 3 (Good) — the user heard it in context
- If the user produced the word (detected via speech recognition or text), update `srsMap[wordId].production`

For words in `newWords[]` (words Yun introduced that weren't in the student's known list):
- Create a shadow SRS entry: `{ listening: { interval: 1, nextReview: +1 day }, production: { interval: 0 } }`
- These are "passive exposure" entries — they'll show up in future sessions but won't be forced
- If the user produces a new word during conversation, its production skill upgrades immediately

For grammar rules:
- If a grammar rule was used in conversation (detected via pattern matching), update its grammar SRS card

### Error pair detection in conversation

Speech recognition is imperfect. When the user says something that sounds like a confusable pair (e.g., "工作" vs "做工"), and the meaning is wrong, Yun registers the confusion in `errorPairs`. This feeds the charDisc drill pool via `ErrorPatternEngine`.

---

## UI / UX

### Screen layout

```
┌─────────────────────────────────────────────────────────┐
│  [←]  Tea House with Yun                    [session]  │  ← top bar
├─────────────────────────────────────────────────────────┤
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │  Conversation history (scrollable)               │  │
│  │  [Yun bubble]  今天怎么样？                      │  │
│  │              [🔊] [pinyin]                       │  │
│  │                                                 │  │
│  │              [User bubble] 我很好！              │  │
│  │                           [🎤] [✏️]               │  │
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │  [🎤 Hold to speak]              [Send as text]  │  │  ← input bar
│  └───────────────────────────────────────────────────┘  │
│                                                         │
│  ┌───────────────────────────────────────────────────┐  │
│  │  🟢 Speaking   🔴 Listening   ⚪ Reticent         │  │  ← subtle status
│  └───────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────┘
```

**Conversation bubble components:**
- Yun's messages: left-aligned, warm background, include TTS play button [🔊]
- User's messages: right-aligned, darker background
- Each Yun bubble shows pinyin below in small text (can be toggled off)

**Input bar:**
- Voice input: hold-to-speak button (Web Speech API)
- Text fallback: text input with send button
- Push-to-talk or continuous listening modes (user preference)

**Status indicator:**
- Shows a subtle colored dot: 🟢 (speaking clearly), 🔴 (user is struggling), ⚪ (user is quiet/waiting)
- This is for the user's own awareness, not displayed prominently

### Session summary overlay

After closing the conversation:

```
┌─────────────────────────────────────────────────────────┐
│                                                         │
│            🍵 Tea House session complete                │
│                                                         │
│            12 turns  ·  8 new words  ·  0 errors       │
│                                                         │
│            New words (shadow entry):                    │
│            工作 · gōngzuò · work                        │
│            刚才 · gāngcái · just now                    │
│                                                         │
│            [Review new words later]                     │
│                                                         │
│                      [Done]                             │
└─────────────────────────────────────────────────────────┘
```

---

## Technical Architecture

### Stack

- **Frontend:** React (existing HanziSamurai.jsx), Web Speech API (STT + TTS)
- **Backend:** Next.js API route (`/api/chat.js`) — already built with Claude Haiku
- **Voice:** Web Speech API (`SpeechRecognition` + `SpeechSynthesis`) — no additional dependencies
- **State:** Zustand stores (existing — `usePlayerStore`, `useSrsStore`)

### Phased rollout

#### Phase 1 — Text + TTS voice (lowest risk)
- Keep the existing text input as primary, add TTS playback for Yun's responses
- Use the existing Haiku API — no new models needed
- User types, Yun responds, Yun's response is spoken via TTS
- Conversation log is stored, SRS updates happen post-session

**What this proves:** Voice pacing works, conversation quality is good, user engagement.

#### Phase 2 — Voice input
- Add Web Speech API speech recognition as the primary input
- Keep text as fallback (for noisy environments or recognition failures)
- Detect user's production of specific words via speech → production SRS updates

**What this adds:** Real speaking practice, not just listening.

#### Phase 3 — Full adaptive
- Real-time response pacing adjusts based on user's speech speed (words per minute)
- Introduce the "skill testing" questions (user doesn't know they're being tested)
- Full SRS integration: every word heard/produced in chat updates the corresponding skill
- Error pair detection from speech recognition confusion

### API contract (existing, no changes needed)

The existing `/api/chat.js` is already production-ready for the voice conversation layer. It accepts:

```json
POST /api/chat
{
  "messages": [{ "role": "user"|"assistant", "content": "string" }, ...],
  "vocabContext": {
    "knownWords": ["我", "你", "好", ...],
    "weakWords": ["工作", "刚才", ...],
    "recentWords": ["学习", "时间", ...],
    "hskLevel": 2,
    "studiedCount": 387,
    "studentFacts": ["has a sister", "lives in Madrid"]
  },
  "gameMode": null | "wordChain" | "echo" | ...
}
```

And returns:

```json
{
  "content": "很好！你的中文越来越自然了。",
  "pinyin": "Hěn hǎo! Nǐ de Zhōngwén yuè lái yuè zìrán le.",
  "english": "Great! Your Chinese is getting more natural.",
  "newWords": [{"zh": "自然", "py": "zìrán", "en": "natural/spontaneous"}],
  "learnedFacts": []
}
```

No changes to the API contract are needed. The frontend drives the conversation loop.

### Conversation state machine

```
idle
  └── [user taps "Tea House"] → connecting (Yun greeting audio plays)
                                  ↓
                             listening (waiting for user input)
                                  ↓
  ┌──────────────────────────────┴──────────────────────────────┐
  │                                                             │
  user speaks ──→ processing (STT) ──→ parsing ──→ Yun thinks   │
                                                               ↓
                                                         Yun responds
                                                               ↓
                                                         TTS playback
                                                               ↓
  ┌────────────────────────────────────────┐                   │
  │                                        │                   │
  user takes long (>15s) → gentle prompt   user ends naturally │
  user makes error → recast in response    session ends        │
  │                                        │                   │
  └──────────── back to listening ─────────┴───────────────────┘
                                                    ↓
                                              session summary
                                                    ↓
                                              idle
```

### Voice configuration

- **TTS:** Use the system's Chinese voice via `SpeechSynthesis`. Prefer `zh-CN` voice with good quality. Fallback to `zh` general.
- **STT:** Use `SpeechRecognition` with `lang: 'zh-CN'`. Enable interim results for real-time feedback.
- **Silence detection:** If user stops speaking for >2s while in recording mode, end the turn automatically.
- **Volume:** TTS volume matches the app's existing volume settings.

### Data persistence

- **Conversation log:** Stored in `localStorage` under `hanzi_samurai_chat_sessions` as array of `{ date, turns, newWords, grammarUsed }`. Last 10 sessions kept.
- **studentFacts:** Stored in `localStorage` under `hanzi_samurai_student_facts`. Persists across sessions.
- **Post-session SRS update:** Happens immediately when the session ends. Does not block the UI.

---

## Game modes (extended from existing API)

The existing `/api/chat.js` already has game prompts: wordChain, echo, finishSentence, whatAmI, twoTruths, expandIt, opposites. These can be triggered as "special Tea House sessions" — a 5-minute focused game within the Tea House.

Triggering a game mode:
- User can request a game: "我们来玩接龙吧！" → sets `gameMode: 'wordChain'` in API call
- Or Yun can suggest it mid-conversation if the user seems disengaged
- Games are scoped to 5–8 rounds and then return to free conversation

---

## Key design decisions

### Why not video/camera?
Real-time voice is the bottleneck in language learning, not visual recognition. Video adds complexity, privacy concerns, and cognitive load without addressing the core learning gap.

### Why not text-first?
Text-first creates a crutch — users type what they can't say. Voice-first forces the production skill the app is trying to build. Text fallback is only for recovery (STT failures, noisy environments).

### Why Haiku and not a larger model?
Haiku is fast enough for real-time conversation (sub-second responses). The 256-token limit is acceptable for short conversational turns. Larger models (Opus, GPT-4) have higher latency and cost — not necessary for conversational practice at this frequency.

### Why not real-time WebRTC?
WebRTC would enable lower latency but introduces significant complexity (signaling server, STUN/TURN, browser compatibility). Phase 1 works over HTTPS with the existing API. WebRTC is a Phase 3+ consideration if latency becomes a bottleneck.

### How does Yun avoid being a "teacher"?
Yun's system prompt explicitly says "NOT a teacher. You are a friend who happens to speak Chinese." The personality is warm, curious, and playful — shares stories about Mochi, asks about food and life, celebrates wins naturally. The conversation feels like texting a friend, not attending a lesson.

---

## Open questions

1. **TTS voice quality on iOS:** Safari's Chinese TTS voice quality varies. We may need to use a cloud TTS API (ElevenLabs, Azure) for consistent quality across devices. Evaluate after Phase 1 user testing.

2. **Shadow word entry strategy:** When Yun introduces a new word (not in user's known vocabulary), should it always create a shadow entry, or only when the user produces it in speech? Recommendation: always create shadow entry (passive exposure), upgrade production skill only when user produces it.

3. **Session length:** Tea House sessions should be 5–15 minutes. After 15 minutes, prompt a natural close. Learning sessions beyond 20 minutes show diminishing returns in SRS theory.

4. **Yun's personality persistence:** The `studentFacts` memory works across sessions, but the conversation style should reset slightly each session to avoid the AI feeling "stale." New conversation = fresh curiosity, not carrying grudges about past mistakes.

5. **Error pair detection from STT:** Speech recognition reliably confuses certain hanzi pairs (e.g., 鸡/jī vs 时/shí). We should detect when STT output contains a confusable pair and the meaning is inconsistent, and record that as a confusion event. This requires careful calibration to avoid false positives.

---

## Implementation order

1. **Enable the Tea House button** in MainMenu — remove the `if (false)` guard, expose the voiceChat state
2. **Phase 1:** Text input + TTS playback. Conversation log, session end SRS update.
3. **Phase 2:** Voice input (Web Speech API). Production skill updates from speech.
4. **Phase 3:** Real-time adaptive pacing, game mode integration, error pair detection from STT.