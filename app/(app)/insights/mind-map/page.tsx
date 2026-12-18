import Link from 'next/link'
import { StarChart as OrbitChart } from '@/components/insights/OrbitChart'
import { todayISO } from '@/lib/today/get-today-context'
import { loadReferences } from '@/lib/forecasts/load'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { K, Kicker } from '@/components/almanac'
import { PatternsUpgradeState } from '@/components/insights/PatternsUpgradeState'
import { StarChart } from '@/components/insights/StarChart'
import { requireOracleAccess } from '@/lib/commerce/access'
import { isIaJournalEnabled } from '@/lib/feature-flags'
import { loadMapHistory } from '@/lib/insights/load-map-history'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { BRAND } from '@/lib/brand'
import { PageHints } from '@/components/tour/PageHints'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

export const metadata = {
  title: `Mind map — ${BRAND.product}`,
  description: 'Your themes, aspects, Human Design and moods from Stelloquy, charted as stars.',
}

/** Insights > Mind map: the capture graph as a star chart, on its own page. */
export default async function MindMapPage({
  searchParams,
}: {
  searchParams: Promise<{ connection?: string; topic?: string; collection?: string; view?: string }>
}) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  // Built from Stelloquy conversations, so it needs Stelloquy access, like Patterns.
  if (await requireOracleAccess(userId)) return <PatternsUpgradeState />
  const [map, params, references] = await Promise.all([
    loadMapHistory().catch(() => null),
    searchParams,
    loadReferences(),
  ])
  if (!map) return <DataUnavailable title="Your Mind Map couldn’t load." />

  return (
    <div className="mx-auto grid min-w-0 max-w-6xl gap-3 p-4 sm:p-6 md:p-8" style={{ color: K.ink }}>
      <header>
        <Kicker color={ACCENT.hi}>Insights · Your inner sky</Kicker>
        <h1 style={{ margin: '6px 0 0', fontFamily: K.fSerif, fontSize: 34, lineHeight: 1.15 }}>
          Mind Map
        </h1>
        <p style={{ marginTop: 8, fontSize: 15, lineHeight: 1.65, color: K.inkDim, maxWidth: 640 }}>
          Pick a star to revisit a memory. Pick a line to see what came up together.
        </p>
      </header>
      <Link className="text-sm text-moss-200" href={params.view === "orbits" ? "/insights/mind-map" : "/insights/mind-map?view=orbits"}>{params.view === "orbits" ? "Explore connections" : "Open orbit view"}</Link>
      {params.view === "orbits" ? <OrbitChart today={todayISO()} patternsHref="/insights/map" /> : <StarChart
        {...map}
        collection={params.collection}
        topic={params.topic}
        connection={params.connection}
        references={references}
        patternsHref={isIaJournalEnabled() ? '/journal/patterns' : '/insights/map'}
      />}
      <PageHints page="mind-map" />
    </div>
  )
}
