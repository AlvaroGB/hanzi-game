# HSK Vocabulary Gap Analysis: SUBTLEX-CH Cross-Reference

**Date:** March 2026
**Data source:** SUBTLEX-CH (Cai & Brysbaert, 2010), corpus of 33.5M words from Chinese film/TV subtitles
**HSK vocab file:** `src/hsk-vocabulary.json` — 2,200 unique hanzi entries (2,457 total records across HSK 0–3)
**Methodology:** Downloaded the actual SUBTLEX-CH data file (`subtlexch131210.zip`) from Ghent University. All frequency ranks and WCount figures below are directly from that dataset.

---

## Coverage Summary

| SUBTLEX Rank Band | Words in Band | Covered by HSK | Coverage |
|---|---|---|---|
| 1–100 | 100 | 96 | 96.0% |
| 101–200 | 100 | 85 | 85.0% |
| 201–500 | 300 | 237 | 79.0% |
| 501–1000 | 500 | 319 | 63.8% |
| 1001–2000 | 1000 | 430 | 43.0% |
| **Top 2000 total** | **2000** | **1167** | **58.4%** |

Of the top 2000 SUBTLEX-CH words, **833 are absent from the current HSK vocab**. After filtering out film-specific proper nouns (foreign personal names, foreign city names) and punctuation tokens, **~822 communicatively relevant words** are missing.

HSK coverage by level against top 2000 SUBTLEX words:
- **HSK 1** (549 entries): covers 351 of the top 2000
- **HSK 2** (841 entries): covers 422 of the top 2000
- **HSK 3** (1060 entries): covers 391 of the top 2000

---

## Top ~100 Missing High-Frequency Words, By Category

Columns: **SUBTLEX Rank | Hanzi | Pinyin | English gloss | WCount** (raw corpus count out of 33.5M words)

---

### Category 1: Particles, Fillers, and Discourse Markers

These are among the most frequent words in spontaneous speech. HSK systematically delays or omits informal oral particles, treating Mandarin as a written/formal register language.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 63 | 哦 | ó / ò | oh (realization/acknowledgment particle) | 69,380 |
| 109 | 嘿 | hēi | hey (interjection) | 41,175 |
| 113 | 么 | me | sentence-final softening particle (variant of 嘛/吗) | 39,120 |
| 128 | 嗯 | ń / ǹg | mm-hmm / yeah (backchannel, affirmative grunt) | 34,639 |
| 149 | 噢 | ō | oh! (surprise/realization) | 29,190 |
| 170 | 嗨 | hāi | hi! (greeting loan from English) | 25,335 |
| 183 | 呃 | è / ě | uh / er (hesitation filler) | 22,734 |
| 237 | 嘛 | ma | modal particle (obviousness/soft assertion) | 16,472 |
| 245 | 之 | zhī | literary possessive particle (formal equiv. of 的) | 15,804 |
| 274 | 啦 | la | sentence-final particle (softened 了 + 啊) | 13,369 |
| 332 | 呀 | ya | sentence-final particle (softened 啊 after vowel) | 10,700 |
| 361 | 哇 | wā | wow! (exclamation) | 9,951 |
| 497 | 喔 | ō | oh I see (Cantonese-influenced acknowledgment) | 6,700 |
| 603 | 哈 | hā | ha (laughter) | 5,460 |
| 613 | 而已 | éryǐ | that's all / nothing more (closing particle) | 5,389 |
| 760 | 耶 | yē | yeah! / yay! (exclamation of delight) | 4,128 |
| 1504 | 似的 | shìde | seems like / as if (comparison particle) | 2,225 |
| 1893 | 罢了 | bàle | that's all / just (dismissive closing particle) | 1,552 |

**Note on 是的 (rank 102, WCount 44,210):** Classified by SUBTLEX as a verb, but functions primarily as a spoken affirmation ("yes, that's right"). It is absent from HSK despite being one of the most basic conversational responses.

---

### Category 2: Demonstratives, Pronouns, and Determiners

