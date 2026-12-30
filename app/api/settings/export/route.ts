import { NextResponse } from 'next/server'
import { auth, currentUser } from '@clerk/nextjs/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { requireOracleAccess } from '@/lib/commerce/access'
import { loadBlueprintForYear } from '@/lib/blueprint/load'
import { JOURNAL_PHOTO_BUCKET } from '@/lib/journal/reading-photo'
import {
  EXPORT_TABLES, cleanRow, exportChunks, patternTable, readAll,
  type ExportRow, type ExportSection, type ExportTable, type ReadPage,
} from '@/lib/export/member-export'

export const maxDuration = 120

const PHOTO_LINK_SECONDS = 7 * 24 * 60 * 60
const MISSING_TABLE = new Set(['42P01', 'PGRST205'])

/** The signed-in member's own data. Open to lapsed members too. */
export async function POST() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // Several of these tables are closed to the member's own database role, so
  // this reads with the service role. Every query is scoped to `profileId`.
  const admin = createAdminSupabase()
  const { data: profile, error } = await admin.from('user_profiles').select('*').eq('clerk_user_id', userId).maybeSingle()
  if (error) {
    console.error('[export] profile lookup failed:', error.message)
    return NextResponse.json({ error: 'Your export could not be prepared.' }, { status: 500 })
  }
  if (!profile) return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
  const profileId: string = profile.id

  const [clerkUser, oracleDenied] = await Promise.all([currentUser(), requireOracleAccess(userId)])
  const isAdmin = clerkUser?.publicMetadata?.isAdmin === true

  const read: ReadPage = async (t, owner, from, to) => {
    let query = admin.from(t.table).select(t.columns ?? '*').eq('user_id', owner)
    for (const column of t.order) query = query.order(column, { ascending: true })
    const { data, error: readError } = await query.range(from, to)
    if (readError) {
      if (MISSING_TABLE.has(readError.code)) return { missing: true }
      throw new Error(`${t.table}: ${readError.message}`)
    }
    return { rows: (data ?? []) as unknown as ExportRow[] }
  }

  async function blueprints() {
    const rows = (await readAll(read, { table: 'blueprints', order: ['id'], columns: 'id, user_id, plan_year, status' }, profileId)) ?? []
    const years = [...new Set(rows.filter((r) => r.status === 'ready').map((r) => Number(r.plan_year)))].sort()
    // The same view of each year the member can open in the app.
    const loaded = await Promise.all(years.map((year) => loadBlueprintForYear(profileId, year, isAdmin)))
    return loaded.flatMap((b) => (b ? [{ plan_year: b.planYear, tradition: b.tradition, house_system: b.houseSystem, ...b.blueprint, pushRestArc: b.pushRestArc }] : []))
  }

  async function photos() {
    const rows = await readAll(read, { table: 'journal_entry_attachments', order: ['id'] }, profileId)
    if (!rows) return null
    const own = rows.filter((r) => typeof r.storage_path === 'string' && r.storage_path.startsWith(`${userId}/`) && !r.storage_path.includes('..'))
    const links = new Map<string, string>()
    for (let i = 0; i < own.length; i += 100) {
      const paths = own.slice(i, i + 100).map((r) => String(r.storage_path))
      const { data, error: signError } = await admin.storage.from(JOURNAL_PHOTO_BUCKET).createSignedUrls(paths, PHOTO_LINK_SECONDS)
      if (signError) throw new Error(`photos: ${signError.message}`)
      for (const s of data ?? []) if (s.path && s.signedUrl) links.set(s.path, s.signedUrl)
    }
    const expires = new Date(Date.now() + PHOTO_LINK_SECONDS * 1000).toISOString()
    return own.map(({ storage_path, ...rest }) => ({ ...rest, download_url: links.get(String(storage_path)) ?? null, download_expires_at: expires }))
  }

  const section = (t: ExportTable): ExportSection => ({ name: t.table, load: () => readAll(read, t, profileId) })
  const chunks = exportChunks({ exported_at: new Date().toISOString() }, [
    { name: 'profile', load: async () => cleanRow(profile) },
    ...EXPORT_TABLES.map(section),
    section(patternTable(!oracleDenied)),
    { name: 'blueprints', load: blueprints },
    { name: 'journal_photos', load: photos },
  ])

  // Streamed, so a long history is not held to the buffered response limit.
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await chunks.next()
        if (next.done) controller.close()
        else controller.enqueue(encoder.encode(next.value))
      } catch (e) {
        console.error('[export] failed:', e instanceof Error ? e.message : e)
        controller.error(e)
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="kairos-export-${new Date().toISOString().slice(0, 10)}.json"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
