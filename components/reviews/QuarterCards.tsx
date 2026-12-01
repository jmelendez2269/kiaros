'use client'

import { K } from '@/components/almanac'
import { usePeriodReview } from '@/components/period-review/PeriodReviewProvider'
import type { QuarterCard } from '@/lib/reviews/quarter-cards'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

const mono = { fontFamily: K.fMono, fontSize: 10.5, letterSpacing: '0.14em', textTransform: 'uppercase' } as const

/** How far through the quarter: a closed one is whole, the open one by its week. */
function progress(c: QuarterCard): number {
  if (c.openable) return 1
  if (!c.current) return 0
  const week = Number(/Week (\d+) of 13/.exec(c.status)?.[1] ?? 0)
  return Math.min(1, week / 13)
}

/** The year's four quarters above the timeline. A closed quarter opens its review. */
export function QuarterCards({ cards, year }: { cards: QuarterCard[]; year: number }) {
  const { openPeriodReview } = usePeriodReview()
  return (
    <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))' }}>
      {cards.map((c, i) => {
        const future = c.status === 'Not yet'
        const fill = progress(c)
        const [label, months] = c.range.split(' · ')
        const body = (
          <>
            <span className="flex items-baseline justify-between gap-2">
              <span style={{ fontFamily: K.fSerif, fontStyle: 'italic', fontSize: 30, lineHeight: 1, color: future ? K.inkDim : K.ink }}>{label}</span>
              <span style={{ ...mono, color: c.current ? ACCENT.hi : K.inkDim }}>{months}{c.current ? ' · now' : ''}</span>
            </span>
            <span aria-hidden className="relative block h-1 overflow-hidden rounded-full" style={{ background: K.line }}>
              <span className="rv-bar absolute inset-y-0 left-0 rounded-full"
                style={{ width: `${(fill * 100).toFixed(1)}%`, background: `linear-gradient(90deg, ${ACCENT.deep}, ${ACCENT.base})`, boxShadow: fill ? `0 0 10px ${ACCENT.base}88` : 'none', animationDelay: `${0.2 + i * 0.1}s` }} />
            </span>
            <span style={{ fontSize: 13, color: K.inkDim }}>{c.status}</span>
            {c.openable ? <span style={{ ...mono, color: ACCENT.hi }}>Open review <span aria-hidden className="ih-arrow">→</span></span> : null}
          </>
        )
        const style = {
          display: 'flex', flexDirection: 'column', gap: 10, boxSizing: 'border-box', borderRadius: 16, padding: 20, textAlign: 'left', color: K.ink,
          border: `1px ${c.current ? 'solid' : future ? 'dashed' : 'solid'} ${c.current ? `${ACCENT.base}66` : c.openable ? `${ACCENT.base}33` : K.line}`,
          background: c.current
            ? `radial-gradient(90% 120% at 0% 0%, ${ACCENT.base}22, transparent 60%), ${K.bg2}`
            : c.openable ? `radial-gradient(90% 120% at 0% 0%, ${ACCENT.base}10, transparent 60%), ${K.bg2}` : K.bg2,
          opacity: future ? 0.65 : 1,
          animationDelay: `${i * 0.08}s`,
          ['--ih-glow' as string]: `${ACCENT.base}55`,
        } as const
        return c.openable ? (
          <button key={c.index} type="button" className="ih-card rv-quarter ih-cta" style={{ ...style, cursor: 'pointer' }} onClick={() => openPeriodReview('quarter', year, c.index)}>{body}</button>
        ) : (
          <div key={c.index} className={c.current ? 'ih-card rv-quarter rv-now' : 'ih-card rv-quarter'} style={style}>{body}</div>
        )
      })}
    </div>
  )
}
