'use client'
import { SourceCredit } from './SourceCredit'
import { ForecastReview } from './ForecastReview'
import Link from 'next/link'
import { useState, useTransition, useRef, useEffect } from 'react'
import { MemoryCard } from '@/components/shared/MemoryCard'
import { kind, labels, hub, type Item } from '@/lib/connections/model'
import { pretty } from '@/lib/insights/memories'

import { changeForecast } from '@/app/(app)/forecasts/actions'
import { updateConnections } from '@/app/(app)/insights/connections/actions'

import { perspective, tagsIn, type Source, type compareDay } from '@/lib/forecasts/compare'

const btn =
  'rounded-full border border-border px-4 py-2 text-sm hover:bg-white/5 disabled:opacity-50 min-h-11'
const field = 'block mt-2 w-full min-w-0 rounded-xl border border-border bg-stone-950 p-3 text-base text-bone'
type Card = ReturnType<typeof compareDay>['cards'][number]
type SkyDay = { day: string; title: string; prompt: string; key?: string }
function signature(i: Item) {
  const label = i.label
    .normalize('NFC')
    .toLowerCase()
    .replace(/^[^·]{1,25} · /, '')
    .replace(/\s+/gu, ' ')
    .trim()
  return i.day && label ? i.day + '|' + label : i.key
}
function ForecastText({ source: s, offset }: { source: Source; offset?: number }) {
  const imported = s.origin === 'import'
  const topics = [...tagsIn(s.note, imported)]
  const [topic, pick] = useState('')
  const active = topics.includes(topic) ? topic : ''
  const matched =
    offset !== undefined && Number.isInteger(offset) && offset >= 0 && offset < s.note.length
      ? offset
      : undefined
  const highlight = useRef<HTMLElement>(null)
  useEffect(() => {
    const marker = highlight.current
    const box = marker?.parentElement
    if (marker && box) box.scrollTop = Math.max(0, marker.offsetTop - box.clientHeight / 3)
  }, [matched, s.note, active])
  const tail = matched === undefined ? '' : s.note.slice(matched)
  const word = tail.match(/^[\p{L}\p{M}\p{N}_-]+/u)?.[0] ?? [...tail.slice(0, 2)][0] ?? ''
  return (
    <>
      {!!topics.length && (
        <div
          className="flex max-h-28 flex-wrap gap-1 overflow-auto"
          role="group"
          aria-label="Forecast topics"
        >
          {['', ...topics].map((t) => (
            <button
              key={t}
              aria-pressed={t === active}
              className="min-h-10 rounded-full border border-white/10 px-3 text-sm capitalize aria-pressed:bg-leather-300/15 aria-pressed:text-leather-200"
              onClick={() => pick(t)}
            >
              {t.replace(/[_-]+/g, ' ') || 'Full text'}
            </button>
          ))}
        </div>
      )}
      {active ? (
        <div key={active} className="grid max-h-72 gap-3 overflow-auto">
          {perspective(s.note, active, imported)
            .split('\n')
            .map((line, index) => (
              <blockquote key={index} className="border-l-2 border-leather-300/60 pl-3 text-sm leading-6">
                {line}
              </blockquote>
            ))}
        </div>
      ) : (
        <p tabIndex={0} className="relative whitespace-pre-wrap max-h-72 overflow-auto text-sm leading-6">
          {matched === undefined ? (
            s.note
          ) : (
            <>
              {s.note.slice(0, matched)}
              <mark ref={highlight} className="rounded bg-leather-200 text-stone-950">
                {word}
              </mark>
              {tail.slice(word.length)}
            </>
          )}
        </p>
      )}
    </>
  )
}
function LifeTimeline({ items, skyDays }: { items: Item[]; skyDays: SkyDay[] }) {
  const [all, showAll] = useState(false)
  const shown = all ? items : items.slice(0, 4)
  const dates = Array.from(new Set(shown.map((i) => i.day)))
  return (
    <section>
      <h4 className="mb-2 text-moss-200">My saved connections · {items.length}</h4>
      <ol className="grid gap-4 border-l border-moss-300/25 pl-3">
        {dates.map((day) => {
          const sky = day ? skyDays.filter((s) => s.day === day) : []
          return (
            <li key={day ?? 'undated'} className="relative grid min-w-0 gap-2">
              <span aria-hidden className="absolute -left-[17px] top-1 size-2 rounded-full bg-moss-300" />
              <p className="text-xs text-moss-200">{day ? pretty(day) : 'Other connections'}</p>
              {shown
                .filter((i) => i.day === day)
                .map((i) => (
                  <MemoryCard
                    key={i.key}
                    compact
                    title={i.label}
                    source={
                      kind(i.key) === 'moment' ? (i.detail ?? 'Moment') : (labels[kind(i.key)] ?? 'Link')
                    }
                    href={hub(i.key)}
                    openLabel="See connections"
                  />
                ))}
              {!!sky.length && (
                <details className="rounded-xl bg-violet-300/5 px-3 text-sm">
                  <summary className="cursor-pointer py-3 text-violet-200">
                    My chart that day · {sky.length}
                  </summary>
                  {sky.map((t, i) => (
                    <div key={t.key ?? i} className="grid gap-1 border-t border-white/10 py-3">
                      <p className="text-violet-200">{t.title}</p>
                      <p>{t.prompt}</p>
                      {t.key && (
                        <Link
                          className="py-1 text-moss-200"
                          href={'/insights/research?type=aspect&key=' + encodeURIComponent(t.key)}
                        >
                          Study this influence →
                        </Link>
                      )}
                    </div>
                  ))}
                </details>
              )}
            </li>
          )
        })}
      </ol>
      {items.length > 4 && (
        <button className={btn + ' mt-3'} onClick={() => showAll(!all)}>
          {all ? 'Show fewer' : 'Show all ' + items.length + ' connections'}
        </button>
      )}
    </section>
  )
}

