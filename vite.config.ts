import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

/** Short commit hash of the build, shown in the settings menu (Cloudflare's build images also provide it). */
function buildCommit() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return (process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA ?? 'unknown').slice(0, 7)
  }
}

export default defineConfig({
  define: {
    __BUILD_COMMIT__: JSON.stringify(buildCommit()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    // installable app + offline cache: the app shell is precached; models, textures and the
    // Basis transcoder are cached on first use so later visits open instantly
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Chùa An Lạc',
        short_name: 'Chùa An Lạc',
        description: 'Một góc tĩnh tâm giữa đời thường – chùa ảo 3D',
        lang: 'vi',
        start_url: '/',
        display: 'fullscreen',
        orientation: 'any',
        background_color: '#120c08',
        theme_color: '#1b1410',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // a new deployment replaces the old worker immediately; main.tsx reloads the page when it
        // takes over, so users never keep running a stale build
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,woff2}'],
        // the scene chunk embeds the physics engine's WebAssembly
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => /\/(models|textures|basis)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'assets-3d', expiration: { maxEntries: 120, maxAgeSeconds: 60 * 60 * 24 * 60 } },
          },
          {
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'fonts' },
          },
        ],
      },
    }),
  ],
  build: {
    // the physics engine embeds its WebAssembly (~2 MB), so the scene chunk is large by design
    chunkSizeWarningLimit: 3600,
  },
})