HSK includes 这 and 那 but misses their high-frequency compound forms used constantly in colloquial speech.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 44 | 一个 | yīge | a / one (numeral + generic classifier) | 116,726 |
| 54 | 这个 | zhège | this / this one | 92,058 |
| 108 | 那个 | nàge | that / that one | 41,417 |
| 256 | 这种 | zhèzhǒng | this kind of / this type | 14,615 |
| 384 | 另 | lìng | other / another | 8,973 |
| 397 | 每个 | měige | each / every one | 8,685 |
| 415 | 如此 | rúcǐ | like this / in this way (formal) | 8,305 |
| 442 | 此 | cǐ | this (literary/formal) | 7,595 |
| 726 | 啥 | shá | what (northern dialect / colloquial) | 4,366 |
| 768 | 每天 | měitiān | every day | 4,072 |
| 778 | 那天 | nàtiān | that day | 4,033 |
| 785 | 那种 | nàzhǒng | that kind of | 4,004 |
| 973 | 哪个 | nǎge | which one | 3,292 |

---

### Category 3: Classifiers, Quantifiers, and Measure Expressions

The compound classifier-quantifier constructions that dominate spoken Mandarin are not in HSK as discrete entries.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 156 | 一下 | yīxià | (try) briefly; give it a go (post-verbal) | 27,171 |
| 195 | 些 | xiē | some / several (plural quantifier) | 21,286 |
| 203 | 一点 | yīdiǎn | a little / a bit | 20,342 |
| 223 | 第一 | dìyī | first / number one | 18,192 |
| 254 | 很多 | hěnduō | many / a lot | 14,874 |
| 379 | 俩 | liǎ | two (people), both of us (colloquial) | 9,037 |
| 527 | 第二 | dìèr | second | 6,379 |
| 653 | 季 | jì | season / (TV) season (classifier) | 4,967 |
| 708 | 点儿 | diǎnr | a bit (erhua form) | 4,519 |
| 731 | 集 | jí | episode (classifier for TV/film) | 4,295 |
| 1037 | 第三 | dìsān | third | 2,893 |

---

### Category 4: Conjunctions and Discourse Connectors

HSK covers 但是, 因为, 所以, 如果 etc. but misses a set of high-frequency connectors that are essential for constructing complex speech or reading subtitled content.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 112 | 而 | ér | and yet / while / but (formal adversative) | 39,381 |
| 275 | 却 | què | but / yet / however (concessive) | 13,346 |
| 463 | 不管 | bùguǎn | no matter (what/how) | 7,185 |
| 730 | 除非 | chúfēi | unless / only if | 4,299 |
| 823 | 否则 | fǒuzé | otherwise / or else | 3,796 |
| 864 | 以及 | yǐjí | as well as / and (formal) | 3,610 |
| 885 | 即使 | jíshǐ | even if / even though | 3,516 |
| 1077 | 既然 | jìrán | since / given that | 2,783 |
| 1089 | 无论 | wúlùn | no matter what / regardless | 2,754 |
| 1109 | 不然 | bùrán | otherwise / if not | 2,661 |
| 1111 | 尽管 | jǐnguǎn | despite / even though | 2,655 |
| 1121 | 要么 | yàome | either ... or ... | 2,623 |
| 1360 | 而是 | érshì | but rather / instead | 2,049 |
| 1428 | 于是 | yúshì | and so / thereupon | 1,887 |

---

### Category 5: Prepositions and Coverbs

Several classical/formal prepositions appear constantly in both written and spoken Mandarin at intermediate levels.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 267 | 与 | yǔ | with / and (formal, equiv. of 和) | 13,700 |
| 281 | 以 | yǐ | by means of / with (formal) | 13,083 |
| 343 | 关于 | guānyú | regarding / about / concerning | 10,266 |
| 393 | 于 | yú | in / at / from / than (literary) | 8,727 |
| 570 | 作为 | zuòwéi | as / in the capacity of | 5,864 |
| 609 | 同 | tóng | with / same as (formal equiv. of 和/跟) | 5,401 |
| 724 | 对于 | duìyú | regarding / with respect to | 4,373 |
| 799 | 替 | tì | for / on behalf of / instead of | 3,906 |
| 841 | 自 | zì | from / since (literary) | 3,743 |
| 1063 | 根据 | gēnjù | according to / based on | 2,813 |

