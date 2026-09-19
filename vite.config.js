import { defineConfig, loadEnv } from 'vite'
import { execSync } from 'child_process'
import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

let gitHash = 'dev';
try { gitHash = execSync('git rev-parse --short HEAD').toString().trim(); } catch (_) {}
// Build date (UTC, YYYY-MM-DD) stamped at build time for the dashboard watermark.
const buildDate = new Date().toISOString().slice(0, 10);

// ── Dev-only Tea House backend ───────────────────────────────────────────────
// On `vite dev`, serve /api/chat using the SAME generateYunReply() as the
// deployed Vercel function (DeepSeek). Reads DEEPSEEK_API_KEY from .env lazily so
// you can paste a key and hit Retry without restarting the server.
function teaHouseDevApi() {
  return {
    name: 'tea-house-dev-api',
    apply: 'serve',
    async configureServer(server) {
      // Logic now lives in api/_ai/* (Vercel Hobby's 12-function cap forced the
      // chat/expand/tts HTTP entrypoints to consolidate into api/ai.js for prod;
      // the dev plugin still calls the generators directly).
      const { generateYunReply } = await import('./api/_ai/chat.js');
      const { generateExpansion, generateSequence } = await import('./api/_ai/expand.js');
      const { synthesizeYun } = await import('./api/_ai/tts.js');
      const { generateCoachLine } = await import('./api/_ai/coach.js');

      // Lazily pull a key out of .env into process.env (so you can paste it and
      // hit Retry without restarting the dev server).
      const ensureEnv = (name) => {
        if (process.env[name]) return true;
        try {
          const e = loadEnv('development', process.cwd(), '');
          if (e[name]) { process.env[name] = e[name]; return true; }
        } catch { /* ignore */ }
        return false;
      };
      const ensureKey = () => ensureEnv('DEEPSEEK_API_KEY');

      const readJson = (req) => new Promise((resolve) => {
        let d = '';
        req.on('data', (c) => { d += c; });
        req.on('end', () => { try { resolve(JSON.parse(d || '{}')); } catch { resolve({}); } });
      });
      const send = (res, code, obj) => {
        res.statusCode = code;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(obj));
      };

      // Grok TTS (Yun's voice). Returns MP3 bytes; 204 when no key so the client
      // falls back to the browser voice.
      server.middlewares.use('/api/tts', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        if (!ensureEnv('XAI_API_KEY')) { res.statusCode = 204; res.end(); return; }
        const { text, speed = 1.0, voice } = await readJson(req);
        if (!text) { res.statusCode = 400; res.end(); return; }
        try {
          const audio = await synthesizeYun(text, speed, voice);
          res.statusCode = 200;
          res.setHeader('content-type', 'audio/mpeg');
          res.end(audio);
        } catch (err) {
          send(res, err?.status || 502, { error: 'Grok TTS error: ' + (err?.message || err) });
        }
      });

      server.middlewares.use('/api/chat', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const { messages, vocabContext, gameMode } = await readJson(req);
        if (!messages || !vocabContext) return send(res, 400, { error: 'Missing messages or vocabContext' });
        if (!ensureKey()) return send(res, 500, { error: 'Tea House (dev): set DEEPSEEK_API_KEY in your .env file (see .env.example), then hit Retry.' });
        try {
          const parsed = await generateYunReply({ messages, vocabContext, gameMode });
          return send(res, 200, parsed);
        } catch (err) {
          const m = (err?.status === 401 || err?.status === 402)
            ? 'DeepSeek auth/billing error — check DEEPSEEK_API_KEY in .env and that the account has credit.'
            : ('Tea House error: ' + (err?.message || err));
          return send(res, err?.status || 500, { error: m });
        }
      });

      // Sentence Bloom — progressive expansion drill (DeepSeek, same key).
      server.middlewares.use('/api/expand', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const { seed, sentence, step, maxSteps, vocabContext, mode } = await readJson(req);
        if (!vocabContext) return send(res, 400, { error: 'Missing vocabContext' });
        if (!ensureKey()) return send(res, 500, { error: 'Sentence Bloom (dev): set DEEPSEEK_API_KEY in your .env file (see .env.example), then hit Retry.' });
        try {
          if (mode === 'sequence') {
            const steps = await generateSequence({ seed, maxSteps, vocabContext });
            return send(res, 200, { steps });
          }
          const parsed = await generateExpansion({ seed, sentence, step, maxSteps, vocabContext });
          return send(res, 200, parsed);
        } catch (err) {
          const m = (err?.status === 401 || err?.status === 402)
            ? 'DeepSeek auth/billing error — check DEEPSEEK_API_KEY in .env and that the account has credit.'
            : ('Sentence Bloom error: ' + (err?.message || err));
          return send(res, err?.status || 500, { error: m });
        }
      });

      // Micro-coach — one discriminating line for a missed MC pair (DeepSeek,
      // same key). No Firestore in dev (no Admin SDK), so this just generates;
      // the prod path (api/ai.js → getOrCreateCoachLine) adds the shared cache.
      server.middlewares.use('/api/coach', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const { target, wrong, mode, reason, tip } = await readJson(req);
        if (!target?.id || !target?.hanzi || !wrong?.id || !wrong?.hanzi) {
          return send(res, 400, { error: 'Missing target/wrong word' });
        }
        if (!ensureKey()) return send(res, 500, { error: 'Micro-coach (dev): set DEEPSEEK_API_KEY in your .env file.' });
        try {
          const line = await generateCoachLine({ target, wrong, mode, reason, tip });
          return send(res, 200, { line });
        } catch (err) {
          const m = (err?.status === 401 || err?.status === 402)
            ? 'DeepSeek auth/billing error — check DEEPSEEK_API_KEY in .env and that the account has credit.'
            : ('Micro-coach error: ' + (err?.message || err));
          return send(res, err?.status || 500, { error: m });
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  define: {
    '__BUILD_HASH__': JSON.stringify(gitHash),
    '__BUILD_DATE__': JSON.stringify(buildDate),
  },
  // Honor an externally-assigned port (e.g. preview harness autoPort); default 5174.
  server: { port: process.env.PORT ? Number(process.env.PORT) : 5174 },
  test: {
    include: ['src/**/*.test.{js,jsx,ts,tsx}'],
    exclude: ['**/.claude/**', '**/node_modules/**', '**/dist/**'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Normalize for Windows/Unix absolute paths from Rollup.
          const p = id.replace(/\\/g, '/');
          if (p.includes('/node_modules/react-dom') || p.includes('/node_modules/react/')) {
            return 'vendor-react';
          }
          if (p.includes('/node_modules/firebase/')) {
            return 'vendor-firebase';
          }
          if (p.endsWith('/src/data/vocab-hsk1.json')) {
            return 'vocab-hsk1';
          }
          // Keep Sounds/Tone Gym off the Study graph. Shared ear + audio modules
          // used to land inside drillContentReady (Study.jsx); opening Sounds then
          // evaluated Study → learnerTruth and white-screened production clients.
          if (
            p.endsWith('/src/minimal/phoneticsLedger.js')
            || p.endsWith('/src/minimal/pinyinTone.js')
            || p.endsWith('/src/minimal/inventoryStatus.js')
            || p.endsWith('/src/minimal/earMilestones.js')
            || p.endsWith('/src/constants/toneDrills.js')
            || p.endsWith('/src/constants/pinyinSyllables.js')
          ) {
            return 'ear-core';
          }
          if (p.endsWith('/src/minimal/audio.js')) {
            return 'audio-core';
          }
          if (p.endsWith('/src/minimal/HelpTip.jsx')) {
            return 'help-tip';
          }
          return undefined;
        },
      },
    },
  },
  plugins: [
    {
      // Production serves public/duomian-landing.html at /. Vite would otherwise
      // boot the SPA (and React Landing.jsx) at /, which is the font-morph path.
      name: 'duomian-dev-landing',
      configureServer(server) {
        const landing = (req, res, next) => {
          let pathname = '/';
          try { pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname; }
          catch { pathname = (req.url || '/').split('?')[0]; }
          if (pathname !== '/' && pathname !== '/index.html') return next();
          const file = path.join(process.cwd(), 'public', 'duomian-landing.html');
          if (!fs.existsSync(file)) return next();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          fs.createReadStream(file).pipe(res);
        };
        // Unshift after internals install so we win over the SPA index.html.
        return () => {
          server.middlewares.stack.unshift({ route: '', handle: landing });
        };
      },
    },
    teaHouseDevApi(),
    tailwindcss(),
    react(),
    VitePWA({
      // Constrain the PWA to /app so the root (/) static landing is never
      // intercepted by the service worker. The SPA itself starts at /app.
      scope: '/app/',
      registerType: 'autoUpdate',
      manifest: {
        name: 'DuōMiàn 多面',
        short_name: 'DuōMiàn',
        description: 'Study Chinese from every angle with spaced repetition, native audio, and six-skill drills covering HSK 1–3',
        theme_color: '#08080A',
        background_color: '#08080A',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone', 'minimal-ui'],
        orientation: 'any',
        id: '/app',
        start_url: '/app',
        scope: '/app/',
        lang: 'en',
        categories: ['education', 'reference'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: [
          { src: '/screenshots/mobile-1.jpg', sizes: '1440x3168', type: 'image/jpeg', form_factor: 'narrow', label: 'Main menu' },
          { src: '/screenshots/mobile-2.jpg', sizes: '3168x1440', type: 'image/jpeg', form_factor: 'wide', label: 'Smart flashcard review' },
          { src: '/screenshots/mobile-3.jpg', sizes: '1440x3168', type: 'image/jpeg', form_factor: 'narrow', label: 'Vocabulary detail' },
          { src: '/screenshots/mobile-4.jpg', sizes: '1440x3168', type: 'image/jpeg', form_factor: 'narrow', label: 'Library browser' },
        ],
        prefer_related_applications: false,
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        // Shell + code only. Audio and tale art load on demand (runtimeCaching).
        // Previously globbed all PNGs and precached ~75MB including tales/_incoming WIP.
        // index-*.js is the SPA shell (~4.7 MB). 4 MiB used to fail CI/Vercel
        // with "assets exceeding the limit" on every origin/dev push.
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        // Install shell only: entry + Today chrome + icons/legal. Route chunks
        // (Study, Library, Tea House, …) and media load on demand.
        globPatterns: [
          'index.html',
          'app/index.html',
          'manifest.webmanifest',
          'registerSW.js',
          'assets/index-*.{js,css}',
          'assets/MinimalApp-*.{js,css}',
          'assets/vendor-react-*.js',
          'assets/vendor-firebase-*.js',
          'assets/vocab-hsk1-*.js',
          'icons/*.{png,svg}',
          'privacy.html',
          'terms.html',
          'privacy-policy.html',
        ],
        globIgnores: [
          '**/tales/**',
          '**/audio/**',
          '**/screenshots/**',
          '**/*.{mp3,wav,ogg}',
          '**/HanziSamurai-*.js',
          '**/teacherAnalytics-*.js',
          '**/TeacherMode-*.js',
          '**/Admin-*.js',
          '**/_incoming/**',
        ],
        // Offline navigation should land inside the app, not the marketing page.
        navigateFallback: '/app/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-css', expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'google-fonts-webfonts', expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          // Drill / word audio — cache as used, not at install
          {
            urlPattern: /\/audio\/.*\.mp3$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'audio-cache',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          // Published tale covers (webp) — on demand
          {
            urlPattern: /\/tales\/.*\.(webp|png|jpe?g)$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tales-art',
              expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
    // Drop WIP tale sources from the deploy artifact (not used by the app at runtime).
    {
      name: 'strip-tales-incoming',
      closeBundle() {
        const dir = path.join(process.cwd(), 'dist', 'tales', '_incoming');
        try {
          fs.rmSync(dir, { recursive: true, force: true });
          console.log('[strip-tales-incoming] removed dist/tales/_incoming');
        } catch { /* absent is fine */ }
      },
    },
    // After build, relocate the SPA shell to /app and place the static landing
    // at the root so that Vercel filesystem serves it for "/".
    {
      name: 'duomian-split-root-and-app',
      apply: 'build',
      closeBundle() {
        const cwd = process.cwd();
        const distDir = path.join(cwd, 'dist');
        const spaIndex = path.join(distDir, 'index.html');
        const appDir = path.join(distDir, 'app');
        const appIndex = path.join(appDir, 'index.html');
        const landingSrcPublic = path.join(cwd, 'public', 'duomian-landing.html');
        const landingSrcDist = path.join(distDir, 'duomian-landing.html');
        try {
          if (!fs.existsSync(spaIndex)) {
            console.warn('[duomian-split-root-and-app] dist/index.html not found; skipping');
            return;
          }
          // Ensure /dist/app exists.
          fs.mkdirSync(appDir, { recursive: true });
          // Move/copy the built SPA entry to /dist/app/index.html
          const spaHtml = fs.readFileSync(spaIndex, 'utf8');
          fs.writeFileSync(appIndex, spaHtml, 'utf8');
          console.log('[duomian-split-root-and-app] wrote SPA to dist/app/index.html');
          // Overwrite /dist/index.html with the exact marketing landing bytes.
          let landingPath = fs.existsSync(landingSrcPublic) ? landingSrcPublic : landingSrcDist;
          if (!landingPath) {
            console.warn('[duomian-split-root-and-app] landing source not found; leaving dist/index.html as-is');
            return;
          }
          const landingHtml = fs.readFileSync(landingPath);
          fs.writeFileSync(spaIndex, landingHtml);
          console.log('[duomian-split-root-and-app] copied landing to dist/index.html');
        } catch (err) {
          console.error('[duomian-split-root-and-app] error:', err);
        }
      },
    },
  ],
})
