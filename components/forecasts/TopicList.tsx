import Link from 'next/link'
import { FEATURE_TONE } from '@/components/almanac/feature-tones'
import type { TopicBrief } from '@/lib/forecasts/topics'

/** Forecast topics inside another feature's page, in the Forecasts colour and credited. */
export function TopicList({
  heading,
  topics,
  more,
  fullTake = false,
}: {
  heading: string
  topics: Array<TopicBrief & { skyEvent?: string | null; forSign?: string | null }>
  more?: { href: string; label: string }
  /** Show the whole take, theme, sky event and sign. */
  fullTake?: boolean
}) {
  if (!topics.length) return null
  return (
    <section aria-label={heading} className="grid min-w-0 gap-2 rounded-2xl border p-4 text-left [overflow-wrap:anywhere]"
      style={{ borderColor: FEATURE_TONE.year + '55', background: FEATURE_TONE.year + '0d' }}>
      <h3 className="text-sm font-semibold" style={{ color: FEATURE_TONE.year }}>{heading}</h3>
      <ul className="grid gap-3">
        {topics.map((t) => (
          <li key={t.id}>
            <Link href={t.href} className="grid gap-0.5 text-sm text-bone hover:underline">
              <span className="font-medium">{t.title} →</span>
              <span className="text-xs text-bone-muted">
                {t.astrologer} · {t.when}
                {fullTake && t.theme ? ` · ${t.theme}` : ''}
                {fullTake && t.forSign ? ` · for ${t.forSign}` : ''}
              </span>
              {fullTake && t.skyEvent ? <span className="text-xs text-bone-muted">{t.skyEvent}</span> : null}
              {t.take && <span className={`${fullTake ? '' : 'line-clamp-2 '}leading-6 text-bone-muted`}>{t.take}</span>}
            </Link>
          </li>
        ))}
      </ul>
      {more && <Link href={more.href} className="text-sm underline" style={{ color: FEATURE_TONE.year }}>{more.label}</Link>}
    </section>
  )
}