---

### Category 6: Adverbs

Many high-frequency adverbs of modality, degree, and temporal reference are absent.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 172 | 将 | jiāng | will / shall (future marker, formal) | 24,946 |
| 218 | 肯定 | kěndìng | definitely / certainly | 18,531 |
| 336 | 真是 | zhēnshi | really is / it really is (emphatic) | 10,559 |
| 414 | 或许 | huòxǔ | perhaps / maybe | 8,315 |
| 470 | 甚至 | shènzhì | even / even to the point of | 7,100 |
| 565 | 有点 | yǒudiǎn | a little / somewhat | 5,897 |
| 643 | 曾 | céng | once / previously (literary 曾经) | 5,051 |
| 672 | 的确 | díquè | indeed / certainly (emphatic) | 4,803 |
| 744 | 不再 | bùzài | no longer / not anymore | 4,205 |
| 798 | 从没 | cóngméi | never (in the past) | 3,928 |
| 962 | 似乎 | sìhū | apparently / it seems | 3,321 |
| 1043 | 居然 | jūrán | unexpectedly / to one's surprise | 2,877 |
| 1064 | 几乎 | jīhū | almost / nearly | 2,815 |
| 1075 | 再次 | zàicì | once more / again | 2,792 |
| 1133 | 有时 | yǒushí | sometimes | 2,603 |

---

### Category 7: Colloquial Expressions and Everyday Vocabulary

These are words that appear heavily in spoken interaction, informal address, and casual conversation — precisely the register that subtitled film/TV corpus captures but formal HSK curricula underweight.

| Rank | Hanzi | Pinyin | English Gloss | WCount | Notes |
|---|---|---|---|---|---|
| 102 | 是的 | shìde | yes / that's right (spoken affirmation) | 44,210 | Basic affirmative; absent from HSK |
| 177 | 看看 | kànkan | to take a look / to try and see | 24,319 | Reduplication expressing tentative action |
| 192 | 抱歉 | bàoqiàn | sorry / I apologize | 21,563 | Basic apology; HSK has 对不起 but not this |
| 221 | 搞 | gǎo | to do / to make / to get (colloquial) | 18,263 | High-frequency colloquial verb |
| 222 | 棒 | bàng | great / awesome / excellent | 18,253 | Common praise adjective |
| 224 | 妈 | mā | mom (informal address) | 18,110 | HSK has 妈妈 but not the shortened form |
| 243 | 等等 | děngděng | wait a moment / hold on | 15,921 | Common conversational imperative |
| 251 | 伙计 | huǒji | buddy / pal / mate (colloquial) | 15,063 | Colloquial address term |
| 266 | 家伙 | jiāhuo | fellow / guy / this character (colloquial) | 13,846 | Colloquial reference to people |
| 277 | 担心 | dānxīn | to worry / to be anxious | 13,238 | Very common emotional state verb |
| 280 | 女孩 | nǚhái | girl / young woman | 13,197 | Basic demographic word, absent from HSK |
| 282 | 玩 | wán | to play / to have fun | 13,033 | Core leisure verb |
| 283 | 亲爱 | qīn'ài | dear / beloved (term of address) | 12,783 | Common affectionate address form |
| 296 | 宝贝 | bǎobèi | darling / sweetheart / treasure | 11,950 | Common term of endearment |
| 298 | 枪 | qiāng | gun / firearm | 11,850 | Very common noun |
| 337 | 女士 | nǚshì | Ms. / lady / madam | 10,544 | Basic honorific; HSK has 先生 but not this |
| 351 | 了解 | liǎojiě | to understand / to know about | 10,127 | Common cognitive verb |
| 378 | 爸 | bà | dad (informal address) | 9,154 | HSK has 爸爸 but not the shortened form |
| 400 | 兄弟 | xiōngdì | brothers / bro (colloquial address) | 8,631 | Common informal address |
| 405 | 拜托 | bàituō | please! / I beg you / come on | 8,456 | Common plea/request expression |
| 480 | 呆 | dāi | to stay / to be stuck / dull / dazed | 6,983 | Common colloquial verb/adjective |
| 496 | 律师 | lǜshī | lawyer / attorney | 6,747 | Common professional title |
| 511 | 疯 | fēng | crazy / insane / to go wild | 6,550 | Common colloquial intensifier |
| 514 | 猜 | cāi | to guess | 6,521 | Common cognitive verb |
| 518 | 妻子 | qīzi | wife | 6,494 | Basic kinship term |
| 525 | 案子 | ànzi | case (police/legal) | 6,413 | Common in dialogue |
| 537 | 考虑 | kǎolǜ | to consider / to think about | 6,295 | Common deliberative verb |
| 539 | 约会 | yuēhuì | date / appointment / to meet up | 6,267 | Common social activity |
| 550 | 丈夫 | zhàngfu | husband | 6,115 | Basic kinship term |
| 555 | 解释 | jiěshì | to explain | 6,088 | Common verb |
| 582 | 讨厌 | tǎoyàn | annoying / to dislike / ugh | 5,691 | Common emotive expression |
| 589 | 总统 | zǒngtǒng | president (of a country) | 5,549 | Common political title |
| 591 | 伤害 | shānghài | to hurt / to harm / injury | 5,536 | Common emotional/physical verb |
| 592 | 控制 | kòngzhì | to control / control | 5,535 | Common verb |
| 597 | 偷 | tōu | to steal / stealthily | 5,501 | Common verb |

