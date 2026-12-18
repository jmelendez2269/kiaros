'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { outcomes } from '@/lib/forecasts/reviews'
import { todayISO } from '@/lib/today/get-today-context'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { createServerSupabase } from '@/lib/supabase/server'
import {
  externalSource,
  channelKey,
  coverage,
  periods,
  videoSource,
  type Upload,
} from '@/lib/forecasts/model'

const id = z.string().uuid()
const name = z.string().trim().min(1).max(100)
const command = z.discriminatedUnion('op', [
  z.object({ op: z.literal('follow'), name, url: z.string() }),
  z.object({ op: z.literal('unfollow'), id }),
  z.object({ op: z.literal('remove'), id }),
  z.object({ op: z.literal('watch'), id, watched: z.boolean() }),
  z.object({
    op: z.literal('reflect'),
    id,
    reflection: z.string().trim().max(4000),
    outcome: z.enum(outcomes).nullable(),
  }),
  z.object({ op: z.literal('clearReviews'), id }),
  z.object({ op: z.literal('note'), id, note: z.string().max(4000) }),
  z.object({
    op: z.literal('save'),
    id: id.optional(),
    title: name.max(180),
    astrologer: name,
    channel: z.string(),
    link: z.string(),
    stamp: z.string(),
    cadence: z.enum(periods),
    day: z.string(),
    revisit: z.string(),
    origin: z.enum(['import', 'note']).optional(),
    note: z.string().max(120000),
  }),
])
export type ForecastCommand = z.infer<typeof command>

