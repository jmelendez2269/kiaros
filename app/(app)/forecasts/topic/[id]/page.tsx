import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { topicHref } from '@/lib/forecasts/topics'

/** Opens one topic from a connection, which only knows the topic's id. */
export default async function TopicRedirect({ params }: { params: Promise<{ id: string }> }) {
  const id = z.string().uuid().safeParse((await params).id)
  if (!isForecastsEnabled() || !id.success) notFound()
  const db = await createServerSupabase()
  const { data } = await db.from('forecast_moments').select('id,forecast_id,start_seconds,timed').eq('id', id.data).maybeSingle()
  if (!data) notFound()
  redirect(topicHref(data.forecast_id, data.id, data.timed ? data.start_seconds : 0))
}
