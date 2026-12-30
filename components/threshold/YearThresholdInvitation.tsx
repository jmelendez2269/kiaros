'use client'

import Link from 'next/link'
import { Invitation, guideButton, useGuide } from '@/components/guide/GuideProvider'
import { NOTICE_ORDER, snoozed, snoozeUntil } from '@/lib/guide/guide'
import { REMIND_DAYS, stillQuiet, type ThresholdAccess } from '@/lib/threshold/state'

interface Props {
  planYear: number
  priorYear: number
  /** No Blueprint for planYear yet. */
  pending: boolean
  /** December (the closing year is still being lived) or from Jan 1 (it has closed). */
  phase: 'closing' | 'open'
  access: ThresholdAccess
  /** Older device storage keys (thresholdStorageKeys), still honoured. */
  storageKeys: { pop: string; hide: string }
}

function read(key: string): string | null {
  try { return window.localStorage.getItem(key) } catch { return null }
}

/**
 * The invitation to cross into the new planner year: a quiet card that opens
 * when tapped. "Remind me in a day" quiets it until tomorrow, and Jan 1 starts
 * fresh. The sidebar keeps the way in open throughout.
 */
export function YearThresholdInvitation({ planYear, priorYear, pending, phase, access, storageKeys }: Props) {
  const guide = useGuide()
  const id = `crossing:${planYear}:${phase}`
  const now = Date.now()
  if (!guide?.ready || snoozed(guide.notices, id, now) || stillQuiet(read(storageKeys.hide), now)) return null
  const remindLater = () => guide.remember(id, snoozeUntil(Date.now(), REMIND_DAYS))

  const closed = phase === 'open'
  const lapsed = access === 'lapsed'
  const line = lapsed
    ? `Look back at the year you lived. It stays yours to read, and ${planYear} opens whenever you choose a plan.`
    : pending
      ? closed
        ? `${priorYear} has closed. Look back at the whole of it, then set the intentions ${planYear} will be built around.`
        : `Before ${planYear} is mapped, look back at the year you lived and set the intentions it will be built around.`
      : closed
        ? `${priorYear} has closed, and the whole year is there to look back on. Your ${planYear} Blueprint was shaped around your ${priorYear} intentions; set new ones in your own words.`
        : `Your ${planYear} Blueprint was shaped around your ${priorYear} intentions. Look back, and set new ones in your own words.`
  const title = lapsed
    ? closed ? `${priorYear} has closed` : `Your ${priorYear} is closing`
    : closed ? `${planYear} is here` : pending ? `Your ${priorYear} is closing` : `Cross into ${planYear}`
  const cta = lapsed ? `Look back at ${priorYear} →` : pending ? `Cross into ${planYear} →` : 'Set my intentions →'
  const remindLabel = REMIND_DAYS === 1 ? 'Remind me in a day' : `Remind me in ${REMIND_DAYS} days`

  return (
    <Invitation id={id} order={NOTICE_ORDER.crossing} tone="today" kicker={`${priorYear} → ${planYear}`} title={title} dismissLabel={remindLabel} onDismiss={remindLater}>
      <p>{line} {lapsed ? 'It takes a few minutes.' : 'It takes a few minutes, and nothing is built until you say so.'}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/threshold" className={guideButton.primary}>{cta}</Link>
        <button type="button" onClick={remindLater} className={guideButton.quiet}>{remindLabel}</button>
      </div>
    </Invitation>
  )
}
