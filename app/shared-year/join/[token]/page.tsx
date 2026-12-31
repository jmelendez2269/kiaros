import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { JoinInvite } from '@/components/shared-year/JoinInvite'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { previewInvite, loadProfileByClerk, profileHasChart } from '@/lib/shared-year/service'

export const metadata = { title: 'A shared year invite' }

export default async function SharedYearJoinPage({ params }: { params: Promise<{ token: string }> }) {
  if (!isSharedYearEnabled()) notFound()
  const { token } = await params
  const preview = await previewInvite(token)
  if (!preview.success) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="font-display text-4xl text-bone">A shared year</h1>
        <p role="alert" className="mt-4 text-sm text-red-200">{preview.error}</p>
      </div>
    )
  }

  const { userId } = await auth()
  const profile = userId ? await loadProfileByClerk(userId) : null

  return (
    <JoinInvite
      token={token}
      relationship={preview.data.relationship}
      inviterName={preview.data.inviterName}
      open={preview.data.open}
      signedIn={Boolean(userId)}
      profileReady={!userId || Boolean(profile)}
      hasChart={profile ? profileHasChart(profile) : false}
      onboardingComplete={Boolean(profile?.onboarding_completed_at)}
    />
  )
}
