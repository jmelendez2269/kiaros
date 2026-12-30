import Link from 'next/link'

export function ForecastTabs({ tab }: { tab: 'timeline' | 'library' | 'compare' }) {
  const tabs = [['timeline', 'Timeline', '/forecasts'], ['library', 'Library', '/forecasts?tab=library'], ['compare', 'Forecast Intelligence', '/forecasts/compare']]
  return (
    <nav aria-label="Forecasts" className="mx-auto mb-4 grid w-full max-w-6xl grid-cols-3 gap-1 rounded-2xl border border-white/10 p-1">
      {tabs.map(([key, name, href]) => (
        <Link key={key} href={href} aria-current={key === tab ? 'page' : undefined}
          className="flex min-h-11 items-center justify-center rounded-xl px-2 text-center text-sm text-bone-muted hover:bg-white/5 aria-[current=page]:bg-leather-500/30 aria-[current=page]:text-bone">
          {name}
        </Link>
      ))}
    </nav>
  )
}
