'use client'

import Link from 'next/link'
import { Invitation, guideButton } from '@/components/guide/GuideProvider'
import { NOTICE_ORDER } from '@/lib/guide/guide'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { noticeHiddenOn, reflectionNoticeHref, reflectionNoticeText, REFLECTIONS_SEEN_EVENT, type ReflectionNotice } from '@/lib/reflections/notification'
import { lastWeekOnToday } from '@/lib/reviews/year-timeline'

/**
 * Tells the member a reflection has been prepared since they last looked:
 * which one, with a link straight to it. Opening it, dismissing it, or
 * visiting the Reflections page all clear it. It stays off pages that are
 * already showing the same thing.
 */
export function ReflectionNotification() {
  const pathname = usePathname()
  const [notice, setNotice] = useState<ReflectionNotice | null>(null)
  const [today, setToday] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/reflections?notification=1', { cache: 'no-store', signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { notice?: ReflectionNotice | null; today?: string } | null) => {
        if (!data?.notice) return
        setNotice(data.notice)
        setToday(data.today ?? null)
      })
      .catch(() => {})
    return () => controller.abort()
  }, [])

  // The Reflections page marks everything seen when it opens.
  useEffect(() => {
    const clear = () => setNotice(null)
    window.addEventListener(REFLECTIONS_SEEN_EVENT, clear)
    return () => window.removeEventListener(REFLECTIONS_SEEN_EVENT, clear)
  }, [])

  // Clears at once on screen; the save follows. If it fails, the notice simply returns on a later visit.
  const markSeen = useCallback(() => {
    setNotice(null)
    void fetch('/api/reflections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'seen' }),
      keepalive: true,
    }).catch(() => {})
  }, [])

  if (!notice || noticeHiddenOn(pathname ?? '', notice, today ? lastWeekOnToday(today) : null)) return null

  // A reflection belongs to Insights, so the notice wears Insights' colour wherever it appears.
  return (
    <Invitation id="reflection" order={NOTICE_ORDER.reflection} tone="insights" kicker="A new reflection" title={reflectionNoticeText(notice)} onDismiss={markSeen}>
      <Link href={reflectionNoticeHref(notice)} onClick={markSeen} className={`${guideButton.primary} justify-self-start`}>Read it</Link>
    </Invitation>
  )
}
