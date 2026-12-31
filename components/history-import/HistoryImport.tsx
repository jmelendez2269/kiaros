'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { SkyHeader } from '@/components/insights/HomeParts'
import { FEATURE_ACCENT, K } from '@/components/almanac'
import { BRAND } from '@/lib/brand'
import { historyImportCopy as copy, SOURCE_LABEL } from '@/lib/history-import/copy'
import {
  conversationsToPieces,
  listAiConversationsIncremental,
  parseHistoryFile,
  type ConversationPreview,
  type ParsedPiece,
} from '@/lib/history-import/parse'
import {
  BODY_MAX,
  BULK_REVIEW_MAX,
  CONVERSATION_UPLOAD_MAX,
  CONVERSATIONS_JSON_MAX_BYTES,
  CONVERSATIONS_ZIP_MAX_BYTES,
  FILE_MAX_BYTES,
  INBOX_BATCH_MAX,
  INBOX_PENDING_MAX,
  PHOTO_MAX_EDGE,
  TITLE_MAX,
  TURNING_POINTS_MAX,
} from '@/lib/history-import/limits'
import type { InboxItem, LifeStoryItem } from '@/lib/history-import/types'
import { isConversationsJson, readZipEntry } from '@/lib/history-import/zip'
import { isIsoDate } from '@/lib/history-import/dates'

const ACCENT = FEATURE_ACCENT.insights
const field =
  'block w-full rounded-xl border border-border bg-stone-950 px-3 py-3 text-base text-bone'
const button =
  'inline-flex items-center justify-center gap-2 rounded-full border border-leather-300/40 px-4 py-3 text-sm text-leather-200 hover:bg-leather-300/10 disabled:opacity-50'
const primary = button + ' bg-leather-300 !text-stone-950 hover:!bg-leather-200'

type TurningDraft = { date: string; title: string; body: string }

async function readError(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: unknown }
  return typeof data.error === 'string' ? data.error : fallback
}

async function downscalePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, PHOTO_MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
  return blob ?? file
}

