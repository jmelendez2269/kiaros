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
  activeToday?:boolean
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
/** Height kept at the top of each constellation's cell for its two-line label. */
const LABEL_BAND = 54
/** Label size: 19px where it fits, down to 13px for a long title in a narrow cell. */
function fitLabelSize(text: string, room: number): number {
  // Serif glyphs average a little over half the font size in width.
  return Math.max(13, Math.min(19, room / (text.length * 0.52)))
}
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
export function PatternConstellations({ patterns, hrefBase = '', phonePattern }: { patterns: SkyPattern[]; phonePattern?: SkyPattern; /** Page the pattern anchors live on, when it is not this one. */ hrefBase?: string }) {
  const shown = patterns.slice(0, MAX_SHOWN)
  if (!shown.length) return null
  const pre = idPrefix(shown.map(p => p.id))
  const cols = shown.length <= 3 ? shown.length : shown.length === 4 ? 2 : 3
  return (
    <section aria-label="Your patterns as constellations" className="pc-sky relative overflow-hidden rounded-2xl"
      style={{ background: `radial-gradient(70% 90% at 20% 15%, ${ACCENT.deeper}30, transparent 60%), radial-gradient(60% 80% at 85% 90%, #2f5e9a26, transparent 65%), ${K.bg}`, border: `1px solid ${K.line}` }}>
      {/* Wide screens: up to three across. Phones: one column of the strongest few, so labels stay readable. */}
      <div className="hidden sm:block">
        <ConstellationSvg shown={shown} hrefBase={hrefBase} pre={`${pre}w`} W={1000} rowH={280} cols={cols} />
      </div>
      <div className="sm:hidden">
        <ConstellationSvg shown={phonePattern ? [phonePattern] : shown.slice(0, MAX_SHOWN_PHONE)} hrefBase={hrefBase} pre={`${pre}n`} W={420} rowH={220} cols={1} />
      </div>
    </section>
  )
}

function ConstellationSvg({ shown, hrefBase, pre, W, rowH, cols }: { shown: SkyPattern[]; hrefBase: string; pre: string; W: number; rowH: number; cols: number }) {
  const rows = Math.ceil(shown.length / cols)
  const H = Math.max(cols === 1 ? 240 : 340, rows * rowH)
  const starsFor = (p: SkyPattern) => Math.max(1, Math.min(MAX_STARS, Math.max(p.dates.length, p.count)))
  const layout = layoutConstellations(shown.map(p => ({ id: p.id, stars: starsFor(p) })), W, H, cols, LABEL_BAND)
  const strongest = shown.find(p => !p.forming)?.id
  const types = [...new Set(shown.map(p => p.type))]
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
          const { stars, cell } = layout[p.id]
          const color = TYPE_COLOR[p.type] ?? ACCENT.base
          const dated = [...p.dates].sort()
          // The newest entries carry dates; earlier stars beyond the evidence list stay undated.
          const dateFor = (j: number) => dated[dated.length - (stars.length - j)] ?? ''
          const meanX = stars.reduce((t, s) => t + s.x, 0) / stars.length
          const meanY = stars.reduce((t, s) => t + s.y, 0) / stars.length
          const base = i * STAGGER
          const title = patternTitle(p.type, p.key)
          const glyph = patternGlyph(p.type, p.key)
          // The label sits in the band at the top of the constellation's own cell, shrunk to fit its width.
          const labelX = (cell.x0 + cell.x1) / 2, labelY = cell.y0 + 30
          const labelSize = fitLabelSize(`${glyph} ${title}`, cell.x1 - cell.x0 - 24)
          return (
            <a key={p.id} href={`${hrefBase}#pattern-${p.id}`} className="pc-constellation" data-sky-id={p.id}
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
                  <g key={j} className="pc-star" data-sky-day={dateFor(j)} style={{ animationDelay: `${delay.toFixed(2)}s` }}>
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
                <text x={labelX} y={labelY} textAnchor="middle" fill={K.ink} fontSize={labelSize} fontFamily={K.fSerif}>
                  <tspan fill={color}>{glyph}</tspan> {title}
                </text>
                <text x={labelX} y={labelY + 17} textAnchor="middle" fill={p.activeToday?'#ffe2a9':K.inkDim} fontSize={12} fontFamily={K.fMono}>
                  {`${p.count} ${p.count === 1 ? 'entry' : 'entries'}${p.activeToday?' · TODAY':p.forming ? ' · forming' : ''}`}
                </text>
              </g>
            </a>
          )
        })}
      </svg>
  )
}

