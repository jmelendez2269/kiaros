import { notFound } from 'next/navigation'
import { FirstJourney } from '@/components/onboarding/FirstJourney'
import { computeNatalChart } from '@/lib/ephemeris'
import { onboardingContext } from '@/lib/onboarding/load-journey'
import { moonChangesSign } from '@/lib/onboarding/sky'
import { getPlannerYearWithOverride } from '@/lib/commerce/planner-year'
import { todayInNewYork } from '@/lib/threshold/state'

export const dynamic = 'force-dynamic'
export default async function FirstVisitDemo(){
  if (process.env.NODE_ENV !== 'development') notFound()
  const birth = {date:'1991-05-15',time:'08:20',timezone:'America/Los_Angeles',lat:45.5152,lng:-122.6784,timeUnknown:false}
  const unknown = {...birth,time:null,timeUnknown:true}
  const chart = computeNatalChart(birth,'porphyry')
  const unknownChart = computeNatalChart(unknown,'porphyry')
  const base = {profileId:null,birthDate:birth.date,year:getPlannerYearWithOverride(),today:todayInNewYork(),full:true}
  return <FirstJourney initial={{display_name:'June',birth_date:birth.date,birth_city:'Portland',birth_state:'Oregon',
    birth_country:'United States',birth_time:birth.time,birth_lat:birth.lat,birth_lng:birth.lng,birth_tz:birth.timezone}}
    demo={{chart,unknown:unknownChart,moonUncertain:moonChangesSign(unknown),
      context:await onboardingContext({...base,chart}),unknownContext:await onboardingContext({...base,chart:unknownChart})}}/>
}
