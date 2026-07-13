// ── Tone Gym: "how to make this sound" debrief copy ─────────────────────────
// Plain-language pronunciation coaching shown in the Tone Gym drill RIGHT AFTER
// a learner answers a sound-contrast or tone question. Each guide teaches the
// physical mechanics of the Mandarin sound they were just tested on — where the
// tongue, lips, and breath go — in everyday words a zero-linguistics adult can
// feel in their own mouth. No jargon; every tip anchors to an English word or a
// real-world action.
//
// Consumed by the debrief panel in src/minimal/ToneGym.jsx. Keys map 1:1 to the
// Tone Gym contrast sets (SOUND_SETS ids in src/constants/toneDrills.js) and to
// the four tones plus the neutral tone (0).

// One plain-language guide per Tone Gym sound-contrast set (keys = SOUND_SETS ids).
export const SOUND_GUIDES = {
  // ── Initials: puff-of-air pairs ──────────────────────────────────────────
  'b-p':
    'Both start with your lips pressed shut, like the start of "boy" and "pie." The only difference is breath: for p, a strong puff bursts out; for b, almost none. Hold a hand in front of your mouth — p flaps it, b barely stirs the air.',
  'd-t':
    'Both tap the tongue behind your top teeth, like "dog" and "toy." For t, a hard puff of air follows; for d, the puff is tiny. Dangle a strip of paper at your lips: t makes it jump, d leaves it still.',
  'g-k':
    'Both catch the sound at the back of your throat, like "go" and "kite." For k, a big puff of air escapes; for g, hardly any. Feel it with your palm near your mouth — k pushes warm air out, g stays quiet.',
  'j-q':
    'Both are the "smiling" sounds: lips spread a little, tongue flat and forward, like the "j" in "jeep" and the "ch" in "cheese." The difference is the puff — q sends a strong burst of air out, j almost none. Same smile, one just breathes harder.',
  'zh-ch':
    'For both, curl your tongue tip up and back toward the roof of your mouth, like the American "r." The difference is the puff of air: ch shoves out a strong burst, zh barely any. Same curled tongue, ch just breathes hard.',
  'z-c':
    'For both, put your tongue tip down near your front teeth, like the "ds" in "kids" and the "ts" in "cats." The split is breath: c pushes a hard puff out, z stays soft with almost none. Same tongue spot, c just adds the puff.',
  's-sh':
    'Both are hissing sounds, but the tongue sits in different places. For s, the tongue tip is down near your front teeth (a plain "sss," like a snake). For sh, curl it up and back toward the roof of your mouth — the softer "shush" you use to quiet a baby.',
  'n-l':
    'Both touch the tongue behind your top teeth, like "no" and "low." For n, the sound hums out through your nose — pinch your nose and it chokes off. For l, air slides around the sides of your tongue and your nose stays open.',

  // ── Initials: same-air, different-tongue pairs ───────────────────────────
  'j-zh':
    'Both come with no puff of air; what changes is the tongue. For j, keep it flat and forward with lips slightly smiling (like starting to say "ye"). For zh, curl the tongue tip up and back toward the roof of your mouth, like the American "r."',
  'q-ch':
    'Both send out a strong puff of air; the tongue is what differs. For q, tongue flat and forward, lips spread in a little smile (a light "ch" as in "cheese"). For ch, curl the tongue tip up and back toward the roof of your mouth.',
  'x-sh':
    'Both hiss, but from different tongue spots. For x, tongue flat and forward, lips smiling — a light, bright "sh" almost like "she." For sh, curl the tongue tip up and back toward the roof of your mouth for a fuller, darker "shh."',
  'zh-z':
    'Both skip the puff of air; only the tongue moves. For zh, curl the tip up and back toward the roof of your mouth, like the American "r." For z, drop the tip down against your front teeth, like the "ds" in "kids."',
  'ch-c':
    'Both blast out a strong puff of air; the tongue differs. For ch, curl the tip up and back toward the roof of your mouth. For c, drop it down against your front teeth, like the "ts" in "cats."',

  // ── Initials: other confusable pairs ─────────────────────────────────────
  'h-f':
    'For h, push air out from the back of your throat with your mouth open — a breathy scrape, like fogging up a mirror. For f, rest your top teeth on your lower lip and blow, exactly like "fun." One is throat and open mouth; the other is teeth on lip.',
  'r-l':
    'For r, curl your tongue tip up and back toward the roof of your mouth without touching, like the American "r" in "run." For l, press the tip flat against the ridge behind your top teeth, like "love." One hovers curled back, the other taps the front.',
  'm-n':
    'Both hum through your nose, but the lips and tongue differ. For m, close your lips together, like "moon." For n, open your lips and touch your tongue behind your top teeth, like "noon." Lips shut versus tongue up — that\'s the whole difference.',
  'm-b':
    'Both start with your lips pressed shut. For m, the sound hums out through your nose while your lips stay closed a beat longer (like "moon"). For b, the lips pop open with no nose hum at all, like "boy." Pinch your nose: m gets stuck, b is fine.',
  'f-b':
    'For f, rest your top teeth on your lower lip and blow a steady stream, like "fun." For b, press both lips together and pop them open, like "boy." Teeth-on-lip breath versus a lips-together pop.',
  'r-zh':
    'Both curl the tongue tip up and back toward the roof of your mouth. For r, let the sound flow smoothly with no puff, like the American "r." For zh, briefly touch that spot and release with a little catch, like the "j" in "jug." One glides, the other clicks off.',

  // ── Finals: front-tongue vs. back-of-throat -ng pairs ────────────────────
  'an-ang':
    'Both start with "ah." For -an, finish with your tongue tip up behind your top teeth and your mouth fairly closed — "ahn," like "on" said crisply. For -ang, leave your mouth open and let the sound ring in your throat — "ahng," like the "ong" in "song" but with an "ah."',
  'en-eng':
    'Both start with a soft "uh." For -en, close toward the front with your tongue tip up behind your teeth — "un," like the end of "broken." For -eng, keep your mouth open and let it hum from the back of your throat — "ung," like "sung."',
  'in-ing':
    'Both start with "ee." For -in, close it off at the front with your tongue behind your top teeth — like "seen." For -ing, let the back of your tongue lift and hum in your throat — exactly like "sing." Front and closed versus back and ringing.',
  'ian-iang':
    'Both begin "yeh." For -ian, end with your tongue up front and mouth nearly closed — "yen," like the currency. For -iang, drop the jaw open and ring it from the throat — "yahng," like "yong" with a wide "ah." Front-closed versus open-throat.',

  // ── Finals: vowel-shape pairs ────────────────────────────────────────────
  'u-v':
    'For u ("oo"), round your lips like blowing out a candle and pull your tongue back, like "moon." For ü, first say "ee" — then, keeping your tongue frozen right there, round your lips like you\'re about to whistle. Same tongue as "ee," but with puckered lips.',
  'ao-ou':
    'For -ao, say "ow" like "cow," then glide your lips into a small round — "ah-oo." For -ou, say "oh" like "go," lips already rounding — "oh-oo." One opens wide first, the other starts rounded.',
  'i-retroflex':
    'After j, q, or x the "i" is a clear, bright "ee," like "see." After zh, ch, sh, r, z, or c, s there is no "ee" at all — your tongue just stays parked where the consonant was and buzzes, a dull "zzz" hum. Bright "ee" versus flat buzz.',
  'e-o':
    'For -e (as in "ge"), keep your lips relaxed and flat and make a mid "uh," like the "u" in "duh." For -uo, round your lips and say "waw," like "war" without the r. Flat lips versus rounded lips is the tell.',
  'ie-ue':
    'Both end in a short "eh." For -ie, start from an "ee" with flat, smiling lips — "yeh," like "yes." For -üe, start that same "eh" from rounded whistle-lips (the "ü" shape) — round your lips first, then open to "eh." Flat-lip start versus rounded-lip start.',
};

// One guide per tone. Pitch/melody described physically & relatably (no mouth
// position — tones are about pitch). Key 0 = the light "neutral" tone (2nd half
// of some tone pairs): quick, soft, unstressed, no clear pitch.
export const TONE_GUIDES = {
  1: 'Hold one steady, high note — flat and level, no rising or falling. Think of singing a single sustained "laa," or the long "aaah" you make for a doctor. Start high and keep it perfectly even to the end.',
  2: 'Slide your pitch upward, low to high. It\'s the exact rise your voice makes at the end of a surprised "what?" or "huh?" Start lower and lift the pitch as you go.',
  3: 'Dip your pitch down low, then let it come back up — a scooping "well…?" or a puzzled "hmmm?" It sits at the bottom of your voice. In fast speech it often just stays low without the rise.',
  4: 'Drop your pitch sharply from high straight down, firm and quick. It\'s the punch of a curt "No!" or "Stop!" Start high and let it fall hard, like stamping a foot.',
  0: 'Say it light, short, and soft — no real pitch at all, just a quick unstressed tag tossed onto the end of the word. Like the casual "a" in "a lot," gone in an instant.',
};
