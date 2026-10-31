/* @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MIC_NO_DEVICE,
  MIC_PERMISSION,
  MIC_UNAVAILABLE,
  MIC_UNAVAILABLE_TYPE,
  classifyMicError,
  micBrowserFamily,
  prefersContinuousRecognition,
  speechRecognitionCtor,
  startMicSession,
} from './micSession.js';

class FakeRecognition {
  static instances = [];
  constructor() {
    this.lang = '';
    this.continuous = false;
    this.interimResults = false;
    this.maxAlternatives = 1;
    this.onresult = null;
    this.onerror = null;
    this.onend = null;
    this.start = vi.fn();
    this.stop = vi.fn();
    this.abort = vi.fn();
    FakeRecognition.instances.push(this);
  }
}

function last() {
  return FakeRecognition.instances[FakeRecognition.instances.length - 1];
}

afterEach(() => {
  FakeRecognition.instances = [];
  delete window.SpeechRecognition;
  delete window.webkitSpeechRecognition;
});

describe('micBrowserFamily', () => {
  it('classifies the browsers the mic has to support', () => {
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 Chrome/120.0', brave: {} })).toBe('brave');
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 Firefox/120.0' })).toBe('firefox');
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit Chrome/120' })).toBe('safari');
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 (Macintosh) AppleWebKit Version/17 Safari/605' })).toBe('safari');
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 Chrome/120.0 Edg/120.0' })).toBe('edge');
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/120.0 Mobile' })).toBe('android-chrome');
    expect(micBrowserFamily({ userAgent: 'Mozilla/5.0 Chrome/120.0 Safari/537' })).toBe('chrome');
    expect(prefersContinuousRecognition('safari')).toBe(true);
    expect(prefersContinuousRecognition('chrome')).toBe(false);
    expect(prefersContinuousRecognition('android-chrome')).toBe(false);
    expect(prefersContinuousRecognition('edge')).toBe(false);
    expect(prefersContinuousRecognition('brave')).toBe(false);
  });
});

describe('classifyMicError', () => {
  it('names permission, missing mic, and backend failures', () => {
    expect(classifyMicError('not-allowed').message).toBe(MIC_PERMISSION);
    expect(classifyMicError('service-not-allowed').message).toBe(MIC_PERMISSION);
    expect(classifyMicError('audio-capture').message).toBe(MIC_NO_DEVICE);
    expect(classifyMicError('network').message).toBe(MIC_UNAVAILABLE);
    expect(classifyMicError('no-speech').fatal).toBe(false);
    expect(classifyMicError('aborted').fatal).toBe(false);
  });
});

describe('startMicSession', () => {
  it('goes straight to the unavailable message when there is no constructor', () => {
    const onMessage = vi.fn();
    const onEnd = vi.fn();
    const log = vi.fn();
    startMicSession({ Ctor: null, family: 'firefox', onMessage, onEnd, log });
    expect(onMessage).toHaveBeenCalledWith(MIC_UNAVAILABLE);
    expect(onEnd).toHaveBeenCalledWith(expect.objectContaining({ reason: 'unavailable' }));
    expect(log).toHaveBeenCalledWith('no SpeechRecognition', 'firefox');
  });

  it('uses the typing message when the caller asks for it', () => {
    const onMessage = vi.fn();
    startMicSession({
      Ctor: null,
      family: 'firefox',
      unavailableMessage: MIC_UNAVAILABLE_TYPE,
      onMessage,
      onEnd: () => {},
      log: () => {},
    });
    expect(onMessage).toHaveBeenCalledWith(MIC_UNAVAILABLE_TYPE);
  });

  it('restarts when the engine ends before any speech', () => {
    const listening = [];
    const log = vi.fn();
    startMicSession({
      Ctor: FakeRecognition,
      family: 'chrome',
      onListening: (on) => listening.push(on),
      onMessage: () => {},
      onEnd: () => {},
      log,
    });
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(last().continuous).toBe(false);
    expect(listening).toEqual([true]);
    last().onend();
    expect(FakeRecognition.instances).toHaveLength(2);
    expect(listening).toEqual([true, true]);
    expect(log).toHaveBeenCalledWith('restart', expect.objectContaining({ family: 'chrome' }));
  });

  it('keeps Safari continuous so a pause does not drop the session', () => {
    startMicSession({
      Ctor: FakeRecognition,
      family: 'safari',
      onListening: () => {},
      onMessage: () => {},
      onEnd: () => {},
      log: () => {},
    });
    expect(last().continuous).toBe(true);
    expect(last().interimResults).toBe(true);
  });

  it('does not restart after speech has been heard', () => {
    const onEnd = vi.fn();
    startMicSession({
      Ctor: FakeRecognition,
      family: 'android-chrome',
      onListening: () => {},
      onTranscript: () => {},
      onMessage: () => {},
      onEnd,
      log: () => {},
    });
    last().onresult({ results: [[{ transcript: '你好' }]] });
    last().onend();
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(onEnd).toHaveBeenCalledWith(expect.objectContaining({ reason: 'speech' }));
  });

  it('shows the unavailable message on network and does not restart', () => {
    const onMessage = vi.fn();
    const onEnd = vi.fn();
    startMicSession({
      Ctor: FakeRecognition,
      family: 'brave',
      onListening: () => {},
      onMessage,
      onEnd,
      log: () => {},
    });
    last().onerror({ error: 'network' });
    last().onend();
    expect(onMessage).toHaveBeenCalledWith(MIC_UNAVAILABLE);
    expect(onEnd).toHaveBeenCalledWith(expect.objectContaining({ reason: 'error', code: 'network' }));
    expect(FakeRecognition.instances).toHaveLength(1);
  });

  it('shows the permission message and does not restart', () => {
    const onMessage = vi.fn();
    startMicSession({
      Ctor: FakeRecognition,
      family: 'chrome',
      onListening: () => {},
      onMessage,
      onEnd: () => {},
      log: () => {},
    });
    last().onerror({ error: 'not-allowed' });
    last().onend();
    expect(onMessage).toHaveBeenCalledWith(MIC_PERMISSION);
    expect(FakeRecognition.instances).toHaveLength(1);
  });

  it('shows the no-mic message', () => {
    const onMessage = vi.fn();
    startMicSession({
      Ctor: FakeRecognition,
      family: 'edge',
      onListening: () => {},
      onMessage,
      onEnd: () => {},
      log: () => {},
    });
    last().onerror({ error: 'audio-capture' });
    expect(onMessage).toHaveBeenCalledWith(MIC_NO_DEVICE);
  });

  it('treats a burst of immediate ends as the engine being unavailable', () => {
    const onMessage = vi.fn();
    const onEnd = vi.fn();
    startMicSession({
      Ctor: FakeRecognition,
      family: 'brave',
      onListening: () => {},
      onMessage,
      onEnd,
      log: () => {},
      now: () => 1_000,
    });
    last().onend();
    last().onend();
    last().onend();
    expect(onMessage).toHaveBeenCalledWith(MIC_UNAVAILABLE);
    expect(onEnd).toHaveBeenCalledWith(expect.objectContaining({ reason: 'unavailable' }));
  });

  it('still restarts a normal silence timeout well past the first pause', () => {
    let clock = 10_000;
    startMicSession({
      Ctor: FakeRecognition,
      family: 'chrome',
      onListening: () => {},
      onMessage: () => {},
      onEnd: () => {},
      log: () => {},
      now: () => clock,
    });
    clock = 18_000;
    last().onend();
    expect(FakeRecognition.instances).toHaveLength(2);
  });

  it('a user stop does not restart when onend follows', () => {
    const onEnd = vi.fn();
    const session = startMicSession({
      Ctor: FakeRecognition,
      family: 'chrome',
      onListening: () => {},
      onMessage: () => {},
      onEnd,
      log: () => {},
    });
    const inst = last();
    session.stop();
    inst.onend();
    inst.onerror({ error: 'aborted' });
    expect(FakeRecognition.instances).toHaveLength(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledWith(expect.objectContaining({ reason: 'user' }));
  });

  it('maps a thrown NotAllowedError on start to the permission message', () => {
    class Denied {
      start() { const err = new Error('nope'); err.name = 'NotAllowedError'; throw err; }
    }
    const onMessage = vi.fn();
    startMicSession({
      Ctor: Denied,
      family: 'safari',
      onListening: () => {},
      onMessage,
      onEnd: () => {},
      log: () => {},
    });
    expect(onMessage).toHaveBeenCalledWith(MIC_PERMISSION);
  });

  it('restarts on no-speech when the engine never fires onend', async () => {
    startMicSession({
      Ctor: FakeRecognition,
      family: 'android-chrome',
      onListening: () => {},
      onMessage: () => {},
      onEnd: () => {},
      log: () => {},
    });
    last().onerror({ error: 'no-speech' });
    await Promise.resolve();
    expect(FakeRecognition.instances).toHaveLength(2);
  });

  it('reads the constructor from window at call time', () => {
    expect(speechRecognitionCtor()).toBeNull();
    window.webkitSpeechRecognition = FakeRecognition;
    expect(speechRecognitionCtor()).toBe(FakeRecognition);
  });
});
