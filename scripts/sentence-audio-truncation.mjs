// Shared guard for the stored Grok sentence bake scripts.
//
// Grok occasionally returns only the first syllable or two of a sentence, or a
// short burst with no speech. Same idea as looksTruncated in api/_ai/tts.js,
// with a floor so short bursts are caught too:
//   - 4+ hanzi: duration must be >= max(0.5, 0.12 * hanziCount) seconds
//   - shorter lines: duration must be >= 0.35 seconds
// An unreadable / empty MP3 counts as truncated.
import { spawnSync } from 'child_process';

export const TTS_TRUNCATION_ATTEMPTS = 3;

export function hanziCount(text) {
  return (String(text || '').match(/[\u3400-\u9fff]/g) || []).length;
}

export function minSentenceDurationSec(text) {
  const n = hanziCount(text);
  return n >= 4 ? Math.max(0.5, 0.12 * n) : 0.35;
}

export function probeMp3DurationSec(absPath) {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', absPath],
    { encoding: 'utf8', stdio: 'pipe' },
  );
  if (r.status !== 0) return null;
  const d = parseFloat(String(r.stdout || '').trim());
  return Number.isFinite(d) && d > 0 ? d : null;
}

export function looksTruncatedFile(absPath, text) {
  const d = probeMp3DurationSec(absPath);
  if (d == null) return true;
  return d < minSentenceDurationSec(text);
}

// Native zh-CN voices, same set as voiceForSentence.
export const STORED_SENTENCE_VOICES = ['jpi39icg', 'd18jlf6v', '33g9t0jl'];

// Primary voice first, then the other native Chinese voices.
export function voicesWithFallback(primary) {
  return [primary, ...STORED_SENTENCE_VOICES.filter((v) => v !== primary)];
}
