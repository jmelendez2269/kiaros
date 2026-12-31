'use client'

import { useState } from 'react'
import { OracleConversation } from './OracleConversation'
import { StelloquyOrb } from './StelloquyOrb'
import { isIaOverlaysEnabled } from '@/lib/ia-overlays-flag'
import { Stars } from '@/components/insights/HomeParts'
import Link from 'next/link'

const ORACLE_TRADITIONS = [
  { id: 'evolutionary', label: 'Evolutionary' },
  { id: 'karmic', label: 'Karmic' },
  { id: 'psychological', label: 'Psychological' },
  { id: 'traditional', label: 'Traditional' },
  { id: 'synthesis', label: 'Synthesis' },
] as const

type OracleTradition = (typeof ORACLE_TRADITIONS)[number]['id']

interface Props {
  today: string
  userTradition?: string | null
  /** Side panel on what the conversation is holding. Shown beside the chat on wide screens. */
  aside?: React.ReactNode
  actionsEnabled?: boolean
}

/**
 * /oracle page layout — header with 4-tradition tabs, one OracleConversation
 * instance per tab, lazy-mounted and kept alive so history survives tab switches.
 */
export function OracleChat({ today, userTradition, aside = null, actionsEnabled = false }: Props) {
  const defaultTab: OracleTradition =
    (ORACLE_TRADITIONS.find((t) => t.id === userTradition)?.id) ?? 'synthesis'

  const [active, setActive] = useState<OracleTradition>(defaultTab)
  const [mounted, setMounted] = useState<Set<OracleTradition>>(() => new Set([defaultTab]))
  const sharedConversation = isIaOverlaysEnabled()

  function handleTabClick(id: OracleTradition) {
    setActive(id)
    setMounted((prev) => new Set([...prev, id]))
  }

  return (
    <div className={`mx-auto flex gap-5 ${aside ? 'max-w-6xl' : 'max-w-4xl'}`}>
    <div className="flex h-[calc(100vh-8rem)] min-w-0 flex-1 flex-col">
      <div className="st-head relative mb-5 overflow-hidden rounded-2xl border border-leather-400/25 px-6 py-6">
        <Stars seed={131} count={34} />
        <div aria-hidden className="ih-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, hsl(var(--leather-400) / 0.6), transparent)' }} />
        <div className="relative">
        <p className="shell-kicker mb-3 text-leather-200">Stelloquy · steh-LOH-kwee</p>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <span className="st-orb relative inline-grid place-items-center">
              <StelloquyOrb size={64} state="listening" ariaLabel="Stelloquy listening" />
            </span>
            <div>
              <h1 className="shell-section-title">A conversation with the stars</h1>
              <p className="mt-2 text-sm leading-7 text-bone-muted">
                Grounded in your chart, this week&apos;s sky, and the journal memory you&apos;ve marked.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actionsEnabled ? (
              <Link href="/oracle/traditions" className="rounded-full border border-leather-400/30 px-4 py-2 text-sm text-bone-muted hover:text-bone">Two traditions</Link>
            ) : null}
            <div className="rounded-full border border-leather-400/30 bg-leather-400/10 px-4 py-2 text-sm text-bone-muted">{today}</div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3 overflow-x-auto">
          <div role="tablist" aria-label="Lens" className="inline-flex shrink-0 gap-1 rounded-full border border-white/10 bg-white/[.03] p-1">
          {ORACLE_TRADITIONS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active === t.id}
              onClick={() => handleTabClick(t.id)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${ active === t.id ? 'bg-leather-400/20 text-bone ring-1 ring-leather-300/50 shadow-[0_0_18px_hsl(var(--leather-400)/0.35)]' : 'text-bone-muted hover:text-bone' }`}
            >
              {t.label}
            </button>
          ))}
          </div>
          <span className="ml-auto shrink-0 self-center text-[0.75rem] font-semibold text-bone-muted/50">
            5 lenses
          </span>
        </div>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1">
        {ORACLE_TRADITIONS.map((t) =>
          mounted.has(t.id) ? (
            <div
              key={t.id}
              className={`absolute inset-0 flex flex-col ${active === t.id ? '' : 'hidden'}`}
            >
              <OracleConversation
                tradition={t.id}
                className="shell-panel flex min-h-0 flex-1 flex-col px-5 py-5"
                useSharedChat={sharedConversation && t.id === defaultTab}
              />
            </div>
          ) : null
        )}
      </div>
    </div>
    {aside ? <div className="hidden w-80 shrink-0 xl:block">{aside}</div> : null}
    </div>
  )
}
