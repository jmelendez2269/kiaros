/**
 * Followed forecasts: YouTube forecast videos a member saves privately to
 * their planner, with moments that point back to the video at the second a
 * sky event is discussed.
 *
 * Privacy and credit:
 * - Every row belongs to one member and is only ever read back for them.
 * - We keep the video's public details (title, channel) to credit and link
 *   the creator. The transcript or forecast text the member adds is kept
 *   privately and shown with that name. Uploaded files are kept the same way.
 * - A reading follows the creator's own topics: each moment carries a short
 *   title in their framing and a short passage in their own words, credited
 *   to them beside the link back to the video or the file.
 *   Dates and the member's chart line come from our own sky tables.
 */

import 'server-only'
import { generateObject, generateText, NoObjectGeneratedError } from 'ai'
import { anthropic } from '@ai-sdk/anthropic'
import { z } from 'zod'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { collectiveCycles, loadNatalChart, personalCyclesBetween } from '@/lib/sky-cycles/load'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import {
  FORECAST_READING_SYSTEM_PROMPT,
  assembleForecastReadingPrompt,
} from '@/lib/ai/forecast-reading-system-prompt'
import {
  FORECAST_COMPARISON_SYSTEM_PROMPT,
  assembleForecastComparisonPrompt,
} from '@/lib/ai/forecast-comparison-system-prompt'
import { skyEventMeetings } from './meetings'
import type { NatalChart } from '@/types/blueprint'
import { getMonthlyUsage, recordUsage, FORECAST_MONTHLY_COMPARISON_LIMIT, FORECAST_MONTHLY_READING_LIMIT } from '@/lib/ai/usage'
import { categories } from '@/lib/insights/pattern-explorer'
import { resolveReading, ZODIAC, type RawReading } from './reading'
import { channelKey, coverage, periods, type Period } from './model'
import { guessSpan, spanFor, withoutKept, type Span } from './topics'
import { prepareTranscript, splitSections } from './transcript'
import { chartNoteFor, skyEventsForYear, type ForecastSkyEvent } from './sky-events'
import { parseYouTubeVideoId, watchUrl } from './youtube'

// Summarising someone else's take fairly needs more care than matching timestamps.
export const FORECAST_READING_MODEL_ID = 'claude-sonnet-4-6'

const MAX_NOTES_CHARS = 4_000
const MAX_TITLE_CHARS = 120

export type ServiceResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; status: number }

const ok = <T>(data: T): ServiceResult<T> => ({ success: true, data })
const fail = <T>(error: string, status = 400): ServiceResult<T> => ({ success: false, error, status })

export interface FollowedForecast {
  id: string
  /** Null for an imported forecast with no video. */
  video_id: string | null
  title: string
  channel_name: string
  channel_url: string | null
  thumbnail_url: string | null
  plan_year: number
  for_sign: string | null
  notes: string | null
  read_at: string | null
  /** False when the member has hidden this forecast from their calendar and Today. */
  show_on_calendar: boolean
  created_at: string
  /** The matching entry in the forecast library. */
  library_id: string | null
  cadence: Period
  starts: string | null
  ends: string | null
  /** The transcript or forecast text the member added. Null when none was saved. */
  source_text: string | null
}

export interface ForecastMoment {
  id: string
  forecast_id: string
  start_seconds: number
  cycle_id: string | null
  month: number | null
  title: string
  /** A short passage in the creator's own words, from a reading; null for moments the member marked. */
  take: string | null
  period_start: string
  period_end: string
  source: 'reading' | 'member'
  theme: string | null
  /** False when the text had no timestamps. */
  timed: boolean
  for_sign: string | null
}

const FORECAST_COLUMNS =
  'id, video_id, title, channel_name, channel_url, thumbnail_url, plan_year, for_sign, notes, read_at, show_on_calendar, created_at, library_id, cadence, starts, ends, source_text'
const MOMENT_COLUMNS = 'id, forecast_id, start_seconds, cycle_id, month, title, take, period_start, period_end, source, theme, timed, for_sign'

/** Turns a DB error into a message for the member; logs the detail. */
function dbFailure<T>(where: string, error: { code?: string; message: string }): ServiceResult<T> {
  console.error(`[forecasts] ${where} failed`, { code: error.code, message: error.message })
  // A malformed id in the URL.
  if (error.code === '22P02') return fail('Forecast not found.', 404)
  if (['42P01', 'PGRST205', '42703', 'PGRST204'].includes(error.code ?? '')) {
    return fail('Forecasts are not set up yet. Please try again later.', 503)
  }
  return fail('Something went wrong saving your forecast. Please try again.', 500)
}

