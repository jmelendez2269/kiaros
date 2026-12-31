import Link from 'next/link'
import { isCalendarFeedEnabled } from '@/lib/calendar-feed/flag'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

const ACCENT = FEATURE_ACCENT.year

/** Shown on the Year page when the calendar feed flag is on. */
export function CalendarFeedYearLink() {
  if (!isCalendarFeedEnabled()) return null
  return (
    <p className="text-sm">
      <Link href="/year/subscribe" className="underline-offset-4 hover:underline" style={{ color: ACCENT.hi }}>
        Subscribe to this sky in your calendar
      </Link>
    </p>
  )
}
