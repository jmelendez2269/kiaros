'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { SkyHeader, Stars } from '@/components/insights/HomeParts'
import { BRAND } from '@/lib/brand'
import { JournalConsentControls } from '@/components/journal/JournalConsentControls'
import type { JournalConsentState } from '@/lib/journal/consent'
import {
  cardsToLines,
  composeReadingBody,
  outsideReadingHeading,
  parseCardLines,
  READING_BODY_MAX,
  READING_OUTSIDE_MAX,
  READING_PHOTO_MAX_BYTES,
  READING_SOURCE_LABEL,
  READING_SOURCES,
  READING_TRANSCRIPT_MAX,
  type ReadingDraft,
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

type Step = 'bring' | 'review'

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

async function readError(response: Response, fallback: string): Promise<string> {
  const payload = (await response.json().catch(() => null)) as { error?: string } | null
  return payload?.error || fallback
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
  const [step, setStep] = useState<Step>('bring')

  // Step 1
  const [source, setSource] = useState<ReadingSource>('chatgpt')
  const [transcript, setTranscript] = useState('')
  const [context, setContext] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [preparingPhoto, setPreparingPhoto] = useState(false)

  // Step 2
  const [title, setTitle] = useState('')
  const [entryDate, setEntryDate] = useState(todayISO)
  const [cardLines, setCardLines] = useState('')
  const [body, setBody] = useState('')
  const [outsideReading, setOutsideReading] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const [consent, setConsent] = useState<JournalConsentState>(initialConsent ?? { ...PRIVATE_CONSENT })

  const [busy, setBusy] = useState<'drafting' | 'saving' | null>(null)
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

  function applyDraft(draft: ReadingDraft) {
    setTitle(draft.title)
    setCardLines(cardsToLines(draft.cards))
    setBody(composeReadingBody(draft))
    setOutsideReading(draft.outsideReading)
    setNote(draft.note?.trim() || null)
  }

  async function handleDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!transcript.trim() && !photo) {
      setError('Paste the conversation, add a photo of the spread, or both.')
      return
    }
    setBusy('drafting')
    setError(null)
    try {
      const form = new FormData()
      form.set('source', source)
      form.set('transcript', transcript)
      form.set('context', context)
      if (photo) form.set('photo', photo)
      const response = await fetch('/api/journal/import/draft', { method: 'POST', body: form })
      if (!response.ok) throw new Error(await readError(response, 'The reading could not be read just now.'))
      const payload = (await response.json()) as { draft: ReadingDraft }
      applyDraft(payload.draft)
      setStep('review')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The reading could not be read just now.')
    } finally {
      setBusy(null)
    }
  }

  function writeItMyself() {
    setError(null)
    setTitle('')
    setCardLines('')
    setBody(context.trim())
    setOutsideReading('')
    setNote(null)
    setStep('review')
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy('saving')
    setError(null)
    try {
      const form = new FormData()
      form.set(
        'payload',
        JSON.stringify({
          title: title.trim() || null,
          body,
          entry_date: entryDate,
          source,
          outside_reading: outsideReading.trim() || null,
          transcript: transcript.trim() || null,
          cards: parseCardLines(cardLines),
          ...(consentV2Enabled ? consent : {}),
        }),
      )
      if (photo) form.set('photo', photo)
      const response = await fetch('/api/journal/import', { method: 'POST', body: form })
      if (!response.ok) throw new Error(await readError(response, 'The reading could not be saved.'))
      const payload = (await response.json()) as { entry: { id: string }; photoError: string | null }
      const params = new URLSearchParams({ entry: payload.entry.id })
      if (payload.photoError) params.set('photo', 'failed')
      router.push(`/journal?${params.toString()}`)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The reading could not be saved.')
      setBusy(null)
    }
  }

  const sourceLabel = READING_SOURCE_LABEL[source]
  const errorBox = error ? (
    <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
      {error}
    </div>
  ) : null

  return (
    <div className="jr-page space-y-6">
      <SkyHeader
        feature="journal"
        level={iaJournalShell ? 2 : 1}
        kicker={iaJournalShell ? null : 'Journal'}
        title="Bring in a reading"
        lede="A conversation or a card pull you had somewhere else. It joins your journal with the sky of the day it happened, in your own words."
        aside={
          <Link href="/journal" className="channel-mine channel-pill transition-colors hover:text-bone">
            Write instead
          </Link>
        }
      />

      {step === 'bring' ? (
        <section className="jr-desk channel-mine channel-panel relative overflow-hidden px-6 py-6">
          <p className="channel-kicker">Step 1 of 2</p>
          <h2 className="mt-1.5 font-display text-[1.4rem] text-bone">What you&rsquo;re bringing in</h2>

          <form onSubmit={handleDraft} className="mt-5 space-y-5">
            <fieldset>
              <legend className={labelClass}>Where it came from</legend>
              <div className="flex flex-wrap gap-2">
                {READING_SOURCES.map((key) => (
                  <label
                    key={key}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[0.8rem] transition-colors ${source === key ? 'border-moss-400/45 bg-moss-500/12 text-moss-200' : 'border-border/70 bg-stone-950/60 text-bone-muted hover:text-bone'}`}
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
                    ? 'In ChatGPT, copy the conversation (or the parts that matter) and paste it here.'
                    : 'Paste the conversation or your notes from the reading.'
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
                <label className="inline-flex cursor-pointer items-center rounded-xl border border-border/70 bg-stone-950/60 px-4 py-2.5 text-sm text-bone-muted transition-colors hover:text-bone">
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
              <p className="mt-2 text-xs text-bone-muted/70">The cards are read from the photo. It&rsquo;s kept private, with the entry.</p>
            </div>

            <label className="block">
              <span className={labelClass}>Anything to add (optional)</span>
              <input
                value={context}
                onChange={(event) => setContext(event.target.value)}
                placeholder="For example: this was the morning of my second interview"
                maxLength={1000}
                className={fieldClass}
              />
            </label>

            {errorBox}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={busy !== null || preparingPhoto || (!transcript.trim() && !photo)}
                className="jr-save rounded-xl border border-moss-400/50 bg-moss-500/30 px-5 py-3 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy === 'drafting' ? 'Reading it…' : 'Draft my entry'}
              </button>
              <button
                type="button"
                onClick={writeItMyself}
                disabled={busy !== null}
                className="text-sm text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone disabled:opacity-40"
              >
                Skip the draft and write it myself
              </button>
            </div>
          </form>
          <Stars seed={131} count={16} />
        </section>
      ) : (
        <section className="jr-desk channel-mine channel-panel relative overflow-hidden px-6 py-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="channel-kicker">Step 2 of 2</p>
              <h2 className="mt-1.5 font-display text-[1.4rem] text-bone">Your entry</h2>
              <p className="mt-1.5 max-w-xl text-sm leading-6 text-bone-muted">
                A draft to make your own. Change anything that doesn&rsquo;t sound like you. Nothing is saved until you save it.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setError(null)
                setStep('bring')
              }}
              disabled={busy !== null}
              className="inline-flex items-center rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted transition-colors hover:text-bone"
            >
              Back
            </button>
          </div>

          {note ? (
            <p className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">{note}</p>
          ) : null}

          <form onSubmit={handleSave} className="mt-5 space-y-5">
            <div className="grid gap-4 md:grid-cols-[1fr_180px]">
              <label className="block">
                <span className={labelClass}>Title</span>
                <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Optional title" maxLength={160} className={fieldClass} />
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
            <p className="-mt-2 text-xs text-bone-muted/70">The entry is stamped with that day&rsquo;s sky, not today&rsquo;s.</p>

            <div className="grid gap-4 md:grid-cols-[1fr_auto]">
              <label className="block">
                <span className={labelClass}>Cards, one per line</span>
                <textarea
                  value={cardLines}
                  onChange={(event) => setCardLines(event.target.value)}
                  placeholder={'Past: The Tower (reversed)\nThree of Cups'}
                  rows={Math.min(8, Math.max(3, cardLines.split('\n').length + 1))}
                  className={`resize-y leading-6 ${fieldClass}`}
                />
              </label>
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- a local preview, not a served image
                <img src={photoUrl} alt="Your spread" className="h-36 w-auto self-end rounded-lg border border-white/10 object-cover" />
              ) : null}
            </div>

            <label className="block">
              <span className={labelClass}>In your words</span>
              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="What you were asking, what you drew, what you felt and what you're taking from it."
                rows={12}
                maxLength={READING_BODY_MAX}
                className={`jr-paper resize-y leading-7 ${fieldClass}`}
              />
              <span className="mt-1.5 block text-xs text-bone-muted/70">
                This is the entry. Your reflections, patterns and Stelloquy read it like anything else you write.
              </span>
            </label>

            <label className="block">
              <span className={labelClass}>{outsideReadingHeading(source)}</span>
              <textarea
                value={outsideReading}
                onChange={(event) => setOutsideReading(event.target.value)}
                placeholder={`A short summary of what ${source === 'chatgpt' ? 'ChatGPT' : 'they'} said, if you want to keep it.`}
                rows={5}
                maxLength={READING_OUTSIDE_MAX}
                className={`resize-y leading-7 ${fieldClass}`}
              />
              <span className="mt-1.5 block text-xs text-bone-muted/70">
                Kept beside the entry, apart from your own words. Nothing in {BRAND.product} reads it back to you as yours.
              </span>
            </label>

            {transcript.trim() ? (
              <details className="rounded-xl border border-border/60 bg-stone-950/50 px-4 py-3">
                <summary className="cursor-pointer text-sm text-bone-muted">
                  The full conversation is kept with the entry ({transcript.length.toLocaleString('en-US')} characters, from {sourceLabel})
                </summary>
                <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap text-xs leading-6 text-bone-muted">{transcript}</pre>
              </details>
            ) : null}

            {consentV2Enabled ? (
              <JournalConsentControls
                value={consent}
                onChange={setConsent}
                disabled={busy !== null}
                hasOracleAccess={hasOracleAccess}
                simplifiedMemoryUi={memoryDefaultsEnabled}
              />
            ) : null}

            {errorBox}

            <button
              type="submit"
              disabled={busy !== null || body.trim().length === 0 || !entryDate}
              className="jr-save rounded-xl border border-moss-400/50 bg-moss-500/30 px-5 py-3 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy === 'saving' ? 'Saving…' : 'Save to my journal'}
            </button>
          </form>
          <Stars seed={137} count={16} />
        </section>
      )}
    </div>
  )
}
