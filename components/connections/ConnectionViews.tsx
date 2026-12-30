'use client'
import { useState } from 'react'
import Link from 'next/link'
import { MoonStar, Download, CalendarDays } from 'lucide-react'
import type { Item } from '@/lib/connections/model'
import {
  title,
  sourceName,
  type Preview,
  type TransitDetail,
  type selectSkies,
} from '@/lib/connections/explorer'
import { monthLabel } from '@/lib/insights/star-chart'
import { patternTitle } from '@/lib/insights/pattern-sky'
import { meaning } from '@/lib/insights/pattern-explorer'
import { pretty } from '@/lib/insights/memories'
import { MemoryCard } from '@/components/shared/MemoryCard'
export const pill =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10 aria-pressed:border-moss-200/60 aria-pressed:bg-moss-300/15 aria-pressed:text-moss-200 disabled:opacity-40'
export const panel = 'min-w-0 rounded-3xl border border-white/10 bg-stone-900/60 p-4 sm:p-5'
type Open = (i: Item) => void
export function YearStory({
  annual,
  selected,
  select,
  year,
  years,
  setYear,
  download,
  open,
  related,
}: {
  annual: Item[]
  selected: string
  select: (v: string) => void
  year: string
  years: string[]
  setYear: (v: string) => void
  download: () => void
  open: Open
  related: (i: Item) => Item[]
}) {
  const months = Array.from({ length: 12 }, (_, i) => year + '-' + String(i + 1).padStart(2, '0'))
  const groups = months.map((id) => annual.filter((i) => i.day?.startsWith(id)))

  const [limit, more] = useState(6)
  const active = months.includes(selected) ? selected : annual[0]?.day?.slice(0, 7)
  const current = groups[months.indexOf(active ?? '')] ?? []
  const rank = (i: Item) =>
    i.detail === 'Chapter' ? 0 : i.detail === 'Milestone' ? 1 : i.key.startsWith('forecast:') || i.key.startsWith('take:') ? 3 : 2
  const ordered = [...current].sort((a, b) => rank(a) - rank(b) || (a.day ?? '').localeCompare(b.day ?? ''))
  const peak = Math.max(1, ...groups.map((g) => g.length))
  return (
    <section className="grid gap-4">
      <div className={panel + ' grid gap-4 bg-gradient-to-br from-indigo-400/10 to-transparent'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-3xl">Your year in connections</h2>
          <select
            className={pill + ' bg-stone-950'}
            aria-label="Review year"
            value={year}
            onChange={(e) => {
              setYear(e.target.value)
              select('')
              more(6)
            }}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
        <p className="text-sm text-bone-muted">
          {annual.length} moments and connected items · {annual.filter((i) => i.detail === 'Chapter').length}{' '}
          chapters · {annual.filter((i) => i.detail === 'Milestone').length} milestones
        </p>
        <div className="grid grid-cols-4 gap-1 sm:grid-cols-6 lg:grid-cols-12">
          {months.map((m, i) => (
            <button
              key={m}
              aria-label={monthLabel(m)}
              aria-pressed={m === active}
              disabled={!groups[i].length}
              className="grid justify-items-center gap-1 rounded-xl border border-transparent py-2 text-xs hover:bg-white/5 aria-pressed:border-moss-200/50 aria-pressed:bg-moss-300/10 disabled:opacity-40"
              onClick={() => {
                select(m)
                more(6)
              }}
            >
              <span className="flex h-9 items-end">
                <span
                  className="w-4 rounded-t-md bg-gradient-to-t from-violet-400/60 to-teal-200"
                  style={{ height: (groups[i].length / peak) * 100 + '%' }}
                />
              </span>
              {monthLabel(m).slice(0, 3)} · {groups[i].length}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={pill} disabled={!annual.length} onClick={download}>
            <Download size={15} />
            Download year as text
          </button>
          <Link href="/year/unwrapped" className={pill}>
            Open yearly reflections →
          </Link>
        </div>
      </div>
      {active && (
        <h3 className="flex items-center gap-2 font-display text-2xl">
          <CalendarDays size={19} />
          {monthLabel(active)}
        </h3>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {ordered.slice(0, limit).map((i) => (
          <MemoryCard
            key={i.key}
            source={sourceName(i)}
            title={title(i)}
            day={i.day}
            reason={related(i).slice(0, 2).map(title).join(' · ')}
            onOpen={() => open(i)}
            openLabel="Follow connections"
          />
        ))}
      </div>
      {limit < ordered.length && (
        <button className={pill} onClick={() => more(limit + 6)}>
          More from {monthLabel(active!)}
        </button>
      )}
    </section>
  )
}
export function SkyCompare({
  matches,
  aspects,
  current,
  index,
  previews,
  open,
  moons,
}: {
  matches: ReturnType<typeof selectSkies>
  aspects: TransitDetail[]
  current: Item
  index: Map<string, Item>
  previews: Record<string, Preview>
  open: Open
  moons: Item[]
}) {
  const [older, filter] = useState(false),
    [expert, toggle] = useState(false),
    [selected, pick] = useState('')
  const rows = matches.filter((m) => !older || m.days >= 30)
  const match = rows.find((m) => m.key === selected) ?? rows[0]
  function reading(i: Item, a: string) {
    const item = aspects.find((s) => s.journal_entry_id === i.key.slice(6) && s.aspect_key === a)
    return item ? item.orb.toFixed(2) + '° · ' + (item.applying ? 'Applying' : 'Separating') : 'Unavailable'
  }
  return (
    <div className="grid min-w-0 gap-3">
      {match && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-auto flex items-center gap-2 font-display text-2xl">
              <MoonStar size={20} />
              Compare two days
            </h3>
            {matches.some((m) => m.days >= 30) && (
              <button
                className={pill}
                aria-pressed={older}
                onClick={() => {
                  filter(!older)
                  pick('')
                }}
              >
                30+ days apart
              </button>
            )}
          </div>
          <div className="flex gap-1 overflow-auto">
            {rows.map((m) => (
              <button
                className={pill + ' shrink-0'}
                key={m.key}
                aria-pressed={m === match}
                onClick={() => pick(m.key)}
              >
                {pretty(index.get(m.key)!.day!)}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[index.get(match.key)!, current].map((i) => (
              <MemoryCard
                key={i.key}
                source="Journal"
                day={i.day}
                title={title(i)}
                reason={[i.detail, previews[i.key]?.mood].filter(Boolean).join(' · ')}
                excerpt={previews[i.key]?.text}
                href={'/journal?entry=' + i.key.slice(6)}
                openLabel="Read journal"
              />
            ))}
          </div>
          <div className={panel + ' grid gap-3'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>
                {match.aspects.length} shared {match.aspects.length === 1 ? 'transit' : 'transits'} ·{' '}
                {match.days} {match.days === 1 ? 'day' : 'days'} apart
              </strong>
              <button className={pill} aria-pressed={expert} onClick={() => toggle(!expert)}>
                Astrologer view
              </button>
            </div>
            <p className="text-sm text-bone-muted">
              Some transits last weeks or months. The same contact on two dates may be part of one ongoing
              transit.
            </p>
            {expert && (
              <p className="text-xs text-moss-200">
                Orb measures distance from exact alignment. Applying means moving closer, separating means
                moving away.
              </p>
            )}
            <div className="grid max-h-72 gap-2 overflow-auto">
              {match.aspects.slice(0, expert ? undefined : 3).map((a) => (
                <details key={a} className="rounded-xl bg-white/5 p-3 text-sm">
                  <summary className="cursor-pointer">
                    {patternTitle('aspect', a)}
                    {expert && (
                      <span className="mt-2 grid grid-cols-2 gap-2 text-xs text-moss-200">
                        <span>Earlier · {reading(index.get(match.key)!, a)}</span>
                        <span>Selected · {reading(current, a)}</span>
                      </span>
                    )}
                  </summary>
                  <p className="pt-2 text-bone-muted">{meaning('aspect', a)}</p>
                </details>
              ))}
            </div>
            {!expert && match.aspects.length > 3 && (
              <button className={pill} onClick={() => toggle(true)}>
                See {match.aspects.length - 3} more and compare orbs
              </button>
            )}
            <button className={pill} onClick={() => open(index.get(match.key)!)}>
              Follow the earlier entry →
            </button>
          </div>
        </>
      )}
      {!!moons.length && (
        <details className={panel}>
          <summary className="cursor-pointer">
            Same Moon phase and sign · {new Set(moons.map((i) => i.day)).size} other dates
          </summary>
          <div className="mt-3 grid max-h-72 gap-2 overflow-auto">
            {moons.map((i) => (
              <MemoryCard
                key={i.key}
                compact
                source="Journal"
                title={title(i)}
                day={i.day}
                reason={current.detail}
                onOpen={() => open(i)}
              />
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
