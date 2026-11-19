'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Frame, K, Kicker } from '@/components/almanac'
import { AheadCard, ErrorLine, PILL, QUIET, dim, mono, monthDay, pillStyle, quietStyle, serif } from './shared'

interface Week {
  /** Monday of the week (YYYY-MM-DD). */
  start: string
  state: 'now' | 'open' | 'later'
}

interface Quote {
  yearlyPriceCents: number
  creditCents: number
  dueTodayCents: number
  prorationDate: number
}

interface Props {
  planYear: number
  tierName: string
  /** e.g. "$220" and "$22" */
  yearlyPriceLabel: string
  monthlyPriceLabel: string
  /** How many months the yearly price equals, rounded down. */
  monthsEquivalent: number
  weeks: Week[]
  /** True in November, before the year ahead's weeks reach the rolling window. */
  beforeRoll: boolean
  mockToday: string | null
}

const usd = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100)

/** Monthly members: the rolling weeks as they are now, and the option to move to yearly. */
export function SwitchToYearlyCard({
  planYear,
  tierName,
  yearlyPriceLabel,
  monthlyPriceLabel,
  monthsEquivalent,
  weeks,
  beforeRoll,
  mockToday,
}: Props) {
  const router = useRouter()
  const [quote, setQuote] = useState<Quote | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [hidden, setHidden] = useState(false)

  async function loadQuote() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/commerce/switch-to-yearly${mockToday ? `?mockToday=${mockToday}` : ''}`)
      const data = (await res.json().catch(() => ({}))) as Partial<Quote> & { error?: string }
      if (!res.ok || typeof data.dueTodayCents !== 'number') {
        setError(data.error ?? "We couldn't work out the price just now. Please try again.")
        return
      }
      setQuote(data as Quote)
    } catch {
      setError("Couldn't reach Kairos. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  async function confirm() {
    if (!quote) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/commerce/switch-to-yearly', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prorationDate: quote.prorationDate, ...(mockToday ? { mockToday } : {}) }),
      })
      const data = (await res.json().catch(() => ({}))) as { error?: string }
      if (!res.ok) {
        setError(data.error ?? "The switch didn't go through, and you're still on monthly. Please try again.")
        return
      }
      setDone(true)
      router.refresh()
    } catch {
      setError("Couldn't reach Kairos. Check your connection and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5">
      <Frame>
        <div className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2.5">
            <Kicker color={K.ember}>Your Blueprint, week by week</Kicker>
            <span style={mono}>Monthly · this week and the next four</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <div className="grid gap-1.5" style={{ minWidth: 560, gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
              {weeks.map((w) => {
                const open = w.state !== 'later'
                return (
                  <div key={w.start} className="flex flex-col items-center gap-1.5 rounded-[10px] px-1.5 py-3"
                    style={{
                      border: `1px solid ${w.state === 'now' ? K.ember : open ? `${K.ember}66` : K.line}`,
                      background: open ? `${K.ember}14` : 'transparent',
                    }}>
                    <span style={{ ...mono, fontSize: 9 }}>{w.start.slice(0, 4)}</span>
                    <span style={{ ...serif, fontSize: 18, color: open ? K.ink : K.inkDim }}>{monthDay(w.start)}</span>
                    <span style={{ ...mono, fontSize: 9, color: open ? K.ink : K.inkDim }}>
                      {w.state === 'now' ? 'Now' : open ? 'Open' : 'Later'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
          <p style={dim}>
            {beforeRoll
              ? `The first weeks of ${planYear} come into view in December, and they keep arriving for as long as you stay.`
              : `The first weeks of ${planYear} arrive in your window as the year turns, and keep arriving for as long as you stay.`}
          </p>
        </div>
      </Frame>

      {hidden ? null : (
        <div style={{ maxWidth: 720 }}>
          <AheadCard label={`See all of ${planYear}`} kicker="If you want the whole year now">
            {done ? (
              <>
                <p style={{ ...serif, margin: 0, fontSize: 26, lineHeight: 1.2 }}>You&apos;re on yearly now.</p>
                <p style={dim}>All 52 weeks of {planYear} are open. Your journal, patterns and saved conversations are just as they were.</p>
              </>
            ) : (
              <>
                <p style={{ ...serif, margin: 0, fontSize: 26, lineHeight: 1.2 }}>Yearly opens all 52 weeks of {planYear} today.</p>
                <p style={dim}>
                  {yearlyPriceLabel} a year for {tierName}, the price of {monthsEquivalent} months at {monthlyPriceLabel}. Your
                  journal, patterns and saved conversations stay as they are either way.
                </p>
                {quote ? (
                  <div className="grid gap-1 rounded-[10px] p-3.5" style={{ background: K.bg3, border: `1px solid ${K.line}`, fontSize: 14 }}>
                    <span className="flex justify-between gap-4"><span>One year</span><span>{usd(quote.yearlyPriceCents)}</span></span>
                    <span className="flex justify-between gap-4" style={{ color: K.inkDim }}>
                      <span>The unused days of this month</span><span>−{usd(quote.creditCents)}</span>
                    </span>
                    <span className="flex justify-between gap-4 pt-1" style={{ borderTop: `1px solid ${K.line}` }}>
                      <span>Charged today</span><span>{usd(quote.dueTodayCents)}</span>
                    </span>
                  </div>
                ) : (
                  <p style={{ ...dim, fontSize: 13.5 }}>The days you have already paid for this month come off the first yearly charge.</p>
                )}
                <div className="flex flex-wrap items-center gap-2.5">
                  {quote ? (
                    <button type="button" className={PILL} style={pillStyle} disabled={busy} onClick={confirm}>
                      {busy ? 'Switching…' : `Confirm and pay ${usd(quote.dueTodayCents)} →`}
                    </button>
                  ) : (
                    <button type="button" className={PILL} style={pillStyle} disabled={busy} onClick={loadQuote}>
                      {busy ? 'Working out the price…' : 'Switch to yearly →'}
                    </button>
                  )}
                  <button type="button" className={QUIET} style={quietStyle} onClick={() => setHidden(true)}>
                    Stay monthly
                  </button>
                </div>
                <ErrorLine message={error} />
              </>
            )}
          </AheadCard>
        </div>
      )}
    </div>
  )
}