// ─── YouTube public details ───────────────────────────────────────────────

interface VideoDetails {
  title: string
  channelName: string
  channelUrl: string | null
  thumbnailUrl: string | null
}

/** The video's public title and channel, from YouTube's oEmbed endpoint (no key needed). */
async function fetchVideoDetails(videoId: string): Promise<ServiceResult<VideoDetails>> {
  const endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(videoId))}`
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(8_000), cache: 'no-store' })
    if (res.status === 401 || res.status === 403) {
      return fail("This video can't be shown outside YouTube, so it can't be followed here.")
    }
    if (!res.ok) return fail("We couldn't find that video. Check the link and try again.")
    const body = (await res.json()) as Record<string, unknown>
    const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
    const title = text(body.title)
    const channelName = text(body.author_name)
    if (!title || !channelName) return fail("We couldn't read that video's details. Please try again.")
    const channelUrl = text(body.author_url)
    const thumbnailUrl = text(body.thumbnail_url)
    return ok({
      title: title.slice(0, 300),
      channelName: channelName.slice(0, 200),
      channelUrl: channelUrl?.startsWith('https://www.youtube.com/') ? channelUrl : null,
      thumbnailUrl: thumbnailUrl?.startsWith('https://i.ytimg.com/') ? thumbnailUrl : null,
    })
  } catch (err) {
    console.error('[forecasts] oEmbed lookup failed', { videoId, message: err instanceof Error ? err.message : String(err) })
    return fail("We couldn't reach YouTube just now. Please try again in a moment.", 502)
  }
}

const today = () => new Date().toISOString().slice(0, 10)

/** Title, astrologer and a guessed span for a pasted link, before anything is saved. */
export async function lookupVideo(link: string): Promise<ServiceResult<VideoDetails & { span: Span }>> {
  const videoId = parseYouTubeVideoId(link)
  if (!videoId) return fail("That doesn't look like a YouTube video link.")
  const details = await fetchVideoDetails(videoId)
  if (!details.success) return details
  return ok({ ...details.data, span: guessSpan(details.data.title, today(), getPlannerYearWithOverride()) })
}

function chosenSpan(cadence: unknown, day: unknown): Span | null {
  const c = periods.find((p) => p === cadence)
  if (!c || typeof day !== 'string') return null
  const span = spanFor(c, day)
  return span && Math.abs(Number(span.starts.slice(0, 4)) - getPlannerYearWithOverride()) <= 2 ? span : null
}

const spanOf = (f: Pick<FollowedForecast, 'cadence' | 'starts' | 'ends' | 'plan_year'>): Span =>
  f.starts && f.ends ? { cadence: f.cadence, starts: f.starts, ends: f.ends } : { cadence: 'Year', ...coverage(`${f.plan_year}-01-01`, 'Year')! }

/**
 * Gives a followed forecast its entry in the library, reusing one the member
 * already saved for the same video. Returns the library id, or null on failure.
 */
export async function linkToLibrary(profileId: string, f: FollowedForecast): Promise<string | null> {
  const admin = createAdminSupabase()
  const source = f.source_text?.trim().slice(0, 120_000) ?? ''
  if (f.library_id) {
    if (!f.video_id && source) {
      const updated = await admin.from('forecasts').update({ note: source, origin: 'import' }).eq('user_id', profileId).eq('id', f.library_id)
      if (updated.error) dbFailure('update library text', updated.error)
    }
    return f.library_id
  }
  // A file forecast joins the library once its words are kept. The library needs that text when there is no video.
  if (!f.video_id && !source) return null
  const span = spanOf(f)
  const [saved, linked] = await Promise.all([
    f.video_id
      ? admin.from('forecasts').select('id,starts,cadence,seconds').eq('user_id', profileId).eq('video', f.video_id).order('seconds')
      : Promise.resolve({ data: [] as { id: string; starts: string; cadence: string; seconds: number }[], error: null }),
    admin.from('followed_forecasts').select('library_id').eq('user_id', profileId).not('library_id', 'is', null),
  ])
  if (saved.error || linked.error) {
    dbFailure('find library entry', (saved.error ?? linked.error)!)
    return null
  }
  const taken = new Set((linked.data ?? []).map((r) => r.library_id))
  const free = (saved.data ?? []).filter((r) => !taken.has(r.id))
  let libraryId: string | undefined = (free.find((r) => r.starts === span.starts && r.cadence === span.cadence) ?? free[0])?.id
  if (!libraryId) {
    const { data, error } = await admin
      .from('forecasts')
      .insert({
        user_id: profileId,
        astrologer: f.channel_name.slice(0, 100),
        channel: f.channel_url ? channelKey(f.channel_url) : null,
        title: f.title.slice(0, 180),
        video: f.video_id,
        ...(f.video_id ? {} : { origin: 'import', note: source, seconds: 0 }),
        ...span,
      })
      .select('id')
      .single()
    if (error) {
      dbFailure('create library entry', error)
      return null
    }
    libraryId = data.id as string
  }
  const { error } = await admin.from('followed_forecasts').update({ library_id: libraryId }).eq('user_id', profileId).eq('id', f.id)
  if (error) {
    dbFailure('link library entry', error)
    return null
  }
  return libraryId
}

// ─── Reads ────────────────────────────────────────────────────────────────

export async function listForecasts(profileId: string): Promise<ServiceResult<FollowedForecast[]>> {
  const { data, error } = await createAdminSupabase()
    .from('followed_forecasts')
    .select(FORECAST_COLUMNS)
    .eq('user_id', profileId)
    .order('created_at', { ascending: false })
  if (error) return dbFailure('list', error)
  return ok((data ?? []) as FollowedForecast[])
}

export async function getForecast(
  profileId: string,
  forecastId: string,
): Promise<ServiceResult<{ forecast: FollowedForecast; moments: ForecastMoment[] }>> {
  const admin = createAdminSupabase()
  const [forecastRes, momentsRes] = await Promise.all([
    admin.from('followed_forecasts').select(FORECAST_COLUMNS).eq('user_id', profileId).eq('id', forecastId).maybeSingle(),
    admin
      .from('forecast_moments')
      .select(MOMENT_COLUMNS)
      .eq('user_id', profileId)
      .eq('forecast_id', forecastId)
      // In the order the video covers them.
      .order('start_seconds', { ascending: true })
      .order('period_start', { ascending: true }),
  ])
  if (forecastRes.error) return dbFailure('get', forecastRes.error)
  if (!forecastRes.data) return fail('Forecast not found.', 404)
  if (momentsRes.error) return dbFailure('get moments', momentsRes.error)
  return ok({ forecast: forecastRes.data as FollowedForecast, moments: (momentsRes.data ?? []) as ForecastMoment[] })
}

export interface MomentInRange extends ForecastMoment {
  forecast: Pick<FollowedForecast, 'id' | 'title' | 'channel_name' | 'video_id' | 'plan_year' | 'for_sign'>
}

const JOINED_FORECAST = 'followed_forecasts!inner(id, title, channel_name, video_id, plan_year, for_sign)'

function withForecast(rows: unknown[] | null): MomentInRange[] {
  return (rows ?? []).flatMap((row) => {
    const { followed_forecasts: joined, ...moment } = row as ForecastMoment & {
      followed_forecasts: MomentInRange['forecast'] | MomentInRange['forecast'][] | null
    }
    const forecast = Array.isArray(joined) ? joined[0] : joined
    return forecast ? [{ ...moment, forecast }] : []
  })
}

/**
 * Moments whose dates touch [from, to], from forecasts shown on the calendar,
 * for Today and the calendar views. Never throws.
 */
export async function momentsInRange(profileId: string, from: string, to: string, limit = 6): Promise<MomentInRange[]> {
  const { data, error } = await createAdminSupabase()
    .from('forecast_moments')
    .select(`${MOMENT_COLUMNS}, ${JOINED_FORECAST}`)
    .eq('user_id', profileId)
    .eq('followed_forecasts.show_on_calendar', true)
    .lte('period_start', to)
    .gte('period_end', from)
    .order('period_start', { ascending: true })
    .order('start_seconds', { ascending: true })
    .limit(limit)
  if (error) {
    console.error('[forecasts] moments in range failed', { code: error.code, message: error.message })
    return []
  }
  return withForecast(data)
}

export async function getTopic(profileId: string, id: string): Promise<MomentInRange | null> {
  const { data, error } = await createAdminSupabase()
    .from('forecast_moments')
    .select(`${MOMENT_COLUMNS}, ${JOINED_FORECAST}`)
    .eq('user_id', profileId)
    .eq('id', id)
  if (error) dbFailure('get topic', error)
  return withForecast(data)[0] ?? null
}

/** Every moment of the forecasts shown on the calendar for one year, for the year timeline and comparisons. */
export async function yearMoments(profileId: string, planYear: number): Promise<ServiceResult<MomentInRange[]>> {
  const { data, error } = await createAdminSupabase()
    .from('forecast_moments')
    .select(`${MOMENT_COLUMNS}, ${JOINED_FORECAST}`)
    .eq('user_id', profileId)
    .eq('followed_forecasts.show_on_calendar', true)
    .eq('followed_forecasts.plan_year', planYear)
    .order('period_start', { ascending: true })
    .order('start_seconds', { ascending: true })
  if (error) return dbFailure('year moments', error)
  return ok(withForecast(data))
}

/** The year's sky events for this member, and their chart for placing them. */
export async function skyForForecast(
  profileId: string,
  planYear: number,
): Promise<{ events: ForecastSkyEvent[]; chart: NatalChart | null }> {
  const chart = await loadNatalChart(profileId)
  const personal = chart ? personalCyclesBetween(chart, `${planYear}-01-01`, `${planYear}-12-31`) : []
  return { events: skyEventsForYear(collectiveCycles(), personal, planYear), chart }
}

// ─── Writes ───────────────────────────────────────────────────────────────

export async function followForecast(
  profileId: string,
  link: string,
  input: { title?: unknown; channelName?: unknown; cadence?: unknown; day?: unknown } = {},
): Promise<ServiceResult<FollowedForecast>> {
  const videoId = parseYouTubeVideoId(link)
  if (!videoId) return fail("That doesn't look like a YouTube video link.")
  const span = input.cadence === undefined ? null : chosenSpan(input.cadence, input.day)
  if (input.cadence !== undefined && !span) return fail('Choose dates close to this year.')
  const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

  const admin = createAdminSupabase()
  const existing = await admin
    .from('followed_forecasts')
    .select(FORECAST_COLUMNS)
    .eq('user_id', profileId)
    .eq('video_id', videoId)
    .maybeSingle()
  if (existing.error) return dbFailure('find existing', existing.error)
  if (existing.data) {
    const found = existing.data as FollowedForecast
    if (!span || found.read_at) return ok({ ...found, library_id: await linkToLibrary(profileId, found) })
    const { data, error } = await admin
      .from('followed_forecasts')
      .update({ ...span, plan_year: Number(span.starts.slice(0, 4)) })
      .eq('user_id', profileId)
      .eq('id', found.id)
      .select(FORECAST_COLUMNS)
      .single()
    if (error) return dbFailure('update span', error)
    const next = data as FollowedForecast
    return ok({ ...next, library_id: await linkToLibrary(profileId, next) })
  }

  const title = clean(input.title, 180)
  const channelName = clean(input.channelName, 100)
  const details = await fetchVideoDetails(videoId)
  // The member's own title and credit are enough when YouTube can't be reached.
  if (!details.success && !(title && channelName)) return details
  const video: VideoDetails = details.success
    ? { ...details.data, title: title || details.data.title, channelName: channelName || details.data.channelName }
    : { title, channelName, channelUrl: null, thumbnailUrl: null }
  const covers = span ?? guessSpan(video.title, today(), getPlannerYearWithOverride())

  const { data, error } = await admin
    .from('followed_forecasts')
    .insert({
      user_id: profileId,
      video_id: videoId,
      title: video.title,
      channel_name: video.channelName,
      channel_url: video.channelUrl,
      thumbnail_url: video.thumbnailUrl,
      plan_year: Number(covers.starts.slice(0, 4)),
      ...covers,
    })
    .select(FORECAST_COLUMNS)
    .single()
  if (error) return dbFailure('insert', error)
  const created = data as FollowedForecast
  return ok({ ...created, library_id: await linkToLibrary(profileId, created) })
}

/** Places a forecast the member imported into the library across their year. */
export async function placeLibraryImport(profileId: string, libraryId: string) {
  const admin = createAdminSupabase()
  const { data: entry, error } = await admin
    .from('forecasts')
    .select('id,title,astrologer,video,cadence,starts,ends,origin,note')
    .eq('user_id', profileId)
    .eq('id', libraryId)
    .maybeSingle()
  if (error) return dbFailure<never>('find import', error)
  if (!entry) return fail<never>('Forecast not found.', 404)
  // Only imported forecast text is read. Private notes never reach the model.
  if (entry.origin !== 'import') return fail<never>('Only imported forecast text can be placed across the year.')
  const planYear = Number(entry.starts.slice(0, 4))
  if (Math.abs(planYear - getPlannerYearWithOverride()) > 2) return fail<never>('This forecast is too far from this year to place.')

  const { data: rows, error: findError } = await admin
    .from('followed_forecasts')
    .select(FORECAST_COLUMNS)
    .eq('user_id', profileId)
    .or(entry.video ? `library_id.eq.${entry.id},video_id.eq.${entry.video}` : `library_id.eq.${entry.id}`)
  if (findError) return dbFailure<never>('find linked', findError)
  let forecast = ((rows ?? []) as FollowedForecast[]).find((r) => r.library_id === entry.id) ?? ((rows ?? [])[0] as FollowedForecast | undefined)
  if (!forecast) {
    const created = await admin
      .from('followed_forecasts')
      .insert({
        user_id: profileId, video_id: entry.video, title: entry.title, channel_name: entry.astrologer,
        plan_year: planYear, library_id: entry.id, cadence: entry.cadence, starts: entry.starts, ends: entry.ends,
      })
      .select(FORECAST_COLUMNS)
      .single()
    if (created.error) return dbFailure<never>('create from import', created.error)
    forecast = created.data as FollowedForecast
  } else await linkToLibrary(profileId, forecast)
  const read = await readForecastTranscript(profileId, forecast.id, entry.note)
  return read.success ? ok({ ...read.data, forecastId: forecast.id, planYear: forecast.plan_year }) : read
}

export async function updateForecast(
  profileId: string,
  forecastId: string,
  patch: { notes?: unknown; planYear?: unknown; showOnCalendar?: unknown },
): Promise<ServiceResult<FollowedForecast>> {
  const update: Record<string, unknown> = {}
  if (patch.showOnCalendar !== undefined) {
    if (typeof patch.showOnCalendar !== 'boolean') return fail('Choose whether to show it.')
    update.show_on_calendar = patch.showOnCalendar
  }
  if (patch.notes !== undefined) {
    if (patch.notes !== null && typeof patch.notes !== 'string') return fail('Notes must be text.')
    const notes = typeof patch.notes === 'string' ? patch.notes.trim().slice(0, MAX_NOTES_CHARS) : null
    update.notes = notes || null
  }
  if (patch.planYear !== undefined) {
    const year = Number(patch.planYear)
    const plannerYear = getPlannerYearWithOverride()
    if (!Number.isInteger(year) || Math.abs(year - plannerYear) > 2) return fail('Choose a year close to this one.')
    update.plan_year = year
    const current = await getForecast(profileId, forecastId)
    if (!current.success) return current
    if (year !== current.data.forecast.plan_year) Object.assign(update, spanFor('Year', `${year}-01-01`))
  }
  if (Object.keys(update).length === 0) return fail('Nothing to change.')

  const { data, error } = await createAdminSupabase()
    .from('followed_forecasts')
    .update(update)
    .eq('user_id', profileId)
    .eq('id', forecastId)
    .select(FORECAST_COLUMNS)
    .maybeSingle()
  if (error) return dbFailure('update', error)
  if (!data) return fail('Forecast not found.', 404)
  return ok(data as FollowedForecast)
}

export async function unfollowForecast(profileId: string, forecastId: string): Promise<ServiceResult<null>> {
  const { removeForecastFiles } = await import('./files')
  await removeForecastFiles(profileId, forecastId)
  const { error } = await createAdminSupabase()
    .from('followed_forecasts')
    .delete()
    .eq('user_id', profileId)
    .eq('id', forecastId)
  if (error) return dbFailure('delete', error)
  return ok(null)
}

export async function addMemberMoment(
  profileId: string,
  forecastId: string,
  input: { startSeconds?: unknown; title?: unknown; date?: unknown },
): Promise<ServiceResult<ForecastMoment>> {
  const startSeconds = Number(input.startSeconds)
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, MAX_TITLE_CHARS) : ''
  const date = typeof input.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : null
  if (!Number.isInteger(startSeconds) || startSeconds < 0 || startSeconds > 24 * 3600) {
    return fail('Add the time in the video, like 14:32.')
  }
  if (!title) return fail('Give the moment a short name.')
  if (!date) return fail('Choose the date this moment is about.')

  const found = await getForecast(profileId, forecastId)
  if (!found.success) return found

  const { data, error } = await createAdminSupabase()
    .from('forecast_moments')
    .insert({
      forecast_id: forecastId,
      user_id: profileId,
      start_seconds: startSeconds,
      title,
      period_start: date,
      period_end: date,
      source: 'member',
    })
    .select(MOMENT_COLUMNS)
    .single()
  if (error) return dbFailure('add moment', error)
  return ok(data as ForecastMoment)
}

export async function deleteMoment(profileId: string, forecastId: string, momentId: string): Promise<ServiceResult<null>> {
  const { error } = await createAdminSupabase()
    .from('forecast_moments')
    .delete()
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
    .eq('id', momentId)
  if (error) return dbFailure('delete moment', error)
  return ok(null)
}

// ─── Reading a transcript ─────────────────────────────────────────────────

const ReadingSchema = z.object({
  forSign: z.enum(ZODIAC).nullable(),
  moments: z.array(
    z.object({
      seconds: z.number().int(),
      title: z.string(),
      take: z.string().nullable(),
      eventId: z.string().nullable(),
      startDate: z.string().nullable().describe('YYYY-MM-DD'),
      endDate: z.string().nullable().describe('YYYY-MM-DD'),
      theme: z.enum(categories as [string, ...string[]]).nullable(),
      sign: z.enum(ZODIAC).nullable(),
    }),
  ),
})

/** Topics the member has reviewed or connected. Null when that can't be checked. */
async function topicsWithHistory(profileId: string, ids: string[]): Promise<Set<string> | null> {
  if (!ids.length) return new Set()
  const admin = createAdminSupabase()
  const keys = ids.map((id) => `take:${id}`)
  const [reviews, a, b] = await Promise.all([
    admin.from('forecast_passage_reviews').select('moment_id').eq('user_id', profileId).in('moment_id', ids),
    admin.from('personal_connections').select('a').eq('user_id', profileId).in('a', keys),
    admin.from('personal_connections').select('b').eq('user_id', profileId).in('b', keys),
  ])
  const error = reviews.error ?? a.error ?? b.error
  if (error) {
    dbFailure('check history', error)
    return null
  }
  return new Set([
    ...(reviews.data ?? []).map((r) => r.moment_id as string),
    ...(a.data ?? []).map((r) => (r.a as string).slice(5)),
    ...(b.data ?? []).map((r) => (r.b as string).slice(5)),
  ])
}

/**
 * Reads a transcript the member pasted and replaces the forecast's read
 * topics. Their own moments, and topics with reviews or links, stay.
 * The transcript is kept privately with the forecast, under the creator's name.
 */
export async function readForecastTranscript(
  profileId: string,
  forecastId: string,
  transcript: unknown,
): Promise<ServiceResult<{ moments: ForecastMoment[]; forSign: string | null; unreadTail: boolean }>> {
  if (typeof transcript !== 'string' || !transcript.trim()) return fail('Paste the transcript first.')
  const prepared = prepareTranscript(transcript)
  if (!prepared) return fail('That text is too short to read. Paste more of the transcript.')

  const found = await getForecast(profileId, forecastId)
  if (!found.success) return found
  const { forecast } = found.data

  const kept = await createAdminSupabase()
    .from('followed_forecasts')
    .update({ source_text: transcript.trim().slice(0, 120_000) })
    .eq('user_id', profileId)
    .eq('id', forecastId)
  if (kept.error) return dbFailure('keep forecast text', kept.error)

  const used = await getMonthlyUsage(profileId, 'forecast_reading')
  if (used.messageCount >= FORECAST_MONTHLY_READING_LIMIT)
    return fail(`You've used this month's ${FORECAST_MONTHLY_READING_LIMIT} forecast readings. You can still mark moments yourself.`, 429)

  const { sections, unreadTail } = splitSections(prepared.passages)
  const covers = spanOf(forecast)
  const span = covers.cadence === 'Year' ? null : covers
  const { events: yearEvents, chart } = await skyForForecast(profileId, forecast.plan_year)
  const events = span ? yearEvents.filter((e) => e.startDate <= span.ends && e.endDate >= span.starts) : yearEvents
  const memberSign = chart ? (!chart.birthTimeUnknown && chart.rising ? chart.rising : chart.sun.sign) : null

  let raw: RawReading
  try {
    const signal = AbortSignal.timeout(150_000)
    const parts = await Promise.all(
      sections.map((passages, index) =>
        generateObject({
          model: anthropic(FORECAST_READING_MODEL_ID),
          schema: ReadingSchema,
          system: FORECAST_READING_SYSTEM_PROMPT,
          prompt: assembleForecastReadingPrompt({
            title: forecast.title,
            channelName: forecast.channel_name,
            planYear: forecast.plan_year,
            events,
            passages,
            span,
            timed: prepared.timed,
            memberSign,
            section: { index, total: sections.length },
          }),
          maxOutputTokens: 8_000,
          temperature: 0.2,
          maxRetries: 2,
          abortSignal: signal,
        }),
      ),
    )
    await recordUsage({
      userId: profileId,
      feature: 'forecast_reading',
      model: FORECAST_READING_MODEL_ID,
      messages: 1,
      inputTokens: parts.reduce((n, p) => n + (p.usage.inputTokens ?? 0), 0),
      outputTokens: parts.reduce((n, p) => n + (p.usage.outputTokens ?? 0), 0),
    })
    raw = { forSign: parts.find((p) => p.object.forSign)?.object.forSign ?? null, moments: parts.flatMap((p) => p.object.moments) }
  } catch (err) {
    console.error('[forecasts] reading failed', {
      forecastId,
      message: NoObjectGeneratedError.isInstance(err) ? 'no object' : err instanceof Error ? err.message : String(err),
    })
    return fail("We couldn't read this forecast just now. Please try again in a moment.", 502)
  }

  const reading = resolveReading(raw, events, prepared.lines, forecast.plan_year, {
    span, timed: prepared.timed, memberSign, themes: true,
  })

  const admin = createAdminSupabase()
  const previous = found.data.moments.filter((m) => m.source === 'reading')
  const history = await topicsWithHistory(profileId, previous.map((m) => m.id))
  if (!history) return fail('Something went wrong saving your forecast. Please try again.', 500)
  const keptTopics = previous.filter((m) => history.has(m.id))
  const stale = previous.filter((m) => !history.has(m.id)).map((m) => m.id)
  const fresh = withoutKept(reading.moments, keptTopics)

  let saved: ForecastMoment[] = []
  if (fresh.length > 0) {
    const { data, error } = await admin
      .from('forecast_moments')
      .insert(
        fresh.map((m) => ({
          forecast_id: forecastId,
          user_id: profileId,
          start_seconds: m.startSeconds,
          cycle_id: m.cycleId,
          title: m.title,
          take: m.take,
          period_start: m.periodStart,
          period_end: m.periodEnd,
          source: 'reading',
          theme: m.theme ?? null,
          timed: prepared.timed && !!forecast.video_id,
          for_sign: m.forSign ?? null,
        })),
      )
      .select(MOMENT_COLUMNS)
    if (error) return dbFailure('save reading', error)
    saved = (data ?? []) as ForecastMoment[]
  }
  // Old topics go only after the new ones are safely stored.
  if (stale.length) {
    const cleared = await admin.from('forecast_moments').delete().eq('user_id', profileId).in('id', stale)
    if (cleared.error) return dbFailure('clear reading', cleared.error)
  }

  const stamped = await admin
    .from('followed_forecasts')
    .update({
      for_sign: reading.forSign,
      read_at: new Date().toISOString(),
      source_text: transcript.trim().slice(0, 120_000),
    })
    .eq('user_id', profileId)
    .eq('id', forecastId)
  if (stamped.error) return dbFailure('stamp reading', stamped.error)
  await linkToLibrary(profileId, { ...forecast, source_text: transcript.trim().slice(0, 120_000) })

  return ok({ moments: [...keptTopics, ...saved], forSign: reading.forSign, unreadTail })
}

/** Save a forecast that arrived as a file or pasted text, with no video. */
export async function saveFileForecast(
  profileId: string,
  input: { title?: unknown; channelName?: unknown; cadence?: unknown; day?: unknown },
): Promise<ServiceResult<FollowedForecast>> {
  const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
  const title = clean(input.title, 180)
  const channelName = clean(input.channelName, 100)
  if (!title || !channelName) return fail('Add a title and the name of the person who made it.')
  const span = chosenSpan(input.cadence ?? 'Year', input.day ?? `${getPlannerYearWithOverride()}-01-01`)
  if (!span) return fail('Choose dates close to this year.')

  const { data, error } = await createAdminSupabase()
    .from('followed_forecasts')
    .insert({
      user_id: profileId,
      video_id: null,
      title,
      channel_name: channelName,
      plan_year: Number(span.starts.slice(0, 4)),
      ...span,
    })
    .select(FORECAST_COLUMNS)
    .single()
  if (error) return dbFailure('insert file forecast', error)
  const created = data as FollowedForecast
  return ok({ ...created, library_id: await linkToLibrary(profileId, created) })
}

// ─── Comparing astrologers ────────────────────────────────────────────────

export interface ForecastComparison {
  cycleId: string
  inputsHash: string
  summary: string
}

/** Stored comparisons for a year, by sky event. Never throws. */
export async function loadComparisons(profileId: string, planYear: number): Promise<Map<string, ForecastComparison>> {
  const { data, error } = await createAdminSupabase()
    .from('forecast_comparisons')
    .select('cycle_id, inputs_hash, summary')
    .eq('user_id', profileId)
    .eq('plan_year', planYear)
  if (error) {
    console.error('[forecasts] load comparisons failed', { code: error.code, message: error.message })
    return new Map()
  }
  return new Map(
    (data ?? []).map((row) => [
      row.cycle_id as string,
      { cycleId: row.cycle_id as string, inputsHash: row.inputs_hash as string, summary: row.summary as string },
    ]),
  )
}

/**
 * Where the astrologers the member follows agree and differ on one sky
 * event, from their stored takes. Reuses the stored note while the takes
 * are unchanged; otherwise writes and stores a fresh one.
 */
export async function compareSkyEvent(
  profileId: string,
  planYear: unknown,
  cycleId: unknown,
): Promise<ServiceResult<ForecastComparison>> {
  const year = Number(planYear)
  if (!Number.isInteger(year) || typeof cycleId !== 'string' || !cycleId) return fail('Invalid request.')

  const moments = await yearMoments(profileId, year)
  if (!moments.success) return moments
  const meeting = skyEventMeetings(moments.data).find((m) => m.cycleId === cycleId)
  if (!meeting) return fail('Two forecasts you follow need to talk about this before it can be compared.', 404)

  const stored = (await loadComparisons(profileId, year)).get(cycleId)
  if (stored && stored.inputsHash === meeting.inputsHash) return ok(stored)

  const { events, chart } = await skyForForecast(profileId, year)
  const event = events.find((e) => e.id === cycleId)
  if (!event) return fail('That sky event is not in this year.', 404)

  if ((await getMonthlyUsage(profileId, 'forecast_comparison')).messageCount >= FORECAST_MONTHLY_COMPARISON_LIMIT)
    return fail("You've used this month's comparisons. The takes are still side by side here.", 429)

  let summary: string
  try {
    const { text, usage } = await generateText({
      model: anthropic(FORECAST_READING_MODEL_ID),
      system: FORECAST_COMPARISON_SYSTEM_PROMPT,
      prompt: assembleForecastComparisonPrompt({ event, takes: meeting.takes, chartNote: chartNoteFor(event, chart) }),
      maxOutputTokens: 400,
      temperature: 0.3,
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(45_000),
    })
    await recordUsage({ userId: profileId, feature: 'forecast_comparison', model: FORECAST_READING_MODEL_ID, messages: 1, inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 })
    summary = text.replace(/\s+/g, ' ').trim().slice(0, 1200)
  } catch (err) {
    console.error('[forecasts] comparison failed', { cycleId, message: err instanceof Error ? err.message : String(err) })
    return fail("We couldn't compare them just now. Please try again in a moment.", 502)
  }
  if (!summary) return fail("We couldn't compare them just now. Please try again in a moment.", 502)

  const { error } = await createAdminSupabase()
    .from('forecast_comparisons')
    .upsert(
      { user_id: profileId, plan_year: year, cycle_id: cycleId, inputs_hash: meeting.inputsHash, summary },
      { onConflict: 'user_id,plan_year,cycle_id' },
    )
  if (error) return dbFailure('save comparison', error)
  return ok({ cycleId, inputsHash: meeting.inputsHash, summary })
}
