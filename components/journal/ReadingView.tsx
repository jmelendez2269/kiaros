'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { SkyHeader, Stars } from '@/components/insights/HomeParts'
import { BRAND } from '@/lib/brand'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { JournalConsentControls } from '@/components/journal/JournalConsentControls'
import { ReadingFollowUpPanel } from '@/components/journal/ReadingFollowUp'
import { journalConsentSaveMessage, type JournalConsentState } from '@/lib/journal/consent'
import {
  buildStelloquyOpener,
  formatCard,
  otherSpeakerName,
  sourcePhrase,
  type ConversationTurn,
  type ReadingFollowUp,
  type ReadingSource,
  type TarotCard,
} from '@/lib/journal/reading-import'

export type ReadingViewData = {
  id: string
  title: string | null
  entryDate: string
  source: ReadingSource
  turns: ConversationTurn[]
  cards: TarotCard[]
  kairosRead: string | null
  followUp: ReadingFollowUp | null
  photoUrls: string[]
  consent: JournalConsentState
}

type Props = {
  reading: ReadingViewData
  /** The member's today, for the follow-up dates. */
  todayISO: string
  skyStampSlot?: React.ReactNode
  photoFailed?: boolean
  consentV2Enabled: boolean
  memoryDefaultsEnabled: boolean
  hasOracleAccess: boolean
  iaJournalShell: boolean
}

/** Conversations longer than this start folded, with the opening turns showing. */
const FOLD_AFTER_CHARS = 2_400
const FOLDED_TURNS = 4

function longDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  )
}

/** ChatGPT's formatting (bold, headings, lists) shown cleanly. No images, no raw HTML. */
const chatMarkdown: Components = {
  h1: ({ children }) => <p className="mt-3 font-semibold text-bone first:mt-0">{children}</p>,
  h2: ({ children }) => <p className="mt-3 font-semibold text-bone first:mt-0">{children}</p>,
  h3: ({ children }) => <p className="mt-3 font-semibold text-bone first:mt-0">{children}</p>,
  h4: ({ children }) => <p className="mt-3 font-semibold text-bone first:mt-0">{children}</p>,
  p: ({ children }) => <p className="mt-2 first:mt-0">{children}</p>,
  ul: ({ children }) => <ul className="mt-2 list-disc space-y-1 pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="mt-2 list-decimal space-y-1 pl-5">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold text-bone">{children}</strong>,
  hr: () => <hr className="my-3 border-white/10" />,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline decoration-border underline-offset-4">
      {children}
    </a>
  ),
  code: ({ children }) => <code className="rounded bg-white/5 px-1 text-[0.85em]">{children}</code>,
}

