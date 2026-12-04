'use client'

import { useEffect, useState, type ReactNode } from 'react'

import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { K } from '@/components/almanac/tokens'
import { UnwrappedPlayer } from '@/components/threshold/UnwrappedPlayer'
import type { ThresholdWrapped } from '@/lib/threshold/load-wrapped'

const ACCENT = FEATURE_ACCENT.insights
const noop = () => {}
const noCarry = { word: false, vision: false, release: false }

/**
 * The interactive Yearly Unwrapped on Insights, above the full report.
 * Shown once the year report is prepared; while its frames load, a quiet
 * placeholder holds the space, and if they can't load the older story
 * (`fallback`) plays instead.
 */
export function YearUnwrappedPlayer({ year, reportKey, reportAnchor, fallback }: {
  year: number
  /** Changes when the report is prepared again, so the frames are read afresh. */
  reportKey: string
  reportAnchor: string
  fallback: ReactNode
}) {
  const [state, setState] = useState<{ kind: 'loading' } | { kind: 'ready'; wrapped: ThresholdWrapped } | { kind: 'failed' }>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    setState({ kind: 'loading' })
    fetch(`/api/reflections/wrapped?year=${year}`, { signal: controller.signal, cache: 'no-store' })
      .then(async res => {
        if (!res.ok) throw new Error('unavailable')
        setState({ kind: 'ready', wrapped: (await res.json()) as ThresholdWrapped })
      })
      .catch(err => { if (!controller.signal.aborted) { console.error('[unwrapped] frames unavailable', err); setState({ kind: 'failed' }) } })
    return () => controller.abort()
  }, [year, reportKey])

  if (state.kind === 'failed') return <>{fallback}</>

  const toReport = () => document.getElementById(reportAnchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const skip = (
    <a href={`#${reportAnchor}`} className="rounded-full border border-white/20 px-4 py-2 text-sm text-bone-muted hover:bg-white/10 hover:text-bone">Skip to the full report ↓</a>
  )

  return (
    <section aria-label={`${year}, unwrapped`} className="space-y-4">
      {state.kind === 'loading' ? (
        <div aria-busy="true" className="mx-auto flex min-h-[560px] w-full max-w-[460px] items-center justify-center rounded-[24px] text-sm"
          style={{ background: `radial-gradient(90% 60% at 80% 0%, ${ACCENT.deeper}55, transparent 65%), ${K.bg2}`, border: `1px solid ${ACCENT.base}2e`, color: K.inkDim }}>
          Gathering your {year}…
        </div>
      ) : (
        <UnwrappedPlayer
          data={state.wrapped.wrapped}
          report={state.wrapped.report}
          planYear={year + 1}
          prepare={async () => null}
          carryItems={[]}
          carry={noCarry}
          onCarry={noop}
          onFinish={toReport}
          finishLabel="Read the full report ↓"
          coverActions={skip}
          answers={state.wrapped.answers}
        />
      )}
    </section>
  )
}
