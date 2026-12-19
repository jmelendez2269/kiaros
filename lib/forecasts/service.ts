/**
 * Followed forecasts: YouTube forecast videos a member saves privately to
 * their planner, with moments that point back to the video at the second a
 * sky event is discussed.
 *
 * Privacy and credit:
 * - Every row belongs to one member and is only ever read back for them.
 * - We keep the video's public details (title, channel) to credit and link
 *   the astrologer. We never store a transcript: one pasted for a reading is
 *   read once and dropped.
 * - A reading follows the astrologer's own topics: each moment carries a
 *   short title in their framing and a one-or-two-sentence gist of their
 *   take, credited to them in the app beside the link back to the video.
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
import { resolveReading, ZODIAC } from './reading'
import { chartNoteFor, skyEventsForYear, type ForecastSkyEvent } from './sky-events'
import { groupTranscript, parseTranscript, parseYouTubeVideoId, watchUrl, yearFromTitle } from './youtube'

// Summarising someone else's take fairly needs more care than matching timestamps.
export const FORECAST_READING_MODEL_ID = 'claude-sonnet-4-6'

/** Enough for a long yearly forecast; anything past it is left unread. */
const MAX_TRANSCRIPT_CHARS = 150_000
const MAX_NOTES_CHARS = 4_000
const MAX_TITLE_CHARS = 120

export type ServiceResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; status: number }

const ok = <T>(data: T): ServiceResult<T> => ({ success: true, data })
const fail = <T>(error: string, status = 400): ServiceResult<T> => ({ success: false, error, status })

export interface FollowedForecast {
  id: string
  video_id: string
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
}

export interface ForecastMoment {
  id: string
  forecast_id: string
  start_seconds: number
  cycle_id: string | null
  month: number | null
  title: string
  /** The astrologer's take, from a reading; null for moments the member marked. */
  take: string | null
  period_start: string
  period_end: string
  source: 'reading' | 'member'
}

const FORECAST_COLUMNS =
  'id, video_id, title, channel_name, channel_url, thumbnail_url, plan_year, for_sign, notes, read_at, show_on_calendar, created_at'
const MOMENT_COLUMNS = 'id, forecast_id, start_seconds, cycle_id, month, title, take, period_start, period_end, source'

/** Turns a DB error into a message for the member; logs the detail. */
function dbFailure<T>(where: string, error: { code?: string; message: string }): ServiceResult<T> {
  console.error(`[forecasts] ${where} failed`, { code: error.code, message: error.message })
  // A malformed id in the URL.
  if (error.code === '22P02') return fail('Forecast not found.', 404)
  if (error.code === '42P01' || error.code === 'PGRST205') {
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

/** The year a forecast is for: the one in its title when it is near now, else the planner year. */
function defaultPlanYear(title: string): number {
  const plannerYear = getPlannerYearWithOverride()
  const named = yearFromTitle(title)
  return named && Math.abs(named - plannerYear) <= 1 ? named : plannerYear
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
      .order('start_seconds', { ascending: true }),
  ])
  if (forecastRes.error) return dbFailure('get', forecastRes.error)
  if (!forecastRes.data) return fail('Forecast not found.', 404)
  if (momentsRes.error) return dbFailure('get moments', momentsRes.error)
  return ok({ forecast: forecastRes.data as FollowedForecast, moments: (momentsRes.data ?? []) as ForecastMoment[] })
}

export interface MomentInRange extends ForecastMoment {
  forecast: Pick<FollowedForecast, 'id' | 'title' | 'channel_name' | 'video_id' | 'plan_year'>
}

const JOINED_FORECAST = 'followed_forecasts!inner(id, title, channel_name, video_id, plan_year)'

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

