'use client'

import Link from 'next/link'
import { useUser } from '@clerk/nextjs'
import { Invitation, guideButton, useGuide } from '@/components/guide/GuideProvider'
import { NOTICE_ORDER } from '@/lib/guide/guide'
import { isSkyTurnOff, isSkyTurnSeen, SKY_TURN_OPEN_EVENT } from '@/lib/sky-cycles/turn-storage'
import type { SkyTurn } from '@/lib/sky-cycles/turns'

const OFF = 'keep:sky-turns-off'

/**
 * On a day the sky turns (a planet stations, an eclipse, a slow sign change,
 * an exact transit to the chart), a quiet card names what turned and points to
 * Today, where the full read lives. Shown until read or dismissed that day.
 */
export function SkyTurnMoment({ turns, headline, today, dateLabel, onToday = false }: {
  turns: SkyTurn[]
  headline: string
  /** The member's calendar day, YYYY-MM-DD. */
  today: string
  /** e.g. "Fri 13 Nov". */
  dateLabel: string
  /** True on the Today page, where the full read can open in place. */
  onToday?: boolean
}) {
  const guide = useGuide()
  const userId = useUser().user?.id
  const id = `sky:${today}`
  if (!guide?.ready || !turns.length || guide.notices[id] || guide.notices[OFF]) return null
  if (userId && (isSkyTurnOff(userId) || isSkyTurnSeen(userId, today))) return null
  const done = () => guide.remember(id)

  return (
    <Invitation id={id} order={NOTICE_ORDER.sky} tone="insights" kicker={`${dateLabel} · the sky turned`} title={headline} onDismiss={done}>
      <ul className="grid gap-2">
        {turns.map((turn) => (
          <li key={turn.id}>{turns.length === 1 && headline.startsWith(turn.title)
            ? <span className="block text-bone first-letter:uppercase">{turn.detail}</span>
            : <><span className="block text-bone">{turn.title}</span>{turn.detail}</>}</li>
        ))}
      </ul>
      <p>Nothing is asked of you. Today holds the fuller read, and what you have written under this sky before.</p>
      <div className="flex flex-wrap gap-2">
        {onToday ? (
          <button type="button" className={guideButton.primary} onClick={() => {
            done()
            window.dispatchEvent(new CustomEvent(SKY_TURN_OPEN_EVENT, { detail: { cycleId: turns[0]?.cycleId ?? '' } }))
          }}>Read it in full →</button>
        ) : <Link href="/today#in-the-sky" onClick={done} className={guideButton.primary}>Open Today →</Link>}
        <button type="button" className={guideButton.quiet} onClick={() => guide.remember(OFF)}>Stop showing these</button>
      </div>
    </Invitation>
  )
}
