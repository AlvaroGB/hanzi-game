// Tap-to-talk mic session shared by the pronunciation card and Tea House.
//
// Web Speech only — no browser speechSynthesis, no paid speech-to-text.
// The engine is unreliable: Brave exposes SpeechRecognition and then fails
// Google's backend with `network`; Chrome/Android end on the first pause;
// Safari/iOS (webkit) often ends immediately unless `continuous` is set, and
// a restart from `onend` is not a user gesture. Firefox has no constructor.
//
// Contract: once the learner taps, stay in "listening" until they have spoken,
// they tap again to stop, or a real error — which always surfaces a message.
// A premature `onend` / `no-speech` with nothing heard restarts a fresh
// instance. A burst of immediate deaths (the engine never actually ran) is
// itself an error and shows the unavailable message instead of flickering.

export const MIC_LOG = '[duomian mic]';

/** Ends this fast, this many times, with no speech → the engine is not running. */
export const RAPID_END_MS = 280;
export const RAPID_END_LIMIT = 3;

export const MIC_UNAVAILABLE =
  "Speech recognition isn't available in this browser — say it aloud, then rate yourself. Chrome and Edge can transcribe.";

export const MIC_UNAVAILABLE_TYPE =
  "Speech recognition isn't available in this browser. Type instead — Chrome and Edge can transcribe.";

export const MIC_PERMISSION =
  'Microphone permission is blocked. Allow the mic for this site, then try again.';

export const MIC_NO_DEVICE =
  'No microphone found. Check that a mic is connected, then try again.';

export function speechRecognitionCtor() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * Quirk family. iOS browsers are all WebKit, so they follow Safari even when
 * the UA says Chrome or Firefox. Brave is checked before Chrome because its
 * UA string is Chrome's.
 */
