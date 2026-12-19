'use client'
import { useState } from 'react'
import { creatorTint, ForecastPortrait } from './ForecastPortrait'
import { ExternalLink } from 'lucide-react'
import { watch, stamp, demoChannel, channelUrl, externalSource } from '@/lib/forecasts/model'
import type { Source } from '@/lib/forecasts/compare'
const palette = ['#efb58c', '#94ceea', '#e7a5d3', '#a6e0bc', '#cdc2ff']
const index = (name: string) => Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0) % palette.length
export function CreatorBadge({ name }: { name: string }) {
  const i = index(name)
  const initials = name
    .split(' · ')[0]
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join('')
    .toUpperCase()
  return (
    <span
      aria-hidden
      className="inline-grid size-11 shrink-0 place-items-center rounded-full border"
      style={{ color: palette[i], background: palette[i] + '18', borderColor: palette[i] + '50' }}
    >
      <span className="font-display text-lg">{initials}</span>
    </span>
  )
}
export function SourceLink({ source: s }: { source: Source }) {
  const url = s.video ? watch(s.video, s.seconds) : externalSource(s.source_url)
  if (demoChannel(s.channel))
    return <span className="text-xs text-bone-muted">Fictional demo · no video</span>
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm text-moss-200">
      {url && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-10 items-center gap-1 underline"
          href={url}
        >
          {s.video
            ? 'Watch on YouTube ' + (s.seconds ? 'at ' + stamp(s.seconds) : '')
            : 'Open original source'}
          <ExternalLink size={14} />
        </a>
      )}
      {s.channel && (
        <a target="_blank" rel="noopener noreferrer" href={channelUrl(s.channel)}>
          Visit channel ↗
        </a>
      )}
      {!url && !s.channel && 'Imported text · no source link supplied'}
    </div>
  )
}
export function SourceCredit({ source: s }: { source: Source }) {
  const [load, set] = useState(false)
  const color = creatorTint(s.astrologer, s.channel)
  const video = !!s.video && !demoChannel(s.channel)
  return (
    <header className="grid min-w-0 gap-2">
      <div
        className="flex items-center gap-3 rounded-2xl border border-white/10 p-3"
        style={{ background: 'radial-gradient(ellipse at left top,' + color + '24,transparent 85%)' }}
      >
        <span className="size-11 shrink-0">
          <ForecastPortrait name={s.astrologer} channel={s.channel} />
        </span>
        <div>
          <h3 className="font-display text-xl leading-tight">{s.astrologer}</h3>
          <p className="mt-1 text-sm text-bone-muted">{s.title}</p>
        </div>
      </div>
      {video &&
        (load ? (
          <a href={watch(s.video, s.seconds)} target="_blank" rel="noopener noreferrer">
            <img
              alt={s.title}
              className="aspect-video w-full rounded-xl object-cover"
              referrerPolicy="no-referrer"
              src={'https://i.ytimg.com/vi/' + encodeURIComponent(s.video) + '/hqdefault.jpg'}
            />
          </a>
        ) : (
          <button className="justify-self-start text-sm text-leather-200" onClick={() => set(true)}>
            Load thumbnail from YouTube
          </button>
        ))}
      <SourceLink source={s} />
    </header>
  )
}
