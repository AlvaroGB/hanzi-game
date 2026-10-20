/* global Buffer */
import { describe, it, expect } from "vitest";
import { padMp3Tail } from "./tts.js";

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
