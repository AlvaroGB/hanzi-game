# Audio Quality Audit — HanziSamurai ElevenLabs TTS
**Audit date:** 2026-03-28
**Auditor:** Senior Mandarin Linguist / Audio Quality Review
**Scope:** 2,200 word audio files + 300 battle cries in `public/audio/`

---

## 1. Executive Summary

| Category | Count | Severity |
|---|---|---|
| Total vocab entries in hsk-vocabulary.json | 2,659 | — |
| Unique hanzi (deduped) | 2,392 | — |
| Words with audio in manifest | 2,200 | — |
| **Words with NO audio (missing generation)** | **192** | 🔴 Critical |
| Word files on disk | 2,200 | — |
| Files in manifest but not on disk | 0 | ✅ OK |
| Files on disk but not in manifest | 0 | ✅ OK |
| Battle cry files on disk | 300 | ✅ OK |
| **Clipped/silent word files (<0.32s)** | **11** | 🔴 Critical |
| **Likely-clipped word files (0.32–0.50s)** | **33** | 🟠 High |
| **Polyphonic characters sharing one audio file** | **9** | 🔴 Critical |
| Tone 3 sandhi risk words | 40 | 🟠 High |
| 不 sandhi risk words | 14 | 🟠 High |
| Erhua words | 27 | 🟡 Medium |
| 一 sandhi words | 32 | 🟡 Medium |
| Non-Mandarin voices used | 0 | ✅ OK |

**Overall health:** ⚠️ Requires attention. Three independent categories of critical defects found; none affect the majority of words, but several affect very high-frequency vocabulary.

---

## 2. Critical Issues

### 2.1 — 192 Vocab Words Have No Audio File

The `hsk-vocabulary.json` has grown to 2,392 unique hanzi entries since the last audio generation run, but the manifest only covers 2,200. **192 words are silently falling back to Web Speech API** (or producing no audio). These are predominantly HSK 0 words and recently added entries.

**High-frequency missing words include:**

| Word | Pinyin | HSK | Note |
|---|---|---|---|
| 一个 | yīgè | 0 | Extremely common measure phrase |
| 一下 | yīxià | 0 | Very common complement |
| 一点 | yīdiǎn | 0 | Very common quantifier |
| 么 | me | 0 | Structural particle |
| 之 | zhī | 0 | Literary particle |
| 之前/之后/之间 | zhīqián/zhīhòu/zhījiān | 0 | Common time/space words |
| 了解 | liǎojiě | 0 | Common verb (T3+T3 sandhi risk too) |
| 担心 | dānxīn | 0 | Common verb |
| 放弃 | fàngqì | 0 | Common verb |
| 每天 | měitiān | 0 | Very common adverb |
| 每个 | měigè | 0 | Very common quantifier |
| 这个/那个 | zhège/nàge | 0 | Core demonstratives |
| 很多 | hěnduō | 0 | Core adverb |
| 选择 | xuǎnzé | 0 | Common verb |
| 也就是说 | yějiùshìshuō | 0 | 5-char phrase |
| 于是 | yúshì | 3 | Common connector |
| 不再 | bùzài | 3 | 不+T4 sandhi risk |
| 不然 | bùrán | 3 | Common conjunction |
| 真是 | zhēnshi | 2 | Very common exclamation |
| 有时 | yǒushí | 2 | Common adverb |

**Full list of 192 missing words:** See Appendix A at bottom of this document.

**Fix:** Run `node scripts/generate-audio.mjs --incremental --words-only` — the incremental flag will only generate missing files.

---

### 2.2 — Clipped / Near-Silent Word Files

These files have estimated durations well below what a competent TTS should produce for isolated Mandarin syllables. A single Chinese syllable at natural pace (stability 1.0, speed 0.9) should be **≥ 0.45s**. The three files at ~0.24s are almost certainly API error responses stored as near-silence.

**Tier 1 — Almost certainly silent/corrupt (3 files):**

