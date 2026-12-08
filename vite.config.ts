import { copyFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The small map-sources read starts with the HTML instead of waiting for the entry script. `crossorigin` (anonymous)
// gives the same-origin credentials mode of the page's own fetch() calls, so the browser reuses the preloaded
// response instead of fetching twice. The catalogue index (~180 KB) and the basemap module (~33 KB brotli) are not
// preloaded: measured on a slow mobile link, both competed with the entry script and delayed first paint.
function firstScreenPreloads(): Plugin {
  return {
    name: 'first-screen-preloads',
    transformIndexHtml: {
      order: 'post',
      handler: () => [{ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href: '/api/map-layers' }, injectTo: 'head' as const }],
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), firstScreenPreloads(), {
    name: 'application-icons',
    async writeBundle() {
      await Promise.all(['favicon.svg', 'icons.svg'].map(file => copyFile('public/' + file, 'dist/' + file)))
    },
  }],
  build: {
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        // React changes far less often than the application, so it keeps its content-hashed file across deploys.
        advancedChunks: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] },
      },
    },
  },
  optimizeDeps: { include: ['@dajiaohuang/orbcraft/terrain'] },
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:4318' } },
})
