'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { track } from '@vercel/analytics'
import { resumeInviteAction } from '@/app/(app)/year/shared/actions'
import { studyAction } from '@/app/(app)/insights/research/actions'
import type { FeatureKey } from '@/components/almanac/feature-tones'
import { J, JourneyError, JourneyHeading, JourneyNav, JourneyPanel, JourneyShell, Orbit, SavedNote } from '@/components/journey/Journey'
import { useJourneyProgress } from '@/components/journey/useJourneyProgress'
import { VoicesStep } from '@/components/journey/VoicesStep'
import { YearRing } from '@/components/journey/YearRing'
import { ONBOARDING_KEY, type JourneySnapshot } from '@/lib/journey/progress'
import type { JourneyForecast } from '@/lib/journey/year'
import { subscribeFieldNotesKit } from '@/lib/marketing/subscribe-field-notes-kit'
import { localDate, type FirstVisit } from '@/lib/onboarding/first-visit'
import { persistIa5OnboardingRoutingFromDestination, onboardingGeneratingHref, iaOnboarding5FlagEnabled } from '@/lib/onboarding/ia-onboarding-routes'
import {
  DEFAULT_CHOICES, ONBOARDING_LABEL, areaName, cleanFeedback, endorsed, firstStep, onboardingSteps, questionIdeas, readOnboardingDraft,
  type MoreChoices, type OnboardingContext, type OnboardingDraft, type OnboardingStep, type QuestionIdea, type WeekSky,
} from '@/lib/onboarding/journey'
import type { NatalChart } from '@/types/blueprint'
import { ArrivalStep } from './ArrivalStep'
import type { FirstBirth } from './FirstSky'
import { FirstToday } from './FirstToday'
import { FirstVisitProvider } from './FirstVisitProvider'
import { ChartStep, MattersStep, QuestionStep } from './OnboardingSteps'
import { StarterBlueprint } from './StarterBlueprint'

type Demo = { chart: NatalChart; unknown: NatalChart; moonUncertain: boolean; context: OnboardingContext; unknownContext: OnboardingContext }
type Access = { destination: string; year?: number; context?: OnboardingContext }

const FEATURE: Record<OnboardingStep, FeatureKey> = {
  arrive: 'today', chart: 'self', sky: 'year', matters: 'self', voices: 'year', question: 'insights', begin: 'blueprint',
}
const EMPTY: OnboardingDraft = { step: 'arrive', feedback: {}, areas: [], vision: '', word: '', question: null, approximate: false }
const NO_STORE: JourneySnapshot = { stored: false, record: null }
const NO_SKY: WeekSky = { title: 'Your first week', detail: '', meaning: 'Begin with one small, unhurried step.', tone: 'begin' }
const SAMPLE: JourneyForecast = { id: 'sample', title: 'A sample forecast for the year', astrologer: 'a sample astrologer', read: false }

async function send<T>(path: string, body: unknown, chart = false): Promise<T> {
  const response = await fetch(path, {
    method: chart ? 'PATCH' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(chart ? { 'x-kairos-chart': 'reveal' } : {}) },
    body: JSON.stringify(body),
  })
  if (!response.ok) throw new Error('Setup unavailable')
  return response.json()
}

async function startQuestion(q: QuestionIdea) {
  const start = (date: string) => studyAction({ op: 'start', title: q.question.trim(), type: q.type, key: q.key, direction: 'unknown', metric: 'binary', start: date })
  const result = await start(localDate())
  if ('id' in result) return true
  // The planner's time zone can still be on the day before.
  return 'id' in (await start(localDate(new Date(Date.now() - 86400000))))
}

function fullBirth(b: Partial<FirstBirth> | undefined, approximate: boolean): FirstBirth | null {
  if (!b?.display_name || !b.birth_date || !b.birth_city || b.birth_lat == null || b.birth_lng == null || !b.birth_tz) return null
  return { ...b, birth_time: b.birth_time ?? null, birth_time_unknown: !!b.birth_time_unknown, birth_time_approximate: approximate && !b.birth_time_unknown } as FirstBirth
}

