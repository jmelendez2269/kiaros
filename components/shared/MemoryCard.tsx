import type { ReactNode } from 'react'
import Link from 'next/link'
import {
  Activity,
  ArrowUpRight,
  BookMarked,
  BookOpen,
  ChevronRight,
  Eye,
  Flag,
  FlaskConical,
  HelpCircle,
  MessageCircle,
  MoonStar,
  Orbit,
  PlayCircle,
  Sparkles,
  Waypoints,
} from 'lucide-react'
import { K } from '@/components/almanac/tokens'

export type MemoryCardProps = {
  title: string
  source: string
  day?: string | null
  excerpt?: string | null
  reason?: string | null
  href?: string
  onOpen?: () => void
  openLabel?: string
  compact?: boolean
  action?: ReactNode
  children?: ReactNode
}

const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function appearance(source: string) {
  const label = source.toLowerCase()
  if (/journal|entry/.test(label)) return { Icon: BookOpen, color: K.mint }
  if (/stelloquy|conversation|capture|your words/.test(label))
    return { Icon: MessageCircle, color: K.stelloBlueSoft }
  if (/forecast|youtube/.test(label)) return { Icon: PlayCircle, color: K.rose }
  if (/research|study/.test(label)) return { Icon: FlaskConical, color: K.prism }
  if (/milestone/.test(label)) return { Icon: Flag, color: K.coral }
  if (/chapter/.test(label)) return { Icon: BookMarked, color: K.ember }
  if (/question/.test(label)) return { Icon: HelpCircle, color: K.starlight }
  if (/observation/.test(label)) return { Icon: Eye, color: K.ember }
  if (/check.in|energy/.test(label)) return { Icon: Activity, color: K.mint }
  if (/mind map|topic|constellation/.test(label)) return { Icon: Waypoints, color: K.copperHi }
  if (/pattern/.test(label)) return { Icon: Orbit, color: K.copperHi }
  if (/transit|moon|sky/.test(label)) return { Icon: MoonStar, color: K.starlight }
  return { Icon: Sparkles, color: K.copperHi }
}

/** Accept only display-ready, permitted records. Secondary actions stay outside the main control. */
export function MemoryCard({
  title,
  source,
  day,
  excerpt,
  reason,
  href,
  onOpen,
  openLabel,
  compact,
  action,
  children,
}: MemoryCardProps) {
  const { Icon, color } = appearance(source)
  const date = day ? new Date(day.slice(0, 10) + 'T12:00:00Z') : null
  const Arrow = href ? ArrowUpRight : ChevronRight
  const interactive = href || onOpen
  const mainClass =
    'grid w-full min-w-0 gap-1.5 rounded-lg text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-moss-200' +
    (interactive ? ' group min-h-11' : '')
  const content = (
    <>
      <span className="flex min-w-0 items-center gap-2 text-xs">
        <span
          className="grid size-7 shrink-0 place-items-center rounded-full border"
          style={{ background: color + '12', borderColor: color + '39', color }}
        >
          <Icon aria-hidden="true" size={15} />
        </span>
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-medium" style={{ color }}>
            {source}
          </span>
          {date && Number.isFinite(date.getTime()) && (
            <time className="text-bone-muted" dateTime={day!.slice(0, 10)}>
              {dateLabel.format(date)}
            </time>
          )}
        </span>
        {interactive && !openLabel && (
          <Arrow aria-hidden="true" size={16} className="shrink-0 text-bone-muted group-hover:text-bone" />
        )}
      </span>
      <span
        className={
          'text-bone group-hover:underline group-hover:underline-offset-4 ' +
          (compact ? 'text-sm font-medium leading-snug' : 'font-display text-lg leading-snug')
        }
      >
        {title}
      </span>
      {excerpt && excerpt !== title && (
        <span
          className={
            'text-sm leading-snug text-bone-muted ' +
            (interactive ? (compact ? 'line-clamp-2' : 'line-clamp-3') : '')
          }
        >
          {excerpt}
        </span>
      )}
      {reason && <span className="text-xs leading-relaxed text-bone-muted">{reason}</span>}
      {interactive && openLabel && (
        <span className="inline-flex items-center gap-1 text-sm text-moss-200">
          {openLabel} <Arrow aria-hidden="true" size={14} />
        </span>
      )}
    </>
  )
  return (
    <article
      className={
        'grid min-w-0 content-start gap-2 rounded-2xl border border-white/10 [overflow-wrap:anywhere] ' +
        (compact ? 'p-3' : 'p-4')
      }
      style={{ background: 'linear-gradient(125deg,' + color + '0f,rgba(255,255,255,0.02))' }}
    >
      {href ? (
        <Link href={href} className={mainClass}>
          {content}
        </Link>
      ) : onOpen ? (
        <button type="button" onClick={onOpen} className={mainClass}>
          {content}
        </button>
      ) : (
        <div className={mainClass}>{content}</div>
      )}
      {children}
      {action && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-white/10 pt-2">
          {action}
        </div>
      )}
    </article>
  )
}
