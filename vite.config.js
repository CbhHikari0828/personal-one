import { defineConfig } from 'vite'

export default defineConfig({
  server: {watch: {ignored:['**/demo/**','**/.work/**']}},
  build: {
    // Main bundle includes the WebGL renderer. Avoid a second network request
    // for a dependency the scene needs immediately on the first frame.
    chunkSizeWarningLimit: 650,
    target:'es2022'
  }
})
