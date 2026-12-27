#!/usr/bin/env node
/**
 * Tale scene illustrations — story-coherent prompts + PNG→webp conversion.
 *
 * Drop source art as {storyId}.png in public/tales/_incoming/, then:
 *   node scripts/generate-tale-scenes.mjs
 */
import sharp from 'sharp';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const talesDir = join(root, 'public', 'tales');
const incomingDir = join(talesDir, '_incoming');
const stories = JSON.parse(readFileSync(join(root, 'src', 'stories.json'), 'utf8'));

mkdirSync(talesDir, { recursive: true });
mkdirSync(incomingDir, { recursive: true });

const MIN_WEBP_BYTES = 10_000;

/** Prompts derived from each tale's speakers, setting, and key props — visual only, no readable text in image. */
export const SCENE_PROMPTS = {
  'micro-thanks':
    'A Chinese schoolgirl offering a cup of tea to a classmate in a sunny school courtyard. The classmate smiles and accepts the tea with thanks. Trees, school building in the background, friendly moment.',
  'micro-name':
    'A Chinese schoolboy introducing himself to his teacher at the classroom door. Boy with a school backpack smiling politely, teacher standing in the doorway welcoming him. Bright school corridor.',
  'micro-busy':
    'Two Chinese classmates busy studying at a table covered with open textbooks and notebooks, while a third classmate relaxes with a cup of tea in the background. Study room, afternoon light.',
  'micro-cafe':
    'Two young Chinese friends sitting at a small café table, one with a cup of tea and the other with a glass of water. Cozy café interior, warm light, friendly conversation.',
  'micro-bye':
    'Two Chinese classmates waving goodbye to each other on the way home from school at dusk. School backpacks, tree-lined street, warm evening sky, cheerful farewell.',
  breakfast:
    'A Chinese mother serves her young son breakfast in a bright morning kitchen. Steamed buns on a plate, a glass of milk, school backpack by the door. Morning sunlight, cozy apartment kitchen, about to leave for school.',
  shop:
    'A Chinese mother and young daughter in a small neighborhood shop, comparing two ceramic cups on a shelf — one large, one small. Daughter reaching for the smaller cup. Shelves of household goods, warm shop interior.',
  weekend:
    'Only a teenage brother and younger sister in a modern apartment living room. Tired brother slumped on sofa near a television; energetic sister points out the window at a sunny park. No parents in frame.',
  restaurant:
    'A Chinese father and young son at a round table in a busy local restaurant. Whole steamed fish and bowl of white rice on the table, teapot and water glass. Red paper lanterns, steam rising, hot summer evening.',
  'beijing-trip':
    'A Chinese father and teenage daughter at a home dining table planning a holiday. Two paper train tickets, open travel map, small suitcase nearby, photos of the Great Wall on a brochure — train trip, not airplane.',
  doctor:
    'A young student sitting in a Chinese clinic while a doctor in a white coat examines him with a stethoscope. Student looks unwell with a cold. Clean bright clinic room, medicine on the counter.',
  'school-morning':
    'A Chinese mother hurrying her sleepy son toward the apartment door for school. School backpack on the kitchen table, wall clock, morning light in the hallway, son grabbing the bag.',
  'weather-today':
    'Older brother and younger sister at an apartment window on a cold rainy day. Rain on the glass, sister holding an umbrella and shopping bag, brother gesturing toward car keys. Grey wet city outside.',
  'phone-ball':
    'A Chinese teenager at home watching television, holding a phone to his ear. Basketball and sneakers by the front door, afternoon light in the living room, about to meet a friend at school.',
  'weekend-plan':
    'Two school classmates at a shared desk studying hard for an exam — textbooks and notebooks open, pencils, NOT siblings. One glances toward a window with trees outside. School study room.',
  'buy-clothes':
    'A customer and shopkeeper in a Chinese clothing store. Customer holding a jacket up to the mirror, friendly bargaining gesture, clothing racks and folded garments around them.',
  'ask-directions':
    'A traveler with a small rolling suitcase asking a local pedestrian for directions on a Chinese city street. Subway entrance visible straight ahead, bicycles, urban sidewalk.',
  'job-search':
    'A job interview in a Chinese company office. Manager seated across a desk from a young applicant, resume papers on the desk, city view through window. Professional, hopeful atmosphere.',
  'caught-cold':
    'A Chinese mother caring for her son resting on a sofa with a cold. Son under a blanket holding his head, mother carrying a bowl of soup from the kitchen. Soft afternoon light, cozy apartment.',
  'trip-plan':
    'Two young friends at a café table planning a holiday trip. Open travel map, a small toy airplane, a passport and coffee cups on the table — airplane travel, not train.',
  'new-classmate':
    'Two Chinese students meeting on the first day of school near the school gate. Boy carrying a basketball, girl carrying a sketchbook, walking together toward classrooms, cheerful morning.',
  'at-the-park':
    'A Chinese mother and young son in a sunny city park. Flowers, people walking dogs in the background, a pretty cat sleeping under a tree, boy pointing excitedly at the cat, water bottle in mother bag.',
  'find-apartment':
    'A young renter touring a small clean apartment with a landlord. Wall-mounted air conditioner, tidy compact room, window view of trees and a distant subway entrance. Rental viewing moment.',
  'birthday-surprise':
    'Friends surprising a young woman with a birthday cake at a Chinese restaurant table. Warm evening group celebration, candles on cake, joyful friends gathered around.',
  'first-day-work':
    'First day at a Chinese office: a manager showing a new young employee to his desk with a ready computer. A colleague waves from the desk opposite. Open-plan office, morning light.',
  'train-trip':
    'A brother helping his sister with heavy luggage in a crowded Chinese high-speed train station. Train arriving on platform, paper tickets in hand — railway station, NOT airport.',
  'our-cat':
    'A Chinese mother and daughter feeding fish to their hungry cat in a cozy home kitchen. Cat eating eagerly from a bowl, warm domestic scene, family pet.',
  'weekend-hike':
    'Two friends hiking a Chinese mountain trail on a beautiful clear day. Dense green trees, a small stream beside the path, taking a photo at a scenic summit overlook.',
  'at-the-bank':
    'A young customer at a Chinese bank counter showing a passport to a clerk, cash being counted, bank card on the counter. Professional bank interior with queue ropes.',
  'cooking-dinner':
    'Chinese father and young son cooking dinner together in a home kitchen. Son washing vegetables in the sink, father stir-frying eggs in a wok, rice cooker steaming, two empty bowls waiting.',
  'movie-night':
    'Two friends standing outside a brightly lit cinema at dusk, each holding a cinema ticket. Glowing cinema entrance lights, evening sky, excited for movie night.',
  'lost-phone':
    'A young woman searching inside her handbag while a friend holds up his phone to call hers. Relief as the bag vibrates — urban street after eating out.',
  'spring-festival':
    'Chinese grandmother and young grandson wrapping dumplings together in a festive home kitchen. Red paper lanterns, traditional decorations without readable characters, warm family reunion atmosphere.',
  'call-home':
    'A young woman on the phone at a simple office desk, visual split with her elderly mother cooking in a cozy home kitchen and father watching television in the background. Family phone call mood.',
  'weekend-home':
    'Saturday morning: Chinese father and young son walking out the apartment door on a sunny day heading to shops. Through an open door, mother reads on the sofa inside. Father-son outing.',
  'school-day':
    'Two Chinese school friends with backpacks chatting in a school corridor before class. Classroom doors along the hall, morning sunlight, cheerful students heading to lessons.',
  'first-flight':
    'A Chinese mother and nervous young son at an airport terminal for his first airplane flight. Airplane visible through tall glass windows, boarding passes in hand, luggage, son looking up at the plane in wonder.',
};

