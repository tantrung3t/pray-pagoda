import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // three.js + R3F is ~1.3MB (375KB gzipped), acceptable for the MVP
  build: { chunkSizeWarningLimit: 1600 },
})