export function ComparisonCard({
  source: s,
  linked,
  choices,
  suggestions: candidates,
  review = false,
  skyDays = [],
  today,
  initialSearch,
}: Card & { review?: boolean; skyDays?: SkyDay[]; today?: string; initialSearch?: number }) {
  const ordered = [...linked].sort((a, b) => (a.day ?? '9999').localeCompare(b.day ?? '9999'))
  const seen = new Set(ordered.map(signature))
  const suggestions = candidates.filter(({ item }) => {
    const name = signature(item)
    if (seen.has(name)) return false
    seen.add(name)
    return true
  })
  const used = new Set<string>()
  const memories = [...ordered, ...choices].filter((i) => {
    if (
      !i.day ||
      (today && i.day > today) ||
      !['entry', 'moment', 'capture'].includes(kind(i.key)) ||
      ['Study', 'Constellation', 'Chapter', 'Question'].includes(i.detail ?? '')
    )
      return false
    const name = signature(i)
    if (used.has(name)) return false
    used.add(name)
    return true
  })
  const [suggest, expand] = useState(false)
  const [linking, showPicker] = useState(false)
  const [busy, start] = useTransition()
  const [status, set] = useState('')
  const key = 'forecast:' + s.id
  const [editing, edit] = useState<'note' | null>(null)
  const [query, search] = useState('')
  const [choice, select] = useState('')
  const filtered = choices.filter((i) =>
    [i.day, i.label, i.detail].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
  )
  const [show, reveal] = useState(true)
  const [tab, change] = useState(review ? 'Reflect' : 'Forecast')
  function save(work: () => Promise<string | null>, success: string) {
    start(async () => {
      set('')
      try {
        const error = await work()
        if (!error) edit(null)
        set(error || success)
      } catch {
        set('Could not confirm your change. Refresh before retrying.')
      }
    })
  }
  return (
    <article
      id={'forecast-' + s.id}
      className="grid min-w-0 scroll-mt-20 content-start gap-4 rounded-3xl border border-border bg-stone-900 p-5 [overflow-wrap:anywhere] target:border-moss-300"
    >
      <div className="text-xs font-semibold tracking-wide text-leather-200">
        {s.cadence} · {pretty(s.starts)} – {pretty(s.ends)}
      </div>
      <SourceCredit source={s} />
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-950 p-1">
        {['Forecast', 'My life', 'Reflect'].map((t) => (
          <button
            key={t}
            className="min-h-11 rounded-lg text-sm aria-pressed:bg-moss-900 aria-pressed:text-moss-200"
            aria-pressed={tab === t}
            onClick={() => change(t)}
          >
            {t}
          </button>
        ))}
      </div>
      <div hidden={tab !== 'Reflect'}>
        <ForecastReview source={s} memories={memories} />
      </div>
      <div hidden={tab !== 'Forecast'}>
        <div className="grid gap-3">
          <h4 className="font-semibold">
            {s.origin === 'import'
              ? 'Imported forecast'
              : s.origin === 'note'
                ? 'Private note'
                : 'Saved forecast text'}
          </h4>
          {editing ? (
            <form
              className="grid gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                const note = String(new FormData(e.currentTarget).get('text'))
                save(() => changeForecast({ op: 'note', id: s.id, note }), 'Private note saved.')
              }}
            >
              <label>
                Private note · add #work or another topic to compare
                <textarea
                  className={field}
                  name="text"
                  maxLength={4000}
                  defaultValue={s.note}
                  rows={4}
                  placeholder="#work Look for an opening"
                />
              </label>
              <button className={btn} disabled={busy}>
                Save note
              </button>
              <button type="button" disabled={busy} onClick={() => edit(null)}>
                Cancel
              </button>
            </form>
          ) : (
            <>
              {s.note && (
                <button className={btn} aria-expanded={show} onClick={() => reveal(!show)}>
                  {show ? 'Hide text' : 'Read saved text'}
                </button>
              )}
              {show && s.note && <ForecastText source={s} offset={initialSearch} />}
              {s.origin !== 'import' && (show || !s.note) && (
                <button
                  className={btn}
                  onClick={() => {
                    reveal(true)
                    edit('note')
                  }}
                >
                  {s.note ? 'Edit' : 'Add'} note
                </button>
              )}
            </>
          )}
          {!s.note && <p className="text-sm text-bone-muted">No saved text yet.</p>}
        </div>
      </div>
      <div hidden={tab !== 'My life'}>
        <div className="grid gap-3">
          {!suggestions.length && !linked.length && !choices.length && (
            <p>No memories to link for these dates yet.</p>
          )}
          {!!ordered.length && <LifeTimeline items={ordered} skyDays={skyDays} />}
          {!!suggestions.length && (
            <section>
              <button className={btn} aria-expanded={suggest} onClick={() => expand(!suggest)}>
                Suggested connections · {suggestions.length} {suggest ? '−' : '+'}
              </button>
              {suggest &&
                suggestions.map(({ item, reason }) => (
                  <div key={item.key} className="grid gap-2 border-t border-border py-3 text-sm">
                    <span>
                      {item.label}
                      {item.day && ' · ' + pretty(item.day)}
                    </span>
                    <span className="text-bone-muted">{reason}</span>
                    <button
                      className={btn}
                      disabled={busy || !!editing}
                      onClick={() =>
                        save(async () => {
                          const r = await updateConnections({ op: 'connect', a: key, b: item.key })
                          return r.error ?? null
                        }, 'Connection saved.')
                      }
                    >
                      Connect →
                    </button>
                  </div>
                ))}
            </section>
          )}
          {choices.length > 0 && (
            <section>
              <button className={btn} aria-expanded={linking} onClick={() => showPicker(!linking)}>
                Link a memory · {choices.length} available {linking ? '−' : '+'}
              </button>
              {linking && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    const b = String(new FormData(e.currentTarget).get('record'))
                    save(async () => {
                      const result = await updateConnections({ op: 'connect', a: key, b })
                      return result.error ?? null
                    }, 'Connected to your record.')
                  }}
                  className="grid gap-3"
                >
                  <input
                    type="search"
                    className={field}
                    value={query}
                    aria-label="Search eligible memories"
                    placeholder="Search these memories"
                    onChange={(e) => {
                      search(e.target.value)
                      select('')
                    }}
                  />
                  <fieldset className="grid min-w-0 max-h-52 overflow-auto">
                    <legend className="text-sm text-bone-muted">Choose a memory from these dates</legend>
                    {filtered.map((i) => (
                      <label
                        className="flex cursor-pointer items-center gap-2 border-t border-border py-2 text-sm"
                        key={i.key}
                      >
                        <input
                          required
                          name="record"
                          type="radio"
                          checked={i.key === choice}
                          value={i.key}
                          onChange={() => select(i.key)}
                        />
                        <span>
                          <span className="block text-xs text-moss-200">
                            {i.day && pretty(i.day)} ·{' '}
                            {kind(i.key) === 'moment' ? i.detail : labels[kind(i.key)]}
                          </span>
                          {i.label}
                        </span>
                      </label>
                    ))}
                    {!filtered.length && <span>No matching records</span>}
                  </fieldset>
                  <button
                    className={btn}
                    disabled={busy || !!editing || !filtered.some((i) => i.key === choice)}
                  >
                    Connect record
                  </button>
                </form>
              )}
            </section>
          )}
        </div>
      </div>
      {status && (
        <p role="status" className="text-sm text-leather-200">
          {status}
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-3 text-sm text-moss-200">
        <Link href={hub(key)}>Manage connections →</Link>
        <Link href={'/forecasts?open=' + s.id + '#forecast-' + s.id}>Library →</Link>
      </div>
    </article>
  )
}
