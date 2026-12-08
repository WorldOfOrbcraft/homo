import { copyFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// First-screen requests that otherwise wait for the entry script to run: the basemap module the map imports at once,
// and the two API reads the page always makes. `crossorigin` (anonymous) gives the same-origin credentials mode of
// the page's own fetch() calls, so the browser reuses the preloaded responses instead of fetching twice.
function firstScreenPreloads(): Plugin {
  return {
    name: 'first-screen-preloads',
    transformIndexHtml: {
      order: 'post',
      handler(_html, context) {
        const basemap = Object.values(context.bundle ?? {}).find(chunk => chunk.type === 'chunk' && chunk.facadeModuleId?.endsWith('/src/geography/basemap.ts'))
        return [
          ...(basemap ? [{ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: '/' + basemap.fileName }, injectTo: 'head' as const }] : []),
          ...['/api/catalogue?view=index', '/api/map-layers'].map(href => ({ tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: 'anonymous', href }, injectTo: 'head' as const })),
        ]
      },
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
