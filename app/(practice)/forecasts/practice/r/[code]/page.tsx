import { notFound } from 'next/navigation'
import { ReferralVisit } from '@/components/practice/ReferralVisit'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { codeSchema } from '@/lib/practice/schema'
import { loadProfileByCode, practiceContext } from '@/lib/practice/service'

export const metadata = { title: 'Practice referral' }

export default async function ReferralPage({ params }: { params: Promise<{ code: string }> }) {
  if (!isPracticeEnabled()) notFound()
  const { code } = await params
  if (!codeSchema.safeParse(code).success) notFound()
  const c = await practiceContext()
  if (!c) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your account is still being set up. Please refresh in a moment.</p>
  }
  const loaded = await loadProfileByCode(c, code)
  if (!loaded.success) notFound()
  return (
    <ReferralVisit
      code={code}
      name={loaded.data.display_name}
      bio={loaded.data.bio}
      websiteUrl={loaded.data.website_url}
    />
  )
}
