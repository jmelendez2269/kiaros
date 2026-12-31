import type { AuthorKind, Destination, HistorySource, InboxStatus, MomentKind } from './limits'

export type InboxItem = {
  id: string
  user_id: string
  title: string | null
  body: string
  original_date: string | null
  source: HistorySource
  author_kind: AuthorKind
  status: InboxStatus
  dedupe_key: string
  destination: Destination | null
  destination_id: string | null
  include_in_insights: boolean
  include_in_stelloquy: boolean
  transcript: string | null
  created_at: string
  updated_at: string
}

export type IncomingPiece = {
  title?: string | null
  body: string
  date: string | null
  source: HistorySource
  authorKind: AuthorKind
  transcript?: string | null
}

export type LifeStoryItem = {
  id: string
  date: string
  title: string
  body: string
  kind: 'journal' | 'moment'
  href: string
  moon: string
  transits: string
}

export type KeepInput = {
  id: string
  date: string
  title?: string | null
  body: string
  destination: Destination
  momentKind?: MomentKind
  includeInInsights?: boolean
  includeInStelloquy?: boolean
}
