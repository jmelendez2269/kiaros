'use client'

import { useState } from 'react'
import { FollowForecastForm } from '@/components/forecasts/FollowForecastForm'
import type { JourneyForecast } from '@/lib/journey/year'
import { J, JourneyError, JourneyPanel } from './Journey'

/** Optionally add an astrologer's forecast without leaving the journey. */
export function VoicesStep({ today, year, forecasts, onAdd, onBusy }: {
  today: string
  year: number
  forecasts: JourneyForecast[]
  onAdd: (f: JourneyForecast) => void
  onBusy: (busy: boolean) => void
}) {
  const [problem, setProblem] = useState('')
  return (
    <JourneyPanel feature="year" className="grid gap-6">
      {forecasts.length > 0 && (
        <ul className="grid gap-3" aria-live="polite">
          {forecasts.map((f) => (
            <li key={f.id} className={J.tile}>
              <p className="shell-kicker">Forecast by {f.astrologer}</p>
              <p className="mt-1.5 font-serif text-xl">{f.title}</p>
              <p className={`mt-1 ${J.small}`}>{f.read ? 'Its topics are placed across your year.' : 'Saved. You can add the transcript any time from Forecasts.'}</p>
            </li>
          ))}
        </ul>
      )}
      <JourneyError>{problem}</JourneyError>
      <div>
        <FollowForecastForm
          today={today}
          plannerYear={year}
          startOpen={forecasts.length === 0}
          onBusy={onBusy}
          onSaved={({ problem: why, ...f }) => {
            setProblem(why ? `${f.title} is saved, but its topics weren't read. ${why} You can try again later in Forecasts.` : '')
            onAdd(f)
          }}
        />
      </div>
      <p className={J.small}>Optional. Each forecast stays credited to its astrologer and sits beside your own plans. Kairos only reads a transcript you add yourself.</p>
    </JourneyPanel>
  )
}
