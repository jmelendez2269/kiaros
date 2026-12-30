'use client'
import Link from 'next/link'
import { useState } from 'react'
import { hub, kind, type Item } from '@/lib/connections/model'
const palette: Record<string, string> = {
  forecast: '#f1b363',
  take: '#f1b363',
  entry: '#8dd3cf',
  topic: '#b792e4',
  moment: '#cbd987',
  capture: '#9abefa',
  pattern: '#efa6ac',
}
function short(label: string) {
  return label.length > 13 ? label.slice(0, 12) + '…' : label
}
export function ThreadMap({
  center,
  points,
  onOpen,
}: {
  center: string
  points: Item[]
  onOpen?: (key: string) => void
}) {
  const days = Array.from(new Set(points.map((p) => p.day).filter((d): d is string => !!d))).sort()
  const [date, setDate] = useState('')
  const cutoff = days.includes(date) ? date : days.at(-1)
  const visible = points
    .filter((p) => !p.day || !cutoff || p.day <= cutoff)
    .sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))
  const nodes = visible.slice(0, 6).map((item, n) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * n) / Math.min(6, visible.length)
    return { item, x: 180 + 132 * Math.cos(angle), y: 125 + 95 * Math.sin(angle) }
  })
  return (
    <figure className="overflow-hidden rounded-2xl border border-border bg-stone-950 p-3">
      <svg
        viewBox="0 0 360 264"
        className="mx-auto w-full max-w-md"
        aria-label="Connected items. Choose a star to follow its links."
      >
        {[48, 95].map((r) => (
          <ellipse
            key={r}
            cx={180}
            cy={125}
            rx={r * 1.39}
            ry={r}
            fill="none"
            stroke="#e4c696"
            strokeOpacity=".17"
            strokeDasharray="2 5"
          />
        ))}
        {nodes.map(({ x, y, item }) => (
          <line
            key={item.key}
            x1="180"
            y1="125"
            x2={x}
            y2={y}
            stroke={palette[kind(item.key)]}
            strokeOpacity=".54"
          />
        ))}
        <circle cx="180" cy="125" r="17" fill="#e4c696" opacity=".14" />
        <path
          fill="#f7d399"
          d="M180 111 Q181 124 193 125 Q181 126 180 139 Q179 126 167 125 Q179 124 180 111"
        />
        <text
          x="180"
          y="155"
          textAnchor="middle"
          fontSize="13"
          fill="#fff1d5"
          stroke="#151411"
          strokeWidth="4"
          paintOrder="stroke"
        >
          {short(center)}
        </text>
        {nodes.map(({ item, x, y }) => (
          <Link
            key={item.key}
            href={hub(item.key)}
            onClick={(e) => {
              if (onOpen && !e.metaKey && !e.ctrlKey) {
                e.preventDefault()
                onOpen(item.key)
              }
            }}
            aria-label={'Explore ' + item.label}
            className="group"
          >
            <title>{item.label}</title>
            <circle cx={x} cy={y} r="24" fill="transparent" />
            <circle
              cx={x}
              cy={y}
              r="13"
              fill={palette[kind(item.key)]}
              className="opacity-15 group-hover:opacity-50 group-focus:opacity-50"
            />
            <circle cx={x} cy={y} r="5" fill={palette[kind(item.key)]} />
            <text
              x={x}
              y={y + 24}
              textAnchor="middle"
              fontSize="12"
              fill="#eee5d7"
              stroke="#151411"
              strokeWidth="4"
              paintOrder="stroke"
            >
              {short(item.label)}
            </text>
          </Link>
        ))}
      </svg>
      {days.length > 1 && (
        <label className="block text-xs text-bone-muted">
          Show items dated through {cutoff}
          <input
            type="range"
            min={0}
            max={days.length - 1}
            value={days.indexOf(cutoff!)}
            className="w-full accent-amber-200"
            onChange={(e) => setDate(days[+e.target.value])}
          />
        </label>
      )}
      <figcaption className="text-center text-xs text-bone-muted">
        Select a star to follow its thread. {visible.length > 6 ? 'Showing the six latest items.' : ''}
      </figcaption>
    </figure>
  )
}
