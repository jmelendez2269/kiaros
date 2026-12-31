import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminSupabase } from '@/lib/supabase/admin'
import type { WeekBlueprint } from '@/types/blueprint'
import { ACTION_COPY } from './copy'
import { mergeFutureWeeks } from './rework'
import type { PlannerChange, WeekPatch } from './schemas'

export { mergeFutureWeeks }

export type ProposalKind = 'planner' | 'year_rework'
export type ProposalStatus = 'pending' | 'approved' | 'declined'

export interface ProposalRow {
  id: string
  user_id: string
  kind: ProposalKind
  status: ProposalStatus
  payload: Record<string, unknown>
  result: Record<string, unknown> | null
  created_at: string
  decided_at: string | null
}

const PROPOSAL_COLUMNS = 'id, user_id, kind, status, payload, result, created_at, decided_at'

export async function insertProposal(
  db: SupabaseClient,
  opts: {
    userId: string
    kind: ProposalKind
    payload: Record<string, unknown>
  },
): Promise<ProposalRow> {
  const { data, error } = await db
    .from('stelloquy_action_proposals')
    .insert({
      user_id: opts.userId,
      kind: opts.kind,
      status: 'pending',
      payload: opts.payload,
    })
    .select(PROPOSAL_COLUMNS)
    .single()
  if (error || !data) throw new Error(error?.message ?? 'Could not save the proposal')
  return data as ProposalRow
}

export async function loadProposal(
  db: SupabaseClient,
  userId: string,
  proposalId: string,
): Promise<ProposalRow | null> {
  const { data } = await db
    .from('stelloquy_action_proposals')
    .select(PROPOSAL_COLUMNS)
    .eq('id', proposalId)
    .eq('user_id', userId)
    .maybeSingle()
  return (data as ProposalRow | null) ?? null
}

async function claimPending(
  db: SupabaseClient,
  userId: string,
  proposalId: string,
  status: 'approved' | 'declined',
  result: Record<string, unknown>,
): Promise<ProposalRow | null> {
  const { data, error } = await db
    .from('stelloquy_action_proposals')
    .update({ status, result, decided_at: new Date().toISOString() })
    .eq('id', proposalId)
    .eq('user_id', userId)
    .eq('status', 'pending')
    .select(PROPOSAL_COLUMNS)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (data as ProposalRow | null) ?? null
}

async function writeProposalResult(
  db: SupabaseClient,
  userId: string,
  proposalId: string,
  result: Record<string, unknown>,
): Promise<ProposalRow> {
  const { data, error } = await db
    .from('stelloquy_action_proposals')
    .update({ result })
    .eq('id', proposalId)
    .eq('user_id', userId)
    .select(PROPOSAL_COLUMNS)
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error(ACTION_COPY.proposalMissing)
  return data as ProposalRow
}

async function reopenProposal(db: SupabaseClient, userId: string, proposalId: string): Promise<void> {
  await db
    .from('stelloquy_action_proposals')
    .update({ status: 'pending', result: null, decided_at: null })
    .eq('id', proposalId)
    .eq('user_id', userId)
    .eq('status', 'approved')
}

async function ownedPlanItem(db: SupabaseClient, userId: string, itemId: string) {
  const { data } = await db
    .from('plan_items')
    .select('id, user_id, item_date, title, start_minute, duration_minutes, completed_at, source')
    .eq('id', itemId)
    .eq('user_id', userId)
    .maybeSingle()
  return data
}

export async function applyPlannerProposal(
  db: SupabaseClient,
  userId: string,
  changes: PlannerChange[],
): Promise<Record<string, unknown>> {
  const applied: unknown[] = []
  for (const change of changes) {
    if (change.action === 'add') {
      const { data, error } = await db
        .from('plan_items')
        .insert({
          user_id: userId,
          title: change.title,
          item_date: change.itemDate,
          start_minute: change.startMinute ?? null,
          duration_minutes: change.durationMinutes ?? 30,
          source: 'ai-placed',
        })
        .select('id, title, item_date')
        .single()
      if (error || !data) throw new Error(error?.message ?? 'Could not add the planner item')
      applied.push({ action: 'add', item: data })
      continue
    }
    const item = await ownedPlanItem(db, userId, change.itemId)
    if (!item) throw new Error(ACTION_COPY.ownership)
    if (change.action === 'move') {
      const { error } = await db
        .from('plan_items')
        .update({ item_date: change.itemDate })
        .eq('id', change.itemId)
        .eq('user_id', userId)
      if (error) throw new Error(error.message)
      applied.push({ action: 'move', itemId: change.itemId, itemDate: change.itemDate })
    } else {
      const { error } = await db
        .from('plan_items')
        .delete()
        .eq('id', change.itemId)
        .eq('user_id', userId)
      if (error) throw new Error(error.message)
      applied.push({ action: 'set_aside', itemId: change.itemId, title: item.title })
    }
  }
  return { applied }
}

function asWeeks(value: unknown): WeekBlueprint[] {
  return Array.isArray(value) ? (value as WeekBlueprint[]) : []
}

