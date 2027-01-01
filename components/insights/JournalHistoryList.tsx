'use client'

import { useState, type ReactNode } from 'react'
import { entryContext, entryContextLabel } from '@/lib/journal/entry-context'
import { JournalConsentControls } from '@/components/journal/JournalConsentControls'
import { journalConsentSaveMessage, type JournalConsentState } from '@/lib/journal/consent'
import { memoryName } from '@/lib/connections/memory-name'
import { MoonDisc } from '@/components/insights/HomeParts'
import { phaseKey } from '@/lib/moon/phase-key'

export type RecentJournalEntry = {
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
  /** The day's check-in mood, when the member checked in that day. */
  mood_tag?: string | null
}

function truncate(value: string, max = 220) {
  return value.length <= max ? value : `${value.slice(0, max - 1)}...`
}

function getSkyLabel(entry: RecentJournalEntry) {
  if (entry.lunar_phase && entry.lunar_sign) {
    return `${entry.lunar_phase} Moon in ${entry.lunar_sign}`
  }

  if (entry.lunar_phase) return `${entry.lunar_phase} Moon`
  if (entry.lunar_sign) return `Moon in ${entry.lunar_sign}`
  return null
}

function entryDay(date: string) {
  const d = new Date(`${date}T12:00:00`)
  return {
    day: d.toLocaleDateString('en-US', { day: 'numeric' }),
    month: d.toLocaleDateString('en-US', { month: 'short' }),
    weekday: `${d.toLocaleDateString('en-US', { weekday: 'long' })}, ${d.getFullYear()}`,
  }
}

function consentFromEntry(entry: RecentJournalEntry): JournalConsentState {
  return {
    include_in_insights: entry.include_in_insights,
    include_in_stelloquy: entry.include_in_stelloquy,
    memory_pinned: entry.memory_pinned,
    memory_importance: entry.memory_importance,
  }
}

function sameConsent(left: JournalConsentState, right: JournalConsentState) {
  return (
    left.include_in_insights === right.include_in_insights &&
    left.include_in_stelloquy === right.include_in_stelloquy &&
    left.memory_pinned === right.memory_pinned &&
    left.memory_importance === right.memory_importance
  )
}

