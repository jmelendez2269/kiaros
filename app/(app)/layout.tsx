import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import Link from 'next/link'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { MobileNavOpenProvider } from '@/components/app/MobileNavOpenContext'
import { AlmanacSidebar } from '@/components/almanac/AlmanacSidebar'
import { FeatureToneScope } from '@/components/almanac/FeatureToneScope'
import { featureAccentVars } from '@/components/almanac/feature-tones'
import type { CSSProperties } from 'react'
import { StelloquyShell } from '@/components/oracle/StelloquyShell'
import { StelloquyProvider } from '@/components/oracle/StelloquyProvider'
import { GuideDock } from '@/components/guide/GuideDock'
import { GuideProvider } from '@/components/guide/GuideProvider'
import { firstSteps, isNewMember } from '@/lib/guide/guide'
import { stepsTaken } from '@/lib/guide/load'
import { FirstVisitProvider } from '@/components/onboarding/FirstVisitProvider'
import { loadFirstVisit } from '@/lib/onboarding/load-first-visit'
import { ReflectionNotification } from '@/components/reflections/ReflectionNotification'
import { resolveUserAccess, loadOrderSubscriptionMap, extractStripeOrderIds, type ProductEntitlementRecord } from '@/lib/commerce/entitlements'
import { shouldRollOver } from '@/lib/commerce/capabilities'
import { rolloverAction } from '@/lib/season/turn-of-year'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { loadThresholdInvitation } from '@/lib/threshold/load'
import { cookies } from 'next/headers'
import { inCrossingSeason, shouldSendToThreshold, THRESHOLD_LATER_COOKIE, thresholdLaterNotice, thresholdLaterValue, todayInNewYork } from '@/lib/threshold/state'
import { NOTICES_KEY, readNotices } from '@/lib/journey/progress'
import { loadJourney } from '@/lib/journey/progress-store'
import { getAppProfile } from '@/lib/app/get-app-profile'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import {
  isCalendarDayEnabled,
  isForecastsEnabled,
  isIaGoalsEnabled,
  isIaJournalEnabled,
  isIaOverlaysEnabled,
  isJournalConsentV2Enabled,
  isMemoryDefaultsEnabled,
  isPeriodReviewEnabled,
} from '@/lib/feature-flags'
import { PeriodReviewGate } from '@/components/period-review/PeriodReviewGate'
import { SectionTabs } from '@/components/app/SectionTabs'
import { isLifeTimelineEnabled } from '@/lib/life-timeline/flag'
import { dateFinderEnabled } from '@/lib/timing/flag'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { isCalendarFeedEnabled } from '@/lib/calendar-feed/flag'
import { periodReviewPublicFlagEnabled } from '@/lib/period-review/flag'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  const [clerkUser, profileResult] = await Promise.all([currentUser(), getAppProfile(userId)])
  const isAppAdmin = clerkUser?.publicMetadata?.isAdmin === true

  // The gate query failed rather than came back empty — hold the user here
  // instead of reading it as "never onboarded" and bouncing them to /onboarding.
  if (profileResult.status === 'unavailable') {
    return <DataUnavailable />
  }

  if (profileResult.status === 'missing' || !profileResult.profile.onboarding_completed_at) {
    redirect('/onboarding')
  }

  const profile = profileResult.profile

  const admin = createAdminSupabase()

  const entitlementsResult = await admin
    .from('product_entitlements')
    .select('id, user_id, source, source_order_id, product_tier, planner_year, oracle_enabled, starts_at, ends_at, status, created_at, access_plan')
    .eq('user_id', profile.id)
    .neq('status', 'revoked')
  const newMember = isNewMember(profile.onboarding_completed_at, Date.now())
  const [firstVisit, notices, taken] = await Promise.all([
    loadFirstVisit(profile.id), loadJourney(profile.id, NOTICES_KEY), newMember ? stepsTaken(profile.id) : undefined,
  ])

  // An entitlements query that *failed* looks exactly like a user who owns
  // nothing. Don't tell a paying subscriber their access lapsed because the
  // data API blinked — log it and stay quiet instead.
  if (entitlementsResult.error) {
    console.error('[app-layout] product_entitlements lookup failed', {
      userId: profile.id,
      code: entitlementsResult.error.code,
      message: entitlementsResult.error.message,
    })
  }
  const entitlementsUnknown = Boolean(entitlementsResult.error)
  const entitlements = entitlementsResult.data

  // Load subscription info for Stripe entitlements
  const orderIds = extractStripeOrderIds(entitlements ?? []);
  const subscriptionMap = await loadOrderSubscriptionMap(admin, orderIds, { userId: profile.id });

  const access = resolveUserAccess(
    (entitlements ?? []) as ProductEntitlementRecord[],
    undefined,
    undefined,
    subscriptionMap
  )

  // Drives the "quiet sky" win-back email — fire-and-forget so it never
  // slows down the page render.
  after(async () => {
    await admin.from('user_profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', profile.id)
  })

  // The new planner year (Dec 1) is never built on its own. A member who
  // wrote it early (November) keeps that Blueprint: only their profile moves
  // to the new year. Everyone else is invited from Today to cross into it
  // (/threshold); only once the calendar year itself has turned, with still no
  // Blueprint for it, are they sent there, since nothing current is left.
  const asOf = new Date()
  const plannerYear = getPlannerYearWithOverride(asOf)
  const todayET = todayInNewYork(asOf)
  const coveredYears = [
    ...access.capabilities.blueprintFullAccessYears,
    ...access.capabilities.blueprintWindowedAccessYears,
  ]

  if (
    access.hasPlannerAccess &&
    shouldRollOver({ profilePlanYear: profile.plan_year ?? null, coveredYears, asOf })
  ) {
    const { data: currentYearBlueprint } = await admin
      .from('blueprints')
      .select('id, status')
      .eq('user_id', profile.id)
      .eq('plan_year', plannerYear)
      .in('status', ['ready', 'generating'])
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle()

    const action = rolloverAction({
      profilePlanYear: profile.plan_year ?? null,
      coveredYears,
      asOf,
      currentYearBlueprint: currentYearBlueprint ?? null,
    })
    if (action === 'advance') {
      const { error: advanceError } = await admin
        .from('user_profiles')
        .update({ plan_year: plannerYear })
        .eq('id', profile.id)
      if (advanceError) console.error('[layout] Could not move plan_year to the new year:', advanceError.message)
    }
    // 'generate' no longer sends anyone to /renewing: the threshold below asks first.
  }

  // Outside Dec 1 - Jan 31 a member with a Blueprint is never invited, so the
  // lookup is skipped for everyone else. The result also feeds the sidebar's
  // "Cross into" entry, so the way in is reachable from every page.
  const thresholdInvite =
    (profile.plan_year ?? 0) < plannerYear || inCrossingSeason(plannerYear, todayET)
      ? await loadThresholdInvitation(profile.id)
      : null
  if (thresholdInvite && shouldSendToThreshold(thresholdInvite, todayET)) {
    const later =
      (await cookies()).get(THRESHOLD_LATER_COOKIE)?.value === thresholdLaterValue(profile.id, thresholdInvite.planYear) ||
      !!readNotices(notices.record?.data)[thresholdLaterNotice(thresholdInvite.planYear)]
    if (shouldSendToThreshold(thresholdInvite, todayET, later)) redirect('/threshold')
  }

  // Expiry banner — only for yearly entitlements (monthly subs are handled by Stripe).
  const todayStr = new Date().toISOString().slice(0, 10)
  // The yearly access that reaches furthest, so an early renewal (which starts
  // the day after the current year ends) stops the expiry banner.
  const activeYearlyEntitlement = (entitlements ?? [])
    .filter((e) => e.access_plan === 'yearly' && e.status !== 'revoked' && e.ends_at >= todayStr)
    .sort((a, b) => b.ends_at.localeCompare(a.ends_at))[0]
  const daysUntilExpiry = activeYearlyEntitlement
    ? Math.ceil(
        (new Date(activeYearlyEntitlement.ends_at).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      )
    : null
  // `entitlementsUnknown` means the lookup errored, so `access` describes a
  // failed query rather than this user. Every banner below is an assertion
  // about what they own — suppress them all rather than assert something false.
  const showExpiredBanner = !isAppAdmin && !entitlementsUnknown && access.hasReadOnlyPlannerAccess
  const showExpiringSoonBanner = !isAppAdmin && !entitlementsUnknown && !showExpiredBanner && daysUntilExpiry !== null && daysUntilExpiry <= 30
  // entitlements exist but none are active/read-only → lapsed monthly sub or other expired state
  const showLapsedBanner = !isAppAdmin && !entitlementsUnknown && !access.hasPlannerAccess && !access.hasReadOnlyPlannerAccess && access.entitlements.length > 0
  const showNoAccessBanner = !isAppAdmin && !entitlementsUnknown && !access.hasPlannerAccess && !access.hasReadOnlyPlannerAccess && access.entitlements.length === 0
  const memoryDefaultsCaptureEnabled =
    isMemoryDefaultsEnabled() && isJournalConsentV2Enabled()
  const iaOverlaysEnabled = isIaOverlaysEnabled()
  const guideAccess = { planner: isAppAdmin || access.hasPlannerAccess, oracle: isAppAdmin || access.hasOracleAccess, forecasts: isForecastsEnabled() }

  return (
    <StelloquyProvider
      hasOracleAccess={isAppAdmin || access.hasOracleAccess}
      memoryDefaultsCaptureEnabled={memoryDefaultsCaptureEnabled}
      sharedConversationEnabled={iaOverlaysEnabled}
    >
      <MobileNavOpenProvider>
      <PeriodReviewGate>
      <GuideProvider key={profile.id} owner={profile.id} snapshot={notices} access={guideAccess} steps={firstSteps(guideAccess, taken)}
        newMember={newMember && guideAccess.planner} dock={<><ReflectionNotification /><GuideDock helpInDock={!iaOverlaysEnabled} /></>}>
      <div className="min-h-screen overflow-x-hidden bg-stone-950 bg-shell-glow text-bone">
        <div className="flex min-h-screen flex-col md:flex-row">
          <div data-print-hide style={{ display: 'contents' }}>
          <AlmanacSidebar
            hasOracleAccess={isAppAdmin || access.hasOracleAccess}
            calendarDayEnabled={isCalendarDayEnabled()}
            journalIaEnabled={isIaJournalEnabled()}
            goalsIaEnabled={isIaGoalsEnabled()}
            iaOverlaysEnabled={iaOverlaysEnabled}
            crossing={thresholdInvite ? { planYear: thresholdInvite.planYear, pending: thresholdInvite.pending, lapsed: thresholdInvite.access === 'lapsed' } : null}
          />
          </div>
          <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col md:min-h-screen">
            {/* pb-36 leaves room to scroll the last content above the floating Feedback and Stelloquy buttons. */}
            <FeatureToneScope
              className="w-full min-w-0 flex-1 px-3 pb-36 pt-4 sm:px-4 md:px-7 md:pt-6 xl:px-10 2xl:px-12"
              calendarDayEnabled={isCalendarDayEnabled()}
              goalsIaEnabled={isIaGoalsEnabled()}
            >
              <div className="mx-auto w-full max-w-[1480px]">
                {showNoAccessBanner && (
                  <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[1rem] border border-amber-500/40 bg-amber-500/10 px-5 py-3.5">
                    <p className="text-sm text-bone">
                      Your planner access isn&apos;t active yet.{' '}
                      <span className="text-bone-muted">Purchase a plan to get started.</span>
                    </p>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <Link
                        href="/pricing"
                        className="inline-flex items-center rounded-full bg-leather-300 px-4 py-2 text-xs font-semibold text-stone-950 shrink-0"
                      >
                        Get access →
                      </Link>
                    </div>
                  </div>
                )}
                {showLapsedBanner && (
                  <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[1rem] border border-amber-500/40 bg-amber-500/10 px-5 py-3.5">
                    <p className="text-sm text-bone">
                      Your subscription has lapsed.{' '}
                      <span className="text-bone-muted">Renew to continue creating new content.</span>
                    </p>
                    <Link
                      href="/pricing"
                      className="inline-flex items-center rounded-full bg-leather-300 px-4 py-2 text-xs font-semibold text-stone-950 shrink-0"
                    >
                      Renew access →
                    </Link>
                  </div>
                )}
                {showExpiredBanner && (
                  <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[1rem] border border-ember-500/40 bg-ember-500/10 px-5 py-3.5">
                    <p className="text-sm text-bone">
                      Your planner access has expired.{' '}
                      <span className="text-bone-muted">Your journal and blueprint are still readable.</span>
                    </p>
                    <Link
                      href="/pricing"
                      className="inline-flex items-center rounded-full bg-leather-300 px-4 py-2 text-xs font-semibold text-stone-950 shrink-0"
                    >
                      Renew access →
                    </Link>
                  </div>
                )}
                {showExpiringSoonBanner && (
                  <div data-print-hide className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[1rem] border border-leather-500/35 bg-leather-500/8 px-5 py-3.5">
                    <p className="text-sm text-bone">
                      Your access expires in {daysUntilExpiry} day{daysUntilExpiry !== 1 ? 's' : ''}.{' '}
                      <span className="text-bone-muted">Renew early and your loyalty discount is waiting.</span>
                    </p>
                    <Link
                      href="/pricing"
                      className="inline-flex items-center rounded-full border border-leather-400/60 px-4 py-2 text-xs font-semibold text-leather-200 shrink-0"
                    >
                      Renew access →
                    </Link>
                  </div>
                )}
                {isCalendarDayEnabled() || isIaJournalEnabled() ? null : (
                  <SectionTabs
                    hasOracleAccess={isAppAdmin || access.hasOracleAccess}
                    reviewsTimeline={isPeriodReviewEnabled() && periodReviewPublicFlagEnabled()}
                    lifeTimeline={isLifeTimelineEnabled()}
                    dateFinder={dateFinderEnabled()}
                    sharedYear={isSharedYearEnabled()}
                    calendarFeed={isCalendarFeedEnabled()}
                  />
                )}
                <FirstVisitProvider key={profile.id} initial={access.hasPlannerAccess ? firstVisit : null}>
                  {children}
                </FirstVisitProvider>
              </div>
            </FeatureToneScope>
          </div>
        </div>
        {/* The Stelloquy panel floats over every page in its own blue. */}
        <div data-print-hide style={{ display: 'contents', ...(featureAccentVars('stelloquy') as CSSProperties) }}>
          <StelloquyShell
            today={new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
          />
        </div>
      </div>
      </GuideProvider>
      </PeriodReviewGate>
      </MobileNavOpenProvider>
    </StelloquyProvider>
  )
}
