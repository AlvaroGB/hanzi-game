import { describe, it, expect, vi, afterEach } from 'vitest';
import { synthesizeYun } from '../../api/_ai/tts.js';

describe('synthesizeYun', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.XAI_API_KEY;
  });

  it('asks xAI for the maximum MP3 (48 kHz, 192 kbps, no latency tradeoff)', async () => {
    process.env.XAI_API_KEY = 'test-key';
    let body;
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      body = JSON.parse(init.body);
      return new Response(new Uint8Array([1, 2, 3]), { status: 200 });
    }));

    const audio = await synthesizeYun('你好。', 1, 'jpi39icg');

    expect(body).toMatchObject({
      text: '你好。',
      voice_id: 'jpi39icg',
      language: 'zh',
      speed: 1,
      optimize_streaming_latency: 0,
      output_format: { codec: 'mp3', sample_rate: 48000, bit_rate: 192000 },
    });
    expect(Buffer.isBuffer(audio)).toBe(true);
    expect(audio.length).toBe(3);
  });
});