export async function followForecast(profileId: string, link: string): Promise<ServiceResult<FollowedForecast>> {
  const videoId = parseYouTubeVideoId(link)
  if (!videoId) return fail("That doesn't look like a YouTube video link.")

  const admin = createAdminSupabase()
  const existing = await admin
    .from('followed_forecasts')
    .select(FORECAST_COLUMNS)
    .eq('user_id', profileId)
    .eq('video_id', videoId)
    .maybeSingle()
  if (existing.error) return dbFailure('find existing', existing.error)
  if (existing.data) return ok(existing.data as FollowedForecast)

  const details = await fetchVideoDetails(videoId)
  if (!details.success) return details

  const { data, error } = await admin
    .from('followed_forecasts')
    .insert({
      user_id: profileId,
      video_id: videoId,
      title: details.data.title,
      channel_name: details.data.channelName,
      channel_url: details.data.channelUrl,
      thumbnail_url: details.data.thumbnailUrl,
      plan_year: defaultPlanYear(details.data.title),
    })
    .select(FORECAST_COLUMNS)
    .single()
  if (error) return dbFailure('insert', error)
  return ok(data as FollowedForecast)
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
    }),
  ),
})

/**
 * Reads a transcript the member pasted and replaces the forecast's read
 * moments (their own moments stay). The transcript itself is not stored.
 */
export async function readForecastTranscript(
  profileId: string,
  forecastId: string,
  transcript: unknown,
): Promise<ServiceResult<{ moments: ForecastMoment[]; forSign: string | null; unreadTail: boolean }>> {
  if (typeof transcript !== 'string' || !transcript.trim()) return fail('Paste the transcript first.')

  const lines = parseTranscript(transcript)
  if (lines.length < 3) {
    return fail(
      "We couldn't find timestamps in that text. On YouTube, open the video's description, choose \"Show transcript\", and copy it with the times.",
    )
  }

  const found = await getForecast(profileId, forecastId)
  if (!found.success) return found
  const { forecast } = found.data

  // Keep whole passages up to the size limit.
  const passages = []
  let size = 0
  let unreadTail = false
  for (const passage of groupTranscript(lines)) {
    size += passage.text.length + 10
    if (size > MAX_TRANSCRIPT_CHARS) {
      unreadTail = true
      break
    }
    passages.push(passage)
  }

  const { events } = await skyForForecast(profileId, forecast.plan_year)

  let raw: z.infer<typeof ReadingSchema>
  try {
    const { object, usage } = await generateObject({
      model: anthropic(FORECAST_READING_MODEL_ID),
      schema: ReadingSchema,
      system: FORECAST_READING_SYSTEM_PROMPT,
      prompt: assembleForecastReadingPrompt({
        title: forecast.title,
        channelName: forecast.channel_name,
        planYear: forecast.plan_year,
        events,
        passages,
      }),
      maxOutputTokens: 8_000,
      temperature: 0.2,
      maxRetries: 2,
      abortSignal: AbortSignal.timeout(100_000),
    })
    console.log('[forecasts] reading done', { forecastId, usage })
    raw = object
  } catch (err) {
    console.error('[forecasts] reading failed', {
      forecastId,
      message: NoObjectGeneratedError.isInstance(err) ? 'no object' : err instanceof Error ? err.message : String(err),
    })
    return fail("We couldn't read this forecast just now. Please try again in a moment.", 502)
  }

  const reading = resolveReading(raw, events, lines, forecast.plan_year)

  const admin = createAdminSupabase()
  const cleared = await admin
    .from('forecast_moments')
    .delete()
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
    .eq('source', 'reading')
  if (cleared.error) return dbFailure('clear reading', cleared.error)

  let saved: ForecastMoment[] = []
  if (reading.moments.length > 0) {
    const { data, error } = await admin
      .from('forecast_moments')
      .insert(
        reading.moments.map((m) => ({
          forecast_id: forecastId,
          user_id: profileId,
          start_seconds: m.startSeconds,
          cycle_id: m.cycleId,
          title: m.title,
          take: m.take,
          period_start: m.periodStart,
          period_end: m.periodEnd,
          source: 'reading',
        })),
      )
      .select(MOMENT_COLUMNS)
    if (error) return dbFailure('save reading', error)
    saved = (data ?? []) as ForecastMoment[]
  }

  const stamped = await admin
    .from('followed_forecasts')
    .update({ for_sign: reading.forSign, read_at: new Date().toISOString() })
    .eq('user_id', profileId)
    .eq('id', forecastId)
  if (stamped.error) return dbFailure('stamp reading', stamped.error)

  return ok({ moments: saved, forSign: reading.forSign, unreadTail })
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
    console.log('[forecasts] comparison done', { cycleId, usage })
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
