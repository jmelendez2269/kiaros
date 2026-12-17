import { finding } from '@/lib/studies/maturity'
import Link from 'next/link'
import { createServerSupabase } from '@/lib/supabase/server'
import { conditionFor } from '@/lib/studies/sky'
import { dateSeries, summarize, label, type Study, type Observation } from '@/lib/studies/model'

export async function researchCards(today: string, limit = 3) {
  const db = await createServerSupabase()
  const { data, error } = await db
    .from('personal_studies')
    .select(
      'id,condition_type,condition_key,started,finished,direction,metric,threshold,natal_degrees,personal_moments!inner(title)',
    )
    .is('finished', null)
    .lte('started', today)
    .order('created_at', { ascending: false })
    .limit(limit)
  const cards = await Promise.all(
    (data ?? []).map(async (row) => {
      const study = { ...row, title: (row.personal_moments as unknown as { title: string }).title } as Study
      async function progress() {
        try {
          const observations: Observation[] = []
          for (;;) {
            const r = await db
              .from('study_observations')
              .select('day,outcome,matched')
              .eq('study_id', study.id)
              .lte('day', today)
              .order('day')
              .range(observations.length, observations.length + 499)
            if (r.error) return null
            observations.push(...r.data.map((o) => ({ ...o, note: '' })))
            if (r.data.length < 500) break
          }
          const dates = dateSeries(study.started, today).filter(
            conditionFor({ ...study, natal_degrees: row.natal_degrees }),
          )
          return {
            ...summarize(study, observations, today, dates),
            ...finding(study, observations, today, dates),
          }
        } catch {
          return null
        }
      }
      const result = await progress()
      return {
        type: study.condition_type,
        key: study.condition_key,
        card: (
          <Link
            href={'/insights/research?study=' + study.id + '&view=results'}
            key={study.id}
            className="grid content-start gap-2 rounded-2xl border border-white/10 p-4 hover:bg-white/5"
          >
            <h3 className="font-display text-xl">{study.title}</h3>
            {result ? (
              <>
                <span className="text-xs text-leather-200">
                  {result.days - result.missing} days logged · {result.stage}
                </span>
                <p className="text-sm">{result.headline}</p>
                {[result.inside, result.outside].map((g, i) => (
                  <div className="text-xs" key={i}>
                    <div className="flex justify-between gap-1 pb-1">
                      <span>{i ? 'Other days' : label(study)}</span>
                      <span>{g.known ? g.yes + '/' + g.known + ' yes' : 'No answers yet'}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-moss-200"
                        style={{ width: (g.rate ?? 0) * 100 + '%' }}
                      />
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <span>Progress unavailable</span>
            )}
            <span className="text-sm text-moss-200">Review observations →</span>
          </Link>
        ),
      }
    }),
  )
  return { cards, error }
}
export async function ResearchPreview({ today }: { today: string }) {
  const { cards, error } = await researchCards(today)
  return (
    <section className="shell-panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-2xl">Self-discovery</h2>
        <Link className="text-sm text-moss-200" href={cards.length ? '/insights/research?section=following' : '/insights/research'}>
          {error ? 'Open self-discovery' : cards.length ? 'Following' : 'Explore questions'} →
        </Link>
      </div>
      {!!cards.length && (
        <>
          <div className="mt-3 grid gap-3 md:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
            {cards.map((c) => c.card)}
          </div>
          <p className="mt-2 text-xs text-bone-muted">
            Bars show the share of “yes” answers. Unsure days are excluded. Early results can change.
          </p>
        </>
      )}
    </section>
  )
}
