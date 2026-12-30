'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { studyAction } from '@/app/(app)/insights/research/actions'
import type { Observation } from '@/lib/studies/model'

type Props = {
  id: string
  title: string
  today: string
  binary: boolean
  count: number
  journal: boolean
  reflect?: boolean
}

export function QuickQuestion({ id, title, today, binary, count, journal, reflect }: Props) {
  const [pending, start] = useTransition()
  const [error, warn] = useState('')
  const [saved, confirm] = useState(false)
  const link = reflect ? '/insights/research?section=following' : '/insights/research?study=' + id
  // Keep the unsaved journal and its current scroll position when opening the full study.
  const target = journal ? '_blank' : undefined
  const heading = 'Self-discovery · ' + count + (count === 1 ? ' question' : ' questions') + ' today'
  function answer(outcome: Observation['outcome']) {
    start(async () => {
      warn('')
      try {
        const result = await studyAction({ op: 'quick', id, day: today, outcome })
        if ('error' in result) warn(result.error)
        else confirm(true)
      } catch {
        warn('Couldn’t confirm this answer. Check your study before trying again.')
      }
    })
  }
  const question = (
    <div className="mt-2 grid min-w-0 gap-2 text-sm">
      <p className="text-base text-bone [overflow-wrap:anywhere]">{title}</p>
      {saved ? (
        <p role="status">Answer saved.</p>
      ) : binary ? (
        <>
          <div role="group" aria-label={title} className="grid grid-cols-3 gap-1">
            {(['yes', 'no', 'unsure'] as const).map((outcome) => (
              <button
                type="button"
                key={outcome}
                disabled={pending}
                onClick={() => answer(outcome)}
                className="min-h-11 rounded-full border border-moss-300/30 text-bone hover:bg-white/10 disabled:opacity-50"
              >
                {outcome === 'yes' ? 'Yes' : outcome === 'no' ? 'No' : 'Not sure'}
              </button>
            ))}
          </div>
          <p role="status" className="text-xs text-bone-muted">
            {pending ? 'Saving…' : 'Tap an answer to save it.'}
          </p>
        </>
      ) : null}
      {error && <p role="alert" className="text-amber-200">{error}</p>}
      <Link href={link} target={target} rel="noopener" className="w-fit py-1 hover:underline">
        {binary ? 'Open question' : reflect ? 'Write what you noticed' : 'Record a measurement'} {journal ? 'in a new tab ↗' : '→'}
      </Link>
    </div>
  )
  return journal ? (
    <details className="mt-2 text-sm text-moss-200">
      <summary className="cursor-pointer py-2">{heading}</summary>
      {question}
    </details>
  ) : (
    <section className="min-w-0 rounded-2xl border border-moss-400/30 bg-moss-900/20 p-4 text-sm text-moss-200">
      <Link href="/insights/research?section=following" className="hover:underline">{heading} →</Link>
      {question}
    </section>
  )
}
