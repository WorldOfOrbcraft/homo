import {expect, test} from 'bun:test'
import {FULL_WINDOW, MAX_AGE, MIN_AGE, axisAge, axisValue, panTimeWindow, timeAt, timePosition, zoomTimeWindow, type TimeScale, type TimeWindow} from '../shared/time'

// The page's time axis before it used Orbcraft's mapping (shared/time.ts at 1e07c17), as the reference.
const KNEE = 1_000
const transform = (scale: TimeScale) => (value: number) => scale === 'log' ? Math.sign(value) * Math.log1p(Math.abs(value) / KNEE) : value
function oldPosition(age: number, scale: TimeScale, window: TimeWindow) {
  const t = transform(scale)
  return (t(window.older) - t(age)) / (t(window.older) - t(window.younger))
}
function oldAt(position: number, scale: TimeScale, window: TimeWindow) {
  const p = Math.max(0, Math.min(1, position))
  if (p === 0) return window.older
  if (p === 1) return window.younger
  if (scale === 'linear') return window.older + (window.younger - window.older) * p
  const t = transform('log'), value = t(window.older) * (1 - p) + t(window.younger) * p
  return Math.sign(value) * KNEE * Math.expm1(Math.abs(value))
}
function oldZoom(window: TimeWindow, scale: TimeScale, age: number, factor: number): TimeWindow {
  const center = Math.max(0, Math.min(1, oldPosition(age, scale, window)))
  const left = oldPosition(window.older, scale, FULL_WINDOW), right = oldPosition(window.younger, scale, FULL_WINDOW)
  const span = Math.max(.0001, Math.min(1, (right - left) * factor)), anchor = oldPosition(age, scale, FULL_WINDOW)
  const start = Math.max(0, Math.min(1 - span, anchor - span * center))
  return {older: oldAt(start, scale, FULL_WINDOW), younger: oldAt(start + span, scale, FULL_WINDOW)}
}

// A small deterministic generator, so a failure names the same case on every run.
function random(seed: number) {
  return () => {seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32}
}
const scales: TimeScale[] = ['linear', 'log']
const close = (a: number, b: number, scale: TimeScale) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) + (scale === 'log' ? 1e-6 : 0)

test('axis values run with age on both scales and come back', () => {
  for (const scale of scales) {
    let previous = -Infinity
    for (const age of [MIN_AGE, -100, -1, 0, 1, 999, 1000, 11_700, 129_000, 2_580_000, MAX_AGE]) {
      const value = axisValue(age, scale)
      expect(value).toBeGreaterThan(previous)
      previous = value
      expect(close(axisAge(value, scale), age, scale)).toBe(true)
    }
  }
})

test('positions are those of the old axis, bit for bit', () => {
  const next = random(7)
  for (const scale of scales) for (let i = 0; i < 2000; i++) {
    const a = MIN_AGE + next() * (MAX_AGE - MIN_AGE), b = MIN_AGE + next() * (MAX_AGE - MIN_AGE)
    const window = {older: Math.max(a, b), younger: Math.min(a, b)}
    if (window.older === window.younger) continue
    const age = MIN_AGE + next() * (MAX_AGE - MIN_AGE)
    expect(timePosition(age, scale, window)).toBe(oldPosition(age, scale, window))
  }
})

test('ages at positions agree with the old axis within rounding, and the edges are exact', () => {
  const next = random(11)
  for (const scale of scales) for (let i = 0; i < 2000; i++) {
    const a = MIN_AGE + next() * (MAX_AGE - MIN_AGE), b = MIN_AGE + next() * (MAX_AGE - MIN_AGE)
    const window = {older: Math.max(a, b), younger: Math.min(a, b)}
    const p = next() * 1.2 - .1
    expect(close(timeAt(p, scale, window), oldAt(p, scale, window), scale)).toBe(true)
    expect(timeAt(0, scale, window)).toBe(window.older)
    expect(timeAt(1, scale, window)).toBe(window.younger)
  }
})

test('zooming keeps the old windows: the age stays put and the window moves rather than shrinks at the ends', () => {
  const next = random(23)
  for (const scale of scales) for (let i = 0; i < 2000; i++) {
    const a = MIN_AGE + next() * (MAX_AGE - MIN_AGE), b = MIN_AGE + next() * (MAX_AGE - MIN_AGE)
    const window = i % 5 === 0 ? FULL_WINDOW : {older: Math.max(a, b), younger: Math.min(a, b)}
    if (oldPosition(window.younger, scale, FULL_WINDOW) - oldPosition(window.older, scale, FULL_WINDOW) < 1e-4) continue
    const age = MIN_AGE + next() * (MAX_AGE - MIN_AGE), factor = [.5, 2, .25, 4, .9, 1.1][i % 6]
    const now = zoomTimeWindow(window, scale, age, factor), old = oldZoom(window, scale, age, factor)
    const position = (value: number) => oldPosition(value, scale, FULL_WINDOW)
    expect(Math.abs(position(now.older) - position(old.older))).toBeLessThan(1e-9)
    expect(Math.abs(position(now.younger) - position(old.younger))).toBeLessThan(1e-9)
  }
})

test('the whole line comes back exactly, so the full-range state is recognised', () => {
  for (const scale of scales) {
    expect(zoomTimeWindow({older: 3_000_000, younger: 10_000}, scale, 50_000, 1000)).toEqual(FULL_WINDOW)
    expect(zoomTimeWindow(FULL_WINDOW, scale, 50_000, 2)).toEqual(FULL_WINDOW)
    expect(panTimeWindow(FULL_WINDOW, scale, .3)).toEqual(FULL_WINDOW)
  }
})

test('panning moves by a share of the window and stops at either end with the span kept', () => {
  for (const scale of scales) {
    const window = zoomTimeWindow(FULL_WINDOW, scale, scale === "log" ? 60_000 : 3_000_000, .05)
    const span = (w: TimeWindow) => axisValue(w.older, scale) - axisValue(w.younger, scale)
    const moved = panTimeWindow(window, scale, .25)
    expect(Math.abs(timePosition(moved.older, scale, window) - .25)).toBeLessThan(1e-9)
    expect(Math.abs(span(moved) - span(window))).toBeLessThan(1e-9 * span(window))
    const end = panTimeWindow(window, scale, 1e6)
    expect(end.younger).toBe(MIN_AGE)
    expect(Math.abs(span(end) - span(window))).toBeLessThan(1e-6 * span(window))
    const start = panTimeWindow(window, scale, -1e6)
    expect(start.older).toBe(MAX_AGE)
  }
})

test('the narrowest window is a ten-thousandth of the line, about the zoom age', () => {
  for (const scale of scales) {
    let window: TimeWindow = FULL_WINDOW
    for (let i = 0; i < 40; i++) window = zoomTimeWindow(window, scale, 45_000, .5)
    const total = axisValue(MAX_AGE, scale) - axisValue(MIN_AGE, scale)
    const span = axisValue(window.older, scale) - axisValue(window.younger, scale)
    expect(Math.abs(span / total - 1e-4)).toBeLessThan(1e-9)
    expect(window.older).toBeGreaterThanOrEqual(45_000)
    expect(window.younger).toBeLessThanOrEqual(45_000)
  }
})
