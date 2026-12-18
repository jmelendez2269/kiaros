'use client'

import { sections, slug, navigateResearch, useResearchView } from './navigation'
import { CalendarDays, Link2, Telescope, ListChecks, Archive } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { ArrowUpRight, Check, Coffee, Compass, Feather, Palette, Shield, Sparkles } from 'lucide-react'
import type { studyAction } from '@/app/(app)/insights/research/actions'
import { label, summarize, type Study, type Observation } from '@/lib/studies/model'
import { finding } from '@/lib/studies/maturity'
import { pretty } from '@/lib/insights/memories'

type Props = {
  studies: Study[]
  logs: Record<string, Observation[]>
  windows: Record<string, string[]>
  today: string
  run: (command: Parameters<typeof studyAction>[0]) => void
  pending: boolean
  blind: boolean
}
const studyUrl = (s: Study) => '/insights/research?study=' + s.id
const button =
  'min-h-11 rounded-full border border-border px-3 py-2 text-sm hover:bg-white/10 aria-pressed:border-moss-300 aria-pressed:bg-moss-900/40 aria-pressed:text-moss-200 disabled:opacity-50'
const guide = [
  [ListChecks, 'Check in', 'Answer today’s questions', 'text-teal-200'],
  [Sparkles, 'Discoveries', 'See what stands out', 'text-amber-200'],
  [CalendarDays, 'Calendar', 'Explore days and cycles', 'text-violet-200'],
  [Link2, 'Connections', 'Follow related memories', 'text-rose-200'],
  [Telescope, 'Advanced', 'Compare skies and routines', 'text-sky-200'],
] as const

function theme(title: string) {
  if (/\b(art|paint|create|creativity|draw|music|carve|write)\b/i.test(title))
    return { Icon: Palette, color: 'text-violet-200 bg-violet-400/15', fill: 'bg-violet-300' }
  if (/\b(break|rest|lunch|sleep|eat|coffee)\b/i.test(title))
    return { Icon: Coffee, color: 'text-emerald-200 bg-emerald-400/15', fill: 'bg-emerald-300' }
  if (/\b(turn down|boundaries|say no|decline)\b/i.test(title))
    return { Icon: Shield, color: 'text-amber-200 bg-amber-400/15', fill: 'bg-amber-300' }
  if (/\b(deadline|work|meeting|project|plan)\b/i.test(title))
    return { Icon: Compass, color: 'text-sky-200 bg-sky-400/15', fill: 'bg-sky-300' }
  return { Icon: Feather, color: 'text-moss-200 bg-moss-900/40', fill: 'bg-moss-200' }
}

function Emblem({ title }: { title: string }) {
  const { Icon, color } = theme(title)
  return (
    <span className={'grid size-10 shrink-0 place-items-center rounded-2xl ' + color}>
      <Icon aria-hidden size={21} />
    </span>
  )
}

