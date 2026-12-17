import { nextReview, type Reviewable } from './reviews'
export const periods = ['Week', 'Month', 'Year'] as const
export type Period = (typeof periods)[number]
export type Channel = { id: string; name: string; channel: string }
export type Bookmark = {
  origin?: 'import' | 'note' | null
  source_url?: string | null
  outcome?: import('./reviews').Outcome | null
  reviewed_on?: string | null
  forecast_reviews?: import('./reviews').Review[]
  id: string
  title: string
  video: string
  seconds: number
  channel: string | null
  astrologer: string
  cadence: Period
  starts: string
  ends: string
  revisit: string | null
  watched: boolean
  note: string
  reflection: string
  forecast_links: { id: string; kind: string; target: string }[]
}
export type Reference = Pick<
  Bookmark,
  'id' | 'title' | 'astrologer' | 'starts' | 'ends' | 'revisit' | 'cadence'
> & {
  forecast_links: Bookmark['forecast_links']
}
export type Upload = { video: string; title: string }
// The local demo uses a reserved namespace that channelKey never accepts.
export const demoChannel = (key: string | null) => key?.startsWith('demo:mara:') === true

export function channelKey(value: string) {
  const raw = value.trim().replace(/^(?:https?:\/\/)?(?:(?:www|m)\.)?youtube\.com\//i, '')
  let key: string
  try {
    key = decodeURIComponent(raw.split(/[/?#]/)[0] === 'channel' ? raw.split('/')[1] : raw.split(/[/?#]/)[0])
  } catch {
    return null
  }
  if (/^UC[\w-]{22}$/.test(key)) return key
  return /^@[\p{L}\p{N}\p{M}_.·-]{1,80}$/u.test(key) ? key.toLowerCase() : null
}
export function channelUrl(key: string) {
  return (
    'https://www.youtube.com/' +
    (key.startsWith('@') ? '@' + encodeURIComponent(key.slice(1)) : 'channel/' + encodeURIComponent(key))
  )
}
export function externalSource(value?: string | null) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}
export function watch(video: string, seconds = 0) {
  return (
    'https://www.youtube.com/watch?v=' + encodeURIComponent(video) + (seconds ? '&t=' + seconds + 's' : '')
  )
}
export function stamp(s: number) {
  if (!s) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  const minutes = Math.floor(s / 60) % 60
  const prefix = s >= 3600 ? Math.floor(s / 3600) + ':' + pad(minutes) : String(minutes)
  return prefix + ':' + pad(s % 60)
}
export function parseTime(t: string) {
  if (/^\d+$/.test(t)) return Number(t)
  if (/^(?:\d+:)?\d{1,2}:[0-5]\d$/.test(t) && (t.split(':').length === 2 || Number(t.split(':')[1]) < 60))
    return t.split(':').reduce((a, v) => a * 60 + Number(v), 0)
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : NaN
}
export function videoSource(link: string, stamp = '') {
  let u: URL
  try {
    u = new URL(link.trim())
  } catch {
    return null
  }
  if (!['https:', 'http:'].includes(u.protocol)) return null
  const host = u.hostname.replace(/^(www|m)\./, ''),
    [, kind, id] = u.pathname.split('/')
  const video =
    host === 'youtu.be'
      ? kind
      : host === 'youtube.com'
        ? kind === 'watch'
          ? u.searchParams.get('v')
          : ['live', 'shorts', 'embed'].includes(kind)
            ? id
            : null
        : null
  const seconds = parseTime(stamp.trim() || u.searchParams.get('t') || u.searchParams.get('start') || '0')
  return video && /^[\w-]{11}$/.test(video) && Number.isInteger(seconds) && seconds <= 604800
    ? { video, seconds }
    : null
}
export function coverage(day: string, period: Period) {
  const d = new Date(day + 'T12:00:00Z')
  const iso = () => d.toISOString().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+d) || iso() !== day) return null
  if (period === 'Year') d.setUTCMonth(0, 1)
  if (period === 'Month') d.setUTCDate(1)
  const starts = iso()
  if (period === 'Week') d.setUTCDate(d.getUTCDate() + 6)
  if (period === 'Month') d.setUTCMonth(d.getUTCMonth() + 1, 0)
  if (period === 'Year') d.setUTCMonth(11, 31)
  return { starts, ends: iso() }
}
export function forDay<T extends Reviewable>(rows: T[], day: string) {
  const review = (r: T) => r.revisit === day || nextReview(r) === day
  return rows
    .filter((r) => review(r) || (r.starts <= day && day <= r.ends))
    .sort((a, b) => Number(review(b)) - Number(review(a)))
}
