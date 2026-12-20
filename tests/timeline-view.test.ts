import {expect, test} from 'bun:test'
import {bandRects, densityPath, placeDensity} from '../shared/timelineView'
import {chronologyScales} from '../shared/chronology'
import {FULL_WINDOW, timePosition, zoomTimeWindow, type TimeScale} from '../shared/time'

const scales: TimeScale[] = ['linear', 'log']

test('band edges sit where the timeline puts their ages, on both scales', () => {
  for (const scale of scales) for (const window of [FULL_WINDOW, {older: 200_000, younger: 5_000}, {older: 30_000, younger: -100}]) {
    const width = 900, {rects} = bandRects('ics', scale, window, width, {rows: 3})
    expect(rects.length).toBeGreaterThan(0)
    for (const rect of rects) {
      const unit = chronologyScales.ics.units.find(item => item.id === rect.id)!
      const from = Math.max(0, timePosition(unit.older, scale, window)) * width
      const to = Math.min(1, timePosition(unit.younger, scale, window)) * width
      expect(Math.abs(rect.x - from)).toBeLessThan(1e-6)
      expect(Math.abs(rect.x + rect.w - to)).toBeLessThan(1e-6)
      // Titles give the unit's own ages, not the mapped ones of the log index.
      expect(rect.title).toContain(unit.name.zh!)
    }
  }
})

test('zooming in reveals finer ranks and the finest rows are kept', () => {
  const whole = bandRects('ics', 'linear', FULL_WINDOW, 1000, {rows: 3})
  expect(whole.ranks).toEqual(['period', 'epoch', 'age'])
  const two = bandRects('ics', 'linear', FULL_WINDOW, 1000, {rows: 2})
  expect(two.ranks).toEqual(['epoch', 'age'])
  expect(new Set(two.rects.map(rect => rect.row))).toEqual(new Set([0, 1]))
  // On a narrow strip the stages are too thin: only the coarser ranks are shown, and one row keeps the finest of them.
  const narrow = bandRects('ics', 'linear', FULL_WINDOW, 120, {rows: 1})
  expect(narrow.ranks.length).toBe(1)
  expect(narrow.ranks[0]).not.toBe('age')
  // Within the Holocene the three Holocene stages are the finest row.
  const holocene = bandRects('ics', 'linear', {older: 11_700, younger: -100}, 360, {rows: 1})
  expect(holocene.ranks).toEqual(['age'])
  expect(holocene.rects.map(rect => rect.id)).toEqual(['greenlandian', 'northgrippian', 'meghalayan'])
})

test('marine isotope stages are one row with their colours, and a name is written only where it fits', () => {
  const window = zoomTimeWindow(FULL_WINDOW, 'linear', 200_000, .1)
  const {ranks, rects} = bandRects('mis', 'linear', window, 800)
  expect(ranks).toEqual(['age'])
  expect(rects.every(rect => rect.row === 0 && rect.color)).toBe(true)
  for (const rect of rects) if (rect.label) expect(rect.w).toBeGreaterThanOrEqual(rect.label.length * 7 + 6)
  expect(bandRects('mis', 'linear', window, 0).rects).toEqual([])
})

test('place density counts dated places in every slice their range reaches', () => {
  const window = {older: 100, younger: 0}
  const records = [
    {places: [{older: 100, younger: 0, dated: true}]},
    {places: [{older: 55, younger: 45, dated: true}, {older: 55, younger: 45, dated: false}]},
    {places: [{older: 5, younger: null, dated: true}, {older: null, younger: null, dated: true}]},
    {places: [{older: 500, younger: 200, dated: true}]},
    {},
  ]
  const counts = placeDensity(records, 'linear', window, 10)
  expect([...counts]).toEqual([1, 1, 1, 1, 2, 2, 1, 1, 1, 2])
  expect([...placeDensity([], 'linear', window, 4)]).toEqual([0, 0, 0, 0])
})

test('the density area is closed on the axis and scaled by the square root', () => {
  expect(densityPath([0, 0], 0, 10, 40, 10)).toBe('')
  const d = densityPath([1, 4], 12, 100, 40, 12)
  expect(d.startsWith('M12.0 40')).toBe(true)
  expect(d.endsWith('L112.0 40Z')).toBe(true)
  expect(d).toContain('L12.0 34.0')
  expect(d).toContain('L62.0 28.0')
})
