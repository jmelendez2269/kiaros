import 'server-only'
import { createServerSupabase } from '@/lib/supabase/server'
import { resolvePlannerLocation } from '@/lib/planner/resolve-planner-location'
import { resolveTodayDateISO } from '@/lib/today/mock-today-date'
import { letterState, type Letter, type SkyKind } from './model'
import { openingSkies, skyToday } from './sky'

type Result<T> = { success: true; data: T } | { success: false; error: string }
const fail = (what: string, code?: string): { success: false; error: string } => {
  console.error(`[letters] ${what}`, code)
  return { success: false, error: 'Something went wrong. Please try again.' }
}
const COLUMNS = 'id, title, sealed_on, sealed_sky, opens_on, opens_under, opened_at'

export async function letterContext() {
  const db = await createServerSupabase()
  const { data: profile } = await db.from('user_profiles')
    .select('id, birth_lat, birth_lng, birth_tz, planner_lat, planner_lng, planner_tz').maybeSingle()
  if (!profile) return null
  const { timeZone } = resolvePlannerLocation(profile)
  const now = new Date()
  return { db, userId: profile.id as string, timeZone, now, today: resolveTodayDateISO({ timeZone, now }) }
}
type Context = NonNullable<Awaited<ReturnType<typeof letterContext>>>

export async function loadLetters({ db }: Context): Promise<Result<Letter[]>> {
  const [rows, bodies] = await Promise.all([
    db.from('sealed_letters').select(COLUMNS).order('opens_on').limit(500),
    db.rpc('opened_letter_bodies'),
  ])
  if (rows.error || bodies.error) return fail('load', (rows.error ?? bodies.error)?.code)
  const text = new Map(((bodies.data ?? []) as Array<{ id: string; body: string }>).map((b) => [b.id, b.body]))
  return { success: true, data: (rows.data as Omit<Letter, 'body'>[]).map((r) => ({ ...r, body: text.get(r.id) ?? null })) }
}

export async function sealLetter(c: Context, input: { title: string; body: string; kind: SkyKind; opensOn: string }): Promise<Result<null>> {
  const sky = openingSkies(c.now, c.timeZone).find((s) => s.kind === input.kind)
  if (!sky || sky.opensOn !== input.opensOn) return { success: false, error: 'The sky has moved on since you opened this page. Please check the date and seal again.' }
  const { error } = await c.db.from('sealed_letters').insert({
    user_id: c.userId, title: input.title || null, body: input.body,
    sealed_on: c.today, sealed_sky: skyToday(c.now), opens_on: sky.opensOn, opens_under: sky.label,
  })
  return error ? fail('seal', error.code) : { success: true, data: null }
}

export async function openLetter(c: Context, id: string): Promise<Result<null>> {
  const { data: row, error } = await c.db.from('sealed_letters').select('opens_on, opened_at').eq('id', id).maybeSingle()
  if (error) return fail('find', error.code)
  if (!row) return { success: false, error: 'That letter is no longer here.' }
  if (letterState(row, c.today) === 'sealed') return { success: false, error: 'This letter is still sealed.' }
  const opened = await c.db.rpc('open_sealed_letter', { p_id: id })
  return opened.error || opened.data == null ? fail('open', opened.error?.code) : { success: true, data: null }
}

export async function deleteLetter(c: Context, id: string): Promise<Result<null>> {
  const { error } = await c.db.from('sealed_letters').delete().eq('id', id)
  return error ? fail('delete', error.code) : { success: true, data: null }
}

/** How many letters are waiting to be opened. Zero on any failure. */
export async function countReadyLetters(today: string): Promise<number> {
  const db = await createServerSupabase()
  const { count, error } = await db.from('sealed_letters').select('id', { count: 'exact', head: true })
    .is('opened_at', null).lte('opens_on', today)
  return error ? 0 : count ?? 0
}
