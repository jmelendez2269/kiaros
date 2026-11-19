'use client'

import { useState } from 'react'
import { Frame, K, Kicker } from '@/components/almanac'
import { AheadCard, ErrorLine, PILL, QUIET, dim, longDate, mono, monthDay, pillStyle, quietStyle, serif } from './shared'

interface Props {
  planYear: number
  todayISO: string
  /** Last day of the current yearly term. */
  currentEndsAt: string
  renewal: { startsAt: string; endsAt: string; nextChargeOn: string }
  /** e.g. "$220" */
  priceLabel: string
  tierName: string
  /** The day the year ahead becomes the current planner year. */
  rollsOn: string
  mockToday: string | null
}

/** Yearly members whose term ends before the year ahead begins: renew now, lose no days. */
export function RenewEarlyCard({
  planYear,
  todayISO,
  currentEndsAt,
  renewal,
  priceLabel,
  tierName,
  rollsOn,
  mockToday,
}: Props) {
  const [hidden, setHidden] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (hidden) return null

  async function renew() {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/commerce/renew-early', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mockToday ? { mockToday } : {}),
      })
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string }
      if (!res.ok || !data.url) {
        setError(data.error ?? "Checkout couldn't start. Please try again.")
        setBusy(false)
        return
      }
      window.location.assign(data.url)
    } catch {
      setError("Couldn't reach Kairos. Check your connection and try again.")
      setBusy(false)
    }
  }

  const turns = [
    { date: `${planYear - 1}-11-01`, line: `${planYear} opens to look into.` },
    { date: rollsOn, line: `${planYear} becomes the current planner year.` },
    { date: currentEndsAt, line: 'Your current membership ends. A renewal picks up the next morning.' },
  ].sort((a, b) => a.date.localeCompare(b.date))

  return (
    <div className="flex flex-wrap items-start gap-5">
      <div className="min-w-0" style={{ flex: '1.4 1 440px' }}>
        <AheadCard label={`Renew for ${planYear}`} kicker="Renew whenever suits you">
          <p style={{ ...serif, margin: 0, fontSize: 28, lineHeight: 1.2 }}>
            Renewing today costs you no days. Your new year begins the day this one ends.
          </p>
          <p style={dim}>
            Your membership runs through {longDate(currentEndsAt)}, so your {planYear} Blueprint opens when you renew,
            whenever that is.
          </p>

          <div style={{ overflowX: 'auto' }}>
            <div className="flex flex-col gap-2" style={{ minWidth: 480 }}>
              <div className="flex overflow-hidden rounded-[10px]" style={{ height: 44, border: `1px solid ${K.lineHi}` }}>
                <div className="flex items-center px-3.5" style={{ flex: 1, background: K.bg4, fontSize: 13.5 }}>
                  This year, already paid
                </div>
                <div className="flex items-center px-3.5" style={{ flex: 2.4, background: `${K.ember}33`, borderLeft: `2px solid ${K.ember}`, fontSize: 13.5 }}>
                  Your next year
                </div>
              </div>
              <div className="flex" style={{ ...mono, fontSize: 10, letterSpacing: '0.12em' }}>
                <span style={{ flex: 1 }}>Today · {monthDay(todayISO)}</span>
                <span className="flex justify-between" style={{ flex: 2.4 }}>
                  <span>{monthDay(renewal.startsAt)}, {renewal.startsAt.slice(0, 4)}</span>
                  <span>{monthDay(renewal.endsAt)}, {renewal.endsAt.slice(0, 4)}</span>
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-2.5" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}>
            <div className="flex flex-col gap-1.5 rounded-[10px] p-3.5" style={{ background: K.bg3, border: `1px solid ${K.ember}44` }}>
              <span style={{ ...mono, fontSize: 10, color: K.ember }}>Opens today</span>
              <span style={{ fontSize: 14.5, lineHeight: 1.55 }}>All 52 weeks of your {planYear} Blueprint, written when you choose.</span>
            </div>
            <div className="flex flex-col gap-1.5 rounded-[10px] p-3.5" style={{ background: K.bg3, border: `1px solid ${K.line}` }}>
              <span style={{ ...mono, fontSize: 10 }}>Stays as it is</span>
              <span style={{ fontSize: 14.5, lineHeight: 1.55 }}>Your {planYear - 1}, your journal, your patterns and saved conversations.</span>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline gap-3">
            <span style={{ ...serif, fontSize: 34 }}>{priceLabel}</span>
            <span style={{ fontSize: 14, color: K.inkDim }}>
              {tierName}, one year, {longDate(renewal.startsAt)} to {longDate(renewal.endsAt)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" className={PILL} style={pillStyle} disabled={busy} onClick={renew}>
              {busy ? 'Opening checkout…' : `Renew for ${planYear} →`}
            </button>
            <button type="button" className={QUIET} style={quietStyle} onClick={() => setHidden(true)}>
              Decide later
            </button>
          </div>
          <ErrorLine message={error} />
          <p style={{ ...dim, fontSize: 13.5 }}>
            It renews each year after that at the same price, and you can cancel anytime. If you decide not to renew,
            everything you wrote this year stays yours to read.
          </p>
        </AheadCard>
      </div>

      <div className="min-w-0" style={{ flex: '1 1 320px' }}>
        <Frame>
          <div className="flex flex-col gap-1">
            <Kicker color={K.violetDim}>The turn of the year</Kicker>
            {turns.map((t, i) => {
              const here = todayISO >= t.date && (i === turns.length - 1 || todayISO < turns[i + 1].date)
              return (
                <div key={t.date + t.line} className="flex items-baseline gap-3.5 py-3"
                  style={{ borderBottom: i < turns.length - 1 ? `1px solid ${K.line}` : 'none' }}>
                  <span style={{ flex: 'none', width: 58, fontFamily: K.fMono, fontSize: 11, letterSpacing: '0.12em', color: here ? K.copperHi : K.inkDim }}>
                    {monthDay(t.date).toUpperCase()}
                  </span>
                  <span style={{ fontSize: 14.5, lineHeight: 1.5 }}>{t.line}{here ? ' You are here.' : ''}</span>
                </div>
              )
            })}
          </div>
        </Frame>
      </div>
    </div>
  )
}
