'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, CalendarClock, Check, CheckCircle2, ChevronDown, Loader2, Pause, PenSquare, Play } from 'lucide-react'
import { CourseLookBack } from './CourseLookBack'
import type {
  CurriculumPlanRow,
  CurriculumSessionProgressRow,
} from '@/types/curriculum'

export interface CurriculumScheduleSlot {
  weekNumber: number
  order: number
  date: string
  status: 'scheduled' | 'done' | 'skipped'
}

interface CurriculumDetailProps {
  initialPlan: CurriculumPlanRow
  initialProgress?: CurriculumSessionProgressRow[]
  initialSchedule?: CurriculumScheduleSlot[]
  /** The area goal this course serves. `available` is false until migration 0060 has run. */
  goalLink?: { available: boolean; goalId: string | null; goals: Array<{ id: string; title: string; area: string | null }> }
}

/** Today in the member's own time zone, as YYYY-MM-DD. */
function localToday() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function shortDay(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}

function progressKey(week: number, order: number) {
  return `${week}:${order}`
}

function statusTone(status: CurriculumPlanRow['status']) {
  if (status === 'approved') return 'border-leather-400/45 bg-leather-500/18 text-leather-100'
  if (status === 'paused') return 'border-amber-500/35 bg-amber-500/12 text-amber-200'
  if (status === 'archived') return 'border-border/60 bg-stone-950/60 text-bone-muted'
  return 'border-leather-400/35 bg-leather-500/12 text-leather-200'
}

