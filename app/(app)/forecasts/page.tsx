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
import { ForecastHome } from '@/components/forecasts/ForecastHome'
import { ForecastTabs } from '@/components/forecasts/ForecastTabs'
import { appProfileId, getAppProfile } from '@/lib/app/get-app-profile'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { isPracticeEnabled } from '@/lib/practice/flag'
import Link from 'next/link'

export const metadata = { title: 'Forecasts — Kairos' }

export default async function ForecastsPage({
  searchParams,
}: {
  searchParams: Promise<{ open?: string; add?: string; span?: string; due?: string; creator?: string; tab?: string; year?: string; read?: string; long?: string }>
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
  const today = todayISO(resolvePlannerLocation(location.data).timeZone)
  const profileId = isForecastsEnabled() && userId ? appProfileId(await getAppProfile(userId)) : null
  // Links into one library entry, the due list or the library's own form keep opening the library.
  const wantsLibrary = params.tab === 'library' || !!(params.open || params.add || params.span || params.due || params.creator)
  const practiceLink = isPracticeEnabled() ? (
    <p className="mb-4 text-sm">
      <Link href="/forecasts/practice" className="text-leather-200 underline-offset-4 hover:underline">
        Kairos for astrologers
      </Link>
      {' · '}
      <Link href="/forecasts/practice/joined" className="text-leather-200 underline-offset-4 hover:underline">
        Spaces you joined
      </Link>
    </p>
  ) : null
  if (profileId && !wantsLibrary)
    return (
      <div className="pt-3">
        <ForecastTabs tab="timeline" />
        {practiceLink}
        <ForecastHome profileId={profileId} today={today} params={params} imports={bookmarks.data.filter((b) => b.origin === 'import')} />
      </div>
    )
  return (
    <div className={profileId ? 'pt-3' : undefined}>
    {practiceLink}
    {profileId && <ForecastTabs tab="library" />}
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
      today={today}
      selected={selected}
    />
    </div>
  )
}
