/* global Buffer */
import { describe, it, expect } from "vitest";
import { padMp3Head, padMp3Tail } from "./tts.js";

const MPEG1 = Buffer.from([0xff, 0xfb, 0xb4, 0xc4]);
// C4, not 84: MPEG-2 bitrate index 12 is 128 kbps @ 24 kHz → 384-byte frames.
const MPEG2 = Buffer.from([0xff, 0xf3, 0xc4, 0xc4]);

function frames(header, frameLen, count) {
  const buf = Buffer.alloc(frameLen * count);
  for (let i = 0; i < count; i++) header.copy(buf, i * frameLen);
  return buf;
}

const mpeg1 = frames(MPEG1, 576, 2);

describe("padMp3Tail", () => {
  it("appends seven silent 576-byte MPEG-1 frames", () => {
    const out = padMp3Tail(mpeg1);
    expect(out.length).toBe(mpeg1.length + 7 * 576);
    for (let n = 0; n < 7; n++) {
      const frame = out.subarray(mpeg1.length + n * 576, mpeg1.length + (n + 1) * 576);
      expect([...frame.subarray(0, 3)]).toEqual([0xff, 0xfb, 0xb4]);
      expect(frame.subarray(4).every((b) => b === 0)).toBe(true);
    }
  });

  it("appends seven 384-byte MPEG-2 frames", () => {
    const mpeg2 = frames(MPEG2, 384, 2);
    const out = padMp3Tail(mpeg2);
    expect(out.length).toBe(mpeg2.length + 7 * 384);
    for (let n = 0; n < 7; n++) {
      const frame = out.subarray(mpeg2.length + n * 384, mpeg2.length + (n + 1) * 384);
      expect([...frame.subarray(0, 3)]).toEqual([0xff, 0xf3, 0xc4]);
    }
  });

  it("pads the same MPEG-1 audio behind a 10-byte ID3v2.3 header of size 0", () => {
    const id3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const tagged = padMp3Tail(Buffer.concat([id3, mpeg1]));
    expect(tagged.subarray(10).equals(padMp3Tail(mpeg1))).toBe(true);
  });

  it("returns non-mp3 and empty buffers unchanged", () => {
    const hello = Buffer.from("hello");
    const empty = Buffer.alloc(0);
    expect(padMp3Tail(hello)).toBe(hello);
    expect(padMp3Tail(empty)).toBe(empty);
  });
});

// Marker bytes so a zero-bodied silent frame can't pass as the original audio.
function marked(header, frameLen, count) {
  const buf = frames(header, frameLen, count);
  for (let i = 0; i < count; i++) {
    buf[i * frameLen + 4] = 0xa5;
    buf[i * frameLen + frameLen - 1] = 0x5a;
  }
  return buf;
}

function expectLeadIn(input, header, frameLen, spf, sr) {
  const out = padMp3Head(input);
  const added = out.length - input.length;
  expect(added % frameLen).toBe(0);
  const n = added / frameLen;
  const frameDur = spf / sr;
  const silenceDur = (n * spf) / sr;
  expect(silenceDur).toBeGreaterThanOrEqual(0.25);
  expect(silenceDur).toBeLessThan(0.25 + frameDur);
  for (let i = 0; i < n; i++) {
    const frame = out.subarray(i * frameLen, (i + 1) * frameLen);
    expect(frame.subarray(0, 4).equals(header)).toBe(true);
    expect(frame.subarray(4).every((b) => b === 0)).toBe(true);
  }
  expect(out.subarray(added).equals(input)).toBe(true);
}

describe("padMp3Head", () => {
  it("prepends ~250 ms of silence to an MPEG-1 48 kHz 192 kbps stream", () => {
    expectLeadIn(marked(MPEG1, 576, 2), MPEG1, 576, 1152, 48000);
  });

  it("prepends ~250 ms of silence to an MPEG-2 24 kHz 128 kbps stream", () => {
    expectLeadIn(marked(MPEG2, 384, 2), MPEG2, 384, 576, 24000);
  });

  it("keeps an ID3v2 tag at byte 0 and inserts silence after it", () => {
    const id3 = Buffer.from([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
    const audio = marked(MPEG1, 576, 2);
    const tagged = Buffer.concat([id3, audio]);
    const out = padMp3Head(tagged);
    const added = out.length - tagged.length;
    expect(added % 576).toBe(0);
    const n = added / 576;
    expect((n * 1152) / 48000).toBeGreaterThanOrEqual(0.25);
    expect((n * 1152) / 48000).toBeLessThan(0.25 + 1152 / 48000);
    expect(out.subarray(0, id3.length).equals(id3)).toBe(true);
    for (let i = 0; i < n; i++) {
      const frame = out.subarray(id3.length + i * 576, id3.length + (i + 1) * 576);
      expect(frame.subarray(0, 4).equals(MPEG1)).toBe(true);
      expect(frame.subarray(4).every((b) => b === 0)).toBe(true);
    }
    expect(out.subarray(id3.length + added).equals(audio)).toBe(true);
  });

  it("returns non-mp3 and empty buffers unchanged", () => {
    const hello = Buffer.from("hello");
    const empty = Buffer.alloc(0);
    const garbage = Buffer.from([0xff, 0xe0, 0x00, 0x00, 0x11, 0x22]);
    expect(padMp3Head(hello)).toBe(hello);
    expect(padMp3Head(empty)).toBe(empty);
    expect(padMp3Head(garbage)).toBe(garbage);
  });
});