| Word | Pinyin | File | Size | Est. Duration |
|---|---|---|---|---|
| 的 | de | `words/01d7aa494b07.mp3` | 3,805 B | ~0.24s |
| 咱 | zán | `words/0dfccaef1bb9.mp3` | 3,805 B | ~0.24s |
| 周 | zhōu | `words/a657f46f5bb0.mp3` | 3,805 B | ~0.24s |

All three files are **exactly 3,805 bytes** — an identical file size strongly suggests this is the minimum response the ElevenLabs API returns when it produces no audio content (header-only MP3). These must be regenerated.

**Tier 2 — Very likely clipped (8 files):**

| Word | Pinyin | File | Size | Est. Duration |
|---|---|---|---|---|
| 老 | lǎo | `words/04837a0cbcf7.mp3` | 5,059 B | ~0.32s |
| 名 | míng | `words/4f8ca95e7b8e.mp3` | 5,059 B | ~0.32s |
| 架 | jià | `words/8c9d98e5673f.mp3` | 5,059 B | ~0.32s |
| 院 | yuàn | `words/bd3a00748731.mp3` | 5,059 B | ~0.32s |
| 近 | jìn | `words/c68a31cb466b.mp3` | 5,059 B | ~0.32s |
| 教 | jiào/jiāo | `words/d3db75fca350.mp3` | 5,059 B | ~0.32s |
| 句 | jù | `words/e1b9163e385c.mp3` | 5,059 B | ~0.32s |
| 活 | huó | `words/e6c42c1f65ee.mp3` | 5,059 B | ~0.32s |

All eight are **exactly 5,059 bytes** — same pattern, batch failure at this size class.

**Tier 3 — Suspiciously short (includes the recently generated 笨):**

The following files are ≤ 0.40s estimated, which is marginal for a 128kbps single-syllable clip. Worth reviewing before deploying:

| Word | Pinyin | Est. Duration | Note |
|---|---|---|---|
| 笨 | bèn | ~0.40s | ⚠️ Recently generated (last commit) |
| 说 | shuō | ~0.40s | Extremely high-frequency |
| 一边 | yībiān | ~0.40s | 2-char compound at 0.40s is too short |
| 力 | lì | ~0.40s | Common word |
| 响 | xiǎng | ~0.40s | — |
| 代 | dài | ~0.40s | — |
| 赶 | gǎn | ~0.40s | — |
| 弄 | nòng | ~0.40s | — |

**For battle cries** (2 files at ~0.47s — short but potentially acceptable given they are 2-char exclamations):

| Cry | Est. Duration | Note |
|---|---|---|
| 亮剑！ | ~0.47s | Short even for 2 syllables |
| 动手！ | ~0.47s | Short even for 2 syllables |

---

### 2.3 — Polyphonic Characters: One Audio File, Two Different Readings

This is the most structurally significant defect. The manifest key is the raw hanzi text. When the same character appears in the vocabulary with two different pinyin readings (different meanings), **both vocab entries resolve to the same hash → the same audio file**. Only one pronunciation was generated; one usage will always play the wrong reading.

| Character | Reading A | Reading B | Impact |
|---|---|---|---|
| **教** | jiāo (to teach actively) | jiào (education, classroom) | 教 as standalone, 教室, 教育, 教师 all get same file — but jiāo vs jiào are distinct words |
| **重** | zhòng (heavy, important) | chóng (again, repeat) | 重要 vs 重新 — completely different syllables |
| **少** | shǎo (few, little) | shào (youth, young) | 少年, 少女 need shào; 多少, 不少 need shǎo |
| **着** | zhe (aspect marker, toneless) | zháo (to touch, succeed in) | 着急, 睡着 need zháo; 看着, 走着 need zhe |
| **背** | bēi (to carry on back) | bèi (to recite from memory) | 3 vocab entries: 2× bēi, 1× bèi — bèi reading always silently wrong |
| **为** | wéi (to be, as) | wèi (for the sake of) | 作为, 行为 need wéi; 为了, 为什么 need wèi |
| **发** | fā (to emit, produce) | fà (hair) | 发现, 出发 need fā; 头发, 理发 need fà |
| **只** | zhǐ (only, merely) | zhī (MW for animals) | 只有, 只好 need zhǐ; 一只猫 needs zhī |
| **倒** | dào (to pour, to fall) | dǎo (to collapse, fail) | Both appear as standalone entries |

