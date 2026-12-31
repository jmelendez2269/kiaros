'use server'

import { auth } from '@clerk/nextjs/server'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { z } from 'zod'
import { isCalendarFeedEnabled } from '@/lib/calendar-feed/flag'
import { feedUrls } from '@/lib/calendar-feed/model'
import {
  createFeed,
  disableFeed,
  feedContext,
  replaceFeed,
  updateFeedLayers,
} from '@/lib/calendar-feed/service'
import { clerkHasCalendarFeedPlan } from '@/lib/calendar-feed/planner-access'

type Outcome = { error?: string; url?: string; webcal?: string; google?: string }

const layersSchema = z.object({
  include_personal_transits: z.boolean(),
  include_moons: z.boolean(),
  include_eclipses_stations: z.boolean(),
  include_rest_weeks: z.boolean(),
  include_planner_items: z.boolean(),
  include_reminders: z.boolean(),
})

async function originFromHeaders(): Promise<string> {
  const h = await headers()
  const env = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '')
  if (env) return env
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const proto = h.get('x-forwarded-proto') ?? 'https'
  return host ? `${proto}://${host}` : 'http://localhost:3699'
}

async function gate(writing: boolean): Promise<{ error: string } | { userId: string }> {
  if (!isCalendarFeedEnabled()) return { error: 'Calendar feeds are unavailable right now.' }
  const { userId } = await auth()
  if (!userId) return { error: 'Please sign in again.' }
  if (writing && !(await clerkHasCalendarFeedPlan(userId))) {
    return { error: 'A calendar link comes with an active plan.' }
  }
  return { userId }
}

function withUrls(token: string, origin: string): Outcome {
  const urls = feedUrls(origin, token)
  return { url: urls.https, webcal: urls.webcal, google: urls.google }
}

export async function createFeedAction(): Promise<Outcome> {
  const gated = await gate(true)
  if ('error' in gated) return gated
  const c = await feedContext()
  if (!c) return { error: 'Could not open your profile.' }
  const result = await createFeed(c)
  if (!result.success) return { error: result.error }
  revalidatePath('/year/subscribe')
  revalidatePath('/year')
  return withUrls(result.data.token, await originFromHeaders())
}

export async function replaceFeedAction(): Promise<Outcome> {
  const gated = await gate(true)
  if ('error' in gated) return gated
  const c = await feedContext()
  if (!c) return { error: 'Could not open your profile.' }
  const result = await replaceFeed(c)
  if (!result.success) return { error: result.error }
  revalidatePath('/year/subscribe')
  return withUrls(result.data.token, await originFromHeaders())
}

export async function disableFeedAction(): Promise<Outcome> {
  const gated = await gate(false)
  if ('error' in gated) return gated
  const c = await feedContext()
  if (!c) return { error: 'Could not open your profile.' }
  const result = await disableFeed(c)
  if (!result.success) return { error: result.error }
  revalidatePath('/year/subscribe')
  revalidatePath('/year')
  return {}
}

export async function updateFeedLayersAction(input: z.input<typeof layersSchema>): Promise<Outcome> {
  const parsed = layersSchema.safeParse(input)
  if (!parsed.success) return { error: 'Those layer choices could not be saved.' }
  const gated = await gate(false)
  if ('error' in gated) return gated
  const c = await feedContext()
  if (!c) return { error: 'Could not open your profile.' }
  const result = await updateFeedLayers(c, parsed.data)
  if (!result.success) return { error: result.error }
  revalidatePath('/year/subscribe')
  return {}
}