/**
 * One pattern across a year: the soft glowing band is when that sky was
 * overhead, the bright stars are the days you wrote under it. Built in HTML
 * rather than a stretched SVG so the stars stay round at any width.
 */
export function YearStrip({ year, entryDates, skyDates, color, today, height = 22, label, delay = 0 }: {
  year: number
  entryDates: string[]
  skyDates: string[]
  color: string
  today?: string
  height?: number
  label: string
  /** Seconds before this strip animates in, to stagger a list of them. */
  delay?: number
}) {
  const inYear = (d: string) => d.slice(0, 4) === String(year)
  const marks = [...new Set(entryDates.filter(inYear).map(d => d.slice(0, 10)))].sort()
  const runs = toRuns(skyDates.filter(inYear))
  const todayPct = today && inYear(today) ? yearFraction(today, year) * 100 : null
  const bandH = Math.round(height * 0.46)
  const star = Math.max(6, Math.round(height * 0.34))
  const pct = (d: string) => yearFraction(d, year) * 100
  return (
    <div role="img" className="ys-strip relative w-full" style={{ height }}
      aria-label={`${label}: ${marks.length} ${marks.length === 1 ? 'day' : 'days'} written under this sky in ${year}`}>
      {Array.from({ length: 11 }, (_, i) => (
        <span key={i} aria-hidden className="absolute w-px" style={{ left: `${((i + 1) / 12) * 100}%`, top: '22%', bottom: '22%', background: K.line }} />
      ))}
      <span aria-hidden className="absolute inset-x-0 h-px" style={{ top: `calc(50% - 0.5px)`, background: `linear-gradient(90deg, transparent, ${K.lineHi} 3%, ${K.lineHi} 97%, transparent)` }} />
      {runs.map(([a, b], i) => {
        const left = pct(a), right = Math.min(100, pct(b) + 100 / 365)
        return (
          <span key={a} aria-hidden className="ys-band absolute rounded-full"
            style={{
              left: `${left}%`, width: `max(3px, ${right - left}%)`, top: `calc(50% - ${bandH / 2}px)`, height: bandH,
              background: `linear-gradient(90deg, ${color}38, ${color}66, ${color}38)`, boxShadow: `0 0 10px ${color}30`,
              animationDelay: `${(delay + i * 0.03).toFixed(2)}s`,
            }} />
        )
      })}
      {todayPct !== null ? (
        <span aria-hidden className="ys-today absolute" style={{ left: `${todayPct}%`, top: 0, bottom: 0, width: 1.5, marginLeft: -0.75, background: `linear-gradient(180deg, transparent, ${K.ink}, transparent)` }} />
      ) : null}
      {marks.map((d, i) => (
        <span key={d} title={d} className="ys-mark absolute rounded-full"
          style={{
            left: `${pct(d)}%`, top: '50%', width: star, height: star, marginLeft: -star / 2, marginTop: -star / 2,
            background: K.ink, boxShadow: `0 0 0 1.5px ${color}, 0 0 9px ${color}`,
            animationDelay: `${(delay + 0.45 + i * 0.05).toFixed(2)}s`,
          }} />
      ))}
    </div>
  )
}

