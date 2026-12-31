import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { SkyBackdrop } from '@/components/shared/Sky'
import { BRAND } from '@/lib/brand'
import Link from 'next/link'

/**
 * Client follow-along and guide pages sit outside the main app layout.
 * That layout sends anyone without finished onboarding to /onboarding, and
 * invited clients should be able to open a space without a planner year.
 * Sign-in is still required.
 */
export default async function PracticeGuestLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-stone-950 bg-shell-glow text-bone">
      <SkyBackdrop seed={419} count={48} />
      <div className="relative mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <p className="mb-6 flex flex-wrap gap-4 text-sm text-bone-muted">
          <Link href="/" className="hover:text-bone">{BRAND.product}</Link>
          <Link href="/forecasts/practice/joined" className="hover:text-bone">Spaces you joined</Link>
        </p>
        {children}
      </div>
    </div>
  )
}
