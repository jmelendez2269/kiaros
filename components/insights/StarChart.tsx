'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { K, Kicker } from '@/components/almanac'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import {
  describeStar,
  KIND_META,
  labelBox,
  layoutStarChart,
  linesFrom,
  monthLabel,
  monthReviewHref,
  nearestInDirection,
  pickLabels,
  rangeStart,
  SECTORS,
  type ChartEdge,
  type ChartNode,
  type Direction,
  type PlacedStar,
  type TopicKind,
} from '@/lib/insights/star-chart'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

type Range = '30d' | 'quarter' | 'year'
type MapData = { nodes: ChartNode[]; edges: ChartEdge[]; captureCount: number; excerpts?: Record<string, { date: string; whose: 'member' | 'stelloquy'; text: string }> }

const W = 732, H = 700, CX = 366, CY = 350, R = 318
const MIN_K = 1, MAX_K = 4

/** The chart's zoom (k) and pan (x, y), in viewBox units. `smooth` eases the change in. */
type View = { k: number; x: number; y: number; smooth: boolean }
const REST: View = { k: 1, x: 0, y: 0, smooth: true }
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
/** Keeps the zoomed chart covering the frame, so it can't be dragged off. */
function fitView(v: View): View {
  const k = clamp(v.k, MIN_K, MAX_K)
  return { k, x: clamp(v.x, W * (1 - k), 0), y: clamp(v.y, H * (1 - k), 0), smooth: v.smooth }
}
/** Zoom by `factor` about the viewBox point (px, py), which stays put on screen. */
function zoomAbout(v: View, factor: number, px: number, py: number, smooth: boolean): View {
  const k = clamp(v.k * factor, MIN_K, MAX_K)
  return fitView({ k, x: px - (px - v.x) * (k / v.k), y: py - (py - v.y) * (k / v.k), smooth })
}
const ARROWS: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
const KINDS: TopicKind[] = ['theme', 'natal_aspect', 'transit_aspect', 'hd_element', 'mood']

