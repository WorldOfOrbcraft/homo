import { copyFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { splitModules } from '@dajiaohuang/orbcraft/bundler'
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

// A chunk group that matches by file name can pull a module the site loads with import() into the first screen with no
// warning (Orbcraft docs/bundling.md, "Chunk groups that match a file name"). This fails the build when a chunk the entry
// loads statically holds a module the entry does not reach through static imports. Widening the react group below by a
// bare [\\/]data[\\/] puts Orbcraft's point writers and XML escaping (the tools chunk's) there, 3.0 KB brotli more.
function firstScreenStaysStatic(): Plugin {
  return {
    name: 'first-screen-stays-static',
    apply: 'build',
    generateBundle(_, bundle) {
      const chunks = new Map(Object.values(bundle).flatMap(file => file.type === 'chunk' ? [[file.fileName, file] as const] : []))
      const entry = [...chunks.values()].find(chunk => chunk.isEntry)
      if (!entry?.facadeModuleId) return
      const reached = new Set<string>(), modules = [entry.facadeModuleId]
      for (let id; (id = modules.pop()) !== undefined;) if (!reached.has(id)) { reached.add(id); modules.push(...this.getModuleInfo(id)?.importedIds ?? []) }
      const first = new Set<string>(), files = [entry.fileName]
      for (let file; (file = files.pop()) !== undefined;) if (!first.has(file)) { first.add(file); files.push(...chunks.get(file)?.imports ?? []) }
      const misplaced = [...first].flatMap(file => Object.keys(chunks.get(file)!.modules).filter(id => !id.startsWith('\0') && !reached.has(id)).map(id => file + ': ' + id))
      if (misplaced.length) this.error('modules loaded only with import() are in first-screen chunks:\n' + misplaced.join('\n'))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // Orbcraft's splitModules() splits d3-geo's and d3-array's single published files into modules, so a chunk loaded on
  // demand (an extended projection, the map tools) carries the d3 only it uses instead of leaving it in the first screen.
  plugins: [splitModules(), react(), firstScreenPreloads(), firstScreenStaysStatic(), {
    name: 'application-icons',
    async writeBundle() {
      await Promise.all(['favicon.svg', 'icons.svg'].map(file => copyFile('public/' + file, 'dist/' + file)))
    },
  }],
  build: {
    copyPublicDir: false,
    rolldownOptions: {
      output: {
        // React changes far less often than the application, so it keeps its content-hashed file across deploys. The site's
        // shared/time.ts (1 KB) rides with it: once the basemap chunk carried the political region drawing, Rolldown split that
        // module, which the entry and three lazy chunks share, into a chunk of its own, a fifth first-screen request. d3-geo
        // and Orbcraft's core projection modules ride with it for the same reason: once the map tools and the extended
        // projections came as lazy chunks of their own, Rolldown split them out of the entry into two more first-screen chunks.
        // With splitModules() d3-geo's parts that only a lazy chunk uses stay in that chunk either way: taking d3-geo out of
        // this group keeps 4 requests but moves the same d3 (25.2 against 25.3 KB raw) into the entry, which grows 158.0 to
        // 165.9 KB, and the first screen is 0.2 KB brotli larger (docs/performance.md, tenth round), so it stays here.
        // Orbcraft 0.15.4 (eleventh round): this pattern matches d3-geo's split parts by the module path their ids begin with,
        // not by the part number; written as a test on splitSource(id) it gives the same files byte for byte, and taking
        // d3-geo out still grows the entry from 158.0 to 165.8 KB and the first screen from 119.7 to 120.0 KB brotli.
        advancedChunks: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|d3-geo)[\\/]|orbcraft[\\/]dist[\\/]core[\\/](projection|projectionIds|angles|types)\.js$|shared[\\/]time\.ts$/ }] },
      },
    },
  },
  worker: { plugins: () => [splitModules()] },
  optimizeDeps: { include: ['@dajiaohuang/orbcraft/terrain'] },
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:4318' } },
})
