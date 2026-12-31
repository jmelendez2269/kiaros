import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { SharedYearHome } from '@/components/shared-year/SharedYearHome'
import { SharedYearSpace } from '@/components/shared-year/SharedYearSpace'
import { BRAND } from '@/lib/brand'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { sharedYearLede } from '@/lib/shared-year/model'
import { listHome, listJournalPicks, loadProfileByClerk, loadSpace } from '@/lib/shared-year/service'

export const metadata = { title: `A shared year · ${BRAND.product}` }

export default async function SharedYearPage({
  searchParams,
}: {
  searchParams: Promise<{ space?: string }>
}) {
  if (!isSharedYearEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profile = await loadProfileByClerk(userId)
  const params = await searchParams
  const host = (await headers()).get('x-forwarded-host') ?? (await headers()).get('host') ?? 'localhost'
  const proto = (await headers()).get('x-forwarded-proto') ?? 'http'
  const origin = `${proto}://${host}`

  if (!profile) {
    return (
      <div className="space-y-6">
        <SkyHeader feature="year" kicker="Calendar" title="A shared year" lede={sharedYearLede()} />
        <p role="alert" className="text-sm text-red-200">Could not open your profile.</p>
      </div>
    )
  }

  if (params.space) {
    const [space, journal] = await Promise.all([loadSpace(profile, params.space), listJournalPicks(profile)])
    return (
      <div className="space-y-6">
        <SkyHeader feature="year" kicker="Calendar" title="A shared year" lede={sharedYearLede()} />
        {!space.success ? (
          <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{space.error}</p>
        ) : (
          <SharedYearSpace space={space.data} journal={journal} homeHref="/year/shared" />
        )}
      </div>
    )
  }

  const home = await listHome(profile)
  return (
    <div className="space-y-6">
      <SkyHeader feature="year" kicker="Calendar" title="A shared year" lede={sharedYearLede()} />
      {!home.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{home.error}</p>
      ) : (
        <SharedYearHome
          spaces={home.data.spaces}
          invites={home.data.invites}
          canInvite={home.data.canInvite}
          hasChart={home.data.hasChart}
          origin={origin}
        />
      )}
    </div>
  )
}