export async function changeForecast(input: ForecastCommand) {
  const { userId } = await auth()
  if (!userId) return 'Sign in again to continue.'
  const parsed = command.safeParse(input)
  if (!parsed.success) return 'Check the required fields and lengths.'
  const c = parsed.data
  if (!['remove', 'unfollow', 'clearReviews'].includes(c.op) && (await requireActivePlannerAccess(userId)))
    return 'An active planner is required to save changes.'
  const db = await createServerSupabase()
  const { data: profile } = await db
    .from('user_profiles')
    .select('id,birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
    .eq('clerk_user_id', userId)
    .single()
  if (!profile) return 'Could not open your profile.'
  const user_id = profile.id
  const own = () => db.from('forecasts')
  let result
  switch (c.op) {
    case 'follow': {
      const channel = channelKey(c.url)
      if (!channel) return 'Enter a YouTube @handle or channel URL.'
      result = await db.from('forecast_channels').insert({ user_id, channel, name: c.name })
      break
    }
    case 'unfollow':
      result = await db.from('forecast_channels').delete().eq('user_id', user_id).eq('id', c.id)
      break
    case 'remove':
      result = await own().delete().eq('user_id', user_id).eq('id', c.id)
      break
    case 'clearReviews':
    case 'reflect': {
      if (c.op === 'reflect' && !c.outcome && !c.reflection) return 'Choose an outcome or write a reflection.'
      const update =
        c.op === 'clearReviews'
          ? { outcome: null, reflection: '', reviewed_on: null }
          : {
              outcome: c.outcome,
              reflection: c.reflection,
              reviewed_on: todayISO(resolvePlannerLocation(profile).timeZone),
            }
      result = await own().update(update).match({ user_id, id: c.id }).select('id').single()
      break
    }
    case 'watch':
    case 'note':
      if (c.op === 'note') {
        const { data } = await own().select('origin').match({ id: c.id, user_id }).single()
        if (!data || data.origin === 'import') return 'Edit imported text from your library.'
      }
      result = await own()
        .update(c.op === 'watch' ? { watched: c.watched } : { note: c.note, origin: 'note' })
        .eq('user_id', user_id)
        .eq('id', c.id)
        .select('id')
        .single()
      break
    case 'save': {
      const source = videoSource(c.link, c.stamp)
      const imported = c.origin === 'import'
      if (imported && !c.note.trim()) return 'Upload a forecast file or paste its text.'
      if (!imported && c.note.length > 4000) return 'Keep private notes under 4,000 characters.'
      if (!source && (!imported || c.stamp.trim() || (c.link.trim() && !externalSource(c.link))))
        return 'Use a YouTube video and valid time, or import text with an optional HTTPS link without a timestamp.'
      const range = coverage(c.day, c.cadence)
      if (!range || (c.revisit && !coverage(c.revisit, 'Week')))
        return 'Check the forecast and revisit dates.'
      const channel = channelKey(c.channel)
      if (c.channel && !channel) return 'Choose a valid channel.'
      const row = {
        user_id,
        video: source?.video ?? null,
        seconds: source?.seconds ?? 0,
        origin: c.origin ?? 'note',
        source_url: source ? null : externalSource(c.link),
        ...range,
        channel,
        title: c.title,
        astrologer: c.astrologer,
        cadence: c.cadence,
        revisit: c.revisit || null,
        note: c.note,
      }
      result = c.id
        ? await own().update(row).eq('id', c.id).eq('user_id', user_id).select('id').single()
        : await own().insert(row)
    }
  }
  if (result.error)
    return result.error.code === '23505'
      ? 'Already saved. Find it in your library.'
      : 'Could not save this change. Please try again.'
  for (const path of [
    '/today',
    '/forecasts',
    '/forecasts/compare',
    '/insights',
    '/insights/connections',
    '/insights/map',
    '/journal/patterns',
    '/insights/mind-map',
  ])
    revalidatePath(path)
  return null
}

// Resolve only a followed channel, on explicit request. Never send forecast text.
export async function channelPortrait(raw: string): Promise<string | null> {
  const key = process.env.YOUTUBE_DATA_API_KEY
  if (!key || typeof raw !== 'string' || !raw || channelKey(raw) !== raw) return null
  const { userId } = await auth()
  if (!userId || (await requireActivePlannerAccess(userId))) return null
  const db = await createServerSupabase()
  const { data } = await db.from('forecast_channels').select('channel').eq('channel', raw).maybeSingle()
  if (!data) return null
  try {
    const params = new URLSearchParams({ part: 'snippet', [raw.startsWith('@') ? 'forHandle' : 'id']: raw })
    const res = await fetch('https://www.googleapis.com/youtube/v3/channels?' + params, {
      headers: { 'X-Goog-Api-Key': key },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(7000),
    })
    if (!res.ok) return null
    const image = (await res.json()).items?.[0]?.snippet?.thumbnails?.default?.url
    if (typeof image !== 'string') return null
    const url = new URL(image)
    return url.protocol === 'https:' &&
      /(^|\.)(yt3\.ggpht\.com|yt3\.googleusercontent\.com|ytimg\.com)$/.test(url.hostname)
      ? url.href
      : null
  } catch {
    return null
  }
}

// Only resolve a member's own follows. Never request transcripts or send notes to YouTube.
export async function recentUploads(idValue: string): Promise<{ items: Upload[]; error?: string }> {
  const fallback = { items: [], error: 'Open the channel on YouTube and paste a video link to save it.' }
  const key = process.env.YOUTUBE_DATA_API_KEY
  const { userId } = await auth()
  if (!key || !userId || !id.safeParse(idValue).success || (await requireActivePlannerAccess(userId)))
    return fallback
  const db = await createServerSupabase()
  const { data } = await db.from('forecast_channels').select('channel').eq('id', idValue).single()
  if (!data) return fallback
  const request = async (endpoint: string, params: Record<string, string>) => {
    const res = await fetch(
      'https://www.googleapis.com/youtube/v3/' + endpoint + '?' + new URLSearchParams(params),
      { headers: { 'X-Goog-Api-Key': key }, next: { revalidate: 3600 }, signal: AbortSignal.timeout(7000) },
    )
    if (!res.ok) throw new Error('YouTube unavailable')
    return (await res.json()).items
  }
  try {
    const [channel] = await request('channels', {
      part: 'contentDetails',
      [data.channel.startsWith('@') ? 'forHandle' : 'id']: data.channel,
    })
    const list = await request('playlistItems', {
      part: 'snippet',
      playlistId: channel.contentDetails.relatedPlaylists.uploads,
      maxResults: '10',
    })
    const items: Upload[] = list.flatMap(
      ({ snippet: s }: { snippet: { resourceId: { videoId: string }; title: string } }) =>
        /^[\w-]{11}$/.test(s.resourceId.videoId) ? [{ video: s.resourceId.videoId, title: s.title }] : [],
    )
    return { items }
  } catch {
    return fallback
  }
}
