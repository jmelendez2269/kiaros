'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useTransition } from 'react'
import { K } from '@/components/almanac/tokens'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.year

type View = 'year' | 'month' | 'week' | 'review'

const VIEWS: { key: View; label: string }[] = [
  { key: 'year', label: 'Year' },
  { key: 'month', label: 'Month' },
  { key: 'week', label: 'Week' },
  { key: 'review', label: 'Review' },
]

interface Props {
  current: View
  calendarDayEnabled?: boolean
}

export function YearViewSwitcher({ current, calendarDayEnabled = false }: Props) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [, startTransition] = useTransition()

  const setView = (next: View) => {
    if (next === current) return
    const sp = new URLSearchParams(params.toString())
    const currentDate = sp.get('date')
    const currentMonth = sp.get('month')

    if (next === 'year') {
      sp.delete('view')
      sp.delete('date')
      sp.delete('month')
      sp.delete('quarter')
    } else if (next === 'month') {
      const month = currentMonth ?? currentDate?.slice(0, 7)
      sp.set('view', 'month')
      sp.delete('date')
      sp.delete('quarter')
      if (month) sp.set('month', month)
      else sp.delete('month')
    } else if (next === 'week') {
      const date =
        currentDate && (!currentMonth || currentDate.startsWith(currentMonth))
          ? currentDate
          : currentMonth
            ? `${currentMonth}-01`
            : null
      sp.set('view', 'week')
      sp.delete('month')
      sp.delete('quarter')
      if (date) sp.set('date', date)
      else sp.delete('date')
    } else {
      sp.set('view', 'review')
      sp.delete('date')
      sp.delete('month')
    }
    const qs = sp.toString()
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    })
  }

  return (
    <div
      style={{
        display: 'flex',
        gap: 4,
        background: K.bg2,
        border: `1px solid ${K.line}`,
        borderRadius: 999,
        padding: 4,
      }}
    >
      {VIEWS.filter((v) => {
        if (!calendarDayEnabled) return true
        return v.key !== 'month' && v.key !== 'week'
      }).map((v) => {
        const active = v.key === current
        return (
          <button
            key={v.key}
            type="button"
            className="cal-view"
            aria-pressed={active}
            onClick={() => setView(v.key)}
            style={{
              fontFamily: K.fBody,
              fontSize: 12,
              padding: '6px 14px',
              borderRadius: 999,
              border: 'none',
              cursor: active ? 'default' : 'pointer',
              background: active ? `linear-gradient(180deg, ${ACCENT.base}, ${ACCENT.deeper})` : 'transparent',
              color: active ? K.bg : K.inkDim,
              fontWeight: active ? 600 : 400,
              boxShadow: active ? `0 0 18px ${ACCENT.base}55` : 'none',
              transition: 'color 0.15s, background 0.15s, box-shadow 0.3s',
            }}
          >
            {v.label}
          </button>
        )
      })}
    </div>
  )
}
