export type Item = { key: string; label: string; day: string | null; detail: string | null }
export type Edge = { id: string; a: string; b: string }
export const kinds = ['Observation', 'Question', 'Milestone', 'Transit', 'Chapter'] as const
export const labels: Record<string, string> = {
  entry: 'Journal',
  capture: 'Stelloquy',
  topic: 'Mind map',
  pattern: 'Pattern',
  forecast: 'Forecast',
  take: 'Forecast topic',
  moment: 'Moment',
}
export const kind = (key: string) => key.split(':', 1)[0]
/** An astrologer's words: a whole forecast or one topic from it. */
export const isForecast = (key: string) => ['forecast', 'take'].includes(kind(key))
export const forecastSource = (key: string) =>
  kind(key) === 'take' ? '/forecasts/topic/' + key.slice(5) : '/forecasts?open=' + key.slice(9)
export const oracleOnly = (key: string) => ['pattern', 'capture', 'topic'].includes(kind(key))
export const hub = (key: string) => '/insights/connections?focus=' + encodeURIComponent(key)

// Compare only the recorded Moon phase and sign. Multiple entries on the same day are one sky.
export function matchingSkies(items: Item[], current?: Item) {
  if (!current || kind(current.key) !== 'entry' || !current.detail?.includes(' · ')) return []
  return items.filter(
    (i) => kind(i.key) === 'entry' && i.detail === current.detail && i.day && i.day !== current.day,
  )
}

export function yearItems(items: Item[], edges: Edge[], year: string) {
  const connected = new Set(edges.flatMap((e) => [e.a, e.b]))
  return items.filter((i) => i.day?.startsWith(year) && (kind(i.key) === 'moment' || connected.has(i.key)))
}
export function adjacent(edges: Edge[], key: string) {
  return edges.flatMap((e) =>
    e.a === key ? [{ id: e.id, key: e.b }] : e.b === key ? [{ id: e.id, key: e.a }] : [],
  )
}
export function withReferences<T extends { id: string }>(rows: T[], edges: Edge[]) {
  return rows.map((row) => ({
    ...row,
    forecast_links: adjacent(edges, 'forecast:' + row.id)
      .filter((x) => ['pattern', 'topic'].includes(kind(x.key)))
      .map((x) => ({ id: x.id, kind: kind(x.key), target: x.key.slice(x.key.indexOf(':') + 1) })),
  }))
}
export function bridges(items: Item[], edges: Edge[], key: string) {
  const direct = new Set(adjacent(edges, key).map((x) => x.key))
  const paths = new Map<string, string[]>()
  for (const { a, b } of edges) {
    const [via, end] = direct.has(a) ? [a, b] : [b, a]
    if (direct.has(via) && end !== key && !direct.has(end)) paths.set(end, [...(paths.get(end) ?? []), via])
  }
  return items
    .filter((i) => paths.has(i.key))
    .map((i) => ({ item: i, via: paths.get(i.key)! }))
    .sort((a, b) => b.via.length - a.via.length)
}
