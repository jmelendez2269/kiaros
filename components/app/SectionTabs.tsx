'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { K } from '@/components/almanac/tokens'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { sectionTabs, type SectionOptions } from '@/lib/navigation/sections'

/** One row of tabs over the pages that share a place in the sidebar. */
export function SectionTabs(options: SectionOptions) {
  const pathname = usePathname()
  const params = useSearchParams()
  // A tab's own page can sit outside its section's paths, such as Find a time under the planner.
  const section = sectionTabs(pathname, new URLSearchParams(params.toString()), options)
  if (!section) return null
  const accent = FEATURE_ACCENT[section.key === 'calendar' ? 'year' : 'insights']

  return (
    <nav aria-label={section.label} data-print-hide className="mx-auto mt-2 max-w-6xl px-4 sm:px-6 md:px-8">
      <div className="flex flex-wrap gap-1 sm:inline-flex" style={{ background: K.bg2, border: `1px solid ${K.line}`, borderRadius: 22, padding: 4 }}>
        {section.tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            aria-current={tab.active ? 'page' : undefined}
            className={`inline-flex min-h-10 items-center rounded-full px-4 text-sm ${tab.active ? 'font-semibold' : 'hover:bg-white/5'}`}
            style={{
              fontFamily: K.fBody,
              background: tab.active ? `linear-gradient(180deg, ${accent.base}, ${accent.deeper})` : undefined,
              color: tab.active ? K.bg : K.inkDim,
            }}
          >
            {tab.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