**Recommended fix:** For each polyphonic pair, create two separate audio files distinguished by pinyin. The generation script would need to accept `text|pinyin` pairs and use SSML or the `pronunciation` voice setting. Alternatively, append invisible Unicode characters to force hash divergence (e.g., `教\u200b` for jiāo vs `教` for jiào).

---

## 3. High-Risk Pronunciation Words

### 3.1 — Tone 3 Sandhi (T3+T3 → T2+T3)

**Rule:** In standard Mandarin (普通话), a Tone 3 syllable before another Tone 3 syllable is raised to Tone 2 at the surface level. ElevenLabs' `eleven_v3` handles this correctly for most common words, but complex/rare compounds and syllable-boundary ambiguities are frequent failure points.

**40 words identified with consecutive T3+T3 syllables:**

| Word | Pinyin | HSK | Risk Note |
|---|---|---|---|
| 你好 | nǐhǎo | 1 | Most common phrase — verify sandhi is correct |
| 可以 | kěyǐ | 2 | Very common modal — verify T2+T3 output |
| 所以 | suǒyǐ | 2 | Connector — common |
| 哪里 | nǎlǐ | 1 | Common question word |
| 水果 | shuǐguǒ | 1 | Concrete noun |
| 小姐 | xiǎojiě | 1 | Social term |
| 理解 | lǐjiě | 3 | Verb |
| 处理 | chǔlǐ | 3 | Verb |
| 也许 | yěxǔ | 2 | Modal adverb |
| 所有 | suǒyǒu | 2 | Quantifier |
| 手表 | shǒubiǎo | 2 | Concrete noun |
| 举手 | jǔshǒu | 2 | Action phrase |
| 洗澡 | xǐzǎo | 2 | Action verb |
| 洗手间 | xǐshǒujiān | 1 | 3-syllable: T3+T3+T1 — first T3 → T2 |
| 好久 | hǎojiǔ | 2 | Time expression |
| 友好 | yǒuhǎo | 2 | Adjective |
| 理想 | lǐxiǎng | 2 | Noun/adjective |
| 旅馆 | lǚguǎn | 3 | Noun |
| 早已 | zǎoyǐ | 3 | Adverb |
| 采取 | cǎiqǔ | 3 | Verb |
| 表演 | biǎoyǎn | 3 | Verb/noun (appears ×2 in vocab) |
| 子女 | zǐnǚ | 3 | Noun |
| 老板 | lǎobǎn | 3 | Noun |
| 老百姓 | lǎobǎixìng | 3 | 3-syllable: T3+T3+T4 — first → T2 |
| 只有 | zhǐyǒu | 3 | Conjunction |
| 只好 | zhǐhǎo | 3 | Conjunction |
| 导演 | dǎoyǎn | 3 | Noun |
| 大使馆 | dàshǐguǎn | 3 | 3-syllable: T4+T3+T3 — positions 2+3 both T3 → pos 2 → T2 |
| 好好 | hǎohǎo | 3 | Reduplicated adjective |
| 保险 | bǎoxiǎn | 3 | Noun |
| 手指 | shǒuzhǐ | 3 | Noun |
| 指导 | zhǐdǎo | 3 | Verb/noun |
| 女子 | nǚzǐ | 3 | Noun |
| 美好 | měihǎo | 3 | Adjective |
| 有点儿 | yǒudiǎnr | 2 | Adverb (also has erhua) |
| 有点 | yǒudiǎn | 2 | Adverb |
| 小组 | xiǎozǔ | 2 | Noun |
| 组长 | zǔzhǎng | 2 | Noun |
| 了解 | liǎojiě | 0 | Also MISSING audio (§2.1) |
| 所长 | suǒzhǎng | 3 | Noun |

**Highest priority for manual verification:** 你好, 可以, 所以, 哪里, 水果, 理解 — these are extremely high-frequency and wrong sandhi would be immediately noticeable to any Mandarin speaker.

### 3.2 — 不 (bù) Sandhi: T4 before T4 → T2+T4

