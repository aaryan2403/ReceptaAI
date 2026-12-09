import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    react({
      babel: {
        plugins: [['babel-plugin-react-compiler']],
      },
    }),
  ],
  // AI Experience Centre workers are module workers (they lazy-load model runtimes with dynamic import).
  worker: { format: 'es' },
  build: isSsrBuild
    ? { copyPublicDir: false, emptyOutDir: true }
    : {
        rollupOptions: {
          output: {
            // Long-lived vendor chunks keep repeat visits fast when only app code changes.
            manualChunks(id) {
              if (/node_modules\/(react|react-dom|scheduler|react-router)\//.test(id)) return 'react-vendor'
              if (id.includes('node_modules/@supabase/')) return 'supabase'
            },
          },
        },
      },
}))
