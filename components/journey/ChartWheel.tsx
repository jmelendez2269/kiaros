'use client'

import { SIGN_GLYPH, PLANET_GLYPH } from '@/lib/look-ahead/sky'
import { ZODIAC_SIGNS, type NatalChart, type Planet } from '@/types/blueprint'
import { delay, motion } from './Journey'

const C = 220
const PLANETS: Planet[] = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto']
const ASPECTS = [{ a: 180, c: '#e58f8f' }, { a: 120, c: '#7fc8c0' }, { a: 90, c: '#e58f8f' }, { a: 60, c: '#7fc8c0' }]
const key = (p: Planet) => p.toLowerCase() as Lowercase<Planet>

/** Spreads close planets apart so each stays readable. */
function spread(items: Array<{ p: Planet; lon: number }>) {
  const sorted = [...items].sort((a, b) => a.lon - b.lon).map((i) => ({ ...i, at: i.lon }))
  for (let n = 0; n < 30; n++)
    for (let i = 0; i < sorted.length; i++) {
      const a = sorted[i], b = sorted[(i + 1) % sorted.length]
      const gap = (b.at - a.at + 360) % 360
      if (gap < 11) { a.at -= (11 - gap) / 2; b.at += (11 - gap) / 2 }
    }
  return sorted
}

/** An animated natal wheel with the Ascendant on the left. `selectable` keys are lowercase planet names or 'rising'. */
export function ChartWheel({ chart, active, selectable, onSelect }: { chart: NatalChart; active: string; selectable: string[]; onSelect: (k: string) => void }) {
  const asc = !chart.birthTimeUnknown && typeof chart.ascendantLongitude === 'number' ? chart.ascendantLongitude : null
  const origin = asc ?? 0
  const xy = (lon: number, r: number): [number, number] => {
    const a = ((lon - origin) * Math.PI) / 180
    return [Math.round((C - Math.cos(a) * r) * 100) / 100, Math.round((C + Math.sin(a) * r) * 100) / 100]
  }
  const line = (lon: number, r1: number, r2: number) => { const [x1, y1] = xy(lon, r1), [x2, y2] = xy(lon, r2); return { x1, y1, x2, y2 } }
  const planets = spread(PLANETS.map((p) => ({ p, lon: chart[key(p)].longitude })))
  const cusps = asc === null ? [] : chart.houseCusps?.length === 12 ? chart.houseCusps : Array.from({ length: 12 }, (_, i) => Math.floor(asc / 30) * 30 + i * 30)
  const aspects: Array<{ a: Planet; b: Planet; c: string; d: string }> = []
  planets.forEach((x, i) => planets.slice(i + 1).forEach((y) => {
    const diff = Math.abs(((x.lon - y.lon + 540) % 360) - 180)
    const hit = ASPECTS.find((s) => Math.abs(diff - s.a) <= 6)
    if (!hit) return
    const [x1, y1] = xy(x.lon, 112), [x2, y2] = xy(y.lon, 112)
    aspects.push({ a: x.p, b: y.p, c: hit.c, d: `M${x1} ${y1}L${x2} ${y2}` })
  }))

  return (
    <svg viewBox="0 0 440 440" className="mx-auto w-full max-w-[460px]" aria-hidden>
      <g className={motion.spinIn}>
        <circle cx={C} cy={C} r="212" fill="hsl(var(--stone-950) / 0.7)" stroke="hsl(var(--leather-300) / 0.45)" />
        <circle cx={C} cy={C} r="176" fill="none" stroke="hsl(var(--leather-300) / 0.35)" />
        <circle cx={C} cy={C} r="112" fill="hsl(var(--leather-400) / 0.05)" stroke="hsl(var(--bone) / 0.15)" />
        {ZODIAC_SIGNS.map((s, i) => {
          const [x, y] = xy(i * 30 + 15, 194)
          return (
            <g key={s}>
              <line {...line(i * 30, 176, 212)} stroke="hsl(var(--leather-300) / 0.3)" />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="18" fill="hsl(var(--leather-200))">{SIGN_GLYPH[s] + '︎'}</text>
            </g>
          )
        })}
        {cusps.map((c, i) => {
          const next = cusps[(i + 1) % 12]
          const [x, y] = xy(c + ((next - c + 360) % 360) / 2, 100)
          return (
            <g key={i}>
              <line {...line(c, 112, 176)} stroke="hsl(var(--bone) / 0.12)" />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontSize="10" fill="hsl(var(--bone-muted))">{i + 1}</text>
            </g>
          )
        })}
        {aspects.map((s, i) => {
          const on = key(s.a) === active || key(s.b) === active
          return <path key={i} d={s.d} pathLength={1} className={motion.draw} style={delay(0.6 + i * 0.05)} stroke={s.c} strokeOpacity={on ? 0.9 : 0.22} strokeWidth={on ? 1.8 : 1} fill="none" />
        })}
        {asc !== null && (
          <g onClick={() => onSelect('rising')} style={{ cursor: 'pointer' }}>
            <line {...line(asc, 112, 212)} stroke="hsl(var(--leather-200))" strokeWidth={active === 'rising' ? 3 : 1.5} />
            <rect x="0" y={C - 30} width="34" height="20" rx="10" fill={active === 'rising' ? 'hsl(var(--leather-300))' : 'hsl(var(--stone-900))'} stroke="hsl(var(--leather-300))" />
            <text x="17" y={C - 20} textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="600" fill={active === 'rising' ? 'hsl(var(--stone-950))' : 'hsl(var(--bone))'}>ASC</text>
          </g>
        )}
        {planets.map(({ p, lon, at }) => {
          const k = key(p)
          const can = selectable.includes(k)
          const on = k === active
          const [x, y] = xy(at, 144)
          return (
            <g key={p} onClick={can ? () => onSelect(k) : undefined} style={{ cursor: can ? 'pointer' : 'default' }} opacity={can ? 1 : 0.5}>
              <line {...line(lon, 170, 176)} stroke="hsl(var(--bone) / 0.6)" />
              <circle cx={x} cy={y} r="15" fill={on ? 'hsl(var(--leather-300))' : can ? 'hsl(var(--stone-900))' : 'transparent'} stroke={can ? 'hsl(var(--leather-300) / 0.6)' : 'none'} />
              <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central" fontSize="17" fill={on ? 'hsl(var(--stone-950))' : 'hsl(var(--bone))'}>{PLANET_GLYPH[p] + '︎'}</text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}
