export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Password gate — protect API keys from unauthorized use
  if (process.env.GAME_PASSWORD) {
    const pw = req.headers['x-game-password'];
    if (pw !== process.env.GAME_PASSWORD) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  if (!process.env.ELEVENLABS_API_KEY) {
    return res.status(500).json({ error: 'ELEVENLABS_API_KEY not configured' });
  }

  try {
    const { text, speed = 1.0 } = req.body;

    if (!text) {
      return res.status(400).json({ error: 'Missing text' });
    }

    // Lily — native Mandarin female, clear Beijing accent (swap ID to change voice)
    const voiceId = 'pFZP5JQG7iQjIQuC4Bku';

    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'xi-api-key': process.env.ELEVENLABS_API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
      },
      body: JSON.stringify({
        text,
        model_id: 'eleven_v3',
        output_format: 'mp3_44100_128',
        voice_settings: {
          stability: 0.75,
          similarity_boost: 0.85,
          style: 0.2,
          speed: Math.max(0.5, Math.min(1.5, speed)),
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('ElevenLabs error:', response.status, errText);
      return res.status(502).json({ error: 'TTS generation failed' });
    }

    // Stream the audio response back to the client
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400'); // Cache for 24h

    const arrayBuffer = await response.arrayBuffer();
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error('TTS API error:', err);
    return res.status(500).json({ error: 'TTS generation failed' });
  }
}