function JournalHistoryCard({
  entry,
  index,
  consentV2Enabled,
  hasOracleAccess,
  simplifiedMemoryUi,
}: {
  entry: RecentJournalEntry
  index: number
  consentV2Enabled: boolean
  hasOracleAccess: boolean
  simplifiedMemoryUi: boolean
}) {
  const initialConsent = consentFromEntry(entry)
  const [consent, setConsent] = useState<JournalConsentState>(initialConsent)
  const [savedConsent, setSavedConsent] = useState<JournalConsentState>(initialConsent)
  const [isEditing, setIsEditing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState<string | null>(null)
  const skyLabel = getSkyLabel(entry)
  const moonPhase = phaseKey(entry.lunar_phase)
  const day = entryDay(entry.entry_date)
  const contextLabel = entryContextLabel(entryContext(entry.transit_context))
  const hasChanges = !sameConsent(consent, savedConsent)

  function cancelEditing() {
    setConsent(savedConsent)
    setError(null)
    setSavedMessage(null)
    setIsEditing(false)
  }

  async function saveConsent() {
    setIsSaving(true)
    setError(null)
    setSavedMessage(null)

    try {
      const response = await fetch(`/api/journal/${entry.id}/consent`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(consent),
      })
      const payload = (await response.json()) as {
        consent?: JournalConsentState
        error?: string
      }

      if (!response.ok || !payload.consent) {
        throw new Error(payload.error || 'Failed to update journal permissions')
      }

      setConsent(payload.consent)
      setSavedConsent(payload.consent)
      setSavedMessage(journalConsentSaveMessage(payload.consent))
      setIsEditing(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Failed to update journal permissions')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <article className="ih-entry channel-card relative flex gap-4 px-4 py-5 md:gap-5 md:px-5" style={{ animationDelay: `${Math.min(index, 8) * 0.06}s` }}>
      <div className="flex w-14 flex-none flex-col items-center gap-1.5 pt-0.5 text-center">
        {moonPhase ? <MoonDisc phase={moonPhase} size={40} /> : <span aria-hidden className="mt-2 h-2.5 w-2.5 rounded-full" style={{ background: 'hsl(var(--channel) / 0.7)', boxShadow: '0 0 10px hsl(var(--channel) / 0.6)' }} />}
        <span className="font-serif text-[1.35rem] leading-none text-bone">{day.day}</span>
        <span className="text-[0.7rem] font-semibold uppercase tracking-[0.14em] text-bone-muted">{day.month}</span>
      </div>
      <div className="min-w-0 flex-1">
      <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between md:gap-3">
        <div className="min-w-0">
          <p className="font-serif text-[1.15rem] leading-snug text-bone">{memoryName({ id: entry.id, title: entry.title, body: entry.body, fallback: 'Untitled entry' })}</p>
          <p className="mt-1 text-[0.78rem] font-semibold text-bone-muted/70">{day.weekday}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:justify-end">
          {skyLabel ? <span className="channel-sky channel-pill">{skyLabel}</span> : null}
          {contextLabel ? <span className="channel-sky channel-pill">For {contextLabel}</span> : null}
          {entry.mood_tag ? <span className="channel-pill">Felt {entry.mood_tag}</span> : null}
          {(consentV2Enabled ? savedConsent.include_in_insights : false) ? (
            <span className="channel-ai channel-pill">Included</span>
          ) : null}
          {(consentV2Enabled ? savedConsent.include_in_stelloquy : entry.include_in_stelloquy) ? (
            <span className="channel-memory channel-pill">Stelloquy recall</span>
          ) : null}
          {consentV2Enabled && !simplifiedMemoryUi && savedConsent.memory_pinned ? (
            <span className="channel-memory channel-pill">Always remember</span>
          ) : null}
          {entry.is_ritual ? <span className="channel-pill">Ritual</span> : null}
        </div>
      </div>

      <p className="ih-excerpt mt-3 pl-3 text-sm leading-7 text-bone-muted">{truncate(entry.body, 180)}</p>
      {savedConsent.include_in_insights && <a className="relative inline-block py-2 text-sm text-moss-200 underline" href={'/insights/connections?focus=entry:'+entry.id}>Explore connections →</a>}

      {consentV2Enabled ? (
        <div className="mt-4 border-t border-border/55 pt-4">
          {isEditing ? (
            <div className="space-y-3">
              <JournalConsentControls
                value={consent}
                onChange={setConsent}
                disabled={isSaving}
                compact
                hasOracleAccess={hasOracleAccess}
                simplifiedMemoryUi={simplifiedMemoryUi}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={saveConsent}
                  disabled={isSaving || !hasChanges}
                  className="ih-channel-btn min-h-11 rounded-xl px-4 py-2.5 text-sm font-medium text-bone transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSaving ? 'Saving...' : 'Save permissions'}
                </button>
                <button
                  type="button"
                  onClick={cancelEditing}
                  disabled={isSaving}
                  className="min-h-11 rounded-xl border border-border/70 px-4 py-2.5 text-sm text-bone-muted transition-colors hover:text-bone disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSavedMessage(null)
                setIsEditing(true)
              }}
              className="ih-channel-ghost min-h-11 rounded-xl px-4 py-2.5 text-sm text-bone-muted transition-colors hover:text-bone"
            >
              Change permissions
            </button>
          )}

          {error ? (
            <p role="alert" className="mt-3 text-sm text-red-300">
              {error}
            </p>
          ) : null}
          {savedMessage ? (
            <p role="status" className="mt-3 text-sm" style={{ color: 'hsl(var(--channel))' }}>
              {savedMessage}
            </p>
          ) : null}
        </div>
      ) : null}
      </div>
    </article>
  )
}

export function JournalHistoryList({
  entries,
  consentV2Enabled,
  hasOracleAccess,
  simplifiedMemoryUi = false,
  emptyState,
}: {
  entries: RecentJournalEntry[]
  consentV2Enabled: boolean
  hasOracleAccess: boolean
  simplifiedMemoryUi?: boolean
  emptyState?: ReactNode
}) {
  return (
    <div className="channel-mine mt-5 space-y-3">
      {entries.length > 0 ? (
        entries.map((entry, index) => (
          <JournalHistoryCard
            key={entry.id}
            index={index}
            entry={entry}
            consentV2Enabled={consentV2Enabled}
            hasOracleAccess={hasOracleAccess}
            simplifiedMemoryUi={simplifiedMemoryUi}
          />
        ))
      ) : (
        emptyState ?? (
          <div className="ih-entry channel-card px-5 py-6 text-sm leading-7 text-bone-muted">
            No journal entries yet. The timing-window prompts from your area pages can open straight into the composer.
          </div>
        )
      )}
    </div>
  )
}
