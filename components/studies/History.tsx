'use client'

import { useSearchParams } from 'next/navigation'
import { navigateResearch, useResearchView, slug } from './navigation'
import Link from 'next/link'
import { BookOpen, ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { dateSeries, label, type Observation, type Study } from '@/lib/studies/model'
import { metrics, type Metric } from '@/lib/studies/measure'
import { pretty } from '@/lib/insights/memories'
import { toRuns } from '@/lib/insights/pattern-sky'

const views = ['Month', '3 months', 'All months', 'Cycles'] as const
const control =
  'inline-flex min-h-11 items-center justify-center rounded-full border border-border px-3 text-sm hover:bg-white/5 disabled:opacity-30 aria-pressed:border-moss-300 aria-pressed:bg-moss-900/40 aria-pressed:text-moss-200'
const monthName = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const answers = { yes: 'Yes', no: 'No', unsure: 'Unsure', missing: 'No answer' }
const colors = {
  yes: 'bg-emerald-300 text-stone-950',
  no: 'bg-slate-600 text-white',
  unsure: 'bg-amber-200 text-stone-950',
  missing: 'border border-dashed border-bone-muted/60 text-bone-muted',
}
type Props = {
  study: Study
  observations: Observation[]
  dates: string[]
  today: string
  journals: Record<string, { id: string; title: string }>
  edit: (day: string) => void
  blind?: boolean
}

export function History({ study, observations, dates, today, journals, edit, blind = false }: Props) {
  const end = study.finished ?? today
  const requested = useResearchView(views, 'Month', 'range')
  const view = blind && requested === 'Cycles' ? 'Month' : requested
  const date = useSearchParams().get('date') ?? ''
  const selected =
    date >= study.started &&
    date <= end &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    new Date(date).toJSON()?.slice(0, 10) === date
      ? date
      : end
  const pick = (day: string) => navigateResearch({ date: day })
  const change = (next: (typeof views)[number]) => navigateResearch({ range: slug(next) })
  const [limit, expand] = useState(5)
  const records = useMemo(() => new Map(observations.map((o) => [o.day, o])), [observations])
  const months = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const day of dateSeries(study.started, end)) {
      const month = day.slice(0, 7)
      if (!map.has(month)) map.set(month, [])
      map.get(month)!.push(day)
    }
    return Array.from(map.values())
  }, [study.started, end])
  const matching = useMemo(() => {
    const set = new Set(dates.filter((d) => d >= study.started && d <= end))
    // Saved snapshots take precedence when an ephemeris calculation changes.
    for (const o of observations) {
      if (o.day < study.started || o.day > end) continue
      if (o.matched) set.add(o.day)
      else set.delete(o.day)
    }
    return set
  }, [dates, observations, study.started, end])
  const cycles = useMemo(() => toRuns([...matching]).reverse(), [matching])
  if (!months.length) return <p>No study dates available.</p>
  const index = months.findIndex((m) => m[0].slice(0, 7) === selected.slice(0, 7))
  const size = view === '3 months' ? 3 : 1
  const first = Math.max(0, Math.min(index - size + 1, months.length - size))
  const inView = view === 'All months' ? months.slice().reverse() : months.slice(first, first + size)
  const sky = label(study)
  const record = records.get(selected)
  const metric = metrics[study.metric as Metric]
  const journal = journals[selected]
  function show(day: string) {
    navigateResearch({ date: day, range: 'month' })
  }
  function tile(day: string, small: boolean) {
    const state = records.get(day)?.outcome ?? 'missing'
    const marked = !blind && matching.has(day)
    const style =
      colors[state] + (marked ? ' ring-2 ring-violet-300 ring-offset-1 ring-offset-stone-900' : '')
    if (small)
      return <span key={day} className={'aspect-square max-h-3 w-full max-w-3 rounded-full ' + style} />
    const title = [pretty(day), answers[state], marked ? sky : null, journals[day] ? 'Journal' : null]
      .filter(Boolean)
      .join(' · ')
    return (
      <button
        key={day}
        onClick={() => pick(day)}
        title={title}
        aria-label={title}
        aria-pressed={selected === day}
        className="relative grid min-h-11 place-items-center rounded-xl hover:bg-white/5 aria-pressed:bg-white/15 aria-pressed:underline"
      >
        <span className={'grid size-7 place-items-center rounded-full text-xs font-semibold ' + style}>
          {Number(day.slice(-2))}
        </span>
        {journals[day] && (
          <BookOpen
            size={12}
            aria-hidden
            className="absolute bottom-0 right-0 rounded-sm bg-stone-900 text-bone"
          />
        )}
      </button>
    )
  }
  return (
    <section className="grid min-w-0 grid-cols-1 gap-4 rounded-3xl border border-border bg-stone-900 p-4 sm:p-6">
      <h3 className="font-display text-2xl">Your calendar</h3>
      <div className="flex flex-wrap gap-1">
        {views.map((v) =>
          blind && v === 'Cycles' ? null : (
            <button key={v} className={control} aria-pressed={view === v} onClick={() => change(v)}>
              {v}
            </button>
          ),
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-bone-muted">
        {(Object.keys(colors) as (keyof typeof colors)[]).map((k) => (
          <span className="flex items-center gap-1.5" key={k}>
            <span className={'size-3 rounded-full ' + colors[k]} />
            {answers[k]}
          </span>
        ))}
        {!blind && (
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-full ring-2 ring-violet-300" />
            {sky}
          </span>
        )}
        {view === 'Month' && (
          <span className="flex items-center gap-1">
            <BookOpen size={14} /> Journal
          </span>
        )}
      </div>
      {view === 'Cycles' && !blind ? (
        <>
          <p className="text-sm text-bone-muted">
            Each row groups consecutive {sky} days through {pretty(end)}. Select a day to see your answer.
          </p>
          {!cycles.length && <p>No matching days in this study yet.</p>}
          {cycles.slice(0, limit).map(([a, b]) => {
            const days = dateSeries(a, b)
            const known = days.filter((d) => ['yes', 'no'].includes(records.get(d)?.outcome ?? ''))
            return (
              <div key={a} className="grid gap-2 border-t border-border pt-3">
                <div className="flex flex-wrap justify-between gap-1 text-sm">
                  <span>
                    {pretty(a)}
                    {a !== b && ' – ' + pretty(b)}
                  </span>
                  <span className="text-moss-200">
                    {known.length
                      ? known.filter((d) => records.get(d)?.outcome === 'yes').length +
                        ' of ' +
                        known.length +
                        ' definite answers were yes'
                      : 'No definite answers'}
                  </span>
                </div>
                <div className="grid max-h-44 grid-cols-7 overflow-auto sm:grid-cols-10">
                  {days.map((day) => (
                    <button
                      key={day}
                      className="grid min-h-11 place-items-center rounded-lg hover:bg-white/5"
                      onClick={() => show(day)}
                      aria-label={pretty(day) + ' · ' + answers[records.get(day)?.outcome ?? 'missing']}
                    >
                      <span
                        className={
                          'grid size-7 place-items-center rounded-full text-xs ' +
                          colors[records.get(day)?.outcome ?? 'missing']
                        }
                      >
                        {Number(day.slice(-2))}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )
          })}
          {cycles.length > limit && (
            <button className={control} onClick={() => expand(limit + 5)}>
              More cycles
            </button>
          )}
        </>
      ) : (
        <>
          {view !== 'All months' && (
            <div className="flex items-center justify-between gap-1">
              <button
                className={control}
                disabled={first === 0}
                onClick={() => pick(months[first - 1][0])}
                aria-label="Previous period"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="text-center text-sm">
                {monthName.format(Date.parse(inView[0][0]))}
                {inView.length > 1 && ' – ' + monthName.format(Date.parse(inView.at(-1)![0]))}
              </span>
              <button
                className={control}
                disabled={first + size >= months.length}
                onClick={() => pick(months[Math.min(months.length - 1, first + size * 2 - 1)][0])}
                aria-label="Next period"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
          {view === 'Month' ? (
            <>
              <div className="grid grid-cols-7">
                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((w) => (
                  <span className="text-center text-xs text-bone-muted" key={w}>
                    {w}
                  </span>
                ))}
                {Array.from({ length: new Date(inView[0][0]).getUTCDay() }, (_, i) => (
                  <span key={i} />
                ))}
                {inView[0].map((day) => tile(day, false))}
              </div>
              <article
                aria-live="polite"
                className="grid gap-2 rounded-2xl border border-border bg-white/5 p-4 text-sm [overflow-wrap:anywhere]"
              >
                <h4 className="font-semibold">
                  {pretty(selected)} · {answers[record?.outcome ?? 'missing']}
                </h4>
                {(!blind || record) && (
                  <p className="text-moss-200">{matching.has(selected) ? sky : sky + ' did not apply'}</p>
                )}
                {record?.value != null && metric && study.metric !== 'binary' && (
                  <p>
                    {metric[0]} · <strong>{record.value}</strong>
                    {study.threshold != null && ' · Yes from ' + study.threshold}
                  </p>
                )}
                {record?.note && <p className="whitespace-pre-wrap">{record.note}</p>}
                {journal && (
                  <Link href={'/journal?entry=' + journal.id} className="py-2 text-moss-200 underline">
                    Journal · {journal.title || pretty(selected)} →
                  </Link>
                )}
                {!study.finished && (
                  <button className={control} onClick={() => edit(selected)}>
                    {record ? 'Edit answer' : 'Check in for this day'}
                  </button>
                )}
              </article>
            </>
          ) : (
            <>
              <p className="text-sm text-bone-muted">Choose a month to explore individual days.</p>
              <div className="grid max-h-[55vh] grid-cols-2 gap-2 overflow-auto sm:grid-cols-3">
                {inView.map((days) => (
                  <button
                    key={days[0]}
                    onClick={() => show(days.at(-1)!)}
                    className="grid content-start gap-3 rounded-xl border border-border p-3 text-sm hover:bg-white/5"
                  >
                    {monthName.format(Date.parse(days[0]))}
                    <span className="grid grid-cols-7 justify-items-center gap-1.5">
                      {Array.from({ length: new Date(days[0]).getUTCDay() }, (_, i) => (
                        <span key={i} />
                      ))}
                      {days.map((day) => tile(day, true))}
                    </span>
                    <span className="text-xs text-bone-muted">
                      {days.filter((d) => records.has(d)).length} of {days.length} logged
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  )
}
