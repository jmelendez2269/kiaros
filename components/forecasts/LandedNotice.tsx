'use client'

import { useEffect, useState } from 'react'

/**
 * "19 topics from … just landed in your 2027", counting up as they arrive.
 * Afterwards it drops ?read= from the address, so a refresh shows the year
 * as it is rather than replaying the arrival.
 */
export function LandedNotice({
  count,
  channelName,
  planYear,
  note = null,
}: {
  count: number
  channelName: string
  planYear: number
  note?: string | null
}) {
  const [shown, setShown] = useState(0)

  useEffect(() => {
    const timer = window.setTimeout(clearReadParam, 4000)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || count <= 1) {
      setShown(count)
      return () => window.clearTimeout(timer)
    }
    // Keeps pace with the topics rising in (90ms apart, after a 250ms pause).
    const started = performance.now() + 250
    const duration = Math.max(600, count * 90)
    let frame = 0
    const tick = (now: number) => {
      const progress = Math.min(1, Math.max(0, (now - started) / duration))
      setShown(Math.round(progress * count))
      if (progress < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [count])

  return (
    <p role="status" className="mt-4 rounded-xl bg-leather-500/15 p-3 text-sm text-bone">
      <span className="font-semibold tabular-nums">{shown}</span> {count === 1 ? 'topic' : 'topics'} from {channelName} just landed in your{' '}
      {planYear}.{note ? ` ${note}` : ''}
    </p>
  )
}

function clearReadParam() {
  try {
    const url = new URL(window.location.href)
    if (!url.searchParams.has('read')) return
    url.searchParams.delete('read')
    url.searchParams.delete('long')
    window.history.replaceState(window.history.state, '', url.toString())
  } catch {
    // Leaving the parameter in place is harmless.
  }
}