function niceDate(date: string | null) {
  if (!date) return null
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function buildJournalHref(plan: CurriculumPlanRow) {
  const outcomes = plan.outcomes.slice(0, 3).join('; ')
  const objectives = plan.objectives.slice(0, 2).join('; ')
  const context = [
    plan.summary,
    outcomes ? `Suggested outcomes: ${outcomes}` : null,
    objectives ? `Key objectives: ${objectives}` : null,
  ]
    .filter(Boolean)
    .join('\n\n')

  const params = new URLSearchParams({
    area: 'Study',
    theme: plan.title,
    prompt: `What feels most worth noting after receiving this curriculum feedback on ${plan.topic}?`,
    context,
  })

  return `/journal?${params.toString()}`
}

export function CurriculumDetail({ initialPlan, initialProgress = [], initialSchedule = [], goalLink }: CurriculumDetailProps) {
  const router = useRouter()
  const [plan, setPlan] = useState(initialPlan)
  const [isApproving, startApproving] = useTransition()
  const [isResizing, startResizing] = useTransition()
  const [isPausing, startPausing] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [openWeek, setOpenWeek] = useState<number | null>(plan.curriculum.weeks[0]?.weekNumber ?? null)
  const [completedAt, setCompletedAt] = useState<Record<string, string | null>>(() => {
    const next: Record<string, string | null> = {}
    for (const row of initialProgress) {
      next[progressKey(row.week_number, row.session_order)] = row.completed_at
    }
    return next
  })
  const [togglingKey, setTogglingKey] = useState<string | null>(null)
  const [schedule, setSchedule] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialSchedule.map((slot) => [progressKey(slot.weekNumber, slot.order), slot.date]))
  )
  const [isReflowing, startReflowing] = useTransition()
  const [goalId, setGoalId] = useState<string | null>(goalLink?.goalId ?? null)
  const [isSavingGoal, startSavingGoal] = useTransition()
  const [reflowNote, setReflowNote] = useState<string | null>(null)
  // Set after mount, so the server and the browser render the same first frame.
  const [today, setToday] = useState('')
  useEffect(() => setToday(localToday()), [])
  const [skipped] = useState(() => new Set(initialSchedule.filter((slot) => slot.status === 'skipped').map((slot) => progressKey(slot.weekNumber, slot.order))))

  // Unfinished sessions whose day has passed. Rest is never counted against
  // anyone: this only offers to move the rest of the course along.
  const behindCount = useMemo(() => {
    if (plan.status !== 'approved' || !today) return 0
    return Object.entries(schedule).filter(([key, date]) => date < today && !completedAt[key] && !skipped.has(key)).length
  }, [schedule, completedAt, skipped, today, plan.status])

  const completedCountByWeek = useMemo(() => {
    const counts: Record<number, number> = {}
    for (const [key, value] of Object.entries(completedAt)) {
      if (!value) continue
      const week = Number(key.split(':')[0])
      counts[week] = (counts[week] ?? 0) + 1
    }
    return counts
  }, [completedAt])

  const { totalSessions, completedSessions } = useMemo(() => {
    const total = plan.curriculum.weeks.reduce((acc, w) => acc + w.sessions.length, 0)
    const done = Object.values(completedAt).filter(Boolean).length
    return { totalSessions: total, completedSessions: done }
  }, [plan.curriculum.weeks, completedAt])

  const lastScheduled = useMemo(() => Object.values(schedule).sort().at(-1) ?? null, [schedule])
  const courseEnded = plan.status !== 'draft' && totalSessions > 0 && (completedSessions >= totalSessions || (today !== '' && lastScheduled !== null && lastScheduled < today))

  const progressFraction = totalSessions === 0 ? 0 : completedSessions / totalSessions
  const progressPercent = Math.round(progressFraction * 100)

  async function toggleSessionComplete(weekNumber: number, sessionOrder: number) {
    const key = progressKey(weekNumber, sessionOrder)
    if (togglingKey) return
    const wasComplete = Boolean(completedAt[key])
    setTogglingKey(key)
    // Optimistic — flip immediately, roll back on failure.
    setCompletedAt((prev) => ({ ...prev, [key]: wasComplete ? null : new Date().toISOString() }))
    try {
      const response = await fetch(
        `/api/curriculum/${plan.id}/sessions/${weekNumber}/${sessionOrder}/complete`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ completed: !wasComplete }),
        }
      )
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || 'Failed to update progress')
      }
      const payload = await response.json()
      setCompletedAt((prev) => ({ ...prev, [key]: payload.progress?.completed_at ?? null }))
    } catch (err) {
      setCompletedAt((prev) => ({ ...prev, [key]: wasComplete ? new Date().toISOString() : null }))
      setError(err instanceof Error ? err.message : 'Failed to update progress')
    } finally {
      setTogglingKey(null)
    }
  }

  function handleResize(targetWeeks: number) {
    setError(null)
    startResizing(async () => {
      const response = await fetch(`/api/curriculum/${plan.id}/resize`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetWeeks }),
      })
      const payload = await response.json()
      if (!response.ok) {
        setError(payload.error || 'Unable to resize this curriculum right now.')
        return
      }
      const updated = payload.plan
      setPlan({
        ...updated,
        objectives: Array.isArray(updated.objectives) ? updated.objectives : [],
        outcomes: Array.isArray(updated.outcomes) ? updated.outcomes : [],
        skills: Array.isArray(updated.skills) ? updated.skills : [],
      })
      setOpenWeek(updated.curriculum?.weeks?.[0]?.weekNumber ?? null)
      router.refresh()
    })
  }

  function handleApprove() {
    setError(null)
    startApproving(async () => {
      const response = await fetch(`/api/curriculum/${plan.id}/approve`, { method: 'POST' })
      const payload = await response.json()
      if (!response.ok) {
        setError(payload.error || 'Unable to approve this curriculum right now.')
        return
      }
      setPlan({
        ...payload.plan,
        objectives: Array.isArray(payload.plan.objectives) ? payload.plan.objectives : [],
        outcomes: Array.isArray(payload.plan.outcomes) ? payload.plan.outcomes : [],
        skills: Array.isArray(payload.plan.skills) ? payload.plan.skills : [],
      })
      router.refresh()
    })
  }

  function handleGoalChange(next: string | null) {
    setError(null)
    const previous = goalId
    setGoalId(next)
    startSavingGoal(async () => {
      const response = await fetch(`/api/curriculum/${plan.id}/goal`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goalId: next }),
      })
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        setGoalId(previous)
        setError(payload.error || 'Could not save the goal for this course.')
      }
    })
  }

  function handleReflow() {
    setError(null)
    setReflowNote(null)
    startReflowing(async () => {
      const response = await fetch(`/api/curriculum/${plan.id}/reflow`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: today }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(payload.error || 'Unable to move the course along right now.')
        return
      }
      const moved = (payload.sessions ?? []) as { weekNumber: number; order: number; date: string }[]
      setSchedule((prev) => ({ ...prev, ...Object.fromEntries(moved.map((m) => [progressKey(m.weekNumber, m.order), m.date])) }))
      router.refresh()
      setReflowNote(`Moved ${payload.updated ?? 0} session${payload.updated === 1 ? '' : 's'} so the next one is today.`)
    })
  }

  function handleTogglePause() {
    setError(null)
    const paused = plan.status !== 'paused'
    startPausing(async () => {
      const response = await fetch(`/api/curriculum/${plan.id}/pause`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paused }),
      })
      const payload = await response.json()
      if (!response.ok) {
        setError(payload.error || 'Unable to update this course right now.')
        return
      }
      setPlan({
        ...payload.plan,
        objectives: Array.isArray(payload.plan.objectives) ? payload.plan.objectives : [],
        outcomes: Array.isArray(payload.plan.outcomes) ? payload.plan.outcomes : [],
        skills: Array.isArray(payload.plan.skills) ? payload.plan.skills : [],
      })
      router.refresh()
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <Link href="/curriculum" className="inline-flex items-center gap-1.5 text-[0.8125rem] text-bone-muted hover:text-bone font-semibold">
          <ArrowLeft size={13} />
          All courses
        </Link>
      </div>

      <header className="shell-panel px-6 py-6 md:px-8">
        <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className={`rounded-full border px-2.5 py-0.5 text-[0.75rem] font-semibold ${statusTone(plan.status)}`}>
                {plan.status}
              </span>
              <span className="shell-pill capitalize">{plan.intensity}</span>
              <span className="shell-pill">{plan.duration_weeks} weeks</span>
              <span className="shell-pill">{plan.weekly_hours} h/wk</span>
              {plan.start_date ? <span className="shell-pill">Starts {niceDate(plan.start_date)}</span> : null}
            </div>
            <h1 className="text-[1.85rem] font-semibold leading-tight text-bone md:text-[2.1rem]">{plan.title}</h1>
            {goalLink?.available && goalLink.goals.length ? (
              <label className="mt-3 flex flex-wrap items-center gap-2 text-[0.8125rem] font-semibold text-bone-muted">
                <span>Serves a goal</span>
                <select
                  value={goalId ?? ''}
                  disabled={isSavingGoal}
                  onChange={(e) => handleGoalChange(e.target.value || null)}
                  className="max-w-full rounded-full border border-leather-400/35 bg-stone-950/70 px-3 py-1 text-[0.8125rem] font-semibold text-bone focus:border-leather-400/70 focus:outline-none disabled:opacity-60"
                >
                  <option value="">No goal</option>
                  {goalLink.goals.map((goal) => (
                    <option key={goal.id} value={goal.id}>{goal.area ? `${goal.area}: ${goal.title}` : goal.title}</option>
                  ))}
                </select>
                {isSavingGoal ? <Loader2 size={12} className="animate-spin" /> : null}
              </label>
            ) : null}
            {plan.summary ? <p className="mt-3 max-w-3xl text-sm leading-7 text-bone-muted">{plan.summary}</p> : null}
            {totalSessions > 0 ? (
              <div className="mt-5 max-w-md">
                <div className="mb-1.5 flex items-baseline justify-between text-[0.8125rem] text-bone-muted font-semibold">
                  <span>Progress</span>
                  <span className={progressPercent === 100 ? 'text-leather-200' : 'text-bone'}>
                    {completedSessions}/{totalSessions} · {progressPercent}%
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-stone-950/70 ring-1 ring-inset ring-border/60">
                  <div
                    className={`h-full rounded-full transition-[width] duration-500 ${ progressPercent === 100 ? 'bg-leather-300' : 'bg-leather-400/70' }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-start">
            <Link
              href={buildJournalHref(plan)}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-4 py-2 text-sm text-bone-muted hover:border-leather-400/45 hover:text-bone"
            >
              <PenSquare size={14} />
              Journal
            </Link>
            {plan.status === 'draft' ? (
              <>
                <button
                  type="button"
                  disabled={isResizing || plan.duration_weeks <= 4}
                  onClick={() => handleResize(Math.max(4, plan.duration_weeks - 4))}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-4 py-2 text-sm text-bone-muted hover:border-leather-400/45 hover:text-bone disabled:cursor-not-allowed disabled:opacity-40"
                  title="Regenerate with 4 fewer weeks"
                >
                  {isResizing ? <Loader2 size={13} className="animate-spin" /> : '−4 wks'}
                </button>
                <button
                  type="button"
                  disabled={isResizing || plan.duration_weeks >= 48}
                  onClick={() => handleResize(Math.min(52, plan.duration_weeks + 4))}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-4 py-2 text-sm text-bone-muted hover:border-leather-400/45 hover:text-bone disabled:cursor-not-allowed disabled:opacity-40"
                  title="Regenerate with 4 more weeks"
                >
                  {isResizing ? <Loader2 size={13} className="animate-spin" /> : '+4 wks'}
                </button>
                <button
                  type="button"
                  disabled={isApproving}
                  onClick={handleApprove}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-leather-400/50 bg-leather-500/25 px-4 py-2 text-sm font-semibold text-bone disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isApproving ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  Approve & schedule
                </button>
              </>
            ) : null}
            {plan.status === 'approved' || plan.status === 'paused' ? (
              <button
                type="button"
                disabled={isPausing}
                onClick={handleTogglePause}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-4 py-2 text-sm text-bone-muted hover:border-leather-400/45 hover:text-bone disabled:cursor-not-allowed disabled:opacity-60"
                title={
                  plan.status === 'paused'
                    ? 'Resume — bring this course back to Today'
                    : "Pause — step away without losing your place"
                }
              >
                {isPausing ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : plan.status === 'paused' ? (
                  <Play size={14} />
                ) : (
                  <Pause size={14} />
                )}
                {plan.status === 'paused' ? 'Resume course' : 'Pause course'}
              </button>
            ) : null}
          </div>
        </div>

        {plan.status === 'paused' ? (
          <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
            Paused — this course won&apos;t appear on Today until you resume it. Your progress is right where you left it.
          </div>
        ) : null}

        {behindCount > 0 ? (
          <div className="ar-reflow mt-4 flex flex-col gap-3 rounded-2xl border border-leather-400/35 bg-leather-500/10 px-4 py-3 text-sm text-bone sm:flex-row sm:items-center sm:justify-between">
            <span>
              {behindCount === 1 ? 'One session' : `${behindCount} sessions`} sat past {behindCount === 1 ? 'its' : 'their'} day. Nothing is lost: the course can pick up from today, at the same rhythm.
            </span>
            <button
              type="button"
              disabled={isReflowing}
              onClick={handleReflow}
              className="inline-flex flex-none items-center justify-center gap-2 rounded-full border border-leather-400/50 bg-leather-500/20 px-4 py-2 text-sm font-semibold text-bone hover:bg-leather-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReflowing ? <Loader2 size={14} className="animate-spin" /> : <CalendarClock size={14} />}
              Pick up from today
            </button>
          </div>
        ) : null}

        {reflowNote ? (
          <div className="mt-4 rounded-2xl border border-leather-400/30 bg-leather-500/10 px-4 py-3 text-sm text-bone">{reflowNote}</div>
        ) : null}

        {error ? (
          <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        ) : null}
      </header>

      {courseEnded || plan.curriculum.lookBack ? (
        <CourseLookBack planId={plan.id} initial={plan.curriculum.lookBack ?? null} />
      ) : null}

      {(plan.objectives.length > 0 || plan.outcomes.length > 0 || plan.skills.length > 0) ? (
        <section className="grid gap-4 md:grid-cols-2">
          {plan.objectives.length > 0 ? (
            <div className="shell-panel-soft px-5 py-5">
              <p className="shell-kicker mb-3">Objectives</p>
              <ul className="space-y-2 text-sm leading-6 text-bone-muted">
                {plan.objectives.map((objective) => (
                  <li key={objective} className="flex gap-2">
                    <span className="text-bone">·</span>
                    <span>{objective}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {plan.outcomes.length > 0 ? (
            <div className="shell-panel-soft px-5 py-5">
              <p className="shell-kicker mb-3">Outcomes</p>
              <ul className="space-y-2 text-sm leading-6 text-bone-muted">
                {plan.outcomes.map((outcome) => (
                  <li key={outcome} className="flex gap-2">
                    <span className="text-bone">·</span>
                    <span>{outcome}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {plan.skills.length > 0 ? (
            <div className="shell-panel-soft px-5 py-5 md:col-span-2">
              <p className="shell-kicker mb-3">Skills</p>
              <div className="flex flex-wrap gap-1.5">
                {plan.skills.map((skill) => (
                  <span key={skill} className="shell-pill">{skill}</span>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <p className="shell-kicker">Week-by-week</p>
          <p className="text-xs text-bone-muted">{plan.curriculum.weeks.length} weeks</p>
        </div>
        <ul className="space-y-2">
          {plan.curriculum.weeks.map((week) => {
            const isOpen = openWeek === week.weekNumber
            const completedInWeek = completedCountByWeek[week.weekNumber] ?? 0
            const allDone = completedInWeek === week.sessions.length && week.sessions.length > 0
            return (
              <li key={week.weekNumber} className="overflow-hidden rounded-2xl border border-border/70 bg-stone-950/60">
                <button
                  type="button"
                  onClick={() => setOpenWeek(isOpen ? null : week.weekNumber)}
                  className="flex w-full items-center gap-4 px-5 py-3.5 text-left transition-colors hover:bg-stone-950/80"
                >
                  <span className="w-8 flex-shrink-0 text-[0.8125rem] font-semibold text-bone-muted">
                    W{week.weekNumber}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-bone">{week.theme}</span>
                  <span
                    className={`hidden text-xs sm:inline ${ allDone ? 'text-leather-200' : 'text-bone-muted' }`}
                  >
                    {completedInWeek}/{week.sessions.length} done
                  </span>
                  <ChevronDown
                    size={15}
                    className={`flex-shrink-0 text-bone-muted transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {isOpen ? (
                  <div className="space-y-3 border-t border-border/60 px-5 py-4">
                    <p className="text-sm leading-6 text-bone-muted">{week.goal}</p>
                    <div className="rounded-xl border border-border/60 bg-black/15 px-4 py-3 text-sm leading-6 text-bone-muted">
                      <span className="font-semibold text-bone">Deliverable: </span>
                      {week.deliverable}
                    </div>

                    <div className="space-y-2">
                      {week.sessions.map((session, index) => {
                        const sessionOrder = index + 1
                        const key = progressKey(week.weekNumber, sessionOrder)
                        const isComplete = Boolean(completedAt[key])
                        const isToggling = togglingKey === key
                        return (
                          <div
                            key={`${week.weekNumber}-${index}`}
                            className={`group flex items-start gap-3 rounded-xl border bg-black/10 px-4 py-3 transition-colors ${ isComplete ? 'border-leather-400/35 bg-leather-500/8' : 'border-border/60 hover:border-leather-400/45 hover:bg-black/25' }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault()
                                void toggleSessionComplete(week.weekNumber, sessionOrder)
                              }}
                              disabled={isToggling}
                              aria-label={isComplete ? 'Mark not done' : 'Mark done'}
                              aria-pressed={isComplete}
                              className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border transition-colors ${ isComplete ? 'border-leather-400/60 bg-leather-500/30 text-leather-100' : 'border-border/70 bg-stone-950/60 text-transparent hover:border-leather-400/60' } disabled:cursor-not-allowed disabled:opacity-50`}
                            >
                              {isToggling ? <Loader2 size={11} className="animate-spin text-bone-muted" /> : <Check size={12} />}
                            </button>
                            <Link
                              href={`/curriculum/${plan.id}/w/${week.weekNumber}/s/${sessionOrder}`}
                              className="block min-w-0 flex-1"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p
                                  className={`text-sm font-semibold ${ isComplete ? 'text-bone-muted line-through decoration-bone-muted/40' : 'text-bone' }`}
                                >
                                  {session.title}
                                </p>
                                <div className="flex items-center gap-2 text-[0.75rem] text-bone-muted font-semibold">
                                  {schedule[key] ? (
                                    <>
                                      <span className={!isComplete && schedule[key] === today ? 'text-leather-200' : undefined}>
                                        {schedule[key] === today ? 'Today' : shortDay(schedule[key])}
                                      </span>
                                      <span>·</span>
                                    </>
                                  ) : null}
                                  <span>{session.type}</span>
                                  <span>·</span>
                                  <span>{session.minutes} min</span>
                                </div>
                              </div>
                              <p className="mt-1.5 text-sm leading-6 text-bone-muted">{session.description}</p>
                            </Link>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
