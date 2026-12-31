import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { DateFinder } from '@/components/planner/DateFinder'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { BRAND } from '@/lib/brand'
import { dateFinderEnabled } from '@/lib/timing/flag'
import { PAGE } from '@/lib/timing/copy'
import { classifyTaskTitle, isTimingIntentionId } from '@/lib/timing/intentions'
import { dateFinderContext, defaultRange, loadChoices, loadSettings } from '@/lib/timing/service'

export const metadata = { title: `Find a good time · ${BRAND.product}` }

export default async function FindATimePage({
  searchParams,
}: {
  searchParams: Promise<{ intention?: string; title?: string }>
}) {
  if (!dateFinderEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const params = await searchParams
  const title = typeof params.title === 'string' ? params.title.slice(0, 120) : ''
  const intentionParam = typeof params.intention === 'string' && isTimingIntentionId(params.intention) ? params.intention : ''
  const suggested = intentionParam || (title ? classifyTaskTitle(title) ?? '' : '')

  const ctx = await dateFinderContext()
  const denied = await requireActivePlannerAccess(userId)
  const [choices, settings] = ctx
    ? await Promise.all([loadChoices(ctx), loadSettings(ctx)])
    : [null, { personalTuning: false, available: false }]
  const range = defaultRange(ctx?.today ?? new Date().toISOString().slice(0, 10))

  return (
    <div className="jr-page mx-auto max-w-3xl space-y-6 px-4 py-8">
      <SkyHeader
        feature="today"
        kicker={PAGE.kicker}
        title={PAGE.title}
        lede={PAGE.lede}
        aside={
          <Link href="/planner" className="channel-pill transition-colors hover:text-bone">
            {PAGE.backPlanner}
          </Link>
        }
      />
      {!ctx || !choices?.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {PAGE.loadError}
        </p>
      ) : (
        <DateFinder
          today={ctx.today}
          defaultFrom={range.from}
          defaultTo={range.to}
          initialIntention={suggested}
          initialTitle={title}
          classifiedFromTitle={!intentionParam && !!suggested}
          canWrite={!denied}
          personalTuning={settings.personalTuning}
          choices={choices.data}
          hasChart={!!ctx.natalChart}
        />
      )}
    </div>
  )
}
