'use client'

import Link from 'next/link'
import { SkyHeader, Stars } from '@/components/insights/HomeParts'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BRAND } from '@/lib/brand'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { JoinedPatternsNote } from '@/components/insights/JoinedPatternsNote'
import type { JoinedPattern } from '@/lib/journal/pattern-discoveries'
import { JournalConsentControls } from '@/components/journal/JournalConsentControls'
import { JournalModeSwitch } from '@/components/journal/JournalModeSwitch'
import { JournalMemoryModePrompt } from '@/components/journal/JournalMemoryModePrompt'
import { journalConsentSaveMessage, type JournalConsentState } from '@/lib/journal/consent'
import type { RecentEntryRow } from '@/lib/journal/recent-entries'
import { iaJournalFlagEnabled, patternsPageHref } from '@/lib/journal/ia-journal-routes'

type RecentJournalEntry = {
  id: string
  title: string | null
  body: string
  entry_date: string
  is_ritual: boolean | null
  oracle_memory: boolean | null
  include_in_insights: boolean
  include_in_stelloquy: boolean
  memory_pinned: boolean
  memory_importance: number | null
  lunar_phase: string | null
  lunar_sign: string | null
  transit_context: unknown
  created_at: string | null
}

interface JournalComposerProps {
  initialEntry: Pick<
    RecentJournalEntry,
    | 'id'
    | 'title'
    | 'body'
    | 'entry_date'
    | 'is_ritual'
    | 'oracle_memory'
    | 'include_in_insights'
    | 'include_in_stelloquy'
    | 'memory_pinned'
    | 'memory_importance'
  > | null
  entryLoadError: string | null
  initialPrompt: string
  initialRitual?: boolean
  initialArea: string
  initialTheme: string
  initialWeek: string
  initialStart: string
  initialEnd: string
  initialContext: string
  journalEntriesCount: number
  oracleMemoryCount: number
  blueprintYear: number | null
  consentV2Enabled: boolean
  memoryDefaultsEnabled?: boolean
  showMemoryPrompt?: boolean
  initialNewEntryConsent?: JournalConsentState
  hasOracleAccess?: boolean
  iaJournalShell?: boolean
  /** Server-rendered sky stamp for skyStampDate. */
  skyStampSlot?: React.ReactNode
  skyStampDate?: string
  /** The newest few entries, already shaped for the list under the editor. */
  recentEntries?: RecentEntryRow[]
  /** Set when opened on one day (e.g. from the calendar): its entries are listed, and a new entry is dated that day. */
  recentDay?: { date: string; label: string } | null
  /** Offer "Bring in" beside "Write" for a new entry. */
  readingImportEnabled?: boolean
  /** How many conversations or readings the member has brought in. The invitation shows only at 0. */
  importedCount?: number
}

const PRIVATE_CONSENT: JournalConsentState = {
  include_in_insights: false,
  include_in_stelloquy: false,
  memory_pinned: false,
  memory_importance: null,
}

const BRING_IN_INVITE_KEY = 'kiaros:journal:bring-in-invite-dismissed'

/** Shown until the member brings in their first conversation, or says it isn't for them. */
function BringInInvite({ onDismiss }: { onDismiss: () => void }) {
  return (
    <section className="channel-panel relative overflow-hidden border-dashed px-6 py-5" aria-labelledby="bring-in-invite">
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-xl">
          <p className="channel-kicker">New in your Journal</p>
          <h2 id="bring-in-invite" className="mt-1.5 font-display text-[1.25rem] text-bone">
            Talked something through in ChatGPT?
          </h2>
          <p className="mt-2 text-sm leading-6 text-bone-muted">
            Bring the conversation here, or a tarot reading from anywhere. It&rsquo;s kept word for word and stamped
            with the sky of the day it happened, then {BRAND.product} reads it against your chart. Cards optional.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/journal/bring-in"
            className="inline-flex items-center rounded-xl border border-leather-300/50 bg-leather-300/15 px-4 py-2 text-sm text-leather-200 transition-colors hover:bg-leather-300/25"
          >
            Bring in a conversation
          </Link>
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs text-bone-muted underline decoration-border underline-offset-4 hover:text-bone"
          >
            Not for me
          </button>
        </div>
      </div>
      <Stars seed={57} count={10} />
    </section>
  )
}

