import { getCommerceTier, formatUsd, parseCommerceTierKey } from '@/lib/commerce/config'
import {
  addCapabilityDays,
  getLookAheadYear,
  getMonthlyBlueprintWindow,
} from '@/lib/commerce/capabilities'
import { loadYearAhead } from '@/lib/commerce/year-ahead'
import { loadBlueprintYearStatus } from '@/lib/blueprint/load'
import { RenewEarlyCard } from './RenewEarlyCard'
import { SwitchToYearlyCard } from './SwitchToYearlyCard'
import { WriteNextYearCard } from './WriteNextYearCard'

const WEEKS_SHOWN = 11
const WEEKS_OPEN = 5

interface Props {
  supabaseUserId: string
  /** Today in America/New_York (YYYY-MM-DD), or a preview's mock day. */
  todayISO: string
  mockToday: string | null
  /** The plan year the page is showing, so the card doesn't offer to open it again. */
  viewingYear: number | null
}

/**
 * From Nov 1 to Dec 31: what the member can do about next year's Blueprint,
 * according to their plan. Renders nothing the rest of the year, for admins,
 * and when membership can't be read.
 */
export async function YearAheadPanel({ supabaseUserId, todayISO, mockToday, viewingYear }: Props) {
  const yearAhead = await loadYearAhead(supabaseUserId, todayISO)
  const offer = yearAhead?.offer
  if (!yearAhead || !offer) return null

  const beforeRoll = getLookAheadYear(todayISO) !== null
  const withMock = (href: string) => (mockToday ? `${href}${href.includes('?') ? '&' : '?'}mockToday=${mockToday}` : href)

  if (offer.kind === 'write') {
    const status = await loadBlueprintYearStatus(supabaseUserId, offer.planYear)
    return (
      <WriteNextYearCard
        planYear={offer.planYear}
        status={status.latestStatus}
        hasReadyVersion={status.hasReady}
        canRewrite={offer.canRewrite}
        beforeRoll={beforeRoll}
        goalsHref={beforeRoll ? withMock('/look-ahead') : null}
        mockToday={mockToday}
        isViewing={viewingYear === offer.planYear}
      />
    )
  }

  const tier = getCommerceTier(parseCommerceTierKey(offer.productTier) ?? 'planner')

  if (offer.kind === 'renew') {
    return (
      <RenewEarlyCard
        planYear={offer.planYear}
        todayISO={todayISO}
        currentEndsAt={offer.currentEndsAt}
        renewal={offer.renewal}
        priceLabel={formatUsd(tier.annualPriceCents)}
        tierName={tier.shortName}
        rollsOn={`${offer.planYear - 1}-12-01`}
        mockToday={mockToday}
      />
    )
  }

  // Monthly: the rolling window as it stands today, then the weeks after it.
  const windowStart = yearAhead.capabilities.blueprintWindowStart ?? getMonthlyBlueprintWindow(todayISO).start
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, i) => ({
    start: addCapabilityDays(windowStart, i * 7),
    state: i === 0 ? ('now' as const) : i < WEEKS_OPEN ? ('open' as const) : ('later' as const),
  }))

  return (
    <SwitchToYearlyCard
      planYear={offer.planYear}
      tierName={tier.shortName}
      yearlyPriceLabel={formatUsd(tier.annualPriceCents)}
      monthlyPriceLabel={formatUsd(tier.monthlyPriceCents)}
      monthsEquivalent={Math.floor(tier.annualPriceCents / tier.monthlyPriceCents)}
      weeks={weeks}
      beforeRoll={beforeRoll}
      mockToday={mockToday}
    />
  )
}
