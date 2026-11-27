import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // three.js + R3F nặng ~1.3MB (375KB gzip) – chấp nhận được cho MVP
  build: { chunkSizeWarningLimit: 1600 },
})
