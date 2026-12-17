type Entry = {
  id: string
  title: string | null
  body?: string | null
  mood_tag?: string | null
}

const generic = /^(?:journal(?: entry)?|untitled(?: entry)?|new entry|daily reflection|check[- ]?in|reflection|entry|today['’]s journal)[.!…]*$/i
const aspect = /\b(?:opposition|opposite|opposes?|conjunct(?:ion)?|square[sd]?|trine[sd]?|sextile[sd]?|quincunx|retrograde)\b|[☍☌□△⚹]/i
const planet = /\b(?:sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|chiron|ascendant|midheaven|node)\b|[☉☽☿♀♂♃♄♅♆♇]/i
const clean = (s: string) => s.trim().replace(/^[#>*•\s-]+/, '').replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim()
const key = (s: string) => clean(s).toLowerCase()
const long = (s: string) => s.length > 46 || s.split(' ').length > 8

function useful(s: string) {
  return /[\p{L}\p{N}]/u.test(s) && !generic.test(s) && !(aspect.test(s) && planet.test(s))
    && !/^https?:\/\//i.test(s)
}

function shorten(s: string) {
  if (!long(s)) return s
  const clause = s.split(/[,;] |\s[—–-]\s|: |\swith\s/i)[0]
  if (clause.length >= 14 && !long(clause)) return clause
  const words = s.split(' ').slice(0, 8)
  const dangling = /^(a|an|the|to|for|with|and|of|my|in|on|at)$/i
  while (words.length && (words.join(' ').length > 45 || dangling.test(words[words.length - 1]))) {
    words.pop()
  }
  return words.length ? words.join(' ').replace(/[,;:.…]+$/, '') + '…' : ''
}

function duplicates(entries: Entry[]) {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const e of entries) {
    const title = key(e.title ?? '')
    if (seen.has(title)) repeated.add(title)
    seen.add(title)
  }
  return repeated
}

export function needsExcerpt(entries: Entry[]) {
  const repeated = duplicates(entries)
  return entries.filter(({ title }) => {
    const s = clean(title ?? '')
    return !useful(s) || long(s) || repeated.has(key(s))
  })
}

// Display only. Never persist a derived label or pass the source body to the sky.
export function memoryTitles(entries: Entry[]) {
  const repeated = duplicates(entries)
  const labels = new Map<string, string>()
  const used = new Set<string>()
  // Reserve explicit short titles before assigning excerpts, regardless of query order.
  for (const e of entries) {
    const title = clean(e.title ?? '')
    if (useful(title) && !long(title) && !repeated.has(key(title))) {
      labels.set(e.id, title)
      used.add(key(title))
    }
  }
  for (const e of [...entries].sort((a, b) => a.id.localeCompare(b.id))) {
    if (labels.has(e.id)) continue
    const title = clean(e.title ?? '')
    const excerpt = (e.body ?? '').slice(0, 640)
    const body = excerpt.split(/\n|(?<=[.!?])\s+|\s[—–-]\s|: /)
      .map((s) => clean(s).replace(/[.!]+$/, ''))
      .filter((s) => key(s) !== key(title) && !s.endsWith('?') && useful(s))
    const phrases = body.map(shorten).filter((s) =>
      !s.endsWith('…') && s.length >= 10 && !/^(and|but|so|because|with|that)\b/i.test(s)
      && !(excerpt.length === 640 && excerpt.endsWith(s)),
    )
    const parts = title.split(/\s[—–-]\s|: |\s*[·|]\s*/).map(clean)
    const candidates = [
      ...(!repeated.has(key(title)) && !title.endsWith('?')
        ? parts.filter((part) => part.length >= 5 && !shorten(part).endsWith('…'))
        : []),
      ...phrases,
      ...body,
      title,
      e.mood_tag ?? '',
    ]
    const base = candidates.filter(useful).map(shorten).filter(Boolean)
    let label = base.find((s) => !used.has(key(s))) || base[0] || 'Personal note'
    const stem = label
    for (let n = 2; used.has(key(label)); n++) label = stem + ' · ' + n
    used.add(key(label))
    labels.set(e.id, label)
  }
  return labels
}