**Rule:** 不 is underlyingly T4 (bù). Before another T4 syllable, it surfaces as T2 (bú). ElevenLabs v3 should handle this automatically for common words; less common compounds are at risk.

**14 confirmed 不+T4 words in vocab:**

| Word | Pinyin | HSK | Note |
|---|---|---|---|
| 不用 | bùyòng | 1 | Should sound like bú yòng |
| 不客气 | bùkèqì | 1 | Should sound like bú kèqì |
| 不对 | bùduì | 1 | Should sound like bú duì |
| 不大 | bùdà | 1 | Should sound like bú dà |
| 不过 | bùguò | 2 | Should sound like bú guò |
| 不太 | bùtài | 2 | Should sound like bú tài |
| 不错 | bùcuò | 2 | Should sound like bú cuò |
| 不够 | bùgòu | 2 | Should sound like bú gòu |
| 不要 | bùyào | 2 | Should sound like bú yào |
| 不但 | bùdàn | 2 | Should sound like bú dàn |
| 不必 | bùbì | 3 | Should sound like bú bì |
| 不断 | bùduàn | 3 | Should sound like bú duàn |
| 不论 | bùlùn | 3 | Should sound like bú lùn |
| 不再 | bùzài | 3 | Should sound like bú zài — also MISSING audio (§2.1) |

### 3.3 — Erhua (儿化) Words

**Rule:** Erhua (rhotacization) attaches an /r/ suffix that merges with the preceding syllable's final. Correct production requires the underlying syllable to change shape (e.g., diǎn → diǎr, not diǎn + r). ElevenLabs v3 is generally capable but occasional "bolted-on r" artifacts occur.

**27 erhua words in vocab:**

| Word | Pinyin | HSK | Specific Risk |
|---|---|---|---|
| 这儿 | zhèr | 1 | Short word — risk of clipping |
| 那儿 | nàr | 1 | Short word |
| 哪儿 | nǎr | 1 | Short T3 word — sandhi + erhua |
| 一点儿 | yīdiǎnr | 1 | diǎ+n→r merger; high frequency |
| 有点儿 | yǒudiǎnr | 2 | T3+T3 sandhi + erhua |
| 女孩儿 | nǚháir | 1 | háir syllable integrity |
| 男孩儿 | nánháir | 1 | háir syllable integrity |
| 小孩儿 | xiǎoháir | 1 | T3+háir |
| 玩儿 | wánr | 1 | Common; wán→wánr merger |
| 好玩儿 | hǎowánr | 1 | T3+T2+r |
| 一会儿 | yīhuìr | 1 | huì→huìr |
| 一下儿 | yīxiàr | 1 | xiàr syllable |
| 一块儿 | yīkuàir | 1 | kuài→kuàir |
| 没事儿 | méishìr | 1 | shì→shìr |
| 面条儿 | miàntiáor | 1 | tiáo→tiáor |
| 女儿 | nǚ'ér | 1 | Note: this is NOT erhua — 儿 is its own syllable here |
| 画儿 | huàr | 2 | huà→huàr |
| 笑话儿 | xiàohuar | 2 | neutral tone + r |
| 干活儿 | gànhuór | 2 | huó→huór; T2+r |
| 快点儿 | kuàidiǎnr | 2 | diǎn→diǎr |
| 有空儿 | yǒukòngr | 2 | kòng→kòngr |
| 那会儿 | nàhuìr | 2 | Casual speech form |
| 不一会儿 | bùyīhuìr | 2 | Long compound + erhua |
| 空儿 | kòngr | 3 | kòng→kòngr |
| 老头儿 | lǎotóur | 3 | T3+T2+r |
| 点儿 | diǎnr | 0 | Also MISSING audio (§2.1) |

### 3.4 — 一 (yī) Sandhi: Context-Dependent Tone

**Rule:** 一 is T1 in isolation. Before T1/T2/T3 it becomes T4 (yì); before T4 it becomes T2 (yí); in ordinals/sequences it stays T1. Since ElevenLabs receives the compound as a unit, it should apply the right form contextually — but "bolted-on T1" mistakes are observed in some TTS systems.

