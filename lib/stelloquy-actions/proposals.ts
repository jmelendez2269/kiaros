import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadBlueprintForYear, loadCurrentBlueprint } from '@/lib/blueprint/load'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { ACTION_COPY } from './copy'
import { loadStelloquyConsent } from './consent'
import {
  plannerProposalInputSchema,
  yearReworkStoredSchema,
  type PlannerChange,
} from './schemas'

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

export interface SetAsideRow {
  id: string
  user_id: string
  proposal_id: string | null
  plan_item_id: string
  snapshot: Record<string, unknown>
  created_at: string
  restored_at: string | null
}

const PROPOSAL_COLUMNS = 'id, user_id, kind, status, payload, result, created_at, decided_at'

function asProposal(value: unknown): ProposalRow {
  return value as ProposalRow
}

export async function insertProposal(
  userId: string,
  opts: { kind: ProposalKind; payload: Record<string, unknown> },
): Promise<ProposalRow> {
  const admin = createAdminSupabase()
  const { data, error } = await admin.rpc('stelloquy_insert_proposal', {
    p_user_id: userId,
    p_kind: opts.kind,
    p_payload: opts.payload,
  })
  if (error || !data) throw new Error(error?.message ?? 'Could not save the proposal')
  const row = asProposal(data)
  if (row.user_id !== userId) throw new Error('Could not save the proposal')
  return row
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

async function ownedPlanItem(db: SupabaseClient, userId: string, itemId: string) {
  const { data } = await db
    .from('plan_items')
    .select('id, user_id, item_date, title, start_minute, duration_minutes, completed_at, source')
    .eq('id', itemId)
    .eq('user_id', userId)
    .maybeSingle()
  return data
}

export async function enrichPlannerChanges(
  db: SupabaseClient,
  userId: string,
  changes: PlannerChange[],
  plansShared: boolean,
): Promise<Array<PlannerChange & { title?: string; currentDate?: string }>> {
  const enriched = []
  for (const change of changes) {
    if (change.action === 'add') {
      enriched.push(change)
      continue
    }
    if (!plansShared) throw new Error(ACTION_COPY.plansPrivate)
    const item = await ownedPlanItem(db, userId, change.itemId)
    if (!item) throw new Error(ACTION_COPY.ownership)
    enriched.push({
      ...change,
      title: item.title,
      currentDate: item.item_date,
    })
  }
  return enriched
}

async function recheckPlanner(
  db: SupabaseClient,
  userId: string,
  payload: Record<string, unknown>,
) {
  const parsed = plannerProposalInputSchema.safeParse({
    summary: payload.summary,
    changes: payload.changes,
  })
  if (!parsed.success) throw new Error('That planner proposal is not valid.')
  const consent = await loadStelloquyConsent(db)
  await enrichPlannerChanges(db, userId, parsed.data.changes, consent.plans)
}

async function recheckRework(userId: string, payload: Record<string, unknown>, today: string) {
  const parsed = yearReworkStoredSchema.safeParse(payload)
  if (!parsed.success) throw new Error('That week change is incomplete.')
  const loaded = await loadBlueprintForYear(userId, parsed.data.planYear, false)
  if (!loaded) throw new Error('No ready Blueprint is available to rework.')
  const allowed = new Set(
    loaded.blueprint.weeks.filter((week) => week.endDate >= today).map((week) => week.weekNumber),
  )
  if (parsed.data.weeks.some((week) => !allowed.has(week.weekNumber))) {
    throw new Error('Only weeks you can read, and that have not ended, can change.')
  }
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

  if (opts.decision === 'approve') {
    if (existing.kind === 'planner') await recheckPlanner(opts.db, opts.userId, existing.payload)
    else await recheckRework(opts.userId, existing.payload, opts.today)
  }

  const admin = createAdminSupabase()
  const { data, error } = await admin.rpc('stelloquy_decide_proposal', {
    p_user_id: opts.userId,
    p_id: opts.proposalId,
    p_decision: opts.decision,
    p_today: opts.today,
  })
  if (error || !data) throw new Error(error?.message ?? 'The proposal could not be updated.')
  const row = asProposal(data)
  if (row.user_id !== opts.userId) throw new Error(ACTION_COPY.proposalMissing)
  return row
}

export async function restoreBlueprintVersion(
  userId: string,
  planYear: number,
  version: number,
): Promise<Record<string, unknown>> {
  const loaded = await loadBlueprintForYear(userId, planYear, false)
  if (!loaded) throw new Error('That Blueprint year is not available to restore.')
  const admin = createAdminSupabase()
  const { data, error } = await admin.rpc('stelloquy_restore_blueprint', {
    p_user_id: userId,
    p_plan_year: planYear,
    p_version: version,
  })
  if (error || !data) throw new Error(error?.message ?? 'That version could not be restored.')
  return data as Record<string, unknown>
}

export async function listSetAside(db: SupabaseClient, userId: string): Promise<SetAsideRow[]> {
  const { data, error } = await db
    .from('stelloquy_set_aside_items')
    .select('id, user_id, proposal_id, plan_item_id, snapshot, created_at, restored_at')
    .eq('user_id', userId)
    .is('restored_at', null)
    .order('created_at', { ascending: false })
    .limit(40)
  if (error) throw new Error(error.message)
  return (data ?? []) as SetAsideRow[]
}

export async function restoreSetAside(userId: string, id: string): Promise<SetAsideRow> {
  const admin = createAdminSupabase()
  const { data, error } = await admin.rpc('stelloquy_restore_set_aside', {
    p_user_id: userId,
    p_id: id,
  })
  if (error || !data) throw new Error(error?.message ?? 'That item could not be put back.')
  const row = data as SetAsideRow
  if (row.user_id !== userId) throw new Error('That item could not be put back.')
  return row
}

export async function currentBlueprintWeeks(userId: string): Promise<{
  planYear: number
  version: number
  weeks: Array<{
    weekNumber: number
    startDate: string
    endDate: string
    theme: string
    intentions: string[]
    energyType: string
    cosmicContext: string
  }>
} | null> {
  const loaded = await loadCurrentBlueprint(userId)
  if (!loaded) return null
  const { createAdminSupabase } = await import('@/lib/supabase/admin')
  const admin = createAdminSupabase()
  const { data } = await admin
    .from('blueprints')
    .select('version')
    .eq('id', loaded.blueprintId)
    .eq('user_id', userId)
    .maybeSingle()
  return {
    planYear: loaded.planYear,
    version: data?.version ?? 1,
    weeks: loaded.blueprint.weeks,
  }
}

export const REWORK_MONTHLY_LIMIT = 2
