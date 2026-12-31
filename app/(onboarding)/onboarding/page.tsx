import { auth, currentUser } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { FirstJourney } from '@/components/onboarding/FirstJourney'
import { SharedYearSetupLink } from '@/components/shared-year/SharedYearSetupLink'
import { isSharedYearEnabled } from '@/lib/shared-year/flag'
import { validatedInviteReturnPath } from '@/lib/shared-year/invite-return'
import { listHome, loadProfileByClerk, profileHasChart } from '@/lib/shared-year/service'
import { isChart } from '@/lib/journey/build-year'
import { ONBOARDING_KEY } from '@/lib/journey/progress'
import { loadJourney } from '@/lib/journey/progress-store'
import { DEFAULT_CHOICES, HOUSES, TRADITIONS } from '@/lib/onboarding/journey'
import { moonChangesSign } from '@/lib/onboarding/sky'
import ClassicBirth from './_components/ClassicBirth'
import ClassicFrame from './_components/ClassicFrame'

async function sharedYearSetup(userId: string | null) {
  if (!userId || !isSharedYearEnabled()) return { inviteHref: null as string | null, showSpaces: false, redirectTo: null as string | null }
  const profile = await loadProfileByClerk(userId)
  const inviteHref = await validatedInviteReturnPath()
  if (profile && profileHasChart(profile) && inviteHref) return { inviteHref, showSpaces: false, redirectTo: inviteHref }
  const home = profile ? await listHome(profile) : null
  return {
    inviteHref: profile ? inviteHref : null,
    showSpaces: Boolean(home?.success && home.data.spaces.length > 0),
    redirectTo: null,
  }
}

export default async function OnboardingPage() {
  const {userId} = await auth()
  const shared = await sharedYearSetup(userId)
  if (shared.redirectTo) redirect(shared.redirectTo)
  const sharedLink = <SharedYearSetupLink showSpaces={shared.showSpaces} inviteHref={shared.inviteHref} />
  if (userId && process.env.KAIROS_FIRST_VISIT !== 'off') {
    // Deployments awaiting migration 0082 retain the full classic path.
    const {data,error} = await createAdminSupabase().from('user_profiles')
      .select('id,email,display_name,birth_date,birth_city,birth_lat,birth_lng,birth_tz,birth_time,birth_time_unknown,natal_chart,tradition,house_system,marketing_consent,first_visit')
      .eq('clerk_user_id',userId).maybeSingle()
    if (!error) {
      const email: string | null = data?.email || (await currentUser().catch(() => null))?.primaryEmailAddress?.emailAddress || null
      const chart = data && data.birth_date && data.birth_lat != null && data.birth_lng != null && isChart(data.natal_chart) ? data.natal_chart : null
      const tradition = TRADITIONS.find((t) => t.id === data?.tradition)?.id
      return <>{sharedLink}<FirstJourney owner={userId} email={email}
        progress={data ? await loadJourney(data.id, ONBOARDING_KEY) : { stored: true, record: null }}
        savedChoices={{
          tradition: tradition ?? DEFAULT_CHOICES.tradition,
          houseSystem: (tradition && HOUSES.find((h) => h.id === data?.house_system)?.id) || DEFAULT_CHOICES.houseSystem,
          marketing: data?.marketing_consent === true, fieldNotes: false,
        }}
        savedChart={chart && data ? { chart, moonUncertain: moonChangesSign({ date: data.birth_date, time: data.birth_time, timezone: data.birth_tz, lat: data.birth_lat, lng: data.birth_lng, timeUnknown: !!data.birth_time_unknown }) } : undefined}
        initial={data ? {
        display_name:data.display_name ?? '',birth_date:data.birth_date ?? '',birth_city:data.birth_city ?? '',
        birth_lat:data.birth_lat ?? undefined,birth_lng:data.birth_lng ?? undefined,birth_tz:data.birth_tz ?? '',
        birth_time:data.birth_time,birth_time_unknown:data.birth_time_unknown ?? false,
      }:undefined}/></>
    }
  }
  return <>{sharedLink}<ClassicFrame><ClassicBirth/></ClassicFrame></>
}
