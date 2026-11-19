'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { K } from '@/components/almanac'
import { AheadCard, ErrorLine, PILL, QUIET, dim, pillStyle, quietStyle, serif } from './shared'

const POLL_INTERVAL_MS = 8000
const POLL_TIMEOUT_MS = 20 * 60 * 1000

export type NextYearStatus = 'none' | 'generating' | 'ready' | 'error'

interface Props {
  planYear: number
  status: NextYearStatus
  /** A ready version exists (it stays readable while a rewrite is written). */
  hasReadyVersion: boolean
  canRewrite: boolean
  /** Before Dec 1: the year hasn't become the current planner year yet. */
  beforeRoll: boolean
  /** Where the member looks over their goals, when that page is open. */
  goalsHref: string | null
  mockToday: string | null
  /** The page is already showing this year's Blueprint. */
  isViewing?: boolean
}

/** Yearly members: write next year's Blueprint early, and write it again before the year begins. */
export function WriteNextYearCard({
  planYear,
  status: initialStatus,
  hasReadyVersion: initialHasReady,
  canRewrite,
  beforeRoll,
  goalsHref,
  mockToday,
  isViewing = false,
}: Props) {
  const router = useRouter()
  const [status, setStatus] = useState<NextYearStatus>(initialStatus)
  const [hasReady, setHasReady] = useState(initialHasReady)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current)
    pollRef.current = null
  }

  const startPolling = useCallback(() => {
    stopPolling()
    const startedAt = Date.now()
    pollRef.current = setInterval(async () => {
      if (Date.now() - startedAt > POLL_TIMEOUT_MS) {
        stopPolling()
        setError('This is taking longer than usual. Come back in a little while; it keeps writing without you.')
        return
      }
      try {
        const res = await fetch(`/api/blueprint/status?year=${planYear}`)
        if (!res.ok) return
        const data = (await res.json()) as { status?: string; error?: string | null }
        if (data.status === 'ready') {
          stopPolling()
          setStatus('ready')
          setHasReady(true)
          router.refresh()
        } else if (data.status === 'error') {
          stopPolling()
          setStatus('error')
        }
      } catch {
        // A dropped poll is retried on the next tick.
      }
    }, POLL_INTERVAL_MS)
  }, [planYear, router])

  useEffect(() => {
    if (initialStatus === 'generating') startPolling()
    return stopPolling
  }, [initialStatus, startPolling])

  async function write(rewrite: boolean) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/blueprint/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planYear, rewrite, ...(mockToday ? { mockToday } : {}) }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string; status?: string }
      if (!res.ok) {
        setError(data.error ?? `Your ${planYear} Blueprint couldn't be started. Please try again.`)
        return
      }
      if (data.status === 'ready' && !rewrite) {
        setStatus('ready')
        setHasReady(true)
        router.refresh()
        return
      }
      setStatus('generating')
      startPolling()
    } catch {
      setError("Couldn't reach Kairos. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  const readHref = `/blueprint?year=${planYear}${mockToday ? `&mockToday=${mockToday}` : ''}`

  if (status === 'generating') {
    return (
      <AheadCard label={`Your ${planYear} Blueprint`} kicker={`Your ${planYear} Blueprint`}>
        <p style={{ ...serif, margin: 0, fontSize: 24, lineHeight: 1.25 }}>Writing your {planYear} Blueprint now.</p>
        <p style={dim}>
          It takes 5 to 15 minutes. You can leave this page; it keeps writing, and it will be here when you come back.
          {hasReady ? ' The version you have stays readable until the new one is ready.' : ''}
        </p>
        {hasReady && !isViewing ? (
          <Link href={readHref} className={QUIET} style={quietStyle}>
            Read the current version →
          </Link>
        ) : null}
        <ErrorLine message={error} />
      </AheadCard>
    )
  }

  if (hasReady) {
    return (
      <AheadCard label={`Your ${planYear} Blueprint`} kicker={`Your ${planYear} Blueprint`}>
        <p style={{ ...serif, margin: 0, fontSize: 24, lineHeight: 1.25 }}>Your {planYear} Blueprint is written.</p>
        <p style={dim}>
          {status === 'error'
            ? "The last rewrite didn't finish, so the version you have is unchanged."
            : `It begins January 1.${beforeRoll ? ` Until December 1, ${planYear - 1} stays your current year.` : ''}`}
          {canRewrite ? ' If your goals have changed, you can write it again before the year begins.' : ''}
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          {isViewing ? null : (
            <Link href={readHref} className={PILL} style={pillStyle}>
              Read {planYear} →
            </Link>
          )}
          {canRewrite ? (
            <button type="button" className={isViewing ? PILL : QUIET} style={isViewing ? pillStyle : quietStyle} disabled={busy} onClick={() => write(true)}>
              {busy ? 'Starting…' : 'Write it again →'}
            </button>
          ) : null}
        </div>
        {canRewrite && goalsHref ? (
          <Link href={goalsHref} className="self-start text-sm underline underline-offset-4" style={{ color: K.copperHi }}>
            Look over your goals first →
          </Link>
        ) : null}
        <ErrorLine message={error} />
      </AheadCard>
    )
  }

  return (
    <AheadCard label={`Your ${planYear} Blueprint`} kicker={`Your ${planYear} Blueprint`}>
      <p style={{ ...serif, margin: 0, fontSize: 26, lineHeight: 1.2 }}>
        All 52 weeks, written from this sky and the goals you carry.
      </p>
      <p style={dim}>
        Included with your yearly membership, and yours to read for as long as it runs. It takes 5 to 15 minutes to
        write, and you can change your goals and write it again before the year begins.
      </p>
      {status === 'error' ? <p style={dim}>The last attempt didn&apos;t finish. Nothing was lost; it can be written again.</p> : null}
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" className={PILL} style={pillStyle} disabled={busy} onClick={() => write(false)}>
          {busy ? 'Starting…' : `Write my ${planYear} Blueprint →`}
        </button>
        {goalsHref ? (
          <Link href={goalsHref} className={QUIET} style={quietStyle}>
            Look over your goals first →
          </Link>
        ) : null}
      </div>
      {beforeRoll ? <span style={{ fontSize: 13, color: K.inkDim }}>Or leave it. It will be offered again on December 1.</span> : null}
      <ErrorLine message={error} />
    </AheadCard>
  )
}
