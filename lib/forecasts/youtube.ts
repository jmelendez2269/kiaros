/**
 * YouTube helpers for followed forecasts. Pure functions, no network.
 *
 * Run tests: npx tsx --test lib/forecasts/__tests__/youtube.test.ts
 */

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

/**
 * The 11-character video id from any common YouTube link: watch, youtu.be,
 * shorts, live, embed, the mobile and music sites, or a bare id.
 */
export function parseYouTubeVideoId(input: string): string | null {
  const raw = input.trim()
  if (VIDEO_ID.test(raw)) return raw

  let url: URL
  try {
    url = new URL(raw.startsWith('http') ? raw : `https://${raw}`)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^(www|m|music)\./, '')
  let candidate: string | null = null

  if (host === 'youtu.be') {
    candidate = url.pathname.split('/')[1] ?? null
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v')
    } else {
      const [, kind, id] = url.pathname.split('/')
      if (kind && ['shorts', 'live', 'embed', 'v'].includes(kind)) candidate = id ?? null
    }
  }

  return candidate && VIDEO_ID.test(candidate) ? candidate : null
}

export function watchUrl(videoId: string, startSeconds = 0): string {
  const t = startSeconds > 0 ? `&t=${Math.floor(startSeconds)}s` : ''
  return `https://www.youtube.com/watch?v=${videoId}${t}`
}

/** The privacy-enhanced embed. Plays here still count as views for the creator. */
export function embedUrl(videoId: string, startSeconds = 0, autoplay = false): string {
  const params = new URLSearchParams({ rel: '0' })
  if (startSeconds > 0) params.set('start', String(Math.floor(startSeconds)))
  if (autoplay) params.set('autoplay', '1')
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`
}

/** 0:42, 14:32, 1:02:03. */
export function formatTimestamp(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(s / 3600)
  const minutes = Math.floor((s % 3600) / 60)
  const seconds = String(s % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}` : `${minutes}:${seconds}`
}

/** "14:32" or "1:02:03" to seconds, or null. */
export function parseTimestamp(value: string): number | null {
  const match = value.trim().match(/^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const [, h, m, s] = match
  const seconds = Number(s)
  if (seconds > 59) return null
  return Number(h ?? 0) * 3600 + Number(m) * 60 + seconds
}

/** A year named in a video title ("2027 Yearly Forecast"), if there is exactly one plausible one. */
export function yearFromTitle(title: string): number | null {
  const years = Array.from(new Set(Array.from(title.matchAll(/\b(20[2-4]\d)\b/g), (m) => Number(m[1]))))
  return years.length === 1 ? years[0]! : null
}

export interface TranscriptLine {
  seconds: number
  text: string
}

// A line that opens with a timestamp, with or without text after it.
const LEADING_TIMESTAMP = /^\s*(?:\[)?((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\])?\s*[-–—:]?\s*(.*)$/

/**
 * A transcript copied from YouTube's "Show transcript" panel, or a video
 * description's chapter list. Both put a timestamp at the start of a line,
 * either alone on its line with the words on the next ("0:04" then "welcome
 * back"), or on the same line ("0:04 welcome back"). Lines without a
 * timestamp are joined to the line before.
 */
export function parseTranscript(input: string): TranscriptLine[] {
  const lines: TranscriptLine[] = []
  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const match = line.match(LEADING_TIMESTAMP)
    const seconds = match ? parseTimestamp(match[1]!) : null
    if (match && seconds !== null) {
      lines.push({ seconds, text: (match[2] ?? '').trim() })
    } else if (lines.length > 0) {
      const last = lines[lines.length - 1]!
      last.text = last.text ? `${last.text} ${line}` : line
    }
  }
  return lines.filter((l) => l.text.length > 0)
}

/**
 * Joins short transcript lines into passages of about `windowSeconds`, so a
 * long video fits the model in fewer, denser lines. Each passage keeps the
 * timestamp of its first line.
 */
export function groupTranscript(lines: TranscriptLine[], windowSeconds = 30): TranscriptLine[] {
  const passages: TranscriptLine[] = []
  for (const line of lines) {
    const current = passages[passages.length - 1]
    if (current && line.seconds - current.seconds < windowSeconds) {
      current.text = `${current.text} ${line.text}`
    } else {
      passages.push({ seconds: line.seconds, text: line.text })
    }
  }
  return passages
}
