'use client'

import Link from 'next/link'
import { ArrowRight, BookOpen, Check, Compass, Heart, Leaf, Moon, Palette, Shield, Sparkles, Briefcase, SlidersHorizontal, ListChecks } from 'lucide-react'
import type { studyAction } from '@/app/(app)/insights/research/actions'
import { meaning } from '@/lib/insights/pattern-explorer'
import { pretty } from '@/lib/insights/memories'
import { label, type Observation, type Study } from '@/lib/studies/model'
import { TopicList } from '@/components/forecasts/TopicList'
import { conditionOfCycle } from '@/lib/forecasts/topics'
import type { Suggestion } from '@/lib/studies/suggestions'
import { guidedIdeas, guidedProgress, guidedStart, guidedTabs, headline, researchPath as base, type GuidedExtras, type GuidedIdea, type GuidedTab } from '@/lib/studies/guided'

const icons = { Creativity: Palette, Work: Briefcase, Relationships: Heart, Energy: Leaf, Emotions: Moon, Boundaries: Shield }
const colors = { Creativity: 'text-amber-200', Work: 'text-sky-200', Relationships: 'text-rose-200', Energy: 'text-moss-200', Emotions: 'text-violet-200', Boundaries: 'text-teal-200' }
const tabs = [Compass, ListChecks, Sparkles, SlidersHorizontal]
const paths = ['', '?section=following', '?section=discoveries', '?advanced=1']
const card = 'shell-panel grid min-w-0 content-start gap-4 p-5 [overflow-wrap:anywhere]'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50'
const primary = button + ' bg-moss-200 text-stone-950 hover:bg-moss-300'
const hint = 'text-sm leading-relaxed text-bone-muted'
const keyOf = (s: GuidedIdea) => (s.pattern ?? 'starter') + '.' + s.theme

export function DiscoveryNav({ tab }: { tab: GuidedTab }) {
  return (
    <nav aria-label="Self-discovery" className="grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-white/[.025] p-1 sm:grid-cols-4">
      {guidedTabs.map((name, i) => {
        const Icon = tabs[i]
        return (
          <Link key={name} href={base + paths[i]} aria-current={name === tab ? 'page' : undefined}
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm text-bone-muted hover:bg-white/5 aria-[current=page]:bg-moss-300/15 aria-[current=page]:text-moss-200">
            <Icon size={16} aria-hidden />{name}
          </Link>
        )
      })}
    </nav>
  )
}

type Props = {
  tab: GuidedTab
  explore?: string
  extras?: GuidedExtras
  studies: Study[]
  suggestions: Suggestion[]
  logs: Record<string, Observation[]>
  windows: Record<string, string[]>
  today: string
  pending: boolean
  blind: boolean
  ready: boolean
  run: (c: Parameters<typeof studyAction>[0]) => void
  error: string
  message: string
}

