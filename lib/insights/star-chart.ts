/**
 * Layout and wording for the Mind map star chart. Pure: no React, no server
 * imports, so it is unit-testable.
 */

export type TopicKind = 'theme' | 'natal_aspect' | 'transit_aspect' | 'hd_element' | 'mood'

export interface ChartNode { id: string; kind: TopicKind; label: string; count: number; sampleCaptureIds?: string[]; months?: Array<{ month: string; count: number }> }
export interface ChartEdge { source: string; target: string; weight: number }
/** `rank` is the star's place within its kind, 0 for the most frequent. */
export interface PlacedStar extends ChartNode { x: number; y: number; magnitude: 1 | 2 | 3; rank: number }

export const KIND_META: Record<TopicKind, { label: string; plural: string; color: string }> = {
  theme: { label: 'Theme', plural: 'Themes', color: '#a98aef' },
  natal_aspect: { label: 'Natal aspect', plural: 'Natal aspects', color: '#c1dcef' },
  transit_aspect: { label: 'Transit aspect', plural: 'Transit aspects', color: '#6798cb' },
  hd_element: { label: 'Human Design', plural: 'Human Design', color: '#b08cdc' },
  mood: { label: 'Mood', plural: 'Moods', color: '#df9b3f' },
}

/** The four outer kinds and the middle of their sector, in degrees (0 is east, clockwise). */
export const SECTORS: Array<[Exclude<TopicKind, 'theme'>, number]> = [
  ['natal_aspect', -135], ['transit_aspect', -45], ['hd_element', 45], ['mood', 135],
]

/** 1 is brightest: in 10 or more captures; 2: five to nine; 3: fewer. */
export function magnitude(count: number): 1 | 2 | 3 {
  return count >= 10 ? 1 : count >= 5 ? 2 : 3
}

const rad = (deg: number) => (deg * Math.PI) / 180

/**
 * Themes go in the inner disc, spread by the golden angle so they never line
 * up; each outer kind fans across its own sector in three staggered bands,
 * brighter stars nearer the centre. Caps keep the chart readable.
 */
export function layoutStarChart(
  nodes: ChartNode[],
  opts: { cx: number; cy: number; radius: number; maxThemes?: number; maxPerKind?: number; focus?: string | null },
): PlacedStar[] {
  const { cx, cy, radius, maxThemes = 12, maxPerKind = 12 } = opts
  const byCount = [...nodes].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  const out: PlacedStar[] = []
  function visible(kind: TopicKind, cap: number) {
    const group = byCount.filter(n => n.kind === kind)
    const list = group.slice(0, cap)
    const focus = group.find(n => n.id === opts.focus)
    if (focus && cap && !list.includes(focus)) list[list.length - 1] = focus
    return list
  }
  visible('theme', maxThemes).forEach((n, i) => {
    const angle = -150 + i * 137.508
    const r = i === 0 ? radius * 0.18 : radius * (0.26 + ((i * 0.37) % 1) * 0.34)
    out.push({ ...n, x: cx + Math.cos(rad(angle)) * r, y: cy + Math.sin(rad(angle)) * r, magnitude: magnitude(n.count), rank: i })
  })
  for (const [kind, centre] of SECTORS) {
    const list = visible(kind, maxPerKind)
    list.forEach((n, i) => {
      const spread = list.length === 1 ? 0 : -36 + (72 / (list.length - 1)) * i
      const r = radius * (0.8 - Math.min(n.count, 12) * 0.012 + (i % 3) * 0.045)
      out.push({ ...n, x: cx + Math.cos(rad(centre + spread)) * r, y: cy + Math.sin(rad(centre + spread)) * r, magnitude: magnitude(n.count), rank: i })
    })
  }
  return out.map(s=>({...s, x:Number(s.x.toFixed(4)), y:Number(s.y.toFixed(4))}))
}

/**
 * Where a star's name sits at zoom `k`, in chart units: themes above the
 * star in a larger face, other tags below. Names keep their size on screen,
 * so in chart units they shrink as the chart zooms in.
 */
export function labelBox(star: PlacedStar, k: number, selected = false): { x0: number; x1: number; y0: number; y1: number; baseline: number; fontSize: number } {
  const theme = star.kind === 'theme'
  const m = 1 / Math.sqrt(k), t = 1 / k
  const fontSize = (theme ? 15 : 10.5) * t
  const baseline = theme ? star.y - (selected ? 30 : 15) * m : star.y + 17 * m
  const half = (star.label.length * fontSize * 0.55) / 2 + 3 * t
  return { x0: star.x - half, x1: star.x + half, y0: baseline - fontSize, y1: baseline + 3 * t, baseline, fontSize }
}

