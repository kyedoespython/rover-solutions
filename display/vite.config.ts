import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '')
  const apiHost =
    (env.FLASK_HOST || env.TRUSTED_HOSTS || '127.0.0.1').split(',')[0].trim()
  const apiPort = env.APP_PORT || '5050'

  return {
    plugins: [react(), tailwindcss()],
    // Keep the production bundle compatible with current Chrome, Edge, Firefox,
    // and Safari (macOS/iOS) rather than only the newest engines.
    build: {
      target: ['es2020', 'safari14', 'firefox78', 'chrome90', 'edge90'],
    },
    server: {
      proxy: {
        '/api': {
          target: `http://${apiHost}:${apiPort}`,
          changeOrigin: false,
        },
      },
    },
  }
})
