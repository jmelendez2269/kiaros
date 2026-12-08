'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FEATURE_TONE, K, Kicker } from '@/components/almanac'
import type { EnergyWindow } from '@/lib/planetary/energy-windows'
import type { PlanetaryHourBand, PlanetaryHourRuler } from '@/lib/planetary/planetary-hours'
import type { EnergyType } from '@/types/blueprint'

interface Props {
  windows: EnergyWindow[]
  /** Today's planetary hours; when given, the card names the current hour. */
  hours?: PlanetaryHourBand[]
}

const HOUR_GLYPH: Record<PlanetaryHourRuler, string> = {
  Saturn: '♄',
  Jupiter: '♃',
  Mars: '♂',
  Sun: '☉',
  Venus: '♀',
  Mercury: '☿',
  Moon: '☽',
}

function minuteClock(minute: number): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440
  const h = Math.floor(m / 60)
  const mm = String(m % 60).padStart(2, '0')
  return `${h % 12 || 12}:${mm}${h < 12 ? 'am' : 'pm'}`
}

const ENERGY_TONE: Record<EnergyType, string> = {
  push: K.copper,
  initiate: K.ember,
  reflect: K.plum,
  rest: K.sage,
}

const ENERGY_WORD: Record<EnergyType, string> = {
  push: 'active',
  initiate: 'opening',
  reflect: 'reflective',
  rest: 'resting',
}

function nowMinutes(): number {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

function formatClock(): string {
  return new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

export function RightNowCard({ windows, hours }: Props) {
  // Computed client-side only, after mount — reading Date.now() during SSR
  // would produce a different value at hydration and trigger a mismatch.
  const [minute, setMinute] = useState<number | null>(null)
  const [clock, setClock] = useState<string | null>(null)

  useEffect(() => {
    const update = () => {
      setMinute(nowMinutes())
      setClock(formatClock())
    }
    update()
    const id = setInterval(update, 30_000)
    return () => clearInterval(id)
  }, [])

  const current = minute !== null ? windows.find((w) => minute >= w.startMinute && minute < w.endMinute) : null
  const tone = current ? ENERGY_TONE[current.energyType] : K.inkDim
  const hourIndex = minute !== null && hours ? hours.findIndex((h) => minute >= h.startMinute && minute < h.endMinute) : -1
  const hour = hourIndex >= 0 && hours ? hours[hourIndex] : null
  const nextHour = hour && hours ? hours.slice(hourIndex + 1).find((h) => h.ruler !== hour.ruler) ?? null : null

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
        <Kicker color={FEATURE_TONE.today}>Right now</Kicker>
        <Link
          href="/planner"
          style={{
            fontFamily: K.fMono,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 11.5,
            color: K.inkDim,
            letterSpacing: '0.01em',
            textDecoration: 'none',
          }}
        >
          Open planner →
        </Link>
      </div>

      {minute === null ? (
        <div style={{ height: 62 }} />
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: 999,
              background: tone,
              boxShadow: `0 0 12px ${tone}88`,
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
              <span style={{ fontFamily: K.fSerif, fontSize: 27, color: K.ink, lineHeight: 1 }}>
                {clock}
              </span>
              {current && (
                <span
                  style={{
                    fontFamily: K.fBody,
                    fontSize: 14,
                    color: tone,
                    fontStyle: 'italic',
                  }}
                >
                  {current.label.toLowerCase()} · {ENERGY_WORD[current.energyType]}
                </span>
              )}
            </div>
            {hour && (
              <div
                style={{
                  marginTop: 6,
                  fontFamily: K.fMono,
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: 12,
                  color: K.inkDim,
                  letterSpacing: '0.01em',
                }}
              >
                <span aria-hidden style={{ fontFamily: K.fSerif, fontSize: 15, color: K.ink, marginRight: 6 }}>
                  {HOUR_GLYPH[hour.ruler]}
                </span>
                {hour.ruler} hour until {minuteClock(hour.endMinute)}
                {nextHour ? ` · next ${HOUR_GLYPH[nextHour.ruler]} ${nextHour.ruler}` : ''}
              </div>
            )}
            {current?.reason && (
              <div
                style={{
                  marginTop: 4,
                  fontFamily: K.fBody,
                  fontSize: 12.5,
                  color: K.inkDim,
                  fontStyle: 'italic',
                }}
              >
                {current.reason}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
