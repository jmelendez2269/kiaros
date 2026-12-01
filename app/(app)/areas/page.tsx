import Link from 'next/link'
import { createServerSupabase } from '@/lib/supabase/server'
import { areaActivationWeeks, areaHouseDetails, getAreaDefinition, slugifyAreaName } from '@/lib/areas'
import { BRAND } from '@/lib/brand'
import { loadCurrentBlueprint } from '@/lib/blueprint/load'
import type { NatalChart } from '@/types/blueprint'
import { AsideLines, SkyHeader } from '@/components/insights/HomeParts'
import { isIaGoalsEnabled } from '@/lib/feature-flags'

function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export default async function AreasPage() {
  const supabase = await createServerSupabase()
  const today = todayISO()

  const profilePromise = supabase
    .from('user_profiles')
    .select('id, natal_chart')
    .maybeSingle()
  const loadedPromise = profilePromise.then(({ data }) =>
    data?.id ? loadCurrentBlueprint(data.id) : null,
  )
  const [categoriesRes, profileRes, loaded] = await Promise.all([
    supabase
      .from('goal_categories')
      .select('id, name, icon_key, success, description, sort_order')
      .order('sort_order', { ascending: true }),
    profilePromise,
    loadedPromise,
  ])

  const categories = categoriesRes.data ?? []
  const weeks = loaded?.blueprint.weeks ?? []
  const natalChart = (profileRes.data?.natal_chart as NatalChart | null) ?? null

  return (
    <div className="ar-page space-y-8">
      <SkyHeader
        feature={isIaGoalsEnabled() ? 'goalsStudy' : 'self'}
        kicker="Areas"
        title="Your life areas, interpreted through the chart"
        lede={`Each area becomes its own workspace with houses, natal placements, timing windows, and planner guidance. This is where ${BRAND.product} starts feeling less like a tracker and more like a chart-specific planning system.`}
        aside={<AsideLines top={natalChart ? `${natalChart.rising} rising` : 'Chart still forming'} bottom={natalChart ? 'Whole-sign houses' : 'Readings deepen once it is ready'} />}
      />

      {categories.length > 0 ? (
        <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {categories.map((category, index) => {
            const area = getAreaDefinition(category.name)
            const slug = slugifyAreaName(category.name)
            const activationWeeks = areaActivationWeeks(category.name, weeks)
            const currentWindow = activationWeeks.find((week) => week.startDate <= today && today <= week.endDate) ?? activationWeeks[0] ?? null
            const houseDetails = areaHouseDetails(category.name, natalChart)
            const activeNow = !!currentWindow && currentWindow.startDate <= today && today <= currentWindow.endDate

            return (
              <Link
                key={category.id}
                href={`/areas/${slug}`}
                className={`ar-card shell-panel group relative flex h-full flex-col justify-between overflow-hidden px-4 py-5 transition-colors hover:border-leather-400/35 hover:bg-leather-500/8 sm:px-6 sm:py-6${activeNow ? ' ar-active' : ''}`}
                style={{ animationDelay: `${(index * 0.07).toFixed(2)}s` }}
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="shell-kicker mb-3">Life Area</p>
                      <h2 className="text-[1.9rem] font-semibold leading-tight text-bone">
                        {category.icon_key ? `${category.icon_key} ${category.name}` : category.name}
                      </h2>
                    </div>
                    <span className="flex flex-col items-end gap-2">
                      <span className="shell-pill">{area.energyMode}</span>
                      {activeNow ? <span className="inline-flex items-center gap-1.5 text-[0.75rem] font-semibold text-leather-200"><span aria-hidden className="ar-dot h-1.5 w-1.5 rounded-full bg-leather-300" />Active now</span> : null}
                    </span>
                  </div>

                  <p className="mt-4 text-sm leading-7 text-bone-muted">
                    {category.description || area.summary}
                  </p>

                  {houseDetails.length > 0 && (
                    <div className="mt-5 flex flex-wrap gap-2">
                      {houseDetails.map((detail) => (
                        <span key={detail.house} className="shell-pill">
                          House {detail.house}
                          {detail.sign ? ` - ${detail.sign}` : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-5 rounded-[1rem] border border-leather-400/20 bg-stone-950/60 p-4" style={{ backgroundImage: 'radial-gradient(90% 120% at 100% 0%, hsl(var(--leather-400) / 0.09), transparent 60%)' }}>
                    <p className="text-[0.8125rem] font-medium text-bone-muted/60"><span aria-hidden className="mr-1.5 text-leather-200">✦</span>Current timing</p>
                    <p className="mt-3 text-sm font-semibold text-bone">
                      {currentWindow ? currentWindow.theme : 'No dedicated area window yet'}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-bone-muted">
                      {currentWindow
                        ? `${currentWindow.startDate} to ${currentWindow.endDate}. ${currentWindow.cosmicContext}`
                        : 'This page will surface area-specific active windows as soon as they are generated from your yearly blueprint.'}
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex items-end justify-between gap-3 border-t border-border/70 pt-4">
                  <p className="text-sm text-leather-200">
                    {category.success || area.plannerPrompt}
                  </p>
                  <span aria-hidden className="ih-arrow flex-none text-leather-200">→</span>
                </div>
              </Link>
            )
          })}
        </section>
      ) : (
        <section className="shell-panel px-6 py-10 text-center md:px-8">
          <p className="text-sm text-bone-muted">
            Your selected areas will appear here after onboarding.
          </p>
        </section>
      )}
    </div>
  )
}
