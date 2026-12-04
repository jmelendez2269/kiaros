'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { K, Kicker } from '@/components/almanac'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import {
  describeStar,
  KIND_META,
  layoutStarChart,
  linesFrom,
  monthLabel,
  monthReviewHref,
  rangeStart,
  SECTORS,
  type ChartEdge,
  type ChartNode,
  type PlacedStar,
} from '@/lib/insights/star-chart'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

type Range = '30d' | 'quarter' | 'year'
type MapData = { nodes: ChartNode[]; edges: ChartEdge[]; captureCount: number; excerpts?: Record<string, { date: string; whose: 'member' | 'stelloquy'; text: string }> }

const W = 732, H = 700, CX = 366, CY = 350, R = 318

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

  useEffect(() => {
    let cancelled = false
    setError('')
    const since = rangeStart(range, today)
    fetch(`/api/insights/map${since ? `?since=${since}` : ''}`, { cache: 'no-store' })
      .then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'The mind map could not be loaded.'); return r.json() as Promise<MapData> })
      .then(d => { if (!cancelled) { setData(d); setSelectedId(null) } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'The mind map could not be loaded.') })
    return () => { cancelled = true }
  }, [range, today])

  const stars = useMemo(() => (data ? layoutStarChart(data.nodes, { cx: CX, cy: CY, radius: R - 26 }) : []), [data])
  const byId = useMemo(() => new Map(stars.map(s => [s.id, s])), [stars])
  const visible = useMemo(() => new Set(stars.map(s => s.id)), [stars])
  const edges = useMemo(() => (data?.edges ?? []).filter(e => visible.has(e.source) && visible.has(e.target)), [data, visible])
  const brightest = stars.find(s => s.kind === 'theme') ?? stars[0]
  const selected = (selectedId && byId.get(selectedId)) || brightest
  const lines = selected ? linesFrom(selected.id, edges, visible) : []
  const linked = new Set(lines.map(l => l.other))
  const themeRank = selected ? stars.filter(s => s.kind === 'theme').findIndex(s => s.id === selected.id) : -1

  const year = today.slice(0, 4)
  const ranges: Array<[Range, string]> = [['30d', 'Last 30 days'], ['quarter', 'This quarter'], ['year', `All of ${year}`]]

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-end gap-3">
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
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" style={{ display: 'block' }}
            aria-label={`Star chart of ${stars.length} themes and tags from ${data.captureCount} saved conversations. ${selected ? `${selected.label} is selected.` : ''}`}>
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
            <g key={range}>
              <g className="mm-edges" style={{ animationDelay: `${(0.25 + stars.length * 0.04).toFixed(2)}s` }}>
                {edges.map(e => {
                  const a = byId.get(e.source)!, b = byId.get(e.target)!
                  const themes = a.kind === 'theme' && b.kind === 'theme'
                  return <line key={`${e.source}|${e.target}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={themes ? ACCENT.hi : ACCENT.base}
                    strokeOpacity={themes ? 0.22 : 0.1} strokeWidth={0.7} />
                })}
              </g>
              {/* The selected star's lines sit on top and flow, so it reads as what travels with it. */}
              <g key={selected?.id ?? 'none'} className="mm-lit">
                {selected ? lines.map(l => {
                  const b = byId.get(l.other)!
                  return (
                    <g key={l.other}>
                      <line x1={selected.x} y1={selected.y} x2={b.x} y2={b.y} stroke={KIND_META[b.kind].color} strokeOpacity={0.35} strokeWidth={3} filter="url(#chart-glow)" />
                      <line className="mm-flow" x1={selected.x} y1={selected.y} x2={b.x} y2={b.y} stroke={K.ink} strokeOpacity={0.75} strokeWidth={1.1} strokeDasharray="3 6" strokeLinecap="round" />
                    </g>
                  )
                }) : null}
              </g>
              {stars.map((s, i) => (
                <Star key={s.id} star={s} index={i} selected={selected?.id === s.id} lit={!selected || selected.id === s.id || linked.has(s.id)} onSelect={() => setSelectedId(s.id)} />
              ))}
            </g>
            <text className="mm-heart" x={CX} y={CY + 5} textAnchor="middle" fill={ACCENT.hi} fontSize={14} fontFamily={K.fSerif}>✦</text>
          </svg>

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
                          <button type="button" onClick={() => setSelectedId(other.id)} className="flex w-full items-center gap-3 py-2 text-left" style={{ fontSize: 14, color: K.ink }}>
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
          <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em' }}>{data.captureCount} {data.captureCount === 1 ? 'capture' : 'captures'}</span>
        </div>
      ) : null}
    </div>
  )
}

function Star({ star, index, selected, lit, onSelect }: { star: PlacedStar; index: number; selected: boolean; lit: boolean; onSelect: () => void }) {
  const color = KIND_META[star.kind].color
  const r = star.magnitude === 1 ? 5.5 : star.magnitude === 2 ? 3.8 : 2.4
  const theme = star.kind === 'theme'
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect() } }
  const spike = r * (star.magnitude === 1 ? 3.4 : 2.4)
  return (
    <g role="button" tabIndex={0} aria-pressed={selected} aria-label={`${star.label}, ${KIND_META[star.kind].label.toLowerCase()}, in ${star.count} captures`}
      onClick={onSelect} onKeyDown={onKey} className="mm-star" style={{ cursor: 'pointer', outline: 'none', animationDelay: `${(0.15 + index * 0.04).toFixed(2)}s` }}>
      <g className="mm-dim" opacity={lit ? 1 : 0.45}>
        <circle cx={star.x} cy={star.y} r={Math.max(14, r * 3.2)} fill="transparent" />
        {selected ? (
          <>
            <circle className="mm-pulse" cx={star.x} cy={star.y} r={18} fill="none" stroke={color} strokeWidth={1.2} />
            <circle className="mm-ring" cx={star.x} cy={star.y} r={23} fill="none" stroke={ACCENT.hi} strokeDasharray="2 4" />
          </>
        ) : null}
        <circle className="mm-glow" cx={star.x} cy={star.y} r={r * 2.6} fill={color} opacity={theme || selected ? 0.6 : 0.35} filter="url(#chart-glow)" />
        {star.magnitude <= 2 || selected ? (
          <g opacity={star.magnitude === 1 || selected ? 0.75 : 0.4}>
            <line x1={star.x - spike} y1={star.y} x2={star.x + spike} y2={star.y} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={0.7} strokeLinecap="round" />
            <line x1={star.x} y1={star.y - spike} x2={star.x} y2={star.y + spike} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={0.7} strokeLinecap="round" />
          </g>
        ) : null}
        <circle className="mm-core-star" cx={star.x} cy={star.y} r={r} fill={theme || selected ? '#ffffff' : color}
          style={{ animationDelay: `${((index * 0.83) % 5).toFixed(2)}s` }} />
        <text x={star.x} y={theme ? star.y - (selected ? 30 : 15) : star.y + 17} textAnchor="middle"
          fill={theme || selected ? K.ink : K.inkDim} fontSize={theme ? 15 : 10.5} fontFamily={theme ? K.fSerif : undefined} fontStyle={theme ? 'italic' : undefined}
          style={{ paintOrder: 'stroke', stroke: 'hsl(var(--stone-950))', strokeWidth: 3, strokeOpacity: 0.7 }}>
          {star.label}
        </text>
      </g>
    </g>
  )
}
