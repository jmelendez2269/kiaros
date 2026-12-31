import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SharedYearSpace } from '@/components/shared-year/SharedYearSpace'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { listJournalPicks, loadProfileByClerk, loadSpace } from '@/lib/shared-year/service'

export const metadata = { title: 'A shared year' }

/** For a member who joined with a chart before finishing setup, so the app layout does not send them away. */
export default async function SharedYearEarlySpacePage({
  searchParams,
}: {
  searchParams: Promise<{ space?: string }>
}) {
  if (!isSharedYearEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profile = await loadProfileByClerk(userId)
  const params = await searchParams
  if (!profile) {
    return <p role="alert" className="px-4 py-10 text-sm text-red-200">Your account is still being prepared. Refresh in a moment.</p>
  }
  if (!params.space) redirect('/shared-year')
  if (profile.onboarding_completed_at) redirect(`/year/shared?space=${params.space}`)

  const [space, journal] = await Promise.all([loadSpace(profile, params.space), listJournalPicks(profile)])
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <h1 className="font-display text-4xl text-bone">A shared year</h1>
      {!space.success ? (
        <p role="alert" className="text-sm text-red-200">{space.error}</p>
      ) : (
        <SharedYearSpace space={space.data} journal={journal} homeHref="/shared-year" />
      )}
    </div>
  )
}
