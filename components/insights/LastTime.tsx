import Link from 'next/link'
import type { ReactElement } from 'react'
import { K } from '@/components/almanac'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import { requireOracleAccess } from '@/lib/commerce/access'
import { daySky, transitPrompt } from '@/lib/forecasts/day-sky'
import { demoChannel, externalSource, watch } from '@/lib/forecasts/model'
import { returningSky } from '@/lib/insights/returning-sky'
import { buildAspectKey } from '@/lib/journal/intelligence'
import { createServerSupabase } from '@/lib/supabase/server'

type Props = { profileId: string; today: string; fallback?: ReactElement } & (
  { accessGranted: true } | { clerkId: string }
)

async function guidance(profileId: string, date: string) {
  const plan = await loadBlueprintForYear(profileId, Number(date.slice(0, 4)), false)
  const week = plan?.blueprint.weeks.find(w => w.startDate <= date && date <= w.endDate)
  return week?.intentions?.[0] || week?.theme
}

async function loadComparison(props: Props) {
  if ('clerkId' in props && await requireOracleAccess(props.clerkId)) return null
  const { profileId, today } = props
  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles')
    .select('id,natal_chart,birth_date,birth_time,birth_tz,birth_time_unknown,birth_lat,birth_lng,house_system')
    .eq('id', profileId).maybeSingle()
  const sky = profile && daySky(profile, today)
  if (!sky?.transits.length) return null
  const { data: stamps } = await db.from('journal_entry_aspects')
    .select('aspect_key,natal_longitude,entry_date,journal_entry_id,journal_entries!inner(include_in_insights)')
    .eq('user_id', profileId).eq('journal_entries.include_in_insights', true)
    .in('aspect_key', sky.transits.map(buildAspectKey)).lt('entry_date', today)
    .order('entry_date', { ascending: false }).limit(500)
  const match = returningSky(sky.transits, stamps ?? [])
  if (!match) return null
  const { stamp, hit } = match
  const past = stamp.entry_date
  const journal = (date: string) => db.from('journal_entries').select('id,body')
    .eq('user_id', profileId).eq('include_in_insights', true).eq('entry_date', date)
  const [then, now, before, current, forecasts] = await Promise.all([
    journal(past).eq('id', stamp.journal_entry_id).maybeSingle(),
    journal(today).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    guidance(profileId, past).catch(() => null),
    guidance(profileId, today).catch(() => null),
    db.from('forecasts').select('id,astrologer,title,video,seconds,source_url,channel,note,origin,cadence')
      .eq('user_id', profileId).lte('starts', past).gte('ends', past)
      .order('starts', { ascending: false }).limit(3),
  ])
  if (!then.data?.body.trim()) return null
  return { past, hit, then: then.data, now: now.data, before, current, forecasts: forecasts.data ?? [] }
}

const dateLabel = (date: string) => new Date(date).toLocaleDateString('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})

function excerpt(text: string) {
  const compact = text.trim().replace(/\s+/g, ' ')
  if (compact.length <= 200) return compact
  const end = compact.lastIndexOf(' ', 200)
  return compact.slice(0, end > 120 ? end : 200) + '…'
}

export async function LastTime(props: Props) {
  const data = await loadComparison(props).catch(() => null)
  if (!data) return props.fallback ?? null
  const { past, hit, then, now, before, current, forecasts } = data
  const question = transitPrompt(hit.natalPlanet, hit.aspect)
  const prompt = `Looking back at ${dateLabel(past)}, what feels different today? ${question}`
  const link = 'underline underline-offset-4'
  return (
    <details className="shell-panel group min-w-0 rounded-2xl p-5 text-sm leading-relaxed [overflow-wrap:anywhere]" style={{ color: K.ink }}>
      <summary className="cursor-pointer list-none">
        <span className="flex items-center justify-between gap-3">
          <span className="text-xl" style={{ fontFamily: K.fSerif }}>Last time this happened</span>
          <span aria-hidden className="text-xl group-open:rotate-180">⌄</span>
        </span>
        <span className="block mt-1" style={{ color: K.inkDim }}>
          You wrote this on {dateLabel(past)} under the same transit
        </span>
        <span className="mt-2 line-clamp-2 group-open:hidden">“{excerpt(then.body)}”</span>
        <span className="mt-2 block group-open:hidden">Compare then and now →</span>
      </summary>
      <p className="my-3" style={{ color: K.inkDim }}>
        <strong>{hit.planet} {hit.aspect} your {hit.natalPlanet}</strong> · This angle to your birth chart moved out of range and is back today.
      </p>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
        {[
          { label: 'Then', date: past, entry: then, plan: before },
          { label: 'Now', date: props.today, entry: now, plan: current },
        ].map(({ label, date, entry, plan }) => (
          <div key={label} className="min-w-0 space-y-3 rounded-xl p-4" style={{ background: K.bg2, border: '1px solid ' + K.line }}>
            <strong>{label} · {dateLabel(date)}</strong>
            {entry?.body.trim() ? <div>
              <p className="line-clamp-4">“{excerpt(entry.body)}”</p>
              <Link className={link} href={'/journal?entry=' + entry.id}>Read journal entry</Link>
            </div> : <p>{question}</p>}
            {plan && <p style={{ color: K.inkDim }}><strong>Weekly Blueprint</strong><br />{plan}</p>}
          </div>
        ))}
      </div>
      {forecasts.length > 0 && <div className="mt-4 space-y-3">
        <strong>Saved forecasts covering {dateLabel(past)}</strong>
        {forecasts.map(f => {
          const source = demoChannel(f.channel) ? null : f.video ? watch(f.video, f.seconds) : externalSource(f.source_url)
          return <div key={f.id}>
            <Link className={link} href={'/forecasts?open=' + f.id + '#forecast-' + f.id}>{f.astrologer} · {f.title}</Link>
            {f.note && <p className="line-clamp-2" style={{ color: K.inkDim }}>{f.origin === 'import' ? 'From your upload' : 'Your note'} · {excerpt(f.note)}</p>}
            {source && <a className={link} href={source} target="_blank" rel="noopener noreferrer">Open original ↗</a>}
          </div>
        })}
      </div>}
      <Link className={'mt-4 inline-block ' + link} href={'/journal?prompt=' + encodeURIComponent(prompt)}>
        Write about what’s changed →
      </Link>
    </details>
  )
}