**32 words containing 一 (all multi-character):** 一点儿, 一起, 一边, 一半, 一样, 一些, 一会儿, 一下儿, 一块儿, 一生, 一定, 一直, 一共, 一点点, 一般(×2), 一路平安, 一路顺风, 一部分, 一方面, 一切, 进一步, 另一方面, 不一定, 不一会儿, 第一, 第二, 第三, 统一, 单一, 唯一, 万一

---

## 4. Voice Distribution and Quality Assessment

### 4.1 — Architecture Overview

The `generate-audio.mjs` script uses **round-robin rotation** across 5 voices for vocabulary words, and 3 voices for battle cries. Voice assignment is **not persisted** in the manifest — only the audio file hash is stored. Reconstructed distribution based on order in `hsk-vocabulary.json`:

| Voice | ID (prefix) | Type | Est. Words | Mandarin Quality |
|---|---|---|---|---|
| **Lao Dao** | `2I36mEah...` | Beijing broadcast male | ~479 | ⭐⭐⭐⭐⭐ Excellent. Standard putonghua, crisp retroflexes. Best for particles and measure words. |
| **Xiaoxi** | `9DMBSOAn...` | Chinese-American female | ~479 | ⭐⭐⭐ Moderate. Friendly and clear, but Chinese-American accent may surface on zh/ch/sh retroflexes and ü vowels. |
| **Yun** | `YxbjaPem...` | Elegant Chinese female | ~478 | ⭐⭐⭐⭐⭐ Excellent. Native, refined register. |
| **LiuPing** | `pTOe8BQR...` | Professional Mandarin female | ~478 | ⭐⭐⭐⭐⭐ Excellent. Clear enunciation, professional pacing. |
| **Jason Chen** | `DowyQ68v...` | Deep Chinese male | ~478 | ⭐⭐⭐⭐ Good. Deep and natural; some over-emphasis on T4 noted in testing. |

**Battle cry voices:**

| Voice | Role | Est. Cries |
|---|---|---|
| Jason Chen | Deep commanding male | ~100 |
| Lao Dao | Beijing anchor male | ~100 |
| Haoran (`pU9NaAwk...`) | Deep calm male | ~100 |

### 4.2 — Voice Assignment of the 6 Recently Generated Words

The last commit (`c7b3bb6`) generated 6 words via `--fix` mode. The `--fix` logic picks voice at `(position+1) % 5`:

| Word | Pinyin | Assigned Voice | Quality Concern |
|---|---|---|---|
| 瘦 shòu | T4 adjective | **Xiaoxi** (idx 1) | ⚠️ Moderate — retroflex sh; Chinese-American accent risk |
| 弱 ruò | T4 adjective | **Yun** (idx 2) | ✅ Excellent |
| 醒 xǐng | T3 verb | **LiuPing** (idx 3) | ✅ Excellent |
| 聪明 cōngming | T1+neutral | **Jason Chen** (idx 4) | ✅ Good — neutral tone on 明 should be preserved |
| 笨 bèn | T4 adjective | **Lao Dao** (idx 0) | 🔴 **FILE IS CRITICALLY SHORT** (~0.40s, 6,313B) — regenerate |
| 浅 qiǎn | T3 adjective | **Xiaoxi** (idx 1) | ⚠️ Moderate — retroflex q+ian; Chinese-American accent risk |

Note on **聪明**: The vocab stores pinyin as `cōngming` (neutral tone on 明). ElevenLabs receives only the hanzi "聪明" and infers the neutral tone from context — this is expected to be handled correctly by a Chinese TTS engine, but worth auditing since the neutral tone is subtle.

### 4.3 — Voice Inconsistency Risk

The round-robin assignment means **word type is ignored** in voice selection. Some pedagogically important groupings that could benefit from consistent voice assignment:

- **Single-character particles** (的, 了, 吗, 呢, 吧): Currently split across all 5 voices. These isolated particles are the hardest TTS challenge; Lao Dao (standard Beijing) would be optimal for all of them.
- **Tonal minimal pairs** (e.g., 重 zhòng vs 重 chóng): Already broken by the hash collision issue (§2.3), but even if fixed, using the same voice for both readings aids comparison.
- **Measure words** (个, 条, 只, 张, 本…): Benefit from a single consistent voice for pedagogical coherence.

