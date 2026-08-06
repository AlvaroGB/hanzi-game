// Deterministic voice pick for example-sentence audio.
// Shared by runtime playback (src/minimal/audio.js) and the Grok bake script so a
// given sentence always uses the same native Mandarin voice whether it plays from
// a static MP3 or /api/tts.
//
// Grok's dedicated zh-CN voices — better pronunciation models for learners than
// the multilingual set. Yun's default 'eve' stays reserved for her chat persona.

export const SENTENCE_VOICES = [
  'jpi39icg', // Jian — male, young
  'd18jlf6v', // Hao  — female, young
  '33g9t0jl', // Xia  — female, middle-aged
];

export function voiceForSentence(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return SENTENCE_VOICES[Math.abs(h) % SENTENCE_VOICES.length];
}
