// Keeping the app up to date (see README, "Updates").
//
// - The service worker serves pages network-first, so every online (re)load starts the deployed build.
// - A tab that stays open (or the installed app) asks for a new worker when it becomes visible again,
//   when the connection returns and every 15 minutes.
// - When a new worker takes over and /version.json names another build than the one running: on the
//   intro screen the page reloads at once; inside the scene a small notice offers a reload instead, so
//   nobody is interrupted while praying.
// - Escape hatch: hardReset() (settings menu, or "?reset=1" in the URL) unregisters every worker,
//   deletes all caches and reloads.
import { create } from 'zustand'
import { registerSW } from 'virtual:pwa-register'
import { useStore } from '../store'
import { BUILD_ID } from './buildInfo'
import { ASSET_VERSIONS, versionedPath } from './assetUrl'

const CHECK_INTERVAL_MS = 15 * 60 * 1000
const ASSET_CACHE = 'assets-3d'
const PAGE_CACHE = 'pages'
/** query parameter added by hardReset() to bypass every HTTP cache; removed again on load */
const BUST_PARAM = '_fresh'

/** true once a newer build is active and the user, inside the scene, has not reloaded yet */
export const useUpdateState = create<{ ready: boolean }>(() => ({ ready: false }))

let handling = false

/** Reloads the page; the network-first navigation fetches the newest build. */
export function reloadPage() {
  location.reload()
}

async function deployedBuild(): Promise<string | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' })
    if (!r.ok) return null
    const v = (await r.json()) as { build?: string }
    return typeof v.build === 'string' ? v.build : null
  } catch {
    return null
  }
}

/** Called when a new service worker has taken control of this page. */
async function onNewWorker() {
  if (handling) return
  handling = true
  // the page may already run the newest build (it was loaded from the network just before the worker
  // update finished): nothing to do then. When the check fails, assume the build is new.
  const deployed = await deployedBuild()
  if (deployed === BUILD_ID) {
    handling = false
    return
  }
  if (!useStore.getState().entered) reloadPage()
  else useUpdateState.setState({ ready: true })
}

/** Unregisters all service workers, deletes all Cache Storage caches and reloads without any cache. */
export async function hardReset() {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? []
    await Promise.all(regs.map((r) => r.unregister()))
  } catch {
    /* no service worker support */
  }
  try {
    const keys = await caches.keys()
    await Promise.all(keys.map((k) => caches.delete(k)))
  } catch {
    /* no Cache Storage */
  }
  const url = new URL(location.href)
  url.searchParams.delete('reset')
  url.searchParams.set(BUST_PARAM, Date.now().toString(36))
  location.replace(url.toString())
}

/**
 * Handles "?reset=1" (returns true: the page is being reset and the app should not start) and removes
 * the cache-busting parameter a reset left in the address bar.
 */
export function handleResetParam() {
  const url = new URL(location.href)
  if (url.searchParams.get('reset') === '1') {
    void hardReset()
    return true
  }
  if (url.searchParams.has(BUST_PARAM)) {
    url.searchParams.delete(BUST_PARAM)
    history.replaceState(history.state, '', url.toString())
  }
  return false
}

/** Registers the service worker and starts the update checks. */
export function setupUpdates() {
  if (!('serviceWorker' in navigator)) return
  const hadController = !!navigator.serviceWorker.controller

  registerSW({
    immediate: true,
    // registerType 'autoUpdate' would reload unconditionally; decide here instead
    onNeedReload: () => void onNewWorker(),
    onRegisteredSW: (_url, reg) => {
      if (!reg) return
      const check = () => {
        if (navigator.onLine === false) return
        reg.update().catch(() => {})
      }
      setInterval(check, CHECK_INTERVAL_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
      window.addEventListener('online', check)
    },
  })

  // also catches a worker activated by another tab of the app
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) void onNewWorker()
  })

  if ('caches' in window) {
    navigator.serviceWorker.ready
      .then(async () => {
        await keepPageForOffline()
        await tidyAssetCache()
      })
      .catch(() => {})
  }
}

/**
 * The worker caches pages as they are navigated to, but the very first visit happens before it is
 * installed: store the start page now so that the app also opens offline after a single visit.
 */
async function keepPageForOffline() {
  const cache = await caches.open(PAGE_CACHE)
  const start = new URL(import.meta.env.BASE_URL, location.origin).toString()
  if (!(await cache.match(start, { ignoreSearch: true }))) await cache.add(start).catch(() => {})
}

/**
 * Housekeeping of the 3D asset cache once the worker is active:
 * - deletes entries of superseded file versions (and unversioned entries left by older builds);
 * - adds the files this page fetched before the worker controlled it (first visit), so the next
 *   visit, or an offline one, finds them.
 */
async function tidyAssetCache() {
  const cache = await caches.open(ASSET_CACHE)
  for (const req of await cache.keys()) {
    const url = new URL(req.url)
    const path = versionedPath(url)
    if (path && url.searchParams.get('v') !== ASSET_VERSIONS[path]) await cache.delete(req)
  }
  const fetched = performance
    .getEntriesByType('resource')
    .map((e) => e.name)
    .filter((u) => {
      const url = new URL(u)
      const path = versionedPath(url)
      return path !== null && url.searchParams.get('v') === ASSET_VERSIONS[path]
    })
  for (const u of fetched) if (!(await cache.match(u))) await cache.add(u).catch(() => {})
}
