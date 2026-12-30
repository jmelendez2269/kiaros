import { ForecastTabs } from '@/components/forecasts/ForecastTabs'
import { isForecastsEnabled } from '@/lib/feature-flags'
import { buildDeck } from '@/lib/forecasts/deck'
import { PanelButton } from '@/components/forecasts/ForecastDrawer'
import { FileUp } from 'lucide-react'
import { ForecastBoard } from '@/components/forecasts/ForecastBoard'
import { pretty } from '@/lib/insights/memories'
import { MemoryCard } from '@/components/shared/MemoryCard'
import { hub, kind } from '@/lib/connections/model'
import { memoryName } from '@/lib/forecasts/perspectives'
import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createServerSupabase } from '@/lib/supabase/server'
import { requireOracleAccess } from '@/lib/commerce/access'
import { loadItems, loadEdges } from '@/lib/connections/load'

import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { todayISO } from '@/lib/today/get-today-context'
import { ForecastPeriod } from '@/components/forecasts/ForecastPeriod'
import { CaptureMoment } from '@/components/connections/CaptureMoment'
import { nextReview } from '@/lib/forecasts/reviews'
import { monday, compareRange, compareHref, spans, compareDay } from '@/lib/forecasts/compare'
import { daySky, transitPrompt } from '@/lib/forecasts/day-sky'
import { patternTitle } from '@/lib/insights/pattern-sky'

import { DataUnavailable } from '@/components/shared/DataUnavailable'

export const metadata = { title: 'Forecast Intelligence — Kairos' }
const panel = 'grid min-w-0 content-start gap-3 rounded-3xl border border-border bg-stone-900 p-5'
const muted = 'text-sm leading-6 text-bone-muted'
const kicker = 'text-xs font-semibold uppercase tracking-widest text-leather-200'
const heading = 'font-display text-2xl'

