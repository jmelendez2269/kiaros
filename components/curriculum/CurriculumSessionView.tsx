'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Loader2, PenSquare, RefreshCw, Sparkles } from 'lucide-react'
import type {
  CurriculumDraftSession,
  CurriculumDraftWeek,
  CurriculumPlanRow,
  CurriculumSessionContentRow,
  CurriculumSessionExercise,
} from '@/types/curriculum'
import { Stars } from '@/components/insights/HomeParts'

interface Props {
  plan: CurriculumPlanRow
  week: CurriculumDraftWeek
  session: CurriculumDraftSession
  sessionOrder: number
  initialContent: CurriculumSessionContentRow | null
  initialCompletedAt: string | null
}

/** A mark for each kind of session, in the hero's seal. */
const TYPE_GLYPH: Record<string, string> = { lesson: '☽', practice: '✦', review: '↺', project: '◈' }

interface Neighbor {
  weekNumber: number
  sessionOrder: number
}

function findNeighbors(plan: CurriculumPlanRow, weekNumber: number, sessionOrder: number) {
  const weeks = plan.curriculum.weeks
  let prev: Neighbor | null = null
  let next: Neighbor | null = null
  let found = false
  outer: for (const w of weeks) {
    for (let i = 0; i < w.sessions.length; i++) {
      const order = i + 1
      if (found) {
        next = { weekNumber: w.weekNumber, sessionOrder: order }
        break outer
      }
      if (w.weekNumber === weekNumber && order === sessionOrder) {
        found = true
        continue
      }
      prev = { weekNumber: w.weekNumber, sessionOrder: order }
    }
  }
  return { prev, next }
}

function neighborHref(planId: string, n: Neighbor | null) {
  if (!n) return null
  return `/curriculum/${planId}/w/${n.weekNumber}/s/${n.sessionOrder}`
}

function neighborLabel(plan: CurriculumPlanRow, n: Neighbor | null): string | null {
  if (!n) return null
  const week = plan.curriculum.weeks.find((w) => w.weekNumber === n.weekNumber)
  const session = week?.sessions[n.sessionOrder - 1]
  if (!week || !session) return null
  return `W${week.weekNumber} S${n.sessionOrder} · ${session.title}`
}

