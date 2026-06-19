/**
 * Build a single scene prompt from a tale's actual dialogue.
 * Used by generate-tale-scenes.mjs so art tracks story content.
 */
const STYLE =
  'Soft storybook watercolor illustration, warm amber and cream palette, contemporary China, wide 16:9 landscape. No text, no letters, no numbers, no Chinese characters, no signs with writing, no watermarks.';

/** @param {{ id: string, titleEn: string, title: string, topic: string, sentences: {speaker:string, en:string, zh:string}[] }} story */
export function buildTalePrompt(story) {
  const speakers = [...new Set(story.sentences.map(s => s.speaker))];
  const cast = formatCast(speakers);
  const beats = pickVisualBeats(story);
  const setting = inferSetting(story);

  return [
    `Scene from the Chinese tale "${story.titleEn}" (${story.title}).`,
    `Characters: ${cast}.`,
    `Setting: ${setting}.`,
    `Show this moment: ${beats}`,
    STYLE,
  ].join(' ');
}

function formatCast(speakers) {
  if (speakers.length === 1) return speakers[0];
  if (speakers.length === 2) return `${speakers[0]} and ${speakers[1]}`;
  return `${speakers.slice(0, -1).join(', ')}, and ${speakers.at(-1)}`;
}

/** Pick 2–3 English lines that describe visible action/place/objects. */
function pickVisualBeats(story) {
  const scored = story.sentences.map((s, i) => ({
    i,
    en: s.en,
    score: visualScore(s.en, s.zh),
  }));
  scored.sort((a, b) => b.score - a.score);
  const picked = [];
  const used = new Set();
  for (const row of scored) {
    if (picked.length >= 3) break;
    if (row.score < 1 && picked.length >= 1) break;
    if (used.has(row.i)) continue;
    picked.push(row.en);
    used.add(row.i);
    // Also grab the next line if it's a direct continuation (dialogue pair)
    if (row.i + 1 < story.sentences.length && picked.length < 3) {
      const next = story.sentences[row.i + 1];
      if (!used.has(row.i + 1)) {
        picked.push(next.en);
        used.add(row.i + 1);
      }
    }
  }
  if (!picked.length) return story.sentences[0]?.en || story.titleEn;
  return picked.join(' ');
}

const PLACE_WORDS = /park|shop|store|school|home|kitchen|restaurant|hospital|clinic|office|station|airport|bank|café|cafe|apartment|classroom|mountain|train|plane|street|subway|hotel|park/i;
const OBJECT_WORDS = /cup|fish|rice|tea|milk|bun|ticket|phone|ball|basketball|cat|dog|soup|medicine|backpack|luggage|cake|dumpling|book|fruit|clothes|jacket|map|computer|desk|umbrella|rain|snow|cloud/i;
const ACTION_WORDS = /eat|drink|cook|buy|shop|study|walk|drive|fly|train|call|interview|sleep|play|hike|photo|direction|bargain|wait|help|carry|plan|travel|celebrate|feed/i;

function visualScore(en, zh) {
  let s = 0;
  if (PLACE_WORDS.test(en)) s += 3;
  if (OBJECT_WORDS.test(en)) s += 2;
  if (ACTION_WORDS.test(en)) s += 2;
  if (en.length < 120) s += 1;
  if (/[0-9]/.test(en) || /点|元|块|号/.test(zh)) s += 1;
  return s;
}

function inferSetting(story) {
  const text = story.sentences.map(s => s.en).join(' ').toLowerCase();
  const id = story.id;
  const topic = story.topic;

  if (/airport|plane|flight|fly/.test(text) || id.includes('flight')) return 'airport terminal';
  if (/train station|station/.test(text) || id === 'train-trip') return 'train station';
  if (/subway|direction/.test(text) || id === 'ask-directions') return 'city street near subway';
  if (/clinic|doctor|hospital|medicine/.test(text) || topic === 'health') return 'clinic or home care';
  if (/restaurant|eat|order/.test(text) && topic === 'food') return 'restaurant or home kitchen';
  if (/office|interview|manager|desk|company/.test(text) || topic === 'work') return 'office';
  if (/bank|passport|card/.test(text)) return 'bank';
  if (/park|hike|mountain/.test(text)) return 'park or mountain trail';
  if (/shop|store|buy|clothes|cup/.test(text) || topic === 'shopping') return 'shop or market';
  if (/school|class|classmate|teacher/.test(text)) return 'school';
  if (/cinema|movie/.test(text)) return 'cinema';
  if (/festival|dumpling|new year/.test(text)) return 'festive family home';
  if (/phone|call/.test(text)) return 'home or street';
  if (topic === 'family') return 'family home';
  if (topic === 'travel') return 'travel setting in China';
  if (topic === 'weather') return 'home by window on rainy or cold day';
  return 'everyday contemporary China';
}