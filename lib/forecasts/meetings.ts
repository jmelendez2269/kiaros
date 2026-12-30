/**
 * Where the astrologers a member follows meet: sky events that two or more
 * of their forecasts talk about, with each astrologer's take side by side.
 * Pure. Run tests: npx tsx --test lib/forecasts/__tests__/compare.test.ts
 */

import { createHash } from 'node:crypto'

export interface ComparableMoment {
  cycle_id: string | null
  title: string
  take: string | null
  start_seconds: number
  forecast: { id: string; channel_name: string; video_id: string | null }
}

export interface AstrologerTake {
  forecastId: string
  channelName: string
  videoId: string | null
  startSeconds: number
  title: string
  take: string
}

export interface SkyEventMeeting {
  cycleId: string
  takes: AstrologerTake[]
  /** Changes whenever any of the takes do, so a stored comparison can be checked. */
  inputsHash: string
}

/**
 * Sky events with takes from at least two different forecasts. Each
 * forecast contributes its first take on the event, in the order the
 * astrologers were followed (the order of `moments`).
 */
export function skyEventMeetings(moments: ComparableMoment[]): SkyEventMeeting[] {
  const byEvent = new Map<string, AstrologerTake[]>()
  for (const m of moments) {
    if (!m.cycle_id || !m.take) continue
    const takes = byEvent.get(m.cycle_id) ?? []
    if (takes.some((t) => t.forecastId === m.forecast.id)) continue
    takes.push({
      forecastId: m.forecast.id,
      channelName: m.forecast.channel_name,
      videoId: m.forecast.video_id,
      startSeconds: m.start_seconds,
      title: m.title,
      take: m.take,
    })
    byEvent.set(m.cycle_id, takes)
  }

  const meetings: SkyEventMeeting[] = []
  for (const [cycleId, takes] of byEvent) {
    if (takes.length < 2) continue
    meetings.push({ cycleId, takes, inputsHash: hashTakes(cycleId, takes) })
  }
  return meetings
}

export function hashTakes(cycleId: string, takes: AstrologerTake[]): string {
  const stable = [...takes]
    .map((t) => [t.forecastId, t.title, t.take])
    .sort((a, b) => a[0]!.localeCompare(b[0]!))
  return createHash('sha256').update(JSON.stringify([cycleId, stable])).digest('hex').slice(0, 32)
}