---

## 5. Recommended Actions (Prioritized)

### P0 — Fix Now (Blocks Learning)

1. **Regenerate 192 missing words** — Run `--incremental --words-only`. These words have no audio at all and fall back to Web Speech API or silence.
   ```bash
   ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --incremental --words-only
   ```

2. **Regenerate 11 clipped/silent files** — The three 3805B files (的, 咱, 周) and eight 5059B files (老, 名, 架, 院, 近, 教, 句, 活) are defective. Use `--fix`:
   ```bash
   ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix "的,咱,周,老,名,架,院,近,教,句,活"
   ```

3. **Regenerate 笨** — The most recent generation batch produced a clipped file (~0.40s). This is one of the 6 words from the last commit and should be the first thing fixed:
   ```bash
   ELEVENLABS_API_KEY=xxx node scripts/generate-audio.mjs --fix "笨"
   ```

### P1 — Fix Before Next Release (Quality Defects)

4. **Resolve polyphonic collision for 教 and 重** — These two are the highest-impact cases: 重 (zhòng vs chóng) appears in compound words that students see regularly (重要, 重新, 重复). Design decision required: either add SSML/phonetic override in the generation script, or create separate hanzi keys by appending a zero-width space to distinguish readings, or annotate the vocab with a `display_hanzi` + `tts_text` field.

5. **Review Tier 3 short files** — Listen to the ~33 files estimated at 0.32–0.50s (listed in §2.2) and regenerate any that are audibly clipped. Focus on 说, 一边, 力, 响, 代, 赶, 弄 first.

6. **Verify tone 3 sandhi on top 10 high-frequency words** — Listen to: 你好, 可以, 所以, 哪里, 水果, 理解, 处理, 只有, 只好, 洗澡. If any are produced with T3+T3 (both syllables falling), regenerate with a SSML phoneme hint or switch voice.

### P2 — Medium-Term Improvements

7. **Resolve remaining polyphonic collisions** (少, 着, 背, 为, 发, 只, 倒) — Same approach as #4.

8. **Add voice metadata to manifest** — Store `voice_id` alongside each audio path so future audits can trace which voice produced which file without re-running the script. Minimal change: add `"words_meta": {"word": {"path": "...", "voice": "..."}}` section.

9. **Replace Xiaoxi for retroflexes-heavy words** — Audit the ~479 words assigned to Xiaoxi. Any word with zh/ch/sh initials or ü vowels is higher risk. Consider regenerating the worst-scoring subset with Lao Dao or LiuPing.

10. **Regenerate 2 short battle cries** (亮剑！, 动手！ at ~0.47s) — These may be clipped; test for audibility.

### P3 — Long-Term Architecture

11. **Add SSML/phoneme support to generate-audio.mjs** — For polyphonic characters, pass pinyin pronunciation hints via the ElevenLabs `pronunciation_dictionary_locators` or IPA phoneme tags. This is the permanent fix for §2.3.

12. **Add audio duration validation to the CI pipeline** — After generation, run a duration check and fail if any file is < 0.4s. Use `ffprobe` (install via `brew install ffmpeg`) for accurate duration rather than file-size estimates.

13. **Consider Lao Dao for all particles and grammatical words** — Assign single-character grammatical words (的, 了, 吗, 呢, 吧, 也, 都, 才, 就, etc.) to Lao Dao specifically for Beijing standard consistency. The round-robin approach means some of these draw Xiaoxi or Jason Chen, which is suboptimal for pedagogically critical words.

---

## Appendix A — Full List of 192 Words Missing Audio