/**
 * Which stars are named at zoom `k`: the `first` ids (the selected star and
 * its lines), then themes, then the other kinds a rank at a time, skipping any
 * name that would overlap one already placed. Zooming in makes room, so more
 * stars are named; the rest show their name on hover or focus.
 */
export function pickLabels(stars: PlacedStar[], k: number, first: string[] = [], selectedId?: string): Set<string> {
  const firstSet = new Set(first)
  const order = [
    ...first.flatMap(id => stars.filter(s => s.id === id)),
    ...stars.filter(s => !firstSet.has(s.id)).sort((a, b) =>
      Number(a.kind !== 'theme') - Number(b.kind !== 'theme') || a.rank - b.rank || b.count - a.count),
  ]
  const placed: Array<ReturnType<typeof labelBox>> = []
  const named = new Set<string>()
  for (const s of order) {
    const box = labelBox(s, k, s.id === selectedId)
    if (!firstSet.has(s.id) && placed.some(p => box.x0 < p.x1 && p.x0 < box.x1 && box.y0 < p.y1 && p.y0 < box.y1)) continue
    placed.push(box)
    named.add(s.id)
  }
  return named
}

export type Direction = 'up' | 'down' | 'left' | 'right'
const DIR: Record<Direction, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/**
 * The star to move to from `fromId` with an arrow key: the nearest one within
 * 60 degrees of that direction, favouring stars straight ahead. Null at the edge.
 */
export function nearestInDirection(stars: PlacedStar[], fromId: string, direction: Direction): string | null {
  const from = stars.find(s => s.id === fromId)
  if (!from) return null
  const [dx, dy] = DIR[direction]
  let best: { id: string; score: number } | null = null
  for (const s of stars) {
    if (s.id === from.id) continue
    const vx = s.x - from.x, vy = s.y - from.y
    const dist = Math.hypot(vx, vy)
    if (!dist) continue
    const cos = (vx * dx + vy * dy) / dist
    if (cos < 0.5) continue
    const score = dist * (1 + 2 * (1 - cos))
    if (!best || score < best.score) best = { id: s.id, score }
  }
  return best?.id ?? null
}

/** A node's strongest connections, heaviest first. */
export function linesFrom(id: string, edges: ChartEdge[], visible: Set<string>, limit = 5): Array<{ other: string; weight: number }> {
  return edges
    .filter(e => (e.source === id || e.target === id) && visible.has(e.source === id ? e.target : e.source))
    .map(e => ({ other: e.source === id ? e.target : e.source, weight: e.weight }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, limit)
}

/**
 * A plain, factual line about the selected star: how often it comes up and
 * what it most often travels with. No interpretation; that belongs in
 * Stelloquy, where the member can push back.
 */
export function describeStar(star: ChartNode, rank: number, captureCount: number, companions: string[]): string {
  const how = captureCount === 1
    ? `${star.label} appeared in the one saved conversation in this view.`
    : star.kind === 'theme' && rank === 0
    ? `${star.label} is the theme you return to most, in ${star.count} of your ${captureCount} saved conversations.`
    : `${star.label} came up in ${star.count} of your ${captureCount} saved conversations.`
  if (!companions.length) return how
  const withWhat = companions.length === 1 ? companions[0] : `${companions.slice(0, -1).join(', ')} and ${companions.at(-1)}`
  return `${how} It most often comes up alongside ${withWhat}.`
}

/** The start date (YYYY-MM-DD) for a time range, or null for all time. */
export function rangeStart(range: '30d' | 'quarter' | 'year', today: string): string | null {
  const d = new Date(today + 'T12:00:00Z')
  if (range === '30d') { d.setUTCDate(d.getUTCDate() - 29); return d.toISOString().slice(0, 10) }
  if (range === 'quarter') return `${today.slice(0, 4)}-${String(Math.floor(d.getUTCMonth() / 3) * 3 + 1).padStart(2, '0')}-01`
  return `${today.slice(0, 4)}-01-01`
}

/** "Oct 2026" for a YYYY-MM month. */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-15T12:00:00Z`))
}

/** That month on the Reviews timeline. */
export function monthReviewHref(month: string): string {
  return `/reviews?year=${month.slice(0, 4)}&month=${Number(month.slice(5, 7))}`
}