export function micBrowserFamily(nav = typeof navigator !== 'undefined' ? navigator : undefined) {
  if (!nav) return 'unknown';
  const ua = String(nav.userAgent || '');
  if (nav.brave) return 'brave';
  const iOS = /iPad|iPhone|iPod/.test(ua)
    || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
  if (iOS) return 'safari';
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) return 'safari';
  if (/Edg\//.test(ua)) return 'edge';
  if (/Android/.test(ua) && /Chrome\//.test(ua)) return 'android-chrome';
  if (/Chrome\//.test(ua) || /Chromium\//.test(ua)) return 'chrome';
  return 'other';
}

/** WebKit drops the session immediately when continuous is false. */
export function prefersContinuousRecognition(family) {
  return family === 'safari';
}

/**
 * @param {string} code SpeechRecognitionErrorEvent.error
 * @returns {{ fatal: boolean, message: string | null }}
 */
export function classifyMicError(code) {
  if (code === 'not-allowed' || code === 'service-not-allowed') {
    return { fatal: true, message: MIC_PERMISSION };
  }
  if (code === 'audio-capture') return { fatal: true, message: MIC_NO_DEVICE };
  if (code === 'network' || code === 'language-not-supported') {
    return { fatal: true, message: MIC_UNAVAILABLE };
  }
  return { fatal: false, message: null };
}

export function transcriptsFromEvent(event) {
  const results = event?.results;
  let text = '';
  let isFinal = false;
  let sawResult = false;
  const alternatives = [];
  const n = results?.length || 0;
  for (let i = 0; i < n; i++) {
    const result = results[i];
    sawResult = true;
    // Missing isFinal (test doubles, and engines that only emit finals) counts
    // as a finished utterance. Explicit false is an interim hypothesis.
    if (result?.isFinal !== false) isFinal = true;
    const alts = result?.length || 0;
    for (let j = 0; j < alts; j++) {
      const piece = result[j]?.transcript || '';
      if (j === 0) text += piece;
      if (piece) alternatives.push(piece);
    }
  }
  if (!sawResult) return { text: '', isFinal: false, alternatives };
  return { text: text.trim(), isFinal, alternatives };
}

/**
 * @param {object} [options]
 * @param {(on: boolean) => void} [options.onListening]
 * @param {(parsed: { text: string, isFinal: boolean, alternatives: string[] }) => void} [options.onTranscript]
 * @param {(message: string) => void} [options.onMessage]
 * @param {(info: { reason: string, code?: string }) => void} [options.onEnd]
 * @param {string} [options.family]
 * @param {new () => object} [options.Ctor]
 * @param {() => number} [options.now]
 * @param {(...args: unknown[]) => void} [options.log]
 * @returns {{ stop: (reason?: string) => void }}
 */
export function startMicSession(options = {}) {
  const {
    lang = 'zh-CN',
    maxAlternatives = 3,
    onListening,
    onTranscript,
    onMessage,
    onEnd,
    family = micBrowserFamily(),
    Ctor = speechRecognitionCtor(),
    now = () => Date.now(),
    log = (...args) => console.info(MIC_LOG, ...args),
  } = options;

  let stopped = false;
  let fatal = false;
  let heard = false;
  let ended = false;
  let generation = 0;
  let rec = null;
  let rapidEnds = 0;

  const finish = (reason, extra) => {
    if (ended) return;
    ended = true;
    stopped = true;
    onListening?.(false);
    onEnd?.({ reason, family, ...extra });
  };

  const fail = (message, reason, extra) => {
    if (ended) return;
    fatal = true;
    generation += 1;
    log('fail', reason, extra?.code || '', family);
    onMessage?.(message);
    const inst = rec;
    rec = null;
    finish(reason, extra);
    try { inst?.abort?.(); } catch { /* already dead */ }
    try { inst?.stop?.(); } catch { /* already dead */ }
  };

  function arm() {
    if (stopped || fatal || ended) return;
    if (!Ctor) {
      log('no SpeechRecognition', family);
      fail(
        options.unavailableMessage || MIC_UNAVAILABLE,
        'unavailable',
      );
      return;
    }
    const myGen = ++generation;
    let inst;
    try {
      inst = new Ctor();
    } catch (err) {
      log('constructor threw', family, err?.name || err);
      fail(options.unavailableMessage || MIC_UNAVAILABLE, 'unavailable');
      return;
    }
    rec = inst;
    const continuous = prefersContinuousRecognition(family);
    try {
      inst.lang = lang;
      inst.interimResults = true;
      inst.maxAlternatives = maxAlternatives;
      inst.continuous = continuous;
    } catch { /* some doubles are frozen; start() still runs */ }
    const armedAt = now();
    let settled = false;

    const handleEngineEnd = (source) => {
      if (settled || myGen !== generation || stopped || fatal || ended) return;
      settled = true;
      const lived = now() - armedAt;
      log('end', { source, heard, lived, family });
      if (heard) {
        finish('speech');
        return;
      }
      if (lived < RAPID_END_MS) rapidEnds += 1;
      else rapidEnds = 0;
      if (rapidEnds >= RAPID_END_LIMIT) {
        log('rapid end', family, rapidEnds);
        fail(options.unavailableMessage || MIC_UNAVAILABLE, 'unavailable');
        return;
      }
      log('restart', { family, lived, rapidEnds });
      arm();
    };

    inst.onresult = (event) => {
      if (myGen !== generation || stopped || fatal) return;
      const parsed = transcriptsFromEvent(event);
      if (!parsed.text) return;
      heard = true;
      rapidEnds = 0;
      log('result', { final: parsed.isFinal, chars: parsed.text.length, family });
      onTranscript?.(parsed);
    };

    inst.onerror = (event) => {
      if (myGen !== generation || stopped || fatal) return;
      const code = event?.error || 'unknown';
      log('error', code, family);
      const cls = classifyMicError(code);
      if (cls.fatal) {
        const message = (code === 'network' || code === 'language-not-supported')
          ? (options.unavailableMessage || cls.message)
          : cls.message;
        fail(message, 'error', { code });
        return;
      }
      if (code === 'aborted') return;
      // `no-speech` (and anything else non-fatal) usually arrives just before
      // onend. If a browser skips onend, restart once the current turn yields
      // so we don't leave the caption on with a dead engine.
      if (code === 'no-speech') {
        queueMicrotask(() => handleEngineEnd('no-speech'));
      }
    };

    inst.onend = () => handleEngineEnd('end');

    try {
      inst.start();
      onListening?.(true);
      log('start', { family, continuous, gen: myGen });
    } catch (err) {
      const name = err?.name || 'Error';
      log('start threw', name, family);
      const permission = name === 'NotAllowedError' || name === 'SecurityError';
      fail(
        permission ? MIC_PERMISSION : (options.unavailableMessage || MIC_UNAVAILABLE),
        permission ? 'error' : 'unavailable',
        { code: name },
      );
    }
  }

  if (!Ctor) {
    log('no SpeechRecognition', family);
    onMessage?.(options.unavailableMessage || MIC_UNAVAILABLE);
    finish('unavailable');
  } else {
    arm();
  }

  return {
    /** @param {'user' | 'speech'} [reason] */
    stop(reason = 'user') {
      if (stopped || ended) return;
      log('stop', reason, family);
      generation += 1;
      const inst = rec;
      rec = null;
      finish(reason === 'speech' ? 'speech' : 'user');
      try { inst?.abort?.(); } catch { /* already dead */ }
      try { inst?.stop?.(); } catch { /* already dead */ }
    },
  };
}
