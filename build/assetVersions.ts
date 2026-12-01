// Build-time content hashes for the large files in public/ (models, textures, characters, Basis
// transcoder). Their file names are stable, so the app appends `?v=<hash>` to every URL (see
// src/lib/assetUrl.ts): the service worker can then cache them "forever" (CacheFirst keyed on the
// full URL) and still picks up a changed file, because a new hash is a new URL.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import type { Plugin } from 'vite'

const ID = 'virtual:asset-versions'
const RESOLVED = '\0' + ID

/** Folders under public/ whose files are versioned. */
export const VERSIONED_DIRS = ['models', 'textures', 'characters', 'basis']

// configuration and documentation files are not versioned (characters.json is fetched network-first)
const SKIP = /\.(json|md)$/i

function walk(dir: string, out: string[]) {
  let names: string[]
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (!SKIP.test(name)) out.push(p)
  }
}

/** Maps each file's path relative to public/ (e.g. "models/buddha.glb") to a short content hash. */
export function hashPublicAssets(publicDir: string) {
  const files: string[] = []
  for (const d of VERSIONED_DIRS) walk(join(publicDir, d), files)
  const versions: Record<string, string> = {}
  for (const f of files.sort()) {
    const key = relative(publicDir, f).split(sep).join('/')
    versions[key] = createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 10)
  }
  return versions
}

/** Provides `virtual:asset-versions`, the default export of which is the hash map above. */
export function assetVersions(): Plugin {
  let publicDir = 'public'
  return {
    name: 'asset-versions',
    configResolved(config) {
      if (config.publicDir) publicDir = config.publicDir
    },
    resolveId(id) {
      return id === ID ? RESOLVED : undefined
    },
    load(id) {
      if (id !== RESOLVED) return
      return `export default ${JSON.stringify(hashPublicAssets(publicDir))}`
    },
  }
}
