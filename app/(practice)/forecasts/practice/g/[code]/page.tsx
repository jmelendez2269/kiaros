import { notFound } from 'next/navigation'
import { GuideFollow } from '@/components/practice/GuideFollow'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { codeSchema } from '@/lib/practice/schema'
import { loadGuideByCode, practiceContext } from '@/lib/practice/service'

export const metadata = { title: 'Companion guide' }

export default async function FollowGuidePage({ params }: { params: Promise<{ code: string }> }) {
  if (!isPracticeEnabled()) notFound()
  const { code } = await params
  if (!codeSchema.safeParse(code).success) notFound()
  const c = await practiceContext()
  if (!c) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your account is still being set up. Please refresh in a moment.</p>
  }
  const loaded = await loadGuideByCode(c, code)
  if (!loaded.success) notFound()
  return (
    <GuideFollow
      code={code}
      guide={loaded.data.guide}
      entries={loaded.data.entries}
      following={loaded.data.following}
      reflections={loaded.data.reflections}
    />
  )
}
