# Bundle size recommendations (Hanzi Samurai)

Current production chunks (approx., after minification):

| Chunk | ~Size | When needed |
|---|---|---|
| `vocab-data` | ~1.3 MB | Boot (all HSK vocab + sentences) |
| `teacherAnalytics` | ~1.3 MB | Rarely (admin/teacher paths) |
| `MinimalApp` | ~675 KB | Boot (main UI) |
| `HanziSamurai` | ~518 KB | Only `?ui=legacy` |
| `sentence-vocab` | ~400 KB | Study / Bloom paths |
| `vendor-firebase` | ~338 KB | After auth / when configured |
| PWA precache | **~75 MB** | Offline install (mostly `public/audio/**`) |

## Priority (impact × effort)

### P0 — Stop shipping teacher + legacy on the default path
1. **Dynamic-import `teacherAnalytics` and TeacherMode/Admin** only when admin/teacher opens those screens. Today the analytics graph pulls a megabyte-class module into the graph for every learner.
2. **Keep legacy `HanziSamurai` lazy** (already is via `App.jsx`) but ensure nothing in `MinimalApp` statically imports it.
3. **Gate teacher code in `manualChunks`** so it never lands in the default entry graph.

Expected win: **~1+ MB JS off first paint** for normal users.

### P1 — Vocab / sentence data
4. **Split vocab by HSK level** (`hsk1.json`, `hsk2.json`, `hsk3.json`) and load level 2–3 only when unlocked / selected.
5. **Lazy-load `sentence-vocab` index** on first Study/Bloom (already partially async via `preloadSentenceVocab` — ensure it is not in the critical path for Today).
6. **Trim unused example-sentence fields** in the shipped JSON if any (audio paths only when needed).

Expected win: **hundreds of KB–1 MB** for free/HSK1-only users.

### P2 — Audio / PWA (the real 75 MB elephant)
7. **Do not precache all of `public/audio/**`.** Precache shell + HSK1 core audio only; fetch the rest on demand (runtime caching in Workbox `runtimeCaching`).
8. **Serve audio from a CDN** (Cloudflare R2 / Vercel Blob) with long cache headers — keeps the app deploy small and first install sane.
9. Optional: lower bitrate / mono for drills if quality allows.

Expected win: **install size and first-visit bandwidth** dominate perceived performance more than JS for this app.

### P3 — Hygiene
10. Route-based splits for Tales reader, Mock Exam, Tone Gym, Tea House if any still ride on the main chunk.
11. Ensure tale `_incoming` PNGs are not published.
12. Track chunk table in CI (budget comment or size report).

## What not to do
- Don’t rewrite to Next.js for “code splitting” — Vite already splits; the issue is **what** is in the graph and **PWA precache**, not the framework.
- Don’t dual-host on Cloudflare + Vercel without a clear audio/CDN plan.

## Suggested sequence
1. Lazy teacher/admin analytics (1 day)
2. Workbox audio runtime cache, shrink precache (1–2 days)
3. HSK-split vocab load (2–3 days)
4. Measure Lighthouse mobile cold load before/after

## Done (2026-07-24)

| Change | Result |
|---|---|
| Lazy `Study` / `Library` / `Tales` / `TeaHouse` / `Bloom` / `ToneGym` / `MockExam` / `Admin` / `TeacherMode` | `MinimalApp` **~675 KB → ~290 KB** |
| Strip `dist/tales/_incoming` after build | **~87 MB** off deploy artifact |
| Workbox precache shell-only (no tales/audio/WIP PNG, no rare chunks) | Precache **~75 MB / 61 entries → ~5 MB / fewer entries** (further tightened to shell patterns) |
| Runtime cache for `/audio/*.mp3` and `/tales/*` art | On-demand, capped |
| Session Discover strip + heading/copy polish | Separate product pass |

### Vocab split (2026-07-24, continued)
| Change | Result |
|---|---|
| HSK≤1 boot bank (`vocab-hsk1.json`) | **~104 KB** chunk at boot (was ~1.3 MB full bank) |
| HSK 2 / 3 dynamic `import()` via `ensureHskLevels` | Loaded when paywall allows / Study·Library need them |
| Example sentences out of boot graph | Own module; pulled with Study/legacy only |
| PWA precache shell | **~1.7 MB / 21 entries** (was ~75 MB) |

Remaining optional: CDN for on-disk `dist/audio` (~235 MB, not precached); further split of shared Study data chunks.
