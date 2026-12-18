import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chartFor, type Capture } from '../map-history'
import { scene, views, insights, type View } from '../universe'
import type { Context } from '../map-explorer'
const period = { start: '2026-01-01', end: '2026-03-15' }
const rows: Capture[] = [
  ['work', 'boundaries'],
  ['boundaries', 'art'],
  ['art', 'friends'],
].map((themes, i) => ({
  id: String(i),
  day: '2026-0' + (i + 1) + '-10',
  topics: [...themes.map((label) => ({ kind: 'theme' as const, label })), { kind: 'mood', label: 'happy' }],
}))
const data = chartFor(rows, period)
const base: Context = {
  key: 'entry:1',
  layer: 'Journal',
  title: 'Print day',
  day: rows[0].day,
  sky: 'Full · Aries',
  href: '',
  topics: [],
  captures: [],
  via: [],
  suggested: [],
}
const context: Context[] = [base, { ...base, key: 'moment:1', layer: 'Life events', title: 'Studio' }]
function build(view: View, keep = ['theme:work']) {
  return scene(data, view, new Map(rows.map((r) => [r.id, r.day])), period, context, [], [], keep)
}
test('each view has finite coordinates and draws only supported counts', () => {
  for (const view of views) {
    const { nodes, links } = build(view)
    assert.ok(nodes.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y)))
    for (const l of links) {
      const a = nodes.find((n) => n.id === l.a)!,
        b = nodes.find((n) => n.id === l.b)!
      assert.equal(a.ids.filter((id) => b.ids.includes(id)).length, l.count)
    }
  }
  assert.ok(build('Hidden links').links.some((l) => l.via))
  assert.equal(build('Emotions').nodes[0].kind, 'mood')
  assert.equal(build('Timeline').nodes.filter((n) => n.kind === 'month').length, 3)
  assert.deepEqual(build('Astrology').nodes.find((n) => n.kind === 'moon')?.ids, ['0'])
  assert.deepEqual(build('Life events').nodes.find((n) => n.kind === 'event')?.ids, ['0'])
  assert.equal(insights(data).length, 3)
})
test('selecting a visible star retains the universe layout', () => {
  assert.deepEqual(build('Universe').nodes, build('Universe', ['theme:art']).nodes)
})
