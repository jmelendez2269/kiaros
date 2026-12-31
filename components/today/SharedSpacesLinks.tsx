import Link from 'next/link'
import { createServerSupabase } from '@/lib/supabase/server'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { isPracticeEnabled } from '@/lib/practice/flag'

/**
 * A quiet way back to shared years and follow-along spaces, for members who
 * land on Today without a plan. Queries run only while each feature is on.
 */
export async function SharedSpacesLinks({ profileId }: { profileId: string }) {
  const links: Array<{ href: string; label: string }> = []
  const db = await createServerSupabase()

  if (isSharedYearEnabled()) {
    const { count, error } = await db
      .from('shared_year_members')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', profileId)
      .is('left_at', null)
    if (!error && count) links.push({ href: '/shared-year', label: count === 1 ? 'Your shared year' : 'Your shared years' })
  }

  if (isPracticeEnabled()) {
    const { count, error } = await db
      .from('practice_spaces')
      .select('id', { count: 'exact', head: true })
      .eq('client_user_id', profileId)
    if (!error && count) links.push({ href: '/forecasts/practice/joined', label: count === 1 ? 'Your follow-along space' : 'Your follow-along spaces' })
  }

  if (!links.length) return null
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 px-1 text-sm">
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="underline underline-offset-4">
          {link.label}
        </Link>
      ))}
    </p>
  )
}
