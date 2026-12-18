import { loadEdges } from '@/lib/connections/load'
import { withReferences } from '@/lib/connections/model'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { todayISO } from '@/lib/today/get-today-context'
import { ForecastLibrary } from '@/components/forecasts/ForecastLibrary'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { auth } from '@clerk/nextjs/server'
import { requireOracleAccess } from '@/lib/commerce/access'
import { spans } from '@/lib/forecasts/compare'
import { z } from 'zod'

export const metadata = { title: 'Forecasts — Kairos' }

export default async function ForecastsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; add?: string; span?: string; due?: string; creator?: string }>
}) {
  const { userId } = await auth()
  const db = await createServerSupabase()
  const [channels, bookmarks, location, params, edges, denied] = await Promise.all([
    db.from('forecast_channels').select('id,name,channel').order('name'),
    db
      .from('forecasts')
      .select(
        'id,title,astrologer,channel,video,seconds,cadence,starts,ends,revisit,watched,note,origin,source_url,reflection,outcome,reviewed_on,forecast_reviews(id,outcome,reflection,reviewed_on,created_at)',
      )
      .order('created_at', { ascending: false }),
    db
      .from('user_profiles')
      .select('birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
      .maybeSingle(),
    searchParams,
    loadEdges().catch(() => null),
    userId ? requireOracleAccess(userId) : true,
  ])
  if (channels.error || bookmarks.error || !edges || location.error)
    return <DataUnavailable title="Your forecast library couldn’t load." />
  const day = z.string().date().safeParse(params.add).data
  const span = z.enum(spans).safeParse(params.span).data ?? 'Day'
  const fromComparison = day && day >= '1900-01-01' && day <= '2100-12-31' ? { day, span } : undefined
  const selected = z.string().uuid().safeParse(params.open).data
  const creator =
    !selected && bookmarks.data.some((b) => b.astrologer === params.creator) ? params.creator : undefined
  return (
    <ForecastLibrary
      key={[selected, day, span, params.due, creator].join(':')}
      initialCreator={creator}
      channels={channels.data}
      bookmarks={withReferences(
        bookmarks.data.map((b) => ({ ...b, video: b.video ?? '' })),
        denied ? [] : edges,
      )}
      oracle={!denied}
      fromComparison={fromComparison}
      dueOnly={params.due === '1'}
      today={todayISO(resolvePlannerLocation(location.data).timeZone)}
      selected={selected}
    />
  )
}
