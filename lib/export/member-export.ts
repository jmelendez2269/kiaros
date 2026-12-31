/**
 * Everything a member has written, planned and kept, as one JSON document.
 * Pure apart from the reader it is given, so it is unit-testable.
 */

export type ExportRow = Record<string, unknown>

export interface ExportTable {
  table: string
  /** A unique ordering, so pages never skip or repeat rows. */
  order: string[]
  columns?: string
}

const byId = (...tables: string[]): ExportTable[] => tables.map((table) => ({ table, order: ['id'] }))

/** Tables owned through `user_id`. Blueprints and photos are added by the route. */
export const EXPORT_TABLES: ExportTable[] = [
  { table: 'user_settings', order: ['user_id'] },
  { table: 'context_preferences', order: ['user_id'] },
  { table: 'reflection_preferences', order: ['user_id'] },
  { table: 'discovery_preferences', order: ['discovery_id'] },
  { table: 'journey_progress', order: ['journey'] },
  ...byId(
    'journal_entries', 'journal_entry_aspects', 'journal_entry_consent_audit',
    'daily_logs', 'tracker_metrics', 'cycle_entries',
    'goal_categories', 'area_goals', 'goal_year_choices', 'plan_items', 'month_briefs',
    'year_thresholds', 'year_threshold_items', 'year_unwrapped_answers',
    'oracle_captures', 'capture_topics', 'memory_imports', 'imported_memories',
    'quarterly_reviews', 'period_reviews', 'sky_cycle_reviews',
    'reflection_reports', 'reflection_intentions', 'reflection_goal_events',
    'personal_moments', 'personal_connections', 'personal_studies', 'study_wordings',
    'forecast_channels', 'forecasts', 'followed_forecasts', 'forecast_moments',
    'forecast_comparisons', 'forecast_reviews', 'forecast_passage_reviews',
    'curriculum_plans', 'curriculum_sessions', 'curriculum_session_content', 'curriculum_session_progress',
    'feedback',
  ),
  { table: 'journal_entry_sky', order: ['journal_entry_id'] },
  // Roadmap features. Tables that do not exist yet are listed as unavailable.
  ...byId(
    'history_inbox_items', 'history_photo_attempts',
    'ai_connector_settings', 'ai_connector_rate',
    'date_finder_settings', 'date_finder_choices',
    'stelloquy_action_proposals', 'stelloquy_set_aside_items',
    'practice_profiles', 'practice_spaces', 'practice_moments', 'practice_notes',
    'practice_recaps', 'practice_recap_items', 'practice_guides', 'practice_guide_entries',
    'practice_guide_follows', 'practice_guide_reflections', 'practice_referrals',
    'shared_year_spaces', 'shared_year_members', 'shared_year_intentions', 'shared_year_journal_notes',
  ),
  // Secret hashes stay out.
  {
    table: 'ai_connector_tokens',
    order: ['id'],
    columns: 'id, user_id, token_prefix, created_at, last_used_at, revoked_at',
  },
  {
    table: 'calendar_feeds',
    order: ['id'],
    columns: 'id, user_id, enabled, include_personal_transits, include_moons, include_eclipses_stations, include_rest_weeks, include_planner_items, include_reminders, created_at, updated_at, rotated_at',
  },
  { table: 'journal_entry_themes', order: ['entry_id'] },
  { table: 'reflection_report_versions', order: ['report_id', 'version'] },
  { table: 'reflection_feedback', order: ['report_id', 'claim_key'] },
  { table: 'study_observations', order: ['study_id', 'day'] },
  { table: 'user_pattern_opens', order: ['pattern_type', 'pattern_key'] },
  { table: 'week_previews', order: ['id'], columns: 'id, user_id, status, content, start_date, end_date' },
  {
    table: 'product_entitlements',
    order: ['id'],
    columns: 'id, user_id, product_tier, access_plan, planner_year, oracle_enabled, source, status, starts_at, ends_at, created_at',
  },
]

/** Without Stelloquy the app shows pattern names and counts only, and so does the export. */
export function patternTable(fullAccess: boolean): ExportTable {
  return fullAccess
    ? { table: 'user_pattern_insights', order: ['id'] }
    : { table: 'user_pattern_insights', order: ['id'], columns: 'id, user_id, pattern_type, pattern_key, sample_size, first_seen, last_seen' }
}

const INTERNAL = new Set(['user_id', 'clerk_user_id', 'lease_token', 'lease_until', 'next_attempt_at', 'attempts', 'inputs_hash', 'ai_synthesizing_at'])

export function cleanRow(row: ExportRow): ExportRow {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !INTERNAL.has(key)))
}

export type PageResult = { rows: ExportRow[] } | { missing: true }
export type ReadPage = (table: ExportTable, userId: string, from: number, to: number) => Promise<PageResult>

export const PAGE_SIZE = 500

/** Every row of one table for one member, or null when the table does not exist yet. */
export async function readAll(read: ReadPage, table: ExportTable, userId: string): Promise<ExportRow[] | null> {
  const all: ExportRow[] = []
  for (;;) {
    const page = await read(table, userId, all.length, all.length + PAGE_SIZE - 1)
    if ('missing' in page) return null
    // The reader may bypass row security, so ownership is checked again here.
    if (page.rows.some((row) => row.user_id !== userId)) throw new Error(`Unexpected owner in ${table.table}`)
    all.push(...page.rows.map(cleanRow))
    if (page.rows.length < PAGE_SIZE) return all
  }
}

export interface ExportSection {
  name: string
  load: () => Promise<unknown | null>
}

/** Yields the document piece by piece. A failed section throws, leaving invalid JSON. */
export async function* exportChunks(meta: ExportRow, sections: ExportSection[]): AsyncGenerator<string> {
  const head = JSON.stringify({ format: 'kairos-export', version: 1, ...meta })
  yield `${head.slice(0, -1)},"data":{`
  const unavailable: string[] = []
  let first = true
  for (const section of sections) {
    const value = await section.load()
    if (value === null) {
      unavailable.push(section.name)
      continue
    }
    yield `${first ? '' : ','}\n${JSON.stringify(section.name)}:${JSON.stringify(value)}`
    first = false
  }
  yield `\n},"unavailable":${JSON.stringify(unavailable)},"complete":true}\n`
}
