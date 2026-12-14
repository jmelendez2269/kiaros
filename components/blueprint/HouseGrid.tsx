import Link from 'next/link'
import { GLYPH, K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Stars } from '@/components/insights/HomeParts'
import type { DateSpan, HouseCell, HouseGrid as HouseGridData, HouseLevel } from '@/lib/blueprint/house-grid'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.blueprint

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D']

const LEVEL_WORD: Record<HouseLevel, string> = { fallow: 'Fallow', stirring: 'Stirring', lit: 'Lit', bright: 'Bright' }

const label = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim } as const

function glyphOf(planet: string): string {
  return (GLYPH as Record<string, string>)[planet.charAt(0).toLowerCase() + planet.slice(1)] ?? ''
}

function dayOfYear(date: string, year: number): number {
  return (Date.parse(`${date}T00:00:00Z`) - Date.UTC(year, 0, 1)) / 86_400_000
}

function yearLength(year: number): number {
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86_400_000
}

function pct(date: string, year: number): number {
  return Math.min(100, Math.max(0, (dayOfYear(date, year) / yearLength(year)) * 100))
}

function spanStyle(span: DateSpan, year: number): { left: string; width: string } {
  const left = pct(span.from, year)
  const right = Math.min(100, ((dayOfYear(span.to, year) + 1) / yearLength(year)) * 100)
  return { left: `${left}%`, width: `${Math.max(0.8, right - left)}%` }
}

function cardSurface(level: HouseLevel): React.CSSProperties {
  switch (level) {
    case 'bright':
      return {
        background: `radial-gradient(90% 120% at 0% 0%, ${ACCENT.base}2e, transparent 65%), hsl(var(--stone-950) / 0.7)`,
        border: `1px solid ${ACCENT.base}77`,
        boxShadow: `0 18px 50px -32px ${ACCENT.base}`,
      }
    case 'lit':
      return {
        background: `radial-gradient(90% 120% at 0% 0%, ${ACCENT.base}1c, transparent 65%), hsl(var(--stone-950) / 0.62)`,
        border: `1px solid ${ACCENT.base}4a`,
      }
    case 'stirring':
      return { background: 'hsl(var(--stone-950) / 0.55)', border: `1px solid ${ACCENT.base}26` }
    default:
      return { background: 'hsl(var(--stone-950) / 0.4)', border: `1px solid ${K.line}` }
  }
}

