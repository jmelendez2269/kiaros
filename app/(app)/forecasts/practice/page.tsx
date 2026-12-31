import Link from 'next/link'
import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { PracticeHome } from '@/components/practice/PracticeHome'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { BRAND } from '@/lib/brand'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { requestOrigin } from '@/lib/practice/origin'
import { countReferrals, listGuides, listSpaces, loadPracticeProfile, practiceContext } from '@/lib/practice/service'

export const metadata = { title: `For astrologers · ${BRAND.product}` }

export default async function PracticePage() {
  if (!isPracticeEnabled()) notFound()
  const { userId } = await auth()
  const c = userId ? await practiceContext() : null
  const [profile, spaces, guides, denied, origin] = c && userId
    ? await Promise.all([
        loadPracticeProfile(c),
        listSpaces(c),
        listGuides(c),
        requireActivePlannerAccess(userId),
        requestOrigin(),
      ])
    : [null, null, null, true, '']

  return (
    <div className="space-y-6 pb-24">
      <SkyHeader
        feature="year"
        kicker="Forecasts"
        title={`${BRAND.product} for astrologers`}
        lede="You keep the interpretation and the client relationship. This space holds dates, reminders and records."
        aside={<Link href="/forecasts" className="channel-pill transition-colors hover:text-bone">Back to forecasts</Link>}
      />
      {!c || !profile?.success || !spaces?.success || !guides?.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          Your practice could not load. Please refresh the page.
        </p>
      ) : (
        <PracticeHome
          profile={profile.data}
          spaces={spaces.data}
          guides={guides.data}
          referralCount={await countReferrals(c)}
          canWrite={!denied}
          origin={origin}
        />
      )}
    </div>
  )
}
