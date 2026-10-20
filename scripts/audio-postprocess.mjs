import { renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';

export const SPEECH_POSTPROCESS_DEFAULTS = {
  sampleRate: 44100,
  bitrate: '128k',
  // Phones/Bluetooth drop the first 100–300 ms while the output route wakes.
  startPadDuration: 0.25,
  endPadDuration: 0.12,
  fadeInDuration: 0.004,
  fadeOutDuration: 0.008,
  highpassHz: 70,
  lowpassHz: 12500,
  denoiseReduction: 16,
  denoiseFloor: -42,
  denoiseResidualFloor: -52,
  denoiseAdaptivity: 0.5,
  denoiseGainSmooth: 6,
  boundaryThresholdFactor: 0.08,
  boundaryMinThreshold: 0.0025,
  maxStartSilenceDuration: 0.18,
  maxEndSilenceDuration: 0.16,
  trimLeadSafetyDuration: 0.02,
  trimTailSafetyDuration: 0.02,
};

export function probeDurationSec(absPath) {
  const result = spawnSync(
    'ffprobe',
    [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      absPath,
    ],
    { encoding: 'utf8', stdio: 'pipe', maxBuffer: 8 * 1024 * 1024 }
  );
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`ffprobe duration ${absPath}: ${(result.stderr || result.stdout || '').trim().slice(0, 400)}`);
  }
  const durationSec = parseFloat((result.stdout || '').trim());
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    throw new Error(`ffprobe duration ${absPath}: could not parse duration`);
  }
  return durationSec;
}

export function detectConservativeTrimWindow(absPath, options = {}) {
  const {
    highpassHz = SPEECH_POSTPROCESS_DEFAULTS.highpassHz,
    lowpassHz = SPEECH_POSTPROCESS_DEFAULTS.lowpassHz,
    denoiseReduction = SPEECH_POSTPROCESS_DEFAULTS.denoiseReduction,
    denoiseFloor = SPEECH_POSTPROCESS_DEFAULTS.denoiseFloor,
    denoiseResidualFloor = SPEECH_POSTPROCESS_DEFAULTS.denoiseResidualFloor,
    denoiseAdaptivity = SPEECH_POSTPROCESS_DEFAULTS.denoiseAdaptivity,
    denoiseGainSmooth = SPEECH_POSTPROCESS_DEFAULTS.denoiseGainSmooth,
    boundaryThresholdFactor = SPEECH_POSTPROCESS_DEFAULTS.boundaryThresholdFactor,
    boundaryMinThreshold = SPEECH_POSTPROCESS_DEFAULTS.boundaryMinThreshold,
    maxStartSilenceDuration = SPEECH_POSTPROCESS_DEFAULTS.maxStartSilenceDuration,
    maxEndSilenceDuration = SPEECH_POSTPROCESS_DEFAULTS.maxEndSilenceDuration,
    trimLeadSafetyDuration = SPEECH_POSTPROCESS_DEFAULTS.trimLeadSafetyDuration,
    trimTailSafetyDuration = SPEECH_POSTPROCESS_DEFAULTS.trimTailSafetyDuration,
  } = options;
  const analysisFilter = [
    `highpass=f=${highpassHz}`,
    `lowpass=f=${lowpassHz}`,
    `afftdn=nr=${denoiseReduction}:nf=${denoiseFloor}:rf=${denoiseResidualFloor}:tn=1:tr=1:ad=${denoiseAdaptivity}:gs=${denoiseGainSmooth}`,
  ].join(',');
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', absPath, '-af', analysisFilter, '-f', 'f32le', '-ac', '1', '-ar', '16000', 'pipe:1'],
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
  const frameSize = 80; // 5ms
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

  const inputDurationSec = samples.length / sampleRate;
  const threshold = Math.max(maxRms * boundaryThresholdFactor, boundaryMinThreshold);
  let onsetFrame = 0;
  while (onsetFrame < frameCount && rmsFrames[onsetFrame] < threshold) onsetFrame += 1;
  let offsetFrame = frameCount - 1;
  while (offsetFrame >= 0 && rmsFrames[offsetFrame] < threshold) offsetFrame -= 1;

  if (offsetFrame < onsetFrame) {
    return {
      inputDurationSec,
      trimStartSec: 0,
      trimEndSec: inputDurationSec,
    };
  }

  const onsetSec = onsetFrame * 0.005;
  const offsetSec = (offsetFrame + 1) * 0.005;
  const startSilenceSec = onsetSec;
  const endSilenceSec = Math.max(0, inputDurationSec - offsetSec);

  const trimStartSec = startSilenceSec > maxStartSilenceDuration
    ? Math.max(0, onsetSec - trimLeadSafetyDuration)
    : 0;
  const trimEndSec = endSilenceSec > maxEndSilenceDuration
    ? Math.min(inputDurationSec, offsetSec + trimTailSafetyDuration)
    : inputDurationSec;

  if (trimEndSec - trimStartSec < 0.12) {
    return {
      inputDurationSec,
      trimStartSec: 0,
      trimEndSec: inputDurationSec,
    };
  }

  return {
    inputDurationSec,
    trimStartSec,
    trimEndSec,
  };
}

