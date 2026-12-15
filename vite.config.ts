import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'
import { assetVersions } from './build/assetVersions.ts'

/** Short commit hash of the build, shown in the settings menu (Cloudflare's build images also provide it). */
function buildCommit() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return (process.env.WORKERS_CI_COMMIT_SHA ?? process.env.CF_PAGES_COMMIT_SHA ?? 'unknown').slice(0, 7)
  }
}

const BUILD_COMMIT = buildCommit()
const BUILD_TIME = new Date().toISOString()
/** Identifies this build; the running page compares it with /version.json to tell whether a newer one is deployed. */
const BUILD_ID = `${BUILD_COMMIT}-${BUILD_TIME}`

/**
 * three's KTX2Loader locates its default Basis transcoder with `new URL('../libs/basis/…', import.meta.url)`,
 * which makes Vite emit a hashed copy of it (~585 KB) into dist/assets. The app loads the copy in
 * public/basis instead (setTranscoderPath in src/scene/pbr.ts, versioned and cached at runtime), so point
 * those defaults at that copy too and ship the transcoder only once.
 */
function ktx2PublicTranscoder(): Plugin {
  const BUNDLED = /new URL\(\s*'\.\.\/libs\/basis\/(basis_transcoder\.(?:wasm|js))',\s*import\.meta\.url\s*\)\.toString\(\)/g
  return {
    name: 'ktx2-public-transcoder',
    enforce: 'pre',
    transform(code, id) {
      if (!/three[\\/]examples[\\/]jsm[\\/]loaders[\\/]KTX2Loader\.js$/.test(id)) return
      const out = code.replace(BUNDLED, (_, file: string) => JSON.stringify(`/basis/${file}`))
      if (out === code) this.warn('KTX2Loader no longer locates its transcoder with new URL(); check ktx2PublicTranscoder')
      return out
    },
  }
}

export default defineConfig({
  define: {
    __BUILD_COMMIT__: JSON.stringify(BUILD_COMMIT),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [
    react(),
    ktx2PublicTranscoder(),
    assetVersions(),
    {
      // /version.json names the deployed build (served with no-cache, never cached by the service worker)
      name: 'build-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
      },
    },
    // Installable app + offline cache. Update strategy (see README, "Updates"):
    // - navigations are network-first, so a reload always gets the latest deployment when online;
    //   the last page is kept in the 'pages' cache for offline use
    // - hashed JS/CSS are precached
    // - models/textures/characters/transcoder are cache-first, keyed on their `?v=<content hash>` URL
    // - src/lib/updates.ts checks for a new worker regularly and applies it without disrupting the user
    VitePWA({
      registerType: 'autoUpdate',
      // registered by src/lib/updates.ts (virtual:pwa-register), never by an injected script
      injectRegister: false,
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
        // a new deployment replaces the old worker immediately; src/lib/updates.ts then reloads the
        // page (intro screen) or offers a reload (inside the scene)
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // index.html is NOT precached: a precached page would always start the previous build
        globPatterns: ['**/*.{js,css,woff2}'],
        // the transcoder in public/basis is loaded with a version query and cached at runtime; debug-only
        // chunks (r3f-perf for `?perf`, see build.rolldownOptions) are only fetched when asked for
        globIgnores: ['basis/**', 'assets/debug-*.js'],
        navigateFallback: null,
        // the scene chunk embeds the physics engine's WebAssembly
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            // pages: always ask the network first, fall back to the last copy when offline or slow
            // (never /api/*: the multiplayer API is always live, see worker/index.ts)
            urlPattern: ({ request, url }) => request.mode === 'navigate' && !url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages',
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 8 },
              cacheableResponse: { statuses: [200] },
              // "/?reset=1", "/?off=bloom"... all fall back to the cached "/"
              matchOptions: { ignoreSearch: true },
            },
          },
          {
            // the character manifest has a stable name and no version: network-first as well
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/characters\/[^/]+\.json$/.test(url.pathname),
            handler: 'NetworkFirst',
            options: { cacheName: 'config', networkTimeoutSeconds: 3, cacheableResponse: { statuses: [200] } },
          },
          {
            // requested as "<file>?v=<content hash>": a changed file has a new URL, so cache-first is safe;
            // superseded versions are deleted by src/lib/updates.ts and expire here as a backstop
            urlPattern: ({ url, sameOrigin }) => sameOrigin && /\/(models|textures|characters|basis)\//.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'assets-3d',
              expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [200] },
            },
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
  server: {
    // multiplayer during `npm run dev`: VITE_API_PROXY=http://127.0.0.1:8787 forwards /api (and its
    // WebSockets) to `npx wrangler dev`; without it the dev server has no API and the app stays solo
    proxy: process.env.VITE_API_PROXY ? { '/api': { target: process.env.VITE_API_PROXY, ws: true } } : undefined,
  },
  build: {
    // the physics engine embeds its WebAssembly (~2 MB), so the scene chunk is large by design
    chunkSizeWarningLimit: 3600,
    rolldownOptions: {
      output: {
        // debug-only chunks get a "debug-" prefix, so the service worker does not precache them
        chunkFileNames: (chunk) => (chunk.facadeModuleId?.includes('/node_modules/r3f-perf/') ? 'assets/debug-perf-[hash].js' : 'assets/[name]-[hash].js'),
      },
    },
  },
})
