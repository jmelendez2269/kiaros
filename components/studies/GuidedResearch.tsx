'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowRight, BookOpen, Check, Compass, Heart, Leaf, Moon, Palette, Shield, Sparkles, Briefcase, SlidersHorizontal, ListChecks } from 'lucide-react'
import type { studyAction } from '@/app/(app)/insights/research/actions'
import { meaning } from '@/lib/insights/pattern-explorer'
import { pretty } from '@/lib/insights/memories'
import { label, type Observation, type Study } from '@/lib/studies/model'
import { StudySharing } from './StudySharing'
import { AskStelloquyButton } from '@/components/insights/AskStelloquyButton'
import { TopicList } from '@/components/forecasts/TopicList'
import { conditionOfCycle } from '@/lib/forecasts/topics'
import { themeOfQuestion, NOTES_FOR_DISCOVERY, ownChoices, ownSigns, progressSteps, type Past } from '@/lib/studies/insight'
import type { Suggestion } from '@/lib/studies/suggestions'
import { askedQuestion, guidedIdeas, guidedProgress, guidedStart, guidedTabs, headline, ideaKey as keyOf, reflects, researchPath as base, type GuidedExtras, type GuidedIdea, type GuidedTab } from '@/lib/studies/guided'

const icons = { Creativity: Palette, Work: Briefcase, Relationships: Heart, Energy: Leaf, Emotions: Moon, Boundaries: Shield }
const colors = { Creativity: 'text-amber-200', Work: 'text-sky-200', Relationships: 'text-rose-200', Energy: 'text-moss-200', Emotions: 'text-violet-200', Boundaries: 'text-teal-200' }
const tabs = [Compass, ListChecks, Sparkles, SlidersHorizontal]
const paths = ['', '?section=following', '?section=discoveries', '?advanced=1']
const card = 'shell-panel grid min-w-0 content-start gap-4 p-5 [overflow-wrap:anywhere]'
const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/15 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50'
const primary = button + ' bg-moss-200 text-stone-950 hover:bg-moss-300'
const hint = 'text-sm leading-relaxed text-bone-muted'
const field = 'w-full min-w-0 rounded-xl border border-white/15 bg-stone-950 px-3 py-2 text-base text-bone'
const span = ([a, b]: [string, string]) => (a === b ? pretty(a) : `${pretty(a)} – ${pretty(b)}`)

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

function PastEvidence({ past, sky, theme }: { past?: Past; sky: string; theme?: string | null }) {
  if (!past) return null
  const { journal: j, checkIns: c } = past
  return (
    <section aria-label="What your past suggests" className="grid gap-2 rounded-2xl border border-dashed border-white/20 p-4 text-sm">
      <h3 className="font-semibold text-moss-200">What your past suggests</h3>
      {j && <p className={hint}>{theme ?? 'This theme'} came up on <strong className="text-bone">{j.count} of {j.total}</strong> days you journaled during {sky}{j.otherTotal ? <>, and on {j.otherCount} of {j.otherTotal} other days</> : null}.</p>}
      {c && <p className={hint}>Your check-in energy averaged <strong className="text-bone">{c.inside}/5</strong> over {c.days} days of {sky}, and {c.outside}/5 over {c.otherDays} other days.{c.mood ? ` Your most common mood then was “${c.mood}”.` : ''}</p>}
      {j && <div className="flex flex-wrap gap-x-4 gap-y-1">{j.examples.map((e) => <Link key={e.id} className="text-moss-200 underline" href={'/journal?entry=' + e.id} target="_blank" rel="noopener">{e.title} ↗</Link>)}</div>}
      <p className="text-xs text-bone-muted">Background only. These aren’t counted as answers.</p>
    </section>
  )
}

function NextDates({ runs, today }: { runs?: [string, string][]; today: string }) {
  if (!runs) return null
  return <p className={hint}>{!runs.length ? 'This sky doesn’t return in the next year.' : runs.map((r, i) => (i === 0 && r[0] === today ? `Happening now, through ${pretty(r[1])}` : `${i === 0 ? 'Next' : 'then'} ${span(r)}`)).join(' · ')}</p>
}

type Answering = Pick<Props, 'today' | 'run' | 'pending'>
function Answer({ s, today, run, pending }: Answering & { s: Study }) {
  const [note, setNote] = useState('')
  if (s.mode === 'reflect')
    return (
      <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); run({ op: 'log', id: s.id, day: today, outcome: 'unsure', note }) }}>
        <textarea aria-label={'Note for ' + s.title} rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you notice today?" className={field} />
        <button className={button + ' w-fit'} disabled={pending || !note.trim()}>Save note</button>
      </form>
    )
  if (s.metric !== 'binary') return <Link className="w-fit text-sm text-moss-200" href={base + '?study=' + s.id}>Record a measurement →</Link>
  return (
    <div role="group" aria-label={s.title} className="flex flex-wrap gap-2">
      {(['yes', 'no', 'unsure'] as const).map((outcome) => (
        <button key={outcome} className={button} disabled={pending} type="button" onClick={() => run({ op: 'quick', id: s.id, day: today, outcome })}>
          {outcome === 'yes' ? 'Yes' : outcome === 'no' ? 'No' : 'Not sure'}
        </button>
      ))}
    </div>
  )
}

