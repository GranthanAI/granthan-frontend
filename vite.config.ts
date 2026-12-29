/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { legalPlaceholderCheck } from './vite-plugins/legalPlaceholders'
import { seoFiles } from './vite-plugins/seoFiles'

// Tunnel mode (`npm run dev:tunnel`, see .env.tunnel): the browser only talks to this server and /api is forwarded to the
// gateway, so one ngrok tunnel on port 3000 is enough. In normal local mode the browser still calls the gateway directly and
// this proxy is simply not used. The Origin header is set to the dev origin the gateway and auth-service already allow.
const tunnelProxy = {
  '/api': { target: 'http://127.0.0.1:8080', changeOrigin: true, headers: { origin: 'http://127.0.0.1:3000' } },
}
const ngrokHosts = ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app', '.ngrok.io']

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), legalPlaceholderCheck(), seoFiles(loadEnv(mode, process.cwd()).VITE_SITE_URL)],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // 127.0.0.1:3000 is in the gateway CORS dev list AND auth-service's ALLOWED_CORS_ORIGINS
  // (required for the /auth/refresh CSRF check), so it works with the stock .env files.
  server: {
  host: '127.0.0.1',
  port: 3000,
  strictPort: true,
  proxy: tunnelProxy,
  allowedHosts: ngrokHosts,
},
preview: { host: '127.0.0.1', port: 3000, strictPort: true, proxy: tunnelProxy, allowedHosts: ngrokHosts },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 700, // the big chunks (Markdown, diagrams) are lazy-loaded when an answer needs them
    rollupOptions: {
      output: {
        // React alone is split out. A hand-made "markdown" chunk used to swallow React's JSX runtime, so every page
        // (the signed-out home page too) downloaded the whole Markdown stack; Markdown is lazy and splits by itself.
        manualChunks: (id) =>
          /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]|commonjsHelpers/.test(id) ? 'react' : undefined,
      },
    },
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // the YouTube tests run with the feature on; it is off by default
    env: { VITE_ENABLE_YOUTUBE: 'true' },
    // The default pool fails with EPERM on Windows; keep the default elsewhere (CI runs on Linux).
    ...(process.platform === 'win32' ? { pool: 'vmThreads' as const, maxWorkers: 4 } : {}),
  },
}))
