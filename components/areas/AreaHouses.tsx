import Link from 'next/link'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { HouseCard } from '@/components/blueprint/HouseGrid'
import type { HouseCell, HouseBasis } from '@/lib/blueprint/house-grid'
import { ordinal } from '@/lib/blueprint/year-anchors'

/** The house grid is the Blueprint's, so it wears Blueprint's colour here too (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.blueprint

const COUNT_WORD: Record<number, string> = { 1: 'One', 2: 'Two', 3: 'Three' }

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/**
 * An area's houses from the Blueprint's year by house (lib/blueprint/house-grid.ts):
 * what the year's sky brings to the houses this area lives in.
 */
export function AreaHouses({ areaName, cells, basis, year, today }: {
  areaName: string
  cells: HouseCell[]
  basis: HouseBasis
  year: number
  today: string | null
}) {
  if (cells.length === 0) return null
  const lit = cells.filter((c) => c.level !== 'fallow').length
  const houses = joinList(cells.map((c) => ordinal(c.house)))
  const summary =
    lit === 0
      ? 'None of them has a slow planet or eclipse passing through this year, so this area can run on its own rhythm.'
      : lit === cells.length
        ? `${cells.length === 2 ? 'Both' : `All ${COUNT_WORD[cells.length]?.toLowerCase() ?? cells.length}`} have something moving through them this year.`
        : `${COUNT_WORD[lit] ?? lit} of them ${lit === 1 ? 'has' : 'have'} something moving through ${lit === 1 ? 'it' : 'them'} this year.`

  return (
    <section aria-labelledby="area-houses-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="shell-kicker mb-2" style={{ color: ACCENT.hi }}>{year} in these houses</p>
          <h2 id="area-houses-heading" className="shell-subsection-title">What the year&rsquo;s sky brings to {areaName}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-bone-muted">
            {areaName} lives in your {houses} {basis === 'solar' ? 'solar houses' : 'houses'}. {summary}
            {basis === 'solar' ? ' Solar houses are counted from your Sun’s sign until your birth time is on file.' : ''}
          </p>
        </div>
        <Link href="/blueprint#houses" className="text-sm hover:underline" style={{ color: ACCENT.hi }}>
          All twelve on your Blueprint →
        </Link>
      </div>
      <ol className="grid gap-3 md:grid-cols-3" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
        {cells.map((cell, i) => (
          <HouseCard key={cell.house} cell={cell} year={year} today={today} index={i} showAreas={false} note={i === 0 ? 'Home house' : undefined} />
        ))}
      </ol>
      <p style={{ margin: 0, fontFamily: K.fMono, fontSize: 12, color: K.inkDim }}>
        ♃ ♄ ♅ ♆ ♇ the slow planets · ● solar eclipse, <span style={{ color: ACCENT.hi }}>●</span> lunar · ✦ profection year · the thin line marks today
      </p>
    </section>
  )
}
