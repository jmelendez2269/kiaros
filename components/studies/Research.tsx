'use client'
import { navigateResearch, slug, useResearchView, studyViews, sections } from './navigation'
import { Telescope } from 'lucide-react'
import { metrics, type Metric } from '@/lib/studies/measure'
import type { Suggestion } from '@/lib/studies/suggestions'
import type { GuidedExtras, GuidedIdea, GuidedTab } from '@/lib/studies/guided'
import { GuidedResearch, DiscoveryNav } from './GuidedResearch'
import { Overview } from './Overview'
import { History } from './History'
import { Advanced } from './Advanced'
import { finding } from '@/lib/studies/maturity'
import type { Item } from '@/lib/connections/model'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import {
  Orbit,
  Plus,
  Link2,
  Palette,
  Coffee,
  Clock,
  Moon,
  MoonStar,
  RefreshCw,
  Check,
  BarChart3,
  BookOpen,
  CalendarDays,
} from 'lucide-react'
import { pretty } from '@/lib/insights/memories'
import { meaning } from '@/lib/insights/pattern-explorer'
import { MemoryCard } from '@/components/shared/MemoryCard'
import { answers, groups, filterLog } from './evidence'
import { studyAction } from '@/app/(app)/insights/research/actions'
import { hub } from '@/lib/connections/model'
import {
  conditions,
  options,
  planets,
  aspects,
  summarize,
  label,
  type Study,
  type Observation,
} from '@/lib/studies/model'
import { toRuns } from '@/lib/insights/pattern-sky'
import { addDays } from '@/lib/reflections/periods'
const base = '/insights/research'
const href = (id: string) => base + '?study=' + id
const panel = 'grid min-w-0 content-start gap-4 rounded-3xl border border-border bg-stone-900 p-5 sm:p-6'
const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-bone hover:bg-white/5 disabled:opacity-50 aria-pressed:border-moss-300 aria-pressed:bg-moss-900/40 aria-pressed:text-moss-200'
const primary = button + ' bg-moss-200 !text-stone-950 hover:!bg-moss-300'
const field =
  'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-border bg-stone-950 p-3 text-base text-bone'
const muted = 'text-sm leading-6 text-bone-muted'
const kicker = 'text-xs font-semibold uppercase tracking-widest text-moss-200'
const heading = 'font-display text-2xl leading-tight'
type Draft = { type: string; key: string; pattern?: string }
type Command = Parameters<typeof studyAction>[0]
type Run = (c: Command) => void
const outcomes = { yes: 'Yes', no: 'No', unsure: 'Unsure' }
function ResearchExample() {
  return (
    <div className="grid gap-3">
      <p className={kicker}>Example · sample answers</p>
      <h2 className={heading}>Do I make art more often when the Moon is in Pisces?</h2>
      <p className={muted}>Each evening, answer “Did I spend half an hour making art?” even on days when the Moon is in another sign.</p>
      {([['Moon in Pisces', 3, 4], ['Other days', 4, 12]] as const).map(([name, yes, total]) => (
        <div key={name} className="grid gap-1 text-sm">
          <div className="flex flex-wrap justify-between gap-1">
            <span>{name}</span>
            <span className="text-moss-200">{yes} of {total} days</span>
          </div>
          <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-moss-300" style={{ width: (100 * yes) / total + '%' }} />
          </div>
        </div>
      ))}
      <p className={muted}>You made art on 75% of Pisces days and 33% of other days in this example. Four Pisces days is a small sample. See if it repeats next month.</p>
    </div>
  )
}

