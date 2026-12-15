import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { handleResetParam, setupUpdates } from './lib/updates'
import './ui/fonts.css'
import './ui/styles.css'

// "?reset=1" clears every service worker and cache, then reloads: do not start the app meanwhile
if (!handleResetParam()) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // service worker registration, update checks and applying updates (src/lib/updates.ts)
  setupUpdates()
}
