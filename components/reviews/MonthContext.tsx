import Link from 'next/link'
import { TopicList } from '@/components/forecasts/TopicList'
import { progressLine } from '@/lib/context/shared'
import { verdict } from '@/lib/forecasts/reviews'
import type { TimelineMonth } from '@/lib/reviews/year-timeline'

/** Forecast topics and Self-discovery progress from one month. */
export function MonthContext({ month, folded = false }: { month: TimelineMonth; folded?: boolean }) {
  const topics = (month.topics ?? []).map((t) => (t.outcome ? { ...t, when: `${t.when} · You marked: ${verdict[t.outcome]}` } : t))
  const studies = month.studies ?? []
  if (!topics.length && !studies.length) return null
  const body = (
    <div className="mt-4 grid gap-3">
      <TopicList heading="From your forecasts" topics={topics} />
      {studies.length > 0 && (
        <section aria-label="Self-discovery this month" className="grid gap-2 rounded-2xl border border-white/15 p-4 text-sm">
          <h3 className="font-semibold text-moss-200">Self-discovery</h3>
          {studies.map((s) => (
            <Link key={s.id} href={'/insights/research?study=' + s.id} className="grid gap-0.5 hover:underline">
              <span>{s.question} →</span>
              <span className="text-xs text-bone-muted">{progressLine(s)}</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  )
  if (!folded) return body
  const summary = [topics.length && `${topics.length} forecast ${topics.length === 1 ? 'topic' : 'topics'}`, studies.length && `${studies.length} Self-discovery`].filter(Boolean).join(' · ')
  return <details className="px-1"><summary className="cursor-pointer text-sm text-bone-muted">{summary}</summary>{body}</details>
}
