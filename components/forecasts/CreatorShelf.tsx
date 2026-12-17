'use client'

import { useEffect, useRef, useState, useMemo } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight, Image as Picture, UsersRound } from 'lucide-react'
import { channelUrl, demoChannel, periods, type Period } from '@/lib/forecasts/model'
import { ForecastCoverage } from './ForecastCoverage'
import { ForecastPortrait, creatorTint } from './ForecastPortrait'
import { hub, kind } from '@/lib/connections/model'
import { tagsIn, perspective, type Source } from '@/lib/forecasts/compare'
import type { Reading } from '@/lib/forecasts/perspectives'
import { pretty } from '@/lib/insights/memories'
import { SourceLink } from './SourceCredit'
import { channelPortrait } from '@/app/(app)/forecasts/actions'

const short = (name: string) => name.split(' · ')[0]
const arrow =
  'grid size-11 place-items-center rounded-full border border-white/15 text-moss-200 hover:bg-white/10'

function Cover({ source: s, color }: { source: Source; color: string }) {
  const [image, setImage] = useState<'off' | 'on' | 'failed'>('off')
  const hasVideo = s.video && !demoChannel(s.channel)
  return (
    <div
      className={'relative overflow-hidden rounded-xl ' + (hasVideo ? 'aspect-video' : 'h-20')}
      style={{ background: 'radial-gradient(ellipse at 70% 100%, ' + color + '55, #151420 85%)' }}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 300 140"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        style={{ color }}
      >
        <g
          transform={'rotate(' + (periods.indexOf(s.cadence) * 28 - 26) + ' 207 83)'}
          fill="none"
          stroke="currentColor"
        >
          <circle cx="207" cy="83" r="64" opacity=".55" strokeDasharray="1 4" />
          <circle cx="207" cy="83" r="48" opacity=".55" />
          <circle cx="207" cy="83" r="30" fill="currentColor" />
          <ellipse cx="207" cy="83" rx="118" ry="21" opacity=".8" />
          <circle cx="91" cy="80" r="5" fill="currentColor" />
        </g>
        <path
          fill="currentColor"
          d="M126 26l2 8 8 2-8 2-2 8-2-8-8-2 8-2zM277 61l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"
        />
      </svg>
      {image === 'on' && (
        <img
          className="absolute inset-0 size-full object-cover"
          alt=""
          referrerPolicy="no-referrer"
          src={'https://i.ytimg.com/vi/' + encodeURIComponent(s.video) + '/hqdefault.jpg'}
          onError={() => setImage('failed')}
        />
      )}
      <span className="absolute left-3 top-3 rounded-full bg-black/70 px-3 py-1 text-xs text-white">
        {s.cadence}ly
      </span>
      {hasVideo && image === 'off' && (
        <button
          className="absolute bottom-2 left-2 flex min-h-11 items-center gap-2 rounded-full bg-black/80 px-3 text-xs text-white"
          onClick={() => setImage('on')}
        >
          <Picture size={15} />
          Load YouTube thumbnail
        </button>
      )}
      {image === 'failed' && (
        <span role="status" className="absolute bottom-2 left-2 bg-black/80 px-2 text-xs">
          Thumbnail unavailable
        </span>
      )}
    </div>
  )
}

type Props = {
  rows: Reading[]
  open: (s: Source) => void
  selectedIds: ReadonlySet<string>
  onToggle: (s: Source) => void
  start: string
  end: string
  today: string
}
const button =
  'min-h-11 rounded-xl px-2 text-sm hover:bg-white/10 aria-pressed:bg-leather-300 aria-pressed:text-stone-950 disabled:opacity-40'
