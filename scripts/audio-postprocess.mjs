import { renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';

export const SPEECH_POSTPROCESS_DEFAULTS = {
  targetI: -18,
  truePeak: -1.5,
  loudnessRange: 11,
  sampleRate: 44100,
  bitrate: '128k',
  startPadDuration: 0.035,
  endPadDuration: 0.06,
  fadeInDuration: 0.053,
  fadeOutDuration: 0.085,
  fadeInVoiceOverlap: 0.018,
  fadeOutVoiceOverlap: 0.03,
  highpassHz: 70,
  lowpassHz: 12500,
  denoiseReduction: 20,
  denoiseFloor: -40,
  denoiseResidualFloor: -48,
  denoiseAdaptivity: 0.5,
  denoiseGainSmooth: 6,
  speechLeadInMs: 45,
  speechTailMs: 35,
  minWordDuration: 0.3,
  minSentenceDuration: 0.54,
};

export function detectSpeechBounds(absPath, options = {}) {
  const {
    speechLeadInMs = SPEECH_POSTPROCESS_DEFAULTS.speechLeadInMs,
    speechTailMs = SPEECH_POSTPROCESS_DEFAULTS.speechTailMs,
  } = options;
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
    { encoding: null, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 128 * 1024 * 1024 }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffmpeg decode ${absPath}: ${(result.stderr || Buffer.from('')).toString('utf8').trim().slice(0, 400)}`);
  }

  const samples = new Float32Array(
    result.stdout.buffer,
    result.stdout.byteOffset,
    Math.floor(result.stdout.byteLength / 4)
  );
  const sampleRate = 16000;
  const frameSize = 80;
  const frameCount = Math.ceil(samples.length / frameSize);
  const rmsFrames = new Array(frameCount);
  let maxRms = 0;

  for (let frame = 0; frame < frameCount; frame += 1) {
    const start = frame * frameSize;
    const end = Math.min(samples.length, start + frameSize);
    let sumSquares = 0;
    for (let i = start; i < end; i += 1) sumSquares += samples[i] * samples[i];
    const rms = Math.sqrt(sumSquares / Math.max(1, end - start));
    rmsFrames[frame] = rms;
    if (rms > maxRms) maxRms = rms;
  }

  const threshold = Math.max(maxRms * 0.12, 0.0035);
  let onsetFrame = 0;
  while (onsetFrame < frameCount && rmsFrames[onsetFrame] < threshold) onsetFrame += 1;
  let offsetFrame = frameCount - 1;
  while (offsetFrame >= 0 && rmsFrames[offsetFrame] < threshold) offsetFrame -= 1;

  const durationSec = samples.length / sampleRate;
  if (offsetFrame < onsetFrame) {
    return { trimStartSec: 0, trimDurationSec: durationSec };
  }

  const onsetMs = onsetFrame * 5;
  const offsetMs = (offsetFrame + 1) * 5;
  const trimStartSec = Math.max(0, (onsetMs - speechLeadInMs) / 1000);
  const trimEndSec = Math.min(durationSec, (offsetMs + speechTailMs) / 1000);
  return {
    trimStartSec,
    trimDurationSec: Math.max(0.08, trimEndSec - trimStartSec),
  };
}

export function buildSpeechPostprocessFilter({
  trimStartSec = 0,
  targetI = SPEECH_POSTPROCESS_DEFAULTS.targetI,
  truePeak = SPEECH_POSTPROCESS_DEFAULTS.truePeak,
  loudnessRange = SPEECH_POSTPROCESS_DEFAULTS.loudnessRange,
  startPadDuration = SPEECH_POSTPROCESS_DEFAULTS.startPadDuration,
  endPadDuration = SPEECH_POSTPROCESS_DEFAULTS.endPadDuration,
  fadeInDuration = SPEECH_POSTPROCESS_DEFAULTS.fadeInDuration,
  fadeOutDuration = SPEECH_POSTPROCESS_DEFAULTS.fadeOutDuration,
  fadeInVoiceOverlap = SPEECH_POSTPROCESS_DEFAULTS.fadeInVoiceOverlap,
  fadeOutVoiceOverlap = SPEECH_POSTPROCESS_DEFAULTS.fadeOutVoiceOverlap,
  highpassHz = SPEECH_POSTPROCESS_DEFAULTS.highpassHz,
  lowpassHz = SPEECH_POSTPROCESS_DEFAULTS.lowpassHz,
  denoiseReduction = SPEECH_POSTPROCESS_DEFAULTS.denoiseReduction,
  denoiseFloor = SPEECH_POSTPROCESS_DEFAULTS.denoiseFloor,
  denoiseResidualFloor = SPEECH_POSTPROCESS_DEFAULTS.denoiseResidualFloor,
  denoiseAdaptivity = SPEECH_POSTPROCESS_DEFAULTS.denoiseAdaptivity,
  denoiseGainSmooth = SPEECH_POSTPROCESS_DEFAULTS.denoiseGainSmooth,
  minFinalDuration = 0.12,
  coreDurationSec,
}) {
  const speechEndSec = coreDurationSec + startPadDuration;
  const tailExtensionSec = Math.max(0, fadeOutDuration - fadeOutVoiceOverlap) + endPadDuration;
  const finalDurationSec = Math.max(
    minFinalDuration,
    speechEndSec + tailExtensionSec,
  );
  const padDurationSec = Math.max(tailExtensionSec, finalDurationSec - speechEndSec);
  const fadeOutStartSec = Math.max(0, speechEndSec - fadeOutVoiceOverlap);
  const startPadMs = Math.round(startPadDuration * 1000);
  const fadeInDurationSec = Math.max(fadeInDuration, startPadDuration + fadeInVoiceOverlap);

  return [
    `atrim=start=${trimStartSec.toFixed(3)}:duration=${coreDurationSec.toFixed(3)}`,
    'asetpts=PTS-STARTPTS',
    `highpass=f=${highpassHz}`,
    `lowpass=f=${lowpassHz}`,
    `afftdn=nr=${denoiseReduction}:nf=${denoiseFloor}:rf=${denoiseResidualFloor}:tn=1:tr=1:ad=${denoiseAdaptivity}:gs=${denoiseGainSmooth}`,
    `loudnorm=I=${targetI}:TP=${truePeak}:LRA=${loudnessRange}`,
    `adelay=${startPadMs}|${startPadMs}`,
    `apad=pad_dur=${padDurationSec.toFixed(3)}`,
    `atrim=duration=${finalDurationSec.toFixed(3)}`,
    `afade=t=in:st=0:d=${fadeInDurationSec.toFixed(3)}`,
    `afade=t=out:st=${fadeOutStartSec.toFixed(3)}:d=${fadeOutDuration.toFixed(3)}`,
  ].join(',');
}

export function postprocessSpeechFile(
  absPath,
  options = {}
) {
  const {
    sampleRate = SPEECH_POSTPROCESS_DEFAULTS.sampleRate,
    bitrate = SPEECH_POSTPROCESS_DEFAULTS.bitrate,
  } = options;
  const tempPath = `${absPath}.processed.mp3`;
  try {
    const bounds = detectSpeechBounds(absPath, options);
    const minFinalDuration = options.minFinalDuration
      ?? (/\/sentences\//.test(absPath)
        ? SPEECH_POSTPROCESS_DEFAULTS.minSentenceDuration
        : SPEECH_POSTPROCESS_DEFAULTS.minWordDuration);
    const filterGraph = buildSpeechPostprocessFilter({
      ...options,
      minFinalDuration,
      trimStartSec: bounds.trimStartSec,
      coreDurationSec: bounds.trimDurationSec,
    });
    const result = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-i', absPath,
        '-vn',
        '-ar', String(sampleRate),
        '-ac', '1',
        '-af', filterGraph,
        '-codec:a', 'libmp3lame',
        '-b:a', bitrate,
        tempPath,
      ],
      { encoding: 'utf8', stdio: 'pipe', maxBuffer: 128 * 1024 * 1024 }
    );
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`ffmpeg postprocess ${absPath}: ${(result.stderr || result.stdout || '').trim().slice(0, 400)}`);
    }
    renameSync(tempPath, absPath);
  } finally {
    rmSync(tempPath, { force: true });
  }
}
