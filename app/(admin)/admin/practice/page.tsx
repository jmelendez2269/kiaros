import { createAdminSupabase } from '@/lib/supabase/admin'
import { isPracticeEnabled } from '@/lib/practice/flag'
import { OptOutActions, PracticeDecision } from '@/components/admin/PracticeReview'

export default async function PracticeAdminPage() {
  if (!isPracticeEnabled()) {
    return (
      <div className="space-y-3">
        <h1 className="font-serif text-[1.9rem] font-normal leading-tight text-foreground">Practice requests</h1>
        <p className="text-sm text-muted-foreground">Practice tools are off, so there is nothing to review yet.</p>
      </div>
    )
  }

  const supabase = createAdminSupabase()
  const [applications, optOuts, guides] = await Promise.all([
    supabase.from('practice_profiles').select('id, user_id, display_name, approved_name, pending_name, bio, website_url, status, created_at').order('created_at', { ascending: false }).limit(100),
    supabase.from('practice_opt_outs').select('id, astrologer_name, work_url, note, status, created_at').order('created_at', { ascending: false }).limit(100),
    supabase.from('practice_guides').select('id, user_id, title, taken_down_at').order('created_at', { ascending: false }).limit(200),
  ])
  const pendingApplications = (applications.data ?? []).filter((row) => row.status === 'pending' || row.pending_name).length
  const pendingOptOuts = (optOuts.data ?? []).filter((row) => row.status === 'pending').length
  const practices = (applications.data ?? []).map((row) => ({ id: row.id, name: row.approved_name || row.display_name, user_id: row.user_id }))

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-serif text-[1.9rem] font-normal leading-tight text-foreground">Practice requests</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {pendingApplications + pendingOptOuts === 1 ? '1 request is waiting.' : `${pendingApplications + pendingOptOuts} requests are waiting.`}
          {' '}New applications and opt-outs also go to the same inbox the feedback form uses, when mail is configured.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-serif text-xl text-foreground">Applications</h2>
        {applications.error ? <p role="alert" className="text-sm text-red-300">Applications could not load. The practice migration may still be waiting.</p> : null}
        <ul className="grid gap-3">
          {(applications.data ?? []).map((row) => (
            <li key={row.id} className="rounded-xl border border-border px-4 py-3">
              <p className="text-sm text-foreground">{row.pending_name || row.display_name}</p>
              {row.approved_name ? <p className="text-sm text-muted-foreground">Public name: {row.approved_name}</p> : null}
              {row.website_url ? <a className="text-sm underline" href={row.website_url}>{row.website_url}</a> : null}
              {row.bio ? <p className="mt-2 text-sm text-muted-foreground">{row.bio}</p> : null}
              <p className="mt-2 text-xs text-muted-foreground">{row.status}{row.pending_name ? ' · name change waiting' : ''} · {new Date(row.created_at).toLocaleString()}</p>
              <PracticeDecision id={row.id} />
            </li>
          ))}
        </ul>
        {!applications.error && !(applications.data ?? []).length ? <p className="text-sm text-muted-foreground">No applications yet.</p> : null}
      </section>

      <section className="space-y-3">
        <h2 className="font-serif text-xl text-foreground">Opt-out requests</h2>
        <p className="text-sm text-muted-foreground">These requests stay with the owner. The practitioner is not told who sent one.</p>
        {optOuts.error ? <p role="alert" className="text-sm text-red-300">Requests could not load. The practice migration may still be waiting.</p> : null}
        <ul className="grid gap-3">
          {(optOuts.data ?? []).map((row) => {
            const matched = practices.filter((practice) => practice.name.toLowerCase() === row.astrologer_name.trim().toLowerCase())
            const matchedGuides = (guides.data ?? [])
              .filter((guide) => !guide.taken_down_at && matched.some((practice) => practice.user_id === guide.user_id))
              .map((guide) => ({ id: guide.id, title: guide.title }))
            return (
              <li key={row.id} className="rounded-xl border border-border px-4 py-3">
                <p className="text-sm text-foreground">{row.astrologer_name}</p>
                {row.work_url ? <a className="text-sm underline" href={row.work_url}>{row.work_url}</a> : null}
                {row.note ? <p className="mt-2 text-sm text-muted-foreground">{row.note}</p> : null}
                <p className="mt-2 text-xs text-muted-foreground">{row.status} · {new Date(row.created_at).toLocaleString()}</p>
                {row.status === 'pending' ? <OptOutActions optOutId={row.id} guides={matchedGuides} practices={matched.map(({ id, name }) => ({ id, name }))} /> : null}
              </li>
            )
          })}
        </ul>
        {!optOuts.error && !(optOuts.data ?? []).length ? <p className="text-sm text-muted-foreground">No requests yet.</p> : null}
      </section>
    </div>
  )
}
