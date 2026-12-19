'use client'
import Link from 'next/link'
import { useState, useTransition } from 'react'
import { changeForecast } from '@/app/(app)/forecasts/actions'
import { passageAction } from '@/app/(app)/forecasts/passages'
import { outcomes, verdict, type Outcome } from '@/lib/forecasts/reviews'
import { passages, type PassageReview } from '@/lib/forecasts/passages'
import type { Source } from '@/lib/forecasts/compare'
import { pretty } from '@/lib/insights/memories'
import { hub, type Item } from '@/lib/connections/model'
const btn =
  'min-h-11 rounded-full border border-border px-4 py-2 text-sm text-moss-200 disabled:opacity-50 aria-pressed:border-moss-300 aria-pressed:bg-moss-900/50'
const field = 'mt-1 block w-full min-w-0 rounded-xl border border-border bg-stone-950 p-3 text-base'
const small = 'text-xs leading-5 text-bone-muted'
export function ForecastReview({
  source: s,
  onSave,
  memories = [],
}: {
  source: Source
  onSave?: () => void
  memories?: Item[]
}) {
  const [busy, start] = useTransition(),
    [status, say] = useState('')
  const [show, reveal] = useState(false)
  const [historyRows, load] = useState<PassageReview[]>()
  const [moment, linked] = useState('')
  const [extra, showExtra] = useState('')
  const [passage, pick] = useState('')
  const [whole, write] = useState(s.reflection)
  const [single, reflect] = useState('')
  const [wholeVerdict, rate] = useState<Outcome | null>(s.outcome ?? null)
  const [singleVerdict, assess] = useState<Outcome | null>(null)
  const history = [...(s.forecast_reviews ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const [query, search] = useState('')
  const [limit, more] = useState(10)
  const hasText = !!s.note.trim()
  const lines = show
    ? passages(s.note).filter((line) => line.toLowerCase().includes(query.trim().toLowerCase()))
    : []
  const current = passage ? single : whole
  const [chooseMemory, promptMemory] = useState(false)
  function run(fn: () => Promise<void>) {
    start(async () => {
      say('')
      try {
        await fn()
      } catch {
        say('Unable to confirm. Refresh and check your history.')
      }
    })
  }
  function act(c: Parameters<typeof passageAction>[0]) {
    run(async () => {
      const r = await passageAction(c)
      if (r.error) {
        say(r.error)
        return
      }
      if (r.history) load(r.history)
      if (r.moment) linked(r.moment)
      if (c.op === 'delete') say('Passage review deleted.')
      if (c.op === 'save') {
        say('Passage review saved privately. The whole forecast review stays separate.')
        reflect('')
        assess(null)
      }
    })
  }
  function submit(clear = false) {
    if (passage && !clear) {
      act({ op: 'save', id: s.id, passage, reflection: single, outcome: singleVerdict })
      return
    }
    run(async () => {
      const error = await changeForecast(
        clear
          ? { op: 'clearReviews', id: s.id }
          : { op: 'reflect', id: s.id, outcome: wholeVerdict, reflection: whole },
      )
      if (error) {
        say(error)
        return
      }
      if (clear) {
        write('')
        rate(null)
        say('Whole forecast history cleared.')
      } else {
        say('Private review saved.')
        reveal(true)
        onSave?.()
      }
    })
  }
  function select(next: string) {
    if (passage === next) return
    if (passage && (single || singleVerdict) && !confirm('Discard this unsaved passage review?')) return
    pick(next)
    reflect('')
    assess(null)
    say('')
  }
  return (
    <div className="grid min-w-0 gap-3 rounded-xl bg-stone-950/50 p-3 [overflow-wrap:anywhere]">
      <form
        className="grid min-w-0 gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          <label className="text-sm">
            {passage ? '1 · What happened for this passage?' : '1 · What happened in your life?'}
            <textarea
              className={field}
              maxLength={4000}
              rows={3}
              value={current}
              placeholder="Start with what you remember."
              onChange={(e) => (passage ? reflect : write)(e.target.value)}
            />
          </label>
          {!!memories.length && (
            <div className="grid min-w-0 gap-2">
              <button
                type="button"
                className={btn}
                aria-expanded={chooseMemory}
                onClick={() => promptMemory(!chooseMemory)}
              >
                {chooseMemory ? 'Close memories' : 'Use a memory · ' + memories.length}
              </button>
              {chooseMemory && (
                <>
                  <p className={small}>
                    Tap a memory to add its date and title to your private draft. You can edit it before
                    saving.
                  </p>
                  <div className="grid max-h-48 gap-1 overflow-auto">
                    {memories.map((i) => {
                      const line = pretty(i.day!) + ' · ' + i.label
                      const draft = current ? current + '\n' + line : line
                      const included = current.split('\n').includes(line)
                      return (
                        <button
                          key={i.key}
                          className={btn + ' !rounded-xl text-left'}
                          type="button"
                          disabled={included || draft.length > 4000}
                          onClick={() => {
                            ;(passage ? reflect : write)(draft)
                            promptMemory(false)
                          }}
                        >
                          <span className="block text-xs text-bone-muted">
                            {pretty(i.day!)}
                            {included
                              ? ' · In draft'
                              : draft.length > 4000
                                ? ' · Not enough space in draft'
                                : ''}
                          </span>
                          {i.label}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          )}
          {hasText && (
            <>
              <button className={btn} type="button" aria-expanded={show} onClick={() => reveal(!show)}>
                {show ? 'Hide forecast text' : '2 · Revisit forecast text'}
              </button>
              {show && (
                <div className="grid min-w-0 gap-2">
                  <p className={small}>
                    {s.origin === 'import' ? 'Imported forecast text' : 'Saved forecast text'} ·{' '}
                    {s.astrologer}
                  </p>
                  <p className={small}>
                    Choose the whole forecast or one passage. Each has a separate review.
                  </p>
                  <button type="button" className={btn} aria-pressed={!passage} onClick={() => select('')}>
                    Whole forecast
                  </button>
                  <div className="grid max-h-52 min-w-0 gap-2 overflow-auto">
                    <input
                      type="search"
                      className={field}
                      aria-label="Find a passage"
                      placeholder="Find a passage"
                      value={query}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.preventDefault()
                      }}
                      onChange={(e) => {
                        search(e.target.value)
                        more(10)
                      }}
                    />
                    {!lines.length && <p>No matching passages.</p>}
                    {lines.slice(0, limit).map((line) => (
                      <button
                        key={line}
                        type="button"
                        className={btn + ' !rounded-xl text-left whitespace-pre-wrap'}
                        aria-pressed={passage === line}
                        onClick={() => select(line)}
                      >
                        {line}
                      </button>
                    ))}
                    {lines.length > limit && (
                      <button className={btn} type="button" onClick={() => more(limit + 10)}>
                        More passages
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          {passage && (
            <div className="grid gap-1 text-sm">
              <strong>Reviewing this passage</strong>
              <blockquote className="border-l-2 border-moss-300 pl-2">{passage}</blockquote>
              <p className={small}>Your whole forecast draft stays separate.</p>
              <button className={btn} type="button" onClick={() => select('')}>
                Return to whole forecast
              </button>
            </div>
          )}
          <fieldset className="flex min-w-0 flex-wrap gap-2 text-sm">
            <legend className="mb-2">
              {hasText ? '3' : '2'} · How did {passage ? 'this passage' : 'the whole forecast'} compare?
            </legend>
            {[null, ...outcomes].map((o) => (
              <button
                type="button"
                key={o ?? 'only'}
                className={btn + ' aria-pressed:bg-moss-900 aria-pressed:text-moss-200'}
                aria-pressed={(passage ? singleVerdict : wholeVerdict) === o}
                onClick={() => (passage ? assess : rate)(o)}
              >
                {o ? verdict[o] : 'Reflection only'}
              </button>
            ))}
          </fieldset>
          <p className={small}>
            Add any surprises to your reflection above.{' '}
            {passage
              ? 'Passage reviews are private and do not change reminders.'
              : 'Private to you. “Too early” brings this back in seven days unless you chose a later date.'}
          </p>
          <button className={btn}>
            {passage ? 'Save passage review' : onSave ? 'Save review and reveal forecast' : 'Save review'}
          </button>
        </fieldset>
      </form>
      {status && (
        <p role="status" className="text-sm text-leather-200">
          {status}
        </p>
      )}
      <div>
        <button
          type="button"
          className={btn}
          aria-pressed={extra === 'discovery'}
          onClick={() => showExtra(extra === 'discovery' ? '' : 'discovery')}
        >
          {hasText ? '4' : '3'} · Save a discovery
        </button>
        <div hidden={extra !== 'discovery'}>
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              act({ op: 'discovery', id: s.id, title: String(new FormData(e.currentTarget).get('title')) })
            }}
          >
            <label className="text-sm">
              What do you want to remember?
              <input required name="title" className={field} maxLength={180} disabled={!!moment || busy} />
            </label>
            <p className={small}>
              Only this sentence becomes a linked observation in Connections and your year in review. Reviews
              stay private. The observation survives deleting the forecast.
            </p>
            {moment ? (
              <Link className="text-moss-200" href={hub('moment:' + moment)}>
                Open saved discovery →
              </Link>
            ) : (
              <button className={btn} disabled={busy}>
                Add to Connections
              </button>
            )}
          </form>
        </div>
      </div>
      {!!history.length && (
        <div>
          <button
            type="button"
            className={btn}
            aria-pressed={extra === 'history'}
            onClick={() => showExtra(extra === 'history' ? '' : 'history')}
          >
            Whole forecast history ({history.length})
          </button>
          <div hidden={extra !== 'history'}>
            <div className="max-h-64 overflow-auto">
              {history.map((h) => (
                <div key={h.id} className="border-t border-border py-3 text-sm">
                  <strong>
                    {h.reviewed_on ?? 'Earlier reflection'} · {h.outcome ? verdict[h.outcome] : 'Reflection'}
                  </strong>
                  <p className="whitespace-pre-wrap">{h.reflection}</p>
                </div>
              ))}
            </div>
            <button
              className="min-h-11 text-sm underline"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    'Permanently delete the whole forecast review history? Passage reviews and saved text stay.',
                  )
                )
                  submit(true)
              }}
            >
              Clear whole forecast history
            </button>
          </div>
        </div>
      )}
      <button
        className={btn}
        aria-expanded={!!historyRows}
        disabled={busy}
        onClick={() => (historyRows ? load(undefined) : act({ op: 'history', id: s.id }))}
      >
        {historyRows ? 'Hide passage history (' + historyRows.length + ')' : 'View passage history'}
      </button>
      {historyRows && (
        <div className="max-h-64 overflow-auto text-sm">
          {!historyRows.length && <p>No passage reviews yet.</p>}
          {historyRows.map((h) => (
            <div key={h.id} className="border-t border-border py-3">
              <strong>
                {h.reviewed_on} · {h.outcome ? verdict[h.outcome] : 'Reflection'}
              </strong>
              <blockquote className="my-1 border-l-2 border-moss-300 pl-2">{h.passage}</blockquote>
              <p className="whitespace-pre-wrap">{h.reflection}</p>
              <button
                disabled={busy}
                className="min-h-11 underline"
                onClick={() => {
                  if (confirm('Permanently delete this passage review?'))
                    act({ op: 'delete', id: s.id, review: h.id })
                }}
              >
                Delete passage review
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