/** The year as a thin strip: one line per slow planet or profection stretch, with eclipse dots. */
function YearStrip({ cell, year, today }: { cell: HouseCell; year: number; today: string | null }) {
  const rows: Array<{ key: string; glyph: string; title: string; spans: DateSpan[] }> = cell.passages.map((p) => ({
    key: p.planet,
    glyph: glyphOf(p.planet),
    title: p.planet,
    spans: p.spans,
  }))
  if (cell.profection) {
    rows.push({ key: 'profection', glyph: '✦', title: `Profection year, lord ${cell.profection.lord}`, spans: [cell.profection] })
  }
  const showToday = today !== null && today.startsWith(`${year}-`)

  return (
    <div aria-hidden className="relative mt-3 grid gap-1.5">
      {rows.map((row) => (
        <div key={row.key} className="flex items-center gap-2" title={row.title}>
          <span style={{ width: 16, textAlign: 'center', fontFamily: K.fSerif, fontSize: 15, lineHeight: 1, color: ACCENT.hi }}>{row.glyph}</span>
          <div className="relative h-1.5 flex-1 rounded-full" style={{ background: 'hsl(var(--bone) / 0.06)' }}>
            {row.spans.map((s) => (
              <span key={s.from} className="absolute top-0 h-full rounded-full"
                style={{ ...spanStyle(s, year), background: row.key === 'profection' ? `repeating-linear-gradient(90deg, ${ACCENT.base}aa 0 4px, ${ACCENT.base}44 4px 7px)` : `${ACCENT.base}bb` }} />
            ))}
          </div>
        </div>
      ))}
      {cell.eclipses.length ? (
        <div className="flex items-center gap-2" title="Eclipses">
          <span style={{ width: 16, textAlign: 'center', fontSize: 10, lineHeight: 1, color: ACCENT.hi }}>●</span>
          <div className="relative h-1.5 flex-1">
            <span className="absolute inset-x-0 top-1/2 h-px" style={{ background: 'hsl(var(--bone) / 0.08)' }} />
            {cell.eclipses.map((e) => (
              <span key={e.date} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{ left: `${pct(e.date, year)}%`, width: 8, height: 8, background: e.kind === 'solar' ? K.ink : ACCENT.hi, opacity: e.faint ? 0.5 : 1, boxShadow: `0 0 8px ${ACCENT.base}` }} />
            ))}
          </div>
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <span style={{ width: 16 }} />
        <div className="relative flex flex-1 justify-between" style={{ ...label, fontSize: 9.5, fontWeight: 500, opacity: 0.7 }}>
          {MONTH_INITIALS.map((m, i) => <span key={i}>{m}</span>)}
        </div>
      </div>
      {showToday && rows.length + cell.eclipses.length > 0 ? (
        <span className="pointer-events-none absolute top-0 w-px"
          style={{ left: `calc(24px + (100% - 24px) * ${pct(today, year) / 100})`, bottom: 14, background: `${K.ink}`, opacity: 0.35 }} />
      ) : null}
    </div>
  )
}

/** One house of the year. Also used on Area pages, which leave out the area links (`showAreas`). */
export function HouseCard({ cell, year, today, index, showAreas = true, note }: {
  cell: HouseCell
  year: number
  today: string | null
  index: number
  showAreas?: boolean
  /** A short line above the label, e.g. "Home house" on an Area page. */
  note?: string
}) {
  const quiet = cell.level === 'fallow'
  return (
    <li className="bp-turn relative flex flex-col rounded-xl px-4 py-4"
      style={{ ...cardSurface(cell.level), animationDelay: `${(0.05 + index * 0.04).toFixed(2)}s` }}>
      <div className="flex items-start justify-between gap-3">
        <span style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{ fontFamily: K.fSerif, fontSize: 22, lineHeight: 1, color: quiet ? K.inkFaint : K.inkDim }}>{ROMAN[cell.house - 1]}</span>
          {note ? <span style={{ ...label, fontSize: 11, fontWeight: 500 }}>{note}</span> : null}
        </span>
        <span className="text-right" style={{ ...label, fontSize: 11, letterSpacing: '0.08em', textTransform: 'uppercase', color: quiet ? K.inkDim : ACCENT.hi }}>
          {cell.label}
        </span>
      </div>

      <p style={{ margin: '10px 0 0', ...label, fontWeight: 500 }}>
        <span className="sr-only">{ROMAN[cell.house - 1]}, house {cell.house}. </span>
        In {cell.sign}
        {cell.natal.length ? <> · <span style={{ color: K.ink, fontFamily: K.fSerif, fontSize: 14 }} title={`Natal ${cell.natal.join(', ')}`}>{cell.natal.map(glyphOf).join(' ')}</span></> : null}
        <span style={{ marginLeft: 6, opacity: 0.8 }}>· {LEVEL_WORD[cell.level]}</span>
      </p>

      {cell.reasons.length ? (
        <p style={{ margin: '6px 0 0', fontFamily: K.fSerif, fontSize: 17, lineHeight: 1.3, color: K.ink }}>
          {cell.reasons.slice(0, 2).join(' · ')}
          {cell.reasons.length > 2 ? <span style={{ color: K.inkDim }}> · {cell.reasons.slice(2).join(' · ')}</span> : null}
        </p>
      ) : null}

      <p style={{ margin: '6px 0 0', fontSize: 13.5, lineHeight: 1.55, color: K.inkDim }}>
        {cell.lead}
      </p>

      {quiet ? null : <YearStrip cell={cell} year={year} today={today} />}

      {showAreas && cell.areas.length ? (
        <ul className="mt-3 flex flex-wrap gap-1.5" style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
          {cell.areas.map((a) => (
            <li key={a.slug}>
              <Link href={`/areas/${a.slug}`} title={a.goals.join(' · ')}
                className="inline-block rounded-full px-2.5 py-0.5 transition-colors hover:brightness-125"
                style={{ ...label, fontSize: 11.5, color: ACCENT.hi, border: `1px solid ${ACCENT.base}44`, background: `${ACCENT.base}12` }}>
                {a.name} · {a.goals.length} {a.goals.length === 1 ? 'goal' : 'goals'}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}

/**
 * The year by house: each of the twelve houses, lit by the slow planets,
 * eclipses and profection year that pass through it in the plan year.
 * Calculated (lib/blueprint/house-grid.ts), so existing Blueprints show it too.
 */
export function HouseGrid({ grid, today }: { grid: HouseGridData; today: string | null }) {
  const active = grid.cells.filter((c) => c.level !== 'fallow').length
  return (
    <section id="houses" aria-labelledby="bp-houses-heading" className="bp-turning shell-panel relative scroll-mt-6 overflow-hidden px-6 py-6 md:px-8 md:py-7"
      style={{ background: `radial-gradient(60% 80% at 100% 0%, ${ACCENT.base}12, transparent 60%), radial-gradient(70% 90% at 0% 100%, ${ACCENT.deeper}10, transparent 70%)` }}>
      <Stars seed={311} count={22} />
      <div className="relative grid gap-5">
        <header>
          <p className="shell-kicker mb-2" style={{ color: ACCENT.hi }}>{grid.year} by house</p>
          <h2 id="bp-houses-heading" style={{ margin: 0, fontFamily: K.fSerif, fontSize: 26, fontWeight: 500, lineHeight: 1.2 }}>
            Where the year&rsquo;s sky moves through your chart
          </h2>
          <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.65, color: K.inkDim, maxWidth: 720 }}>
            {active} of your twelve houses have a slow planet, an eclipse or your profection year moving through them. The brighter the card, the more is moving there.
            Fallow houses are resting, not empty.
          </p>
          {grid.basis === 'solar' ? (
            <p style={{ margin: '8px 0 0', fontSize: 13, lineHeight: 1.6, color: K.inkDim, maxWidth: 720 }}>
              These are solar houses, counted from your Sun&rsquo;s sign, because your birth time isn&rsquo;t on file. Add it on the Self screen to see your own houses.
            </p>
          ) : null}
        </header>

        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {grid.cells.map((cell, i) => <HouseCard key={cell.house} cell={cell} year={grid.year} today={today} index={i} />)}
        </ol>

        <p style={{ ...label, fontWeight: 500, margin: 0 }}>
          ♃ ♄ ♅ ♆ ♇ the slow planets · ● solar eclipse, <span style={{ color: ACCENT.hi }}>●</span> lunar · ✦ profection year · the thin line marks today
        </p>
      </div>
    </section>
  )
}
