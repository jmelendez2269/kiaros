import Link from 'next/link'
import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { CalendarFeedPanel } from '@/components/year/CalendarFeedPanel'
import { isCalendarFeedEnabled } from '@/lib/calendar-feed/flag'
import { feedContext, loadFeedSettings } from '@/lib/calendar-feed/service'
import { clerkHasCalendarFeedPlan } from '@/lib/calendar-feed/planner-access'
import { BRAND } from '@/lib/brand'

export const metadata = { title: `Calendar feed · ${BRAND.product}` }

export default async function CalendarFeedPage() {
  if (!isCalendarFeedEnabled()) notFound()
  const { userId } = await auth()
  const c = userId ? await feedContext() : null
  const [settings, canWrite] = c && userId
    ? await Promise.all([loadFeedSettings(c), clerkHasCalendarFeedPlan(userId)])
    : [null, false]

  return (
    <div className="space-y-6 pb-28">
      <SkyHeader
        feature="year"
        kicker="Calendar"
        title="Subscribe to your sky"
        lede={`${BRAND.product} can keep a private calendar of calculated dates: personal transits, new and full moons, eclipses and stations, and rest weeks from your Blueprint. Interpretation stays with you.`}
        aside={<Link href="/year" className="channel-pill transition-colors hover:text-bone">Back to the year</Link>}
      />
      {!c || !settings?.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          Your calendar feed could not load. Please refresh the page.
        </p>
      ) : (
        <CalendarFeedPanel settings={settings.data} canWrite={canWrite} timeZone={c.timeZone} />
      )}
    </div>
  )
}