export function HistoryImport({
  inbox,
  story,
  photosUsed,
  photoMonthlyMax,
  readingImportOn,
  memoryImportOn,
  timelineOn = false,
}: {
  inbox: InboxItem[]
  story: LifeStoryItem[]
  timelineOn?: boolean
  photosUsed: number
  photoMonthlyMax: number
  readingImportOn: boolean
  memoryImportOn: boolean
}) {
  const router = useRouter()
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [points, setPoints] = useState<TurningDraft[]>([{ date: today, title: '', body: '' }])
  const [conversations, setConversations] = useState<ConversationPreview[]>([])
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const [query, setQuery] = useState('')
  const [progress, setProgress] = useState<string | null>(null)
  const [selected, setSelected] = useState<Record<string, boolean>>({})

  async function refresh() {
    router.refresh()
  }

  async function enqueue(pieces: ParsedPiece[]) {
    const ready = pieces
      .filter((p) => p.body.trim())
      .map((p) => ({
        title: p.title,
        body: p.body.slice(0, BODY_MAX),
        date: p.date && isIsoDate(p.date) ? p.date : null,
        source: p.source,
        authorKind: p.authorKind,
        transcript: p.transcript ?? null,
      }))
    if (ready.length === 0) {
      setError(copy.errors.parse)
      return
    }
    const room = Math.max(0, INBOX_PENDING_MAX - inbox.length)
    const sending = ready.slice(0, room)
    const leftOut = ready.slice(room).map((p) => p.title || p.body.slice(0, 40))
    if (sending.length === 0) {
      setError(`${copy.errors.leftover} ${leftOut.join(', ')}`)
      return
    }
    setBusy(true)
    setError(null)
    setProgress(null)
    try {
      let added = 0
      let skipped = 0
      const serverLeft: string[] = []
      for (let i = 0; i < sending.length; i += INBOX_BATCH_MAX) {
        const batch = sending.slice(i, i + INBOX_BATCH_MAX)
        setProgress(`Sending ${Math.min(i + batch.length, sending.length)} of ${sending.length}`)
        const res = await fetch('/api/history-import/inbox', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ pieces: batch }),
        })
        if (!res.ok) {
          setError(await readError(res, copy.errors.save))
          return
        }
        const data = (await res.json()) as { added: number; skipped: number; leftOut?: string[] }
        added += data.added
        skipped += data.skipped
        if (data.leftOut?.length) serverLeft.push(...data.leftOut)
      }
      const omitted = [...leftOut, ...serverLeft]
      const base = added
        ? `${added} ${added === 1 ? 'piece is' : 'pieces are'} in the review inbox.`
        : skipped
          ? 'Those pieces were already in the inbox.'
          : 'Nothing new was added.'
      setNotice(omitted.length ? `${base} ${copy.errors.leftover} ${omitted.join(', ')}` : base)
      await refresh()
    } catch {
      setError(copy.errors.save)
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return
    setError(null)
    setConversations([])
    setPicked({})
    const file = files[0]
    const name = file.name.toLowerCase()
    try {
      if (name.endsWith('.zip')) {
        if (file.size > CONVERSATIONS_ZIP_MAX_BYTES) {
          setError(copy.errors.tooLarge)
          return
        }
        const json = await readZipEntry(new Uint8Array(await file.arrayBuffer()), isConversationsJson)
        if (!json) {
          setError(copy.errors.zip)
          return
        }
        if (json.data.byteLength > CONVERSATIONS_JSON_MAX_BYTES) {
          setError(copy.errors.tooLarge)
          return
        }
        const text = new TextDecoder().decode(json.data)
        const listed = listAiConversationsIncremental(text)
        if (!listed.conversations.length) {
          setError(copy.errors.parse)
          return
        }
        setConversations(listed.conversations)
        if (listed.truncated) setNotice(copy.errors.tooLarge)
        return
      }
      const limit = name.endsWith('.json') ? CONVERSATIONS_JSON_MAX_BYTES : FILE_MAX_BYTES
      if (file.size > limit) {
        setError(copy.errors.tooLarge)
        return
      }
      const text = await file.text()
      const parsed = parseHistoryFile({ name: file.name, text })
      if (parsed.conversations?.length) {
        setConversations(parsed.conversations)
        return
      }
      if (parsed.error) {
        setError(parsed.error)
        return
      }
      await enqueue(parsed.pieces)
    } catch {
      setError(name.endsWith('.zip') ? copy.errors.zip : copy.errors.parse)
    }
  }

  async function uploadPicked() {
    const chosen = conversations.filter((c) => picked[c.id]).slice(0, CONVERSATION_UPLOAD_MAX)
    if (!chosen.length) {
      setError('Choose at least one conversation.')
      return
    }
    await enqueue(conversationsToPieces(chosen))
    setConversations([])
    setPicked({})
  }

  async function bulk(action: 'keep' | 'discard') {
    const ids = inbox.filter((item) => selected[item.id]).map((item) => item.id).slice(0, BULK_REVIEW_MAX)
    if (!ids.length) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/history-import/inbox/bulk', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ids }),
      })
      if (!res.ok) {
        setError(await readError(res, copy.errors.save))
        return
      }
      const data = (await res.json()) as { done: number; failed: number }
      setNotice(
        data.failed
          ? `${data.done} finished. ${data.failed} still need a date or could not be saved.`
          : `${data.done} ${data.done === 1 ? 'piece' : 'pieces'} ${action === 'keep' ? 'kept' : 'discarded'}.`,
      )
      setSelected({})
      await refresh()
    } catch {
      setError(copy.errors.save)
    } finally {
      setBusy(false)
    }
  }

  async function saveTurningPoints() {
    const pieces: ParsedPiece[] = points
      .filter((p) => p.body.trim() && isIsoDate(p.date))
      .slice(0, TURNING_POINTS_MAX)
      .map((p) => ({
        title: p.title.trim() || null,
        body: p.body.trim(),
        date: p.date,
        source: 'turning_point',
        authorKind: 'self',
      }))
    await enqueue(pieces)
  }

  async function onPhoto(file: File | null) {
    if (!file) return
    if (photosUsed >= photoMonthlyMax) {
      setError(copy.photoCap)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const blob = await downscalePhoto(file)
      const form = new FormData()
      form.set('photo', blob, 'page.jpg')
      const res = await fetch('/api/history-import/transcribe', { method: 'POST', body: form })
      if (!res.ok) {
        setError(await readError(res, copy.errors.transcribe))
        return
      }
      setNotice('The page is in the review inbox. You can correct the text and the date.')
      await refresh()
    } catch {
      setError(copy.errors.photo)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto grid min-w-0 max-w-3xl gap-6 px-4 pb-28 pt-5 text-bone sm:px-6">
      <SkyHeader
        kicker="Insights"
        title={copy.title}
        lede={copy.lede}
        aside={
          <Link href="/insights/connections" className={button}>
            {copy.connections}
          </Link>
        }
      />

      {error ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="rounded-2xl border border-border p-4 text-sm" style={{ color: K.inkDim }}>
          {notice}
        </p>
      ) : null}
      {progress ? (
        <p role="status" className="text-sm" style={{ color: K.inkDim }}>
          {progress}
        </p>
      ) : null}

      {(readingImportOn || memoryImportOn) && (
        <p className="text-sm" style={{ color: K.inkDim }}>
          {readingImportOn ? (
            <Link href="/journal/bring-in" className="underline" style={{ color: ACCENT.hi }}>
              {copy.bringInReading}
            </Link>
          ) : null}
          {readingImportOn && memoryImportOn ? ' · ' : null}
          {memoryImportOn ? (
            <Link href="/settings" className="underline" style={{ color: ACCENT.hi }}>
              {copy.memoryImport}
            </Link>
          ) : null}
        </p>
      )}

      <section className="grid gap-3 rounded-2xl border border-border p-5" style={{ background: K.bg2 }}>
        <h2 className="font-display text-2xl">Turning points</h2>
        <p className="text-sm" style={{ color: K.inkDim }}>
          Up to five dated moments you can name by hand.
        </p>
        {points.map((point, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[9rem_1fr]">
            <input
              className={field}
              type="date"
              value={point.date}
              onChange={(e) =>
                setPoints((rows) => rows.map((row, i) => (i === index ? { ...row, date: e.target.value } : row)))
              }
            />
            <input
              className={field}
              maxLength={TITLE_MAX}
              placeholder="A short name"
              value={point.title}
              onChange={(e) =>
                setPoints((rows) => rows.map((row, i) => (i === index ? { ...row, title: e.target.value } : row)))
              }
            />
            <textarea
              className={field + ' sm:col-span-2'}
              rows={3}
              maxLength={BODY_MAX}
              placeholder="What happened, in your words"
              value={point.body}
              onChange={(e) =>
                setPoints((rows) => rows.map((row, i) => (i === index ? { ...row, body: e.target.value } : row)))
              }
            />
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {points.length < TURNING_POINTS_MAX ? (
            <button
              type="button"
              className={button}
              onClick={() => setPoints((rows) => [...rows, { date: today, title: '', body: '' }])}
            >
              Add another
            </button>
          ) : null}
          <button type="button" className={primary} disabled={busy} onClick={() => void saveTurningPoints()}>
            Place in the inbox
          </button>
        </div>
      </section>

      <section className="grid gap-3 rounded-2xl border border-border p-5" style={{ background: K.bg2 }}>
        <h2 className="font-display text-2xl">Files</h2>
        <p className="text-sm" style={{ color: K.inkDim }}>
          Journals as text, Markdown, CSV or Day One JSON. A calendar as .ics. ChatGPT or Claude as
          conversations.json. Files are read in this browser. For a zip, extract the JSON if this page cannot
          open it.
        </p>
        <p className="text-sm" style={{ color: K.inkDim }}>
          A piece with no date waits in the inbox until you add one.
        </p>
        <input
          className={field}
          type="file"
          accept=".txt,.md,.markdown,.csv,.json,.ics,.zip,text/plain,text/markdown,text/csv,application/json,text/calendar"
          onChange={(e) => void onFiles(e.target.files)}
        />
        {conversations.length > 0 ? (
          <div className="grid gap-2">
            <p className="text-sm" style={{ color: K.inkDim }}>
              Choose the conversations to upload. The rest stay on this device. Up to {CONVERSATION_UPLOAD_MAX}{' '}
              at a time.
            </p>
            {conversations.length > 8 ? (
              <input
                className={field}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search conversations"
              />
            ) : null}
            <ul className="grid max-h-80 gap-2 overflow-auto">
              {conversations
                .filter((c) => {
                  const q = query.trim().toLowerCase()
                  if (!q) return true
                  return `${c.title} ${c.preview} ${c.date ?? ''}`.toLowerCase().includes(q)
                })
                .map((c) => (
                <li key={c.id} className="rounded-xl border border-border p-3">
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={Boolean(picked[c.id])}
                      onChange={(e) => setPicked((cur) => ({ ...cur, [c.id]: e.target.checked }))}
                    />
                    <span>
                      <span className="font-medium">{c.title}</span>
                      <span className="block" style={{ color: K.inkDim }}>
                        {c.date ?? 'No date'} · {c.source === 'chatgpt' ? 'ChatGPT' : 'Claude'}
                      </span>
                      <span className="mt-1 block" style={{ color: K.inkDim }}>
                        {c.preview}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" className={primary} disabled={busy} onClick={() => void uploadPicked()}>
              Upload the chosen conversations
            </button>
          </div>
        ) : null}
      </section>

      <section className="grid gap-3 rounded-2xl border border-border p-5" style={{ background: K.bg2 }}>
        <h2 className="font-display text-2xl">Notebook pages</h2>
        <p className="text-sm" style={{ color: K.inkDim }}>
          A photo is made smaller in this browser, read once, and not stored. {photosUsed} of {photoMonthlyMax}{' '}
          pages this month. You can correct the text and the date in the inbox.
        </p>
        <input
          className={field}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => void onPhoto(e.target.files?.[0] ?? null)}
        />
      </section>

      <section className="grid gap-3">
        <h2 className="font-display text-2xl">{copy.inbox}</h2>
        {inbox.length === 0 ? (
          <p className="text-sm" style={{ color: K.inkDim }}>
            {copy.emptyInbox}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primary}
                disabled={busy || Object.values(selected).every((on) => !on)}
                onClick={() => void bulk('keep')}
              >
                Keep selected
              </button>
              <button
                type="button"
                className={button}
                disabled={busy || Object.values(selected).every((on) => !on)}
                onClick={() => void bulk('discard')}
              >
                Discard selected
              </button>
            </div>
            <p className="text-sm" style={{ color: K.inkDim }}>
              Kept pieces stay private unless you open one and choose otherwise. Up to {BULK_REVIEW_MAX} at a time.
            </p>
            {inbox.map((item) => (
              <InboxCard
                key={item.id}
                item={item}
                selected={Boolean(selected[item.id])}
                onSelect={(on) => setSelected((cur) => ({ ...cur, [item.id]: on }))}
                onDone={refresh}
                onError={setError}
              />
            ))}
          </>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="font-display text-2xl">{copy.lifeStory}</h2>
        <p className="text-sm" style={{ color: K.inkDim }}>
          {copy.lifeStoryLede}
        </p>
        <Link href="/insights/connections" className={button + ' self-start'}>
          {copy.compareSkies}
        </Link>
        {story.length === 0 ? (
          <p className="text-sm" style={{ color: K.inkDim }}>
            Kept pieces will gather here in date order.
          </p>
        ) : (
          <ol className="grid gap-3">
            {story.map((item) => (
              <li key={item.id} className="rounded-2xl border border-border p-4" style={{ background: K.bg2 }}>
                <p className="text-xs font-semibold tracking-wide" style={{ color: ACCENT.hi }}>
                  {item.date} · {item.moon}
                </p>
                <p className="mt-1 font-display text-xl">{item.title}</p>
                {item.transits ? (
                  <p className="mt-1 text-sm" style={{ color: K.inkDim }}>
                    {item.transits}
                  </p>
                ) : null}
                <p className="mt-2 whitespace-pre-wrap text-sm">{item.body}</p>
                {timelineOn ? (
                  <Link
                    href={`/insights/timeline?date=${item.date}&zoom=years`}
                    className="mt-2 mr-4 inline-block text-sm underline"
                    style={{ color: ACCENT.hi }}
                  >
                    See this date on your life timeline
                  </Link>
                ) : null}
                <Link href={item.href} className="mt-2 inline-block text-sm underline" style={{ color: ACCENT.hi }}>
                  Open
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="grid gap-3 rounded-2xl border border-border p-5" style={{ background: K.bg2 }}>
        <h2 className="font-display text-2xl">{copy.download}</h2>
        <p className="text-sm" style={{ color: K.inkDim }}>
          {copy.downloadLede}
        </p>
        <div className="flex flex-wrap gap-2">
          <a className={button} href="/api/history-import/export?format=zip">
            Download a zip of Markdown files
          </a>
          <a className={button} href="/api/history-import/export?format=md">
            Download one Markdown file
          </a>
        </div>
        <p className="text-xs" style={{ color: K.inkDim }}>
          {BRAND.product} reads this front matter when you bring the files back.
        </p>
      </section>
    </main>
  )
}

function InboxCard({
  item,
  selected,
  onSelect,
  onDone,
  onError,
}: {
  item: InboxItem
  selected: boolean
  onSelect: (on: boolean) => void
  onDone: () => Promise<void>
  onError: (message: string | null) => void
}) {
  const [date, setDate] = useState(item.original_date ?? '')
  const [title, setTitle] = useState(item.title ?? '')
  const [body, setBody] = useState(item.body)
  const [destination, setDestination] = useState<'journal' | 'moment'>(
    item.author_kind === 'ai' ? 'journal' : item.source === 'turning_point' ? 'moment' : 'journal',
  )
  const [insights, setInsights] = useState(false)
  const [stelloquy, setStelloquy] = useState(false)
  const [busy, setBusy] = useState(false)
  const ai = item.author_kind === 'ai'

  async function keep() {
    if (!isIsoDate(date)) {
      onError(copy.errors.needDate)
      return
    }
    setBusy(true)
    onError(null)
    try {
      const res = await fetch(`/api/history-import/inbox/${item.id}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          date,
          title: title || null,
          body,
          destination: ai ? 'journal' : destination,
          includeInInsights: ai ? false : insights,
          includeInStelloquy: ai ? false : stelloquy,
        }),
      })
      if (!res.ok) {
        onError(await readError(res, copy.errors.save))
        return
      }
      await onDone()
    } catch {
      onError(copy.errors.save)
    } finally {
      setBusy(false)
    }
  }

  async function discard() {
    setBusy(true)
    onError(null)
    try {
      const res = await fetch(`/api/history-import/inbox/${item.id}`, { method: 'DELETE' })
      if (!res.ok) {
        onError(await readError(res, copy.errors.save))
        return
      }
      await onDone()
    } catch {
      onError(copy.errors.save)
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="grid gap-2 rounded-2xl border border-border p-4" style={{ background: K.bg2 }}>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={selected} onChange={(e) => onSelect(e.target.checked)} />
        Select this piece
      </label>
      <p className="text-xs font-semibold tracking-wide" style={{ color: ACCENT.hi }}>
        {SOURCE_LABEL[item.source] ?? item.source}
        {ai ? ' · Written with an AI, kept private' : null}
        {item.source === 'connector' ? ' · Passed along by an AI, and possibly paraphrased' : null}
      </p>
      <div className="grid gap-2 sm:grid-cols-[9rem_1fr]">
        <input className={field} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <input
          className={field}
          maxLength={TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="A short name"
        />
      </div>
      <textarea className={field} rows={5} maxLength={BODY_MAX} value={body} onChange={(e) => setBody(e.target.value)} />
      {!ai ? (
        <div className="flex flex-wrap gap-3 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={`dest-${item.id}`}
              checked={destination === 'journal'}
              onChange={() => setDestination('journal')}
            />
            Journal entry
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name={`dest-${item.id}`}
              checked={destination === 'moment'}
              onChange={() => setDestination('moment')}
            />
            Life event
          </label>
        </div>
      ) : (
        <p className="text-sm" style={{ color: K.inkDim }}>
          This stays a private journal entry. AI words do not enter life events, Insights, or patterns.
        </p>
      )}
      {!ai && destination === 'journal' ? (
        <div className="grid gap-1 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={insights} onChange={(e) => setInsights(e.target.checked)} />
            Include in Insights
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={stelloquy} onChange={(e) => setStelloquy(e.target.checked)} />
            Let {BRAND.oracle} recall this
          </label>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={busy} onClick={() => void keep()}>
          Keep
        </button>
        <button type="button" className={button} disabled={busy} onClick={() => void discard()}>
          Discard
        </button>
      </div>
    </article>
  )
}