function JournalIdeas({ items, picked, pick }: {
  items: Suggestion[]
  picked?: GuidedIdea
  pick?: (item: Suggestion) => void
}) {
  return (
    <section aria-label="Questions from your journal" className="grid gap-2">
      <p className={kicker}>From your journal</p>
      <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(175px,1fr))]">
        {items.map((s) => (
          <div key={s.theme} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-moss-300/25 bg-moss-900/15 p-3">
            <p className="text-xs text-moss-200">{s.theme} · {label(s)}</p>
            <p className="flex-1 font-display text-base leading-snug">{s.question}</p>
            <details className="text-sm">
              <summary className="cursor-pointer py-1 text-bone-muted">Why this question?</summary>
              <p className="mt-1">Words related to {s.theme.toLowerCase()} appeared on {s.count} of {s.total} days you journaled under this sky.</p>
              <p className="my-2 text-xs text-bone-muted">Recent examples · open an entry in a new tab</p>
              {s.examples.map((e) => (
                <Link key={e.day} className="block py-1 text-moss-200 hover:underline" href={'/journal?entry=' + e.id} target="_blank" rel="noopener">
                  <span className="block text-xs text-bone-muted">{pretty(e.day)}</span>
                  <span className="font-display text-bone">{e.title} ↗</span>
                </Link>
              ))}
            </details>
            {pick ? (
              <button type="button" aria-label={'Use question · ' + s.theme} className={button} aria-pressed={picked === s} onClick={() => pick(s)}>
                {picked === s ? 'Selected ✓' : 'Use question'}
              </button>
            ) : (
              <Link className={button} href={base + '?new=1&idea=' + s.pattern + '.' + s.theme}>Try question →</Link>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-bone-muted">Based on repeated words in recent journal titles, excerpts and mood tags. Only your check-ins count as answers.</p>
    </section>
  )
}

function Setup({
  today,
  initial,
  suggestions,
  preset,
  run,
  pending,
}: {
  today: string
  initial?: Draft
  suggestions: Suggestion[]
  preset?: GuidedIdea
  run: Run
  pending: boolean
}) {
  const [picked, selectIdea] = useState(preset)
  const [type, choose] = useState((preset?.condition_type ?? initial?.type ?? 'lunar_sign') as Study['condition_type'])
  const [key, set] = useState(preset?.condition_key ?? initial?.key ?? 'Pisces')
  const [direction, expect] = useState<Study['direction']>('unknown')
  const [metric, measure] = useState<Metric>('binary')
  const [threshold, goal] = useState('1')
  const [chart, focusChart] = useState(false)
  const [question, write] = useState(preset?.question ?? '')
  const idea = /creativ|\bart\b|paint|draw|writ|craft/i.test(question)
    ? ['Did I spend half an hour making art?', 'lunar_sign', 'Pisces']
    : /rest|sleep|break|lunch/i.test(question)
      ? ['Did I take a lunch break away from my desk?', 'lunar_sign', 'Taurus']
      : /work|boundar|extra/i.test(question)
        ? ['Did I turn down extra work today?', 'lunar_phase', 'Full']
        : /deadline|communicat|delay/i.test(question)
          ? ['Did I renegotiate a deadline?', 'retrograde', 'Mercury']
          : null
  const [step, advance] = useState(0)
  const [start, begin] = useState(today)
  const source = picked ? { type: picked.condition_type, key: picked.condition_key, pattern: picked.pattern } : initial
  const linked = source?.type === type && source.key === key ? source.pattern : undefined
  const transit = key.split(':')
  const condition = label({ condition_type: type, condition_key: key })
  return (
    <form
      className={panel}
      onSubmit={(e) => {
        e.preventDefault()
        if (!question.trim()) return
        if (step < 2) {
          advance(step + 1)
          return
        }
        run({
          op: 'start',
          title: question,
          type,
          key,
          direction,
          pattern: linked,
          start,
          metric,
          threshold: metric === 'binary' ? null : Number(threshold),
        })
      }}
    >
      <ol className="grid grid-cols-3 gap-2">
        {['Question', 'Sky', 'Review'].map((v, i) => (
          <li
            key={v}
            aria-current={step === i ? 'step' : undefined}
            className={
              'border-t-2 pt-2 text-sm ' +
              (step >= i ? 'border-moss-300 text-moss-200' : 'border-border text-bone-muted')
            }
          >
            {i + 1} · {v}
          </li>
        ))}
      </ol>
      {step === 0 && (
        <>
          <h2 className={heading}>What could you answer each day?</h2>
          {!!suggestions.length && !chart && (
            <JournalIdeas items={suggestions} picked={picked} pick={(s) => {
              selectIdea(s)
              write(s.question)
              choose(s.condition_type)
              set(s.condition_key)
              measure('binary')
            }} />
          )}
          {!initial && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={button}
                aria-pressed={!chart}
                onClick={() => {
                  selectIdea(undefined)
                  focusChart(false)
                  choose('lunar_sign')
                  set('Pisces')
                }}
              >
                I have a question
              </button>
              <Link className={button} href="/insights/map">
                I noticed a pattern →
              </Link>
              <button
                type="button"
                className={button}
                aria-pressed={chart}
                onClick={() => {
                  selectIdea(undefined)
                  focusChart(true)
                  choose('aspect')
                  set('Venus:trine:Moon')
                }}
              >
                Explore my chart
              </button>
            </div>
          )}
          <details key={String(chart)} open={!suggestions.length || chart}>
          <summary className="cursor-pointer py-1 text-sm text-moss-200">Browse starter questions</summary>
          <p className={muted}>
            {chart
              ? 'Pick a daily question, then compare it with a transit to your birth chart.'
              : initial
                ? 'You’re comparing ' + condition + ' days with other days. Pick a question or write your own.'
                : 'Try an example or write your own. You can edit everything before you start.'}
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ['Creativity', Palette, 'Did I spend half an hour making art?', 'lunar_sign', 'Pisces'],
                ['Rest', Coffee, 'Did I take a lunch break away from my desk?', 'lunar_sign', 'Taurus'],
                ['Boundaries', Clock, 'Did I turn down extra work today?', 'lunar_phase', 'Full'],
              ] as const
            ).map(([title, Icon, text, starterType, starterKey]) => (
              <button
                type="button"
                key={title}
                className={button + ' !rounded-xl !items-start !justify-start flex-col text-left !p-3'}
                aria-pressed={question === text}
                onClick={() => {
                  selectIdea(undefined)
                  write(text)
                  measure('binary')
                  if (!chart && !initial) {
                    choose(starterType)
                    set(starterKey)
                  }
                }}
              >
                <span className="flex items-center gap-2 font-medium text-moss-200">
                  <Icon aria-hidden size={16} />{title}
                </span>
                <span>{text}</span>
                {!initial && !chart && (
                  <span className="mt-auto text-xs text-bone-muted">
                    {label({ condition_type: starterType, condition_key: starterKey })} vs. other days
                  </span>
                )}
              </button>
            ))}
          </div>
          </details>
          <label>
            Daily question
            <input
              className={field}
              required
              maxLength={180}
              value={question}
              onChange={(e) => write(e.target.value)}
              placeholder="Did I choose time alone today?"
            />
          </label>

          {idea && !picked && !initial && !chart && question !== idea[0] && (
            <div className="rounded-xl bg-white/5 p-3 text-sm">
              <p>
                {idea[0]} Try comparing{' '}
                {label({ condition_type: idea[1] as Study['condition_type'], condition_key: idea[2] })} days
                with other days.
              </p>
              <button
                type="button"
                className={button}
                onClick={() => {
                  write(idea[0])
                  choose(idea[1] as Study['condition_type'])
                  set(idea[2])
                }}
              >
                Use suggestion
              </button>
            </div>
          )}
          <fieldset>
            <legend className="mb-2">How will you answer?</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {Object.entries(metrics).map(([k, [name, , initialGoal]]) => (
                <button
                  key={k}
                  type="button"
                  className={button + ' !rounded-xl !px-2'}
                  aria-pressed={metric === k}
                  onClick={() => {
                    measure(k as Metric)
                    goal(String(initialGoal))
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
          {metric !== 'binary' && (
            <label>
              Count a day as “yes” at or above
              <input
                className={field}
                type="number"
                required
                min={1}
                max={metrics[metric][1]}
                value={threshold}
                onChange={(e) => goal(e.target.value)}
              />
              <span className={muted}>
                {metric === 'energy' ? 'Confirm the saved energy from Today at each check-in. ' : ''}We keep
                each value alongside the comparison.
              </span>
            </label>
          )}
        </>
      )}
      {step === 1 && (
        <>
          <h2 className={heading}>Which days should we compare?</h2>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(conditions).map(([k, v], i) => {
              const Icon = [MoonStar, Moon, RefreshCw, Orbit][i]
              return (
                <button
                  key={k}
                  type="button"
                  className={button + ' !rounded-xl'}
                  aria-pressed={type === k}
                  onClick={() => {
                    const next = k as Study['condition_type']
                    if (type !== next) {
                      choose(next)
                      set(
                        initial?.type === next
                          ? initial.key
                          : next === 'aspect'
                            ? 'Venus:trine:Moon'
                            : options[next][0],
                      )
                    }
                  }}
                >
                  <Icon aria-hidden size={16} />
                  {v}
                </button>
              )
            })}
          </div>
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            {type === 'aspect' ? (
              <div className="grid gap-2 sm:col-span-2 sm:grid-cols-3">
                {[planets, aspects, planets].map((list, i) => (
                  <label key={i}>
                    {['Transiting planet', 'Aspect', 'Natal planet'][i]}
                    <select
                      className={field}
                      value={transit[i]}
                      onChange={(e) => set(transit.map((p, j) => (i === j ? e.target.value : p)).join(':'))}
                    >
                      {list.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            ) : (
              <label>
                {conditions[type]}
                <select className={field} value={key} onChange={(e) => set(e.target.value)}>
                  {options[type].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Start date
              <input
                className={field}
                required
                type="date"
                name="start"
                value={start}
                onChange={(e) => begin(e.target.value)}
                min={addDays(today, -90)}
                max={today}
              />
            </label>
          </div>

          <p className={muted}>{meaning(type, key)}</p>
          <fieldset>
            <legend className="mb-2">I expect to answer “yes” during {condition}…</legend>
            <div className="flex flex-wrap gap-2">
              {(['unknown', 'more', 'less'] as const).map((d) => (
                <button
                  type="button"
                  key={d}
                  className={button}
                  aria-pressed={direction === d}
                  onClick={() => expect(d)}
                >
                  {d === 'unknown' ? 'I don’t know yet' : d === 'more' ? 'More often' : 'Less often'}
                </button>
              ))}
            </div>
          </fieldset>
          <p className={muted}>Start up to 90 days ago if you have earlier records.</p>
        </>
      )}
      {step === 2 && (
        <>
          <h2 className={heading + ' [overflow-wrap:anywhere]'}>{question}</h2>
          <p className={kicker}>Starting {pretty(start)}</p>
          <p>
            {metrics[metric][0]} {metric !== 'binary' && ' · Yes at ' + threshold + ' or higher'}
          </p>
          <div className="rounded-xl border border-moss-300/25 bg-moss-900/20 p-4">
            <p className={heading}>{condition}</p>
            <p className={muted}>
              Compare “yes” on days with this condition against other days.{' '}
              {direction === 'unknown' ? 'No expectation set.' : 'You expect it ' + direction + ' often.'}
            </p>
            {linked && (
              <p className="mt-2 text-sm text-moss-200">
                Your original pattern will be linked automatically.
              </p>
            )}
          </div>
          <p className={muted}>
            Your question appears in Connections and your year in review. Answers and notes stay in Research.
            Log ordinary days too, before checking the sky.
          </p>
          {source?.pattern && !linked && (
            <p className="text-sm text-amber-200">
              Changing the sky condition leaves the original pattern unlinked.
            </p>
          )}
        </>
      )}
      <div className="flex justify-between gap-2">
        {step > 0 && (
          <button type="button" disabled={pending} className={button} onClick={() => advance(step - 1)}>
            Back
          </button>
        )}
        <button className={primary + ' ml-auto'} disabled={pending || !question.trim()}>
          {['Choose days →', 'Review study →', pending ? 'Starting…' : 'Start study'][step]}
        </button>
      </div>
    </form>
  )
}
function Rate({ name, stats }: { name: string; stats: ReturnType<typeof summarize>['inside'] }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>{name}</span>
        <span className="font-display text-2xl tabular-nums">
          {stats.rate === null ? '—' : Math.round(stats.rate * 100) + '%'}
        </span>
      </div>
      <div className="flex h-3 overflow-hidden rounded-full bg-white/10">
        {stats.rate !== null && (
          <>
            <div className="bg-moss-300" style={{ width: stats.rate * 100 + '%' }} />
            <div className="flex-1 bg-white/5" />
          </>
        )}
      </div>
      <p className={muted}>
        {stats.yes} of {stats.known} yes · {stats.no} no · {stats.unsure} unsure
        {stats.known > 0 && stats.known <= 12 && (
          <span aria-hidden className="mt-1 flex gap-1">
            {Array.from({ length: stats.known }, (_, i) => (
              <span
                key={i}
                className={
                  'size-3 rounded-full border border-moss-200 ' + (i < stats.yes ? 'bg-moss-200' : '')
                }
              />
            ))}
          </span>
        )}
      </p>
    </div>
  )
}
type Extras = {
  journals: Record<string, { id: string; title: string }>
  energy: Record<string, number>
  related: (Item & { reason: string })[]
}
function StudyDetail({
  journals,
  energy,
  related,
  blind,
  study,
  today,
  dates,
  observations,
  run,
  pending,
}: Extras & {
  blind: boolean
  study: Study
  today: string
  dates: string[]
  observations: Observation[]
  run: Run
  pending: boolean
}) {
  const [day, pick] = useState(today)
  const [text, draft] = useState(study.conclusion ?? '')
  const measured = !!study.metric && study.metric !== 'binary'
  const metric = (study.metric ?? 'binary') as Metric
  const result = finding(study, observations, today, dates)
  const hidden = blind && !study.finished && !observations.some((o) => o.day === today)

  const tab = useResearchView(studyViews, study.finished ? 'Results' : 'Check in')
  const select = (next: (typeof studyViews)[number]) => navigateResearch({ view: slug(next) })
  const [group, setGroup] = useState<(typeof groups)[number]>('All days')
  const [answer, setAnswer] = useState<(typeof answers)[number]>('All answers')
  const [query, search] = useState('')
  const [limit, more] = useState(5)
  function review(match: boolean) {
    setGroup(match ? 'Matching days' : 'Other days')
    setAnswer('All answers')
    search('')
    more(5)
    select('Answers')
  }

  const [reveal, toggle] = useState(false)
  const existing = observations.find((o) => o.day === day)
  const stats = summarize(study, observations, today, dates)
  const runs = toRuns(dates.filter((d) => d >= today)).slice(0, 4)

  const rows = filterLog(observations, group, answer, query)
  const current =
    hidden && tab !== 'Calendar' ? 'Check in' : study.finished && tab === 'Check in' ? 'Results' : tab
  const ending = study.finished ?? today
  const week = Array.from({ length: 7 }, (_, i) => addDays(ending, i - 6)).filter((d) => d >= study.started)
  return (
    <div className="grid min-w-0 gap-5">
      <section className={panel + ' bg-gradient-to-br from-moss-900/20 to-transparent'}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className={kicker}>
            {study.finished ? 'Closed' : 'Observing'} · {pretty(study.started)}
            {study.finished ? ' – ' + pretty(study.finished) : ''}
          </p>
          <span className="text-sm text-bone-muted">{metrics[metric][0]}</span>
        </div>
        <h2 className="font-display text-3xl [overflow-wrap:anywhere]">{study.title}</h2>

        <div className="flex flex-wrap items-center gap-3 text-sm text-bone-muted">
          <span className="inline-flex items-center gap-2 text-moss-200">
            <Orbit size={18} /> {hidden ? 'Sky hidden until today’s check-in' : label(study)}
          </span>
          {measured && (
            <span>
              {metrics[metric][0]} · Yes at {study.threshold} or higher
            </span>
          )}{' '}
          {stats.days - stats.missing} of {stats.days} days logged
        </div>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {(
            [
              ['Check in', Check],
              ['Results', BarChart3],
              ['Calendar', CalendarDays],
              ['Connections', Link2],
              ['Advanced', Telescope],
              ['Answers', BookOpen],
            ] as const
          ).map(([title, Icon]) =>
            (hidden && title !== 'Check in' && title !== 'Calendar') ||
            (study.finished && title === 'Check in') ? null : (
              <button
                key={title}
                className={button + ' !px-2'}
                aria-pressed={current === title}
                onClick={() => select(title)}
              >
                <Icon aria-hidden size={15} />
                {title}
              </button>
            ),
          )}
        </div>
        {!study.finished && (
          <div hidden={current !== 'Check in'}>
            <div className="grid gap-3">
              <p className={muted}>Answer on ordinary days too. Leave a day blank if you don’t remember.</p>
              <div className="grid grid-cols-7 gap-1" aria-label="Recent days">
                {week.map((d) => {
                  const record = observations.find((o) => o.day === d)
                  return (
                    <button
                      disabled={pending}
                      key={d}
                      className="grid min-w-0 min-h-14 content-center justify-items-center rounded-lg border border-border bg-white/5 text-sm aria-pressed:border-moss-300 aria-pressed:bg-moss-900/40"
                      aria-label={pretty(d) + ' · ' + (record ? outcomes[record.outcome] : 'No answer')}
                      aria-pressed={d === day}
                      onClick={() => pick(d)}
                    >
                      <span className="text-xs">{d === today ? 'Today' : Number(d.slice(-2))}</span>
                      <span className="text-xs text-moss-200">
                        {record ? (record.outcome === 'unsure' ? '?' : outcomes[record.outcome]) : '–'}
                      </span>
                    </button>
                  )
                })}
              </div>
              <label className="text-sm">
                <CalendarDays size={15} className="inline" /> Observation date
                <input
                  className={field}
                  disabled={pending}
                  type="date"
                  min={study.started}
                  max={today}
                  value={day}
                  onChange={(e) => pick(e.target.value)}
                />
              </label>
              <form
                key={day + (existing?.outcome ?? 'new')}
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = new FormData(e.currentTarget)
                  run({
                    op: 'log',
                    id: study.id,
                    day,
                    value: measured && form.get('value') ? Number(form.get('value')) : null,
                    outcome: measured
                      ? form.get('value')
                        ? 'yes'
                        : 'unsure'
                      : (form.get('answer') as Observation['outcome']),
                    note: String(form.get('note')),
                  })
                }}
              >
                {measured ? (
                  <label>
                    {metrics[metric][0]}
                    {metric === 'energy' ? (
                      <>
                        <input type="hidden" name="value" value={energy[day] ?? ''} />
                        <p>
                          {energy[day]
                            ? 'Recorded energy · ' + energy[day]
                            : 'No energy logged for this day. Saving records Unsure.'}
                        </p>
                      </>
                    ) : (
                      <>
                        <input
                          className={field}
                          name="value"
                          type="number"
                          min={metrics[metric][1] === 5 ? 1 : 0}
                          max={metrics[metric][1]}
                          defaultValue={existing?.value ?? ''}
                        />
                        <span className={muted}>Leave empty to record Unsure.</span>
                      </>
                    )}
                  </label>
                ) : (
                  <fieldset disabled={pending} className="grid min-w-0 grid-cols-3 gap-2">
                    <legend className="mb-2 text-sm">What happened?</legend>
                    {Object.entries(outcomes).map(([k, v]) => (
                      <label
                        key={k}
                        className={
                          button +
                          ' !px-1 !gap-1 cursor-pointer has-[:checked]:border-moss-300 has-[:checked]:bg-moss-900/50'
                        }
                      >
                        <input
                          type="radio"
                          className="accent-cyan-200"
                          required
                          name="answer"
                          value={k}
                          defaultChecked={existing?.outcome === k}
                        />
                        {v}
                      </label>
                    ))}
                  </fieldset>
                )}
                <details open={!!existing?.note}>
                  <summary className="cursor-pointer text-sm text-moss-200">Private note (optional)</summary>
                  <textarea
                    aria-label="Private note"
                    name="note"
                    disabled={pending}
                    className={field}
                    rows={2}
                    maxLength={1000}
                    defaultValue={existing?.note ?? ''}
                    placeholder="What else might have influenced your day?"
                  />
                </details>
                <button disabled={pending || !day || day < study.started || day > today} className={primary}>
                  {existing ? 'Update observation' : 'Save observation'}
                </button>
              </form>
              {existing && (
                <p role="status" className="rounded-xl border border-border p-3 text-sm">
                  Recorded {outcomes[existing.outcome].toLowerCase()} ·{' '}
                  {blind ? 'Answer saved' : existing.matched ? 'Matching day' : 'Comparison day'}. Updating
                  replaces this day’s answer.
                </p>
              )}
            </div>
          </div>
        )}
      </section>
      {current === 'Calendar' && (
        <section className={panel}>
          <History
            {...{ study, observations, dates, today, journals, blind: hidden }}
            edit={(d) => {
              pick(d)
              select('Check in')
              document.getElementById('study-top')?.scrollIntoView()
            }}
          />
        </section>
      )}
      {current === 'Results' && (
        <section className={panel}>
          <p className={kicker}>{result.stage}</p>
          <h3 className={heading}>{result.headline}</h3>
          <p className={muted}>{result.explanation}</p>
          {study.direction !== 'unknown' && (
            <p className="text-sm">
              You expected “yes” {study.direction} often during {label(study)}.
            </p>
          )}
          {[stats.inside, stats.outside].map((g, i) => (
            <button
              key={i}
              className="rounded-xl border border-border p-3 text-left hover:bg-white/5"
              onClick={() => review(!i)}
            >
              <Rate name={i ? 'Other days' : label(study)} stats={g} />
              <span className="block pt-2 text-sm text-moss-200">
                Review {i ? 'other' : 'matching'} days →
              </span>
            </button>
          ))}
          {stats.delta !== null && (
            <p className="text-sm">
              Difference · {stats.delta > 0 ? '+' : ''}
              {Number((stats.delta * 100).toFixed(1))} percentage points
            </p>
          )}
          <p className={muted}>
            {stats.windows.length} separate matching periods with definite answers · {stats.missing} of{' '}
            {stats.days} days unrecorded.
          </p>

          <details>
            <summary className="cursor-pointer text-moss-200">How to read these numbers</summary>
            <p className={muted}>
              Only yes and no count toward percentages. The comparison needs three definite answers per group
              across at least two separate matching periods. A difference does not show that the sky caused
              it. Differences under five percentage points are described as close. These labels are
              descriptive.
            </p>
          </details>
          <details>
            <summary className="cursor-pointer py-2 text-moss-200">What does {label(study)} mean?</summary>
            <p className={muted}>{meaning(study.condition_type, study.condition_key)}</p>
          </details>
          <details>
            <summary className="cursor-pointer py-2 text-moss-200">How the dates are calculated</summary>
            <p className={muted}>
              Kairos checks the sky at noon UTC for each planner date. A shift later in the day can fall
              between snapshots. Consecutive matching days form one period. A natal transit uses your chart at
              the start of the study.
            </p>
          </details>
          {!study.finished && !hidden && (
            <>
              <button className={button} aria-expanded={reveal} onClick={() => toggle(!reveal)}>
                {reveal ? 'Hide matching dates' : 'Reveal the next 90 days'}
              </button>
              {reveal && (
                <div className="grid gap-2 text-sm">
                  {runs.length
                    ? runs.map(([a, b]) => (
                        <div className="rounded-xl border border-border p-3" key={a}>
                          {pretty(a)} {b === a ? '' : ' – ' + pretty(b)}
                        </div>
                      ))
                    : 'No matches through ' + addDays(today, 90) + '.'}
                  <p className={muted}>Up to four windows from today, clipped to the forecast range.</p>
                </div>
              )}
            </>
          )}
          <details>
            <summary className="cursor-pointer py-2 text-moss-200">Save a discovery</summary>
            <label>
              What did you notice?
              <textarea
                maxLength={180}
                value={text}
                onChange={(e) => draft(e.target.value)}
                className={field}
              />
            </label>
            <p className={muted}>
              Your conclusion stays in Research. Adding it to Connections creates a separate linked
              observation that also appears in your year in review.
            </p>
            <button
              className={button}
              disabled={pending || text.trim() === study.conclusion}
              onClick={() => run({ op: 'save', id: study.id, text })}
            >
              {study.conclusion && text.trim() === study.conclusion
                ? 'Saved privately'
                : !text.trim() && study.conclusion
                  ? 'Clear private discovery'
                  : 'Save privately'}
            </button>
            <button
              className={button}
              disabled={
                pending ||
                !text.trim() ||
                text.trim() !== study.conclusion ||
                related.some(
                  (i) =>
                    i.detail === 'Observation' &&
                    i.label === study.conclusion &&
                    i.reason === 'Linked to this question',
                )
              }
              onClick={() => run({ op: 'share', id: study.id })}
            >
              Add saved conclusion to Connections
            </button>
          </details>
          {study.conclusion && (
            <blockquote className="border-l-2 border-moss-300 pl-3 [overflow-wrap:anywhere]">
              {study.conclusion}
            </blockquote>
          )}
          <button className={button} onClick={() => select('Connections')}>
            <Link2 size={16} />
            Related memories · {related.length}
          </button>
        </section>
      )}
      {current === 'Connections' && (
        <section className={panel}>
          <h3 className={heading}>Related memories</h3>
          <Link className={button} href={hub('moment:' + study.id)}>
            Open in Connections →
          </Link>
          {!related.length && (
            <p className={muted}>
              Open Connections to link a journal entry, forecast or milestone to this question.
            </p>
          )}
          {related.length > 0 && (
            <>
              {related.map((i) => (
                <Link
                  className="block border-t border-border py-3 [overflow-wrap:anywhere]"
                  key={i.key}
                  href={hub(i.key)}
                >
                  {i.label} →<span className={'block ' + muted}>{i.reason}</span>
                </Link>
              ))}
            </>
          )}
        </section>
      )}
      {current === 'Advanced' && <Advanced {...{ study, observations, dates, today }} />}
      {current === 'Answers' && (
        <section className={panel}>
          <h3 className={heading}>Your answers · {rows.length}</h3>
          <div className="flex flex-wrap gap-1">
            {groups.map((v) => (
              <button
                key={v}
                className={button + ' !px-2'}
                aria-pressed={group === v}
                onClick={() => {
                  setGroup(v)
                  more(5)
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {answers.map((v) => (
              <button
                key={v}
                className={button + ' !px-2'}
                aria-pressed={answer === v}
                onClick={() => {
                  setAnswer(v)
                  more(5)
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <input
            type="search"
            className={field}
            placeholder="Search notes or a date (YYYY-MM-DD)"
            aria-label="Search answers"
            value={query}
            onChange={(e) => {
              search(e.target.value)
              more(5)
            }}
          />
          {!rows.length && <p className={muted}>No recorded answers in this view.</p>}
          <div className="grid max-h-[55vh] min-w-0 gap-2 overflow-auto border-l border-moss-300/30 pl-3">
            {rows.slice(0, limit).map((o) => (
              <MemoryCard
                key={o.day}
                source="Research"
                day={o.day}
                title={
                  (o.value != null ? o.value + ' · ' : '') +
                  outcomes[o.outcome] +
                  ' · ' +
                  (o.matched ? label(study) : 'Other day')
                }
                compact
                action={
                  <details>
                    <summary className="cursor-pointer text-sm text-moss-200">Options</summary>
                    <div className="flex flex-wrap gap-3">
                      {!study.finished && (
                        <button
                          className="min-h-10 text-sm text-moss-200"
                          disabled={pending}
                          onClick={() => {
                            pick(o.day)
                            select('Check in')
                            document.getElementById('study-top')?.scrollIntoView()
                          }}
                        >
                          Edit answer
                        </button>
                      )}
                      <button
                        className="min-h-10 text-sm text-bone-muted"
                        disabled={pending}
                        onClick={() => {
                          if (confirm('Delete the answer and note for ' + pretty(o.day) + '?'))
                            run({ op: 'erase', id: study.id, day: o.day })
                        }}
                      >
                        Delete answer
                      </button>
                    </div>
                  </details>
                }
              >
                {o.note && (
                  <p className={muted + ' whitespace-pre-wrap [overflow-wrap:anywhere]'}>{o.note}</p>
                )}
              </MemoryCard>
            ))}
            {rows.length > limit && (
              <button className={button} onClick={() => more(limit + 5)}>
                Show more answers
              </button>
            )}
          </div>
        </section>
      )}
      <details className="rounded-xl border border-border p-3">
        <summary className="cursor-pointer py-2 text-sm text-bone-muted">Manage study</summary>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            disabled={pending}
            className={button}
            onClick={() => run({ op: 'finish', id: study.id, finished: !study.finished })}
          >
            {study.finished ? 'Reopen study' : 'Finish study'}
          </button>
          <button
            disabled={pending}
            className="text-sm underline"
            onClick={() => {
              if (
                confirm('Delete this study, every observation and its connections? Other records will stay.')
              )
                run({ op: 'delete', id: study.id })
            }}
          >
            Delete study
          </button>
        </div>
      </details>
    </div>
  )
}
export function Research({
  tab,
  explore,
  extras,
  suggestions,
  idea,
  dashboard,
  logs,
  windows,
  journals,
  energy,
  related,
  studies,
  selected,
  observations,
  dates,
  today,
  creating,
  initial,
}: Extras & {
  tab: GuidedTab
  explore?: string
  extras?: GuidedExtras
  suggestions: Suggestion[]
  idea?: GuidedIdea
  dashboard: boolean
  logs: Record<string, Observation[]>
  windows: Record<string, string[]>
  studies: Study[]
  selected?: Study
  observations: Observation[]
  dates: string[]
  today: string
  creating: boolean
  initial?: Draft
}) {
  const router = useRouter()
  const origin = useResearchView(sections, 'Exploring', 'from')
  const back = origin === 'Exploring' ? base + '?advanced=1' : base + '?view=' + slug(origin)
  const [blind, hide] = useState(true)
  const [ready, init] = useState(false)
  useEffect(() => {
    try {
      hide(localStorage.getItem('kairos.research.blind') === 'true')
    } catch {
      hide(false)
    } finally {
      init(true)
    }
  }, [])

  const [pending, start] = useTransition()
  const [message, notify] = useState('')
  const [error, say] = useState('')
  const run: Run = (c) =>
    start(async () => {
      say('')
      notify('')
      try {
        const result = await studyAction(c)
        if ('error' in result) {
          say(result.error)
          return
        }
        if (c.op === 'save') notify('Private discovery saved.')
        if (c.op === 'share') router.push(hub('moment:' + result.id))
        if (c.op === 'log' || c.op === 'quick') notify('Saved your answer for ' + pretty(c.day) + '.')
        if (c.op === 'erase') notify('Answer deleted.')
        if (c.op === 'finish')
          notify(c.finished ? 'Study closed. Daily prompts have stopped.' : 'Study reopened.')
        if (c.op === 'start') router.push(tab === 'Advanced' ? href(result.id) : base + '?section=following')
        if (c.op === 'delete') router.replace(base)
      } catch {
        say('Could not confirm the change. Refresh and check your log.')
      }
    })
  return (
    <div
      id="study-top"
      className="mx-auto grid grid-cols-1 min-w-0 max-w-5xl gap-4 px-3 pt-5 pb-32 text-bone sm:px-6"
    >
      {tab !== 'Advanced' ? (
        <GuidedResearch {...{ tab, explore, extras, studies, suggestions, today, logs, windows, pending, run, blind, ready, error, message }} />
      ) : (
      <>
      <DiscoveryNav tab={tab} />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className={kicker}>Self-discovery / Advanced</p>
          <h1 className="font-display text-4xl">{dashboard || creating ? 'Your research' : 'Your studies'}</h1>
        </div>
        {!creating && (
          <Link href={base + '?new=1'} className={primary}>
            <Plus size={16} />
            New study
          </Link>
        )}
      </header>

      {(creating || dashboard) && (
        <div className="max-w-2xl">
          <p>Pick a habit and a sky event. Answer the same question each day, and Kairos shows how often the habit happens during that event compared with other days.</p>
          <details className={'mt-2' + (studies.length || suggestions.length ? '' : ' lg:hidden')}>
              <summary className="cursor-pointer text-sm text-moss-200">See an example with answers</summary>
              <div className={panel + ' mt-2'}><ResearchExample /></div>
          </details>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm empty:hidden">
        {!dashboard && !!studies.length && (
          <Link className="text-moss-200" href={back}>
            ← {origin === 'Exploring' ? 'All research' : origin}
          </Link>
        )}
        {!creating && (
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={blind}
              disabled={!ready}
              onChange={(e) => {
                hide(e.target.checked)
                try {
                  localStorage.setItem('kairos.research.blind', String(e.target.checked))
                } catch {
                  notify('This choice applies to this page only.')
                }
              }}
            />{' '}
            Hide the sky until I answer
          </label>
        )}
      </div>
      {!dashboard && !!studies.length && (
        <details className="min-w-0 rounded-xl border border-border p-3 lg:hidden">
          <summary className="cursor-pointer text-moss-200">
            Switch question · {studies.length} {studies.length === 1 ? 'study' : 'studies'}
          </summary>
          <div className="grid max-h-52 overflow-auto">
            {studies.map((s) => (
              <Link
                key={s.id}
                href={href(s.id)}
                className="border-t border-border py-3 text-sm [overflow-wrap:anywhere]"
              >
                {s.title}
                <span className="block text-xs text-bone-muted">
                  {s.finished ? 'Closed · ' : ''}
                  {blind && !s.finished ? '' : label(s)}
                </span>
              </Link>
            ))}
          </div>
        </details>
      )}
      {message && (
        <p role="status" className={muted}>
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="sticky top-3 z-10 rounded-xl bg-stone-900 p-4 text-amber-200">
          {error}
        </p>
      )}
      {dashboard ? (
        <>
          <Overview {...{ studies, logs, windows, today, run, pending, blind }} />
          {ready && !blind && !!suggestions.length && <JournalIdeas items={suggestions} />}
        </>
      ) : (
        <div className="grid min-w-0 grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
          {creating ? (
            <Setup {...{ today, initial, run, pending, suggestions }} preset={idea} />
          ) : selected ? (
            <StudyDetail
              key={selected.id}
              study={selected}
              {...{ today, dates, observations, run, pending, blind, journals, energy, related }}
            />
          ) : (
            <p>This study is unavailable.</p>
          )}
          <aside className={panel}>
            {!studies.length ? suggestions.length ? (
              <div className="grid gap-2">
                <h2 className={heading}>How to try a question</h2>
                <p className={muted}>Open “Why this question?” to revisit the journal days behind it.</p>
                <p className={muted}>Choose “Use question” to fill in the form. Edit the wording, then review the sky event.</p>
                <p className={muted}>After “Start study”, answer on ordinary days too so you can compare.</p>
              </div>
            ) : <div className="hidden lg:block"><ResearchExample /></div> : (
              <h2 className={heading + ' hidden lg:flex items-center gap-2'}>
                <Orbit size={24} className="text-moss-200" /> Study library
              </h2>
            )}
            <div className="hidden max-h-96 overflow-auto lg:grid">
              {studies.map((s) => (
                <Link
                  key={s.id}
                  href={href(s.id)}
                  aria-current={!creating && selected?.id === s.id ? 'page' : undefined}
                  className="grid gap-1 border-t border-border py-3 [overflow-wrap:anywhere] aria-[current=page]:text-moss-200"
                >
                  {s.title}
                  <span className={muted}>
                    {s.finished ? 'Closed · ' : ''}
                    {blind && !s.finished ? '' : label(s)}
                  </span>
                </Link>
              ))}
            </div>

            <Link className={button} href="/insights/map">
              Explore patterns →
            </Link>
          </aside>
        </div>
      )}
      </>
      )}
    </div>
  )
}
