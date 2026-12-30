'use client'

import { useState } from 'react'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { KIND_LABEL, type JourneyEvent, type JourneyEventKind, type JourneyYear } from '@/lib/journey/year'
import { J, JourneyPanel, delay, motion } from './Journey'

const C = 200
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const KINDS: JourneyEventKind[] = ['eclipse', 'retrograde', 'slow', 'personal']
const COLOR: Record<JourneyEventKind, string> = {
  eclipse: FEATURE_ACCENT.today.hi,
  retrograde: FEATURE_ACCENT.year.base,
  slow: FEATURE_ACCENT.blueprint.base,
  personal: FEATURE_ACCENT.insights.base,
}
const RADIUS: Record<JourneyEventKind, number> = { eclipse: 160, retrograde: 142, personal: 124, slow: 100 }

function point(pct: number, r: number): [number, number] {
  const a = (pct / 100) * Math.PI * 2 - Math.PI / 2
  return [Math.round((C + r * Math.cos(a)) * 100) / 100, Math.round((C + r * Math.sin(a)) * 100) / 100]
}

function arc(from: number, to: number, r: number) {
  const end = Math.min(Math.max(to, from + 1.2), from + 99.6)
  const [x1, y1] = point(from, r)
  const [x2, y2] = point(end, r)
  return `M${x1} ${y1}A${r} ${r} 0 ${end - from > 50 ? 1 : 0} 1 ${x2} ${y2}`
}

/** Overlapping spans of one kind sit on neighbouring lanes. */
function lanes(events: JourneyEvent[]): Map<string, number> {
  const out = new Map<string, number>()
  for (const kind of KINDS) {
    const ends: number[] = []
    for (const e of events.filter((x) => x.kind === kind)) {
      let lane = ends.findIndex((end) => end <= e.from)
      if (lane < 0) lane = ends.length
      ends[lane] = e.to
      out.set(e.id, RADIUS[kind] - (lane % 3) * 10)
    }
  }
  return out
}

