import { defineConfig } from 'vite'

export default defineConfig({
  worker: { format: 'es' },
  // Android 10+ WebViews update through the Play Store; WebCodecs already needs a recent one.
  build: { target: 'chrome107', chunkSizeWarningLimit: 3000 },
})
