import { createServerSupabase } from '@/lib/supabase/server'
import { JournalComposer } from '@/components/journal/JournalComposer'
import { studyPromptForDay } from '@/components/studies/StudyPrompt'
import { memberHasOracleAccess } from '@/lib/commerce/member-oracle-access'
import type { ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import { isIaJournalEnabled, isJournalConsentV2Enabled, isMemoryDefaultsEnabled, isReadingImportEnabled } from '@/lib/feature-flags'
import { loadImportedReading } from '@/lib/journal/load-imported-reading'
import { ReadingView } from '@/components/journal/ReadingView'
import { loadJournalMemorySettings } from '@/lib/journal/load-memory-settings'
import { resolveNewEntryConsent } from '@/lib/journal/memory-defaults'
import type { JournalConsentState } from '@/lib/journal/consent'
import { auth } from '@clerk/nextjs/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { resolveMoonRitualPromptForJournal } from '@/lib/journal/resolve-moon-ritual-prompt'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { JournalSkyStamp } from '@/components/journal/JournalSkyStamp'
import { loadSkyStamp } from '@/lib/journal/load-sky-stamp'
import { checkInFromRow, checkInSummary } from '@/lib/today/check-in-options'
import { recentEntryRow, type RecentEntrySource } from '@/lib/journal/recent-entries'
import { isMockTodayDateAllowed, MOCK_TODAY_QUERY_PARAM, parseMockTodayDateParam, resolveTodayDateISO } from '@/lib/today/mock-today-date'

export default async function JournalPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined> | undefined>
}) {
  const params = (await searchParams) ?? {}
  const supabase = await createServerSupabase()
  const { userId } = await auth()
  const currentYear = new Date().getFullYear()
  const consentV2Enabled = isJournalConsentV2Enabled()
  const memoryDefaultsEnabled = isMemoryDefaultsEnabled() && consentV2Enabled

  function value(key: string) {
    const raw = params[key]
    return Array.isArray(raw) ? raw[0] : raw
  }

  const selectedEntryId = value('entry') ?? ''
  // ?date=YYYY-MM-DD (from a day on the calendar): the entries written that day, instead of the latest.
  const rawDay = value('date') ?? ''
  const dayFilter = /^\d{4}-\d{2}-\d{2}$/.test(rawDay) ? rawDay : null

  const [oracleMemoryRes, journalEntriesRes, profileRes, selectedEntryRes, recentRes] = await Promise.all([
    supabase.from('journal_entries').select('id', { count: 'exact', head: true }).eq('include_in_stelloquy', true),
    supabase.from('journal_entries').select('id', { count: 'exact', head: true }),
    supabase
      .from('user_profiles')
      .select('id, plan_year, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz')
      .maybeSingle(),
    selectedEntryId
      ? supabase
          .from('journal_entries')
          .select(
            'id, title, body, entry_date, is_ritual, oracle_memory, include_in_insights, include_in_stelloquy, memory_pinned, memory_importance',
          )
          .eq('id', selectedEntryId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('journal_entries')
      .select('id, title, body, entry_date, lunar_phase, lunar_sign, include_in_insights, include_in_stelloquy, transit_context, mood_tag')
      .match(dayFilter ? { entry_date: dayFilter } : {})
      .order('entry_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(dayFilter ? 20 : 4),
  ])
  const recentEntries = ((recentRes.data ?? []) as RecentEntrySource[]).map(recentEntryRow)

  let showMemoryPrompt = false
  let initialNewEntryConsent: JournalConsentState | undefined
  let hasOracleAccess = false

  if (memoryDefaultsEnabled && profileRes.data?.id && userId) {
    const memorySettings = await loadJournalMemorySettings(supabase, profileRes.data.id)
    showMemoryPrompt = memorySettings.memory_mode_prompted_at === null

    const { data: entitlements } = await supabase
      .from('product_entitlements')
      .select('*')
      .eq('user_id', profileRes.data.id)
    hasOracleAccess = await memberHasOracleAccess(
      profileRes.data.id,
      (entitlements ?? []) as ProductEntitlementRecord[],
    )
    initialNewEntryConsent = resolveNewEntryConsent(memorySettings, hasOracleAccess, undefined)
  }

  const initialRitual = value('ritual') === '1' || value('ritual') === 'true'
  const explicitPromptInUrl = params.prompt !== undefined
  let initialPrompt = value('prompt') ?? ''
  if (!selectedEntryId && !explicitPromptInUrl) {
    const { timeZone } = resolvePlannerLocation(profileRes.data)
    const moonPrompt = resolveMoonRitualPromptForJournal(initialRitual, timeZone)
    if (moonPrompt) initialPrompt = moonPrompt
  }
  const initialArea = value('area') ?? ''
  const initialTheme = value('theme') ?? ''
  const initialWeek = value('week') ?? ''
  const initialStart = value('start') ?? ''
  const initialEnd = value('end') ?? ''
  const initialContext = value('context') ?? ''

  const iaJournalShell = isIaJournalEnabled()

  // The sky above the entry: the entry's own date when editing, else today (previews can set ?mockToday=).
  const { timeZone: stampTz } = resolvePlannerLocation(profileRes.data)
  const rawMock = params[MOCK_TODAY_QUERY_PARAM]
  const mockToday = isMockTodayDateAllowed() ? parseMockTodayDateParam(Array.isArray(rawMock) ? rawMock[0] : rawMock) : null
  const skyStampDate = selectedEntryRes.data?.entry_date ?? dayFilter ?? resolveTodayDateISO({ timeZone: stampTz, mockToday })
  const readingImportEnabled = isReadingImportEnabled()
  const [skyStamp, dayLogRes, importedReading, importedCountRes] = await Promise.all([
    loadSkyStamp(supabase, profileRes.data?.id, skyStampDate).catch(() => null),
    supabase.from('daily_logs').select('energy_level, mood_tag').eq('log_date', skyStampDate).maybeSingle(),
    readingImportEnabled && selectedEntryRes.data
      ? loadImportedReading(supabase, selectedEntryRes.data.id).catch(() => null)
      : Promise.resolve(null),
    readingImportEnabled && !selectedEntryId
      ? supabase.from('journal_entries').select('id', { count: 'exact', head: true }).eq('entry_source', 'reading_import')
      : Promise.resolve({ count: null, error: null }),
  ])
  // Unknown counts as "has some", so a failed count never shows the first-import invitation.
  const importedCount = importedCountRes.error ? 1 : (importedCountRes.count ?? 1)
  const dayCheckIn = checkInSummary(checkInFromRow(dayLogRes.data))
  const stampIsToday = skyStampDate === resolveTodayDateISO({ timeZone: stampTz, mockToday })
  const skyStampLabel = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${skyStampDate}T12:00:00Z`))

  const research = stampIsToday ? await studyPromptForDay(skyStampDate, true).catch(() => null) : null
  const skyStampSlot = <>{skyStamp ? <JournalSkyStamp stamp={skyStamp} dateLabel={skyStampLabel} checkIn={dayCheckIn} offerCheckIn={stampIsToday} /> : null}{research}</>

  // A reading brought in from elsewhere opens as the conversation, the cards and Kairos's read.
  if (importedReading) {
    return (
      <ReadingView
        key={importedReading.id}
        reading={importedReading}
        todayISO={resolveTodayDateISO({ timeZone: stampTz, mockToday })}
        skyStampSlot={skyStampSlot}
        photoFailed={value('photo') === 'failed'}
        consentV2Enabled={consentV2Enabled}
        memoryDefaultsEnabled={memoryDefaultsEnabled}
        hasOracleAccess={hasOracleAccess}
        iaJournalShell={iaJournalShell}
      />
    )
  }

  return (
    <JournalComposer
      key={selectedEntryRes.data?.id ?? `new-entry:${dayFilter ?? ''}`}
      iaJournalShell={iaJournalShell}
      skyStampDate={skyStampDate}
      skyStampSlot={skyStampSlot}
      initialEntry={selectedEntryRes.data}
      entryLoadError={
        selectedEntryId && (selectedEntryRes.error || !selectedEntryRes.data)
          ? 'That journal entry could not be opened. It may no longer be available.'
          : null
      }
      initialPrompt={initialPrompt}
      initialRitual={initialRitual}
      initialArea={initialArea}
      initialTheme={initialTheme}
      initialWeek={initialWeek}
      initialStart={initialStart}
      initialEnd={initialEnd}
      initialContext={initialContext}
      journalEntriesCount={journalEntriesRes.error ? 0 : (journalEntriesRes.count ?? 0)}
      oracleMemoryCount={oracleMemoryRes.error ? 0 : (oracleMemoryRes.count ?? 0)}
      blueprintYear={
        profileRes.data?.plan_year === currentYear || profileRes.data?.plan_year === getPlannerYearWithOverride()
          ? profileRes.data.plan_year
          : null
      }
      consentV2Enabled={consentV2Enabled}
      memoryDefaultsEnabled={memoryDefaultsEnabled}
      showMemoryPrompt={showMemoryPrompt}
      initialNewEntryConsent={initialNewEntryConsent}
      hasOracleAccess={hasOracleAccess}
      recentEntries={recentEntries}
      recentDay={dayFilter && !selectedEntryRes.data ? { date: dayFilter, label: skyStampLabel } : null}
      readingImportEnabled={readingImportEnabled}
      importedCount={importedCount}
    />
  )
}
