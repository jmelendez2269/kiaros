'use client'
import { useState, useTransition } from 'react'
import { studyAction } from '@/app/(app)/insights/research/actions'
import { AskStelloquyButton } from '@/components/insights/AskStelloquyButton'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { ShareSwitch } from '@/components/shared/ShareSwitch'

/** Sharing choice and the way into Stelloquy for one Self-discovery question. */
export function StudySharing({ id, title, sky, shared }: { id: string; title: string; sky: string; shared: boolean }) {
  const [on, setOn] = useState(shared)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const { openWith } = useStelloquy()
  const question = `I'm following this Self-discovery question during ${sky}: "${title}" What do my answers so far suggest, and what could I pay attention to?`
  const focus = { kind: 'study' as const, id }
  const save = async (next: boolean) => {
    const r = await studyAction({ op: 'include', id, on: next })
    if ('error' in r) return r
    setOn(next)
    return {}
  }
  return (
    <div className="grid gap-3">
      <ShareSwitch key={String(on)} initial={on} label="Share with Stelloquy and look backs" hint="Shares this question and how often you answered yes. Your notes and private discovery stay private." save={save} />
      {on ? <div><AskStelloquyButton question={question} focus={focus}>Ask Stelloquy</AskStelloquyButton></div>
        : asking ? (
          <div className="grid gap-2 rounded-xl bg-white/5 p-3 text-sm">
            <p>To talk about this, Stelloquy needs to see the question and how often you answered yes. Look backs will see that too. Your notes stay private.</p>
            <div className="flex flex-wrap gap-4">
              <button type="button" disabled={pending} className="min-h-11 text-moss-200 underline" onClick={() => start(async () => {
                setError('')
                const r = await save(true).catch(() => ({ error: 'Could not change this. Please try again.' }))
                if ('error' in r && r.error) return setError(r.error)
                setAsking(false)
                openWith(question, focus)
              })}>{pending ? 'Sharing…' : 'Share and ask'}</button>
              <button type="button" className="min-h-11 text-bone-muted" onClick={() => setAsking(false)}>Keep private</button>
            </div>
            {error && <p role="alert" className="text-amber-200">{error}</p>}
          </div>
        ) : <button type="button" className="w-fit rounded-full border border-white/20 px-5 py-2.5 text-sm" onClick={() => setAsking(true)}>Ask Stelloquy</button>}
    </div>
  )
}
