'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { SkyHeader, Stars } from '@/components/insights/HomeParts'
import { JournalConsentControls } from '@/components/journal/JournalConsentControls'
import { BRAND } from '@/lib/brand'
import type { JournalConsentState } from '@/lib/journal/consent'
import {
  READING_PHOTO_MAX_BYTES,
  READING_SOURCE_LABEL,
  READING_SOURCES,
  READING_TITLE_MAX,
  READING_TRANSCRIPT_MAX,
  type ReadingSource,
} from '@/lib/journal/reading-import'

const PRIVATE_CONSENT: JournalConsentState = {
  include_in_insights: false,
  include_in_stelloquy: false,
  memory_pinned: false,
  memory_importance: null,
}

/** Long edge in pixels. Claude reads images up to about this size, and it keeps uploads small. */
const PHOTO_LONG_EDGE = 1600

type Props = {
  todayISO: string
  consentV2Enabled: boolean
  memoryDefaultsEnabled: boolean
  initialConsent?: JournalConsentState
  hasOracleAccess: boolean
  iaJournalShell: boolean
}

const fieldClass =
  'w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone placeholder:text-bone-muted/40 focus:outline-none focus:ring-1 focus:ring-moss-400'
const labelClass = 'mb-2 block text-[0.8125rem] font-medium text-bone-muted/60'

/** Shrinks a phone photo to a JPEG the server and the model both handle well. */
async function preparePhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, PHOTO_LONG_EDGE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
    if (!blob) throw new Error('no blob')
    return new File([blob], 'spread.jpg', { type: 'image/jpeg' })
  } catch {
    // The browser couldn't decode it (some HEIC files). Send it as-is if the server can take it.
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type) && file.size <= READING_PHOTO_MAX_BYTES) return file
    throw new Error('That photo could not be opened here. A screenshot of it, or a JPEG, will work.')
  }
}

