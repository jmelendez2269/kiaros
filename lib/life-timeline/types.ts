import type { SourceConsent } from '@/lib/context/consent'
import type { LongCycles } from './cycles'
import type { CheckInRow, DerivedNotes, PlanRow } from './patterns'
import type { ProgressedSnapshot } from './progressions'
import type { DaySky } from './sky'
import type { TransitWindow } from './transits'
import type { ZrPeriod } from './zodiacal-releasing'

export type TimelineZoom = 'months' | 'years' | 'decades'

export interface JournalMark {
  id: string
  entry_date: string
  title: string | null
  excerpt: string
  mood_tag: string | null
}

export interface MomentMark {
  id: string
  day: string
  kind: string
  title: string
}

export interface ForecastMark {
  id: string
  title: string
  astrologer: string
  start: string
  end: string
}

export interface LayerError {
  layer: string
  message: string
}

export interface TimelineOverview {
  birthDate: string
  horizon: { from: string; to: string }
  today: string
  cycles: LongCycles
  transits: TransitWindow[]
  birthTimeKnown: boolean
}

export interface TimelineDetail {
  from: string
  to: string
  date: string
  sky: DaySky
  transits: TransitWindow[]
  /** Window that received finer transit sampling. */
  transitFrom: string
  transitTo: string
  /** True when the visible span is wider than the finer transit window. */
  transitPartial: boolean
  recordsTruncated: boolean
  checkIns: CheckInRow[]
  journal: JournalMark[]
  plans: PlanRow[]
  moments: MomentMark[]
  forecasts: ForecastMark[]
  derived: DerivedNotes
  consent: SourceConsent
  releasing: { level1: ZrPeriod | null; level2: ZrPeriod | null }
  progressed: ProgressedSnapshot | null
  errors: LayerError[]
}

export type LayerKey =
  | 'transits'
  | 'plans'
  | 'checkIns'
  | 'journal'
  | 'moments'
  | 'forecasts'
  | 'releasing'
  | 'progressions'
  | 'solarReturns'