export default async function Compare({
  searchParams,
}: {
  searchParams: Promise<{
    focus?: string
    open?: string
    rolling?: string
    day?: string
    span?: string
    pick?: string | string[]
  }>
}) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const db = await createServerSupabase()
  const [params, profile, library, items, edges, denied, preferences] = await Promise.all([
    searchParams,
    db
      .from('user_profiles')
      .select(
        'id,natal_chart,birth_date,birth_time,birth_time_unknown,birth_tz,birth_lat,birth_lng,house_system,planner_lat,planner_lng,planner_tz',
      )
      .eq('clerk_user_id', userId)
      .single(),
    db
      .from('forecasts')
      .select('id,title,astrologer,cadence,starts,ends,revisit,reviewed_on,outcome')
      .order('starts', { ascending: false }),
    loadItems().catch(() => null),
    loadEdges().catch(() => null),
    requireOracleAccess(userId),
    db
      .from('discovery_preferences')
      .select('discovery_id,choice,revisit,forecast_date,forecast_span,forecast_kind,forecast_picks')
      .not('forecast_date', 'is', null)
      .order('forecast_date', { ascending: false }),
  ])
  if (!profile.data || library.error || !items || !edges)
    return <DataUnavailable title="Your comparison couldn’t load." />
  const today = todayISO(resolvePlannerLocation(profile.data).timeZone)
  const valid = z.string().date().safeParse(params.day)
  const anchor =
    valid.success && valid.data >= '1900-01-01' && valid.data <= '2100-12-31' ? valid.data : today
  const span = z.enum(spans).safeParse(params.span).data ?? (valid.success ? 'Day' : 'Week')
  const rolling = span === 'Week' && params.rolling === '1'
  const day = span === 'Week' && !rolling ? monday(anchor) : anchor
  const { starts, ends } = compareRange(day, span)
  const range = span === 'Day' ? pretty(day) : pretty(starts) + ' – ' + pretty(ends)
  const result = await db
    .from('forecasts')
    .select(
      'id,title,astrologer,cadence,starts,ends,video,channel,seconds,note,origin,source_url,reflection,outcome,reviewed_on,forecast_reviews(id,reflection,outcome,reviewed_on,created_at)',
    )
    .lte('starts', ends)
    .gte('ends', starts)
    .order('astrologer')
  if (result.error) return <DataUnavailable title="Your forecasts couldn’t load." />
  const { cards, records, shared, available, picks } = compareDay(
    day,
    today,
    result.data.map((s) => ({ ...s, video: s.video ?? '' })),
    items.map((i) =>
      kind(i.key) === 'pattern' ? { ...i, label: patternTitle(i.detail ?? '', i.label) } : i,
    ),
    edges,
    !denied,
    span,
    params.pick,
  )
  const memories = records.map((item) => ({ ...item, label: memoryName(item, records, edges) }))
  const sky = daySky(profile.data, starts, ends)
  const allowed = new Set(records.map((i) => i.key))
  const skyDays = (sky?.daily ?? []).map((t) => {
    const key = [t.planet, t.aspect, t.natalPlanet].join(':')
    return {
      key,
      day: t.date,
      title: patternTitle('aspect', key),
      prompt: transitPrompt(t.natalPlanet, t.aspect),
    }
  })
  const signals: Record<string, string[]> = {}
  function mark(date: string | null, name: string) {
    if (!date) return
    const key = span === 'Year' ? date.slice(0, 7) : date
    const list = (signals[key] ??= [])
    if (!list.includes(name)) list.push(name)
  }
  for (const i of items)
    if (
      ['entry', 'moment'].includes(kind(i.key)) &&
      i.day &&
      i.day <= today &&
      !['Study', 'Constellation', 'Question', 'Chapter'].includes(i.detail ?? '')
    )
      mark(i.day, 'Memory')
  for (const t of sky?.daily ?? []) if (t.orb <= 0.5) mark(t.date, 'Chart')
  for (const s of library.data) mark(nextReview(s), 'Review')
  const due = new Set<string>(
    library.data.filter((s) => (nextReview(s) ?? '9999-12-31') <= today).map((s) => s.id),
  )
  const deck = buildDeck(
    {
      start: starts,
      end: ends,
      span,
      today,
      picks: [...picks].filter((id) => available.some((s) => s.id === id)),
    },
    cards,
    memories,
    shared.map(({ item, by }) => ({ item, ids: by.map((s) => s.id) })),
    items,
    edges,
    !denied,
    new Set(skyDays.map((t) => t.day)),
    due,
  )
  const addHref = '/forecasts?add=' + day + '&span=' + span
  const captureDay = anchor > today ? today : anchor
  return (
    <div
      id="forecast-intelligence"
      className="mx-auto grid max-w-6xl gap-4 px-0 py-3 text-bone [overflow-wrap:anywhere] sm:px-6"
    >
      {isForecastsEnabled() && <ForecastTabs tab="compare" />}
      <header className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-2xl sm:text-4xl">Forecast Intelligence</h1>
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-moss-200 px-4 text-sm font-medium text-stone-950 hover:bg-moss-100"
            href={addHref}
          >
            <FileUp size={16} />
            Import forecast
          </Link>
        </div>
        <ForecastPeriod
          {...{ anchor, rolling, signals }}
          key={anchor + day + span + rolling}
          day={day}
          span={span}
          library={library.data}
          today={today}
        />
      </header>

      <ForecastBoard
        initialReader={typeof params.open === 'string' ? params.open : undefined}
        studies={items.filter((i) => i.detail === 'Study' && (!i.day || i.day <= today))}
        periodHref={compareHref(anchor, span) + (rolling ? '&rolling=1' : '')}
        deck={{ ...deck, marks: preferences.data, focus: params.focus }}
        timeline={{
          day: anchor,
          today,
          start: starts,
          end: ends,
          span,
          skyDays,
          edges: edges.filter((e) => allowed.has(e.a) && allowed.has(e.b)).map(({ a, b }) => ({ a, b })),
        }}
        key={anchor + day + span + (params.open ?? '') + (params.focus ?? '') + [...picks].join(',')}
        rows={cards.map(({ source, linked, suggestions }) => ({ source, linked, suggestions }))}
        records={memories}
        importHref={addHref}
        picked={picks.size}
        shared={shared.map(({ item, by }) => ({ item, ids: by.map((s) => s.id) }))}
        sky={
          <section key="chart" className={panel}>
            <p className={kicker}>Your chart · {range}</p>
            {sky ? (
              <>
                <h2 className={heading}>
                  {span === 'Day' ? 'Moon in ' + sky.moon.sign : 'Your sky and your birth chart'}
                </h2>
                <PanelButton title="How dates are chosen">
                  <div className={muted}>
                    {span === 'Month' || span === 'Year' ? 'Jupiter through Pluto. ' : ''}Each aspect appears
                    once, at its closest noon UTC sample. Smaller numbers mean closer to exact.
                    {(profile.data.birth_time_unknown || !profile.data.birth_time) &&
                      ' Birth time is approximate, so Moon contacts may shift.'}
                  </div>
                </PanelButton>
                {sky.transits.slice(0, 3).map((t, position) => {
                  const key = [t.planet, t.aspect, t.natalPlanet].join(':')
                  const memory =
                    sky.transits.findIndex((contact) => contact.date === t.date) === position
                      ? memories.find((m) => m.day === t.date && kind(m.key) !== 'capture')
                      : undefined
                  return (
                    <div key={key} className="grid gap-1">
                      <p className="pt-3 font-display text-xl">{transitPrompt(t.natalPlanet, t.aspect)}</p>
                      <div className={muted}>
                        <p className="text-violet-200">
                          {pretty(t.date)} · {patternTitle('aspect', key)}
                        </p>
                        <p>
                          {t.orb.toFixed(2)}° from exact · {t.applying ? 'Applying' : 'Separating'}
                          {!profile.data.birth_time_unknown &&
                          profile.data.birth_time &&
                          sky.natal[t.natalPlanet.toLowerCase() as Lowercase<typeof t.natalPlanet>]?.house
                            ? ' · Natal house ' +
                              sky.natal[t.natalPlanet.toLowerCase() as Lowercase<typeof t.natalPlanet>].house
                            : ''}
                        </p>
                      </div>
                      <Link
                        className="py-2 text-sm text-moss-200"
                        href={'/insights/research?type=aspect&key=' + encodeURIComponent(key)}
                      >
                        Study this influence →
                      </Link>
                      {memory && (
                        <MemoryCard
                          compact
                          title={memory.label}
                          source={kind(memory.key) === 'moment' ? (memory.detail ?? 'Moment') : 'Journal'}
                          day={memory.day}
                          reason="Recorded on the closest sampled day"
                          href={hub(memory.key)}
                          openLabel="See connections"
                        />
                      )}
                    </div>
                  )
                })}
              </>
            ) : (
              <p>Personal transits are unavailable. Check your birth details in settings.</p>
            )}
          </section>
        }
        capture={
          starts <= today && (
            <CaptureMoment
              key="capture"
              today={captureDay}
              comparison={{ starts, ends: ends > today ? today : ends }}
            />
          )
        }
        empty={
          picks.size ? (
            <p className={muted}>The selected forecasts are no longer available in this period.</p>
          ) : (
            <div className={panel}>
              <p>No saved forecasts cover these dates.</p>
              <Link className="text-moss-200" href={addHref}>
                Save a forecast for these dates →
              </Link>
            </div>
          )
        }
      />
    </div>
  )
}
