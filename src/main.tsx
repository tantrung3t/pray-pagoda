import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './ui/styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// After a new deployment the page first runs the previous build from the service worker's cache; the
// new worker then installs, activates at once (skipWaiting + clientsClaim) and takes control. Reload
// at that moment so the new build is used straight away instead of on the visit after next. Only when
// a worker already controlled the page: the very first install needs no reload.
if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return
    reloading = true
    location.reload()
  })
}

// Files fetched before the service worker took control (first visit) are not in its cache yet:
// once it is active, add every model, texture and transcoder file this page has already loaded.
if ('serviceWorker' in navigator && 'caches' in window) {
  navigator.serviceWorker.ready.then(async () => {
    const urls = performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((u) => new URL(u).origin === location.origin && /\/(models|textures|basis)\//.test(new URL(u).pathname))
    const cache = await caches.open('assets-3d')
    for (const u of urls) if (!(await cache.match(u))) await cache.add(u).catch(() => {})
  })
}
