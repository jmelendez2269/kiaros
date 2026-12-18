import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { coverage } from '@/lib/forecasts/model'
import type { Source } from '@/lib/forecasts/compare'
import { pretty } from '@/lib/insights/memories'
import { ForecastDrawer } from './ForecastDrawer'
import { creatorTint } from './ForecastPortrait'

const day = (s: string) => Date.parse(s + 'T12:00Z') / 86400000
export function ForecastCoverage({
  sources,
  start,
  end,
  open,
}: {
  sources: Source[]
  start: string
  end: string
  open: (s: Source) => void
}) {
  const [show, set] = useState(false)
  // At least a month of context makes the difference between a week and a year visible.
  const left = coverage(start, 'Month')!.starts
  const right = coverage(end, 'Month')!.ends
  const date = (s: string) =>
    new Date(s + 'T12:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' })
  const offset = (s: string, after = 0) =>
    Math.max(0, Math.min(100, ((day(s) - day(left) + after) / (day(right) - day(left) + 1)) * 100))
  function position(a: string, b: string) {
    return { left: offset(a) + '%', width: offset(b, 1) - offset(a) + '%' }
  }
  return (
    <>
      <button
        aria-haspopup="dialog"
        className="inline-flex items-center gap-1 min-h-11 text-sm text-moss-200 hover:underline"
        onClick={() => set(true)}
      >
        <CalendarDays size={17} />
        Coverage timeline
      </button>
      {show && (
        <ForecastDrawer title="Forecast coverage" close={() => set(false)}>
          <div className="sticky top-[69px] z-10 bg-stone-950 py-2 text-sm">
            <p className="text-leather-200 mb-2">
              Shaded dates · {pretty(start)}
              {start !== end ? ' – ' + pretty(end) : ''}
            </p>
            <div className="flex justify-between text-xs text-bone-muted">
              <span>{date(left)}</span>
              <span>{date(right)}</span>
            </div>
            <div className="relative h-2 rounded-full bg-white/10 mt-1">
              <span className="absolute inset-y-0 rounded-full bg-leather-300" style={position(start, end)} />
            </div>
          </div>
          {sources.map((s) => (
            <button
              key={s.id}
              className="relative block w-full border-b border-white/10 py-3 text-left hover:bg-white/5"
              onClick={() => {
                set(false)
                open(s)
              }}
            >
              <span
                className="absolute inset-y-0 bg-leather-300/10 border-x border-leather-300/10"
                style={position(start, end)}
              />
              <span
                className="relative block text-sm"
                style={{ color: creatorTint(s.astrologer, s.channel) }}
              >
                {s.astrologer.split(' · ')[0]} · {s.cadence}ly · {pretty(s.starts)} – {pretty(s.ends)}
              </span>
              <span className="relative block text-sm">{s.title} →</span>
              <span className="relative block mt-2 h-2 rounded-full bg-white/5">
                <span
                  style={{
                    ...position(s.starts, s.ends),
                    backgroundColor: creatorTint(s.astrologer, s.channel),
                  }}
                  className={
                    'absolute inset-y-0 ' +
                    (s.starts >= left ? ' rounded-l-full' : '') +
                    (s.ends <= right ? ' rounded-r-full' : '')
                  }
                />
              </span>
            </button>
          ))}
        </ForecastDrawer>
      )}
    </>
  )
}
