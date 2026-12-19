'use client'
import { useId, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Plus, Eye, HelpCircle, Flag, MoonStar, BookMarked } from 'lucide-react'
import { hub, kinds } from '@/lib/connections/model'
import { updateConnections } from '@/app/(app)/insights/connections/actions'
const panel = 'min-w-0 rounded-3xl border border-border bg-stone-900 p-5 sm:p-6'
const field = 'block w-full rounded-xl border border-border bg-stone-950 px-3 py-3 text-base text-bone'
const button =
  'inline-flex items-center justify-center gap-2 rounded-full border border-leather-300/40 px-4 py-3 text-sm text-leather-200 hover:bg-leather-300/10 disabled:opacity-50'
const primary = button + ' bg-leather-300 !text-stone-950 hover:!bg-leather-200'

export function CaptureMoment({
  today,
  onCreated,
  transit,
  compact = false,
  inline = false,
  comparison,
}: {
  onCreated?: () => void
  today?: string
  transit?: string
  compact?: boolean
  inline?: boolean
  comparison?: { starts: string; ends: string }
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  const [pending, start] = useTransition()
  const [date, setDate] = useState(today)
  const [open, setOpen] = useState(false)
  const [message, say] = useState('')
  const [saved, setSaved] = useState('')
  const router = useRouter()
  const title = transit ? 'Save transit' : inline || comparison ? 'Record a moment' : 'Quick capture'
  function save(c: Extract<Parameters<typeof updateConnections>[0], { op: 'capture' }>) {
    start(async () => {
      try {
        const r = await updateConnections(c)
        if (!r.id) {
          say(r.error ?? 'Please try again.')
          return
        }
        const url = hub('moment:' + r.id)
        if (inline) {
          ref.current?.close()
          onCreated?.()
          router.push(url)
        } else setSaved(url)
      } catch {
        say('Could not confirm the save. Check your library before trying again.')
      }
    })
  }
  return (
    <>
      <button
        type="button"
        aria-label={title}
        title={title}
        className={
          inline || comparison ? primary : transit ? 'text-sm text-moss-200 underline' : button + ' w-full'
        }
        onClick={() => {
          const now = new Date()
          setDate(
            today ?? new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
          )
          say('')
          setSaved('')
          setOpen(true)
          ref.current?.showModal()
        }}
      >
        <Plus size={15} className="inline" />
        {!compact && title}
      </button>
      <dialog
        aria-labelledby={label}
        ref={ref}
        onCancel={(e) => {
          if (pending) e.preventDefault()
        }}
        onClose={() => setOpen(false)}
        className="m-auto max-h-[90dvh] overflow-auto w-[min(92vw,36rem)] rounded-3xl bg-stone-900 p-4 text-bone backdrop:bg-black/70"
      >
        <h2 id={label} className="p-2 font-display text-2xl">
          {saved ? 'Moment saved' : title}
        </h2>
        {!open ? null : saved ? (
          <div className="flex flex-wrap gap-3 p-3">
            {comparison && (
              <p className="w-full text-sm">
                You can connect this moment to any saved forecast covering its date.
              </p>
            )}
            <button onClick={() => ref.current?.close()} className={comparison ? primary : button}>
              {comparison ? 'Back to comparison' : 'Stay here'}
            </button>
            <Link href={saved} onClick={() => ref.current?.close()} className={comparison ? button : primary}>
              {comparison ? 'Open Connections →' : 'Connect it →'}
            </Link>
          </div>
        ) : (
          <>
            <p className="px-2 pb-4 text-sm text-bone-muted">
              This appears in your personal Connections library and year in review.
            </p>
            <form
              className={panel + ' grid gap-4 sm:grid-cols-2'}
              onSubmit={(e) => {
                e.preventDefault()
                const d = new FormData(e.currentTarget)
                save({
                  op: 'capture',
                  title: String(d.get('title')),
                  kind: d.get('kind') as (typeof kinds)[number],
                  day: String(d.get('day')),
                  energy: Number(d.get('energy')) || null,
                })
              }}
            >
              <label className="sm:col-span-2">
                What do you want to remember?
                <input
                  autoFocus
                  name="title"
                  defaultValue={transit}
                  required
                  maxLength={180}
                  className={field}
                  placeholder="I decided to start my own practice"
                />
              </label>
              <fieldset className="grid gap-2 sm:col-span-2">
                <legend className="mb-2">What happened?</legend>
                <div className="grid gap-2 sm:grid-cols-2">
                  {kinds.map((k, i) => {
                    if (comparison && ['Question', 'Chapter'].includes(k)) return null
                    const Icon = [Eye, HelpCircle, Flag, MoonStar, BookMarked][i]
                    return (
                      <label
                        key={k}
                        className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 p-2 text-sm has-[:checked]:border-moss-200 has-[:checked]:bg-moss-300/10"
                      >
                        <input
                          type="radio"
                          name="kind"
                          value={k}
                          defaultChecked={k === (transit ? 'Transit' : 'Observation')}
                          className="accent-teal-300"
                        />
                        <Icon size={17} />
                        <span>
                          {
                            [
                              'I realized something',
                              'I’m wondering',
                              'I reached a milestone',
                              'I noticed a transit',
                              'A chapter begins',
                            ][i]
                          }
                          <span className="block text-xs text-bone-muted">{k}</span>
                        </span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
              <label>
                Date
                <input
                  type="date"
                  required
                  name="day"
                  min={comparison?.starts}
                  max={comparison?.ends}
                  defaultValue={date}
                  className={field + ' min-w-0 [color-scheme:dark]'}
                />
              </label>
              <label>
                Energy
                <select name="energy" className={field}>
                  <option value="">Skip this check-in</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? '· Low' : n === 5 ? '· High' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex items-end gap-3">
                <button disabled={pending} className={primary}>
                  Save moment
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className={button}
                  onClick={() => ref.current?.close()}
                >
                  Cancel
                </button>
              </div>
            </form>

            <p role="status">{pending ? 'Saving…' : message}</p>
          </>
        )}
      </dialog>
    </>
  )
}