---

### Category 8: Notable Content Words (Ranks 600–1200)

A selection of the most practically useful content words in this band.

| Rank | Hanzi | Pinyin | English Gloss | WCount |
|---|---|---|---|---|
| 608 | 昨晚 | zuówǎn | last night | 5,434 |
| 617 | 有趣 | yǒuqù | interesting / fun | 5,296 |
| 625 | 糟糕 | zāogāo | terrible / what a mess | 5,213 |
| 639 | 夫人 | fūren | madam / Mrs. (formal address) | 5,082 |
| 724 | 对于 | duìyú | regarding / as for | 4,373 |
| 762 | 有关 | yǒuguān | related to / concerning | 4,124 |
| 793 | 底 | dǐ | bottom / end / background | 3,950 |
| 823 | 否则 | fǒuzé | otherwise / or else | 3,796 |
| 851 | 任何人 | rènhérén | anyone / anybody | 3,668 |
| 862 | 原来 | yuánlái | originally / so that's how it is | 3,623 |
| 895 | 犯罪 | fànzuì | to commit a crime / crime | 3,554 |
| 901 | 未来 | wèilái | future / in the future | 3,534 |
| 941 | 研究 | yánjiū | research / to study | 3,421 |
| 962 | 似乎 | sìhū | apparently / it seems | 3,321 |
| 974 | 帮助 | bāngzhù | to help / assistance | 3,286 |
| 975 | 危险 | wēixiǎn | dangerous / danger | 3,284 |
| 994 | 其实 | qíshí | actually / in fact | 3,226 |
| 1026 | 警察 | jǐngchá | police / police officer | 2,942 |
| 1043 | 居然 | jūrán | unexpectedly / surprisingly | 2,877 |
| 1064 | 几乎 | jīhū | almost / nearly | 2,815 |
| 1126 | 明白 | míngbái | to understand / clear | 2,613 |
| 1184 | 情况 | qíngkuàng | situation / circumstances | 2,483 |
| 1196 | 感觉 | gǎnjué | feeling / to feel | 2,462 |
| 1262 | 帅 | shuài | handsome / cool | 2,327 |
| 1333 | 赛 | sài | competition / to compete | 2,116 |
| 1368 | 圣诞 | Shèngdàn | Christmas | 2,050 |
| 1660 | 不可思议 | bùkěsīyì | unbelievable / inconceivable | 1,754 |

