'use client'

import { useState } from 'react'
import { FEATURE_TONE, K } from '@/components/almanac'
import type { OfTheDayItem } from '@/lib/today/get-today-correspondences'

const BUCKET_LABEL: Record<string, string> = {
  colour: 'Colour',
  stone: 'Stone',
  herb: 'Herb',
  metal: 'Metal',
  celebration: 'Festival',
}

/**
 * Colour, stone and herb of the day. Each opens a short note (why it fits,
 * a one-line teaser, any caution) with a link to the full entry in Prismarium.
 */
export function OfTheDay({ items }: { items: OfTheDayItem[] }) {
  const [open, setOpen] = useState<string | null>(null)
  if (!items.length) return null
  const active = items.find((i) => i.id === open) ?? null

  return (
    <div style={{ marginTop: 14, paddingTop: 12, borderTop: `1px solid ${K.line}` }}>
      <div style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, color: K.inkDim, letterSpacing: '0.01em' }}>
        Of the day
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8, marginTop: 8 }}>
        {items.map((item) => {
          const isOpen = item.id === open
          return (
            <button
              key={item.id}
              type="button"
              aria-expanded={isOpen}
              aria-controls="of-the-day-note"
              onClick={() => setOpen(isOpen ? null : item.id)}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                background: K.bg3,
                border: `1px solid ${isOpen ? `${FEATURE_TONE.today}99` : K.line}`,
                borderRadius: 10,
                padding: '10px 12px',
                color: K.ink,
                minWidth: 0,
              }}
            >
              <span style={{ display: 'block', fontFamily: K.fMono, fontSize: 11, color: K.inkDim, letterSpacing: '0.01em' }}>
                {BUCKET_LABEL[item.bucket] ?? item.bucket}
                {item.cautions.length ? ' · caution' : ''}
              </span>
              <span style={{ display: 'block', fontFamily: K.fSerif, fontSize: 19, lineHeight: 1.15, marginTop: 2 }}>{item.name}</span>
              <span style={{ display: 'block', fontFamily: K.fBody, fontSize: 12.5, color: K.inkDim, marginTop: 3, lineHeight: 1.35 }}>
                {item.why.join(' · ')}
              </span>
            </button>
          )
        })}
      </div>
      {active ? (
        <div
          id="of-the-day-note"
          role="region"
          aria-label={`${active.name}, from Prismarium`}
          style={{ marginTop: 10, background: K.bg3, border: `1px solid ${K.line}`, borderRadius: 10, padding: '12px 14px' }}
        >
          {active.teaser ? (
            <p style={{ margin: 0, fontFamily: K.fSerif, fontSize: 16, color: K.ink, lineHeight: 1.45 }}>{active.teaser}</p>
          ) : null}
          {active.cautions.map((c) => (
            <p key={c.text} style={{ margin: '8px 0 0', fontFamily: K.fBody, fontSize: 13, color: K.ember, lineHeight: 1.45 }}>
              {c.text}
            </p>
          ))}
          <a
            href={active.href}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-block', marginTop: 10, fontFamily: K.fMono, fontSize: 12.5, color: K.prism, textDecoration: 'none' }}
          >
            Read the full entry in Prismarium ↗
          </a>
        </div>
      ) : null}
    </div>
  )
}
