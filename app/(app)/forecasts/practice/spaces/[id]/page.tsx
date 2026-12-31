import Link from 'next/link'
import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { SpaceStudio } from '@/components/practice/SpaceStudio'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { requestOrigin } from '@/lib/practice/origin'
import { uuidSchema } from '@/lib/practice/schema'
import { loadOwnedSpace, practiceContext } from '@/lib/practice/service'

export const metadata = { title: 'Follow-along space' }

export default async function PracticeSpacePage({ params }: { params: Promise<{ id: string }> }) {
  if (!isPracticeEnabled()) notFound()
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) notFound()
  const { userId } = await auth()
  if (!userId) notFound()
  const c = await practiceContext()
  if (!c) notFound()
  const [loaded, denied, origin] = await Promise.all([
    loadOwnedSpace(c, id),
    requireActivePlannerAccess(userId),
    requestOrigin(),
  ])
  if (!loaded.success) {
    if (loaded.error === 'That space is no longer here.') notFound()
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{loaded.error}</p>
  }

  return (
    <div className="space-y-6 pb-24">
      <SkyHeader
        feature="year"
        kicker="Practice"
        title={loaded.data.space.title}
        lede="Dates and themes in your words. Recaps appear here only after your client sends them."
        aside={<Link href="/forecasts/practice" className="channel-pill transition-colors hover:text-bone">Back to practice</Link>}
      />
      <SpaceStudio
        space={loaded.data.space}
        moments={loaded.data.moments}
        invites={loaded.data.invites}
        recaps={loaded.data.recaps}
        origin={origin}
        canWrite={!denied}
      />
    </div>
  )
}