---

## What HSK Systematically Underrepresents

### 1. Spoken discourse markers and interjections

HSK includes the most basic particles (的, 了, 吗, 呢, 吧, 啊) but omits the full inventory of oral fillers and acknowledgment particles (嗯, 哦, 嘿, 嗨, 噢, 呃, 嘛, 啦, 呀, 哇, 等等...). A learner who only knows HSK vocabulary will hear these constantly in speech and film but have no mental category for them. This is a major listening comprehension gap.

### 2. Compound demonstratives and determiner phrases

HSK has 这 and 那 but not the high-frequency fused forms 这个 (#54), 那个 (#108), 这种 (#256), 那种 (#785). In spoken Mandarin, 这个 and 那个 are used far more frequently than bare 这/那, and 那个 is ubiquitous as a hesitation placeholder. Excluding these creates a mismatch between what learners recognize in isolation and what they encounter in stream of speech.

### 3. Informal kinship and address forms

HSK includes 妈妈 and 爸爸 but not the shortened 妈 (#224) and 爸 (#378) which are how Chinese speakers actually address their parents. Similarly, 女孩 (#280) — a completely basic word — is absent, as are colloquial address terms like 宝贝 (#296), 伙计 (#251), 家伙 (#266), and 兄弟 (#400).

### 4. Classical/formal function words that appear in subtitled speech

A cluster of Wenyan (classical) function words — 之 (#245), 与 (#267), 以 (#281), 于 (#393), 而 (#112), 却 (#275) — appear constantly in modern formal speech, written captions, news subtitles, and even casual elevated register. These are essentially invisible to HSK learners despite being in the top 400 SUBTLEX words.

### 5. Colloquial expressive vocabulary

Basic expressive/emotional vocabulary is underrepresented: 抱歉 (#192, "sorry"), 棒 (#222, "great"), 担心 (#277, "worried"), 讨厌 (#582, "annoying"), 糟糕 (#625, "terrible"), 疯 (#511, "crazy"), 呆 (#480, "dazed/stuck"), 有趣 (#617, "interesting"). These are not slang — they are neutral colloquial adjectives used constantly in everyday speech.

### 6. Negation and modality combinations

Key negative-modal compounds — 不能 (#381), 无法 (#417), 是否 (#521), 不再 (#744), 从没 (#798) — are absent. Learners know 不 and 能 individually but are not explicitly taught the compound forms that carry distinct nuances.

### 7. The 之 group of literary locatives

之前 (#250, "before"), 之后 (#322, "after"), 之间 (#542, "between") are all absent. These are among the most common temporal and spatial reference expressions in both formal and semi-formal spoken Mandarin.

### 8. Ordinal numbers and sequence markers

第一 (#223), 第二 (#527), 第三 (#1037) are not in HSK despite being basic ordinal numbers. HSK covers 一, 二, 三 as cardinals but not the 第 + cardinal pattern.

---

## Internet / Youth Slang (Low SUBTLEX Rank, High Cultural Salience)

The SUBTLEX corpus (2010) predates most internet slang. The following terms are not in the top 2000 SUBTLEX words but have very high communicative value for contemporary learners:

| Hanzi | Pinyin | English Gloss | Notes |
|---|---|---|---|
| 哈哈 | hāhā | haha (laughter) | Universal digital-era expression |
| 牛 | niú | awesome / impressive | Very common praise (lit. "cow") |
| 厉害 | lìhai | impressive / formidable / intense | Common praise/exclamation |
| 随便 | suíbiàn | whatever / as you like | Common dismissive/casual response |
| 没事 | méishì | it's OK / never mind / no problem | Basic casual response |
| 算了 | suànle | forget it / let it go | Common conversational closer |
| 好吧 | hǎoba | OK then / fine / alright | Common grudging agreement |
| 加油 | jiāyóu | come on! / go for it! / keep at it | Universal encouragement |
| 靠 | kào | damn / shoot (mild expletive) | Common in youth speech |
| 666 | liù liù liù | "666" = impressive/skilled | Gaming/internet slang |
| 打卡 | dǎkǎ | to check in / clock in | Social media usage |
| 种草 | zhòngcǎo | to recommend (lit. "plant grass") | Social media consumption |
| 内卷 | nèijuǎn | involution / rat race | Common social commentary term |
| 躺平 | tǎngpíng | to lie flat / to opt out | Major youth culture concept |

---

## Suggested Next Steps for Curation

### Priority 1 — Add immediately (top 100 SUBTLEX missing, unambiguously useful)

These words are in the top 500 SUBTLEX and have no plausible reason for exclusion from a practical vocabulary list:

- **Particles/fillers:** 嗯, 哦, 嘿, 嗨, 嘛, 啦, 呀, 哇, 而已 — add as a "Discourse Markers" topic group at HSK 1/2 level
- **Compound demonstratives:** 这个, 那个, 这种, 一点, 很多 — add as high-priority HSK 1 entries with notes on their spoken-vs-written frequency
- **Shortened kinship terms:** 妈, 爸 — add alongside 妈妈/爸爸 at HSK 1
- **Basic emotive vocabulary:** 抱歉, 棒, 担心, 等等, 玩 — add at HSK 1/2
- **之前 / 之后 / 之间** — add at HSK 2/3 with note that these are formal counterparts to 以前/以后

### Priority 2 — Add with curation notes (frequent but register-specific)

- **Classical function words:** 之, 与, 以, 于, 而, 却, 将 — add at HSK 3 with a "formal/written" tag; the game can flag these as "appears in written Mandarin and elevated speech"
- **Conjunctions:** 而, 却, 不管, 否则, 以及, 即使, 既然, 无论 — add as an "Advanced Connectors" topic at HSK 3
- **Ordinal numbers:** 第一, 第二, 第三 — add at HSK 1/2

### Priority 3 — Consider adding with care

- **Colloquial address terms:** 伙计, 家伙, 兄弟, 宝贝 — useful for comprehension, but note their informal/gendered register in the English gloss
- **Discourse affirmatives/negatives:** 是的, 算了, 好吧, 没事 — consider as a "Common Responses" topic set
- **Interjections/expletives:** 该死, 混蛋, 他妈的 — present for comprehension at advanced levels with appropriate register labeling

### Priority 4 — New topic group: "Listening Comprehension Essentials"

The data suggest creating a dedicated topic category for words that are more critical for spoken comprehension than for written production. This group would include most of the Category 1 and 2 words above, and could be flagged differently in the drill interface (recognition-only, not production-required).

---

## Methodology Notes

- **SUBTLEX-CH source:** Cai, Q., & Brysbaert, M. (2010). SUBTLEX-CH: Chinese Word and Character Frequencies Based on Film Subtitles. *PLoS ONE, 5*(6), e10729. Data downloaded directly from Ghent University (file: `subtlexch131210.zip`, 99,121 entries, UTF-8).
- **Frequency rank** in this document = rank by WCount (raw token frequency) in the SUBTLEX-CH-WF+PoS combined file.
- **Proper noun filtering:** SUBTLEX-CH contains many film-specific Western personal names (杰克, 约翰, 汤姆, etc.) and foreign city names in the top 2000. These were excluded from gap analysis as non-representative of general vocabulary needs.
- **HSK vocab structure:** The JSON has 2,457 records but 257 are duplicates or variant forms (e.g., 一点儿 vs 一点). Cross-referencing was done on the `hanzi` field after deduplication (2,200 unique values).
- **Compound forms:** Many SUBTLEX top-2000 entries are compound forms of HSK words (e.g., 一个, 很多). Whether to treat these as "missing" vs "derivable" is a pedagogical choice; this report lists them as missing since they are not explicit entries in the JSON.
