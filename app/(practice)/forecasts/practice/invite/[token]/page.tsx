import { notFound } from 'next/navigation'
import { InviteAccept } from '@/components/practice/InviteAccept'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { tokenSchema } from '@/lib/practice/schema'
import { practiceContext, previewInvite } from '@/lib/practice/service'

export const metadata = { title: 'Join a follow-along space' }

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  if (!isPracticeEnabled()) notFound()
  const { token } = await params
  if (!tokenSchema.safeParse(token).success) notFound()
  const c = await practiceContext()
  if (!c) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your account is still being set up. Please refresh in a moment.</p>
  }
  const preview = await previewInvite(c, token)
  if (!preview.success) notFound()
  const expired = new Date(preview.data.expires_at).getTime() <= Date.now()
  const blocked = preview.data.used
    ? 'This invite has already been used.'
    : expired
      ? 'This invite has expired.'
      : preview.data.ended
        ? 'This space is closed.'
        : null
  return (
    <InviteAccept
      token={token}
      title={preview.data.title}
      practitionerName={preview.data.practitioner_name}
      blocked={blocked}
    />
  )
}
