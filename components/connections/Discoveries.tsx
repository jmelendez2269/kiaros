'use client'
import { useState, useTransition } from 'react'
import { Moon, Activity, GitFork, Video, Compass, Pin, Clock3, ChevronDown, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { arrange, type Finding, type Preference } from '@/lib/connections/discoveries'
import { setDiscoveryPreference } from '@/app/(app)/insights/connections/preferences'

const action =
  'inline-flex items-center gap-2 rounded-full px-3 py-2.5 text-sm text-bone-muted hover:bg-white/5 hover:text-bone disabled:opacity-50'
const link = 'inline-flex items-center min-h-11 text-sm text-moss-200 font-medium hover:text-white'
export function Discoveries({
  findings,
  prefs,
  today,
  partial,
  forecast = false,
}: {
  findings: Finding[]
  prefs: Preference[]
  today: string
  partial: boolean
  forecast?: boolean
}) {
  const [away, showAway] = useState(false)
  const [expanded, expand] = useState(false)
  const [message, say] = useState('')
  const [pending, start] = useTransition()
  const groups = arrange(findings, prefs, today)
  const paused = away && groups.away.length > 0
  const list = paused ? groups.away : groups.visible
  function change(current: Finding, choice: Preference['choice'] | 'clear') {
    start(async () => {
      try {
        if (await setDiscoveryPreference(current.id, choice)) {
          showAway(false)
          say(
            {
              pin: 'Pinned to the front.',
              clear: 'Preference removed.',
              later: 'Set aside for seven days.',
              hide: 'Hidden until you restore it.',
            }[choice],
          )
          expand(false)
          return
        }
      } catch {}
      say('Could not save that choice. Try again.')
    })
  }
  return (
    <section
      aria-label={forecast ? 'Forecast connections' : 'Discoveries'}
      className="min-w-0 overflow-hidden rounded-3xl border border-moss-400/25 bg-gradient-to-br from-moss-900/30 to-stone-950 p-5 sm:p-7"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="inline-flex items-center gap-2 font-display text-2xl">
          <Compass size={21} className="text-moss-200" />
          {forecast ? 'Forecasts you connected' : 'Discoveries'}
        </h2>
        <Link href={forecast ? '/forecasts' : '/insights/connections'} className={link}>
          {forecast ? 'Your forecast library' : 'Explore connections'} →
        </Link>
      </header>
      {partial && (
        <p className="text-sm text-bone-muted">Some sources are unavailable. This view may be incomplete.</p>
      )}
      {list.length ? (
        <div className={forecast ? '' : 'grid gap-3 md:grid-cols-3'}>
          {list.slice(0, expanded ? list.length : forecast ? 1 : 3).map((current) => {
            const pref = prefs.find((p) => p.discovery_id === current.id),
              pinned = pref?.choice === 'pin'
            const c = current.comparison
            const Icon = forecast ? Video : c ? Activity : current.category === 'Today’s sky' ? Moon : GitFork
            return (
              <article
                key={current.id}
                className="mt-2 flex min-w-0 flex-col gap-3 rounded-2xl border border-white/10 bg-white/[.035] p-4 [overflow-wrap:anywhere]"
              >
                <div className="flex items-center gap-2 text-xs text-moss-200">
                  <Icon size={16} />
                  {pinned ? 'Pinned · ' : ''}
                  {current.category}
                  {current.anchorDay && ' · ' + pretty(current.anchorDay)}
                </div>
                <h3 className="font-display text-xl leading-tight">{current.title}</h3>
                {c ? (
                  <div className="grid gap-2 text-xs">
                    {[
                      ['This phase', c.phase, c.days],
                      ['All days', c.overall, c.total],
                    ].map(([label, value, count], i) => (
                      <div key={label}>
                        <div className="flex justify-between pb-1">
                          <span>
                            {label} · {count} days
                          </span>
                          <strong>{Number(value).toFixed(1)}/5</strong>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10">
                          <div
                            className={
                              i ? 'h-full rounded-full bg-slate-400' : 'h-full rounded-full bg-moss-200'
                            }
                            style={{ width: Number(value) * 20 + '%' }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-bone-muted">{current.summary}</p>
                )}
                {forecast && current.compareHref && (
                  <Link href={current.compareHref} className={link}>
                    Compare forecasts covering this day →
                  </Link>
                )}
                <details className="group mt-auto border-t border-border">
                  <summary className="flex min-h-12 cursor-pointer items-center justify-between text-sm text-leather-200">
                    {forecast ? 'See sources' : c ? 'See check-ins' : 'See memories'} ·{' '}
                    {current.evidence.length}
                    <ChevronDown size={16} className="group-open:rotate-180" />
                  </summary>
                  <ol className="max-h-64 overflow-y-auto">
                    {current.evidence.slice(0, 3).map((e, n) => (
                      <li
                        key={n}
                        className="flex flex-wrap items-baseline gap-x-4 border-t border-border py-2 text-sm"
                      >
                        <time className="text-xs tabular-nums text-bone-muted">{pretty(e.day)}</time>
                        {e.href ? (
                          <Link className="min-w-0 flex-1 basis-44 text-moss-200" href={e.href}>
                            {e.label} ↗
                            {e.reason && <small className="block text-bone-muted">{e.reason}</small>}
                          </Link>
                        ) : (
                          <span>{e.label}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                  {current.evidence.length > 3 && (
                    <details>
                      <summary className="cursor-pointer py-2 text-sm">
                        Show {current.evidence.length - 3} more
                      </summary>
                      <div className="max-h-56 overflow-auto">
                        {current.evidence.slice(3).map((e, i) => (
                          <div key={i} className="py-2 text-sm">
                            {pretty(e.day)} ·{' '}
                            {e.href ? (
                              <Link className="text-moss-200" href={e.href}>
                                {e.label} ↗
                              </Link>
                            ) : (
                              e.label
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                  {c && <p className="text-xs">{current.summary}</p>}
                  <p className="py-3 text-xs leading-5 text-bone-muted">
                    {current.category === 'Check-in comparison'
                      ? 'Based on the latest 400 daily logs at most. Missing energy scores are skipped. The dates above show this phase. '
                      : ''}
                    These are observations from what you recorded. They cannot establish a cause.
                  </p>
                  <p className="mt-1 font-display text-xl">{current.question}</p>
                  <div className="flex flex-wrap items-center gap-x-4">
                    <Link className={link} href={'/journal?prompt=' + encodeURIComponent(current.question)}>
                      Write about this →
                    </Link>
                    {current.href && (
                      <Link className={link} href={current.href}>
                        See linked records →
                      </Link>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 border-t border-border pt-2">
                    {paused ? (
                      <>
                        <span className="text-sm text-bone-muted">
                          {pref?.revisit ? 'Returns ' + pref.revisit : 'Hidden'}
                        </span>
                        <button
                          disabled={pending}
                          className={action}
                          onClick={() => change(current, 'clear')}
                        >
                          Restore
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          disabled={pending}
                          className={action}
                          onClick={() => change(current, pinned ? 'clear' : 'pin')}
                        >
                          <Pin size={14} />
                          {pinned ? 'Unpin' : 'Pin'}
                        </button>
                        <button
                          disabled={pending}
                          className={action}
                          onClick={() => change(current, 'later')}
                        >
                          <Clock3 size={14} />
                          In a week
                        </button>
                        <button disabled={pending} className={action} onClick={() => change(current, 'hide')}>
                          <EyeOff size={14} />
                          Hide
                        </button>
                      </>
                    )}
                  </div>
                </details>
              </article>
            )
          })}
        </div>
      ) : (
        <p className="mt-3 max-w-xl text-sm leading-6 text-bone-muted">
          {groups.away.length
            ? 'You’ve set aside all current discoveries.'
            : 'Journal or check in over time to discover recurring themes and changes in your energy.'}
        </p>
      )}
      {list.length > (forecast ? 1 : 3) && (
        <button className={link + ' mr-5'} onClick={() => expand(!expanded)}>
          {expanded ? 'Show fewer' : 'Show all ' + list.length}
        </button>
      )}
      {groups.away.length > 0 && (
        <button
          className={link}
          onClick={() => {
            expand(false)
            showAway(!paused)
            say('')
          }}
        >
          {paused ? 'Back to discoveries' : 'Set aside · ' + groups.away.length}
        </button>
      )}
      <p role="status" className="text-xs text-bone-muted">
        {pending ? 'Saving…' : message}
      </p>
    </section>
  )
}
function pretty(day: string) {
  return new Date(day + 'T12:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })
}