export function FirstJourney({ initial, demo, owner = 'demo', email = null, progress = NO_STORE, savedChoices = DEFAULT_CHOICES, savedChart }: {
  initial?: Partial<FirstBirth>
  demo?: Demo
  owner?: string
  email?: string | null
  progress?: JourneySnapshot
  savedChoices?: MoreChoices
  savedChart?: { chart: NatalChart; moonUncertain: boolean }
}) {
  const router = useRouter()
  const [draft, setDraft] = useState<OnboardingDraft>(EMPTY)
  const [choices, setChoices] = useState(savedChoices)
  const [birth, setBirth] = useState<FirstBirth>()
  const [chart, setChart] = useState<NatalChart>()
  const [uncertain, setUncertain] = useState(false)
  const [context, setContext] = useState<OnboardingContext>()
  const [limited, setLimited] = useState('')
  const [forecasts, setForecasts] = useState<JourneyForecast[]>([])
  const [variant, setVariant] = useState(0)
  const [edited, setEdited] = useState<string | null>(null)
  const [resuming, setResuming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState('')
  const [questionFailed, setQuestionFailed] = useState(false)
  const [visit, setVisit] = useState<FirstVisit | null>(null)
  const [after, setAfter] = useState<'today' | 'blueprint'>('today')
  const started = useRef(0)
  const consented = useRef(savedChoices.marketing)
  const subscribed = useRef(false)
  const asked = useRef('')

  const step = draft.step
  const set = (patch: Partial<OnboardingDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const go = (next: OnboardingStep) => { setError(''); set({ step: next }) }
  const steps = onboardingSteps({ limited: !!limited, sky: !context || !!context.sky, voices: !context || context.forecasts !== null, question: context?.studies })
  const index = steps.indexOf(step)
  const last = index === steps.length - 1
  const back = () => go(steps[index - 1])

  function open(access: Access, fallback: OnboardingStep): OnboardingStep {
    const ctx = access.context ?? { today: localDate(), year: access.year ?? new Date().getFullYear(), sky: null, week: NO_SKY, forecasts: null, studies: false, word: null }
    setContext(ctx)
    setLimited(access.year ? '' : access.destination)
    setForecasts(ctx.forecasts ?? [])
    const available = onboardingSteps({ limited: !access.year, sky: !!ctx.sky, voices: ctx.forecasts !== null, question: ctx.studies })
    return available.includes(fallback) ? fallback : 'chart'
  }

  const store = useJourneyProgress({
    owner, journey: ONBOARDING_KEY, snapshot: progress,
    data: demo || limited || !chart || step === 'arrive' ? null : { ...draft },
    onRestore: (data) => {
      const saved = readOnboardingDraft(data)
      const b = fullBirth(initial, saved.approximate)
      if (demo || !savedChart || !b || saved.step === 'arrive') return
      setResuming(true)
      send<Access>('/api/onboarding/complete', { stage: 'chart_foundation', journey: true, resume: true, date: localDate() })
        .then((access) => {
          setBirth(b)
          setChart(savedChart.chart)
          setUncertain(savedChart.moonUncertain)
          setDraft({ ...saved, feedback: cleanFeedback(savedChart.chart, saved.feedback, savedChart.moonUncertain), step: open(access, saved.step) })
        })
        .catch(() => setDraft({ ...saved, step: 'arrive' }))
        .finally(() => setResuming(false))
    },
  })

  useEffect(() => {
    if (!started.current) started.current = Date.now()
    if (!demo) track('Guided setup', { screen: ONBOARDING_LABEL[step], seconds: Math.round((Date.now() - started.current) / 1000) })
  }, [step, demo])

  async function reveal(b: FirstBirth) {
    setError('')
    setBusy(true)
    try {
      let next: NatalChart
      let moon: boolean
      if (demo) {
        next = b.birth_time_unknown ? demo.unknown : demo.chart
        moon = b.birth_time_unknown && demo.moonUncertain
        const ctx = b.birth_time_unknown ? demo.unknownContext : demo.context
        open({ destination: '', year: ctx.year, context: ctx }, 'chart')
      } else {
        const reading = await send<{ chart: NatalChart; moonUncertain: boolean }>('/api/profile', {
          display_name: b.display_name, birth_date: b.birth_date, birth_time: b.birth_time,
          birth_time_unknown: b.birth_time_unknown, birth_city: b.birth_city, birth_lat: b.birth_lat,
          birth_lng: b.birth_lng, birth_tz: b.birth_tz, tradition: choices.tradition, house_system: choices.houseSystem,
          ...(choices.marketing !== consented.current ? { marketing_consent: choices.marketing, marketing_consent_at: choices.marketing ? new Date().toISOString() : null } : {}),
        }, true)
        consented.current = choices.marketing
        if (choices.fieldNotes && email && !subscribed.current) {
          subscribed.current = true
          await subscribeFieldNotesKit({ email, source: 'onboarding' })
        }
        open(await send<Access>('/api/onboarding/complete', { stage: 'chart_foundation', journey: true, date: localDate() }), 'chart')
        next = reading.chart
        moon = reading.moonUncertain
      }
      const changed = JSON.stringify(chart) !== JSON.stringify(next)
      setChart(next)
      setUncertain(moon)
      setBirth(b)
      set({ step: 'chart', approximate: !!b.birth_time_approximate, ...(changed ? { feedback: {}, question: null } : {}) })
      const back = await resumeInviteAction().catch(() => ({}))
      if ('next' in back && back.next) {
        router.push(back.next)
        return
      }
    } catch {
      setError('We couldn’t open your chart. Check your details and try again.')
    } finally {
      setBusy(false)
    }
  }

  function forward() {
    if (limited && last) {
      const flag = iaOnboarding5FlagEnabled()
      if (flag) persistIa5OnboardingRoutingFromDestination(limited)
      router.push(onboardingGeneratingHref(flag, limited))
      return
    }
    go(steps[index + 1])
  }
  const onward = limited && last ? 'See my week reading' : 'Continue'

  const feedback = chart ? cleanFeedback(chart, draft.feedback, uncertain) : {}
  const insight = chart ? endorsed(chart, feedback) : undefined
  const suggested = context ? firstStep({ week: context.week, areas: draft.areas, vision: draft.vision, sky: context.sky, insight, variant }) : null
  const plan = suggested && edited !== null ? { ...suggested, action: edited.trim() } : suggested
  const ideas = chart && step === 'question' ? questionIdeas(chart, draft.areas) : []
  // A question chosen before the goals changed stays on offer.
  const q = draft.question
  const offered = q && !ideas.some((i) => i.reason === q.reason && i.key === q.key) ? [q, ...ideas] : ideas

  async function finish(destination: 'today' | 'blueprint', added: boolean) {
    if (!birth || !plan?.action || !context || busy) return
    setBusy(true)
    setError('')
    const date = localDate()
    const data = { plan, added, insight, sky: feedback, approximate: !!birth.birth_time_approximate }
    if (demo) {
      setVisit({ ...data, date, year: context.year, revision: 0, name: birth.display_name, startedAt: new Date().toISOString(), completed: false })
      setAfter(destination)
      setBusy(false)
      return
    }
    try {
      if (q?.question.trim() && context.studies) {
        const id = [q.question, q.type, q.key].join('|')
        if (asked.current !== id) {
          if (!(await startQuestion(q).catch(() => false))) {
            setQuestionFailed(true)
            setError('We couldn’t start your Self-discovery question. Try again, or carry on and start one later.')
            setBusy(false)
            return
          }
          asked.current = id
        }
      }
      const result = await send<{ year: number }>('/api/onboarding/complete', {
        stage: 'first_plan', visit: data, date, journey: { areas: draft.areas, vision: draft.vision, word: draft.word },
      })
      track('Starter plan saved', { added, destination, seconds: Math.round((Date.now() - started.current) / 1000) })
      await store.clear()
      const back = await resumeInviteAction().catch(() => ({}))
      if ('next' in back && back.next) router.replace(back.next)
      else router.replace(destination === 'today' ? '/today' : '/blueprint?year=' + result.year)
    } catch {
      setError('We couldn’t confirm your plan. Try again or refresh to check your progress.')
      setBusy(false)
    }
  }

  if (demo && visit) {
    return (
      <main className="grid min-h-screen content-center gap-5 bg-stone-950 px-3 py-6 text-bone sm:px-6">
        <FirstVisitProvider initial={visit} onPreviewOpen={() => setAfter('blueprint')}>
          <div className="mx-auto w-full max-w-2xl">{after === 'blueprint' ? <StarterBlueprint onToday={() => setAfter('today')} /> : <FirstToday />}</div>
        </FirstVisitProvider>
        <p className="text-center text-sm text-bone-muted">Sample planner · Nothing saved to your account <a className="ml-2 underline" href="/first-visit-demo">Start over</a></p>
      </main>
    )
  }

  return (
    <JourneyShell name="Welcome to Kairos" steps={steps.map((key) => ({ key, label: ONBOARDING_LABEL[key] }))} current={step} feature={FEATURE[step]}
      wide={step === 'chart' || step === 'sky'}
      aside={demo && <span className="text-xs text-bone-muted">Sample · nothing is saved</span>}>
      {resuming && (
        <div role="status" className="grid gap-6 py-20 text-center"><Orbit /><p className={J.body}>Picking up where you left off…</p></div>
      )}

      {step === 'arrive' && !resuming && (
        <ArrivalStep initial={demo && birth ? { ...birth, birth_time: initial?.birth_time } : birth ?? initial}
          choices={choices} onChoices={setChoices} onSubmit={reveal} busy={busy} error={error} preview={!!demo} />
      )}

      {step === 'chart' && chart && birth && (
        <>
          <JourneyHeading kicker="My chart" title={`${birth.display_name}, this is the sky you were born under`}>
            Tap a placement to read how astrologers tend to see it.
          </JourneyHeading>
          <ChartStep chart={chart} feedback={feedback} onFeedback={(f) => set({ feedback: f })} moonUncertain={uncertain} approximate={!!birth.birth_time_approximate} limited={!!limited} />
          <JourneyNav onBack={back} onNext={forward} next={limited && last ? onward : context?.sky ? 'See my year ahead' : onward} />
        </>
      )}

      {step === 'sky' && context?.sky && (
        <>
          <JourneyHeading kicker="My year ahead" title={context.sky.glimpse ? `A glimpse of your ${context.year}` : `The sky of your ${context.year}`}>
            {context.sky.glimpse ? 'A few moments from the year ahead, placed over your chart.' : 'Eclipses, retrogrades and the slow planets, placed over your own chart.'}
            {birth?.birth_time_approximate ? ' Your birth time is approximate, so treat the houses as tentative.' : ''}
          </JourneyHeading>
          <YearRing year={context.sky} />
          <JourneyNav onBack={back} onNext={forward} next={onward} />
        </>
      )}

      {step === 'matters' && context && (
        <>
          <JourneyHeading kicker="What matters now" title="Where would you like your attention to go?">
            Choose the parts of life that matter most right now. Each shows what the sky of {context.year} holds there.
          </JourneyHeading>
          <MattersStep year={context.year} sky={context.sky} areas={draft.areas} onAreas={(areas) => set({ areas })}
            vision={draft.vision} onVision={(vision) => set({ vision })} word={draft.word} onWord={(word) => set({ word })} suggestion={context.word} />
          <JourneyNav onBack={back} onNext={forward} next={draft.areas.length || draft.vision.trim() || draft.word.trim() ? 'Continue' : 'Skip for now'} />
        </>
      )}

      {step === 'voices' && context && (
        <>
          <JourneyHeading kicker="Voices I follow" title="Is there an astrologer you follow?">
            Add a forecast video for {context.year}. You can add its transcript now or later.
          </JourneyHeading>
          {demo ? (
            <JourneyPanel className="grid justify-items-start gap-4">
              <p className={J.body}>{forecasts.length ? `${SAMPLE.title}, by ${SAMPLE.astrologer}. Saved.` : 'Here you would paste a link to a forecast video. Each forecast stays credited to its astrologer.'}</p>
              {!forecasts.length && <button type="button" className={J.secondary} onClick={() => setForecasts([SAMPLE])}>Add a sample forecast</button>}
            </JourneyPanel>
          ) : (
            <VoicesStep today={context.today} year={context.year} forecasts={forecasts} onBusy={setAdding} onAdd={(f) => setForecasts((list) => [f, ...list.filter((x) => x.id !== f.id)])} />
          )}
          <JourneyNav onBack={back} onNext={forward} next={forecasts.length ? 'Continue' : 'Skip for now'} busy={adding} />
        </>
      )}

      {step === 'question' && (
        <>
          <JourneyHeading kicker="A question to follow" title="What would you like to find out about yourself?">
            Choose one small question, drawn from your chart and goals, and notice how your days go alongside the sky.
          </JourneyHeading>
          <QuestionStep ideas={offered} chosen={q} onChoose={(question) => set({ question })} />
          <JourneyNav onBack={back} onNext={forward} next={q ? 'Follow this question' : 'Skip for now'} disabled={!!q && !q.question.trim()}
            skip={q ? 'Skip for now' : undefined} onSkip={() => set({ question: null, step: 'begin' })} />
        </>
      )}

      {step === 'begin' && context && plan && (
        <>
          <JourneyHeading kicker="Begin" title="One small step for this week" />
          <JourneyPanel feature="year" className="grid gap-2">
            <p className="shell-kicker">This week&apos;s sky</p>
            <h2 className="font-serif text-2xl">{context.week.title}</h2>
            {context.week.detail && <p className={J.small}>{context.week.detail}</p>}
            <p className={J.body}>{context.week.meaning}</p>
          </JourneyPanel>
          <JourneyPanel feature="today" className="grid gap-4">
            <p className="shell-kicker">Your first step</p>
            {edited !== null ? (
              <textarea aria-label="Your first step" autoFocus className={J.field} rows={2} maxLength={200} value={edited} onChange={(e) => setEdited(e.target.value)} />
            ) : <p aria-live="polite" className="font-serif text-2xl leading-snug">{plan.action}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className={J.chip} disabled={busy} onClick={() => { setEdited(null); setVariant((v) => v + 1) }}>Try another</button>
              {edited === null && <button type="button" className={J.chip} disabled={busy} onClick={() => setEdited(plan.action)}>Edit</button>}
            </div>
            <details className={J.small}><summary className="cursor-pointer">Why this step?</summary><p className="mt-2">{plan.why}</p></details>
          </JourneyPanel>
          {(draft.areas.length > 0 || draft.word.trim() || forecasts.length > 0 || q) && (
            <dl className={`${J.tile} grid gap-3 text-sm`}>
              {draft.word.trim() && <div><dt className="text-bone-muted">Word for {context.year}</dt><dd className="font-serif text-2xl italic">{draft.word}</dd></div>}
              {draft.areas.length > 0 && <div><dt className="text-bone-muted">What matters now</dt>{draft.areas.map((a) => <dd key={a.slug}>{areaName(a.slug)}{a.goal.trim() ? `: ${a.goal}` : ''}</dd>)}</div>}
              {forecasts.length > 0 && <div><dt className="text-bone-muted">Voices</dt>{forecasts.map((f) => <dd key={f.id}>{f.title}, by {f.astrologer}</dd>)}</div>}
              {q && context.studies && <div><dt className="text-bone-muted">Private question</dt><dd>{q.question}</dd></div>}
            </dl>
          )}
          <p className={J.body}>Your {context.year} Blueprint starts building in the background as soon as you begin. You can use Kairos while it takes shape.</p>
          <JourneyError>{error}</JourneyError>
          {questionFailed && error && <button type="button" className={`${J.secondary} justify-self-start`} disabled={busy} onClick={() => { set({ question: null }); setQuestionFailed(false); setError('') }}>Leave the question for later</button>}
          <div className="flex flex-col flex-wrap gap-3 sm:flex-row">
            <button type="button" className={J.primary} disabled={busy || !plan.action} onClick={() => finish('today', true)}>{busy ? 'Saving…' : 'Add this to Today'}</button>
            <button type="button" className={J.secondary} disabled={busy || !plan.action} onClick={() => finish('blueprint', false)}>Explore my Blueprint</button>
            <button type="button" className={J.quiet} disabled={busy || !plan.action} onClick={() => finish('today', false)}>Just look at Today</button>
          </div>
          <JourneyNav onBack={back} busy={busy} />
        </>
      )}

      {!demo && !limited && step !== 'arrive' && <SavedNote where={store.where} />}
    </JourneyShell>
  )
}
