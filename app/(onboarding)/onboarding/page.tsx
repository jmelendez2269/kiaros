import { auth } from '@clerk/nextjs/server'
import { createAdminSupabase } from '@/lib/supabase/admin'
import { FirstJourney } from '@/components/onboarding/FirstJourney'
import ClassicBirth from './_components/ClassicBirth'
import ClassicFrame from './_components/ClassicFrame'

export default async function OnboardingPage({searchParams}:{searchParams: Promise<{setup?:string}>}) {
  const {userId} = await auth()
  const {setup} = await searchParams
  if (userId && setup !== 'detailed' && process.env.KAIROS_FIRST_VISIT !== 'off') {
    // Deployments awaiting migration 0082 retain the full classic path.
    const {data,error} = await createAdminSupabase().from('user_profiles')
      .select('display_name,birth_date,birth_city,birth_lat,birth_lng,birth_tz,birth_time,birth_time_unknown,first_visit')
      .eq('clerk_user_id',userId).maybeSingle()
    if (!error) return <FirstJourney initial={data ? {
      display_name:data.display_name ?? '',birth_date:data.birth_date ?? '',birth_city:data.birth_city ?? '',
      birth_lat:data.birth_lat ?? undefined,birth_lng:data.birth_lng ?? undefined,birth_tz:data.birth_tz ?? '',
      birth_time:data.birth_time,birth_time_unknown:data.birth_time_unknown ?? false,
    }:undefined}/>
  }
  return <ClassicFrame><ClassicBirth/></ClassicFrame>
}
