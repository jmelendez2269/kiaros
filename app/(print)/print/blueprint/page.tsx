import { redirect } from 'next/navigation'
import { auth, currentUser } from '@clerk/nextjs/server'
import { createServerSupabase } from '@/lib/supabase/server'
import { getAppProfile, appProfileId } from '@/lib/app/get-app-profile'
import { getUpcomingPlanYear, loadBlueprintForYear, loadCurrentBlueprint } from '@/lib/blueprint/load'
import { lookAheadWindowAt } from '@/lib/look-ahead/window'
import { blueprintYearAnchors, type BlueprintYearAnchors } from '@/lib/blueprint/year-anchors'
import { BlueprintPrintDocument } from '@/components/print/BlueprintPrint'
import { PrintToolbar } from '@/components/print/PrintToolbar'
import { BRAND } from '@/lib/brand'
import type { NatalChart } from '@/types/blueprint'

export const metadata = { title: `Blueprint to print · ${BRAND.product}` }

/**
 * The whole Blueprint as a printable document: the year, its turning points,
 * then a page per quarter with its months and weeks. Reads through the same
 * access projection as the Blueprint page, so a monthly member prints the
 * weeks their plan covers.
 */
export default async function PrintBlueprintPage({ searchParams }: { searchParams?: Promise<{ year?: string | string[] }> }) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const [clerkUser, appProfile] = await Promise.all([currentUser(), getAppProfile(userId)])
  const isAdmin = clerkUser?.publicMetadata?.isAdmin === true
  const profileId = appProfileId(appProfile)
  if (!profileId) redirect('/today')

  const yearParam = (await searchParams)?.year
  const wanted = Number(Array.isArray(yearParam) ? yearParam[0] : yearParam)
  const upcomingYear = getUpcomingPlanYear() ?? lookAheadWindowAt().year
  const loaded = upcomingYear !== null && wanted === upcomingYear
    ? (await loadBlueprintForYear(profileId, upcomingYear, isAdmin)) ?? (await loadCurrentBlueprint(profileId, isAdmin))
    : await loadCurrentBlueprint(profileId, isAdmin)
  if (!loaded) redirect('/blueprint')

  const supabase = await createServerSupabase()
  const { data: profile } = await supabase.from('user_profiles').select('display_name, natal_chart, birth_date').maybeSingle()
  const natal = profile?.natal_chart && typeof profile.natal_chart === 'object' ? (profile.natal_chart as unknown as NatalChart) : null
  const fullAccess = !loaded.access || loaded.access.access === 'full'
  let anchors: BlueprintYearAnchors | null = null
  if (natal && fullAccess) {
    try {
      anchors = blueprintYearAnchors(natal, (profile?.birth_date as string | null) ?? null, loaded.planYear)
    } catch {
      anchors = null
    }
  }

  const bp = loaded.blueprint
  const backHref = wanted === loaded.planYear && upcomingYear === loaded.planYear ? `/blueprint?year=${loaded.planYear}` : '/blueprint'
  return (
    <main>
      <PrintToolbar backHref={backHref} backLabel="Back to the Blueprint" />
      <BlueprintPrintDocument bp={bp} planYear={loaded.planYear} name={(profile?.display_name as string | null) ?? null} anchors={anchors} />
      <p data-print-hide className="mx-auto max-w-[210mm] text-center text-xs text-bone-muted">Printed pages leave out the night sky on purpose, so they are kind to ink.</p>
    </main>
  )
}
