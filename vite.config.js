import { defineConfig } from 'vite'
import { execSync } from 'child_process'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

let gitHash = 'dev';
try { gitHash = execSync('git rev-parse --short HEAD').toString().trim(); } catch (_) {}

// https://vite.dev/config/
export default defineConfig({
  define: { '__BUILD_HASH__': JSON.stringify(gitHash) },
  test: {
    include: ['src/**/*.test.{js,jsx,ts,tsx}'],
    exclude: ['**/.claude/**', '**/node_modules/**', '**/dist/**'],
  },
  plugins: [
    tailwindcss(),
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: '漢字俠 Hanzi Samurai',
        short_name: 'Hanzi Samurai',
        description: 'Study Chinese with spaced repetition, native audio, and sentence practice',
        theme_color: '#0f0a06',
        background_color: '#0f0a06',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone', 'minimal-ui'],
        orientation: 'any',
        id: '/',
        start_url: '/',
        scope: '/',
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
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024, // 3 MB — main bundle grew past default 2 MB
        globPatterns: ['**/*.{js,css,html,woff2,png,json}'],
        navigateFallback: '/index.html',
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
          {
            urlPattern: /\.mp3$/i,
            handler: 'CacheFirst',
            options: { cacheName: 'audio-cache', expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
})
