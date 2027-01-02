'use client'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { topicAction } from '@/app/(app)/forecasts/topic-actions'
import { updateConnections } from '@/app/(app)/insights/connections/actions'
import { AskStelloquyButton } from '@/components/insights/AskStelloquyButton'
import { hub, type Item } from '@/lib/connections/model'
import type { TopicHistory } from '@/lib/forecasts/load-topic-history'
import { outcomes, verdict, type Outcome } from '@/lib/forecasts/reviews'
import { INPUT_CLASS, PRIMARY_BUTTON, QUIET_BUTTON } from './client'

export type TopicContext = { memories: Item[]; oracle: boolean }

/** What a member can do with one forecast topic. */
export function TopicActions({ id, title, astrologer, take, start, when, history, context }: {
  id: string; title: string; astrologer: string; take: string | null; start: string; when: string
  history?: TopicHistory; context: TopicContext
}) {
  const router = useRouter()
  const [panel, setPanel] = useState<'' | 'review' | 'connect'>('')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [pending, run] = useTransition()
  const reviews = history?.reviews ?? []
  const links = history?.links ?? []

  const act = (fn: () => Promise<{ error: string } | { id: string }>) => run(async () => {
    setError('')
    try {
      const r = await fn()
      if ('error' in r) return setError(r.error)
      setPanel(''); setText(''); setOutcome(null); setQuery('')
      router.refresh()
    } catch {
      setError('Could not confirm the change. Refresh and check.')
    }
  })
  const toggle = (p: typeof panel) => { setError(''); setPanel(panel === p ? '' : p) }
  const distance = (i: Item) => Math.abs(Date.parse(i.day ?? '1900-01-01') - Date.parse(start))
  const choices = panel !== 'connect' ? [] : context.memories
    .filter((m) => !links.some((l) => l.key === m.key) && (m.label + ' ' + m.day).toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => distance(a) - distance(b)).slice(0, 6)

  return (
    <div className="mt-3 grid gap-3">
      {reviews.map((r) => (
        <div key={r.id} className="rounded-xl bg-white/5 p-3 text-sm">
          <p className="text-xs text-bone-muted">What happened · {r.reviewed_on} · private</p>
          {r.outcome && <p className="font-medium text-bone">{verdict[r.outcome]}</p>}
          {r.reflection && <p className="whitespace-pre-wrap text-bone-muted">{r.reflection}</p>}
          <button type="button" disabled={pending} className="mt-1 text-xs text-bone-muted underline"
            onClick={() => confirm('Delete this note?') && act(() => topicAction({ op: 'forget', id: r.id }))}>Delete</button>
        </div>
      ))}
      {links.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-sm">
          {links.map((l) => (
            <li key={l.id} className="flex items-center gap-2 rounded-full border border-border px-3 py-1">
              <Link href={hub(l.key)} className="text-leather-200">{l.label}</Link>
              <button type="button" aria-label={'Unlink ' + l.label} disabled={pending} onClick={() => act(() => updateConnections({ op: 'unlink', id: l.id }))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={QUIET_BUTTON} aria-expanded={panel === 'review'} onClick={() => toggle('review')}>Record what happened</button>
        <button type="button" className={QUIET_BUTTON} aria-expanded={panel === 'connect'} onClick={() => toggle('connect')}>Connect a memory</button>
        <Link className={QUIET_BUTTON} href={'/insights/research?forecast=' + id}>Start a Self-discovery question</Link>
        {context.oracle && (
          <AskStelloquyButton focus={{ kind: 'take', id }} question={`${astrologer}'s forecast for ${when} ${start.slice(0, 4)} covers "${title}".${take ? ` Their words: ${take}` : ''} How does this sit with my chart, my plans and my own experience?`}>
            Ask Stelloquy
          </AskStelloquyButton>
        )}
      </div>
      {panel === 'review' && (
        <form className="grid gap-3 rounded-xl border border-border p-3" onSubmit={(e) => { e.preventDefault(); act(() => topicAction({ op: 'review', id, outcome, reflection: text })) }}>
          <div role="group" aria-label="How it went" className="flex flex-wrap gap-2">
            {outcomes.map((o) => (
              <button key={o} type="button" aria-pressed={outcome === o} onClick={() => setOutcome(outcome === o ? null : o)}
                className={QUIET_BUTTON + ' aria-pressed:border-leather-300 aria-pressed:bg-leather-500/30 aria-pressed:text-bone'}>{verdict[o]}</button>
            ))}
          </div>
          <textarea aria-label="What happened" rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="What happened, in your words. This stays private." className={INPUT_CLASS} />
          <button className={PRIMARY_BUTTON + ' justify-self-start'} disabled={pending || (!outcome && !text.trim())}>{pending ? 'Saving…' : 'Save'}</button>
        </form>
      )}
      {panel === 'connect' && (
        <div className="grid gap-2 rounded-xl border border-border p-3">
          <input type="search" aria-label="Find a memory" placeholder="Find a journal entry or moment" value={query} onChange={(e) => setQuery(e.target.value)} className={INPUT_CLASS} />
          {choices.map((m) => (
            <button key={m.key} type="button" disabled={pending} className="rounded-lg px-2 py-2 text-left text-sm hover:bg-white/5"
              onClick={() => act(() => updateConnections({ op: 'connect', a: 'take:' + id, b: m.key }))}>
              <span className="text-bone-muted">{m.day} · </span>{m.label}
            </button>
          ))}
          {!choices.length && <p className="text-sm text-bone-muted">No matching memories. Journal entries included in Insights appear here.</p>}
          <Link className="text-sm text-leather-200" href={hub('take:' + id)}>Open in Connections →</Link>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    </div>
  )
}
