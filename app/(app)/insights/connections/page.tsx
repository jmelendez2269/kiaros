import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { requireOracleAccess } from '@/lib/commerce/access'
import { loadItems, loadEdges, loadSkies } from '@/lib/connections/load'
import { selectSkies, type Preview } from '@/lib/connections/explorer'
import { oracleOnly } from '@/lib/connections/model'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { todayISO } from '@/lib/today/get-today-context'
import { Connections } from '@/components/connections/Connections'
import { loadHints } from '@/lib/connections/load-hints'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { historyImportEnabled } from '@/lib/history-import/flag'
import Link from 'next/link'

export const metadata = { title: 'Connections — Kairos' }
export default async function Page({ searchParams }: { searchParams: Promise<{ focus?: string }> }) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const db = await createServerSupabase()
  const [all, links, denied, params, location, moments] = await Promise.all([
    loadItems().catch(() => null),
    loadEdges().catch(() => null),
    requireOracleAccess(userId),
    searchParams,
    db
      .from('user_profiles')
      .select('birth_lat,birth_lng,birth_tz,planner_lat,planner_lng,planner_tz')
      .maybeSingle(),
    db.from('personal_moments').select('id,energy').not('energy', 'is', null),
  ])
  if (!all || !links || moments.error || location.error)
    return <DataUnavailable title="Your connections couldn’t load." />
  const items = all
    .filter((i) => !denied || !oracleOnly(i.key))
    .sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))
  const keys = new Set(items.map((i) => i.key))
  const edges = links.filter((e) => keys.has(e.a) && keys.has(e.b))
  const focus = typeof params.focus === 'string' ? params.focus : undefined
  const selected = focus
  const skies =
    selected?.startsWith('entry:') && keys.has(selected) && !denied ? await loadSkies().catch(() => []) : []
  const reference = skies.find((s) => 'entry:' + s.id === selected)
  const matches = reference
    ? selectSkies(
        reference,
        skies.filter((s) => keys.has('entry:' + s.id)),
      )
    : []
  const entryIds =
    selected?.startsWith('entry:') && keys.has(selected)
      ? [selected, ...matches.map((m) => m.key)].map((k) => k.slice(6))
      : []
  const [passage, journals, aspects] = await Promise.all([
    selected?.startsWith('capture:') && keys.has(selected)
      ? db
          .from('oracle_captures')
          .select('captured_text,source_role')
          .eq('id', selected.slice(8))
          .eq('include_in_insights', true)
          .maybeSingle()
      : null,
    entryIds.length
      ? db
          .from('journal_entries')
          .select('id,body,mood_tag')
          .in('id', entryIds)
          .eq('include_in_insights', true)
      : null,
    matches.length
      ? db
          .from('journal_entry_aspects')
          .select('journal_entry_id,aspect_key,orb,applying')
          .in('journal_entry_id', entryIds)
      : null,
  ])
  const previews: Record<string, Preview> = {}
  for (const j of journals?.data ?? [])
    previews['entry:' + j.id] = {
      text: j.body.length > 240 ? j.body.slice(0, 237) + '…' : j.body,
      mood: j.mood_tag,
    }
  const hints = selected && items.some((i) => i.key.startsWith('take:')) ? await loadHints(db, items, !denied).catch(() => ({})) : undefined
  return (
    <>
      {historyImportEnabled() ? (
        <p className="mx-auto max-w-6xl px-4 pt-5 text-sm sm:px-6">
          <Link href="/insights/connections/import" className="text-leather-200 underline">
            Arrive with ten years of history
          </Link>
        </p>
      ) : null}
    <Connections
      hints={hints}
      items={items}
      edges={edges}
      energy={Object.fromEntries((moments.data ?? []).map((m) => ['moment:' + m.id, m.energy]))}
      today={todayISO(resolvePlannerLocation(location.data).timeZone)}
      focus={focus}
      oracle={!denied}
      excerpt={passage?.data?.captured_text}
      speaker={passage?.data?.source_role === 'user' ? 'Your words' : 'Stelloquy'}
      previews={previews}
      aspects={(aspects?.data ?? []).filter((a) => previews['entry:' + a.journal_entry_id])}
      matches={matches}
    />
    </>
  )
}
