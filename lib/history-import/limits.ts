/** Shared limits for the browser and the server. No server-only imports. */

export const TURNING_POINTS_MAX = 5
export const INBOX_BATCH_MAX = 25
export const INBOX_PENDING_MAX = 200
export const TITLE_MAX = 180
export const BODY_MAX = 12_000
export const TRANSCRIPT_MAX = 60_000
export const FILE_MAX_BYTES = 12_000_000
export const CONVERSATIONS_JSON_MAX_BYTES = 80_000_000
export const CONVERSATIONS_ZIP_MAX_BYTES = 200_000_000
export const CONVERSATION_LIST_MAX = 2_000
export const CONVERSATION_UPLOAD_MAX = 12
export const BULK_REVIEW_MAX = 10
export const ICS_EVENTS_SCAN_MAX = 80
export const PHOTO_MAX_BYTES = 4_000_000
export const PHOTO_MAX_EDGE = 1600
export const PHOTO_MONTHLY_MAX = 12
export const LIFE_STORY_MAX = 80
export const EXPORT_PAGE_SIZE = 200

export const HISTORY_SOURCES = [
  'turning_point',
  'journal_file',
  'calendar',
  'chatgpt',
  'claude',
  'photo',
  'kairos_export',
  'connector',
] as const

export type HistorySource = (typeof HISTORY_SOURCES)[number]

export const AUTHOR_KINDS = ['self', 'ai', 'other'] as const
export type AuthorKind = (typeof AUTHOR_KINDS)[number]

export const INBOX_STATUSES = ['pending', 'keeping', 'imported', 'discarded'] as const
export type InboxStatus = (typeof INBOX_STATUSES)[number]

export const DESTINATIONS = ['journal', 'moment'] as const
export type Destination = (typeof DESTINATIONS)[number]

export const MOMENT_KINDS = ['Observation', 'Milestone', 'Transit', 'Chapter', 'Question'] as const
export type MomentKind = (typeof MOMENT_KINDS)[number]
