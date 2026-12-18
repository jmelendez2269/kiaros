'use client'
import { useEffect, useState } from 'react'
import { PanelButton } from './ForecastDrawer'
import { CalendarDays } from 'lucide-react'
import Link, { useLinkStatus } from 'next/link'
function Pending() {
  const { pending } = useLinkStatus()
  return pending ? (
    <span role="status" className="absolute inset-x-0 bottom-0 h-1 animate-pulse rounded-full bg-moss-200">
      <span className="sr-only">Loading dates…</span>
    </span>
  ) : null
}
import { ChevronLeft, ChevronRight } from 'lucide-react'
import {
  compareHref,
  compareRange,
  periodCells,
  spans,
  stepPeriod,
  type Span,
  type Window,
} from '@/lib/forecasts/compare'

const control =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-3 text-sm text-moss-200 hover:bg-white/5'
const shortDate = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(day + 'T12:00Z').toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })

export function ForecastPeriod({
  anchor,
  rolling,
  signals,
  day,
  span,
  library,
  today,
}: {
  anchor: string
  rolling: boolean
  signals: Record<string, string[]>
  day: string
  span: Span
  library: Window[]
  today: string
}) {
  const [suffix, setSuffix] = useState('')
  useEffect(() => {
    const update = () => setSuffix(location.hash.split('/')[0] === '#sources' ? '#sources' : '')
    update()
    window.addEventListener('hashchange', update)
    window.addEventListener('forecast-view', update)
    return () => {
      window.removeEventListener('hashchange', update)
      window.removeEventListener('forecast-view', update)
    }
  }, [])
  const { starts, ends } = compareRange(day, span)
  const title =
    span === 'Year'
      ? day.slice(0, 4)
      : span === 'Week'
        ? shortDate(starts, { month: 'short', day: 'numeric' }) +
          ' – ' +
          shortDate(ends, { month: 'short', day: 'numeric', year: 'numeric' })
        : shortDate(day, { month: 'long', year: 'numeric', day: span === 'Day' ? 'numeric' : undefined })
  const cells = periodCells(day, span, library)
  const peak = Math.max(1, ...cells.map((c) => c.count))
  const annual = span === 'Year'

  const nav = (
    <nav
      aria-label={annual ? 'Forecasts by month' : 'Forecasts by day'}
      className={'grid gap-1 sm:gap-2 ' + (annual ? 'grid-cols-4 sm:grid-cols-6' : 'grid-cols-7')}
    >
      {cells.map(({ date, count }) => {
        const label = shortDate(date, annual ? { month: 'short' } : { weekday: 'short' })
        const current = annual ? date.slice(0, 7) === anchor.slice(0, 7) : date === anchor
        const markers = signals[annual ? date.slice(0, 7) : date] ?? []
        return (
          <Link
            key={date}
            prefetch={false}
            href={compareHref(date, annual ? 'Month' : 'Day') + suffix}
            aria-label={
              (annual ? date.slice(0, 7) : date) + ' · ' + count + ' forecasts ' + markers.join(' ')
            }
            aria-current={current ? 'date' : undefined}
            className="grid min-h-11 place-items-center gap-0.5 rounded-xl border border-border py-1.5 text-xs hover:bg-white/5 aria-[current=date]:border-moss-300 aria-[current=date]:bg-moss-900/50"
          >
            <span className="text-bone-muted">{label}</span>
            {!annual && <span className="font-display text-xl">{date.slice(8)}</span>}
            <span aria-hidden className="h-1 w-3/4 overflow-hidden rounded-full bg-white/10">
              <span
                className="block h-full rounded-full bg-moss-200"
                style={{ width: (100 * count) / peak + '%' }}
              />
            </span>
            <span className={count ? 'text-moss-200' : 'text-bone-muted'}>{count}</span>
            <span className="flex h-2 items-center gap-1">
              {markers.map((m) => (
                <span
                  key={m}
                  className={
                    'size-1.5 rounded-full ' +
                    (m === 'Memory' ? 'bg-teal-300' : m === 'Chart' ? 'bg-violet-300' : 'bg-amber-300')
                  }
                />
              ))}
            </span>
          </Link>
        )
      })}
    </nav>
  )
  function arrow(direction: 1 | -1) {
    const target = stepPeriod(day, span, direction)
    if (target < '1900-01-01' || target > '2100-12-31') return <span />
    return (
      <Link
        className={control + ' relative'}
        aria-label={(direction === 1 ? 'Next ' : 'Previous ') + span.toLowerCase()}
        href={compareHref(target, span) + (rolling ? '&rolling=1' : '') + suffix}
        prefetch={false}
      >
        <Pending />
        {direction === 1 ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
      </Link>
    )
  }
  return (
    <div className="grid min-w-0 gap-2 md:grid-cols-2 md:items-center">
      <nav
        aria-label="Comparison period"
        className="grid grid-cols-4 gap-1 rounded-2xl border border-border bg-stone-950/60 p-1"
      >
        {spans.map((s) => (
          <Link
            key={s}
            prefetch={false}
            href={compareHref(anchor, s) + suffix}
            aria-current={s === span ? 'page' : undefined}
            className="relative grid min-h-10 place-items-center rounded-xl text-sm hover:bg-white/5 aria-[current=page]:bg-leather-300 aria-[current=page]:text-stone-950"
          >
            {s}
            <Pending />
          </Link>
        ))}
      </nav>
      <div className="flex items-center justify-between gap-1">
        {arrow(-1)}
        <PanelButton
          title="Choose dates"
          className="flex min-h-11 flex-1 items-center justify-center gap-2 text-sm text-bone hover:text-moss-200 sm:text-base"
          label={
            <>
              <CalendarDays size={16} className="text-leather-200" />
              {title}
            </>
          }
        >
          <div className="grid gap-4">
            <form action={'/forecasts/compare' + suffix} className="flex flex-wrap items-end gap-2">
              <label className="grid min-w-0 flex-1 gap-2 text-sm">
                {rolling ? 'Week starting' : 'Date in period'}
                <input
                  type="date"
                  name="day"
                  defaultValue={anchor}
                  min="1900-01-01"
                  max="2100-12-31"
                  required
                  className="min-h-11 min-w-0 rounded-xl border border-border bg-stone-950 px-2 text-base [color-scheme:dark]"
                />
              </label>
              <input type="hidden" name="span" value={span} />
              {rolling && <input type="hidden" name="rolling" value="1" />}
              <button className={control}>Go</button>
              <Link className={control} href={compareHref(today) + suffix}>
                Today
              </Link>
            </form>
            {span === 'Week' && (
              <Link
                className={control}
                href={compareHref(anchor, 'Week') + (rolling ? '' : '&rolling=1') + suffix}
              >
                {rolling
                  ? 'Switch to Monday – Sunday'
                  : 'Start seven days on ' + shortDate(anchor, { month: 'short', day: 'numeric' })}
              </Link>
            )}
            {nav}
            <p className="text-xs text-bone-muted">
              Forecasts per {annual ? 'month' : 'day'} · <span className="text-teal-300">● Memory</span> ·{' '}
              <span className="text-violet-300">● Chart within 0.5°</span> ·{' '}
              <span className="text-amber-300">● Review</span>
            </p>
          </div>
        </PanelButton>
        {arrow(1)}
      </div>
    </div>
  )
}
