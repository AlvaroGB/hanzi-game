import { renameSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';

export function detectSpeechBounds(absPath) {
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
  const trimStartSec = Math.max(0, (onsetMs - 30) / 1000);
  const trimEndSec = Math.min(durationSec, offsetMs / 1000);
  return {
    trimStartSec,
    trimDurationSec: Math.max(0.08, trimEndSec - trimStartSec),
  };
}

export function postprocessSpeechFile(
  absPath,
  {
    targetI = -18,
    truePeak = -1.5,
    loudnessRange = 11,
    padDuration = 0.12,
    sampleRate = 44100,
    bitrate = '128k',
  } = {}
) {
  const tempPath = `${absPath}.processed.mp3`;
  try {
    const bounds = detectSpeechBounds(absPath);
    const result = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-i', absPath,
        '-ss', bounds.trimStartSec.toFixed(3),
        '-t', bounds.trimDurationSec.toFixed(3),
        '-vn',
        '-ar', String(sampleRate),
        '-ac', '1',
        '-af', `loudnorm=I=${targetI}:TP=${truePeak}:LRA=${loudnessRange},apad=pad_dur=${padDuration}`,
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
