import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chartFor, compareMaps, timeline, windowsFor, type Capture } from '../map-history'
import { layoutStarChart } from '../star-chart'

const theme = { kind: 'theme' as const, label: 'career' }
const mood = { kind: 'mood' as const, label: 'rest' }
const rows: Capture[] = [
  { id: '1', day: '2026-01-01', topics: [theme, theme, mood] },
  { id: '2', day: '2025-12-31', topics: [theme] },
  { id: '3', day: '2025-12-30', topics: [mood, theme] },
  { id: '4', day: '2025-12-01', topics: [{ ...theme, label: 'earlier' }] },
]
test('equal preceding windows have no overlaps at leap days and year boundaries', () => {
  const period = windowsFor('30d', '2026-01-01', '2020-01-01')
  assert.deepEqual(period, {
    current: { start: '2025-12-03', end: '2026-01-01' },
    previous: { start: '2025-11-03', end: '2025-12-02' },
  })
  assert.deepEqual(timeline(windowsFor('quarter', '2024-03-02', '2023-01-01').current), [
    '2024-01-31',
    '2024-02-29',
    '2024-03-02',
  ])
  assert.deepEqual(windowsFor('year', '2024-01-01', '2020-01-01').previous, {
    start: '2023-12-31',
    end: '2023-12-31',
  })
})
test('counts a save once per topic and pair and keeps evidence in input order', () => {
  const { current, previous } = windowsFor('30d', '2026-01-01', '2020-01-01')
  const now = chartFor(rows, current)
  assert.equal(now.captureCount, 3)
  assert.deepEqual(now.nodes[0].sampleCaptureIds, ['1', '2', '3'])
  assert.deepEqual(now.nodes[0].months, [
    { month: '2025-12', count: 2 },
    { month: '2026-01', count: 1 },
  ])
  assert.equal(now.edges[0].weight, 2)
  assert.deepEqual(
    compareMaps(now, chartFor(rows, previous)).map((n) => [n.label, n.was, n.now]),
    [
      ['career', 0, 3],
      ['rest', 0, 2],
      ['earlier', 1, 0],
    ],
  )
})
test('a saved subset never manufactures an edge or falls back to all when empty', () => {
  const { current } = windowsFor('all', '2026-01-01', '2025-12-01')
  const group = chartFor(rows, current, ['mood:rest', 'theme:earlier'])
  assert.equal(group.captureCount, 3)
  assert.equal(group.edges.length, 0)
  assert.equal(chartFor(rows, current, []).captureCount, 0)
})
test('a low-ranked search result replaces the last slot without displacing the brightest star', () => {
  const nodes = Array.from({ length: 12 }, (_, i) => ({ ...theme, id: String(i), count: 12 - i }))
  const stars = layoutStarChart(nodes, { cx: 0, cy: 0, radius: 50, maxThemes: 8, focus: '11' })
  assert.equal(stars.length, 8)
  assert.equal(stars[0].id, '0')
  assert.equal(stars.at(-1)?.id, '11')
})