export function buildSpeechPostprocessFilter({
  inputDurationSec,
  highpassHz = SPEECH_POSTPROCESS_DEFAULTS.highpassHz,
  lowpassHz = SPEECH_POSTPROCESS_DEFAULTS.lowpassHz,
  denoiseReduction = SPEECH_POSTPROCESS_DEFAULTS.denoiseReduction,
  denoiseFloor = SPEECH_POSTPROCESS_DEFAULTS.denoiseFloor,
  denoiseResidualFloor = SPEECH_POSTPROCESS_DEFAULTS.denoiseResidualFloor,
  denoiseAdaptivity = SPEECH_POSTPROCESS_DEFAULTS.denoiseAdaptivity,
  denoiseGainSmooth = SPEECH_POSTPROCESS_DEFAULTS.denoiseGainSmooth,
  startPadDuration = SPEECH_POSTPROCESS_DEFAULTS.startPadDuration,
  endPadDuration = SPEECH_POSTPROCESS_DEFAULTS.endPadDuration,
  fadeInDuration = SPEECH_POSTPROCESS_DEFAULTS.fadeInDuration,
  fadeOutDuration = SPEECH_POSTPROCESS_DEFAULTS.fadeOutDuration,
}) {
  const fadeOutStart = Math.max(0, Number(inputDurationSec) - fadeOutDuration);
  return [
    `atrim=duration=${Number(inputDurationSec).toFixed(3)}`,
    'asetpts=PTS-STARTPTS',
    `afftdn=nr=${denoiseReduction}:nf=${denoiseFloor}:rf=${denoiseResidualFloor}:tn=1:tr=1:ad=${denoiseAdaptivity}:gs=${denoiseGainSmooth}`,
    fadeInDuration > 0 ? `afade=t=in:st=0:d=${fadeInDuration}` : null,
    fadeOutDuration > 0 ? `afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeOutDuration}` : null,
    startPadDuration > 0 ? `adelay=${Math.round(startPadDuration * 1000)}:all=1` : null,
    endPadDuration > 0 ? `apad=pad_dur=${endPadDuration}` : null,
  ].filter(Boolean).join(',');
}

export function postprocessSpeechFile(absPath, options = {}) {
  const {
    sampleRate = SPEECH_POSTPROCESS_DEFAULTS.sampleRate,
    bitrate = SPEECH_POSTPROCESS_DEFAULTS.bitrate,
  } = options;
  const tempPath = `${absPath}.processed.mp3`;
  try {
    const inputDurationSec = probeDurationSec(absPath);
    const filterGraph = buildSpeechPostprocessFilter({
      ...options,
      inputDurationSec,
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
