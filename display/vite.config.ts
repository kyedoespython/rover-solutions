import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Keep the production bundle compatible with current Chrome, Edge, Firefox,
  // and Safari (macOS/iOS) rather than only the newest engines.
  build: {
    target: ['es2020', 'safari14', 'firefox78', 'chrome90', 'edge90'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: false,
      },
    },
  },
})
