import { kind, type Item } from '../connections/model'
import { patternTitle } from '../insights/pattern-sky'
import { tagsIn, type Source } from './compare'
import type { Reading } from './perspectives'

export type SharedRecord = { item: Item; ids: string[] }
type Base = { key: string; label: string; links: Set<string> }
export type Point = Base &
  ({ type: 'Theme'; tag: string } | { type: 'Forecast'; source: Source } | { type: 'Memory'; item: Item })

// Tags and saved links form edges. Suggested memories are not saved connections.
export function perspectiveGraph(rows: Reading[], shared: SharedRecord[]) {
  const points = new Map<string, Point>()
  function attach(source: Point, target: Point) {
    const node = points.get(target.key) ?? target
    points.set(node.key, node)
    node.links.add(source.key)
    source.links.add(node.key)
  }
  function memory(source: Point, item: Item) {
    const label =
      kind(item.key) === 'pattern' && item.detail && !item.label.startsWith('Moon in ')
        ? patternTitle(item.detail, item.label)
        : item.label
    attach(source, { type: 'Memory', key: 'memory:' + item.key, links: new Set(), label, item })
  }
  for (const { source, linked } of rows) {
    const point: Point = {
      type: 'Forecast',
      source,
      key: 'source:' + source.id,
      label: source.astrologer + ' · ' + source.title,
      links: new Set(),
    }
    points.set(point.key, point)
    for (const tag of tagsIn(source.note, source.origin === 'import')) {
      attach(point, { type: 'Theme', tag, key: 'tag:' + tag, links: new Set(), label: '#' + tag })
    }
    for (const item of linked) memory(point, item)
  }
  for (const { item, ids } of shared) {
    for (const id of ids) {
      const point = points.get('source:' + id)
      if (point) memory(point, item)
    }
  }
  const list = [...points.values()]
  const topics = list.filter((p) => p.type === 'Theme').sort((a, b) => b.links.size - a.links.size)
  const forecasts = list.filter((p) => p.type === 'Forecast')
  return { points, topics, forecasts }
}
