import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 1000, // Changed from 500 to 1000 kB
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return
          if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/react-router')) {
            return 'vendor-react'
          }
          if (id.includes('/@radix-ui/') || id.includes('/radix-ui/')) {
            return 'vendor-radix'
          }
          if (id.includes('/lucide-react/')) {
            return 'vendor-ui'
          }
        },
      },
    },
  },
  server: {
    proxy: {
      // Forward /api and the WebSockets to the Spring Boot backend (docker compose or local run)
      '/api': {
        target: process.env.BACKEND_ORIGIN || 'http://localhost:8080',
        changeOrigin: true,
      },
      '/ws': {
        target: process.env.BACKEND_ORIGIN || 'http://localhost:8080',
        ws: true,
        changeOrigin: true,
      },
    },
  },
})
