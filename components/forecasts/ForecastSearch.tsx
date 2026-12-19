'use client'
import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Search } from 'lucide-react'
import { searchForecasts } from '@/app/(app)/forecasts/search'
import { pretty } from '@/lib/insights/memories'
import { ForecastDrawer } from './ForecastDrawer'

export function ForecastSearch() {
  const [show, toggle] = useState(false)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchForecasts>>>()
  async function run(q: string) {
    if (busy) return
    setQuery(q)
    setBusy(true)
    setResults(undefined)
    try {
      setResults(await searchForecasts(q.trim()))
    } catch {
      setResults({ error: 'Couldn’t search your library. Try again.' })
    } finally {
      setBusy(false)
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault()
    void run(query)
  }
  return (
    <>
      <button
        type="button"
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-3 text-sm text-moss-200 hover:bg-white/5"
        aria-haspopup="dialog"
        onClick={() => toggle(true)}
      >
        <Search size={16} />
        Search forecasts
      </button>
      {show && (
        <ForecastDrawer title="Search forecasts" close={() => toggle(false)}>
          <div className="grid gap-3">
            <p className="text-sm text-bone-muted">
              All dates · Creators, titles, notes and imported transcripts
            </p>
            <form onSubmit={submit} className="flex items-center gap-2">
              <input
                type="search"
                autoFocus
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-stone-900 px-3 text-base"
                aria-label="Search your forecast library"
                placeholder="Try “creative time”"
                value={query}
                readOnly={busy}
                onChange={(e) => {
                  setQuery(e.target.value)
                  setResults(undefined)
                }}
                minLength={2}
                maxLength={160}
                required
              />
              <button
                type="submit"
                disabled={busy || query.trim().length < 2}
                className="min-h-11 rounded-xl bg-leather-300 px-3 text-sm font-semibold text-stone-950 disabled:opacity-50"
              >
                Search
              </button>
            </form>
            {!busy && !results && (
              <div className="flex flex-wrap gap-2">
                {['Creative time', 'Work', 'Rest'].map((q) => (
                  <button
                    key={q}
                    className="min-h-11 rounded-full border border-border px-3 text-sm hover:bg-white/5"
                    onClick={() => run(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            <p role="status" className="text-sm text-bone-muted">
              {busy
                ? 'Searching all dates…'
                : !results
                  ? null
                  : 'error' in results
                    ? results.error
                    : !results.total
                      ? 'No matches. Try a shorter phrase or a creator’s name.'
                      : (results.total > results.hits.length
                          ? 'Showing ' + results.hits.length + ' of '
                          : '') +
                        results.total +
                        (results.total === 1 ? ' forecast' : ' forecasts')}
            </p>
            {results &&
              'hits' in results &&
              results.hits.map((h) => (
                <article
                  key={h.id}
                  className="min-w-0 rounded-2xl border border-border bg-stone-900/70 p-3 hover:border-leather-300/50"
                >
                  <Link href={h.href} prefetch={false} className="grid gap-1.5" onClick={() => toggle(false)}>
                    <span className="text-sm text-leather-200">{h.astrologer}</span>
                    <span className="text-xs text-bone-muted">
                      {h.cadence} · {pretty(h.starts)} – {pretty(h.ends)}
                    </span>
                    <h3 className="font-display text-xl leading-tight">{h.title}</h3>
                    <span className="text-xs text-moss-200">
                      {h.label}
                      {h.related ? ' · Related word' : ''}
                    </span>
                    {h.snippet && (
                      <p className="text-sm leading-6">
                        {h.snippet.before}
                        <mark className="rounded bg-leather-300/25 text-leather-100">{h.snippet.word}</mark>
                        {h.snippet.after}
                      </p>
                    )}
                    <span className="py-1 text-sm text-moss-200">Open forecast →</span>
                  </Link>
                  {h.original && (
                    <a
                      href={h.original}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1 text-sm text-violet-200 hover:underline"
                    >
                      {h.video ? 'Watch on YouTube' : 'Original source'}
                      {h.time ? (h.timed ? ' · ' : ' · saved at ') + h.time : ''}
                      <ArrowUpRight size={15} />
                    </a>
                  )}
                </article>
              ))}
          </div>
        </ForecastDrawer>
      )}
    </>
  )
}
