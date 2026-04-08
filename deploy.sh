#!/bin/bash
cd "$(dirname "$0")"
rm -f .git/index.lock .git/HEAD.lock .git/refs/heads/main.lock
git add src/HanziSamurai.jsx src/utils/srs.js
git commit -m "feat(desktop+visions): high-res Journey canvas, session plan screen, longer drills

- Desktop Journey: render canvas at full viewport resolution, HTML skill bar
  below with 1-4 number badges, vertically centered layout
- Visions session plan: roadmap overlay before first drill and between drill
  transitions with animated timeline, progress tracking, accent colors
- Longer drills: increase card counts for bonus drills, merge same-mode
  batches, remove batches with fewer than 3 cards
- Save progress after each drill batch

Co-Authored-By: Claude Opus 4.6 <noreply@anthropic.com>"
git push origin main
echo "Done! Vercel will auto-deploy."
rm -- "$0"
