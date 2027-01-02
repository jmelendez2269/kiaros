'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { periods, type Period } from '@/lib/forecasts/model'
import { forecastHref, guessSpan, type Span } from '@/lib/forecasts/topics'
import { parseYouTubeVideoId } from '@/lib/forecasts/youtube'
import { ERROR_CLASS, INPUT_CLASS, PRIMARY_BUTTON, QUIET_BUTTON, landedHref, send } from './client'
import { TranscriptInput, type KeptFile } from './TranscriptInput'

async function keepFiles(forecastId: string, files: KeptFile[]): Promise<string | null> {
  for (const item of files) {
    const body = new FormData()
    body.set('file', item.file)
    const res = await fetch(`/api/forecasts/${forecastId}/files`, { method: 'POST', body })
    const json = (await res.json().catch(() => null)) as { success?: boolean; error?: string } | null
    if (!res.ok || !json?.success) return json?.error ?? 'The file could not be kept with this forecast.'
  }
  return null
}

export type SavedForecast = { id: string; title: string; astrologer: string; read: boolean; problem?: string }

/**
 * Add a forecast: the link fills in title and astrologer, then the transcript is read.
 * With `onSaved` the form stays on the page and reports what it saved.
 */
export function FollowForecastForm({ today, plannerYear, startOpen, onSaved, onBusy }: { today: string; plannerYear: number; startOpen: boolean; onSaved?: (f: SavedForecast) => void; onBusy?: (busy: boolean) => void }) {
  const router = useRouter()
  const [open, setOpen] = useState(startOpen)
  const [url, setUrl] = useState('')
  const [ready, setReady] = useState(false)
  const [title, setTitle] = useState('')
  const [channelName, setChannel] = useState('')
  const [cadence, setCadence] = useState<Period>('Year')
  const [day, setDay] = useState(`${plannerYear}-01-01`)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<KeptFile[]>([])
  const [fromFile, setFromFile] = useState(false)
  const [busy, setBusy] = useState<'' | 'lookup' | 'save' | 'read'>('')
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const asked = useRef<string | null>(null)

  const applySpan = (s: Span) => { setCadence(s.cadence); setDay(s.starts) }

  async function lookup(link: string) {
    const id = parseYouTubeVideoId(link)
    if (!id) { setError("That doesn't look like a YouTube video link."); return }
    asked.current = id
    setBusy('lookup'); setError(null); setSaved(null)
    const r = await send<{ title: string; channelName: string; span: Span }>('/api/forecasts/lookup', 'POST', { url: link })
    if (asked.current !== id) return
    setBusy('')
    setReady(true)
    if (r.ok) { setTitle(r.data.title); setChannel(r.data.channelName); applySpan(r.data.span) }
    else { setTitle(''); setChannel(''); applySpan(guessSpan('', today, plannerYear)); setError(r.error + ' You can fill in the title and astrologer yourself.') }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!ready) return lookup(url)
    setBusy('save'); setError(null); onBusy?.(true)
    const r = await send<{ id: string; plan_year: number }>('/api/forecasts', 'POST', fromFile
      ? { title, channelName, cadence, day }
      : { url, title, channelName, cadence, day })
    if (!r.ok) { setBusy(''); onBusy?.(false); setError(r.error); return }
    const fileProblem = await keepFiles(r.data.id, files)
    if (onSaved) {
      const added: SavedForecast = { id: r.data.id, title: title.trim(), astrologer: channelName.trim(), read: false }
      if (fileProblem) added.problem = fileProblem
      if (text.trim()) {
        setBusy('read')
        const read = await send<{ moments: unknown[] }>(`/api/forecasts/${r.data.id}/reading`, 'POST', { transcript: text })
        if (read.ok && read.data.moments.length) added.read = true
        else added.problem = [fileProblem, read.ok ? 'No topics were found for those dates.' : read.error].filter(Boolean).join(' ')
      }
      setBusy(''); onBusy?.(false); setOpen(false); setReady(false); setFromFile(false); setUrl(''); setText(''); setFiles([]); asked.current = null
      onSaved(added)
      return
    }
    if (!text.trim()) {
      setBusy(''); onBusy?.(false)
      if (fileProblem) { setSaved(r.data.id); setError(fileProblem); return }
      router.push(forecastHref(r.data.id)); return
    }
    setBusy('read')
    const read = await send<{ moments: unknown[]; unreadTail: boolean }>(`/api/forecasts/${r.data.id}/reading`, 'POST', { transcript: text })
    setBusy('')
    if (fileProblem || !read.ok || !read.data.moments.length) {
      setSaved(r.data.id)
      setError(fileProblem ?? (read.ok ? 'No topics were found for those dates. Check the period this forecast covers.' : read.error))
      return
    }
    setOpen(false); setReady(false); setFromFile(false); setUrl(''); setText(''); setFiles([]); setSaved(null); asked.current = null
    router.push(landedHref(r.data.plan_year, r.data.id, read.data.unreadTail))
    router.refresh()
  }

  if (!open) return <button type="button" className={PRIMARY_BUTTON} onClick={() => setOpen(true)}>+ Add a forecast</button>
  const label = 'grid min-w-0 gap-1 text-sm text-bone'
  return (
    <form onSubmit={submit} aria-label="Add a forecast" className="grid max-w-2xl gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-bone">Add a forecast</h2>
        {(!startOpen || onSaved) && <button type="button" className="min-h-11 text-sm text-bone-muted" onClick={() => { setOpen(false); setFromFile(false); setReady(false) }}>Close</button>}
      </div>
      {!fromFile && (
        <label className={label}>
          YouTube link
          <input type="text" inputMode="url" autoComplete="off" placeholder="https://www.youtube.com/watch?v=…" value={url} className={INPUT_CLASS}
            onChange={(e) => {
              const v = e.target.value
              setUrl(v)
              const id = parseYouTubeVideoId(v)
              if (id && id !== asked.current && /youtu/.test(v)) void lookup(v)
              else if (!id) { setReady(false); asked.current = null; setBusy('') }
            }} />
        </label>
      )}
      {!ready && !fromFile && (
        <button type="button" className="justify-self-start text-sm text-bone-muted underline" onClick={() => { setFromFile(true); setReady(true); setUrl(''); setTitle(''); setChannel(''); setError(null) }}>
          Add a PDF or other file instead
        </button>
      )}
      {fromFile && (
        <button type="button" className="justify-self-start text-sm text-bone-muted underline" onClick={() => { setFromFile(false); setReady(false); setTitle(''); setChannel('') }}>
          Use a YouTube link instead
        </button>
      )}
      {busy === 'lookup' && <p role="status" className="text-sm text-bone-muted">Finding the title and the creator…</p>}
      {error && (
        <p role="alert" className={ERROR_CLASS}>
          {error} {saved && <a className="underline" href={forecastHref(saved)}>The forecast is saved. Open it →</a>}
        </p>
      )}
      {ready && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>Title<input required maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLASS} /></label>
            <label className={label}>Creator<input required maxLength={100} value={channelName} onChange={(e) => setChannel(e.target.value)} className={INPUT_CLASS} /></label>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div role="group" aria-label="This forecast covers" className="flex gap-2">
              {periods.map((p) => (
                <button key={p} type="button" aria-pressed={cadence === p}
                  className={QUIET_BUTTON + ' aria-pressed:border-leather-300 aria-pressed:bg-leather-500/30 aria-pressed:text-bone'}
                  onClick={() => { if (cadence === 'Year' && p !== 'Year') setDay(today); setCadence(p) }}>{p}</button>
              ))}
            </div>
            {cadence === 'Year' ? (
              <div role="group" aria-label="Year" className="flex gap-2">
                {Array.from(new Set([plannerYear - 1, plannerYear, Number(day.slice(0, 4))])).sort().map((y) => (
                  <button key={y} type="button" aria-pressed={day.startsWith(String(y))} onClick={() => setDay(`${y}-01-01`)}
                    className={QUIET_BUTTON + ' aria-pressed:border-leather-300 aria-pressed:text-bone'}>{y}</button>
                ))}
              </div>
            ) : (
              <label className={label}>{cadence === 'Week' ? 'Week starting' : 'Any day in that month'}
                <input type="date" required value={day} onChange={(e) => setDay(e.target.value)} className={INPUT_CLASS} />
              </label>
            )}
          </div>
          {onSaved ? (
            <details className="rounded-2xl border border-white/10 px-4 py-1">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm text-bone">Add the words or a file now (optional)</summary>
              <div className="pb-4 pt-2"><TranscriptInput value={text} onChange={setText} files={files} onFiles={setFiles} video={!fromFile} /></div>
            </details>
          ) : <TranscriptInput value={text} onChange={setText} files={files} onFiles={setFiles} video={!fromFile} />}
        </>
      )}
      <button type="submit" disabled={!!busy || (!fromFile && !url.trim()) || (fromFile && (!title.trim() || !channelName.trim()))} className={PRIMARY_BUTTON + ' justify-self-start'}>
        {busy === 'read' ? 'Reading… this can take a minute or two' : busy === 'save' ? 'Saving…' : !ready ? 'Continue' : text.trim() ? 'Place topics across my year' : 'Save and add the words later'}
      </button>
    </form>
  )
}

/** One click places a forecast already imported into the library. */
export function PlaceImportButton({ libraryId }: { libraryId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function place() {
    setBusy(true); setError('')
    const r = await send<{ forecastId: string; planYear: number; moments: unknown[]; unreadTail: boolean }>('/api/forecasts/place', 'POST', { libraryId })
    setBusy(false)
    if (!r.ok) return setError(r.error)
    if (!r.data.moments.length) return setError('No topics were found for this forecast’s dates.')
    router.push(landedHref(r.data.planYear, r.data.forecastId, r.data.unreadTail))
    router.refresh()
  }
  return (
    <div className="grid justify-items-start gap-2">
      <button type="button" className={QUIET_BUTTON} disabled={busy} onClick={place}>{busy ? 'Reading… up to a minute or two' : 'Place across my year'}</button>
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
    </div>
  )
}
