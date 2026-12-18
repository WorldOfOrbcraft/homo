import {expect, test} from 'bun:test'
import {TerrainRenderer} from '../src/geography/TerrainRenderer'

const COMPLETION = 0x91b1

interface FakeProgram {id: number, done: boolean, deleted: boolean, failing: boolean}

/**
 * WebGL 2 stand-in: with `parallel` a program completes only when the test says so, and every read that would
 * wait for the driver (link status, uniforms, attributes or use before completion) is recorded.
 */
function fakeGl({parallel = true, fail = false} = {}) {
  const calls: string[] = []
  const blocking: string[] = []
  const programs: FakeProgram[] = []
  const constants = new Map<string, number>()
  const gl = new Proxy({}, {
    get(_target, key: string) {
      if (key === 'isContextLost') return () => false
      if (key === 'getExtension') return (name: string) => parallel && name === 'KHR_parallel_shader_compile' ? {COMPLETION_STATUS_KHR: COMPLETION} : null
      if (key === 'getParameter') return () => 4096
      if (key === 'createProgram') return () => {
        const p = {id: programs.length, done: !parallel, deleted: false, failing: fail}
        programs.push(p)
        return p
      }
      if (key === 'getProgramParameter') return (p: FakeProgram, name: number) => {
        if (name === COMPLETION) return p.done
        if (!p.done) blocking.push(`link status #${p.id}`)
        p.done = true
        return !p.failing
      }
      if (key === 'getProgramInfoLog') return () => 'failed'
      for (const read of ['getUniformLocation', 'getAttribLocation'])
        if (key === read) return (p: FakeProgram, name: string) => { if (!p.done) blocking.push(`${read} #${p.id}`); calls.push(`${read} ${name}`); return read === 'getAttribLocation' ? 0 : {name} }
      if (key === 'useProgram') return (p: FakeProgram) => { if (!p.done) blocking.push(`use #${p.id}`); calls.push(`use #${p.id}`) }
      if (key === 'deleteProgram') return (p: FakeProgram) => { p.deleted = true }
      if (key.startsWith('create')) return () => ({})
      if (/^[A-Z0-9_]+$/.test(key)) {
        if (!constants.has(key)) constants.set(key, 1000 + constants.size)
        return constants.get(key)
      }
      return () => { calls.push(key) }
    },
  })
  return {gl, calls, blocking, programs, finish() { for (const p of programs) p.done = true }}
}

function fakeCanvas(gl: unknown) {
  return {width: 0, height: 0, style: {}, getContext: (kind: string) => kind === 'webgl2' ? gl : null} as unknown as HTMLCanvasElement
}

const frame = {camera: {center: [20, 10] as [number, number], zoom: 1}, projection: 'equal-earth' as const, size: {width: 64, height: 48}, pixelRatio: 1, scale: 100}
const draws = (calls: string[]) => calls.filter(name => name === 'drawArrays').length

test('without KHR_parallel_shader_compile the constructor links and throws on failure, releasing the program', () => {
  const ok = fakeGl({parallel: false})
  const renderer = new TerrainRenderer(fakeCanvas(ok.gl), {deferCompile: true})
  expect(ok.calls).toContain('getUniformLocation overview')
  renderer.draw(frame as never)
  expect(draws(ok.calls)).toBe(1)
  renderer.dispose()
  expect(ok.programs[0].deleted).toBe(true)

  const broken = fakeGl({parallel: false, fail: true})
  let told = 0
  expect(() => new TerrainRenderer(fakeCanvas(broken.gl), {onFailure: () => { told++ }})).toThrow('Terrain program link failed')
  expect(broken.programs[0].deleted).toBe(true)
  expect(told).toBe(0)
})

test('by default the constructor still waits for the link', () => {
  const fake = fakeGl()
  new TerrainRenderer(fakeCanvas(fake.gl)).dispose()
  expect(fake.blocking).toEqual(['link status #0'])
})

test('deferCompile: no wait while nothing is ready; the first draw with content waits for the rest of the link', () => {
  const fake = fakeGl()
  const renderer = new TerrainRenderer(fakeCanvas(fake.gl), {deferCompile: true})
  expect(fake.blocking).toEqual([])
  renderer.draw(frame as never)
  // Every pixel would be discarded: a clear, no draw, no read that waits.
  expect(draws(fake.calls)).toBe(0)
  expect(fake.calls).toContain('clear')
  expect(fake.blocking).toEqual([])
  renderer.setPixels(new Uint8Array(4), 1, 1, [-180, -90, 180, 90])
  renderer.draw(frame as never)
  expect(draws(fake.calls)).toBe(1)
  expect(fake.blocking).toEqual(['link status #0'])
  // Samplers are bound to their units once the program is there.
  for (const name of ['overview', 'regional', 'detail', 'paleo', 'paleoDetail']) expect(fake.calls).toContain(`getUniformLocation ${name}`)
  renderer.dispose()
  expect(fake.programs[0].deleted).toBe(true)
})

test('deferCompile: a link that finishes in the background is used without waiting', () => {
  const fake = fakeGl()
  const renderer = new TerrainRenderer(fakeCanvas(fake.gl), {deferCompile: true})
  fake.finish()
  renderer.setPaleoPixels(new Uint8Array(4), 1, 1, 'k')
  renderer.draw(frame as never)
  expect(draws(fake.calls)).toBe(1)
  expect(fake.blocking).toEqual([])
  renderer.dispose()
})

test('deferCompile: a failed link is reported once, in the background, and draws nothing', async () => {
  const fake = fakeGl({fail: true})
  let told = 0
  const renderer = new TerrainRenderer(fakeCanvas(fake.gl), {deferCompile: true, onFailure: () => { told++ }})
  fake.finish()
  await Bun.sleep(60)
  expect(told).toBe(1)
  renderer.setPixels(new Uint8Array(4), 1, 1, [-180, -90, 180, 90])
  renderer.draw(frame as never)
  expect(draws(fake.calls)).toBe(0)
  expect(told).toBe(1)
  expect(fake.programs[0].deleted).toBe(true)
  renderer.dispose()
})

test('dispose drops a program still in flight', () => {
  const fake = fakeGl()
  const renderer = new TerrainRenderer(fakeCanvas(fake.gl), {deferCompile: true})
  renderer.dispose()
  expect(fake.programs[0].deleted).toBe(true)
  expect(fake.blocking).toEqual([])
})
