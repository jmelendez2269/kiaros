'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { K } from '@/components/almanac'
import { todayCardButtonLabel, todayCardLabel, todayCardSubline } from '@/lib/period-review/copy'
import { dismissPeriodReviewPromo, isPeriodReviewDismissed } from '@/lib/period-review/dismiss-storage'
import type { PeriodReviewPeriod } from '@/lib/period-review/periods'
import { usePeriodReview } from './PeriodReviewProvider'
import { FloatingNotice } from '@/components/overlays/FloatingNotices'

interface CardProps {
  period: PeriodReviewPeriod
  lookBackHref: string
  showEarlierLink: boolean
}

export function PeriodReviewTodayCard({ period, lookBackHref, showEarlierLink }: CardProps) {
  const { openPeriodReview } = usePeriodReview()
  const [hydrated, setHydrated] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    setDismissed(isPeriodReviewDismissed(period))
    setHydrated(true)
  }, [period])

  if (!hydrated || dismissed) return null

  // Floats in the notice corner so it never pushes Today's content down.
  return (
    <FloatingNotice>
      <div
        className="period-review-promo-card"
        style={{
          border: '1px solid rgba(164,163,177,0.45)',
          borderLeft: '3px solid #DF9B3F',
          background: 'hsl(var(--stone-950))',
          borderRadius: 12,
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          position: 'relative',
        }}
      >
        <button
          type="button"
          aria-label="Not now"
          onClick={() => {
            dismissPeriodReviewPromo(period)
            setDismissed(true)
          }}
          style={{
            position: 'absolute',
            top: 8,
            right: 10,
            background: 'none',
            border: 'none',
            color: 'hsl(var(--bone-muted))',
            fontSize: 18,
            lineHeight: 1,
            cursor: 'pointer',
            padding: 4,
          }}
        >
          ×
        </button>

        <div
          className="period-review-promo-card__row"
          style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 28 }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                fontFamily: K.fMono,
                fontWeight: 600,
                fontSize: 12,
                letterSpacing: '0.01em',
                color: '#A98AEF',
              }}
            >
              {todayCardLabel(period)}
            </div>
            <p
              style={{
                margin: '6px 0 0',
                fontFamily: K.fBody,
                fontSize: 13,
                color: 'hsl(var(--bone-muted))',
                lineHeight: 1.45,
              }}
            >
              {todayCardSubline(period)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => openPeriodReview(period.kind, period.planYear, period.index)}
            style={{
              alignSelf: 'flex-start',
              fontFamily: K.fMono,
              fontVariantNumeric: 'tabular-nums',
              fontSize: 12,
              letterSpacing: '0.01em',
              padding: '10px 14px',
              borderRadius: 999,
              border: 'none',
              background: '#A98AEF',
              color: 'hsl(var(--stone-950))',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            {todayCardButtonLabel(period)}
          </button>
        </div>

        {showEarlierLink ? (
          <Link
            href={lookBackHref}
            style={{
              fontFamily: K.fBody,
              fontSize: 12,
              color: 'hsl(var(--bone-muted))',
              textDecoration: 'underline',
              textUnderlineOffset: 3,
            }}
          >
            See earlier months
          </Link>
        ) : null}
      </div>
    </FloatingNotice>
  )
}
