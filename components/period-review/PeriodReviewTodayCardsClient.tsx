'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Invitation, guideButton, useGuide } from '@/components/guide/GuideProvider'
import { NOTICE_ORDER } from '@/lib/guide/guide'
import { choosePeriodToAutoOpen } from '@/lib/period-review/auto-open'
import { todayCardButtonLabel, todayCardHeadline, todayCardSubline } from '@/lib/period-review/copy'
import { isPeriodReviewDismissed } from '@/lib/period-review/dismiss-storage'
import type { PeriodReviewPeriod } from '@/lib/period-review/periods'
import { usePeriodReview } from './PeriodReviewProvider'

const noticeId = (p: PeriodReviewPeriod) => `review:${p.kind}:${p.periodStart}`

/**
 * Invites a look back while a month or quarter has just closed, quarter first.
 * The review opens only when chosen and is never generated on its own.
 */
export function PeriodReviewTodayCardsClient({ todayDate, lookBackHref }: { todayDate: string; lookBackHref: string }) {
  const { openPeriodReview, isOpen } = usePeriodReview()
  const guide = useGuide()
  // The month waits for another visit once the quarter has been dealt with.
  const [rested, setRested] = useState(false)
  if (!guide?.ready || rested || isOpen) return null
  const period = choosePeriodToAutoOpen(todayDate, (p) => !!guide.notices[noticeId(p)] || isPeriodReviewDismissed(p))
  if (!period) return null
  const done = () => { setRested(true); guide.remember(noticeId(period)) }

  return (
    <Invitation id={noticeId(period)} order={NOTICE_ORDER.review} tone="insights" kicker="Look back" title={todayCardHeadline(period)} onDismiss={done}>
      <p>{todayCardSubline(period)}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={guideButton.primary} onClick={() => {
          done()
          openPeriodReview(period.kind, period.planYear, period.index, { autoGenerate: false })
        }}>{todayCardButtonLabel(period)}</button>
        <Link href={lookBackHref} className={guideButton.quiet}>See earlier months</Link>
      </div>
    </Invitation>
  )
}
