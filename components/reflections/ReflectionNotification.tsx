'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'
import { noticeHiddenOn, reflectionNoticeHref, reflectionNoticeText, REFLECTIONS_SEEN_EVENT, type ReflectionNotice } from '@/lib/reflections/notification'
import { lastWeekOnToday } from '@/lib/reviews/year-timeline'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Stars } from '@/components/insights/HomeParts'

/** Insights' accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

/**
 * Tells the member a reflection has been prepared since they last looked:
 * which one, with a link straight to it. Opening it, dismissing it, or
 * visiting the Reflections page all clear it. It stays off pages that are
 * already showing the same thing.
 */
export function ReflectionNotification({ placement = 'inline' }: { placement?: 'inline' | 'notice' }) {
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
  const noticeClasses =
    placement === 'notice'
      ? 'relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl px-4 py-3.5 text-sm text-bone'
      : 'relative mx-5 mt-4 flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-2xl px-5 py-3.5 text-sm text-bone'

  return (
    <aside className={noticeClasses} aria-label="A new reflection"
      style={{ border: `1px solid ${ACCENT.base}44`, background: `radial-gradient(90% 140% at 0% 0%, ${ACCENT.base}22, transparent 60%), ${K.bg2}` }}>
      <Stars seed={57} count={10} />
      <p className="relative m-0 flex items-center gap-3">
        <span aria-hidden className="grid h-8 w-8 flex-none place-items-center rounded-full font-serif" style={{ color: ACCENT.hi, border: `1px solid ${ACCENT.base}66`, background: `radial-gradient(circle, ${ACCENT.base}33, transparent 70%)`, boxShadow: `0 0 16px -4px ${ACCENT.base}` }}>☽</span>
        <span>{reflectionNoticeText(notice)}</span>
      </p>
      <div className="relative flex items-center gap-2">
        <Link href={reflectionNoticeHref(notice)} onClick={markSeen} className="rounded-full px-3.5 py-1 font-semibold" style={{ background: ACCENT.hi, color: K.bg, boxShadow: `0 6px 18px -8px ${ACCENT.base}` }}>
          Read it
        </Link>
        <button type="button" onClick={markSeen} className="rounded-full border border-white/15 px-3 py-1 text-bone-muted hover:text-bone">
          Not now
        </button>
      </div>
    </aside>
  )
}