const label = (topic: string) => topic.replace(/[_-]+/g, ' ')
const heading = (s: Source) => (demoChannel(s.channel) ? s.title.replace(/ · \d{2,4}-\d\d$/, '') : s.title)
function excerpt(source: Source, topic: string) {
  const text = topic ? perspective(source.note, topic, source.origin === 'import') : source.note
  const sentence =
    text
      .split(/\n|(?<=[.!?])\s+/)
      .map((line) => line.replace(/^(?:#[\p{L}\p{N}_-]+\s*)+/u, '').trim())
      .find(Boolean) ?? ''
  if (sentence.length <= 150) return sentence
  return sentence.slice(0, 150).replace(/\s+\S*$/, '') + '…'
}

export function CreatorShelf({ rows, open, selectedIds, onToggle, start, end, today }: Props) {
  const [creator, choose] = useState('')
  const [photos, setPhotos] = useState(new Map<string, string>())
  const [loading, setLoading] = useState(false)
  const [cadence, filter] = useState<Period | 'All'>('All')
  const [topic, setTopic] = useState('')
  const rail = useRef<HTMLDivElement>(null)
  const names = [...new Set(rows.map((r) => r.source.astrologer))]
  const collection = rows.filter((r) => !creator || r.source.astrologer === creator)
  const channel = collection.find((r) => r.source.channel)?.source.channel
  const tags = useMemo(
    () => new Map(rows.map(({ source: s }) => [s.id, [...tagsIn(s.note, s.origin === 'import')]])),
    [rows],
  )
  const matching = collection.filter((r) => !topic || tags.get(r.source.id)?.includes(topic))
  const cards = matching
    .filter((r) => cadence === 'All' || r.source.cadence === cadence)
    .sort((a, b) => b.source.starts.localeCompare(a.source.starts))
  const outstanding = collection.filter((r) => !r.source.reviewed_on && r.source.starts <= today).length
  const [scrollable, setScrollable] = useState(false)
  useEffect(() => {
    const el = rail.current
    if (!el) return
    const observer = new ResizeObserver(() => setScrollable(el.scrollWidth > el.clientWidth + 1))
    observer.observe(el)
    return () => observer.disconnect()
  }, [creator, cadence, topic, cards.length])
  const reset = (name: string) => {
    choose(name)
    filter('All')
    setTopic('')
  }
  function move(direction: number) {
    const el = rail.current
    if (!el || !el.firstElementChild) return
    const end = el.scrollWidth - el.clientWidth
    const delta = direction * (el.firstElementChild.getBoundingClientRect().width + 12)
    el.scrollTo({
      left:
        direction > 0 && el.scrollLeft >= end - 2
          ? 0
          : direction < 0 && el.scrollLeft <= 2
            ? end
            : el.scrollLeft + delta,
    })
  }
  return (
    <section className="grid min-w-0 gap-3 [overflow-wrap:anywhere]">
      <div
        role="group"
        aria-label="Choose an astrologer"
        className="grid gap-1"
        style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,4.35rem),1fr))' }}
      >
        {['', ...names].map((name) => {
          const owned = rows.filter((r) => r.source.astrologer === name)
          const key = owned.find((r) => r.source.channel)?.source.channel
          const hasUnread = owned.some((r) => !r.source.reviewed_on && r.source.starts <= today)
          return (
            <button
              key={name}
              title={name || 'All astrologers'}
              aria-label={name || 'All astrologers'}
              aria-pressed={creator === name}
              className="grid min-w-0 content-start justify-items-center gap-1 rounded-2xl border border-transparent py-2 text-xs hover:bg-white/5 aria-pressed:border-leather-300/50 aria-pressed:bg-leather-300/10"
              onClick={() => reset(name)}
            >
              <span className="relative size-11">
                {photos.get(name) ? (
                  <img
                    className="size-full rounded-full object-cover"
                    alt=""
                    referrerPolicy="no-referrer"
                    src={photos.get(name)}
                    onError={() => setPhotos((old) => new Map(old).set(name, ''))}
                  />
                ) : name ? (
                  <ForecastPortrait name={name} channel={key} />
                ) : (
                  <span className="grid size-full place-items-center rounded-full bg-white/10">
                    <UsersRound size={21} />
                  </span>
                )}
                {hasUnread && (
                  <span
                    title="Unreviewed forecasts"
                    className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-stone-950 bg-moss-200"
                  />
                )}
              </span>
              <span className="line-clamp-2">{name ? short(name) : 'Everyone'}</span>
            </button>
          )
        })}
      </div>
      {creator && (
        <div className="flex flex-wrap items-center gap-x-4 rounded-2xl border border-white/10 bg-white/5 px-3 py-2">
          <div className="grow">
            <h3 className="font-display text-lg" style={{ color: creatorTint(creator, channel) }}>
              {creator}
            </h3>
            <p className="text-xs text-bone-muted">
              {collection.length} in this period · {outstanding} unreviewed so far
            </p>
          </div>
          {channel && !demoChannel(channel) && (
            <>
              <a
                className="inline-flex items-center min-h-11 text-sm text-moss-200"
                target="_blank"
                rel="noopener noreferrer"
                href={channelUrl(channel)}
              >
                Visit channel ↗
              </a>
              {!photos.get(creator) && (
                <button
                  className="min-h-11 text-xs text-moss-200"
                  disabled={loading || photos.has(creator)}
                  onClick={async () => {
                    setLoading(true)
                    try {
                      const url = await channelPortrait(channel).catch(() => null)
                      setPhotos((old) => new Map(old).set(creator, url ?? ''))
                    } finally {
                      setLoading(false)
                    }
                  }}
                >
                  {photos.has(creator)
                    ? 'Channel picture unavailable'
                    : loading
                      ? 'Loading…'
                      : 'Load YouTube picture'}
                </button>
              )}
            </>
          )}
          <Link
            prefetch={false}
            className="inline-flex min-h-11 items-center gap-1 text-sm text-moss-200"
            href={'/forecasts?creator=' + encodeURIComponent(creator)}
          >
            See all from {short(creator)} <ArrowRight size={15} />
          </Link>
        </div>
      )}
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2">
        <div
          role="group"
          aria-label="Forecast length"
          className="flex flex-wrap items-center gap-0.5 rounded-2xl border border-white/10 bg-black/20 p-1"
        >
          {(['All', ...periods] as const).map((period) => {
            const n =
              period === 'All' ? matching.length : matching.filter((r) => r.source.cadence === period).length
            return (
              <button
                key={period}
                className={button + ' !text-xs sm:!text-sm'}
                disabled={!n}
                aria-pressed={period === cadence}
                onClick={() => filter(period)}
              >
                {period === 'All' ? period : period + 'ly'} {n}
              </button>
            )
          })}
        </div>
        <ForecastCoverage {...{ start, end, open }} sources={cards.map((r) => r.source)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <div>
          <h2 className="font-display text-xl" aria-live="polite">
            {cards.length} {cards.length === 1 ? 'forecast' : 'forecasts'} in this period
          </h2>
          {topic && (
            <button className={button + ' text-leather-200'} onClick={() => setTopic('')}>
              Clear topic · {label(topic)} ×
            </button>
          )}
        </div>
        {scrollable && cards.length > 1 && (
          <div className="flex gap-1">
            <button className={arrow} aria-label="Previous forecast card" onClick={() => move(-1)}>
              <ChevronLeft size={18} />
            </button>
            <button className={arrow} aria-label="Next forecast card" onClick={() => move(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </div>
      <div
        ref={rail}
        key={creator + ':' + cadence + ':' + topic}
        className="flex min-w-0 snap-x snap-mandatory gap-3 overflow-x-auto pb-2 motion-safe:scroll-smooth [scrollbar-width:thin]"
      >
        {cards.map(({ source: s, linked }) => {
          const tint = creatorTint(s.astrologer, s.channel)
          const memory = linked
            .filter(
              (i) =>
                i.day &&
                i.day <= today &&
                i.day >= s.starts &&
                i.day <= s.ends &&
                (kind(i.key) === 'entry' ||
                  (kind(i.key) === 'moment' && ['Milestone', 'Observation'].includes(i.detail ?? ''))),
            )
            .sort(
              (a, b) =>
                Number(b.detail === 'Milestone') - Number(a.detail === 'Milestone') ||
                b.day!.localeCompare(a.day!),
            )[0]
          const selected = selectedIds.has(s.id)
          const passage = excerpt(s, topic)
          const demo = demoChannel(s.channel)
          return (
            <article
              key={s.id}
              className="flex min-w-0 shrink-0 snap-start flex-col gap-2 rounded-3xl border bg-stone-900 p-3"
              style={{
                width: cards.length === 1 ? '100%' : 'min(94%, max(15rem, calc(50% - 6px)))',
                borderColor: selected ? tint : tint + '38',
              }}
            >
              <Cover source={s} color={tint} />
              <button className="grid gap-1 text-left hover:underline" onClick={() => open(s)}>
                <span className="text-sm" style={{ color: tint }}>
                  {s.astrologer}
                </span>
                <span className="font-display text-xl leading-tight">{heading(s)}</span>
                <span className="text-xs text-bone-muted">
                  {pretty(s.starts)} – {pretty(s.ends)}
                </span>
                {passage && (
                  <span className="mt-1 text-sm leading-relaxed">
                    <span className="block text-xs text-bone-muted">
                      {demo ? 'Demo passage' : s.origin === 'import' ? 'Imported passage' : 'Your saved note'}
                    </span>
                    {passage}
                  </span>
                )}
              </button>
              <div className="flex flex-wrap gap-1">
                {tags
                  .get(s.id)
                  ?.slice(0, 3)
                  .map((tag) => (
                    <button
                      key={tag}
                      aria-label={'Filter by ' + label(tag)}
                      aria-pressed={topic === tag}
                      className="rounded-full px-2 min-h-8 text-xs capitalize bg-white/5 hover:bg-white/10 aria-pressed:bg-white/20"
                      style={{ color: tint }}
                      onClick={() => setTopic(topic === tag ? '' : tag)}
                    >
                      {label(tag)}
                    </button>
                  ))}
              </div>
              {memory && (
                <Link
                  className="rounded-xl bg-moss-200/10 p-2 text-sm hover:bg-moss-200/20"
                  href={hub(memory.key)}
                >
                  <span className="block text-xs text-moss-200">My life · {pretty(memory.day!)} →</span>
                  <span className="line-clamp-2">{memory.label}</span>
                </Link>
              )}
              {!demo && <SourceLink source={s} />}
              <div className="mt-auto flex flex-wrap gap-1">
                <button className={button + ' grow bg-white/5'} onClick={() => open(s)}>
                  Open forecast →
                </button>
                <button
                  aria-label={'Select ' + s.astrologer + ' ' + s.title + ' for comparison'}
                  aria-pressed={selected}
                  onClick={() => onToggle(s)}
                  className={button + ' grow border border-white/20'}
                >
                  {selected ? '✓ Selected' : '+ Compare'}
                </button>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