function Idea({ idea, expanded, today, run, pending }: Pick<Props, 'today' | 'run' | 'pending'> & {
  idea: GuidedIdea; expanded: boolean
}) {
  const Icon = icons[idea.theme]
  const sky = label(idea)
  const text = idea.condition_key === 'Neptune' && idea.condition_type === 'retrograde'
    ? 'Astrologers associate Neptune with imagination and dreams. When it appears to move backward, they often look at how old ideas resurface.'
    : meaning(idea.condition_type, idea.condition_key)
  return (
    <article className={card + (expanded ? ' md:grid-cols-2 md:gap-8' : ' grid-rows-[1fr_auto]')}>
      <div className="flex flex-1 flex-col gap-3">
        <div className={'flex items-center gap-2 text-sm ' + colors[idea.theme]}>
          <span className="rounded-2xl bg-current/10 p-3"><Icon size={23} aria-hidden /></span>
          {idea.theme}
        </div>
        <h2 className="font-display text-2xl leading-tight">{headline(idea)}</h2>
        {idea.pattern ? (
          <div className="grid gap-2">
            <p className={hint}>{idea.theme} came up on <strong className="text-bone">{idea.count} of {idea.total}</strong> days you journaled during {sky}.</p>
            <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className={'h-full rounded-full bg-current ' + colors[idea.theme]} style={{width: 100 * idea.count / idea.total + '%'}} />
            </div>
            {!expanded && (
              <details className={hint}>
                <summary className="cursor-pointer py-1 hover:text-bone">Why am I seeing this?</summary>
                <p>Kairos found related words in journal titles, excerpts or mood tags. Explore this question to revisit the entries. These mentions don’t tell us how often it happened.</p>
              </details>
            )}
          </div>
        ) : idea.forecast ? (
          <>
            <TopicList heading="Inspired by a forecast" topics={[idea.forecast]} />
            {!conditionOfCycle(idea.forecast.cycle_id) && <p className={hint}>This topic’s sky can’t be followed day by day, so Kairos suggests {sky}, which comes back every month.</p>}
          </>
        ) : <p className={hint}>Starter question · {sky}</p>}
        {expanded && (
          <>
            <p className={hint}>{text}</p>
            {!!idea.examples.length && (
              <div>
                <h3 className="text-sm text-moss-200">From your journal</h3>
                {idea.examples.map((e) => (
                  <Link key={e.id} href={'/journal?entry=' + e.id} target="_blank" rel="noopener"
                    className="flex items-center gap-3 border-b border-white/10 py-2 hover:text-moss-200">
                    <BookOpen size={15} className="shrink-0 text-bone-muted" />
                    <span><small className="block text-bone-muted">{pretty(e.day)}</small>
                      <span className="font-display">{e.title} ↗</span>
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      {expanded ? (
        <div className="grid content-start gap-4 rounded-2xl bg-white/[.04] p-4">
          <p className="text-sm text-moss-200">Your daily question on Today</p>
          <p className="font-display text-xl">{idea.question}</p>
          <p className={hint}>Answer Yes, No or Not sure. Kairos compares how often you say yes during {sky} and on other days.</p>
          <p className={hint}>You’ll need answers from two separate stretches of {sky}, with at least three yes or no answers during the event and three outside it.
            {idea.condition_type === 'retrograde' || idea.condition_type === 'aspect'
              ? ' This can take months or longer.' : ''}</p>
          <button type="button" disabled={pending} className={primary} onClick={() => run(guidedStart(idea, today))}>
            {pending ? 'Starting…' : 'Start noticing'} <ArrowRight size={16} />
          </button>
          <Link className="text-center text-sm text-moss-200" href={base + (idea.forecast ? `?type=${idea.condition_type}&key=${encodeURIComponent(idea.condition_key)}` : '?new=1&idea=' + keyOf(idea))}>Customize in Advanced</Link>
        </div>
      ) : (
        <Link className={button + ' mt-auto'} aria-label={'Explore this · ' + idea.theme} href={base + '?explore=' + keyOf(idea)}>
          Explore this <ArrowRight size={16} />
        </Link>
      )}
    </article>
  )
}

export function GuidedResearch({ tab, explore, extras, studies, suggestions, today, logs, windows, pending, blind, ready, run, error, message }: Props) {
  const ideas = guidedIdeas(suggestions, studies)
  const selected = extras?.fromForecast ?? ideas.find((i) => keyOf(i) === explore)
  const following = tab === 'Following'
  const rows = (tab === 'For you' ? [] : studies).map((s) => ({
    s, ...guidedProgress(s, logs[s.id] ?? [], windows[s.id] ?? [], today, blind),
  })).filter((r) => following ? !r.s.finished : r.discovery)
  return (
    <>
      <header>
        <p className="mb-2 text-xs uppercase tracking-widest text-moss-200">Insights</p>
        <h1 className="font-display text-4xl">Self-discovery</h1>
      </header>
      <DiscoveryNav tab={tab} />
      {error && <p role="alert" className="text-amber-200">{error}</p>}
      {message && <p role="status" className="text-moss-200">{message}</p>}
      {tab === 'For you' ? (
        selected ? <>
          <Link className="w-fit py-2 text-sm text-moss-200" href={base}>← All questions</Link>
          <Idea idea={selected} expanded {...{ today, run, pending }} />
        </> : <>
          <h2 className="font-display text-2xl">What are you curious about?</h2>
          {explore && <p role="status" className={hint}>This suggestion is no longer available. Check Following for questions you’ve started.</p>}
          <div className="grid gap-3 md:grid-cols-3">
            {ideas.map((idea) => <Idea key={keyOf(idea)} idea={idea} expanded={false} {...{ today, run, pending }} />)}
          </div>
          {!ideas.length && <Link className={button} href={base + '?section=following'}>See the questions you’re following</Link>}
          <p className={hint}>{suggestions.length ? 'Journal matches come from related words on separate days. ' : ''}Only your daily answers count toward a discovery.</p>
        </>
      ) : !ready ? <p role="status">Loading your questions…</p> : !rows.length ? (
        <div className={card}>
          <h2 className="font-display text-2xl">{following ? 'Pick a question to follow' : 'Your discoveries will appear here'}</h2>
          <p className={hint}>{following ? 'Choose a question and tap Start noticing to see it on Today.' :
            'Check in on different days so Kairos can compare your answers. If you hide the sky, answer today’s question first.'}</p>
          <Link className={button + ' w-fit'} href={!following && studies.some((s) => !s.finished) ? base + '?section=following' : base}>
            {!following && studies.some((s) => !s.finished) ? 'Go to Following' : 'Browse questions'} →
          </Link>
        </div>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2">
          {rows.map(({ s, answer, due, hidden, stats, result }) => (
            <article key={s.id} className={card}>
              <p className="text-sm text-moss-200">{hidden ? 'Daily check-in' : label(s)}</p>
              <h2 className="font-display text-2xl">{s.title}</h2>
              {following && due && s.metric === 'binary' && (
                <div role="group" aria-label={s.title} className="flex flex-wrap gap-2">
                  {(['yes', 'no', 'unsure'] as const).map((outcome) => (
                    <button key={outcome} className={button} disabled={pending} type="button"
                      onClick={() => run({ op: 'quick', id: s.id, day: today, outcome })}>
                      {outcome === 'yes' ? 'Yes' : outcome === 'no' ? 'No' : 'Not sure'}
                    </button>
                  ))}
                </div>
              )}
              {following && answer && <p className="flex items-center gap-2 text-sm"><Check size={16} />Today · {answer.outcome === 'unsure' ? 'Not sure' : answer.outcome}</p>}
              {following ? (
                <div className={hint}>
                  {logs[s.id]?.length ?? 0} check-ins
                  {result && <Link className="ml-3 text-moss-200" href={base + '?section=discoveries'}>See discovery →</Link>}
                </div>
              ) : (
                <>
                  {s.conclusion && <p className="font-display text-lg">{s.conclusion}</p>}
                  {result && <>
                    <p>{result.headline}</p>
                    {[stats.inside, stats.outside].map((group, i) => (
                      <div key={i} className="grid gap-1 text-sm">
                        <p>{i ? 'Other days' : label(s)} · {group.yes} of {group.known} yes</p>
                        <div className="h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-moss-300" style={{ width: (group.rate ?? 0) * 100 + '%' }} /></div>
                      </div>
                    ))}
                    <p className={hint}>{result.explanation}</p>
                  </>}
                </>
              )}
              <Link className="w-fit text-sm text-moss-200" href={base + '?study=' + s.id + (following ? '' : '&view=results')}>
                {following ? due && s.metric !== 'binary' ? 'Record a measurement' : 'Manage in Advanced' : 'See answers and dates'} →
              </Link>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