export function StripLegend({ color }: { color: string }) {
  return (
    <span className="flex flex-wrap items-center gap-4" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="inline-block rounded-full" style={{ width: 7, height: 7, background: K.ink, boxShadow: `0 0 0 1.5px ${color}, 0 0 7px ${color}` }} />You wrote
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="inline-block rounded-full" style={{ width: 18, height: 8, background: `linear-gradient(90deg, ${color}38, ${color}66, ${color}38)` }} />Sky present
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span aria-hidden className="inline-block" style={{ width: 1.5, height: 11, background: K.ink, opacity: 0.7 }} />Today
      </span>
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
  const thisMonth = today.slice(0, 4) === String(year) ? Number(today.slice(5, 7)) - 1 : -1
  return (
    <div className="ys-list space-y-3">
      <StripLegend color={ACCENT.base} />
      <div className="hidden grid-cols-[minmax(0,220px)_1fr_48px] items-end gap-4 px-2 sm:grid">
        <span />
        <div className="grid grid-cols-12" style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 10.5, letterSpacing: '0.01em', color: K.inkDim }}>
          {MONTHS.map((m, i) => (
            <span key={m} style={i === thisMonth ? { color: ACCENT.hi } : undefined}>
              {m}
              {i === thisMonth ? <span aria-hidden className="ys-now ml-1 inline-block rounded-full align-middle" style={{ width: 4, height: 4, background: ACCENT.hi }} /> : null}
            </span>
          ))}
        </div>
        <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 10.5, letterSpacing: '0.01em', color: K.inkDim, textAlign: 'right' }}>Entries</span>
      </div>
      <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {patterns.map((p, i) => {
          const color = TYPE_COLOR[p.type] ?? ACCENT.base
          const delay = Math.min(i, 12) * 0.07
          return (
            <li key={p.id} className="ys-row grid gap-2 rounded-xl px-2 py-3 sm:grid-cols-[minmax(0,220px)_1fr_48px] sm:items-center sm:gap-4"
              style={{ animationDelay: `${delay.toFixed(2)}s`, borderTop: i ? `1px solid ${K.line}` : undefined }}>
              <a href={`#pattern-${p.id}`} className="flex min-w-0 items-center gap-3" style={{ color: K.ink }}>
                <span aria-hidden className="grid flex-none place-items-center rounded-full"
                  style={{ width: 30, height: 30, fontFamily: K.fSerif, fontSize: p.type === 'aspect' ? 11.5 : 16, color, background: `radial-gradient(circle, ${color}2a, transparent 70%)`, border: `1px solid ${color}44` }}>
                  {patternGlyph(p.type, p.key)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate" style={{ fontFamily: K.fSerif, fontSize: 16 }}>{patternTitle(p.type, p.key)}</span>
                  {p.forming ? <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 10, letterSpacing: '0.01em', color: K.inkDim }}>Forming</span> : null}
                </span>
              </a>
              <YearStrip year={year} entryDates={p.dates} skyDates={skyDaysByPatternId[p.id] ?? []} color={color} today={today} height={26} label={patternTitle(p.type, p.key)} delay={delay} />
              <span className="hidden text-right sm:block" style={{ fontFamily: K.fSerif, fontSize: 22, color: K.ink }}>{p.count}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/**
 * A single pattern's constellation, small, for its card: one star per entry
 * (up to MAX_STARS), drawing in like the big sky. Shares its animation classes.
 */
export function MiniConstellation({ id, stars, color, forming, width = 220, height = 130 }: {
  id: string
  stars: number
  color: string
  forming: boolean
  width?: number
  height?: number
}) {
  const n = Math.max(1, Math.min(MAX_STARS, stars))
  const { stars: pts } = layoutConstellations([{ id, stars: n }], width, height, 1)[id]
  const pre = `mc${idPrefix([id])}`
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" aria-hidden className="pc-sky" style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <filter id={`${pre}-glow`} x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="2.6" /></filter>
        <radialGradient id={`${pre}-halo`}>
          <stop offset="0%" stopColor={color} stopOpacity={0.3} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle className="pc-halo" cx={width / 2} cy={height / 2} r={Math.min(width, height) * 0.55} fill={`url(#${pre}-halo)`} />
      {pts.length > 1 ? (
        <polyline className={forming ? 'pc-fade' : 'pc-draw'} pathLength={1} points={pts.map(s => `${s.x},${s.y}`).join(' ')}
          fill="none" stroke={color} strokeLinejoin="round" strokeOpacity={forming ? 0.5 : 0.8} strokeWidth={1.3}
          strokeDasharray={forming ? '0.012 0.02' : undefined} style={{ animationDelay: '0.3s' }} />
      ) : null}
      {pts.map((s, j) => {
        const newest = j === pts.length - 1
        const r = newest ? 3.8 : 2.4
        return (
          <g key={j} className="pc-star" style={{ animationDelay: `${(0.3 + (pts.length > 1 ? (j / (pts.length - 1)) * DRAW : 0)).toFixed(2)}s` }}>
            <circle cx={s.x} cy={s.y} r={r * 2.4} fill={color} opacity={0.55} filter={`url(#${pre}-glow)`} />
            <circle cx={s.x} cy={s.y} r={r} fill={forming ? color : K.ink} />
            {newest && !forming ? <circle className="pc-pulse" cx={s.x} cy={s.y} r={8} fill="none" stroke={color} strokeWidth={1} style={{ animationDelay: '2s' }} /> : null}
          </g>
        )
      })}
    </svg>
  )
}
