import { isForecastsEnabled } from '@/lib/feature-flags'
import { momentWhen } from './present'
import { getTopic, momentsInRange, type MomentInRange } from './service'
import { skyEventTitle } from './sky-event-title'
import { momentsForDay } from './today'
import { themeOf, topicHref, type TopicBrief } from './topics'

export const briefOf = (m: MomentInRange): TopicBrief => ({
  id: m.id, forecast_id: m.forecast_id, title: m.title, take: m.take, astrologer: m.forecast.channel_name,
  period_start: m.period_start, period_end: m.period_end, cycle_id: m.cycle_id, theme: themeOf(m),
  href: topicHref(m.forecast_id, m.id, m.timed ? m.start_seconds : 0), when: momentWhen(m.period_start, m.period_end),
  skyEvent: skyEventTitle(m.cycle_id),
  forSign: m.for_sign ?? m.forecast.for_sign,
})

/** Topics from the forecasts a member shows on their calendar. Optional everywhere, so never throws. */
export async function loadTopics(profileId: string | null, from: string, to: string, limit = 300): Promise<TopicBrief[]> {
  if (!profileId || !isForecastsEnabled()) return []
  try {
    return (await momentsInRange(profileId, from, to, limit)).map(briefOf)
  } catch (error) {
    console.error('[forecasts] topics unavailable', error instanceof Error ? error.message : '')
    return []
  }
}

/** Topic titles covering each date, for a week or month grid. */
export async function forecastTitlesByDate(profileId: string | null, dates: string[]): Promise<Map<string, string[]>> {
  const titles = new Map<string, string[]>()
  if (!dates.length) return titles
  const topics = await loadTopics(profileId, dates[0]!, dates[dates.length - 1]!, 200)
  for (const date of dates) {
    const dayTitles = momentsForDay(topics, date).map((topic) => topic.title)
    if (dayTitles.length) titles.set(date, dayTitles)
  }
  return titles
}

export async function loadTopic(profileId: string, id: string): Promise<TopicBrief | null> {
  if (!isForecastsEnabled()) return null
  const topic = await getTopic(profileId, id)
  return topic && briefOf(topic)
}
