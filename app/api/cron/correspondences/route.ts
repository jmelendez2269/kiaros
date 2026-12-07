import { createAdminSupabase } from '@/lib/supabase/admin'
import { createCorrespondenceFeedStore } from '@/lib/almanac/correspondence-feed-store.server'
import { syncCorrespondenceFeed } from '@/lib/almanac/correspondence-feed-sync'

export const maxDuration = 300
export const dynamic = 'force-dynamic'

/**
 * Daily pull of Prismarium's correspondence feed into `correspondence_feed`.
 * Vercel Cron calls it with CRON_SECRET; `?full=1` forces a full sync with a
 * sweep (useful for the first run after deploy).
 * Needs PRISMARIUM_FEED_URL (e.g. https://prismarium.xyz) and PRISMARIUM_FEED_SECRET.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  const baseUrl = process.env.PRISMARIUM_FEED_URL
  const feedSecret = process.env.PRISMARIUM_FEED_SECRET
  if (!baseUrl || !feedSecret) {
    return Response.json({ success: false, error: 'PRISMARIUM_FEED_URL and PRISMARIUM_FEED_SECRET must be set' }, { status: 503 })
  }

  const full = new URL(request.url).searchParams.get('full') === '1'
  const result = await syncCorrespondenceFeed({
    baseUrl,
    secret: feedSecret,
    full,
    store: createCorrespondenceFeedStore(createAdminSupabase()),
    fetch: (url, init) => fetch(url, { ...init, cache: 'no-store' }),
  })
  if (!result.success) console.error('[cron/correspondences] sync failed:', result.error)
  return Response.json(result, { status: result.success ? 200 : 502 })
}
