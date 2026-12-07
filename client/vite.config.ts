import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiTarget = process.env.VITE_API_PROXY_TARGET ?? 'http://127.0.0.1:3000'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('libphonenumber-js')) return 'phone-metadata'
        },
      },
    },
  },
  server: {
    proxy: {
      '/api': apiTarget,
      '/frontend': apiTarget,
      '/uploads': apiTarget,
    },
  },
})
