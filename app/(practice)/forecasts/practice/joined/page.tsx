import Link from 'next/link'
import { notFound } from 'next/navigation'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { listJoinedSpaces, practiceContext } from '@/lib/practice/service'

export const metadata = { title: 'Spaces you joined' }

export default async function JoinedSpacesPage() {
  if (!isPracticeEnabled()) notFound()
  const c = await practiceContext()
  if (!c) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your account is still being set up. Please refresh in a moment.</p>
  }
  const spaces = await listJoinedSpaces(c)
  if (!spaces.success) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your spaces could not load. Please refresh the page.</p>
  }
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl text-bone">Spaces you joined</h1>
      <p className="text-sm leading-6 text-bone-muted">Follow-along spaces open from an invite. Closed spaces stay here so you can read your notes.</p>
      {spaces.data.length === 0 ? <p className="text-sm text-bone-muted">You have not joined a space yet.</p> : null}
      <ul className="grid gap-2">
        {spaces.data.map((space) => (
          <li key={space.id}>
            <Link href={`/forecasts/practice/with/${space.id}`} className="flex min-h-11 items-center justify-between rounded-xl border border-border/70 px-4 py-3 text-sm text-bone hover:border-leather-400/50">
              <span>{space.title}</span>
              <span className="text-bone-muted">{space.status === 'ended' ? 'Closed' : 'Open'}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
