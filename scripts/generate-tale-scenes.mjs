#!/usr/bin/env node
/**
 * Tale scene illustrations — prompts + post-process for public/tales/*.webp
 *
 * Source art is produced externally (image model / design tool) as PNGs named
 * {storyId}.png in public/tales/_incoming/. This script converts them to webp
 * and reports any missing ids from stories.json.
 *
 * Usage:
 *   node scripts/generate-tale-scenes.mjs
 */
import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const talesDir = join(root, 'public', 'tales');
const incomingDir = join(talesDir, '_incoming');
const stories = JSON.parse(readFileSync(join(root, 'src', 'stories.json'), 'utf8'));

mkdirSync(talesDir, { recursive: true });
mkdirSync(incomingDir, { recursive: true });

/** @type {Record<string, string>} */
export const SCENE_PROMPTS = {
  breakfast: 'A warm morning kitchen in a Chinese home (早饭). Mother serves 包子 and 牛奶 to her son. Chinese characters on packaging or a wall calendar: 早饭, 牛奶. Residential blocks visible outside.',
  shop: 'A mother and daughter in a Chinese neighborhood 商店, examining cups. Shop sign 商店, price tag 十元, Chinese product labels on shelves.',
  weekend: 'A relaxed Chinese family weekend 周末 at home in a modern apartment. Poster or calendar with 周末, city balcony view, calm Saturday mood.',
  restaurant: 'Two friends at a Chinese 饭店 with red lanterns, round table, steam from 米饭 and tea. Menu board with 饭店 and dish names in Chinese.',
  'beijing-trip': 'Travelers in Beijing 北京 with suitcases. Station sign 北京站, grey-tile roofs and modern plaza, travel poster with 北京.',
  doctor: 'A Chinese clinic 医院 consultation. Wall signs 医院 and 挂号, bright clean interior, patient and doctor in everyday healthcare scene.',
  'school-morning': 'A rushed Chinese school morning: backpack by the door, sign 学校, clock near 八点, parent with lunch box in apartment hallway.',
  'weather-today': 'Two people at a Chinese apartment window watching 天气 outside — rooftops, phone or calendar showing weather in Chinese characters.',
  'phone-ball': 'Friends in a Chinese city 公园 with phone and basketball. Park sign 公园, residential towers, planning to play ball.',
  'weekend-plan': 'Friends at a Chinese café planning 周末 — menu with 咖啡, notebook titled 周末计划, urban terrace afternoon light.',
  'buy-clothes': 'A Chinese 服装店 with racks of clothes, sign 买衣服, size tags in Chinese, shopper checking a jacket.',
  'ask-directions': 'A visitor asking directions on a Chinese street — shop signs 商店 饭店, street plaque 路, bicycles, local pointing.',
  'job-search': 'Young person in China job hunting 找工作 — desk with 简历, posting board 招聘, focused hopeful study corner.',
  'caught-cold': 'Resting at home with a cold 感冒 in a Chinese apartment — blanket, tea labeled 茶, box 感冒药, soft afternoon light.',
  'trip-plan': 'Friends planning a China trip 旅行 — map 旅行计划, train ticket 车票, souvenirs on apartment table.',
};

const STYLE_SUFFIX = ' Soft illustrated storybook style, warm amber and cream palette, gentle watercolor-digital hybrid. Set in contemporary China with authentic Chinese details. Include readable simplified Chinese characters naturally in the scene — shop signs, menus, packaging, street plaques, or labels that fit the setting (e.g. 早饭, 商店, 医院). Wide 16:9 landscape composition. No English text, no watermarks, no logos.';

for (const story of stories) {
  const prompt = SCENE_PROMPTS[story.id];
  if (!prompt) console.warn(`Missing prompt for tale: ${story.id}`);
}

const incoming = existsSync(incomingDir) ? readdirSync(incomingDir).filter(f => f.endsWith('.png')) : [];
let converted = 0;
for (const file of incoming) {
  const id = file.replace(/\.png$/i, '');
  const src = join(incomingDir, file);
  const dest = join(talesDir, `${id}.webp`);
  await sharp(src).webp({ quality: 82 }).toFile(dest);
  converted++;
}

const missing = stories.filter(s => !existsSync(join(talesDir, `${s.id}.webp`)));
console.log(`\nConverted ${converted} incoming PNG(s) → webp.`);
if (missing.length) {
  console.log(`Missing scene art (${missing.length}):`);
  for (const s of missing) {
    console.log(`  ${s.id} — ${s.titleEn}`);
    console.log(`    ${(SCENE_PROMPTS[s.id] || '') + STYLE_SUFFIX}`);
  }
} else {
  console.log('All tale scene images present.');
}