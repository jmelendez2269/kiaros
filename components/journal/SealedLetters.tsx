'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { deleteLetterAction, openLetterAction, sealLetterAction } from '@/app/(app)/journal/letters/actions'
import { BRAND } from '@/lib/brand'
import { MAX_BODY, MAX_TITLE, letterCalendarFile, letterState, longDate, waitLabel, type Letter, type OpeningSky, type SkyKind } from '@/lib/letters/model'

const field = 'w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone placeholder:text-bone-muted/50 focus:outline-none focus:ring-1 focus:ring-moss-400'
const primary = 'jr-save min-h-11 rounded-xl border border-moss-400/50 bg-moss-500/30 px-5 py-2.5 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40 disabled:cursor-not-allowed disabled:opacity-50'
const quiet = 'inline-flex min-h-11 items-center rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted transition-colors hover:text-bone disabled:opacity-50'

function useAction() {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const act = (fn: () => Promise<{ error?: string }>, done?: () => void, failed?: () => void) => {
    setError(null)
    start(async () => {
      const result = await fn().catch(() => ({ error: 'Something went wrong. Please try again.' }))
      if (result.error) { setError(result.error); failed?.() } else done?.()
    })
  }
  return { pending, error, act }
}

function Composer({ skies, today }: { skies: OpeningSky[]; today: string }) {
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [kind, setKind] = useState<SkyKind | null>(null)
  const [sealed, setSealed] = useState<string | null>(null)
  const { pending, error, act } = useAction()
  const sky = skies.find((s) => s.kind === kind)

  return (
    <form className="channel-mine channel-panel space-y-5 px-5 py-6 md:px-6" onSubmit={(e) => {
      e.preventDefault()
      if (!sky) return
      setSealed(null)
      act(() => sealLetterAction({ title, body, kind: sky.kind, opensOn: sky.opensOn }),
        () => { setTitle(''); setBody(''); setKind(null); setSealed(sky.opensOn) }, () => router.refresh())
    }}>
      <h2 className="font-display text-[1.4rem] text-bone">Write to a later you</h2>
      <label className="block space-y-2">
        <span className="text-sm text-bone-muted">A few words for the outside (optional)</span>
        <input className={field} value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} placeholder="Before the move" />
      </label>
      <label className="block space-y-2">
        <span className="text-sm text-bone-muted">Your letter</span>
        <textarea className={`${field} jr-paper resize-y leading-7`} rows={8} value={body} maxLength={MAX_BODY}
          onChange={(e) => { setBody(e.target.value); setSealed(null) }} placeholder="What do you hope you remember about this time?" />
      </label>
      <fieldset>
        <legend className="mb-3 text-sm text-bone-muted">When it opens</legend>
        <div className="grid gap-3 md:grid-cols-2">
          {skies.map((s) => (
            <label key={s.kind} className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition-colors ${kind === s.kind ? 'border-moss-400/60 bg-moss-500/15' : 'border-border/70 bg-stone-950/50 hover:border-moss-400/35'}`}>
              <input type="radio" name="sky" className="mt-1 shrink-0" checked={kind === s.kind} onChange={() => setKind(s.kind)} />
              <span>
                <span className="block text-sm font-medium text-bone">{s.label}</span>
                <span className="mt-1 block text-xs text-bone">{longDate(s.opensOn)} · {waitLabel(today, s.opensOn)}</span>
                <span className="mt-1 block text-xs leading-5 text-bone-muted">{s.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="text-xs leading-5 text-bone-muted">
        Once sealed, a letter can't be read or edited until its day. You can delete it at any time. Letters stay private and never reach Insights or {BRAND.oracle}.
      </p>
      <button type="submit" className={primary} disabled={pending || !sky || !body.trim()}>
        {pending ? 'Sealing…' : sky ? `Seal until ${longDate(sky.opensOn)}` : 'Choose when it opens'}
      </button>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      {sealed ? <p role="status" className="text-sm text-moss-200">Sealed. It will be waiting on {longDate(sealed)}.</p> : null}
    </form>
  )
}

function LetterCard({ letter, today, onOpen }: { letter: Letter; today: string; onOpen: (id: string) => void }) {
  const state = letterState(letter, today)
  const [confirming, setConfirming] = useState(false)
  const { pending, error, act } = useAction()
  const name = letter.title ?? `A letter from ${longDate(letter.sealed_on)}`

  function remind() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([letterCalendarFile(letter, new Date())], { type: 'text/calendar;charset=utf-8' }))
    a.download = `kairos-letter-${letter.opens_on}.ics`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }

  return (
    <li className="channel-mine channel-card space-y-3 p-5">
      <p className="text-xs font-semibold text-bone-muted">Sealed {longDate(letter.sealed_on)} · {letter.sealed_sky}</p>
      <h3 className="break-words font-display text-xl text-bone">{name}</h3>
      <p className="text-sm text-bone-muted">
        {letter.opens_under} · {longDate(letter.opens_on)}{state === 'sealed' ? `, ${waitLabel(today, letter.opens_on)}` : ''}
      </p>
      {state === 'open' ? <p className="whitespace-pre-wrap break-words border-t border-border/60 pt-4 font-serif text-lg leading-8 text-bone">{letter.body}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        {confirming ? (
          <>
            <span className="text-sm text-bone">Delete this letter for good?</span>
            <button type="button" className={quiet} disabled={pending} onClick={() => act(() => deleteLetterAction(letter.id))}>Delete</button>
            <button type="button" className={quiet} disabled={pending} onClick={() => setConfirming(false)}>Keep it</button>
          </>
        ) : (
          <>
            {state === 'ready' ? <button type="button" className={primary} disabled={pending} onClick={() => act(() => openLetterAction(letter.id), () => onOpen(letter.id))}>{pending ? 'Opening…' : 'Open letter'}</button> : null}
            {state === 'sealed' ? <button type="button" className={quiet} onClick={remind}>Add to my calendar</button> : null}
            <button type="button" className="min-h-11 px-2 text-sm text-bone-muted underline underline-offset-4 hover:text-bone" aria-label={`Delete ${name}`} onClick={() => setConfirming(true)}>Delete</button>
          </>
        )}
      </div>
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
    </li>
  )
}

function Group({ title, letters, today, onOpen = () => {} }: { title: string; letters: Letter[]; today: string; onOpen?: (id: string) => void }) {
  if (!letters.length) return null
  return (
    <section className="space-y-3">
      <h2 className="font-display text-[1.3rem] text-bone">{title}</h2>
      <ul className="space-y-3">{letters.map((l) => <LetterCard key={l.id} letter={l} today={today} onOpen={onOpen} />)}</ul>
    </section>
  )
}

export function SealedLetters({ letters, skies, today, canWrite }: { letters: Letter[]; skies: OpeningSky[]; today: string; canWrite: boolean }) {
  // A letter opened just now stays where it was, so it can be read in place.
  const [fresh, setFresh] = useState<string[]>([])
  const of = (s: ReturnType<typeof letterState>) => letters.filter((l) => (fresh.includes(l.id) ? 'ready' : letterState(l, today)) === s)
  return (
    <div className="space-y-8">
      <Group title="Ready to open" letters={of('ready')} today={today} onOpen={(id) => setFresh((f) => [...f, id])} />
      {canWrite ? <Composer skies={skies} today={today} /> : <p className="text-sm text-bone-muted">Your letters are here to open and keep. Sealing a new one comes with an active plan.</p>}
      <Group title="Still sealed" letters={of('sealed')} today={today} />
      <Group title="Opened" letters={of('open').reverse()} today={today} />
    </div>
  )
}