function Turn({ turn, otherName }: { turn: ConversationTurn; otherName: string }) {
  if (turn.role === 'unknown') {
    return (
      <div className="rounded-2xl border border-white/10 bg-stone-950/50 px-4 py-3 text-sm leading-7 text-bone-muted">
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={chatMarkdown} disallowedElements={['img']} unwrapDisallowed>
          {turn.text}
        </ReactMarkdown>
      </div>
    )
  }
  const mine = turn.role === 'member'
  return (
    <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <p className="mb-1 px-1 text-[0.72rem] uppercase tracking-[0.14em] text-bone-muted/60">{mine ? 'You' : otherName}</p>
      <div
        className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-7 sm:max-w-[80%] ${
          mine
            ? 'rounded-br-md border border-leather-300/25 bg-leather-300/10 text-bone'
            : 'rounded-bl-md border border-white/10 bg-stone-950/60 text-bone-muted'
        }`}
      >
        <ReactMarkdown remarkPlugins={[remarkGfm]} components={chatMarkdown} disallowedElements={['img']} unwrapDisallowed>
          {turn.text}
        </ReactMarkdown>
      </div>
    </div>
  )
}

export function ReadingView({
  reading,
  todayISO,
  skyStampSlot = null,
  photoFailed = false,
  consentV2Enabled,
  memoryDefaultsEnabled,
  hasOracleAccess: hasOracleAccessProp,
  iaJournalShell,
}: Props) {
  const router = useRouter()
  const { openWith, hasOracleAccess: hasOracleAccessContext } = useStelloquy()
  const hasOracleAccess = hasOracleAccessProp || hasOracleAccessContext

  const [kairosRead, setKairosRead] = useState(reading.kairosRead)
  const [cards, setCards] = useState(reading.cards)
  const [readNote, setReadNote] = useState<string | null>(null)
  const [isReading, setIsReading] = useState(false)
  const [readError, setReadError] = useState<string | null>(null)
  const [followUp, setFollowUp] = useState(reading.followUp)

  const conversationChars = reading.turns.reduce((sum, turn) => sum + turn.text.length, 0)
  const foldable = conversationChars > FOLD_AFTER_CHARS && reading.turns.length > FOLDED_TURNS
  const [showAll, setShowAll] = useState(!foldable)

  const [consent, setConsent] = useState(reading.consent)
  const [savingConsent, setSavingConsent] = useState(false)
  const [consentMessage, setConsentMessage] = useState<string | null>(null)

  const dateLabel = longDate(reading.entryDate)
  const otherName = otherSpeakerName(reading.source)
  const title = reading.title?.trim() || `A reading from ${dateLabel}`

  const requestRead = useCallback(
    async (again: boolean) => {
      setIsReading(true)
      setReadError(null)
      try {
        const response = await fetch(`/api/journal/${reading.id}/reading${again ? '?again=1' : ''}`, { method: 'POST' })
        const payload = (await response.json().catch(() => null)) as
          | { read?: string; cards?: TarotCard[]; note?: string | null; error?: string }
          | null
        if (!response.ok || !payload?.read) throw new Error(payload?.error || `${BRAND.product} could not read this just now.`)
        setKairosRead(payload.read)
        setCards(payload.cards ?? [])
        setReadNote(payload.note ?? null)
      } catch (err) {
        setReadError(err instanceof Error ? err.message : `${BRAND.product} could not read this just now.`)
      } finally {
        setIsReading(false)
      }
    },
    [reading.id],
  )

  // The first time a reading is opened, Kairos reads it.
  const asked = useRef(false)
  useEffect(() => {
    if (asked.current || reading.kairosRead) return
    asked.current = true
    void requestRead(false)
  }, [reading.kairosRead, requestRead])

  function talkItOver() {
    if (!hasOracleAccess) {
      router.push('/oracle')
      return
    }
    openWith(
      buildStelloquyOpener({
        title: reading.title,
        dateLabel,
        source: reading.source,
        cards,
        kairosRead,
        turns: reading.turns,
        followUp,
      }),
    )
  }

  async function saveConsent() {
    setSavingConsent(true)
    setConsentMessage(null)
    try {
      const response = await fetch(`/api/journal/${reading.id}/consent`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(consent),
      })
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      if (!response.ok) throw new Error(payload?.error || 'That could not be saved.')
      setConsentMessage(journalConsentSaveMessage(consent))
      router.refresh()
    } catch (err) {
      setConsentMessage(err instanceof Error ? err.message : 'That could not be saved.')
    } finally {
      setSavingConsent(false)
    }
  }

  const visibleTurns = showAll ? reading.turns : reading.turns.slice(0, FOLDED_TURNS)

  return (
    <div className="jr-page space-y-6">
      <SkyHeader
        feature="journal"
        level={iaJournalShell ? 2 : 1}
        kicker={iaJournalShell ? null : 'Journal'}
        title={title}
        lede={
          reading.source === 'other'
            ? `Brought in. ${dateLabel}.`
            : `Brought in from ${sourcePhrase(reading.source)}. ${dateLabel}.`
        }
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <Link href="/journal/bring-in" className="channel-mine channel-pill transition-colors hover:text-bone">
              Bring in another
            </Link>
            <Link href="/journal/readings" className="channel-pill transition-colors hover:text-bone">
              All brought in
            </Link>
          </div>
        }
      />

      {photoFailed ? (
        <p role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          The reading is saved, but the photo could not be stored.
        </p>
      ) : null}

      <section className="jr-desk channel-mine channel-panel relative overflow-hidden px-6 py-6">
        {skyStampSlot ? (
          <div className="jr-stamp relative rounded-[1.1rem] border border-white/10 bg-stone-950/40 px-4 py-3.5">{skyStampSlot}</div>
        ) : null}

        {reading.photoUrls.length > 0 || cards.length > 0 ? (
          <div className={`flex flex-wrap items-start gap-5 ${skyStampSlot ? 'mt-5' : ''}`}>
            {reading.photoUrls.map((url) => (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link to a private photo */}
                <img src={url} alt="The spread" className="h-48 w-auto rounded-xl border border-white/10 object-cover" />
              </a>
            ))}
            {cards.length > 0 ? (
              <div>
                <p className="channel-kicker">The cards</p>
                <ul className="mt-2 flex flex-wrap gap-2" aria-label="Cards drawn">
                  {cards.map((card, index) => (
                    <li key={`${card.name}-${index}`} className="channel-pill">
                      {formatCard(card)}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="channel-ai channel-card mt-5 px-5 py-5" aria-live="polite">
          <p className="channel-kicker">{BRAND.product}&rsquo;s read</p>
          {kairosRead ? (
            <>
              <div className="mt-3 space-y-3 text-[0.95rem] leading-7 text-bone">
                {kairosRead
                  .split(/\n{2,}/)
                  .map((paragraph) => paragraph.trim())
                  .filter(Boolean)
                  .map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
              </div>
              {readNote ? <p className="mt-3 text-xs text-bone-muted">{readNote}</p> : null}
            </>
          ) : isReading ? (
            <p className="mt-3 animate-pulse text-sm leading-7 text-bone-muted">
              {BRAND.product} is reading your cards against your chart and the sky of {dateLabel}…
            </p>
          ) : readError ? (
            <div className="mt-3 space-y-3">
              <p role="alert" className="text-sm text-red-300">{readError}</p>
              <button
                type="button"
                onClick={() => void requestRead(false)}
                className="rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted transition-colors hover:text-bone"
              >
                Try again
              </button>
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={talkItOver}
            className="jr-save rounded-xl border border-moss-400/50 bg-moss-500/30 px-5 py-3 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40"
          >
            Talk it over in Stelloquy
          </button>
          {kairosRead && !isReading ? (
            <button
              type="button"
              onClick={() => void requestRead(true)}
              className="text-sm text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone"
            >
              Read it again
            </button>
          ) : null}
        </div>
        <Stars seed={149} count={16} />
      </section>

      <ReadingFollowUpPanel
        entryId={reading.id}
        entryDate={reading.entryDate}
        todayISO={todayISO}
        value={followUp}
        onChange={setFollowUp}
      />

      {reading.turns.length > 0 ? (
        <section className="space-y-3" aria-labelledby="reading-conversation-heading">
          <p id="reading-conversation-heading" className="shell-eyebrow px-1">
            The conversation
          </p>
          <div className="channel-panel space-y-4 px-4 py-5 sm:px-6">
            {visibleTurns.map((turn, index) => (
              <Turn key={index} turn={turn} otherName={otherName} />
            ))}
            {foldable ? (
              <button
                type="button"
                onClick={() => setShowAll((open) => !open)}
                className="mx-auto block text-sm text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone"
              >
                {showAll ? 'Show less' : `Show the whole conversation (${reading.turns.length} messages)`}
              </button>
            ) : null}
          </div>
        </section>
      ) : null}

      {consentV2Enabled ? (
        <section className="channel-panel space-y-4 px-6 py-5">
          <JournalConsentControls
            value={consent}
            onChange={setConsent}
            disabled={savingConsent}
            hasOracleAccess={hasOracleAccess}
            simplifiedMemoryUi={memoryDefaultsEnabled}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void saveConsent()}
              disabled={savingConsent}
              className="rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted transition-colors hover:text-bone disabled:opacity-50"
            >
              {savingConsent ? 'Saving…' : 'Save'}
            </button>
            {consentMessage ? <p className="text-sm text-bone-muted">{consentMessage}</p> : null}
          </div>
        </section>
      ) : null}
    </div>
  )
}