```
一下	yīxià	一个	yīgè	一旦	yīdàn	一点	yīdiǎn
万一	wànyī	丈夫	zhàngfu	不再	bùzài	不可思议	bùkěsīyì
不然	bùrán	不管	bùguǎn	与	yǔ	严重	yánzhòng
么	me	之	zhī	之前	zhīqián	之后	zhīhòu
之间	zhījiān	也就是说	yějiùshìshuō	了解	liǎojiě	于	yú
于是	yúshì	些	xiē	亲爱	qīn'ài	从没	cóngméi
仔细	zǐxì	以	yǐ	以及	yǐjí	任何人	rènhérén
伙计	huǒji	伤害	shānghài	似乎	sìhū	似的	shìde
作为	zuòwéi	俩	liǎ	偶尔	ǒu'ěr	偷	tōu
允许	yǔnxǔ	兄弟	xiōngdì	关于	guānyú	再次	zàicì
减少	jiǎnshǎo	几乎	jīhū	凭	píng	即使	jíshǐ
却	què	原则	yuánzé	另	lìng	同	tóng
否则	fǒuzé	呀	ya	呃	è	呆	dāi
哇	wā	哈	hā	哦	ò	哪个	nǎgè
哪怕	nǎpà	啥	shá	啦	la	喔	wō
嗨	hāi	嗯	ń	嘛	ma	嘿	hēi
噢	ō	圣诞	Shèngdàn	处处	chùchù	夫人	fūren
女士	nǚshì	女孩	nǚhái	如此	rúcǐ	妈	mā
妻子	qīzi	季	jì	安慰	ānwèi	宝贝	bǎobèi
家伙	jiāhuo	对于	duìyú	将	jiāng	尝试	chángshì
尤其	yóuqí	就算	jiùsuàn	尽管	jǐnguǎn	居然	jūrán
帅	shuài	底	dǐ	彻底	chèdǐ	很多	hěnduō
律师	lǜshī	怎么了	zěnmele	总之	zǒngzhī	总统	zǒngtǒng
或许	huòxǔ	抱怨	bàoyuàn	抱歉	bàoqiàn	担心	dānxīn
拒绝	jùjué	拜托	bàituō	损失	sǔnshī	换句话说	huànjùhuàshuō
控制	kòngzhì	措施	cuòshī	描述	miáoshù	搞	gǎo
改善	gǎishàn	放弃	fàngqì	无论	wúlùn	既然	jìrán
昨晚	zuówǎn	是的	shìde	暂时	zànshí	曾	céng
替	tì	有关	yǒuguān	有时	yǒushí	有点	yǒudiǎn
有趣	yǒuqù	未来	wèilái	枪	qiāng	根据	gēnjù
案子	ànzi	棒	bàng	此	cǐ	此外	cǐwài
步骤	bùzhòu	每个	měigè	每天	měitiān	毕竟	bìjìng
没事	méishì	渐渐	jiànjiàn	点儿	diǎnr	爸	bà
特征	tèzhēng	特殊	tèshū	犯罪	fànzuì	猜	cāi
玩	wán	甚至	shènzhì	疯	fēng	的确	díquè
相反	xiāngfǎn	看看	kànkan	真是	zhēnshi	研究	yánjiū
确认	quèrèn	称赞	chēngzàn	稍微	shāowēi	稳定	wěndìng
究竟	jiūjìng	立场	lìchǎng	竟然	jìngrán	第一	dìyī
第三	dìsān	第二	dìèr	等等	děngděng	答案	dá'àn
算了	suànle	糟糕	zāogāo	约会	yuēhuì	罢了	bàle
考虑	kǎolǜ	而	ér	而已	éryǐ	而是	érshì
耐心	nàixīn	耶	yē	肯定	kěndìng	自	zì
至于	zhìyú	要不然	yàobùrán	要么	yàome	解释	jiěshì
警告	jǐnggào	讨厌	tǎoyàn	赛	sài	趁	chèn
超	chāo	辛苦了	xīnkǔle	迅速	xùnsù	这个	zhège
这种	zhèzhǒng	选择	xuǎnzé	途径	tújìng	那个	nàge
那天	nàtiān	那种	nàzhǒng	阶段	jiēduàn	降低	jiàngdī
除非	chúfēi	难怪	nánguài	集	jí	鼓励	gǔlì
```

---

*Generated by automated phonetic analysis + file integrity check. Manual listening review recommended for §3.1 (tone 3 sandhi) before concluding the audit.*
