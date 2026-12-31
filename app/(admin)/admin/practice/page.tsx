import { createAdminSupabase } from '@/lib/supabase/admin'
import { isPracticeEnabled } from '@/lib/practice/flag'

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
  const { data: rows, error } = await supabase
    .from('practice_opt_outs')
    .select('id, astrologer_name, work_url, note, status, created_at, user_id')
    .order('created_at', { ascending: false })
    .limit(100)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-[1.9rem] font-normal leading-tight text-foreground">Practice requests</h1>
        <p className="mt-1 text-sm text-muted-foreground">Astrologers asking for a name or work to be left out of Kairos.</p>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-red-300">Requests could not load. The practice migration may still be waiting.</p>
      ) : null}
      <ul className="grid gap-3">
        {(rows ?? []).map((row) => (
          <li key={row.id} className="rounded-xl border border-border px-4 py-3">
            <p className="text-sm text-foreground">{row.astrologer_name}</p>
            {row.work_url ? <a className="text-sm underline" href={row.work_url}>{row.work_url}</a> : null}
            {row.note ? <p className="mt-2 text-sm text-muted-foreground">{row.note}</p> : null}
            <p className="mt-2 text-xs text-muted-foreground">{row.status} · {new Date(row.created_at).toLocaleString()}</p>
          </li>
        ))}
      </ul>
      {!error && !(rows ?? []).length ? <p className="text-sm text-muted-foreground">No requests yet.</p> : null}
    </div>
  )
}
