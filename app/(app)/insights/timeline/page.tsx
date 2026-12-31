import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { LifeTimeline } from '@/components/insights/LifeTimeline'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { BRAND } from '@/lib/brand'
import { isLifeTimelineEnabled } from '@/lib/life-timeline/flag'
import { buildOverview, loadDetail, loadTimelineProfile } from '@/lib/life-timeline/load'
import { parseTimelineQuery } from '@/lib/life-timeline/query'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { createServerSupabase } from '@/lib/supabase/server'
import { todayISO } from '@/lib/today/get-today-context'

export const metadata = {
  title: `Life timeline · ${BRAND.product}`,
  description: 'One timeline for a whole life, from birth into the coming decades.',
}

export default async function LifeTimelinePage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>
}) {
  if (!isLifeTimelineEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profileResult = await getAppProfile(userId)
  if (profileResult.status !== 'ok') redirect('/today')

  const raw = (await searchParams) ?? {}
  const parsed = parseTimelineQuery(raw)
  const db = await createServerSupabase()
  const loaded = await loadTimelineProfile(db)

  const { data: locationProfile } = await db
    .from('user_profiles')
    .select('birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
    .maybeSingle()
  const { timeZone } = resolvePlannerLocation(locationProfile)
  const today = todayISO(timeZone)

  return (
    <div className="mx-auto grid max-w-6xl gap-5 p-4 pb-28 sm:p-6 md:p-8">
      <SkyHeader
        title="One timeline for a whole life"
        lede="Scrub from birth into the coming decades. Pick a date and the sky of that day sits beside what you recorded then."
        aside={
          <Link href="/insights" className="text-sm underline underline-offset-4">
            Back to Insights
          </Link>
        }
      />
      {!parsed.ok ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {parsed.error}
        </p>
      ) : !loaded.ok ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {loaded.error}{' '}
          {loaded.status === 409 ? (
            <Link href="/onboarding" className="underline underline-offset-4">
              Finish setup
            </Link>
          ) : null}
        </p>
      ) : (
        <LifeTimeline
          initialOverview={buildOverview(loaded.profile, loaded.chart, today)}
          initialDetail={await loadDetail({
            db,
            profile: loaded.profile,
            chart: loaded.chart,
            today,
            from: parsed.data.from,
            to: parsed.data.to,
            date: parsed.data.date ?? today,
            zoom: parsed.data.zoom ?? 'years',
          })}
          initialZoom={parsed.data.zoom ?? 'years'}
        />
      )}
    </div>
  )
}
