'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { K, Seal, StarField } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Invitation, guideButton, useGuide } from '@/components/guide/GuideProvider'
import { NOTICE_ORDER, snoozed, snoozeUntil } from '@/lib/guide/guide'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.year

/** "Not yet" hides the band on this device for a week; it comes back while the window is open. */
const SNOOZE_DAYS = 7
const snoozeKey = (year: number) => `kiaros-look-ahead-snoozed:${year}`

function snoozedUntil(year: number): number {
  try {
    return Number(window.localStorage.getItem(snoozeKey(year)) ?? 0) || 0
  } catch {
    return 0
  }
}

/** From November 1, on Insights and Today: leads into the look-ahead for next year. */
export function SeasonBand({ year, mockToday, asNotice = false }: { year: number; mockToday?: string | null; asNotice?: boolean }) {
  const guide = useGuide()
  const id = `ahead:${year}`
  // Hidden until mounted, so a snoozed band never flashes in.
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    setVisible(snoozedUntil(year) <= Date.now())
  }, [year])

  if (!visible || (guide && snoozed(guide.notices, id, Date.now()))) return null

  function notYet() {
    try {
      window.localStorage.setItem(snoozeKey(year), String(Date.now() + SNOOZE_DAYS * 86_400_000))
    } catch {
      /* private mode: it simply hides for this visit */
    }
    guide?.remember(id, snoozeUntil(Date.now(), SNOOZE_DAYS))
    setVisible(false)
  }

  const href = mockToday ? `/look-ahead?mockToday=${mockToday}` : '/look-ahead'
  const short = String(year).slice(-2)
  if (asNotice) {
    if (!guide?.ready) return null
    return (
      <Invitation id={id} order={NOTICE_ORDER.ahead} tone="year" kicker="Looking ahead · until December 1" title={`${year} is open to look into`} dismissLabel="Not yet" onDismiss={notYet}>
        <p>The sky of next year, already over your chart. Your {year - 1} stays exactly where it is.</p>
        <Link href={href} className={`${guideButton.primary} justify-self-start`}>Look ahead →</Link>
      </Invitation>
    )
  }
  return (
    <section aria-label={`${year} is open`} className="relative flex flex-wrap items-center gap-6 overflow-hidden rounded-2xl p-5 sm:px-7 sm:py-6"
      style={{ border: `1px solid ${K.ember}66`, background: `linear-gradient(to right, ${ACCENT.deeper}33, ${K.ember}14 60%, transparent), ${K.bg2}`, color: K.ink }}>
      <StarField count={24} seed={9} opacity={0.3} />
      <div className="relative hidden sm:block">
        <Seal color={K.ember} size={56}>{short}</Seal>
      </div>
      <div className="relative flex min-w-0 flex-1 flex-col gap-1.5" style={{ flexBasis: 320 }}>
        <span style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em', color: K.inkDim }}>
          Looking ahead · open until December 1
        </span>
        <span style={{ fontFamily: K.fSerif, fontWeight: 500, fontSize: 28, lineHeight: 1.15 }}>{year} is open to look into.</span>
        <span style={{ fontSize: 14.5, lineHeight: 1.5, color: K.inkDim }}>
          The sky of next year, already over your chart. Your {year - 1} stays exactly where it is.
        </span>
      </div>
      <div className="relative flex items-center gap-2.5">
        <Link href={href} className="inline-flex items-center rounded-full px-5 text-sm font-medium"
          style={{ minHeight: 44, background: ACCENT.hi, color: K.bg, textDecoration: 'none' }}>
          Look ahead →
        </Link>
        <button type="button" onClick={notYet} className="rounded-full px-4 text-sm"
          style={{ minHeight: 44, border: 0, background: 'transparent', color: K.inkDim }}>
          Not yet
        </button>
      </div>
    </section>
  )
}
