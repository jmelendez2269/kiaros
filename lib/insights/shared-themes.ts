/** Shared understanding of themes and sky across Insights. Pure. */
import { categories, classify, type Theme } from './pattern-explorer'
import { aspects, planets, validCondition, type Condition } from '../studies/model'
import { conditionOfCycle, type TopicBrief } from '../forecasts/topics'
import type { Suggestion } from '../studies/suggestions'

export type EntryThemes = { entry_id: string; title: string; themes: string[] }
export type Understood = { title: string; themes: Theme[] }

export const knownThemes = (list: readonly unknown[]): Theme[] =>
  [...new Set(list.flatMap((v) => categories.filter((c) => typeof v === 'string' && c.toLowerCase() === v.trim().toLowerCase())))]

export const understoodMap = (rows: EntryThemes[]) =>
  new Map<string, Understood>(rows.map((r) => [r.entry_id, { title: r.title, themes: knownThemes(r.themes) }]))

/** Saved themes when the entry has been read, otherwise the keyword lists. */
export const themesFor = (saved: Understood | undefined, text: string): Theme[] => saved?.themes ?? classify(text)

const clean = (s: string) => s.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim()

/** Keeps only answers about entries that were actually sent. */
export function checkThemes(raw: { id: string; title: string; themes: string[] }[], sent: { id: string }[]): EntryThemes[] {
  const open = new Set(sent.map((e) => e.id))
  return raw.flatMap((r) => {
    const title = clean(r.title).replace(/^["“']|["”'.]+$/g, '').slice(0, 80).trim()
    if (!title || !open.delete(r.id)) return []
    return [{ entry_id: r.id, title, themes: knownThemes(r.themes).slice(0, 3) }]
  })
}

export type Wording = Condition & { theme: string; question: string; entry_ids: string[] }
export type RawWording = { idea: number; condition_type: string; condition_key: string; question: string; entry_ids: string[] }

/** Accepts AI wording only when the sky event and every cited entry belong to that suggestion. */
export function checkWordings(raw: RawWording[], ideas: Suggestion[]): Wording[] {
  const used = new Set<number>()
  return raw.flatMap((r) => {
    const idea = ideas[r.idea]
    if (!idea || used.has(r.idea)) return []
    if (r.condition_type !== idea.condition_type || r.condition_key !== idea.condition_key || !validCondition(r.condition_type, r.condition_key)) return []
    const allowed = new Set(idea.examples.map((e) => e.id))
    const ids = [...new Set(r.entry_ids)]
    if (!ids.length || ids.some((id) => !allowed.has(id))) return []
    const question = clean(r.question)
    // One plain yes-or-no question about today, with no claim about the sky inside it.
    if (question.length < 12 || question.length > 140 || !/^(Did|Was|Were|Have|Had|Could)\b[^?]*\?$/.test(question)) return []
    if (/\b(moon|retrograde|transit|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto)\b/i.test(question)) return []
    used.add(r.idea)
    return [{ condition_type: idea.condition_type, condition_key: idea.condition_key, theme: idea.theme, question, entry_ids: ids }]
  })
}

export function applyWordings(ideas: Suggestion[], wordings: Wording[], taken: string[] = []): Suggestion[] {
  const used = new Set(taken.map((t) => t.trim().toLowerCase()))
  return ideas.map((i) => {
    const w = wordings.find((w) => w.condition_type === i.condition_type && w.condition_key === i.condition_key && w.theme === i.theme)
    return w && !used.has(w.question.toLowerCase()) ? { ...i, question: w.question, worded: true } : i
  })
}

/** Forecast topics about the same sky event as a pattern, nearest to today first. */
export function topicsForSky(topics: TopicBrief[], type: string, key: string, today: string, max = 3) {
  const gap = (t: TopicBrief) => Math.abs(Date.parse(t.period_start) - Date.parse(today))
  return topics
    .filter((t) => { const c = conditionOfCycle(t.cycle_id); return c?.condition_type === type && c.condition_key === key })
    .sort((a, b) => gap(a) - gap(b)).slice(0, max)
}

const extra: Record<Theme, RegExp> = {
  Creativity: /creat|inspir|express|imagin|music|writ/i,
  Work: /money|financ|vocation|purpose|ambition|productiv|profession/i,
  Relationships: /relation|connect|intimacy|belong|friendship|loneli|social|romanc/i,
  Boundaries: /boundar|people-pleas|overcommit|saying-no|autonomy/i,
  Energy: /burnout|recover|vitality|health|overwhelm/i,
  Emotions: /anxi|grief|fear|confiden|self-trust|self-doubt|vulnerab/i,
}
/** Themes of a Mind map tag such as "career-transition". */
export function tagThemes(label: string): Theme[] {
  const text = label.replace(/[-_]/g, ' ')
  return [...new Set([...knownThemes([text]), ...classify(text), ...categories.filter((c) => extra[c].test(label))])]
}

/** "Saturn:square:Sun" or "transiting Saturn square natal Sun" → the canonical key. */
export function tagAspect(label: string): string | null {
  if (validCondition('aspect', label)) return label
  const words = label.toLowerCase().replace(/conjunct\b/, 'conjunction').replace(/oppos\w+/, 'opposition').split(/[^a-z]+/)
  const bodies = words.flatMap((w) => planets.filter((p) => p.toLowerCase() === w))
  const angle = aspects.find((a) => words.includes(a))
  return bodies.length === 2 && angle ? [bodies[0], angle, bodies[1]].join(':') : null
}

/** Mind map tags a forecast topic or question may relate to. */
export function relatedTags(tags: string[], themes: Theme[], sky: Condition | null) {
  return tags.filter((t) => {
    const at = t.indexOf(':'), kind = t.slice(0, at), label = t.slice(at + 1)
    if (kind === 'theme') return tagThemes(label).some((x) => themes.includes(x))
    if (kind === 'transit_aspect') return sky?.condition_type === 'aspect' && tagAspect(label) === sky.condition_key
    return false
  })
}
