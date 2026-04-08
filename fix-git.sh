#!/bin/bash
set -e
cd /Users/alvaro/hanzi-game/hanzi-game

# Remove stale lock if present
rm -f .git/index.lock 2>/dev/null || true

# Pull latest first
git pull --rebase origin main

# Stage code changes
git add src/systems/AudioSystem.js
git add generate-audio.py
git add public/audio/manifest.json

# Stage any new MP3 files
git add public/audio/words/*.mp3 2>/dev/null || true

# Commit
git commit -m "$(cat <<'EOF'
feat: store voice metadata in audio manifest

- generate-audio.py now saves {file, voice_id, voice_name, model} per word
  instead of a plain path string — full audit trail of every ElevenLabs recording
- AudioSystem.js handles both legacy string entries and new object entries
  for backward compatibility
- Commit generated ElevenLabs v3 audio for previously TTS-fallback vocab words

Co-Authored-By: Claude Sonnet 4.6 <noreply@anthropic.com>
EOF
)" || echo "Nothing new to commit"

# Push
git push origin main

# Clean up
rm -f /Users/alvaro/hanzi-game/hanzi-game/fix-git.sh
echo "Done!"
