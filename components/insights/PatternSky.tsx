import { K } from '@/components/almanac'
import {
  layoutConstellations,
  patternGlyph,
  patternTitle,
  toRuns,
  TYPE_COLOR,
  yearFraction,
} from '@/lib/insights/pattern-sky'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

export interface SkyPattern {
  id: string
  type: string
  key: string
  /** Evidence entry dates, any order. */
  dates: string[]
  /** Entries behind the pattern (the evidence list may be shorter). */
  count: number
  forming: boolean
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Seeded starfield so the background never shifts between renders. */
function starfield(width: number, height: number, count: number) {
  let h = 7
  const rand = () => ((h = (h * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: count }, () => ({ x: rand() * width, y: rand() * height, r: rand() * 0.9 + 0.2, o: rand() * 0.35 + 0.1, t: rand() }))
}

/** Constellations drawn at most. The full list sits below the sky. */
const MAX_SHOWN = 6
/** On a phone, one column of the strongest few. */
const MAX_SHOWN_PHONE = 4
/** Stars drawn per constellation at most, one per entry. */
const MAX_STARS = 12
/** Seconds between one constellation starting to draw and the next. */
const STAGGER = 0.35
/** Seconds a constellation's line takes to draw. */
const DRAW = 1.4

/** A short, stable id prefix so two skies on one page never share gradient ids. */
function idPrefix(ids: string[]): string {
  let h = 0
  for (const ch of ids.join('|')) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0
  return `pc${(h >>> 0).toString(36)}`
}

/**
 * Each pattern is a constellation: one star per entry written under that sky,
 * joined in the order they were written. Bright ones have enough evidence to
 * trust; dotted ones are still forming. Lines draw in and stars light one by
 * one; the newest star breathes. All motion stops under reduced motion.
 */
export function PatternConstellations({ patterns, hrefBase = '' }: { patterns: SkyPattern[]; /** Page the pattern anchors live on, when it is not this one. */ hrefBase?: string }) {
  const shown = patterns.slice(0, MAX_SHOWN)
  if (!shown.length) return null
  const pre = idPrefix(shown.map(p => p.id))
  const cols = shown.length <= 2 ? shown.length : shown.length <= 4 ? 2 : 3
  return (
    <section aria-label="Your patterns as constellations" className="pc-sky relative overflow-hidden rounded-2xl"
      style={{ background: `radial-gradient(70% 90% at 20% 15%, ${ACCENT.deeper}30, transparent 60%), radial-gradient(60% 80% at 85% 90%, #2f5e9a26, transparent 65%), ${K.bg}`, border: `1px solid ${K.line}` }}>
      {/* Wide screens: up to three across. Phones: one column of the strongest few, so labels stay readable. */}
      <div className="hidden sm:block">
        <ConstellationSvg shown={shown} hrefBase={hrefBase} pre={`${pre}w`} W={1000} rowH={280} cols={cols} />
      </div>
      <div className="sm:hidden">
        <ConstellationSvg shown={shown.slice(0, MAX_SHOWN_PHONE)} hrefBase={hrefBase} pre={`${pre}n`} W={420} rowH={220} cols={1} />
      </div>
    </section>
  )
}

function ConstellationSvg({ shown, hrefBase, pre, W, rowH, cols }: { shown: SkyPattern[]; hrefBase: string; pre: string; W: number; rowH: number; cols: number }) {
  const rows = Math.ceil(shown.length / cols)
  const H = Math.max(cols === 1 ? 240 : 340, rows * rowH)
  const starsFor = (p: SkyPattern) => Math.max(1, Math.min(MAX_STARS, Math.max(p.dates.length, p.count)))
  const layout = layoutConstellations(shown.map(p => ({ id: p.id, stars: starsFor(p) })), W, H, cols)
  const strongest = shown.find(p => !p.forming)?.id
  const types = [...new Set(shown.map(p => p.type))]
  const edge = Math.min(150, W * 0.35)
  return (
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${shown.length} patterns drawn as constellations`} style={{ display: 'block' }}>
        <defs>
          {types.map(t => (
            <radialGradient key={t} id={`${pre}-halo-${t}`}>
              <stop offset="0%" stopColor={TYPE_COLOR[t] ?? ACCENT.base} stopOpacity={0.34} />
              <stop offset="55%" stopColor={TYPE_COLOR[t] ?? ACCENT.base} stopOpacity={0.08} />
              <stop offset="100%" stopColor={TYPE_COLOR[t] ?? ACCENT.base} stopOpacity={0} />
            </radialGradient>
          ))}
          <filter id={`${pre}-glow`} x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="3.2" />
          </filter>
          <linearGradient id={`${pre}-meteor`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor={K.ink} stopOpacity={0} />
            <stop offset="100%" stopColor={K.ink} stopOpacity={0.9} />
          </linearGradient>
        </defs>

        {starfield(W, H, Math.round((W * H) / 2600)).map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={K.ink} opacity={s.o}
            className={i % 3 === 0 ? 'pc-twinkle' : undefined}
            style={i % 3 === 0 ? { animationDelay: `${(s.t * 6).toFixed(2)}s`, animationDuration: `${(3.5 + s.t * 4).toFixed(2)}s` } : undefined} />
        ))}

        <g className="pc-meteor" style={{ animationDelay: '3s' }}>
          <line x1={W * 0.62} y1={H * 0.08} x2={W * 0.62 + 120} y2={H * 0.08 + 36} stroke={`url(#${pre}-meteor)`} strokeWidth={1.4} strokeLinecap="round" />
        </g>
        <g className="pc-meteor" style={{ animationDelay: '11s', animationDuration: '17s' }}>
          <line x1={W * 0.12} y1={H * 0.55} x2={W * 0.12 + 90} y2={H * 0.55 + 26} stroke={`url(#${pre}-meteor)`} strokeWidth={1.1} strokeLinecap="round" />
        </g>

        {shown.map((p, i) => {
          const { stars } = layout[p.id]
          const color = TYPE_COLOR[p.type] ?? ACCENT.base
          const dated = [...p.dates].sort()
          // The newest entries carry dates; earlier stars beyond the evidence list stay undated.
          const dateFor = (j: number) => dated[dated.length - (stars.length - j)] ?? ''
          const meanX = stars.reduce((t, s) => t + s.x, 0) / stars.length
          const meanY = stars.reduce((t, s) => t + s.y, 0) / stars.length
          const minY = Math.min(...stars.map(s => s.y))
          const labelX = Math.max(edge, Math.min(meanX, W - edge)), labelY = Math.max(30, minY - 40)
          const base = i * STAGGER
          const title = patternTitle(p.type, p.key)
          return (
            <a key={p.id} href={`${hrefBase}#pattern-${p.id}`} className="pc-constellation"
              aria-label={`${title}, ${p.count} entries${p.forming ? ', still forming' : ''}`}>
              <circle className="pc-halo" cx={meanX} cy={meanY} r={p.id === strongest ? 150 : 110}
                fill={`url(#${pre}-halo-${p.type})`} style={{ animationDelay: `${base.toFixed(2)}s` }} />
              {stars.length > 1 ? (
                <polyline className={p.forming ? 'pc-fade' : 'pc-draw'} pathLength={1}
                  points={stars.map(s => `${s.x},${s.y}`).join(' ')} fill="none" stroke={color} strokeLinejoin="round"
                  strokeOpacity={p.forming ? 0.5 : 0.75} strokeWidth={p.forming ? 1.2 : 1.5}
                  strokeDasharray={p.forming ? '0.012 0.02' : undefined}
                  style={{ animationDelay: `${(base + 0.2).toFixed(2)}s`, animationDuration: p.forming ? undefined : `${DRAW}s` }} />
              ) : null}
              {stars.map((s, j) => {
                const newest = j === stars.length - 1
                const r = newest ? 5 : 3.2
                const delay = base + 0.2 + (stars.length > 1 ? (j / (stars.length - 1)) * DRAW : 0)
                return (
                  <g key={j} className="pc-star" style={{ animationDelay: `${delay.toFixed(2)}s` }}>
                    <title>{dateFor(j)}</title>
                    <circle cx={s.x} cy={s.y} r={r * 2.4} fill={color} opacity={p.forming ? 0.35 : 0.6} filter={`url(#${pre}-glow)`} />
                    <circle cx={s.x} cy={s.y} r={r} fill={p.forming ? color : K.ink} opacity={p.forming ? 0.75 : 1}
                      className={newest ? undefined : 'pc-twinkle-soft'} style={newest ? undefined : { animationDelay: `${((j * 0.7) % 4).toFixed(2)}s` }} />
                    {newest && !p.forming ? (
                      <circle className="pc-pulse" cx={s.x} cy={s.y} r={10} fill="none" stroke={color} strokeWidth={1.2}
                        style={{ animationDelay: `${(delay + 0.4).toFixed(2)}s` }} />
                    ) : null}
                  </g>
                )
              })}
              <g className="pc-label" style={{ animationDelay: `${(base + 0.5).toFixed(2)}s` }}>
                <text x={labelX} y={labelY} textAnchor="middle" fill={K.ink} fontSize={19} fontFamily={K.fSerif} fontStyle="italic">
                  <tspan fill={color}>{patternGlyph(p.type, p.key)}</tspan> {title}
                </text>
                <text x={labelX} y={labelY + 17} textAnchor="middle" fill={K.inkDim} fontSize={9.5} letterSpacing={1.6} fontFamily={K.fMono}>
                  {`${p.count} ${p.count === 1 ? 'ENTRY' : 'ENTRIES'}${p.forming ? ' · FORMING' : ''}`}
                </text>
              </g>
            </a>
          )
        })}
      </svg>
  )
}

/**
 * One pattern across a year: the soft band is when that sky was overhead,
 * the bright marks are the days you wrote under it.
 */
export function YearStrip({ year, entryDates, skyDates, color, today, height = 22, label }: {
  year: number
  entryDates: string[]
  skyDates: string[]
  color: string
  today?: string
  height?: number
  label: string
}) {
  const inYear = (d: string) => d.slice(0, 4) === String(year)
  const marks = [...new Set(entryDates.filter(inYear).map(d => d.slice(0, 10)))]
  const runs = toRuns(skyDates.filter(inYear))
  const todayX = today && inYear(today) ? yearFraction(today, year) * 1000 : null
  return (
    <svg viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" width="100%" height={height} role="img"
      aria-label={`${label}: ${marks.length} ${marks.length === 1 ? 'day' : 'days'} written under this sky in ${year}`} style={{ display: 'block' }}>
      <rect x={0} y={height / 2 - 1} width={1000} height={2} fill={K.line} />
      {runs.map(([a, b]) => {
        const x0 = yearFraction(a, year) * 1000, x1 = yearFraction(b, year) * 1000 + 1000 / 365
        return <rect key={a} x={x0} y={height * 0.22} width={Math.max(2, x1 - x0)} height={height * 0.56} rx={1} fill={color} opacity={0.3} />
      })}
      {marks.map(d => <rect key={d} x={yearFraction(d, year) * 1000 - 2} y={0} width={4} height={height} rx={1} fill={color} />)}
      {todayX !== null ? <rect x={todayX} y={0} width={1.5} height={height} fill={K.inkDim} opacity={0.5} /> : null}
    </svg>
  )
}

export function StripLegend({ color }: { color: string }) {
  return (
    <span className="flex flex-wrap gap-4" style={{ fontFamily: K.fMono, fontSize: 9.5, letterSpacing: '0.14em', textTransform: 'uppercase', color: K.inkDim }}>
      <span><span aria-hidden style={{ display: 'inline-block', width: 4, height: 10, background: color, marginRight: 6, verticalAlign: 'middle' }} />You wrote</span>
      <span><span aria-hidden style={{ display: 'inline-block', width: 14, height: 8, background: color, opacity: 0.25, marginRight: 6, verticalAlign: 'middle' }} />Sky present</span>
    </span>
  )
}

/** Every pattern on its own row across the year. */
export function PatternYearStrips({ patterns, year, today, skyDaysByPatternId }: {
  patterns: SkyPattern[]
  year: number
  today: string
  skyDaysByPatternId: Record<string, string[]>
}) {
  return (
    <div className="space-y-2">
      <div className="hidden grid-cols-[minmax(0,220px)_1fr_40px] items-end gap-4 sm:grid">
        <StripLegend color={ACCENT.base} />
        <div className="grid grid-cols-12" style={{ fontFamily: K.fMono, fontSize: 9.5, letterSpacing: '0.12em', color: K.inkDim }}>
          {MONTHS.map(m => <span key={m}>{m.toUpperCase()}</span>)}
        </div>
        <span style={{ fontFamily: K.fMono, fontSize: 9.5, letterSpacing: '0.12em', color: K.inkDim, textAlign: 'right' }}>ENTRIES</span>
      </div>
      <ul className="divide-y" style={{ listStyle: 'none', padding: 0, margin: 0, borderColor: K.line }}>
        {patterns.map(p => {
          const color = TYPE_COLOR[p.type] ?? ACCENT.base
          return (
            <li key={p.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,220px)_1fr_40px] sm:items-center sm:gap-4" style={{ borderColor: K.line }}>
              <a href={`#pattern-${p.id}`} className="flex min-w-0 items-center gap-3" style={{ color: K.ink }}>
                <span aria-hidden style={{ fontFamily: K.fSerif, fontSize: 16, width: 26, textAlign: 'center', color, flex: 'none' }}>{patternGlyph(p.type, p.key)}</span>
                <span className="min-w-0">
                  <span className="block truncate" style={{ fontSize: 14.5 }}>{patternTitle(p.type, p.key)}</span>
                  {p.forming ? <span style={{ fontFamily: K.fMono, fontSize: 9, letterSpacing: '0.14em', color: K.inkDim }}>FORMING</span> : null}
                </span>
              </a>
              <YearStrip year={year} entryDates={p.dates} skyDates={skyDaysByPatternId[p.id] ?? []} color={color} today={today} label={patternTitle(p.type, p.key)} />
              <span className="hidden text-right sm:block" style={{ fontFamily: K.fSerif, fontSize: 20 }}>{p.count}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
