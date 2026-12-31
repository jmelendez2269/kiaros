import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { BRAND } from '@/lib/brand'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { relationshipLabel } from '@/lib/shared-year/model'
import { listHome, loadProfileByClerk } from '@/lib/shared-year/service'

export const metadata = { title: `Your shared years · ${BRAND.product}` }

const ACCENT = FEATURE_ACCENT.year

/** Spaces a member can reopen before setup is finished, or without a plan. */
export default async function SharedYearListPage() {
  if (!isSharedYearEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const profile = await loadProfileByClerk(userId)
  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="font-display text-4xl text-bone">Your shared years</h1>
        <p role="alert" className="mt-4 text-sm text-red-200">Your account is still being prepared. Refresh in a moment.</p>
      </div>
    )
  }

  const home = await listHome(profile)
  const spaceHref = (id: string) => (
    profile.onboarding_completed_at ? `/year/shared?space=${id}` : `/shared-year/space?space=${id}`
  )

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <p className="text-xs font-semibold" style={{ color: ACCENT.hi }}>{BRAND.product}</p>
      <h1 className="font-display text-4xl text-bone">Your shared years</h1>
      <p className="text-sm leading-6 text-bone-muted">Open a space you already joined. A plan is not required to return.</p>
      {!home.success ? (
        <p role="alert" className="text-sm text-red-200">{home.error}</p>
      ) : home.data.spaces.length === 0 ? (
        <p className="text-sm leading-6 text-bone-muted">No shared year is open for you right now.</p>
      ) : (
        <ul className="space-y-3">
          {home.data.spaces.map((space) => (
            <li key={space.id}>
              <Link href={spaceHref(space.id)} className="block rounded-2xl border border-border/70 px-5 py-4">
                <p className="text-xs font-semibold" style={{ color: ACCENT.hi }}>{relationshipLabel(space.relationship)} · {space.planYear}</p>
                <p className="mt-2 font-display text-xl text-bone">With {space.otherName}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