/** The year drawn as a ring. Every mark is also in the list beside it, for keyboards and small screens. */
export function YearRing({ year }: { year: JourneyYear }) {
  const [kind, setKind] = useState<JourneyEventKind | 'all'>('all')
  const [picked, setPicked] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const kinds = KINDS.filter((k) => year.events.some((e) => e.kind === k))
  const shown = year.events.filter((e) => kind === 'all' || e.kind === kind)
  const event = shown.find((e) => e.id === picked) ?? null
  const radius = lanes(year.events)
  // Before "show all", a mix of every kind.
  const mix = new Set(kinds.flatMap((k) => shown.filter((e) => e.kind === k).slice(0, 2).map((e) => e.id)))
  if (event) mix.add(event.id)
  const list = all || kind !== 'all' ? shown : shown.filter((e) => mix.has(e.id))

  return (
    <div className="grid gap-6">
      <JourneyPanel feature="year">
        <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid gap-5">
            <svg viewBox="0 0 400 400" className="mx-auto w-full max-w-[420px]" aria-hidden>
              <g className={motion.spinIn}>
                <circle cx={C} cy={C} r="172" fill="hsl(var(--stone-950) / 0.6)" stroke="hsl(var(--bone) / 0.18)" />
                {kinds.map((k) => <circle key={k} cx={C} cy={C} r={RADIUS[k]} fill="none" stroke="hsl(var(--bone) / 0.07)" />)}
                {MONTHS.map((m, i) => {
                  const [x1, y1] = point((i / 12) * 100, 172)
                  const [x2, y2] = point((i / 12) * 100, 70)
                  const [tx, ty] = point(((i + 0.5) / 12) * 100, 187)
                  return (
                    <g key={m}>
                      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="hsl(var(--bone) / 0.08)" />
                      <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize="12" fill="hsl(var(--bone-muted))">{m}</text>
                    </g>
                  )
                })}
                {shown.map((e, i) => {
                  const r = radius.get(e.id) ?? RADIUS[e.kind]
                  const on = event?.id === e.id
                  const opacity = event && !on ? 0.35 : 1
                  const common = { onClick: () => setPicked(on ? null : e.id), style: { cursor: 'pointer', opacity, transition: 'opacity .3s' } }
                  if (e.to - e.from < 0.5) {
                    const [x, y] = point(e.from, r)
                    return (
                      <g key={e.id} {...common}>
                        <circle cx={x} cy={y} r="13" fill="transparent" />
                        <circle cx={x} cy={y} r={on ? 8 : 5.5} fill={COLOR[e.kind]} stroke="hsl(var(--stone-950))" strokeWidth="2" />
                      </g>
                    )
                  }
                  return (
                    <g key={e.id} {...common}>
                      <path d={arc(e.from, e.to, r)} fill="none" stroke="transparent" strokeWidth="14" />
                      <path d={arc(e.from, e.to, r)} pathLength={1} className={motion.draw} style={delay(0.3 + i * 0.06)} fill="none" stroke={COLOR[e.kind]} strokeWidth={on ? 8 : 5} strokeLinecap="round" />
                    </g>
                  )
                })}
              </g>
              <text x={C} y={event ? C - 12 : C} textAnchor="middle" dominantBaseline="central" className="font-serif" fontSize={event ? 30 : 40} fill="hsl(var(--bone))">
                {event ? event.glyph + '︎' : year.year}
              </text>
              {event && <text x={C} y={C + 22} textAnchor="middle" fontSize="12" fill={COLOR[event.kind]}>{MONTHS[Number(event.start.slice(5, 7)) - 1]}{event.start < `${year.year}-01-01` ? ` ${event.start.slice(0, 4)}` : ''}</text>}
            </svg>
            {kinds.length > 1 && (
              <div role="group" aria-label="Show on the ring" className="flex flex-wrap justify-center gap-2">
                <button type="button" className={J.chip} aria-pressed={kind === 'all'} onClick={() => { setKind('all'); setPicked(null) }}>All</button>
                {kinds.map((k) => (
                  <button key={k} type="button" className={J.chip} aria-pressed={kind === k} onClick={() => { setKind(k); setPicked(null) }}>
                    <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR[k] }} />{KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-4">
            <div aria-live="polite" className={J.tile} style={event ? { borderColor: `${COLOR[event.kind]}66` } : undefined}>
              {event ? (
                <div key={event.id} className={`${motion.enter} grid gap-2`}>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em]" style={{ color: COLOR[event.kind] }}>{event.when}</p>
                  <h2 className="font-serif text-2xl leading-tight">{event.title}</h2>
                  {event.life && <p className="text-sm text-bone">{[event.house, event.life].filter(Boolean).join(' · ')}</p>}
                  <p className={J.body}>{event.meaning}</p>
                  {event.goals.length > 0 && <p className="text-sm text-bone">Your {event.goals.length === 1 ? 'goal' : 'goals'} here: {event.goals.map((g) => `“${g}”`).join(', ')}</p>}
                </div>
              ) : (
                <p className={J.body}>
                  {year.events.length ? 'Choose a moment on the ring or in the list to see when it happens and which part of life it touches.' : `The sky for ${year.year} isn't available here yet.`}
                </p>
              )}
            </div>
            <ul className="grid gap-1">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" aria-pressed={event?.id === e.id} onClick={() => setPicked(event?.id === e.id ? null : e.id)}
                    className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-white/5 aria-pressed:bg-white/10">
                    <span aria-hidden className="w-6 shrink-0 text-center text-lg" style={{ color: COLOR[e.kind] }}>{e.glyph + '︎'}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] text-bone">{e.title}</span>
                      <span className="block text-[13px] text-bone-muted">{e.when}{e.life && e.kind !== 'slow' ? ` · ${e.life}` : ''}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {list.length < shown.length && <button type="button" className={`${J.quiet} justify-self-start`} onClick={() => setAll(true)}>Show all {shown.length}</button>}
          </div>
        </div>
      </JourneyPanel>

      {year.focus.length > 0 && (
        <section className="grid gap-4" aria-labelledby="year-focus">
          <h2 id="year-focus" className="font-serif text-2xl">{year.glimpse ? 'One part of life in focus' : `Where ${year.year} gathers for you`}</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {year.focus.map((f, i) => (
              <article key={f.house} className={`${J.tile} ${motion.rise} grid content-start gap-2 ${year.glimpse ? 'md:col-span-3' : ''}`} style={delay(0.15 * i)}>
                <h3 className="font-serif text-xl">{f.label}</h3>
                <p className="text-[13px] text-leather-300">{f.reasons.join(' · ')}</p>
                <p className="text-sm leading-6 text-bone-muted">{f.lead}</p>
                {f.goals.length > 0 && <p className="text-sm text-bone">Home to {f.goals.map((g) => `“${g}”`).join(', ')}</p>}
              </article>
            ))}
          </div>
        </section>
      )}
      <p className={J.small}>
        {year.basis === 'solar' && 'Without a birth time, these parts of life are counted from your Sun sign, as solar houses. Hold them a little more lightly. '}
        {year.basis === 'none' && 'Without a birth chart, this shows the sky everyone shares. '}
        Dates come from the real sky. The meanings are traditional readings to reflect with.
      </p>
    </div>
  )
}