export async function applyYearRework(
  userId: string,
  payload: Record<string, unknown>,
  today: string,
): Promise<Record<string, unknown>> {
  const admin = createAdminSupabase()
  const planYear = Number(payload.planYear)
  const patches = (payload.weeks ?? []) as WeekPatch[]
  const { data: current } = await admin
    .from('blueprints')
    .select('*')
    .eq('user_id', userId)
    .eq('plan_year', planYear)
    .eq('status', 'ready')
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!current) throw new Error('No ready Blueprint is available to rework.')

  const { data: latest } = await admin
    .from('blueprints')
    .select('version')
    .eq('user_id', userId)
    .eq('plan_year', planYear)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  const version = (latest?.version ?? 0) + 1
  const weeks = mergeFutureWeeks(asWeeks(current.weeks), patches, today)

  const { data: inserted, error } = await admin
    .from('blueprints')
    .insert({
      user_id: userId,
      plan_year: planYear,
      version,
      status: 'ready',
      year_theme: current.year_theme,
      year_summary: current.year_summary,
      quarters: current.quarters,
      months: current.months,
      weeks,
      push_periods: current.push_periods,
      rest_periods: current.rest_periods,
      push_rest_arc: current.push_rest_arc,
      astrological_context: current.astrological_context,
      generated_at: new Date().toISOString(),
      model_used: current.model_used,
      tradition: current.tradition,
      house_system: current.house_system,
    })
    .select('id, version')
    .single()
  if (error || !inserted) throw new Error(error?.message ?? 'Could not save the new Blueprint version')
  return {
    previousBlueprintId: current.id,
    previousVersion: current.version,
    blueprintId: inserted.id,
    version: inserted.version,
  }
}

export async function restoreBlueprintVersion(
  userId: string,
  planYear: number,
  version: number,
): Promise<Record<string, unknown>> {
  const admin = createAdminSupabase()
  const { data: source } = await admin
    .from('blueprints')
    .select('*')
    .eq('user_id', userId)
    .eq('plan_year', planYear)
    .eq('version', version)
    .eq('status', 'ready')
    .maybeSingle()
  if (!source) throw new Error('That Blueprint version could not be found.')

  const { data: latest } = await admin
    .from('blueprints')
    .select('version')
    .eq('user_id', userId)
    .eq('plan_year', planYear)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle()
  const next = (latest?.version ?? 0) + 1
  const { data: inserted, error } = await admin
    .from('blueprints')
    .insert({
      user_id: userId,
      plan_year: planYear,
      version: next,
      status: 'ready',
      year_theme: source.year_theme,
      year_summary: source.year_summary,
      quarters: source.quarters,
      months: source.months,
      weeks: source.weeks,
      push_periods: source.push_periods,
      rest_periods: source.rest_periods,
      push_rest_arc: source.push_rest_arc,
      astrological_context: source.astrological_context,
      generated_at: new Date().toISOString(),
      model_used: source.model_used,
      tradition: source.tradition,
      house_system: source.house_system,
    })
    .select('id, version')
    .single()
  if (error || !inserted) throw new Error(error?.message ?? 'Could not restore that version')
  return { blueprintId: inserted.id, version: inserted.version, restoredFrom: version }
}

export async function decideProposal(opts: {
  db: SupabaseClient
  userId: string
  proposalId: string
  decision: 'approve' | 'decline'
  today: string
}): Promise<ProposalRow> {
  const existing = await loadProposal(opts.db, opts.userId, opts.proposalId)
  if (!existing) throw new Error(ACTION_COPY.proposalMissing)
  if (existing.status !== 'pending') return existing

  if (opts.decision === 'decline') {
    const declined = await claimPending(opts.db, opts.userId, opts.proposalId, 'declined', { declined: true })
    if (declined) return declined
    const current = await loadProposal(opts.db, opts.userId, opts.proposalId)
    if (!current) throw new Error(ACTION_COPY.proposalMissing)
    return current
  }

  const claimed = await claimPending(opts.db, opts.userId, opts.proposalId, 'approved', { applying: true })
  if (!claimed) {
    const current = await loadProposal(opts.db, opts.userId, opts.proposalId)
    if (!current) throw new Error(ACTION_COPY.proposalMissing)
    return current
  }

  try {
    const result = claimed.kind === 'planner'
      ? await applyPlannerProposal(opts.db, opts.userId, (claimed.payload.changes ?? []) as PlannerChange[])
      : await applyYearRework(opts.userId, claimed.payload, opts.today)
    return writeProposalResult(opts.db, opts.userId, opts.proposalId, result)
  } catch (error) {
    await reopenProposal(opts.db, opts.userId, opts.proposalId)
    throw error
  }
}

export async function countReworksThisMonth(db: SupabaseClient, userId: string): Promise<number> {
  const start = new Date()
  const month = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}-01`
  const { count } = await db
    .from('stelloquy_action_proposals')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('kind', 'year_rework')
    .gte('created_at', `${month}T00:00:00Z`)
  return count ?? 0
}

export const REWORK_MONTHLY_LIMIT = 2
