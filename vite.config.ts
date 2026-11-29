/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { legalPlaceholderCheck } from './vite-plugins/legalPlaceholders'

export default defineConfig({
  plugins: [react(), tailwindcss(), legalPlaceholderCheck()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  // 127.0.0.1:3000 is in the gateway CORS dev list AND auth-service's ALLOWED_CORS_ORIGINS
  // (required for the /auth/refresh CSRF check), so it works with the stock .env files.
  server: { host: '127.0.0.1', port: 3000, strictPort: true },
  preview: { host: '127.0.0.1', port: 3000, strictPort: true },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 700, // the markdown chunk is lazy-loaded with the first assistant message
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          markdown: ['react-markdown', 'remark-gfm', 'remark-math', 'rehype-katex', 'rehype-highlight'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // The default pool fails with EPERM on Windows; keep the default elsewhere (CI runs on Linux).
    ...(process.platform === 'win32' ? { pool: 'vmThreads' as const, maxWorkers: 4 } : {}),
  },
})
