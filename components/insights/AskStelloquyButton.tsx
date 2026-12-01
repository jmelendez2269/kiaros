'use client'

import { K } from '@/components/almanac'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.stelloquy

/** Opens Stelloquy with a question already written, as the Mind map's side panel does. */
export function AskStelloquyButton({ question, children }: { question: string; children: React.ReactNode }) {
  const { openWith } = useStelloquy()
  return (
    <button
      type="button"
      onClick={() => openWith(question)}
      className="rounded-full px-5 py-2.5 text-sm"
      style={{ background: `${ACCENT.base}26`, border: `1px solid ${ACCENT.base}66`, color: K.ink, cursor: 'pointer' }}
    >
      {children}
    </button>
  )
}
