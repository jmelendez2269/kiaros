import { loadThemes } from '@/lib/insights/load-themes'
import Link from 'next/link'
import { MoonStar, Sparkles, Star } from 'lucide-react'
import { DiscoveryFeed } from '@/components/connections/DiscoveryFeed'
import { loadItems, loadSkies } from '@/lib/connections/load'
import { kind, hub, oracleOnly, type Item } from '@/lib/connections/model'
import { memoryPatterns, pretty } from '@/lib/insights/memories'
import { memoryTitles, needsExcerpt } from '@/lib/insights/memory-titles'
import { createServerSupabase } from '@/lib/supabase/server'
import type { InsightsHome } from '@/lib/insights/load-home'
import { addDays } from '@/lib/reflections/periods'
import { PatternConstellations } from './PatternSky'
import { MemorySky } from './MemorySky'
import { ResearchPreview } from './ResearchPreview'
import { Seasons } from './Seasons'

const panel = 'shell-panel min-w-0 p-5'
async function labelJournalItems(items: Item[], today: string) {
  const entries = items
    .filter((item) => kind(item.key) === 'entry')
    .map((item) => ({ id: item.key.slice(6), title: item.label }))
  const pending = needsExcerpt(entries)
  if (pending.length) {
    const db = await createServerSupabase()
    for (let i = 0; i < pending.length; i += 80) {
      const batch = pending.slice(i, i + 80)
      const { data } = await db
        .from('journal_entries')
        .select('id,body,mood_tag')
        .eq('include_in_insights', true)
        .lte('entry_date', today)
        .in('id', batch.map((entry) => entry.id))
      for (const row of data ?? []) {
        const entry = batch.find((e) => e.id === row.id)
        if (entry) Object.assign(entry, { body: row.body?.slice(0, 640), mood_tag: row.mood_tag })
      }
    }
  }
  const saved = pending.length ? await loadThemes(await createServerSupabase()) : null
  const titles = memoryTitles(entries.map((e) => ({ ...e, saved: saved?.get(e.id)?.title })))
  return items.map((item) => kind(item.key) === 'entry'
    ? { ...item, label: titles.get(item.key.slice(6)) ?? item.label }
    : item)
}
const action = 'inline-flex items-center min-h-11 text-sm text-moss-200 hover:text-white'
export async function MemoryHome({
  home,
  today,
  oracle,
  beginning,
  reviewsHref,
  phase,
  sign,
}: {
  home: InsightsHome
  today: string
  oracle: boolean
  beginning: boolean
  reviewsHref: string
  phase: string
  sign: string
}) {
  const [all, skies] = await Promise.all([
    loadItems().catch(() => [] as Item[]),
    oracle ? loadSkies().catch(() => []) : [],
  ])
  const visible = all
    .filter(
      (i) =>
        i.day &&
        i.day <= today &&
        (oracle || !oracleOnly(i.key)) &&
        ['entry', 'moment', 'capture'].includes(kind(i.key)),
    )
    .sort((a, b) => b.day!.localeCompare(a.day!))
  const items = oracle ? await labelJournalItems(visible, today) : visible
  const patterns = memoryPatterns(
    home.sky,
    skies,
    items,
    today,
    home.retroDates,
    home.overhead.map((o) => o.id!),
  )
  const earlier = patterns.find((p) => p.activeToday && p.memories.some((m) => m.day < today))
  const then = earlier?.memories.find((m) => m.day < today)
  const recent = items.find((i) => kind(i.key) === 'entry' && i.day! > (then?.day ?? ''))
  const week = items
    .filter((i) => i.day! >= home.weekStart && i.day! < addDays(home.weekStart, 7) && kind(i.key) === 'entry')
    .reverse()
  const prompt = 'What feels familiar, and what would you do differently today?'
  return (
    <>
      {!beginning &&
        (patterns.some((p) => p.memories.length) ? (
          <MemorySky patterns={patterns} today={today} />
        ) : (
          <div>
            <PatternConstellations patterns={home.sky} hrefBase="/insights/map" />
            <Link className={action} href="/insights/map">
              Explore your patterns →
            </Link>
          </div>
        ))}
      <DiscoveryFeed
        today={today}
        oracle={oracle}
        phase={phase}
        sign={sign}
        aspects={home.activeAspects ?? []}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className={panel}>
            <h2 className="flex items-center gap-2 font-display text-2xl">
              <MoonStar size={20} />
              What today brings back
            </h2>
            <div className="flex flex-wrap gap-x-4">
              {home.overhead.map((p) => (
                <Link className={action} key={p.id} href={'/insights/map#pattern-' + p.id}>
                  {p.glyph} {p.label} · {p.entries} entries →
                </Link>
              ))}
            </div>
            {then ? (
              <>
                <div className="grid gap-2 border-l border-leather-200/40 pl-4">
                  <Link className="hover:text-moss-200" href={'/journal?entry=' + then.id}>
                    <small className="block text-leather-200">
                      {pretty(then.day)} · {home.overhead.find((p) => p.id === earlier?.id)?.label}
                    </small>
                    {then.label} ↗
                  </Link>
                  {recent && (
                    <Link className="hover:text-moss-200" href={'/journal?entry=' + recent.key.slice(6)}>
                      <small className="block text-leather-200">{pretty(recent.day!)} · Latest entry</small>
                      {recent.label} ↗
                    </Link>
                  )}
                </div>
                <Link className={action} href={'/journal?prompt=' + encodeURIComponent(prompt)}>
                  {prompt} →
                </Link>
              </>
            ) : !home.overhead.length ? (
              <p className="mt-3 text-sm text-bone-muted">
                {home.strongest
                  ? 'No repeat today. Your most frequent sky is ' + home.strongest.label + '.'
                  : 'As you journal, repeating skies will appear here.'}
              </p>
            ) : null}
          </section>
          {oracle && (
            <section className={panel}>
              <h2 className="flex items-center gap-2 font-display text-2xl">
                <Sparkles size={20} />
                Recurring themes
              </h2>
              <p className="my-2 text-sm text-bone-muted">
                {home.star
                  ? 'From ' + home.star.of + ' saved conversations with topics'
                  : 'Save a conversation to start your Mind Map.'}
              </p>
              {home.themes.map((t) => (
                <div
                  className="flex items-center justify-between gap-2 border-b border-white/10"
                  key={t.label}
                >
                  <Link
                    className="flex min-h-11 items-center gap-3 capitalize hover:text-moss-200"
                    href={'/insights/mind-map?topic=' + encodeURIComponent('theme:' + t.label)}
                  >
                    <Star
                      size={13 + Math.round(14 * Math.sqrt(t.count / home.star!.count))}
                      fill="currentColor"
                      className="text-leather-200"
                    />
                    {t.label.replaceAll('-', ' ')} · {t.count} ↗
                  </Link>
                  <Link className={action} href={hub('topic:theme:' + t.label)}>
                    Connections →
                  </Link>
                </div>
              ))}
              <Link className={action} href="/insights/mind-map">
                Explore your Mind Map →
              </Link>
            </section>
          )}
        </div>
        <section className={panel}>
          <div className="flex flex-wrap items-center justify-between">
            <h2 className="font-display text-2xl">
              Last week{' '}
              {home.week && <small className="text-base text-bone-muted"> · {home.week.label}</small>}
            </h2>
            <Link className={action} href={reviewsHref}>
              See your year →
            </Link>
          </div>
          {week.length > 0 && (
            <div className="flex snap-x gap-3 overflow-x-auto py-2">
              {week.map((i) => (
                <Link
                  key={i.key}
                  className="w-48 flex-none snap-start border-t border-moss-200/40 py-2 text-sm hover:text-moss-200"
                  href={'/journal?entry=' + i.key.slice(6)}
                >
                  <span className="mb-1 block text-xs text-moss-200">●　{pretty(i.day!)}</span>
                  {i.label} ↗
                </Link>
              ))}
            </div>
          )}
          {!home.week && !home.month && <p>Your first look back arrives after your first full week.</p>}
          <div className="flex flex-wrap gap-x-6">
            {[home.week, home.month].map(
              (r, i) =>
                r && (
                  <div className="max-w-md" key={r.href}>
                    {r.line && <p className="text-sm text-bone-muted">{r.line}</p>}
                    <Link className={action} href={r.href}>
                      {i ? 'Review ' + r.label : 'Look back on last week'} →
                    </Link>
                  </div>
                ),
            )}
          </div>
        </section>
        {!!items.length && <Seasons items={items} />}
        <ResearchPreview today={today} />
      </DiscoveryFeed>
    </>
  )
}
