'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { ArrowRight, Loader2, Sparkles } from 'lucide-react'
import type { CourseLookBack as CourseLookBackData } from '@/types/curriculum'

/**
 * The look back at a course that has ended: what it held, what grew, the
 * member's words when they shared them, and a next step that can seed the
 * next course or a goal. Written once, on request.
 */
export function CourseLookBack({ planId, initial }: { planId: string; initial: CourseLookBackData | null }) {
  const [lookBack, setLookBack] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [isWriting, startWriting] = useTransition()

  function write(force = false) {
    setError(null)
    startWriting(async () => {
      const response = await fetch(`/api/curriculum/${planId}/look-back`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok || !payload.lookBack) {
        setError(payload.error || 'The look back could not be written just now.')
        return
      }
      setLookBack(payload.lookBack)
    })
  }

  return (
    <section aria-labelledby="course-look-back" className="ar-lookback shell-panel relative overflow-hidden px-6 py-6 md:px-8"
      style={{ background: 'radial-gradient(70% 90% at 0% 0%, hsl(var(--leather-400) / 0.14), transparent 60%), radial-gradient(60% 80% at 100% 100%, hsl(var(--leather-600) / 0.12), transparent 70%)' }}>
      <p className="shell-kicker mb-2 text-leather-200">Course look back</p>
      {!lookBack ? (
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="course-look-back" className="font-serif text-[1.5rem] leading-tight text-bone">This course has come to its end</h2>
            <p className="mt-2 max-w-2xl text-sm leading-7 text-bone-muted">
              A short look back at what it held and what grew, with a next step if you want one. It reads only the entries for this course that you&rsquo;ve opened to Insights.
            </p>
          </div>
          <button type="button" disabled={isWriting} onClick={() => write(false)}
            className="inline-flex flex-none items-center justify-center gap-2 rounded-full border border-leather-400/50 bg-leather-500/25 px-5 py-2.5 text-sm font-semibold text-bone hover:bg-leather-500/35 disabled:cursor-not-allowed disabled:opacity-60">
            {isWriting ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
            {isWriting ? 'Writing…' : 'Write the look back'}
          </button>
        </div>
      ) : (
        <div className="grid gap-5">
          <div>
            <h2 id="course-look-back" className="font-serif text-[1.5rem] leading-tight text-bone">What this course held</h2>
            <p className="mt-1 text-[0.8125rem] font-semibold text-bone-muted">
              {lookBack.sessionsDone} of {lookBack.sessionsTotal} sessions · about {Math.max(1, Math.round(lookBack.minutesDone / 60))} {Math.round(lookBack.minutesDone / 60) === 1 ? 'hour' : 'hours'}
              {lookBack.entriesRead ? ` · ${lookBack.entriesRead} ${lookBack.entriesRead === 1 ? 'entry' : 'entries'} read` : ''}
            </p>
            <p className="mt-3 max-w-3xl text-[0.95rem] leading-7 text-bone">{lookBack.summary}</p>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-leather-400/25 bg-black/15 px-5 py-4">
              <p className="mb-2 text-[0.8125rem] font-semibold text-leather-200">What grew</p>
              <ul className="space-y-1.5 text-sm leading-6 text-bone">
                {lookBack.whatGrew.map((line, i) => (
                  <li key={line} className="ar-grew flex gap-2" style={{ animationDelay: `${(0.08 * i).toFixed(2)}s` }}>
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 flex-none rounded-full bg-leather-300" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
            {lookBack.inYourWords ? (
              <div className="rounded-2xl border border-leather-400/25 bg-black/15 px-5 py-4">
                <p className="mb-2 text-[0.8125rem] font-semibold text-leather-200">In your words</p>
                <p className="text-sm leading-7 text-bone">{lookBack.inYourWords}</p>
              </div>
            ) : null}
          </div>

          {lookBack.nextCourse || lookBack.nextGoal ? (
            <div className="grid gap-3 md:grid-cols-2">
              {lookBack.nextCourse ? (
                <Link href={`/curriculum?prompt=${encodeURIComponent(lookBack.nextCourse.prompt)}`}
                  className="group rounded-2xl border border-leather-400/35 bg-leather-500/10 px-5 py-4 transition-colors hover:border-leather-400/60 hover:bg-leather-500/16">
                  <p className="text-[0.8125rem] font-semibold text-leather-200">A next course</p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-bone">
                    {lookBack.nextCourse.title}
                    <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                  </p>
                  <p className="mt-1 text-xs leading-5 text-bone-muted">Opens the course builder with this filled in, to change as you like.</p>
                </Link>
              ) : null}
              {lookBack.nextGoal ? (
                <Link href="/areas"
                  className="group rounded-2xl border border-leather-400/35 bg-leather-500/10 px-5 py-4 transition-colors hover:border-leather-400/60 hover:bg-leather-500/16">
                  <p className="text-[0.8125rem] font-semibold text-leather-200">A goal it could become</p>
                  <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-bone">
                    {lookBack.nextGoal}
                    <ArrowRight size={14} className="flex-none transition-transform group-hover:translate-x-0.5" />
                  </p>
                  <p className="mt-1 text-xs leading-5 text-bone-muted">Set it in one of your areas.</p>
                </Link>
              ) : null}
            </div>
          ) : null}

          <div>
            <button type="button" disabled={isWriting} onClick={() => write(true)} className="text-xs font-semibold text-bone-muted hover:text-bone disabled:opacity-60">
              {isWriting ? 'Writing again…' : 'Write it again'}
            </button>
          </div>
        </div>
      )}
      {error ? <p className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{error}</p> : null}
    </section>
  )
}