const STYLE_SUFFIX =
  ' Soft illustrated storybook style, warm amber and cream palette, gentle watercolor-digital hybrid. Contemporary China setting. Wide 16:9 landscape composition. Pure visual storytelling only: NO text, NO letters, NO numbers, NO Chinese characters, NO signs with writing, NO labels, NO captions, NO watermarks, NO logos.';

for (const story of stories) {
  if (!SCENE_PROMPTS[story.id]) console.warn(`Missing prompt for tale: ${story.id}`);
}

const incoming = existsSync(incomingDir) ? readdirSync(incomingDir).filter(f => f.endsWith('.png')) : [];
let converted = 0;
const rejected = [];

for (const file of incoming) {
  const id = file.replace(/\.png$/i, '');
  const src = join(incomingDir, file);
  const dest = join(talesDir, `${id}.webp`);
  const srcBytes = statSync(src).size;
  if (srcBytes < MIN_WEBP_BYTES) {
    rejected.push({ id, reason: `source too small (${srcBytes} B)` });
    continue;
  }
  const tmp = `${dest}.tmp`;
  await sharp(src).webp({ quality: 82 }).toFile(tmp);
  const outBytes = statSync(tmp).size;
  if (outBytes < MIN_WEBP_BYTES) {
    rejected.push({ id, reason: `webp too small (${outBytes} B) — likely blank/black` });
    try { unlinkSync(tmp); } catch {}
    continue;
  }
  renameSync(tmp, dest);
  converted++;
}

if (rejected.length) {
  console.warn(`\nSkipped ${rejected.length} file(s) — regenerate source art:`);
  for (const { id, reason } of rejected) console.warn(`  ${id}: ${reason}`);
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

// Print full prompts for external image generation
if (process.argv.includes('--prompts')) {
  for (const s of stories) {
    console.log(`\n=== ${s.id} (${s.titleEn}) ===`);
    console.log((SCENE_PROMPTS[s.id] || '') + STYLE_SUFFIX);
  }
}