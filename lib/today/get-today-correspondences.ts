import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import { pickCorrespondences, type Pick, type PickCandidate, type PickContext } from '@/lib/almanac/pick-correspondences'
import { TIMING_INTENTIONS } from '@/lib/timing/intentions'
import type { CorrespondenceBucket, FeedCaution } from '@/types/correspondence-feed'

/**
 * Colour, stone and herb of the day for Today, chosen by the picker from the
 * synced Prismarium feed (`correspondence_feed`).
 *
 * Optional by design: if the table is missing (migration not applied), empty
 * (first sync not run) or the query fails, this returns [] and Today hides the
 * strip. Plan: docs/planning/sky-timing-almanac-plan.md (Phase 2).
 */

export interface OfTheDayItem {
  bucket: CorrespondenceBucket
  id: string
  name: string
  teaser: string
  cautions: FeedCaution[]
  /** Prismarium entry with attribution, opened in a new tab. */
  href: string
  why: string[]
}

const CANDIDATE_LIMIT = 400

function withAttribution(url: string, surface: string): string {
  try {
    const u = new URL(url)
    u.searchParams.set('utm_source', 'kairos')
    u.searchParams.set('utm_medium', surface)
    u.searchParams.set('utm_campaign', 'of-the-day')
    return u.toString()
  } catch {
    return url
  }
}

const pgArray = (values: string[]) => `{${values.map((v) => `"${v.replace(/"/g, '')}"`).join(',')}}`

export async function getTodayCorrespondences(
  ctx: Omit<PickContext, 'buckets' | 'task'>,
): Promise<OfTheDayItem[]> {
  try {
    const favouredSlugs = [
      ...new Set(
        (ctx.favouredIntentions ?? []).flatMap((id) => TIMING_INTENTIONS.find((i) => i.id === id)?.prismariumIntentions ?? []),
      ),
    ]
    const filters = [`planets.cs.${pgArray([ctx.dayRuler])}`, `signs.cs.${pgArray([ctx.moonSign])}`]
    if (favouredSlugs.length) filters.push(`intentions.ov.${pgArray(favouredSlugs)}`)

    const admin = createAdminSupabase()
    const { data, error } = await admin
      .from('correspondence_feed')
      .select('id, name, bucket, teaser, cautions, planets, signs, intentions, entry_url')
      .in('bucket', ['colour', 'stone', 'herb'])
      .or(filters.join(','))
      .limit(CANDIDATE_LIMIT)
    if (error) {
      console.warn('[today] of-the-day unavailable:', error.message)
      return []
    }

    const candidates: PickCandidate[] = (data ?? []).map((r) => ({
      id: r.id as string,
      name: r.name as string,
      bucket: r.bucket as CorrespondenceBucket,
      teaser: (r.teaser as string) ?? '',
      cautions: Array.isArray(r.cautions) ? (r.cautions as FeedCaution[]) : [],
      planets: (r.planets as string[]) ?? [],
      signs: (r.signs as string[]) ?? [],
      intentions: (r.intentions as string[]) ?? [],
      entryUrl: r.entry_url as string,
    }))

    return pickCorrespondences(candidates, ctx).map((p: Pick) => ({
      bucket: p.bucket,
      id: p.item.id,
      name: p.item.name,
      teaser: p.item.teaser,
      cautions: p.item.cautions,
      href: withAttribution(p.item.entryUrl, 'today'),
      why: p.why,
    }))
  } catch (error) {
    console.warn('[today] of-the-day unavailable:', error)
    return []
  }
}
