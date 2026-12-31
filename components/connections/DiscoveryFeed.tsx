import { ifShared, loadOwnConsent } from '@/lib/context/load-consent'
import { createHash } from 'node:crypto'
import { createServerSupabase } from '@/lib/supabase/server'
import { loadItems, loadEdges, loadSkies, loadPreferences } from '@/lib/connections/load'
import { oracleOnly } from '@/lib/connections/model'
import { skyFinding, energyFindings, threads } from '@/lib/connections/discoveries'
import { Discoveries } from './Discoveries'
import Link from 'next/link'

export async function DiscoveryFeed({
  children,
  today,
  oracle,
  phase,
  sign,
  aspects,
}: {
  children?: React.ReactNode
  today: string
  oracle: boolean
  phase: string
  sign: string
  aspects: string[]
}) {
  const db = await createServerSupabase()
  const consent = await loadOwnConsent(db)
  const [items, edges, skies, prefs, logs, library] = await Promise.all([
    loadItems().catch(() => null),
    loadEdges().catch(() => null),
    loadSkies().catch(() => null),
    loadPreferences().catch(() => null),
    ifShared(consent.checkIns, () => db
      .from('daily_logs')
      .select('log_date,lunar_phase,energy_level,mood_tag')
      .lte('log_date', today)
      .order('log_date', { ascending: false })
      .limit(400)),
    db.from('forecasts').select('id,starts,ends'),
  ])
  if (!prefs)
    return (
      <>
        <Link className="shell-panel p-5" href="/insights/connections">
          Discoveries couldn’t load. Open connections →
        </Link>
        {children}
      </>
    )
  const sky = skyFinding(
    { id: 'today', entry_date: today, lunar_phase: phase, lunar_sign: sign, aspects },
    skies ?? [],
    new Map(items?.map((i) => [i.key, i.label])),
  )
  const connected = threads(
    (edges && items ? items : []).filter((i) => oracle || !oracleOnly(i.key)),
    edges ?? [],
    today,
  )
  const energy = energyFindings(logs.data ?? [], today).sort(
    (a, b) =>
      Math.abs(b.comparison.phase - b.comparison.overall) -
      Math.abs(a.comparison.phase - a.comparison.overall),
  )
  const personal = connected.filter((f) => f.category !== 'Forecast connections')
  const forecasts = connected
    .filter((f) => f.category === 'Forecast connections')
    .sort((a, b) => Number(b.personalRecord) - Number(a.personalRecord) || b.anchorDay!.localeCompare(a.anchorDay!))
  const periods = new Map(library.data?.map((f) => [f.id, f]))
  for (const f of forecasts) {
    const selected = f.evidence
      .map((e) => periods.get(e.href!.split('=')[1]))
      .filter((v) => !!v && v.starts <= f.anchorDay! && v.ends >= f.anchorDay!)
    if (selected.length >= 2)
      f.compareHref = '/forecasts/compare?day=' + f.anchorDay + selected.map((v) => '&pick=' + v!.id).join('')
  }
  function group(list: typeof connected, forecast = false) {
    const findings = list.map((f) => ({ ...f, id: createHash('sha256').update(f.id).digest('hex') }))
    const ids = new Set(findings.map((f) => f.id))
    return (
      <Discoveries
        forecast={forecast}
        findings={findings}
        prefs={prefs!.filter((p) => ids.has(p.discovery_id))}
        today={today}
        partial={!forecast && (!items || !edges || !skies || !!logs.error || !!library.error)}
      />
    )
  }
  return (
    <>
      {group([
        ...energy.slice(0, 1),
        ...personal.slice(0, 1),
        ...(sky ? [sky] : []),
        ...personal.slice(1),
        ...energy.slice(1),
      ])}
      {children}
      {forecasts.length > 0 && group(forecasts, true)}
    </>
  )
}
