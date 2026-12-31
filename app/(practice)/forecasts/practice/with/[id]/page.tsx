import { notFound } from 'next/navigation'
import { ClientSpace } from '@/components/practice/ClientSpace'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { uuidSchema } from '@/lib/practice/schema'
import { loadClientNotes, loadClientRecaps, loadMemberSpace, practiceContext } from '@/lib/practice/service'

export const metadata = { title: 'Follow-along space' }

export default async function ClientSpacePage({ params }: { params: Promise<{ id: string }> }) {
  if (!isPracticeEnabled()) notFound()
  const { id } = await params
  if (!uuidSchema.safeParse(id).success) notFound()
  const c = await practiceContext()
  if (!c) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your account is still being set up. Please refresh in a moment.</p>
  }
  const member = await loadMemberSpace(c, id)
  if (!member.success) notFound()
  if (member.data.space.client_user_id !== c.userId) notFound()
  const [notes, recaps] = await Promise.all([loadClientNotes(c, id), loadClientRecaps(c, id)])
  if (!notes.success || !recaps.success) {
    return <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">This space could not load. Please refresh the page.</p>
  }
  return (
    <ClientSpace
      spaceId={id}
      title={member.data.space.title}
      themes={member.data.space.themes ?? []}
      status={member.data.space.status}
      practitionerName={member.data.space.practitioner_name}
      moments={member.data.moments}
      notes={notes.data}
      recaps={recaps.data}
      today={c.today}
    />
  )
}