/** Seeded starfield so the background never shifts. */
const FIELD = (() => {
  let h = 13
  const rand = () => ((h = (h * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: 220 }, () => ({ x: rand() * W, y: rand() * H, r: rand() * 0.9 + 0.2, o: rand() * 0.3 + 0.08, t: rand() }))
})()

/**
 * Mind map as a star chart: themes near the centre as named stars, the four
 * other kinds of tag in the outer band, lines where two came up in the same
 * Stelloquy conversation.
 */
export function StarChart({ today, patternsHref }: { today: string; patternsHref: string }) {
  const { openWith } = useStelloquy()
  const [range, setRange] = useState<Range>('year')
  const [data, setData] = useState<MapData | null>(null)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hiddenKinds, setHiddenKinds] = useState<Set<TopicKind>>(() => new Set())
  const [view, setView] = useState<View>(REST)
  const [dragging, setDragging] = useState(false)
  const [hint, setHint] = useState(false)
  const [query, setQuery] = useState('')
  const svgRef = useRef<SVGSVGElement | null>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  const starRefs = useRef(new Map<string, SVGGElement>())
  /** Pointers down on the chart, in viewBox units, and whether this gesture has moved enough to count as a drag. */
  const gesture = useRef<{ points: Map<number, { x: number; y: number }>; moved: boolean; start: { x: number; y: number } | null }>({ points: new Map(), moved: false, start: null })

  useEffect(() => {
    let cancelled = false
    setError('')
    const since = rangeStart(range, today)
    fetch(`/api/insights/map${since ? `?since=${since}` : ''}`, { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'The mind map could not be loaded.'); return r.json() as Promise<MapData> })
      .then(d => { if (!cancelled) { setData(d); setSelectedId(null); setView(REST) } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'The mind map could not be loaded.') })
    return () => { cancelled = true }
  }, [range, today])

  const placed = useMemo(() => (data ? layoutStarChart(data.nodes, { cx: CX, cy: CY, radius: R - 26 }) : []), [data])
  const stars = useMemo(() => placed.filter(s => !hiddenKinds.has(s.kind)), [placed, hiddenKinds])
  const byId = useMemo(() => new Map(stars.map(s => [s.id, s])), [stars])
  const kindCounts = useMemo(() => {
    const counts = new Map<TopicKind, number>()
    for (const s of placed) counts.set(s.kind, (counts.get(s.kind) ?? 0) + 1)
    return counts
  }, [placed])
  const unplaced = data ? data.nodes.length - placed.length : 0
  const visible = useMemo(() => new Set(stars.map(s => s.id)), [stars])
  const edges = useMemo(() => (data?.edges ?? []).filter(e => visible.has(e.source) && visible.has(e.target)), [data, visible])
  const brightest = stars.find(s => s.kind === 'theme') ?? stars[0]
  const selected = (selectedId && byId.get(selectedId)) || brightest
  const lines = selected ? linesFrom(selected.id, edges, visible) : []
  const linked = new Set(lines.map(l => l.other))
  // Names that fit without overlapping; zooming in makes room for more.
  const linesKey = lines.map(l => l.other).join('|'), selectedKey = selected?.id
  const named = useMemo(
    () => pickLabels(stars, view.k, selectedKey ? [selectedKey, ...linesKey.split('|').filter(Boolean)] : [], selectedKey),
    [stars, view.k, selectedKey, linesKey],
  )
  const themeRank = selected ? stars.filter(s => s.kind === 'theme').findIndex(s => s.id === selected.id) : -1

  /** A client (screen) point in viewBox units. */
  const toChart = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current, m = svg?.getScreenCTM()
    if (!svg || !m) return { x: CX, y: CY }
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }, [])

  const zoomBy = (factor: number) => setView(v => zoomAbout(v, factor, CX, CY, true))
  const resetView = () => setView(REST)

  /** Selects a star and, if the zoomed view has left it out, brings it to the middle. */
  const goTo = useCallback((id: string, opts: { focus?: boolean; zoom?: number } = {}) => {
    const star = byId.get(id)
    if (!star) return
    setSelectedId(id)
    setView(v => {
      const k = Math.max(v.k, opts.zoom ?? v.k)
      const sx = v.x + star.x * v.k, sy = v.y + star.y * v.k
      const inFrame = k === v.k && Math.hypot(sx - CX, sy - CY) < (R - 26) * 0.8
      return inFrame ? v : fitView({ k, x: CX - star.x * k, y: CY - star.y * k, smooth: true })
    })
    if (opts.focus) starRefs.current.get(id)?.focus({ preventScroll: true })
  }, [byId])

  // Ctrl or Cmd with the wheel, and trackpad pinches, zoom. Once zoomed, the plain wheel pans;
  // at rest it scrolls the page as usual, with a hint on how to zoom.
  const hasChart = Boolean(data && stars.length)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    let hintTimer: ReturnType<typeof setTimeout> | undefined
    const onWheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const p = toChart(e.clientX, e.clientY)
        // A trackpad pinch sends small steps; a mouse wheel notch is large, so cap each step.
        setView(v => zoomAbout(v, Math.exp(clamp(-e.deltaY * unit * 0.01, -0.3, 0.3)), p.x, p.y, false))
      } else if (viewRef.current.k > 1) {
        e.preventDefault()
        setView(v => fitView({ ...v, x: v.x - e.deltaX * unit, y: v.y - e.deltaY * unit, smooth: false }))
      } else if (Math.abs(e.deltaY) > 2) {
        setHint(true)
        clearTimeout(hintTimer)
        hintTimer = setTimeout(() => setHint(false), 1800)
      }
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => { svg.removeEventListener('wheel', onWheel); clearTimeout(hintTimer) }
  }, [hasChart, toChart])

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const g = gesture.current
    const p = toChart(e.clientX, e.clientY)
    g.points.set(e.pointerId, p)
    if (g.points.size === 1) { g.moved = false; g.start = p }
  }
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current
    const prev = g.points.get(e.pointerId)
    if (!prev) return
    const p = toChart(e.clientX, e.clientY)
    if (g.points.size === 1) {
      if (!g.moved && g.start && Math.hypot(p.x - g.start.x, p.y - g.start.y) < 6) return
      if (!g.moved) {
        g.moved = true
        setDragging(true)
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      setView(v => fitView({ ...v, x: v.x + (p.x - prev.x), y: v.y + (p.y - prev.y), smooth: false }))
    } else if (g.points.size === 2) {
      const [other] = [...g.points.entries()].filter(([id]) => id !== e.pointerId).map(([, q]) => q)
      const before = Math.hypot(prev.x - other.x, prev.y - other.y)
      const after = Math.hypot(p.x - other.x, p.y - other.y)
      g.moved = true
      if (before > 0) {
        const mid = { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 }
        setView(v => zoomAbout(v, after / before, mid.x, mid.y, false))
      }
    }
    g.points.set(e.pointerId, p)
  }
  const onPointerEnd = (e: ReactPointerEvent<SVGSVGElement>) => {
    const g = gesture.current
    g.points.delete(e.pointerId)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (!g.points.size) setDragging(false)
  }

  /** Arrow keys step between stars; + and − zoom; 0 puts the chart back. */
  const onChartKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const dir = ARROWS[e.key]
    const starId = (e.target as Element).closest?.('[data-star-id]')?.getAttribute('data-star-id')
    if (dir && starId) {
      e.preventDefault()
      const next = nearestInDirection(stars, starId, dir)
      if (next) goTo(next, { focus: true })
    } else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.5) }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1 / 1.5) }
    else if (e.key === '0') { e.preventDefault(); resetView() }
  }

  const findStar = (value: string) => {
    const q = value.trim().toLowerCase()
    if (!q) return
    const match = stars.find(s => s.label.toLowerCase() === q) ?? stars.find(s => s.label.toLowerCase().includes(q))
    if (match) { goTo(match.id, { focus: true, zoom: 2 }); setQuery('') }
  }

  const toggleKind = (kind: TopicKind) => setHiddenKinds(prev => {
    const next = new Set(prev)
    if (next.has(kind)) next.delete(kind)
    else if (next.size < KINDS.length - 1) next.add(kind)
    return next
  })
  const zoomed = view.k > 1.001

  const year = today.slice(0, 4)
  const ranges: Array<[Range, string]> = [['30d', 'Last 30 days'], ['quarter', 'This quarter'], ['year', `All of ${year}`]]

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {data && placed.length ? (
          <div role="group" aria-label="Show or hide each kind of star" className="flex flex-wrap gap-1.5">
            {KINDS.filter(kind => kindCounts.get(kind)).map(kind => {
              const on = !hiddenKinds.has(kind)
              return (
                <button key={kind} type="button" aria-pressed={on} onClick={() => toggleKind(kind)}
                  className="flex items-center gap-2 rounded-full px-3 py-1.5 text-sm transition-opacity"
                  style={{ border: `1px solid ${on ? `${KIND_META[kind].color}66` : K.line}`, background: on ? `${KIND_META[kind].color}14` : 'transparent', color: on ? K.ink : K.inkDim, opacity: on ? 1 : 0.7 }}>
                  <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: on ? KIND_META[kind].color : 'transparent', border: `1px solid ${KIND_META[kind].color}`, boxShadow: on ? `0 0 8px ${KIND_META[kind].color}` : 'none' }} />
                  {KIND_META[kind].plural}
                  <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 12, color: K.inkDim }}>{kindCounts.get(kind)}</span>
                </button>
              )
            })}
          </div>
        ) : <span />}
        <div role="group" aria-label="Time range" className="flex gap-1 rounded-full p-1" style={{ background: K.bg3, border: `1px solid ${K.line}` }}>
          {ranges.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={range === key} onClick={() => setRange(key)} className="rounded-full px-4 py-1.5 text-sm"
              style={{ background: range === key ? K.bg4 : 'transparent', color: range === key ? K.ink : K.inkDim }}>{label}</button>
          ))}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl p-4" style={{ border: '1px solid rgba(254,205,211,0.3)' }}>{error}</p>
      ) : !data ? (
        <p role="status" className="mm-loading flex items-center gap-2" style={{ color: K.inkDim }}><span aria-hidden style={{ color: ACCENT.hi }}>✦</span>Charting your sky…</p>
      ) : !stars.length ? (
        <div className="rounded-2xl p-8" style={{ border: `1px dashed ${K.lineHi}` }}>
          <h2 style={{ margin: 0, fontFamily: K.fSerif, fontSize: 26 }}>Nothing to chart yet</h2>
          <p style={{ marginTop: 10, color: K.inkDim, lineHeight: 1.6 }}>
            {range === 'year'
              ? 'As you save Stelloquy conversations, the themes, aspects, Human Design elements and moods in them appear here as stars.'
              : 'No saved Stelloquy conversations in this stretch. Try a longer range.'}
          </p>
        </div>
      ) : (
        <section aria-label="Star chart mind map" className="mm-chart grid overflow-hidden rounded-2xl lg:grid-cols-[minmax(0,1fr)_320px]"
          style={{ background: `radial-gradient(70% 60% at 30% 30%, ${ACCENT.deeper}1f, transparent 70%), radial-gradient(60% 50% at 80% 90%, #2f5e9a1a, transparent 70%), hsl(var(--stone-950))`, border: `1px solid ${K.line}` }}>
          <div className="relative" onKeyDown={onChartKey}>
          <form className="absolute left-3 top-3 z-10" role="search" onSubmit={e => { e.preventDefault(); findStar(query) }}>
            <label htmlFor="mm-find" className="sr-only">Find a star</label>
            <input id="mm-find" list="mm-find-list" value={query} placeholder="Find a star…" autoComplete="off"
              onChange={e => { setQuery(e.target.value); if (stars.some(s => s.label === e.target.value)) findStar(e.target.value) }}
              className="w-44 rounded-full px-4 py-1.5 text-sm outline-none focus-visible:ring-2 sm:w-52"
              style={{ background: `${K.bg3}e6`, border: `1px solid ${K.line}`, color: K.ink, backdropFilter: 'blur(6px)' }} />
            <datalist id="mm-find-list">
              {[...stars].sort((a, b) => a.label.localeCompare(b.label)).map(s => <option key={s.id} value={s.label}>{KIND_META[s.kind].label}</option>)}
            </datalist>
          </form>
          <div role="group" aria-label="Zoom" className="absolute right-3 top-3 z-10 flex flex-col overflow-hidden rounded-xl"
            style={{ background: `${K.bg3}e6`, border: `1px solid ${K.line}`, backdropFilter: 'blur(6px)' }}>
            {([['+', 'Zoom in', () => zoomBy(1.5), view.k >= MAX_K], ['−', 'Zoom out', () => zoomBy(1 / 1.5), !zoomed], ['⟲', 'Show the whole chart', resetView, !zoomed]] as const).map(([glyph, label, act, off], i) => (
              <button key={label} type="button" aria-label={label} title={label} onClick={act} disabled={off}
                className="grid h-9 w-9 place-items-center text-base disabled:opacity-35"
                style={{ color: K.ink, borderTop: i ? `1px solid ${K.line}` : 'none', cursor: off ? 'default' : 'pointer' }}>{glyph}</button>
            ))}
          </div>
          <p aria-live="polite" className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2 rounded-full px-4 py-1.5 text-xs transition-opacity duration-300"
            style={{ background: `${K.bg3}ee`, border: `1px solid ${K.line}`, color: K.ink, opacity: hint ? 1 : 0, whiteSpace: 'nowrap' }}>
            {hint ? 'Pinch, or hold Ctrl (⌘ on a Mac) and scroll, to zoom' : ''}
          </p>
          <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" role="group" aria-roledescription="star chart"
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
            onClickCapture={e => { if (gesture.current.moved) { e.stopPropagation(); gesture.current.moved = false } }}
            onDoubleClick={e => { const p = toChart(e.clientX, e.clientY); setView(v => zoomAbout(v, 1.8, p.x, p.y, true)) }}
            style={{ display: 'block', touchAction: zoomed ? 'none' : 'pan-y', cursor: dragging ? 'grabbing' : zoomed ? 'grab' : undefined, userSelect: 'none', WebkitUserSelect: 'none' }}
            aria-label={`Star chart of ${stars.length} themes and tags from ${data.captureCount} saved conversations. ${selected ? `${selected.label} is selected.` : ''} Use the arrow keys to move between stars, plus and minus to zoom.`}>
            <defs>
              <radialGradient id="chart-disc"><stop offset="0%" stopColor="#262444" /><stop offset="45%" stopColor="#151729" /><stop offset="100%" stopColor="hsl(var(--stone-950))" /></radialGradient>
              <radialGradient id="chart-core"><stop offset="0%" stopColor={ACCENT.base} stopOpacity={0.22} /><stop offset="100%" stopColor={ACCENT.base} stopOpacity={0} /></radialGradient>
              <filter id="chart-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3" /></filter>
              <filter id="chart-rim" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="6" /></filter>
              {SECTORS.map(([kind, centre]) => {
                const a = (centre * Math.PI) / 180
                return (
                  <radialGradient key={kind} id={`chart-neb-${kind}`} gradientUnits="userSpaceOnUse" cx={CX + Math.cos(a) * R * 0.72} cy={CY + Math.sin(a) * R * 0.72} r={R * 0.55}>
                    <stop offset="0%" stopColor={KIND_META[kind].color} stopOpacity={0.2} />
                    <stop offset="100%" stopColor={KIND_META[kind].color} stopOpacity={0} />
                  </radialGradient>
                )
              })}
              <clipPath id="chart-clip"><circle cx={CX} cy={CY} r={R - 26} /></clipPath>
              {SECTORS.map(([kind, centre], i) => {
                const bottom = centre > 0, rr = bottom ? R - 4 : R - 10
                const a0 = ((centre - 40) * Math.PI) / 180, a1 = ((centre + 40) * Math.PI) / 180
                const [f0, f1] = bottom ? [a1, a0] : [a0, a1]
                return <path key={kind} id={`chart-arc-${i}`} fill="none"
                  d={`M${CX + Math.cos(f0) * rr} ${CY + Math.sin(f0) * rr} A ${rr} ${rr} 0 0 ${bottom ? 0 : 1} ${CX + Math.cos(f1) * rr} ${CY + Math.sin(f1) * rr}`} />
              })}
            </defs>
            <circle className="mm-rim" cx={CX} cy={CY} r={R} fill="none" stroke={ACCENT.base} strokeOpacity={0.35} strokeWidth={6} filter="url(#chart-rim)" />
            <circle cx={CX} cy={CY} r={R} fill="url(#chart-disc)" stroke="hsl(var(--bone) / 0.2)" />
            <g clipPath="url(#chart-clip)">
              {SECTORS.map(([kind]) => <circle key={kind} cx={CX} cy={CY} r={R} fill={`url(#chart-neb-${kind})`} />)}
              <circle className="mm-core" cx={CX} cy={CY} r={R * 0.42} fill="url(#chart-core)" />
              {FIELD.map((s, i) => (
                <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={K.ink} opacity={s.o} className={i % 3 === 0 ? 'mm-twinkle' : undefined}
                  style={i % 3 === 0 ? { animationDelay: `${(s.t * 6).toFixed(2)}s`, animationDuration: `${(4 + s.t * 4).toFixed(2)}s` } : undefined} />
              ))}
            </g>
            <circle cx={CX} cy={CY} r={R - 26} fill="none" stroke="hsl(var(--bone) / 0.16)" />
            {[70, 140, 210].map((r, i) => (
              <circle key={r} className="mm-orbit" cx={CX} cy={CY} r={r} fill="none" stroke="hsl(var(--bone) / 0.09)" strokeDasharray="2 5"
                style={{ animationDuration: `${180 + i * 90}s`, animationDirection: i % 2 ? 'reverse' : 'normal' }} />
            ))}
            <g className="mm-spin">
              {Array.from({ length: 120 }, (_, i) => {
                const t = (i * 3 * Math.PI) / 180, len = i % 5 === 0 ? 9 : 4
                return <line key={i} x1={CX + Math.cos(t) * (R - 26)} y1={CY + Math.sin(t) * (R - 26)} x2={CX + Math.cos(t) * (R - 26 + len)} y2={CY + Math.sin(t) * (R - 26 + len)} stroke={i % 5 === 0 ? 'rgba(199,179,245,0.45)' : 'hsl(var(--bone) / 0.22)'} />
              })}
            </g>
            {SECTORS.map(([kind, centre], i) => {
              const b = ((centre - 45) * Math.PI) / 180
              return (
                <g key={kind}>
                  <line x1={CX + Math.cos(b) * (R - 26)} y1={CY + Math.sin(b) * (R - 26)} x2={CX + Math.cos(b) * R} y2={CY + Math.sin(b) * R} stroke="hsl(var(--bone) / 0.3)" />
                  <text fill={KIND_META[kind].color} fontSize={10} letterSpacing={0.5} fontFamily={K.fMono}>
                    <textPath href={`#chart-arc-${i}`} startOffset="50%" textAnchor="middle">{KIND_META[kind].plural}</textPath>
                  </text>
                </g>
              )
            })}
            <g clipPath="url(#chart-clip)">
            <g style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`, transformBox: 'view-box', transformOrigin: '0 0', transition: view.smooth ? 'transform 0.45s cubic-bezier(0.16, 1, 0.3, 1)' : 'none' }}>
            <g key={range}>
              <g className="mm-edges" style={{ animationDelay: `${(0.25 + stars.length * 0.04).toFixed(2)}s` }}>
                {edges.map(e => {
                  const a = byId.get(e.source)!, b = byId.get(e.target)!
                  const themes = a.kind === 'theme' && b.kind === 'theme'
                  return <line key={`${e.source}|${e.target}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={themes ? ACCENT.hi : ACCENT.base}
                    strokeOpacity={themes ? 0.22 : 0.1} strokeWidth={0.7} vectorEffect="non-scaling-stroke" />
                })}
              </g>
              {/* The selected star's lines sit on top and flow, so it reads as what travels with it. */}
              <g key={selected?.id ?? 'none'} className="mm-lit">
                {selected ? lines.map(l => {
                  const b = byId.get(l.other)!
                  return (
                    <g key={l.other}>
                      <line x1={selected.x} y1={selected.y} x2={b.x} y2={b.y} stroke={KIND_META[b.kind].color} strokeOpacity={0.35} strokeWidth={3} vectorEffect="non-scaling-stroke" filter="url(#chart-glow)" />
                      <line className="mm-flow" x1={selected.x} y1={selected.y} x2={b.x} y2={b.y} stroke={K.ink} strokeOpacity={0.75} strokeWidth={1.1} strokeDasharray="3 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                    </g>
                  )
                }) : null}
              </g>
              {stars.map((s, i) => {
                const isSelected = selected?.id === s.id, isLinked = linked.has(s.id)
                return (
                  <Star key={s.id} star={s} index={i} k={view.k} selected={isSelected} lit={!selected || isSelected || isLinked}
                    named={named.has(s.id)}
                    tabIndex={isSelected ? 0 : -1} onSelect={() => setSelectedId(s.id)}
                    starRef={el => { if (el) starRefs.current.set(s.id, el); else starRefs.current.delete(s.id) }} />
                )
              })}
            </g>
            <text className="mm-heart" x={CX} y={CY + 5 / view.k} textAnchor="middle" fill={ACCENT.hi} fontSize={14 / view.k} fontFamily={K.fSerif}>✦</text>
            </g>
            </g>
          </svg>
          </div>

          {selected ? (
            <aside className="relative flex flex-col gap-4 overflow-hidden p-6 lg:border-l" aria-live="polite"
              style={{ borderColor: K.line, background: `radial-gradient(90% 50% at 100% 0%, ${KIND_META[selected.kind].color}26, transparent 70%), ${K.bg2}`, transition: 'background 0.6s ease' }}>
              <div key={selected.id} className="mm-swap flex flex-col gap-4">
              <div>
                <Kicker color={ACCENT.hi}>{selected.id === brightest?.id ? 'Brightest star' : KIND_META[selected.kind].label}</Kicker>
                <h2 className="flex items-center gap-3" style={{ margin: '8px 0 0', fontFamily: K.fSerif, fontSize: 32, fontWeight: 500, lineHeight: 1.1 }}>
                  <span aria-hidden className="flex-none rounded-full" style={{ width: 12, height: 12, background: '#fff', boxShadow: `0 0 0 2px ${KIND_META[selected.kind].color}, 0 0 16px ${KIND_META[selected.kind].color}` }} />
                  {selected.label}
                </h2>
                <p style={{ margin: '6px 0 0', fontSize: 13.5, color: K.inkDim }}>Magnitude {selected.magnitude} · in {selected.count} of {data.captureCount} captures</p>
              </div>
              <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65 }}>
                {describeStar(selected, themeRank, data.captureCount, lines.slice(0, 2).map(l => byId.get(l.other)!.label))}
              </p>
              {lines.length ? (
                <div>
                  <div style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, marginBottom: 4 }}>Lines from {selected.label}</div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {lines.map((l, i) => {
                      const other = byId.get(l.other)!
                      return (
                        <li key={l.other} style={{ borderTop: i ? `1px solid ${K.line}` : 'none' }}>
                          <button type="button" onClick={() => goTo(other.id)} className="flex w-full items-center gap-3 py-2 text-left" style={{ fontSize: 14, color: K.ink }}>
                            <span aria-hidden style={{ width: 8, height: 8, borderRadius: 999, background: KIND_META[other.kind].color, boxShadow: `0 0 8px ${KIND_META[other.kind].color}`, flex: 'none' }} />
                            <span className="flex-1">{other.label}</span>
                            <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 12, color: K.inkDim }} aria-label={`together in ${l.weight} conversations`}>{l.weight}</span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ) : null}
              {selected.months?.length ? (
                <div>
                  <div style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, marginBottom: 8 }}>Brightest in</div>
                  <ul className="flex flex-wrap gap-2" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {selected.months.map(m => (
                      <li key={m.month}>
                        <Link href={monthReviewHref(m.month)} aria-label={`${monthLabel(m.month)}, in ${m.count} saved conversations. Open that month in Reviews.`}
                          className="inline-block rounded-full px-3 py-1" style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 12, border: `1px solid ${K.lineHi}`, color: K.ink }}>
                          {monthLabel(m.month)} · {m.count}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {(() => {
                const behind = (selected.sampleCaptureIds ?? []).flatMap(id => (data.excerpts?.[id] ? [{ id, ...data.excerpts[id] }] : [])).slice(0, 3)
                if (!behind.length) return null
                return (
                  <div className="rounded-xl p-4" style={{ background: K.bg3, border: `1px solid ${K.plum}44` }}>
                    <div style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: '#cdb4ec', marginBottom: 4 }}>From your saved conversations</div>
                    <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                      {behind.map((c, i) => (
                        <li key={c.id} className="py-2" style={{ borderTop: i ? `1px solid ${K.line}` : 'none' }}>
                          <p style={{ margin: 0, fontFamily: K.fSerif, fontSize: 17, lineHeight: 1.45, color: K.ink }}>{c.text}</p>
                          <p style={{ margin: '4px 0 0', fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 11, letterSpacing: '0.01em', color: K.inkDim }}>
                            {new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${c.date}T12:00:00Z`))} · {c.whose === 'member' ? 'your words' : 'Stelloquy, saved by you'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )
              })()}
              </div>
              <div className="mt-auto grid gap-2">
                <button type="button" className="rounded-full px-5 py-2.5 text-sm" style={{ background: `${ACCENT.base}26`, border: `1px solid ${ACCENT.base}66`, color: K.ink }}
                  onClick={() => openWith(`In my saved Stelloquy conversations, "${selected.label}" (${KIND_META[selected.kind].label.toLowerCase()}) comes up in ${selected.count} of ${data.captureCount}${lines.length ? `, most often alongside ${lines.slice(0, 3).map(l => byId.get(l.other)!.label).join(', ')}` : ''}. What do you notice about it?`)}>
                  Ask Stelloquy about {selected.label} →
                </button>
                <Link href={patternsHref} className="rounded-full px-5 py-2.5 text-center text-sm" style={{ border: `1px solid ${K.lineHi}`, color: K.ink }}>See your patterns</Link>
              </div>
            </aside>
          ) : null}
        </section>
      )}

      {data && stars.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3" style={{ fontSize: 12, color: K.inkDim }}>
          <span className="flex flex-wrap items-center gap-4">
            <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em' }}>Magnitude</span>
            {([[10, '10+'], [7, '5 to 9'], [4, '1 to 4']] as const).map(([size, label]) => (
              <span key={label} className="flex items-center gap-1.5"><span aria-hidden style={{ width: size, height: size, borderRadius: 999, background: K.ink, opacity: size === 10 ? 1 : size === 7 ? 0.8 : 0.6, boxShadow: `0 0 ${size}px ${ACCENT.base}` }} />{label}</span>
            ))}
          </span>
          <span className="hidden md:inline">Drag to move around · pinch or Ctrl + scroll to zoom · double-click to look closer · arrow keys step between stars</span>
          <span className="md:hidden">Pinch to zoom · drag to move around once zoomed</span>
          <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em' }}>
            {data.captureCount} {data.captureCount === 1 ? 'capture' : 'captures'}
            {unplaced > 0 ? <span style={{ fontWeight: 400, color: K.inkDim }}> · {unplaced} quieter {unplaced === 1 ? 'tag' : 'tags'} not drawn</span> : null}
          </span>
        </div>
      ) : null}
    </div>
  )
}

function Star({ star, index, k, selected, lit, named, tabIndex, onSelect, starRef }: {
  star: PlacedStar; index: number; k: number; selected: boolean; lit: boolean; named: boolean; tabIndex: number
  onSelect: () => void; starRef: (el: SVGGElement | null) => void
}) {
  const color = KIND_META[star.kind].color
  // Marks grow gently as the chart zooms (by the square root), names keep their size on screen.
  const m = 1 / Math.sqrt(k), t = 1 / k
  const r = (star.magnitude === 1 ? 5.5 : star.magnitude === 2 ? 3.8 : 2.4) * m
  const theme = star.kind === 'theme'
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() } }
  const spike = r * (star.magnitude === 1 ? 3.4 : 2.4)
  const label = labelBox(star, k, selected)
  return (
    <g ref={starRef} data-star-id={star.id} role="button" tabIndex={tabIndex} aria-pressed={selected} aria-label={`${star.label}, ${KIND_META[star.kind].label.toLowerCase()}, in ${star.count} captures`}
      onClick={onSelect} onKeyDown={onKey} onFocus={onSelect} className="mm-star" style={{ cursor: 'pointer', outline: 'none', animationDelay: `${(0.15 + index * 0.04).toFixed(2)}s` }}>
      <g className="mm-dim" opacity={lit ? 1 : 0.45}>
        <circle cx={star.x} cy={star.y} r={Math.max(14 * t, r * 3.2)} fill="transparent" />
        {selected ? (
          <>
            <circle className="mm-pulse" cx={star.x} cy={star.y} r={18 * m} fill="none" stroke={color} strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
            <circle className="mm-ring" cx={star.x} cy={star.y} r={23 * m} fill="none" stroke={ACCENT.hi} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
          </>
        ) : null}
        <circle className="mm-glow" cx={star.x} cy={star.y} r={r * 2.6} fill={color} opacity={theme || selected ? 0.6 : 0.35} filter="url(#chart-glow)" />
        {star.magnitude <= 2 || selected ? (
          <g opacity={star.magnitude === 1 || selected ? 0.75 : 0.4}>
            <line x1={star.x - spike} y1={star.y} x2={star.x + spike} y2={star.y} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={0.7} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            <line x1={star.x} y1={star.y - spike} x2={star.x} y2={star.y + spike} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={0.7} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </g>
        ) : null}
        <circle className="mm-core-star" cx={star.x} cy={star.y} r={r} fill={theme || selected ? '#ffffff' : color}
          style={{ animationDelay: `${((index * 0.83) % 5).toFixed(2)}s` }} />
        <text className={named ? undefined : 'mm-quiet'} x={star.x} y={label.baseline} textAnchor="middle"
          fill={theme || selected ? K.ink : K.inkDim} fontSize={label.fontSize} fontFamily={theme ? K.fSerif : undefined} fontStyle={theme ? 'italic' : undefined}
          style={{ paintOrder: 'stroke', stroke: 'hsl(var(--stone-950))', strokeWidth: 3 * t, strokeOpacity: 0.7 }}>
          {star.label}
        </text>
      </g>
    </g>
  )
}
