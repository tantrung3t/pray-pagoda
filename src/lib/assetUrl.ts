// Versioned URLs for the large static files in public/ (models, textures, characters, transcoder).
// Their names never change, so each URL carries its content hash: `/models/buddha.glb?v=1a2b3c4d5e`.
// The service worker caches them cache-first by full URL, and a changed file is fetched anew because
// its URL changed (build/assetVersions.ts computes the hashes).
import VERSIONS from 'virtual:asset-versions'

const BASE = import.meta.env.BASE_URL

export { VERSIONS as ASSET_VERSIONS }

/** URL of a file in public/, given relative to it (e.g. "models/buddha.glb"), with its version query. */
export function assetUrl(path: string) {
  const v = VERSIONS[path]
  return v ? `${BASE}${path}?v=${v}` : `${BASE}${path}`
}

/**
 * Adds the version query to a URL built elsewhere (e.g. by a loader from a base path and a file name).
 * Blob/data URLs, other origins, unknown files and URLs that already have a query are returned unchanged.
 */
export function versionUrl(url: string) {
  if (url.includes('?')) return url
  let path = url
  if (path.startsWith(location.origin)) path = path.slice(location.origin.length)
  if (!path.startsWith(BASE)) return url
  const v = VERSIONS[path.slice(BASE.length)]
  return v ? `${url}?v=${v}` : url
}

/** The public/ path of a same-origin versioned file ("models/buddha.glb"), or null for any other URL. */
export function versionedPath(url: URL) {
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE)) return null
  const path = decodeURIComponent(url.pathname.slice(BASE.length))
  return path in VERSIONS ? path : null
}