function todayISO() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
  }).format(new Date())
}

function truncate(value: string, max = 220) {
  return value.length <= max ? value : `${value.slice(0, max - 1)}...`
}

export function JournalComposer({
  initialEntry,
  entryLoadError,
  initialPrompt,
  initialRitual = false,
  initialArea,
  initialTheme,
  initialWeek,
  initialStart,
  initialEnd,
  initialContext,
  journalEntriesCount,
  oracleMemoryCount,
  blueprintYear,
  consentV2Enabled,
  memoryDefaultsEnabled = false,
  showMemoryPrompt = false,
  initialNewEntryConsent,
  hasOracleAccess: hasOracleAccessProp = false,
  iaJournalShell = false,
  skyStampSlot = null,
  skyStampDate,
  recentEntries = [],
  recentDay = null,
  readingImportEnabled = false,
  importedCount = 0,
}: JournalComposerProps) {
  // The bring-in invitation stays away once dismissed on this device.
  const [inviteDismissed, setInviteDismissed] = useState(true)
  useEffect(() => {
    setInviteDismissed(window.localStorage.getItem(BRING_IN_INVITE_KEY) === '1')
  }, [])
  function dismissInvite() {
    window.localStorage.setItem(BRING_IN_INVITE_KEY, '1')
    setInviteDismissed(true)
  }
  const iaJournal = iaJournalShell || iaJournalFlagEnabled(process.env.NEXT_PUBLIC_IA_JOURNAL)
  const isEditing = Boolean(initialEntry)
  const [entryCount, setEntryCount] = useState(journalEntriesCount)
  const [memoryCount, setMemoryCount] = useState(oracleMemoryCount)
  const [title, setTitle] = useState(
    initialEntry?.title ?? (initialPrompt ? truncate(initialPrompt, 120) : ''),
  )
  const [entryDate, setEntryDate] = useState(initialEntry?.entry_date ?? recentDay?.date ?? '')
  const [body, setBody] = useState(
    initialEntry?.body ?? (initialPrompt ? `${initialPrompt}\n\n` : ''),
  )
  const [isRitual, setIsRitual] = useState(
    initialEntry?.is_ritual ?? (initialRitual || Boolean(initialPrompt)),
  )
  const [legacyOracleMemory, setLegacyOracleMemory] = useState(
    initialEntry?.include_in_stelloquy ?? initialEntry?.oracle_memory ?? false,
  )
  const [consent, setConsent] = useState<JournalConsentState>(
    initialEntry
      ? {
          include_in_insights: initialEntry.include_in_insights,
          include_in_stelloquy: initialEntry.include_in_stelloquy,
          memory_pinned: initialEntry.memory_pinned,
          memory_importance: initialEntry.memory_importance,
        }
      : (initialNewEntryConsent ?? { ...PRIVATE_CONSENT }),
  )
  const [savedMemoryIncluded, setSavedMemoryIncluded] = useState(
    initialEntry?.include_in_stelloquy ?? initialEntry?.oracle_memory ?? false,
  )
  const [memoryPromptOpen, setMemoryPromptOpen] = useState(showMemoryPrompt)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const [joinedPatterns, setJoinedPatterns] = useState<JoinedPattern[]>([])
  const [lastSavedEntry, setLastSavedEntry] = useState<{ title: string | null; body: string; linkId?: string } | null>(null)
  const router = useRouter()
  const { openDrawer, openWith, hasOracleAccess: hasOracleAccessContext } = useStelloquy()
  const hasOracleAccess = hasOracleAccessProp || hasOracleAccessContext

  function handleOpenStelloquy() {
    if (hasOracleAccess) {
      openDrawer()
    } else {
      router.push('/oracle')
    }
  }

  function handleAskAfterSaving() {
    if (!lastSavedEntry) return
    if (!hasOracleAccess) {
      router.push('/oracle')
      return
    }
    const heading = lastSavedEntry.title ? `"${lastSavedEntry.title}"` : 'this journal entry'
    openWith(`I just saved ${heading} in my journal:\n\n${lastSavedEntry.body}\n\nWhat do you make of it?`)
  }

  const dayDate = recentDay?.date ?? null
  useEffect(() => {
    if (!isEditing) setEntryDate(dayDate ?? todayISO())
  }, [isEditing, dayDate])

  // State above is seeded from initialPrompt only on mount. When the user is
  // already on /journal and a link changes ?prompt= (e.g. from the period
  // review modal), the page re-renders with the same composer, so apply the
  // new prompt here. Untouched prefills are swapped; typed drafts are kept and
  // the new prompt goes on top.
  const appliedPromptRef = useRef(initialPrompt)
  useEffect(() => {
    if (isEditing) return
    const prev = appliedPromptRef.current
    if (prev === initialPrompt) return
    appliedPromptRef.current = initialPrompt

    const prevPrefill = prev ? `${prev}\n\n` : ''
    const nextPrefill = initialPrompt ? `${initialPrompt}\n\n` : ''
    setBody((current) => {
      if (!current.trim() || current === prevPrefill) return nextPrefill
      return initialPrompt ? `${nextPrefill}${current}` : current
    })
    setTitle((current) => {
      const untouched = !current.trim() || (prev !== '' && current === truncate(prev, 120))
      return untouched ? (initialPrompt ? truncate(initialPrompt, 120) : '') : current
    })
    if (initialPrompt) setIsRitual(true)
  }, [initialPrompt, isEditing])

  const contextSummary = useMemo(() => {
    const parts: string[] = []

    if (initialArea) parts.push(initialArea)
    if (initialTheme) parts.push(initialTheme)
    if (initialWeek) parts.push(`Week ${initialWeek}`)
    if (initialStart && initialEnd) parts.push(`${initialStart} to ${initialEnd}`)

    return parts
  }, [initialArea, initialTheme, initialWeek, initialStart, initialEnd])

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsSaving(true)
    setError(null)
    setSavedMessage(null)
    setJoinedPatterns([])

    try {
      const response = await fetch(initialEntry ? `/api/journal/${initialEntry.id}` : '/api/journal', {
        method: initialEntry ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || null,
          body,
          ...(!initialEntry ? { entry_date: entryDate } : {}),
          is_ritual: isRitual,
          ...(consentV2Enabled ? consent : { include_in_stelloquy: legacyOracleMemory }),
          ...(!initialEntry
            ? {
                transit_context:
                  initialPrompt || initialArea || initialTheme || initialContext
                    ? {
                        // The API keeps at most 500 characters of the prompt beside the sky.
                        prompt: initialPrompt ? initialPrompt.slice(0, 500) : undefined,
                        area: initialArea ? initialArea.slice(0, 120) : undefined,
                        theme: initialTheme ? initialTheme.slice(0, 200) : undefined,
                        week: initialWeek ? Number(initialWeek) : undefined,
                        start: initialStart || undefined,
                        end: initialEnd || undefined,
                        context: initialContext ? initialContext.slice(0, 2000) : undefined,
                      }
                    : null,
              }
            : {}),
        }),
      })

      const payload = (await response.json()) as (RecentJournalEntry & {
        error?: string
        /** Only on a new entry: the patterns it was written under. */
        joined_patterns?: JoinedPattern[]
      })

      if (!response.ok) {
        throw new Error(payload.error || 'Failed to save journal entry')
      }

      setJoinedPatterns(Array.isArray(payload.joined_patterns) ? payload.joined_patterns : [])

      const isNowInMemory = Boolean(payload.include_in_stelloquy)
      if (initialEntry) {
        if (isNowInMemory !== savedMemoryIncluded) {
          setMemoryCount((current) => current + (isNowInMemory ? 1 : -1))
        }
        setSavedMemoryIncluded(isNowInMemory)
      } else {
        setEntryCount((current) => current + 1)
        if (isNowInMemory) setMemoryCount((current) => current + 1)
      }

      if (initialEntry) {
        setSavedMessage('Changes saved.')
      } else if (consentV2Enabled) {
        setSavedMessage(journalConsentSaveMessage(consent))
      } else {
        setSavedMessage(
          legacyOracleMemory
            ? 'Saved. This entry is now part of Stelloquy memory.'
            : 'Saved. This entry can stay in your journal without being added to Stelloquy memory.',
        )
      }
      setLastSavedEntry({ title: title.trim() || null, body, linkId: payload.include_in_insights ? payload.id : undefined })
      if (!initialEntry) {
        setBody(initialPrompt ? `${initialPrompt}\n\n` : '')
        setTitle(initialPrompt ? truncate(initialPrompt, 120) : '')
        setIsRitual(Boolean(initialPrompt))
        setLegacyOracleMemory(false)
        setConsent(initialNewEntryConsent ?? { ...PRIVATE_CONSENT })
      }
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save journal entry')
    } finally {
      setIsSaving(false)
    }
  }

  const wordCount = body.trim() ? body.trim().split(/\s+/).length : 0

  return (
    <div className="jr-page space-y-6">
      {memoryDefaultsEnabled && memoryPromptOpen && !initialEntry ? (
        <JournalMemoryModePrompt
          hasOracleAccess={hasOracleAccess}
          hasPastEntries={entryCount > 0}
          onComplete={(mode) => {
            setMemoryPromptOpen(false)
            // The draft below was seeded with the included default; follow the choice.
            if (mode === 'choose_each') setConsent({ ...PRIVATE_CONSENT })
            router.refresh()
          }}
        />
      ) : null}
      <SkyHeader
        feature="journal"
        level={iaJournalShell ? 2 : 1}
        kicker={iaJournalShell ? null : 'Journal'}
        title="In your own words"
        lede="Each entry is stamped with the sky above it. That stamp is what lets a pattern form."
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <span className="channel-mine channel-pill">
              {entryCount} {entryCount === 1 ? 'entry' : 'entries'}
            </span>
            <span className="channel-memory channel-pill">{memoryCount} in memory</span>
            {readingImportEnabled ? (
              <Link href="/journal/readings" className="channel-mine channel-pill transition-colors hover:text-bone">
                Brought in
              </Link>
            ) : null}
            {blueprintYear ? (
              <Link href="/blueprint" className="channel-sky channel-pill transition-colors hover:text-bone">
                {blueprintYear} blueprint
              </Link>
            ) : null}
          </div>
        }
      />

      {readingImportEnabled && !isEditing && importedCount === 0 && !inviteDismissed ? (
        <BringInInvite onDismiss={dismissInvite} />
      ) : null}

      <section className="jr-desk channel-mine channel-panel relative overflow-hidden px-6 py-6">
        {readingImportEnabled && !isEditing ? (
          <div className="mb-5">
            <JournalModeSwitch active="write" />
          </div>
        ) : null}
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="channel-kicker">{isEditing ? 'Journal entry' : 'Compose'}</p>
            <h2 className="mt-1.5 font-display text-[1.4rem] text-bone">
              {isEditing ? 'Edit entry' : 'New entry'}
            </h2>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {isEditing ? (
              <Link
                href="/journal"
                className="inline-flex items-center rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted transition-colors hover:text-bone"
              >
                New entry
              </Link>
            ) : null}
            <button
              type="button"
              onClick={handleOpenStelloquy}
              className="inline-flex items-center rounded-xl border border-plum-400/30 bg-plum-400/10 px-4 py-2 text-sm text-plum-200 transition-colors hover:bg-plum-400/18"
            >
              Open Stelloquy
            </button>
          </div>
        </div>

        {entryLoadError ? (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300"
          >
            {entryLoadError}
          </div>
        ) : null}

        {contextSummary.length > 0 ? (
          <div className="channel-sky mt-5 rounded-[1.1rem] border border-border/60 bg-stone-950/50 p-5">
            <p className="channel-kicker">Window context</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {contextSummary.map((item) => (
                <span key={item} className="channel-pill">
                  {item}
                </span>
              ))}
            </div>
            {initialContext ? <p className="mt-4 text-sm leading-7 text-bone-muted">{initialContext}</p> : null}
          </div>
        ) : null}

        {skyStampSlot && (isEditing || !skyStampDate || !entryDate || entryDate === skyStampDate) ? (
          <div className="jr-stamp relative mt-5 rounded-[1.1rem] border border-white/10 bg-stone-950/40 px-4 py-3.5">{skyStampSlot}</div>
        ) : skyStampSlot ? (
          <p className="mt-5 text-xs text-bone-muted">The sky for this date is stamped when you save.</p>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 md:grid-cols-[1fr_180px]">
            <label className="block">
              <span className="mb-2 block text-[0.8125rem] font-medium text-bone-muted/60">
                Title
              </span>
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Optional title"
                maxLength={160}
                className="w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone placeholder:text-bone-muted/40 focus:outline-none focus:ring-1 focus:ring-moss-400"
              />
            </label>

            <label className="block">
              <span className="mb-2 block text-[0.8125rem] font-medium text-bone-muted/60">
                Entry date
              </span>
              <input
                type="date"
                value={entryDate}
                onChange={(event) => setEntryDate(event.target.value)}
                disabled={isEditing}
                title={
                  isEditing
                    ? 'The original entry date and sky context are preserved when editing.'
                    : undefined
                }
                className="w-full rounded-xl border border-border/80 bg-stone-950/80 px-4 py-3 text-sm text-bone focus:outline-none focus:ring-1 focus:ring-moss-400 disabled:cursor-not-allowed disabled:opacity-65"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-2 block text-[0.8125rem] font-medium text-bone-muted/60">
              Reflection
            </span>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="Write what feels true, what the prompt stirs, or what this window is asking of you."
              rows={12}
              maxLength={12000}
              className="jr-paper w-full resize-y rounded-[1.1rem] border border-border/80 bg-stone-950/80 px-4 py-4 text-sm leading-7 text-bone placeholder:text-bone-muted/40 focus:outline-none focus:ring-1 focus:ring-moss-400"
            />
            <span aria-live="polite" className="mt-1.5 block text-right text-xs text-bone-muted/70">
              {wordCount ? `${wordCount} ${wordCount === 1 ? 'word' : 'words'}` : 'Nothing has to be finished'}
            </span>
          </label>

          <div className="flex flex-wrap gap-2">
            <label
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[0.8rem] transition-colors ${ isRitual ? 'border-moss-400/45 bg-moss-500/12 text-moss-200' : 'border-border/70 bg-stone-950/60 text-bone-muted hover:text-bone' }`}
              title="Ritual or intentional grounding entry"
            >
              <input
                type="checkbox"
                checked={isRitual}
                onChange={(event) => setIsRitual(event.target.checked)}
                className="h-3.5 w-3.5 rounded border-border/80 bg-stone-950/80 text-moss-300 focus:ring-moss-400"
              />
              Ritual entry
            </label>

            {!consentV2Enabled ? (
              <label
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-[0.8rem] transition-colors ${ legacyOracleMemory ? 'border-plum-400/50 bg-plum-400/14 text-plum-200' : 'border-border/70 bg-stone-950/60 text-bone-muted hover:text-bone' }`}
                title="Future Stelloquy conversations can draw from this entry"
              >
                <input
                  type="checkbox"
                  checked={legacyOracleMemory}
                  onChange={(event) => setLegacyOracleMemory(event.target.checked)}
                  className="h-3.5 w-3.5 rounded border-border/80 bg-stone-950/80 text-plum-300 focus:ring-plum-400"
                />
                Add to Stelloquy memory
              </label>
            ) : null}
          </div>

          {consentV2Enabled ? (
            <JournalConsentControls
              value={consent}
              onChange={setConsent}
              disabled={isSaving}
              hasOracleAccess={hasOracleAccess}
              simplifiedMemoryUi={memoryDefaultsEnabled}
            />
          ) : null}

          {error ? (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          ) : null}

          {savedMessage ? (
            <div className="rounded-xl border border-moss-500/35 bg-moss-500/10 px-4 py-3 text-sm text-moss-200">
              {savedMessage}
            </div>
          ) : null}

          <JoinedPatternsNote patterns={joinedPatterns} />
          {lastSavedEntry?.linkId && <Link className="text-sm text-moss-200 underline" href={'/insights/connections?focus=entry:'+lastSavedEntry.linkId}>Connect this entry →</Link>}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSaving || body.trim().length === 0}
              className="jr-save rounded-xl border border-moss-400/50 bg-moss-500/30 px-5 py-3 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : isEditing ? 'Save changes' : 'Save entry'}
            </button>
            <button
              type="button"
              onClick={handleAskAfterSaving}
              disabled={!lastSavedEntry}
              title={lastSavedEntry ? undefined : 'Save an entry first'}
              className="text-sm text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline"
            >
              Continue with Stelloquy →
            </button>
          </div>
        </form>
        <Stars seed={101} count={18} />
      </section>

      <Link href="/insights" className="inline-block text-sm text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone">
        Back to Insights →
      </Link>

      {recentDay ? (
        <section className="space-y-3" aria-labelledby="journal-day-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-3 px-1">
            <p id="journal-day-heading" className="shell-eyebrow">Written on {recentDay.label}</p>
            <Link href="/journal" className="text-xs text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone">
              Latest entries →
            </Link>
          </div>
          {recentEntries.length ? null : (
            <p className="px-1 text-sm text-bone-muted">Nothing written on this day yet. The entry above is dated {recentDay.label}, if you&rsquo;d like to add one.</p>
          )}
        </section>
      ) : null}

      {recentEntries.length > 0 ? (
        <section className="space-y-3" aria-labelledby="journal-recent-heading">
          <div className="flex items-baseline justify-between gap-3 px-1">
            <p id="journal-recent-heading" className="shell-eyebrow">{recentDay ? `${recentEntries.length} ${recentEntries.length === 1 ? 'entry' : 'entries'} that day` : 'Recent entries'}</p>
            {iaJournal ? (
              <Link href="/journal/entries" className="text-xs text-bone-muted underline decoration-border underline-offset-4 transition-colors hover:text-bone">
                All {entryCount} →
              </Link>
            ) : null}
          </div>
          <ul className="space-y-2">
            {recentEntries.map((row, i) => (
              <li key={row.id} className="ih-item" style={{ animationDelay: `${(0.15 + i * 0.07).toFixed(2)}s` }}>
                <Link
                  href={`/journal?entry=${encodeURIComponent(row.id)}`}
                  className="jr-entry channel-mine channel-card block px-5 py-4 transition-colors hover:text-bone"
                >
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-bone-muted/80 font-semibold">
                    <span>{row.dateLabel}{row.sky ? ` · ${row.sky}` : ''}</span>
                    {row.context ? <span className="channel-sky channel-pill">For {row.context}</span> : null}
                    {row.mood ? <span className="channel-pill">Felt {row.mood}</span> : null}
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-bone">{row.title}</p>
                  <p className="mt-1 text-sm leading-6 text-bone-muted">{row.excerpt}</p>
                  <p className="mt-2 text-xs text-bone-muted/80">{row.consent}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-2">
        <p className="shell-eyebrow px-1">Prompts to start from</p>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/journal?prompt=What%20feels%20worth%20keeping%20in%20memory%20right%20now%3F"
            className="jr-prompt channel-memory channel-pill transition-colors hover:text-bone"
          >
            <span aria-hidden className="mr-1.5">✦</span>Worth keeping in memory
          </Link>
          <Link
            href="/journal?prompt=What%20part%20of%20the%20annual%20blueprint%20am%20I%20living%20right%20now%3F"
            className="jr-prompt channel-sky channel-pill transition-colors hover:text-bone"
          >
            <span aria-hidden className="mr-1.5">✦</span>Living the blueprint
          </Link>
        </div>
      </section>

      {hasOracleAccess ? (
        <Link
          href={patternsPageHref(iaJournal)}
          className="jr-entry channel-ai channel-card group flex items-center gap-4 px-5 py-4"
        >
          <span aria-hidden="true" className="channel-dot" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-bone">Patterns {BRAND.product} has noticed</p>
            <p className="mt-0.5 text-xs leading-6 text-bone-muted">
              Recurring moons and transits, saved conversations, and the living mind map.
            </p>
          </div>
          <span
            aria-hidden="true"
            className="text-base text-leather-200 transition-transform group-hover:translate-x-0.5"
          >
            →
          </span>
        </Link>
      ) : null}
    </div>
  )
}
