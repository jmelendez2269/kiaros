/**
 * Pages that share one place in the sidebar and one row of tabs.
 * Pure, so the sidebar, the tabs and tests read the same map.
 */

export type SectionKey = 'patterns' | 'reviews' | 'calendar'

export interface SectionTab {
  label: string
  href: string
  active: boolean
}

export interface Section {
  key: SectionKey
  label: string
  tabs: SectionTab[]
}

export interface SectionOptions {
  hasOracleAccess: boolean
  /** The Reviews timeline is on; without it /reviews opens Reflections. */
  reviewsTimeline: boolean
}

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`)

export function sectionForPath(pathname: string, view: string | null = null): SectionKey | null {
  if (['/insights/map', '/insights/connections', '/insights/mind-map', '/journal/patterns'].some((p) => under(pathname, p))) return 'patterns'
  if (['/reviews', '/reflections', '/period-review', '/year/unwrapped', '/journal/look-back'].some((p) => under(pathname, p))) return 'reviews'
  if (pathname === '/year') return view === 'review' ? 'reviews' : 'calendar'
  if (under(pathname, '/planner')) return 'calendar'
  return null
}

/** The day or month being looked at, so switching views stays near it. */
function carried(params: URLSearchParams): { date: string | null; month: string | null } {
  const rawDate = params.get('date')
  const rawMonth = params.get('month')
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null
  const month = rawMonth && /^\d{4}-\d{2}$/.test(rawMonth) ? rawMonth : null
  return {
    date: date && (!month || date.startsWith(month)) ? date : month ? `${month}-01` : null,
    month: month ?? date?.slice(0, 7) ?? null,
  }
}

export function sectionTabs(pathname: string, params: URLSearchParams, options: SectionOptions): Section | null {
  const view = params.get('view')
  const key = sectionForPath(pathname, view)
  if (!key || pathname === '/period-review') return null

  const tab = (label: string, href: string, active: boolean): SectionTab => ({ label, href, active })

  if (key === 'patterns') {
    return {
      key,
      label: 'Patterns',
      tabs: [
        tab('Patterns', '/insights/map', under(pathname, '/insights/map') || under(pathname, '/journal/patterns')),
        tab('Connections', '/insights/connections', under(pathname, '/insights/connections')),
        // The mind map is built from Stelloquy conversations.
        ...(options.hasOracleAccess ? [tab('Mind map', '/insights/mind-map', under(pathname, '/insights/mind-map'))] : []),
      ],
    }
  }

  if (key === 'reviews') {
    return {
      key,
      label: 'Reviews',
      tabs: [
        ...(options.reviewsTimeline ? [tab('Timeline', '/reviews', under(pathname, '/reviews'))] : []),
        tab('Reflections', '/reflections', under(pathname, '/reflections')),
        tab('Quarterly check-ins', '/year?view=review', pathname === '/year'),
        tab('Yearly Unwrapped', '/year/unwrapped', under(pathname, '/year/unwrapped')),
      ],
    }
  }

  const { date, month } = carried(params)
  const onYear = pathname === '/year'
  return {
    key,
    label: 'Calendar',
    tabs: [
      tab('Planner', date ? `/planner?date=${date}` : '/planner', !onYear),
      tab('Week', `/year?view=week${date ? `&date=${date}` : ''}`, onYear && view === 'week'),
      tab('Month', `/year?view=month${month ? `&month=${month}` : ''}`, onYear && view === 'month'),
      tab('Year', '/year', onYear && view !== 'week' && view !== 'month'),
    ],
  }
}
