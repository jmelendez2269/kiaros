'use client'
import { useState, useEffect, useRef, useMemo } from 'react'
import { Home, ZoomIn, ZoomOut, Pin, Maximize2, Minimize2, GitBranch, List, Orbit } from 'lucide-react'
import type { Snapshot, Interval } from '@/lib/insights/map-history'
import { matchesFor, type Context } from '@/lib/insights/map-explorer'
import { scene, hints, type View, type Point, type Segment } from '@/lib/insights/universe'
import { pretty } from '@/lib/insights/memories'

export const control =
  'min-h-10 max-w-full rounded-full border border-white/15 px-3 py-2 text-sm text-bone hover:bg-white/10 aria-pressed:border-violet-300/70 aria-pressed:bg-violet-300/15 disabled:opacity-40'
export const field =
  'min-w-0 max-w-full rounded-xl border border-border bg-stone-950 px-3 py-2 text-sm text-bone min-h-10'
type Camera = { x: number; y: number; k: number }
type Props = {
  data: Snapshot
  period: Interval
  dates: Map<string, string>
  context: Context[]
  view: View
  selected: string[]
  trail: string[][]
  path: string[]
  pick: (ids: string[]) => void
  inspect: (n: Point) => void
  home: () => void
  overlay: Context[]
  active?: string
}
const background = Array.from({ length: 240 }, (_, i) => [
  ((i * 127) % 251) / 251,
  ((i * i * 43) % 257) / 257,
  (i % 4) * 0.23 + 0.25,
])
function paint(
  canvas: HTMLCanvasElement,
  points: Point[],
  links: Segment[],
  camera: Camera,
  trail: string[],
  path: string[],
  selected: string[],
) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = Math.min(devicePixelRatio, 2),
    w = canvas.clientWidth,
    h = canvas.clientHeight
  canvas.width = w * dpr
  canvas.height = h * dpr
  ctx.scale(dpr, dpr)
  for (const [x, y, r] of background) {
    ctx.fillStyle = 'rgba(216,208,255,' + (0.15 + r * 0.48) + ')'
    ctx.beginPath()
    ctx.arc(x * w, y * h, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.translate(w / 2 + camera.x, h / 2 + camera.y)
  ctx.scale(camera.k, camera.k)
  const index = new Map(points.map((n) => [n.id, n]))
  const follows = (ids: string[], a: string, b: string) =>
    ids.some((v, i) => (v === a && ids[i + 1] === b) || (v === b && ids[i + 1] === a))
  for (const { a, b, count, via } of links) {
    const from = index.get(a)!,
      to = index.get(b)!
    const lit = follows(path, a, b) || follows(selected, a, b)
    const past = follows(trail, a, b)
    const near = selected.includes(a) || selected.includes(b)
    ctx.strokeStyle = lit ? '#ffe8a2' : past ? '#7fe8d0' : via ? '#ffc790' : near ? '#c1a6ffac' : '#b5b1ff46'
    ctx.lineWidth = (lit ? 3 : past ? 2 : 0.65 + Math.sqrt(count) * 0.48) / camera.k
    ctx.setLineDash(via ? [6, 7] : [])
    ctx.shadowBlur = lit || past ? 9 : 0
    ctx.shadowColor = ctx.strokeStyle
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }
}
export function MapSky({
  data,
  period,
  dates,
  context,
  view,
  selected,
  trail,
  path,
  pick,
  inspect,
  home,
  overlay,
  active,
}: Props) {
  const [pins, pin] = useState<string[]>([]),
    [openByView, setOpenByView] = useState<Partial<Record<View, string[]>>>({})
  const branches = useMemo(() => openByView[view] ?? [], [openByView, view])
  function expand(next: string[]) {
    setOpenByView((prev) => ({ ...prev, [view]: next }))
  }
  const [list, toggle] = useState(false),
    [full, maximize] = useState(false)
  const box = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [ready, mount] = useState(false)
  useEffect(() => mount(true), [])
  const [size, resize] = useState({ w: 600, h: 470 })
  const [camera, move] = useState<Camera | null>(null)
  const drag = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(false)
  const focus = selected[0]
  const touched = [...new Set([...selected, ...path, ...trail.flat().slice(-5)])]
  const signature = JSON.stringify(touched)
  const graph = useMemo(
    () => scene(data, view, dates, period, context, branches, pins, JSON.parse(signature)),
    [data, view, dates, period.start, period.end, context, branches, pins, signature],
  )
  // Spread the layout across the available frame before applying the user's pan and zoom.
  const { links } = graph
  const nodes = useMemo(() => {
    const xs = graph.nodes.map((n) => n.x),
      ys = graph.nodes.map((n) => n.y)
    const dx = Math.max(...xs) - Math.min(...xs) || 1,
      dy = Math.max(...ys) - Math.min(...ys) || 1
    const ratio = Math.max(0.52, Math.min(2.8, (((size.w - 120) / Math.max(1, size.h - 116)) * dy) / dx))
    return graph.nodes.map((n) => ({ ...n, x: n.x * Math.max(1, ratio), y: n.y / Math.min(1, ratio) }))
  }, [graph, size])
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const bounds = (axis: 'x' | 'y') => {
    const values = nodes.map((n) => n[axis])
    return [Math.min(...values), Math.max(...values)]
  }
  const [left, right] = bounds('x'),
    [top, bottom] = bounds('y')
  const fit = Math.max(
    0.05,
    Math.min(1.22, (size.w - 126) / Math.max(1, right - left), (size.h - 124) / Math.max(1, bottom - top)),
  )
  const cam = camera ?? { k: fit, x: (-(left + right) * fit) / 2, y: (-(top + bottom) * fit) / 2 - 19 }
  const screen = (n: Point) => ({ x: size.w / 2 + cam.x + n.x * cam.k, y: size.h / 2 + cam.y + n.y * cam.k })
  useEffect(() => {
    if (!box.current) return
    const ro = new ResizeObserver(([e]) => resize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [list])
  useEffect(() => {
    move(null)
  }, [view, full, branches, pins, period.start, period.end])
  useEffect(() => {
    if (!full) return
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') maximize(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [full])
  useEffect(() => {
    if (!canvas.current) return
    paint(canvas.current, nodes, links, cam, trail.flat(), path, selected)
  })
  const routeKey = JSON.stringify(path)
  useEffect(() => {
    const waypoints = nodes.filter((n) => path.includes(n.id))
    if (waypoints.length < 2) return
    const xs = waypoints.map((n) => n.x),
      ys = waypoints.map((n) => n.y)
    const k = Math.min(
      1.3,
      (size.w - 125) / Math.max(1, Math.max(...xs) - Math.min(...xs)),
      (size.h - 140) / Math.max(1, Math.max(...ys) - Math.min(...ys)),
    )
    if (k > 0)
      move({
        k,
        x: (-k * (Math.min(...xs) + Math.max(...xs))) / 2,
        y: (-k * (Math.min(...ys) + Math.max(...ys))) / 2 - 12,
      })
  }, [routeKey, size])
  function zoom(mult: number, x = 0, y = 0) {
    const k = Math.max(fit * 0.65, Math.min(3, cam.k * mult))
    move({ k, x: x + ((cam.x - x) * k) / cam.k, y: y + ((cam.y - y) * k) / cam.k })
  }
  function travel(id: string) {
    const n = byId.get(id)
    if (n) {
      const k = Math.max(0.94, cam.k)
      move({ k, x: -n.x * k, y: -n.y * k })
    }
  }
  function flip(items: string[], id: string) {
    return items.includes(id) ? items.filter((x) => x !== id) : [...items, id]
  }
  function open(n: Point) {
    if (n.reason) inspect(n)
    else pick([n.id])
  }
  function edge(l: Segment) {
    const a = byId.get(l.a)!,
      b = byId.get(l.b)!
    if (l.via) {
      inspect({
        ...byId.get(l.via)!,
        id: 'bridge:' + l.via,
        title: [a.title, byId.get(l.via)!.title, b.title].join(' → '),
        ids: [],
        kind: 'bridge',
        legs: [l.a, l.via, l.b],
        reason: 'Choose a pair below to see the separate conversations.',
      })
      return
    }
    if (a.reason || b.reason) {
      const group = a.reason ? a : b,
        other = a.reason ? b : a
      inspect({
        ...group,
        title: group.title + ' · ' + other.title,
        ids: group.ids.filter((id) => other.ids.includes(id)),
      })
    } else pick(l.b === focus ? [l.b, l.a] : [l.a, l.b])
  }
  const lines = links
    .filter((l) => l.a === focus || l.b === focus)
    .sort((a, b) => Number(!!b.via) - Number(!!a.via) || b.count - a.count)
  const current = byId.get(active ?? focus) ?? byId.get(focus)!
  const labelIds = new Set<string>()
  const occupied: { x: number; y: number }[] = []
  for (const n of [...nodes].sort(
    (a, b) =>
      Number(b.id === current.id) - Number(a.id === current.id) ||
      Number(selected.includes(b.id)) - Number(selected.includes(a.id)) ||
      Number(pins.includes(b.id)) - Number(pins.includes(a.id)),
  )) {
    const p = screen(n)
    if (
      (n.id === current.id ||
        !nodes.some(
          (other) =>
            other.id !== n.id &&
            Math.abs(screen(other).x - p.x) < 57 &&
            Math.abs(screen(other).y - p.y - 28) < 20,
        )) &&
      !occupied.some((q) => Math.abs(q.x - p.x) < 93 && Math.abs(q.y - p.y) < 48)
    ) {
      labelIds.add(n.id)
      occupied.push(p)
    }
  }
  const keyButton = (label: string, fn: () => void, icon: React.ReactNode) => (
    <button
      title={label}
      aria-label={label}
      className="grid size-10 place-items-center rounded-full bg-[#16172d] text-bone hover:bg-violet-900"
      onClick={fn}
    >
      {icon}
    </button>
  )
  return (
    <div className={full ? 'fixed inset-0 z-[150] overflow-auto bg-[#090b19] p-4 text-bone' : 'min-w-0'}>
      <div className="flex flex-wrap items-center justify-between gap-1 pb-2 text-xs text-bone-muted">
        <span>
          {view === 'Hidden links' && !links.some((l) => l.via)
            ? 'No indirect pairs here. Try a wider period.'
            : view === 'Life events' && !nodes.some((n) => n.kind === 'event')
              ? 'No life events in this period.'
              : hints[view]}
        </span>
        <div className="flex gap-1">
          {keyButton(
            list ? 'Star view' : 'List view',
            () => toggle(!list),
            list ? <Orbit size={17} /> : <List size={17} />,
          )}
          {keyButton(
            full ? 'Close expanded map' : 'Expand map',
            () => maximize(!full),
            full ? <Minimize2 size={17} /> : <Maximize2 size={17} />,
          )}
        </div>
      </div>
      {list ? (
        <div className="grid max-h-96 gap-2 overflow-auto">
          {nodes.map((n) => (
            <button
              className={control}
              key={n.id}
              onClick={() => {
                maximize(false)
                open(n)
              }}
            >
              {n.title} · {n.ids.length} saves
            </button>
          ))}
        </div>
      ) : (
        <div
          ref={box}
          aria-label="Interactive star map"
          role="region"
          className="relative isolate touch-none select-none overflow-hidden rounded-3xl border border-white/10"
          style={{
            height: full ? '72dvh' : 'clamp(400px,52dvh,610px)',
            background: 'radial-gradient(ellipse at 42% 45%,#28234b,#111329 57%,#080b18)',
            cursor: 'grab',
          }}
          onPointerDown={(e) => {
            if (e.target instanceof Element && e.target.closest('[data-toolbar]')) return
            if (!drag.current.size) moved.current = false
            drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          }}
          onPointerMove={(e) => {
            const p = drag.current.get(e.pointerId)
            if (!p) return
            const dx = e.clientX - p.x,
              dy = e.clientY - p.y
            if (!moved.current && Math.hypot(dx, dy) < 5) return
            e.currentTarget.setPointerCapture(e.pointerId)
            moved.current = true
            const other = [...drag.current].find(([id]) => id !== e.pointerId)?.[1]
            if (other) {
              const before = Math.hypot(p.x - other.x, p.y - other.y)
              if (before) zoom(Math.hypot(e.clientX - other.x, e.clientY - other.y) / before)
            } else move({ ...cam, x: cam.x + dx, y: cam.y + dy })
            drag.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          }}
          onPointerLeave={(e) => drag.current.delete(e.pointerId)}
          onPointerCancel={(e) => drag.current.delete(e.pointerId)}
          onPointerUp={(e) => drag.current.delete(e.pointerId)}
          onClick={(e) => {
            if (moved.current || e.target !== canvas.current) return
            const rect = e.currentTarget.getBoundingClientRect()
            const x = e.clientX - rect.left,
              y = e.clientY - rect.top
            let best = 10,
              hit: Segment | undefined
            for (const l of links) {
              const a = screen(byId.get(l.a)!),
                b = screen(byId.get(l.b)!)
              const dx = b.x - a.x,
                dy = b.y - a.y
              const t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)
              if (t < 0 || t > 1) continue
              const dist = Math.hypot(x - a.x - dx * t, y - a.y - dy * t)
              if (dist < best) {
                best = dist
                hit = l
              }
            }
            if (hit) {
              maximize(false)
              edge(hit)
            }
          }}
        >
          <canvas className="absolute inset-0 h-full w-full" ref={canvas} />
          {ready &&
            nodes.map((n) => {
              const p = screen(n),
                chosen = selected.includes(n.id) || n.id === active
              const color = pins.includes(n.id) ? '#ffdc89' : n.color
              const r = Math.min(40, 13 + Math.sqrt(n.ids.length) * 4)
              const extras = overlay.length
                ? matchesFor(overlay, n.reason ? [] : [n.id], n.ids, dates, period).length
                : 0
              return (
                <button
                  key={n.id}
                  className="absolute grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full motion-safe:transition-[left,top] motion-safe:duration-300 hover:z-20 focus:z-20"
                  style={{
                    left: p.x,
                    top: p.y,
                    color,
                    zIndex: chosen ? 4 : labelIds.has(n.id) ? 2 : 1,
                    transitionDuration: moved.current ? '0ms' : undefined,
                  }}
                  title={n.title + ' · ' + n.ids.length + ' saves'}
                  aria-label={'Explore ' + n.title + ' · ' + n.ids.length + ' saves'}
                  aria-pressed={chosen}
                  onClick={(e) => {
                    if (!moved.current || !e.detail) {
                      if (full) maximize(false)
                      open(n)
                    }
                  }}
                  onDoubleClick={() => {
                    if (!n.reason) expand(flip(branches, n.id))
                  }}
                >
                  <span
                    className={
                      'absolute rounded-full ' +
                      (chosen ? 'border border-white/75' : '') +
                      (n.fresh ? ' motion-safe:animate-pulse ring-1 ring-current' : '')
                    }
                    style={{ width: r + 7, height: r + 7 }}
                  />
                  <span
                    style={{
                      fontSize: r,
                      lineHeight: 1,
                      textShadow: '0 0 ' + (n.recent ? 16 : 5) + 'px ' + color,
                      opacity: n.recent || chosen ? 1 : 0.8,
                    }}
                  >
                    {n.kind === 'moon' ? '☾' : n.kind === 'event' ? '◆' : pins.includes(n.id) ? '★' : '✦'}
                  </span>
                  {labelIds.has(n.id) && (
                    <span className="pointer-events-none absolute top-[92%] max-w-32 truncate rounded-md bg-[#0e1125]/95 px-1.5 py-0.5 text-xs text-bone">
                      {n.title}{' '}
                      <span style={{ color }}>
                        {n.ids.length}
                        {extras ? ' +' + extras : ''}
                      </span>
                    </span>
                  )}
                </button>
              )
            })}

          {cam.k >= 1.15 &&
            current.ids.slice(0, 8).map((id, i) => {
              const p = screen(current),
                angle = (i * Math.PI) / 4
              return (
                <button
                  key={id}
                  className="absolute z-10 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border border-amber-100/40 bg-[#272340] text-xs text-amber-100"
                  style={{ left: p.x + Math.cos(angle) * 75, top: p.y + Math.sin(angle) * 75 }}
                  title={pretty(dates.get(id)!)}
                  aria-label={'Read memory from ' + pretty(dates.get(id)!)}
                  onClick={() => {
                    maximize(false)
                    inspect({
                      ...current,
                      id: 'memory:' + id,
                      ids: [id],
                      title: pretty(dates.get(id)!),
                      reason: 'Saved conversation',
                    })
                  }}
                >
                  ✧
                </button>
              )
            })}
          <div
            data-toolbar
            className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex gap-1 rounded-full bg-[#090b18]/90 p-1"
          >
            {keyButton('Zoom out', () => zoom(0.75), <ZoomOut size={17} />)}
            {keyButton('Zoom in', () => zoom(1.4), <ZoomIn size={17} />)}
            {keyButton('Fit map', () => move(null), <Maximize2 size={16} />)}
            {keyButton(
              'Return home',
              () => {
                move(null)
                pin([])
                setOpenByView({})
                maximize(false)
                home()
              },
              <Home size={16} />,
            )}
          </div>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1 py-2">
        <button className={control} onClick={() => travel(focus)}>
          Center {byId.get(focus)?.title}
        </button>
        <button
          className={control}
          aria-pressed={pins.includes(focus)}
          onClick={() => pin(flip(pins, focus))}
        >
          <Pin size={14} className="inline" /> {pins.includes(focus) ? 'Unpin' : 'Pin'}
        </button>
        <button
          className={control}
          aria-pressed={branches.includes(focus)}
          onClick={() => expand(flip(branches, focus))}
        >
          <GitBranch size={14} className="inline" />{' '}
          {branches.includes(focus) ? 'Fold branch' : 'Grow branch'}
        </button>
      </div>
      <div className="flex max-h-32 flex-wrap gap-1 overflow-auto">
        {lines.map((l) => {
          const other = byId.get(l.a === focus ? l.b : l.a)!
          return (
            <button
              key={l.a + l.b}
              className={control}
              aria-label={
                l.via
                  ? 'Through ' + byId.get(l.via)?.title + ' to ' + other.title
                  : 'Shared with ' + other.title + ' · ' + l.count
              }
              onClick={() => {
                maximize(false)
                edge(l)
              }}
            >
              {other.title} · {l.via ? 'via ' + byId.get(l.via)?.title : l.count + ' together'}
            </button>
          )
        })}
      </div>
      <details className="py-2 text-xs leading-relaxed text-bone-muted">
        <summary className="cursor-pointer">How to read the map · {nodes.length} stars</summary>
        Larger stars have more saves. A glow means activity in the final 30 days shown. A pulsing ring means
        all saves in this view fall in those days. Thick lines show more shared saves. Mint follows your
        visits, gold marks your selection and dots show indirect links. Zoom in for up to eight recent
        memories.
      </details>
    </div>
  )
}
