import type { CSSProperties, ReactNode } from 'react'
import { K, Kicker } from '@/components/almanac'

export const serif: CSSProperties = { fontFamily: K.fSerif, fontStyle: 'italic', fontWeight: 500 }
export const dim: CSSProperties = { margin: 0, fontSize: 14.5, lineHeight: 1.65, color: K.inkDim }
export const mono: CSSProperties = {
  fontFamily: K.fMono,
  fontSize: 10.5,
  letterSpacing: '0.14em',
  textTransform: 'uppercase',
  color: K.inkDim,
}

export const pillStyle: CSSProperties = {
  minHeight: 44,
  border: 0,
  background: K.copperHi,
  color: K.bg,
  textDecoration: 'none',
  cursor: 'pointer',
}

export const quietStyle: CSSProperties = {
  minHeight: 44,
  border: `1px solid ${K.line}`,
  background: 'transparent',
  color: K.inkDim,
  textDecoration: 'none',
  cursor: 'pointer',
}

export const PILL = 'inline-flex items-center rounded-full px-5 text-sm font-medium disabled:opacity-60'
export const QUIET = 'inline-flex items-center rounded-full px-4 text-sm'

/** The amber-edged card the boards use for the year ahead. */
export function AheadCard({
  label,
  kicker,
  step,
  children,
}: {
  label: string
  kicker: string
  step?: string
  children: ReactNode
}) {
  return (
    <section
      aria-label={label}
      className="relative flex min-w-0 flex-col gap-3 overflow-hidden rounded-2xl p-6"
      style={{
        border: `1px solid ${K.ember}66`,
        background: `linear-gradient(to right, ${K.ember}14, transparent 70%), ${K.bg2}`,
        color: K.ink,
      }}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2.5">
        <Kicker color={K.ember}>{kicker}</Kicker>
        {step ? <span style={mono}>{step}</span> : null}
      </div>
      {children}
    </section>
  )
}

/** Inline message for a failed request: what happened, in plain words. */
export function ErrorLine({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" style={{ ...dim, color: K.ink, fontSize: 13.5 }}>
      {message}
    </p>
  )
}

const LONG_DATE = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const MONTH_DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export function longDate(iso: string): string {
  return LONG_DATE.format(new Date(`${iso}T12:00:00.000Z`))
}

export function monthDay(iso: string): string {
  return MONTH_DAY.format(new Date(`${iso}T12:00:00.000Z`))
}