function OwnQuestion({ today, run, pending }: Answering) {
  const [title, setTitle] = useState('')
  const [choice, setChoice] = useState(ownChoices[2])
  const [signs, setSigns] = useState(false)
  const chip = (c: typeof choice, text: string) => (
    <button key={c.condition_key} type="button" aria-pressed={c.condition_key === choice.condition_key} onClick={() => setChoice(c)}
      className={button + ' aria-pressed:border-moss-200 aria-pressed:bg-moss-300/20'}>{text}</button>
  )
  return (
    <details className="shell-panel p-5">
      <summary className="cursor-pointer font-display text-xl">Write my own question</summary>
      <form className="mt-4 grid gap-4" onSubmit={(e) => { e.preventDefault(); run({ op: 'start', title, type: choice.condition_type, key: choice.condition_key, direction: 'unknown', metric: 'binary', threshold: null, start: today }) }}>
        <label className="grid gap-2 text-sm">A yes-or-no question you can answer each day
          <input required maxLength={180} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Did I go for a walk today?" className={field} />
        </label>
        <div role="group" aria-label="Which sky to compare" className="grid gap-2">
          <p className="text-sm">Compare your answers during</p>
          <div className="flex flex-wrap gap-2">
            {ownChoices.map((c) => chip(c, label(c)))}
            <button type="button" className={button} aria-expanded={signs} onClick={() => setSigns(!signs)}>A Moon sign…</button>
          </div>
          {signs && <div className="flex flex-wrap gap-2">{ownSigns.map((k) => chip({ condition_type: 'lunar_sign', condition_key: k }, k))}</div>}
        </div>
        <button className={primary + ' w-fit'} disabled={pending || !title.trim()}>{pending ? 'Starting…' : 'Start noticing'}</button>
      </form>
    </details>
  )
}

