type Entry = {
  id: string
  title: string | null
  body?: string | null
  mood_tag?: string | null
  /** Short title read once from the entry. */
  saved?: string
}

const generic = /^(?:journal(?: entry)?|untitled(?: entry)?|new entry|daily reflection|check[- ]?in|reflection|entry|today['’]s journal)[.!…]*$/i
const aspect = /\b(?:opposition|opposite|opposes?|conjunct(?:ion)?|square[sd]?|trine[sd]?|sextile[sd]?|quincunx|retrograde)\b|[☍☌□△⚹]/i
const planet = /\b(?:sun|moon|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|chiron|ascendant|midheaven|node)\b|[☉☽☿♀♂♃♄♅♆♇]/i
const clean = (s: string) => s.trim().replace(/^[#>*•\s-]+/, '').replace(/\*\*|__/g, '').replace(/\s+/g, ' ').trim()
const key = (s: string) => clean(s).toLowerCase()
const long = (s: string) => s.length > 46 || s.split(' ').length > 9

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

// A trailing reaction can fit perfectly in the card and still say nothing on its own.
const dependent = /^(?:and|but|so|because|with|that|which|though|even though|in (?:the|a) (?:\w+ ){0,3}way)\b/i
const reaction = /^(?:it|this|that) (?:was|is|felt) (?:really |so )?(?:good|great|amazing|nice|hard|strange|weird|a lot)$/i

function excerptPhrases(excerpt: string, title: string) {
  const phrases: string[] = []
  const partial: string[] = []
  for (const chunk of excerpt.split(/\n|(?<=[.!?…])\s+|\s[—–-]\s|: /)) {
    const s = clean(chunk).replace(/[.!…]+$/, '')
    if (!useful(s) || key(s) === key(title) || s.endsWith('?')) continue
    // Keep a concrete comparison intact when the conversational lead-in is too long.
    const image = long(s) && s.match(/\b(?:feel|feels|felt) like ((?:the|an?) .+)$/i)?.[1]
    if (image && !long(image) && image.split(' ').length >= 3 && useful(image)) {
      phrases.push(image[0].toUpperCase() + image.slice(1).replace(/\bive\b/gi, 'I’ve'))
    }
    if (dependent.test(s) || reaction.test(s)) continue
    const label = shorten(s)
    if (!label || (excerpt.length === 640 && excerpt.endsWith(label))) continue
    if (!label.endsWith('…') && label.length >= 10) phrases.push(label)
    else partial.push(label)
  }
  return [...phrases, ...partial]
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

// Display only. Never pass the source body to the sky.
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
    const parts = title.split(/\s[—–-]\s|: |\s*[·|]\s*/).map(clean)
    const candidates = [
      e.saved ?? '',
      ...(!repeated.has(key(title)) && !title.endsWith('?')
        ? parts.filter((part) => part.length >= 5 && !shorten(part).endsWith('…'))
        : []),
      ...excerptPhrases(excerpt, title),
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
