import { mkdir, copyFile } from 'node:fs/promises'
import react from '@vitejs/plugin-react'
import { firstScreenGuard, orbcraftModules, splitModules } from '@dajiaohuang/orbcraft/bundler'
import { defineConfig } from 'vite'

// The first-screen chunk's Orbcraft modules: the build files that define the names the site imports from Orbcraft's root
// entry (the list below, read from src/ and shared/; a name added later falls out of the group until it is listed). Since
// 0.37 orbcraftModules() takes names and `imports: false` keeps their own imports out, where the root entry's whole
// closure (104 files, 79 of them projection names the site never reads) was in this chunk: the first screen's gzip
// went from 178.4 to 176.5 KiB, the chunk from 264.1 to 259.2 kB (also adding the adapters' and view/interact's names was 176.7).
const coreModules = orbcraftModules({'.': [
  'LatestRequest', 'resolveQuality', 'withPrecision', 'wrapLongitude', 'wrapAngle', 'nearestLongitude', 'antimeridianOffset', 'centralAngle', 'RAD',
  'simplifyCoast', 'outsideRegion', 'rewindForD3', 'matchZoom', 'normalizeCamera', 'registeredProjections',
]}, {imports: false})
const reactGroup = /node_modules[\\/](react|react-dom|scheduler|d3-geo)[\\/]|shared[\\/]time\.ts$/

// https://vite.dev/config/
export default defineConfig({
  // Orbcraft's splitModules() splits d3-geo's and d3-array's single published files into modules, so a chunk loaded on
  // demand (an extended projection, the map tools) carries the d3 only it uses instead of leaving it in the first screen.
  // firstScreenGuard() fails the build when a chunk the entry loads statically holds a module only import() reaches: a
  // chunk group that matches by file name can pull one in without a warning (Orbcraft docs/bundling.md). Widening the
  // react group below by a bare [\\/]data[\\/] puts Orbcraft's point writers and XML escaping (the tools chunk's) there.
  // Since 0.15.7 the guard allows the bundler's own modules (ids starting with \0, such as Rolldown's runtime in the react
  // chunk) and skips a worker built as one file, so it runs on the workers too and needs no allow.
  plugins: [splitModules(), react(), firstScreenGuard(), {
    name: 'application-static-assets',
    async writeBundle() {
      const { default: manifest } = await import('./shared/boundaries.json', {with:{type:'json'}})
      const {readingFiles}=await import('./scripts/check-reading.mjs')
      await mkdir('dist/reading',{recursive:true})
      for(const url of readingFiles)await copyFile('public'+url,'dist'+url)
      await mkdir('dist/boundaries', {recursive:true})
      for (const {url} of manifest.shards) {
        if (!/^\/boundaries\/[a-f0-9]{24}\.json\.gz$/.test(url)) throw Error('Invalid boundary path')
        await copyFile('public' + url, 'dist' + url)
      }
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
        // Orbcraft 0.15.4 (eleventh round; Rolldown 1.4 renamed advancedChunks to codeSplitting, same groups): this pattern matches d3-geo's split parts by the module path their ids begin with,
        // not by the part number; written as a test on splitSource(id) it gives the same files byte for byte, and taking
        // d3-geo out still grows the entry from 158.0 to 165.8 KB and the first screen from 119.7 to 120.0 KB brotli.
        codeSplitting: { groups: [{ name: 'react', test: id => reactGroup.test(id) || coreModules.test(id) }] },
      },
    },
  },
  worker: { format: 'es', plugins: () => [splitModules(), firstScreenGuard()] },
  optimizeDeps: { include: ['@dajiaohuang/orbcraft/terrain'] },
  server: { host: '127.0.0.1', proxy: { '/api': 'http://127.0.0.1:4318' } },
})