function formatCompletedAt(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function buildJournalHref(plan: CurriculumPlanRow, week: CurriculumDraftWeek, session: CurriculumDraftSession) {
  const context = [
    `Curriculum: ${plan.title}`,
    `Week ${week.weekNumber} · ${week.theme}`,
    `Session: ${session.title} (${session.type}, ${session.minutes} min)`,
    session.description,
  ]
    .filter(Boolean)
    .join('\n\n')

  const params = new URLSearchParams({
    area: 'Study',
    theme: session.title,
    prompt: `What stood out from "${session.title}"?`,
    context,
  })

  return `/journal?${params.toString()}`
}

// Lightweight markdown → React. We don't need a full parser here — the
// generator produces a constrained subset (headings, lists, paragraphs,
// inline code, blockquotes). A real markdown lib would balloon the bundle
// for what is essentially a styled article.
function renderMarkdown(body: string) {
  const lines = body.split(/\r?\n/)
  const nodes: React.ReactElement[] = []
  let listBuffer: string[] = []
  let listType: 'ul' | 'ol' | null = null
  let paraBuffer: string[] = []
  let quoteBuffer: string[] = []

  const flushPara = () => {
    if (paraBuffer.length === 0) return
    nodes.push(
      <p key={`p-${nodes.length}`} className="text-[1.02rem] leading-8 text-bone/85">
        {renderInline(paraBuffer.join(' '))}
      </p>
    )
    paraBuffer = []
  }
  const flushList = () => {
    if (listBuffer.length === 0 || !listType) return
    const Tag = listType
    nodes.push(
      <Tag
        key={`l-${nodes.length}`}
        className={`space-y-2 pl-6 text-[1.02rem] leading-8 text-bone/85 marker:text-leather-300 ${ listType === 'ul' ? 'list-disc' : 'list-decimal' }`}
      >
        {listBuffer.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </Tag>
    )
    listBuffer = []
    listType = null
  }
  const flushQuote = () => {
    if (quoteBuffer.length === 0) return
    nodes.push(
      <blockquote
        key={`q-${nodes.length}`}
        className="rounded-r-xl border-l-2 border-leather-300/70 bg-leather-500/8 py-3 pl-5 pr-4 font-serif text-[1.08rem] leading-8 text-bone/90"
      >
        {renderInline(quoteBuffer.join(' '))}
      </blockquote>
    )
    quoteBuffer = []
  }
  const flushAll = () => {
    flushPara()
    flushList()
    flushQuote()
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()
    if (line.trim() === '') {
      flushAll()
      continue
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line)
    if (h) {
      flushAll()
      const level = h[1].length
      const text = h[2]
      const sizeClass =
        level === 1 ? 'text-[1.6rem]' : level === 2 ? 'text-[1.35rem]' : level === 3 ? 'text-[1.12rem]' : 'text-base'
      nodes.push(
        <div key={`h-${nodes.length}`} className={`${level <= 2 ? 'ar-lesson-h pt-4' : 'pt-2'} font-serif leading-snug text-bone ${sizeClass}`}>
          {renderInline(text)}
        </div>
      )
      continue
    }
    const ul = /^[-*]\s+(.*)$/.exec(line)
    if (ul) {
      flushPara()
      flushQuote()
      if (listType && listType !== 'ul') flushList()
      listType = 'ul'
      listBuffer.push(ul[1])
      continue
    }
    const ol = /^\d+\.\s+(.*)$/.exec(line)
    if (ol) {
      flushPara()
      flushQuote()
      if (listType && listType !== 'ol') flushList()
      listType = 'ol'
      listBuffer.push(ol[1])
      continue
    }
    const q = /^>\s?(.*)$/.exec(line)
    if (q) {
      flushPara()
      flushList()
      quoteBuffer.push(q[1])
      continue
    }
    flushList()
    flushQuote()
    paraBuffer.push(line)
  }
  flushAll()
  return nodes
}

function renderInline(text: string): React.ReactNode {
  // Order matters: code first (so its contents aren't bold-parsed), then bold, then italic.
  const tokens: Array<{ kind: 'text' | 'code' | 'bold' | 'italic'; value: string }> = [{ kind: 'text', value: text }]

  const apply = (regex: RegExp, kind: 'code' | 'bold' | 'italic') => {
    const out: typeof tokens = []
    for (const t of tokens) {
      if (t.kind !== 'text') {
        out.push(t)
        continue
      }
      let lastIndex = 0
      let m: RegExpExecArray | null
      regex.lastIndex = 0
      while ((m = regex.exec(t.value)) !== null) {
        if (m.index > lastIndex) out.push({ kind: 'text', value: t.value.slice(lastIndex, m.index) })
        out.push({ kind, value: m[1] })
        lastIndex = m.index + m[0].length
      }
      if (lastIndex < t.value.length) out.push({ kind: 'text', value: t.value.slice(lastIndex) })
    }
    tokens.splice(0, tokens.length, ...out)
  }

  apply(/`([^`]+)`/g, 'code')
  apply(/\*\*([^*]+)\*\*/g, 'bold')
  apply(/(?<!\*)\*([^*]+)\*(?!\*)/g, 'italic')

  return tokens.map((t, i) => {
    if (t.kind === 'code') return <code key={i} className="rounded-md border border-leather-400/20 bg-leather-500/10 px-1.5 py-0.5 font-mono text-[0.85em] text-leather-100 tabular-nums">{t.value}</code>
    if (t.kind === 'bold') return <strong key={i} className="font-semibold text-bone">{t.value}</strong>
    if (t.kind === 'italic') return <em key={i} className="italic">{t.value}</em>
    return <span key={i}>{t.value}</span>
  })
}

export function CurriculumSessionView({ plan, week, session, sessionOrder, initialContent, initialCompletedAt }: Props) {
  const [content, setContent] = useState<CurriculumSessionContentRow | null>(initialContent)
  const [completedAt, setCompletedAt] = useState<string | null>(initialCompletedAt)
  const [loading, setLoading] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const isComplete = Boolean(completedAt)

  const { prev, next } = useMemo(
    () => findNeighbors(plan, week.weekNumber, sessionOrder),
    [plan, week.weekNumber, sessionOrder]
  )

  const generate = useCallback(
    async (force: boolean) => {
      setError(null)
      const setBusy = force ? setRegenerating : setLoading
      setBusy(true)
      try {
        const url = `/api/curriculum/${plan.id}/sessions/${week.weekNumber}/${sessionOrder}/generate${force ? '?force=1' : ''}`
        const response = await fetch(url, { method: 'POST' })
        const payload = await response.json()
        if (!response.ok) {
          setError(payload.error || 'Unable to generate session content.')
          return
        }
        const c = payload.content
        setContent({
          id: c.id,
          curriculum_plan_id: c.curriculum_plan_id,
          week_number: c.week_number,
          session_order: c.session_order,
          body: c.body,
          exercises: Array.isArray(c.exercises) ? (c.exercises as CurriculumSessionExercise[]) : [],
          reflectionPrompt: c.reflection_prompt ?? null,
          model: c.model,
          generated_at: c.generated_at,
          updated_at: c.updated_at,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to generate session content.')
      } finally {
        setBusy(false)
      }
    },
    [plan.id, week.weekNumber, sessionOrder]
  )

  // First visit: no content yet → kick off generation automatically. The
  // alternative is a "Generate" button, but the user already chose to open
  // the page, so the click is implicit.
  useEffect(() => {
    if (!content && !loading) {
      void generate(false)
    }
  }, [content, loading, generate])

  // Warm the cache for the next session once the user completes this one.
  // The generate endpoint short-circuits if a row already exists, so this is
  // idempotent — the ref just keeps us from re-firing on render churn.
  const prefetchedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!isComplete || !next) return
    const key = `${next.weekNumber}:${next.sessionOrder}`
    if (prefetchedRef.current === key) return
    prefetchedRef.current = key
    void fetch(
      `/api/curriculum/${plan.id}/sessions/${next.weekNumber}/${next.sessionOrder}/generate`,
      { method: 'POST', keepalive: true }
    ).catch(() => {
      prefetchedRef.current = null
    })
  }, [isComplete, next, plan.id])

  async function toggleComplete() {
    if (completing) return
    const nextComplete = !isComplete
    setError(null)
    setCompleting(true)
    const previousCompletedAt = completedAt
    setCompletedAt(nextComplete ? new Date().toISOString() : null)
    try {
      const response = await fetch(
        `/api/curriculum/${plan.id}/sessions/${week.weekNumber}/${sessionOrder}/complete`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ completed: nextComplete }),
        }
      )
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}))
        throw new Error(payload.error || 'Failed to update progress')
      }
      const payload = await response.json()
      setCompletedAt(payload.progress?.completed_at ?? null)
    } catch (err) {
      setCompletedAt(previousCompletedAt)
      setError(err instanceof Error ? err.message : 'Failed to update progress')
    } finally {
      setCompleting(false)
    }
  }

  const weekPosition = `${sessionOrder} of ${week.sessions.length}`
  const TypeGlyph = TYPE_GLYPH[session.type] ?? '✦'

  return (
    <div className="space-y-7">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/curriculum/${plan.id}`}
          className="inline-flex min-w-0 items-center gap-1.5 text-[0.8125rem] font-semibold text-bone-muted hover:text-bone"
        >
          <ArrowLeft size={13} className="flex-none" />
          <span className="truncate">{plan.title}</span>
        </Link>
        <div className="flex flex-none items-center gap-1.5">
          {prev ? (
            <Link href={neighborHref(plan.id, prev)!} title={neighborLabel(plan, prev) ?? undefined}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-stone-950/60 px-3 py-1.5 text-xs text-bone-muted hover:border-leather-400/45 hover:text-bone">
              <ChevronLeft size={12} />
              Prev
            </Link>
          ) : null}
          {next ? (
            <Link href={neighborHref(plan.id, next)!} title={neighborLabel(plan, next) ?? undefined}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-stone-950/60 px-3 py-1.5 text-xs text-bone-muted hover:border-leather-400/45 hover:text-bone">
              Next
              <ChevronRight size={12} />
            </Link>
          ) : null}
        </div>
      </div>

      <header className="ar-hero shell-panel-hero relative overflow-hidden px-7 py-8 md:px-10 md:py-10">
        <Stars seed={sessionOrder * 31 + week.weekNumber * 7} count={30} />
        <div aria-hidden className="ih-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, hsl(var(--leather-400) / 0.6), transparent)' }} />
        <div className="relative flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0 max-w-3xl">
            <p className="shell-kicker mb-3">Week {week.weekNumber} · {week.theme}</p>
            <h1 className="shell-hero-title">{session.title}</h1>
            <p className="mt-4 shell-prose-lead">{session.description}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="shell-pill capitalize">{session.type}</span>
              <span className="shell-pill">{session.minutes} min</span>
              <span className="shell-pill">Session {weekPosition} this week</span>
              {isComplete && completedAt ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-leather-400/45 bg-leather-500/18 px-2.5 py-0.5 text-[0.75rem] font-semibold text-leather-100">
                  <CheckCircle2 size={11} />
                  Done · {formatCompletedAt(completedAt)}
                </span>
              ) : null}
            </div>
          </div>
          <span aria-hidden className={`ar-seal grid h-20 w-20 flex-none place-items-center rounded-full font-serif text-[2rem] text-leather-100 ${isComplete ? 'ar-seal-done' : ''}`}>
            {isComplete ? '✓' : TypeGlyph}
          </span>
        </div>

        <div className="relative mt-7 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => toggleComplete()}
            disabled={completing}
            className={`inline-flex items-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${ isComplete ? 'border-leather-400/40 bg-stone-950/60 text-bone-muted hover:text-bone' : 'ar-new border-leather-400/55 bg-leather-500/25 text-bone hover:bg-leather-500/35' }`}
          >
            {completing ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
            {isComplete ? 'Done · undo' : 'Mark done'}
          </button>
          <Link
            href={buildJournalHref(plan, week, session)}
            className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-4 py-2.5 text-sm text-bone-muted hover:border-leather-400/45 hover:text-bone"
          >
            <PenSquare size={14} />
            Open in journal
          </Link>
          <button
            type="button"
            onClick={() => generate(true)}
            disabled={loading || regenerating}
            className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-stone-950/70 px-4 py-2.5 text-sm text-bone-muted hover:border-leather-400/45 hover:text-bone disabled:cursor-not-allowed disabled:opacity-60"
          >
            {regenerating ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            Write it again
          </button>
        </div>
      </header>

      {error ? (
        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      <section className="shell-panel px-6 py-8 md:px-12 md:py-10">
        {loading && !content ? (
          <div className="flex flex-col items-center gap-4 py-14 text-bone-muted">
            <span aria-hidden className="ar-drafting grid h-14 w-14 place-items-center rounded-full">
              <Sparkles size={18} className="text-leather-200" />
            </span>
            <p className="font-serif text-[1.1rem] text-bone">Writing your lesson</p>
            <p className="text-sm">Shaped to this week of your course, and to the day it falls on.</p>
          </div>
        ) : content ? (
          <article className={`ar-lesson mx-auto max-w-[68ch] space-y-5 ${regenerating ? 'opacity-50 transition-opacity' : ''}`}>
            {renderMarkdown(content.body)}
          </article>
        ) : !error ? (
          <div className="py-8 text-center text-sm text-bone-muted">No lesson yet.</div>
        ) : null}
      </section>

      {content && content.exercises.length > 0 ? (
        <section className="ar-lookback shell-panel-soft px-6 py-7 md:px-10">
          <p className="shell-kicker mb-1">Try this</p>
          <h2 className="mb-5 font-serif text-[1.35rem] text-bone">{content.exercises.length === 1 ? 'One thing to do' : `${content.exercises.length} things to do`}</h2>
          <ol className="grid gap-3">
            {content.exercises.map((ex, i) => (
              <li key={i} className="ar-grew flex gap-4 rounded-2xl border border-leather-400/20 bg-black/15 px-5 py-4" style={{ animationDelay: `${(0.08 * i).toFixed(2)}s` }}>
                <span aria-hidden className="grid h-8 w-8 flex-none place-items-center rounded-full border border-leather-400/45 bg-leather-500/15 font-serif text-sm text-leather-100">{i + 1}</span>
                <div className="min-w-0">
                  <p className="text-[0.95rem] font-semibold leading-6 text-bone">{ex.prompt}</p>
                  {ex.detail ? <p className="mt-1.5 text-sm leading-6 text-bone-muted">{ex.detail}</p> : null}
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {content?.reflectionPrompt ? (
        <section className="ar-reflect relative overflow-hidden rounded-[1.5rem] border border-leather-400/30 px-7 py-8 md:px-10"
          style={{ background: 'radial-gradient(80% 120% at 0% 0%, hsl(var(--leather-400) / 0.16), transparent 60%), radial-gradient(70% 100% at 100% 100%, hsl(var(--leather-600) / 0.14), transparent 70%)' }}>
          <Stars seed={week.weekNumber * 13 + sessionOrder} count={14} />
          <div className="relative">
            <p className="shell-kicker mb-3">Reflect</p>
            <p className="max-w-2xl font-serif text-[1.35rem] leading-snug text-bone">{content.reflectionPrompt}</p>
            <Link
              href={`/journal?${new URLSearchParams({
                area: 'Study',
                theme: session.title,
                prompt: content.reflectionPrompt,
                context: `Week ${week.weekNumber} · ${week.theme}\nSession: ${session.title}`,
              }).toString()}`}
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-leather-400/45 bg-leather-500/20 px-4 py-2 text-sm font-semibold text-bone hover:bg-leather-500/30"
            >
              <PenSquare size={14} />
              Answer in your journal
            </Link>
          </div>
        </section>
      ) : null}

      {isComplete && next ? (
        <section className="ar-reflow rounded-2xl border border-leather-400/35 bg-leather-500/10 px-6 py-5 md:px-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
              <p className="text-[0.8rem] font-semibold text-leather-200">Next, when you are ready</p>
              <p className="mt-1 text-base font-semibold text-bone">{neighborLabel(plan, next)}</p>
            </div>
            <Link
              href={neighborHref(plan.id, next)!}
              className="inline-flex items-center gap-2 self-start rounded-full border border-leather-400/50 bg-leather-500/25 px-4 py-2 text-sm font-semibold text-bone hover:bg-leather-500/35 md:self-auto"
            >
              Open next session
              <ChevronRight size={14} />
            </Link>
          </div>
        </section>
      ) : isComplete && !next ? (
        <section className="ar-reflow rounded-2xl border border-leather-400/35 bg-leather-500/10 px-6 py-6 text-center md:px-8">
          <p className="text-[0.8rem] font-semibold text-leather-200">The last session</p>
          <p className="mt-1 font-serif text-[1.25rem] text-bone">You came to the end of {plan.title}.</p>
          <Link href={`/curriculum/${plan.id}`} className="mt-4 inline-flex items-center gap-2 rounded-full border border-leather-400/50 bg-leather-500/25 px-4 py-2 text-sm font-semibold text-bone hover:bg-leather-500/35">
            See the course look back
            <ChevronRight size={14} />
          </Link>
        </section>
      ) : null}

      {content ? (
        <p className="text-center text-[0.8rem] font-semibold text-bone-muted/70">
          Written for you · {new Date(content.generated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      ) : null}
    </div>
  )
}