export function Overview({ studies, logs, windows, today, run, pending, blind }: Props) {
  const active = studies.filter((s) => !s.finished)
  const tab = useResearchView(sections, active.length ? 'Exploring' : 'Completed')
  const choose = (name: (typeof sections)[number]) => {
    navigateResearch({ view: slug(name) })
    show(6)
  }
  const tool = tab === 'Calendar' || tab === 'Connections' || tab === 'Advanced'
  const [expanded, expand] = useState(false)
  const [limit, show] = useState(6)
  const needsAnswer = (s: Study) =>
    !s.finished && s.started <= today && !logs[s.id]?.some((o) => o.day === today)
  const due = active.filter(needsAnswer)
  const cards = studies.map((study) => {
    const rows = logs[study.id] ?? []
    const dates = windows[study.id] ?? []
    const hidden = blind && needsAnswer(study)
    return {
      study,
      hidden,
      stats: summarize(study, rows, today, dates),
      result: finding(study, rows, today, dates),
    }
  })
  const views = {
    Calendar: cards,
    Connections: cards,
    Advanced: cards,
    Exploring: cards.filter((c) => !c.study.finished),
    Discoveries: cards.filter(
      (c) => !c.hidden && (!!c.study.conclusion || c.stats.direction !== 'Keep observing'),
    ),
    Completed: cards.filter((c) => c.study.finished),
  }
  return (
    <div className="grid min-w-0 gap-5 [overflow-wrap:anywhere]">
      <nav aria-label="Explore Research" className="grid grid-cols-6 gap-2 sm:grid-cols-5">
        {guide.map(([Icon, title, hint, tone], i) => {
          const section = sections[i]
          return (
            <button
              key={title}
              aria-pressed={tab === section}
              onClick={() => choose(section)}
              className={
                'group min-w-0 rounded-2xl border border-white/10 bg-white/[.025] px-2 py-3 text-left transition hover:bg-white/10 aria-pressed:border-moss-200 aria-pressed:bg-moss-900/40 sm:!col-span-1 sm:p-3 ' +
                (i < 2 ? 'col-span-3' : 'col-span-2')
              }
            >
              <span className={'flex items-center justify-between ' + tone}>
                <Icon size={21} aria-hidden />
                <span aria-hidden className="text-xs tabular-nums">
                  0{i + 1}
                </span>
              </span>
              <span className="mt-2 block text-xs font-semibold sm:text-sm">{title}</span>
              <span className="mt-1 hidden text-xs leading-4 text-bone-muted lg:block">{hint}</span>
            </button>
          )
        })}
      </nav>
      {tab !== 'Exploring' && (
        <div className="grid gap-1">
          <h2 className="font-display text-2xl">
            {tab === 'Discoveries' ? 'What stands out?' : tab === 'Completed' ? 'Completed studies' : tab}
          </h2>
          <p className="text-sm text-bone-muted">
            {tab === 'Discoveries'
              ? 'Open a finding to see the days behind it.'
              : tab === 'Calendar'
                ? 'Choose a question to see your answers by day or compare recurring cycles.'
                : tab === 'Advanced'
                  ? 'Choose a question to compare weekdays, seasons or chart details and download a report.'
                  : tab === 'Connections'
                    ? 'Choose a question to see the memories it connects to and why.'
                    : 'Revisit your finished questions and results.'}
          </p>
        </div>
      )}
      {tab === 'Exploring' && active.length > 0 && (
        <section className="rounded-3xl border border-moss-300/25 bg-gradient-to-br from-moss-900/30 to-stone-900 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-2xl">
              {due.length ? 'Today’s check-in' : 'All caught up today'}
            </h2>
            <span className="inline-flex items-center gap-1 text-sm text-moss-200">
              <Check size={16} aria-hidden />
              {active.length - due.length} of {active.length} answered
            </span>
          </div>
          <p className="mt-1 text-sm text-bone-muted">
            {pretty(today)}
            {due.length > 0 && ' · Tap an answer to save it.'}
          </p>
          {due.slice(0, expanded ? due.length : 2).map((s) => (
            <div
              key={s.id}
              className="mt-4 grid items-center gap-3 border-t border-white/10 pt-4 md:grid-cols-[minmax(0,1fr)_auto]"
            >
              <Link href={studyUrl(s)} className="flex items-center gap-3 hover:text-moss-200">
                <Emblem title={s.title} />
                <span>{s.title}</span>
              </Link>
              {!s.metric || s.metric === 'binary' ? (
                <div role="group" aria-label={s.title} className="grid grid-cols-3 gap-2">
                  {(['yes', 'no', 'unsure'] as const).map((outcome) => (
                    <button
                      key={outcome}
                      disabled={pending}
                      className={button + ' capitalize'}
                      onClick={() => run({ op: 'quick', id: s.id, day: today, outcome })}
                    >
                      {outcome}
                    </button>
                  ))}
                </div>
              ) : (
                <Link href={studyUrl(s)} className={button + ' text-center text-moss-200'}>
                  Check in →
                </Link>
              )}
            </div>
          ))}
          {due.length > 2 && (
            <button className="mt-3 min-h-11 text-sm text-moss-200" onClick={() => expand(!expanded)}>
              {expanded ? 'Show fewer' : 'Show ' + (due.length - 2) + ' more questions'}
            </button>
          )}
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-bone-muted">
          {tab === 'Exploring' ? 'Exploring' : tab === 'Discoveries' ? 'Discoveries' : 'Questions'} ·{' '}
          {views[tab].length}
        </span>
        <button
          className={button + ' inline-flex items-center gap-2'}
          onClick={() => choose(tab === 'Completed' ? 'Exploring' : 'Completed')}
        >
          <Archive size={15} aria-hidden />
          {tab === 'Completed' ? 'Active questions' : 'Completed · ' + views.Completed.length}
        </button>
      </div>
      {!views[tab].length && (
        <p className="text-sm text-bone-muted">
          {tab === 'Completed'
            ? 'Studies you finish will stay here for review.'
            : tab === 'Discoveries'
              ? 'Comparisons appear after three definite answers in each group across two matching periods. Blind check-ins hide active results until you answer.'
              : 'Start a new study or reopen a completed question.'}
        </p>
      )}
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {views[tab].slice(0, limit).map(({ study: s, hidden, stats, result }) => {
          const from = '&from=' + slug(tab)
          const path = (view: string) => studyUrl(s) + from + '&view=' + view
          if (tool) {
            const blocked = hidden && tab !== 'Calendar'
            return (
              <article
                className="grid content-start gap-3 rounded-2xl border border-border bg-stone-900 p-4"
                key={s.id}
              >
                <Link className="flex gap-3 items-center" href={path(blocked ? 'check-in' : slug(tab))}>
                  <Emblem title={s.title} />
                  <span className="font-display text-xl">{s.title}</span>
                </Link>
                <p className="text-xs text-bone-muted">
                  {s.finished ? 'Completed' : 'Active'} · {stats.days - stats.missing} days logged{' '}
                  {hidden ? '· Sky hidden' : '· ' + label(s)}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Link className={button + ' text-moss-200'} href={path(blocked ? 'check-in' : slug(tab))}>
                    {blocked
                      ? 'Check in to reveal'
                      : tab === 'Calendar'
                        ? 'Open calendar'
                        : tab === 'Connections'
                          ? 'Related memories'
                          : 'Compare days'}{' '}
                    →
                  </Link>
                  {tab === 'Calendar' && !hidden && (
                    <Link className={button} href={path('calendar') + '&range=cycles'}>
                      Cycles →
                    </Link>
                  )}
                </div>
              </article>
            )
          }
          const metric = s.metric && s.metric !== 'binary'
          return (
            <article
              key={s.id}
              className="flex min-w-0 flex-col rounded-3xl border border-border bg-stone-900"
            >
              <Link
                href={path(hidden ? 'check-in' : 'results')}
                className="flex min-w-0 grow flex-col gap-3 rounded-3xl p-5 hover:bg-white/5"
              >
                <div className="flex items-center gap-3">
                  <Emblem title={s.title} />
                  <h3 className="grow font-display text-xl leading-tight">{s.title}</h3>
                  <ArrowUpRight size={18} className="shrink-0 text-bone-muted" aria-hidden />
                </div>
                {hidden ? (
                  <p className="text-sm text-bone-muted">Check in to reveal the sky and results.</p>
                ) : (
                  <>
                    <p className="flex items-center gap-2 text-sm text-moss-200">
                      <Sparkles size={15} aria-hidden />
                      {result.stage}
                    </p>
                    {tab === 'Discoveries' && (
                      <div>
                        {s.conclusion && (
                          <blockquote className="mb-2 text-moss-200">“{s.conclusion}”</blockquote>
                        )}
                        <p>{result.headline}</p>
                        <p className="mt-1 text-sm text-bone-muted">{result.explanation}</p>
                      </div>
                    )}
                    <div className="mt-auto grid gap-3">
                      {metric && (
                        <p className="text-xs text-bone-muted">
                          {s.metric} · {s.threshold} or higher
                        </p>
                      )}
                      {[stats.inside, stats.outside].map((g, i) => (
                        <div key={i}>
                          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-sm">
                            <span>{i ? 'Other days' : label(s)}</span>
                            <span className="text-bone-muted">
                              {g.rate === null
                                ? 'No definite answers'
                                : g.yes +
                                  '/' +
                                  g.known +
                                  (metric ? ' met' : ' yes') +
                                  ' · ' +
                                  Math.round(g.rate * 100) +
                                  '%'}
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-white/10">
                            <div
                              className={'h-full rounded-full ' + (i ? 'bg-white/50' : theme(s.title).fill)}
                              style={{ width: (g.rate ?? 0) * 100 + '%' }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                <div className="flex flex-wrap justify-between gap-1 border-t border-white/10 pt-3 text-sm">
                  <span className="text-bone-muted">
                    {stats.days - stats.missing} of {stats.days} days logged
                  </span>
                  <span className="text-moss-200">{hidden ? 'Check in' : 'View results'} →</span>
                </div>
              </Link>
              <div className="flex flex-wrap gap-2 px-5 pb-4">
                <Link href={path('calendar')} className={button + ' inline-flex gap-2 items-center'}>
                  <CalendarDays size={14} />
                  Calendar
                </Link>
                {!hidden && (
                  <Link href={path('advanced')} className={button + ' inline-flex gap-2 items-center'}>
                    <Telescope size={14} />
                    Advanced
                  </Link>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {views[tab].length > limit && (
        <button className={button} onClick={() => show(limit + 6)}>
          Show more
        </button>
      )}
    </div>
  )
}
