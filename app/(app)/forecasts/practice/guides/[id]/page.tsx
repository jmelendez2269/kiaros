import Link from 'next/link'
import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { GuideStudio } from '@/components/practice/GuideStudio'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { requestOrigin } from '@/lib/practice/origin'
import { uuidSchema } from '@/lib/practice/schema'
import { loadOwnedGuide, practiceContext } from '@/lib/practice/service'

export const metadata = { title: 'Companion guide' }

export default async function PracticeGuidePage({ params }: { params: Promise<{ id: string }> }) {
  if (!isPracticeEnabled()) notFound()
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) notFound()
  const { userId } = await auth()
  if (!userId) notFound()
  const c = await practiceContext()
  if (!c) notFound()
  const [loaded, denied, origin] = await Promise.all([
    loadOwnedGuide(c, id),
    requireActivePlannerAccess(userId),
    requestOrigin(),
  ])
  if (!loaded.success) {
    if (loaded.error === 'That guide is no longer here.') notFound()
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{loaded.error}</p>
  }
  return (
    <div className="space-y-6 pb-24">
      <SkyHeader
        feature="year"
        kicker="Practice"
        title={loaded.data.guide.title}
        lede="Dated entries that accompany your forecast, with credit and a link to the original."
        aside={<Link href="/forecasts/practice" className="channel-pill transition-colors hover:text-bone">Back to practice</Link>}
      />
      <GuideStudio guide={loaded.data.guide} entries={loaded.data.entries} origin={origin} canWrite={!denied} />
    </div>
  )
}
