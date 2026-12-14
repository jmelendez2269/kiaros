import type { CSSProperties, ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { K } from '@/components/almanac/tokens'

interface Props {
  children: ReactNode
  /** The fold's label. Keep it the same everywhere so people learn it. */
  label?: string
  className?: string
  style?: CSSProperties
}

/**
 * "In plain words": an everyday explanation folded under a passage that
 * stays as written. The poetry is the default; this is there for anyone who
 * wants the meaning spelled out. Native <details>, so it needs no client JS
 * and works with the keyboard and screen readers.
 *
 * Don't put it inside an AskOracleButton (a real <button>): a <details>
 * there is invalid HTML and opening it would also open Stelloquy.
 */
export function PlainWords({ children, label = 'In plain words', className, style }: Props) {
  return (
    <details className={`group/plain ${className ?? ''}`} style={style}>
      <summary
        className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-sm transition-colors hover:text-bone focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leather-400/50 [&::-webkit-details-marker]:hidden"
        style={{
          fontFamily: K.fBody,
          fontSize: 13.5,
          fontWeight: 500,
          color: K.inkDim,
          textDecoration: 'underline',
          textDecorationStyle: 'dotted',
          textUnderlineOffset: 4,
        }}
      >
        <ChevronRight
          size={14}
          aria-hidden
          className="shrink-0 transition-transform duration-200 group-open/plain:rotate-90"
        />
        {label}
      </summary>
      <div
        className="plain-words-body"
        style={{
          marginTop: 8,
          paddingLeft: 14,
          borderLeft: `2px solid ${K.line}`,
          fontFamily: K.fBody,
          fontSize: 14,
          lineHeight: 1.6,
          color: K.ink,
          maxWidth: 680,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {children}
      </div>
    </details>
  )
}

/** A "Term — meaning" line inside a PlainWords fold. */
export function PlainTerm({ term, children }: { term: string; children: ReactNode }) {
  return (
    <p style={{ margin: 0 }}>
      <strong style={{ fontWeight: 600, color: K.ink }}>{term}</strong>
      <span style={{ color: K.inkDim }}> — </span>
      <span style={{ color: K.inkDim }}>{children}</span>
    </p>
  )
}