function Idea({ idea, expanded, today, run, pending, extras }: Pick<Props, 'today' | 'run' | 'pending' | 'extras'> & {
  idea: GuidedIdea; expanded: boolean
}) {
  const past = extras?.past?.[keyOf(idea)]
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
                <p>Kairos found this theme in your journal entries. Explore this question to revisit the entries. These mentions don’t tell us how often it happened.</p>
              </details>
            )}
          </div>
        ) : idea.forecast ? (
          <>
            <TopicList heading="Inspired by a forecast" topics={[idea.forecast]} />
            {!conditionOfCycle(idea.forecast.cycle_id) && <p className={hint}>This topic’s sky can’t be followed day by day, so Kairos suggests {sky}, which comes back every month.</p>}
          </>
        ) : <p className={hint}>{idea.reason ?? 'Starter question'} · {sky}</p>}
        {!expanded && !idea.pattern && past && <p className="text-xs text-moss-200">Your past records have something to show</p>}
        {expanded && (
          <>
            <p className={hint}>{text}</p>
            <NextDates runs={extras?.next?.[keyOf(idea)]} today={today} />
            <PastEvidence past={past} sky={sky} theme={idea.theme} />
            {!past?.journal && !!idea.examples.length && (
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
          <p className="text-sm text-moss-200">{reflects(idea) ? 'Your reflection for this stretch' : 'Your daily question on Today'}</p>
          <p className="font-display text-xl">{askedQuestion(idea)}</p>
          {reflects(idea) ? (
            <p className={hint}>{sky} won’t come round again for years, so there’s nothing to compare it with. Instead, jot down what you notice whenever something stands out. Kairos gathers your notes from this one stretch.</p>
          ) : (
            <>
              <p className={hint}>Answer Yes, No or Not sure. Kairos compares how often you say yes during {sky} and on other days.</p>
              <p className={hint}>You’ll need answers from two separate stretches of {sky}, with at least three yes or no answers during the event and three outside it.
                {idea.condition_type === 'retrograde' || idea.condition_type === 'aspect' ? ' This can take months or longer.' : ''}</p>
            </>
          )}
          <button type="button" disabled={pending} className={primary} onClick={() => run(guidedStart(idea, today))}>
            {pending ? 'Starting…' : 'Start noticing'} <ArrowRight size={16} />
          </button>
          {extras?.canShare && <div className="text-center"><AskStelloquyButton focus={idea.forecast ? { kind: 'take', id: idea.forecast.id } : undefined} question={`I'm thinking about following this question during ${sky}: "${askedQuestion(idea)}" What might be worth noticing, and has anything like this come up for me the last time?`}>Ask Stelloquy</AskStelloquyButton></div>}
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
  const ideas = guidedIdeas(suggestions, studies, extras?.starters)
  const dueNow = tab === 'For you' ? studies.filter((s) => guidedProgress(s, logs[s.id] ?? [], [], today, blind).due) : []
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
          <Idea idea={selected} expanded {...{ today, run, pending, extras }} />
        </> : <>
          {dueNow.length > 0 && (
            <section aria-label="Today’s questions" className="grid gap-4 rounded-2xl border border-moss-400/30 bg-moss-900/20 p-5">
              <h2 className="text-sm text-moss-200">Today’s {dueNow.length === 1 ? 'question' : 'questions'}</h2>
              {dueNow.slice(0, 3).map((s) => (
                <div key={s.id} className="grid gap-2 [overflow-wrap:anywhere]">
                  <p className="font-display text-xl">{s.title}</p>
                  <Answer s={s} {...{ today, run, pending }} />
                </div>
              ))}
              {dueNow.length > 3 && <Link className="text-sm text-moss-200" href={base + '?section=following'}>{dueNow.length - 3} more in Following →</Link>}
            </section>
          )}
          <h2 className="font-display text-2xl">What are you curious about?</h2>
          {explore && <p role="status" className={hint}>This suggestion is no longer available. Check Following for questions you’ve started.</p>}
          <div className="grid gap-3 md:grid-cols-3">
            {ideas.map((idea) => <Idea key={keyOf(idea)} idea={idea} expanded={false} {...{ today, run, pending, extras }} />)}
          </div>
          <OwnQuestion {...{ today, run, pending }} />
          {!ideas.length && <Link className={button} href={base + '?section=following'}>See the questions you’re following</Link>}
          <p className={hint}>{suggestions.length ? 'Journal matches come from the same theme on separate days. ' : ''}Only your daily answers count toward a discovery.</p>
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
          {rows.map(({ s, answer, due, hidden, stats, result, notes }) => (
            <article key={s.id} className={card}>
              <p className="text-sm text-moss-200">{hidden ? 'Daily check-in' : label(s)}</p>
              <h2 className="font-display text-2xl">{s.title}</h2>
              {following && due && s.metric === 'binary' && <Answer s={s} {...{ today, run, pending }} />}
              {following && answer && <p className="flex items-center gap-2 text-sm"><Check size={16} />Today · {s.mode === 'reflect' ? 'note saved' : answer.outcome === 'unsure' ? 'Not sure' : answer.outcome}</p>}
              {s.mode === 'reflect' && !hidden && (
                <div className="grid gap-2">
                  <p className={hint}>{notes.length} {notes.length === 1 ? 'note' : 'notes'} from this stretch{following && notes.length < NOTES_FOR_DISCOVERY ? ` · ${NOTES_FOR_DISCOVERY} gathers them in Discoveries` : ''}</p>
                  <ul className="grid gap-2 border-l border-white/15 pl-3 text-sm">
                    {notes.slice(0, following ? 3 : 12).map((n) => <li key={n.day}><span className="block text-xs text-bone-muted">{pretty(n.day)}{n.matched ? ' · during the transit' : ''}</span><span className="whitespace-pre-wrap">{n.note}</span></li>)}
                  </ul>
                  {!following && <p className={hint}>These notes describe one stretch of your life. They don’t show that the transit caused anything.</p>}
                </div>
              )}
              {following && !hidden && s.mode !== 'reflect' && !result && (
                <ul aria-label="Progress" className="grid gap-2 text-sm">
                  {progressSteps(s, stats).map((p) => (
                    <li key={p.name} className="grid gap-1">
                      <span className="flex justify-between gap-3"><span>{p.name}</span><span>{p.have}/{p.need}</span></span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-moss-300" style={{ width: (p.have / p.need) * 100 + '%' }} /></span>
                    </li>
                  ))}
                </ul>
              )}
              {following && !hidden && <NextDates runs={extras?.next?.[s.id]} today={today} />}
              {following && !hidden && extras?.past?.[s.id] && (
                <details><summary className="cursor-pointer text-sm text-moss-200">What came before you started</summary>
                  <div className="mt-2"><PastEvidence past={extras.past[s.id]} sky={label(s)} theme={themeOfQuestion(s.title)} /></div></details>
              )}
              {following ? (
                <div className={hint}>
                  {s.mode === 'reflect' ? '' : `${logs[s.id]?.length ?? 0} check-ins`}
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
              {extras?.canShare && !hidden && <StudySharing id={s.id} title={s.title} sky={label(s)} shared={!!s.shared} />}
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