export function ReadingImport({
  todayISO,
  consentV2Enabled,
  memoryDefaultsEnabled,
  initialConsent,
  hasOracleAccess,
  iaJournalShell,
}: Props) {
  const router = useRouter()
  const [source, setSource] = useState<ReadingSource>('chatgpt')
  const [transcript, setTranscript] = useState('')
  const [title, setTitle] = useState('')
  const [entryDate, setEntryDate] = useState(todayISO)
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [preparingPhoto, setPreparingPhoto] = useState(false)
  const [consent, setConsent] = useState<JournalConsentState>(initialConsent ?? { ...PRIVATE_CONSENT })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!photo) {
      setPhotoUrl(null)
      return
    }
    const url = URL.createObjectURL(photo)
    setPhotoUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  async function handlePhoto(file: File | null) {
    setError(null)
    if (!file) {
      setPhoto(null)
      return
    }
    setPreparingPhoto(true)
    try {
      setPhoto(await preparePhoto(file))
    } catch (err) {
      setPhoto(null)
      setError(err instanceof Error ? err.message : 'That photo could not be opened.')
    } finally {
      setPreparingPhoto(false)
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!transcript.trim() && !photo) {
      setError('Paste the conversation, add a photo of the spread, or both.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      const form = new FormData()
      form.set(
        'payload',
        JSON.stringify({
          title: title.trim() || null,
          entry_date: entryDate,
          source,
          transcript: transcript.trim() || null,
          ...(consentV2Enabled ? consent : {}),
        }),
      )
      if (photo) form.set('photo', photo)
      const response = await fetch('/api/journal/import', { method: 'POST', body: form })
      const payload = (await response.json().catch(() => null)) as
        | { entry?: { id: string }; photoError?: string | null; error?: string }
        | null
      if (!response.ok || !payload?.entry) throw new Error(payload?.error || 'The reading could not be brought in.')
      const params = new URLSearchParams({ entry: payload.entry.id })
      if (payload.photoError) params.set('photo', 'failed')
      router.push(`/journal?${params.toString()}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The reading could not be brought in.')
      setSaving(false)
    }
  }

  return (
    <div className="jr-page space-y-6">
      <SkyHeader
        feature="journal"
        level={iaJournalShell ? 2 : 1}
        kicker={iaJournalShell ? null : 'Journal'}
        title="Bring in a reading"
        lede={`A conversation or a card pull you had somewhere else. ${BRAND.product} keeps it as it happened, then reads it against your chart and the sky of that day.`}
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/journal/readings" className="channel-mine channel-pill transition-colors hover:text-bone">
              Your readings
            </Link>
            <Link href="/journal" className="channel-pill transition-colors hover:text-bone">
              Write instead
            </Link>
          </div>
        }
      />

      <section className="jr-desk channel-mine channel-panel relative overflow-hidden px-6 py-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <fieldset>
            <legend className={labelClass}>Where it came from</legend>
            <div className="flex flex-wrap gap-2">
              {READING_SOURCES.map((key) => (
                <label
                  key={key}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[0.8rem] transition-colors has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-moss-400 ${source === key ? 'border-moss-400/45 bg-moss-500/12 text-moss-200' : 'border-border/70 bg-stone-950/60 text-bone-muted hover:text-bone'}`}
                >
                  <input
                    type="radio"
                    name="reading-source"
                    value={key}
                    checked={source === key}
                    onChange={() => setSource(key)}
                    className="sr-only"
                  />
                  {READING_SOURCE_LABEL[key]}
                </label>
              ))}
            </div>
          </fieldset>

          <label className="block">
            <span className={labelClass}>The conversation</span>
            <textarea
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              placeholder={
                source === 'chatgpt'
                  ? 'Open the conversation in ChatGPT, select it all, copy, and paste it here. It is kept word for word.'
                  : 'Paste the conversation or your notes from the reading. It is kept word for word.'
              }
              rows={10}
              maxLength={READING_TRANSCRIPT_MAX}
              className={`jr-paper resize-y leading-7 ${fieldClass}`}
            />
            <span className="mt-1.5 block text-right text-xs text-bone-muted/70">
              {transcript.length > 0
                ? `${transcript.length.toLocaleString('en-US')} of ${READING_TRANSCRIPT_MAX.toLocaleString('en-US')} characters`
                : 'Optional if you add a photo'}
            </span>
          </label>

          <div>
            <span className={labelClass}>A photo of the spread</span>
            <div className="flex flex-wrap items-start gap-4">
              <label className="inline-flex cursor-pointer items-center rounded-xl border border-border/70 bg-stone-950/60 px-4 py-2.5 text-sm text-bone-muted transition-colors hover:text-bone has-[:focus-visible]:ring-1 has-[:focus-visible]:ring-moss-400">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(event) => void handlePhoto(event.target.files?.[0] ?? null)}
                />
                {preparingPhoto ? 'Opening photo…' : photo ? 'Choose a different photo' : 'Add a photo'}
              </label>
              {photoUrl ? (
                <div className="flex items-start gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a served image */}
                  <img src={photoUrl} alt="Your spread" className="h-28 w-auto rounded-lg border border-white/10 object-cover" />
                  <button
                    type="button"
                    onClick={() => setPhoto(null)}
                    className="text-xs text-bone-muted underline decoration-border underline-offset-4 hover:text-bone"
                  >
                    Remove
                  </button>
                </div>
              ) : null}
            </div>
            <p className="mt-2 text-xs text-bone-muted/70">{BRAND.product} reads the cards from the photo. It stays private, with the reading.</p>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_180px]">
            <label className="block">
              <span className={labelClass}>What was this?</span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="For example: cards before my second interview"
                maxLength={READING_TITLE_MAX}
                className={fieldClass}
              />
            </label>
            <label className="block">
              <span className={labelClass}>The day it happened</span>
              <input
                type="date"
                value={entryDate}
                max={todayISO}
                onChange={(event) => setEntryDate(event.target.value)}
                className={fieldClass}
              />
            </label>
          </div>

          {consentV2Enabled ? (
            <JournalConsentControls
              value={consent}
              onChange={setConsent}
              disabled={saving}
              hasOracleAccess={hasOracleAccess}
              simplifiedMemoryUi={memoryDefaultsEnabled}
            />
          ) : null}

          {error ? (
            <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={saving || preparingPhoto || (!transcript.trim() && !photo) || !entryDate}
            className="jr-save rounded-xl border border-moss-400/50 bg-moss-500/30 px-5 py-3 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Bringing it in…' : 'Bring it in'}
          </button>
        </form>
        <Stars seed={131} count={16} />
      </section>
    </div>
  )
}
