import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // the physics engine embeds its WebAssembly (~2 MB), so its chunk is large by design
    chunkSizeWarningLimit: 2600,
    // the 3D scene is loaded through a dynamic import (App.tsx), so Vite puts it in its own chunk
  },
})
