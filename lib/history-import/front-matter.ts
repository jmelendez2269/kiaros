import { clip, isIsoDate, toIsoDate } from './dates'
import { BODY_MAX, TITLE_MAX } from './limits'

export type FrontMatterDoc = {
  fields: Record<string, string>
  body: string
}

/** Split a Markdown file into YAML-like front matter blocks. */
export function splitFrontMatterDocs(raw: string): FrontMatterDoc[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const docs: FrontMatterDoc[] = []
  const chunks = text.split(/^---\s*$/m)
  if (chunks.length < 3) {
    return [{ fields: {}, body: text.trim() }]
  }
  // Leading empty chunk when the file starts with ---
  let i = chunks[0].trim() === '' ? 1 : 0
  if (i === 0) {
    docs.push({ fields: {}, body: chunks[0].trim() })
    i = 1
  }
  while (i < chunks.length) {
    const fields = parseFields(chunks[i] ?? '')
    const body = (chunks[i + 1] ?? '').trim()
    if (Object.keys(fields).length > 0 || body) docs.push({ fields, body })
    i += 2
  }
  return docs.filter((doc) => doc.body || doc.fields.date || doc.fields.title)
}

function parseFields(block: string): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const line of block.split('\n')) {
    const match = line.match(/^([A-Za-z0-9_]+)\s*:\s*(.*)$/)
    if (!match) continue
    fields[match[1].toLowerCase()] = match[2].trim().replace(/^["']|["']$/g, '')
  }
  return fields
}

export function dateFromFields(fields: Record<string, string>, fallback?: string | null): string | null {
  return toIsoDate(fields.date) ?? toIsoDate(fields.entry_date) ?? toIsoDate(fields.day) ?? (fallback && isIsoDate(fallback) ? fallback : null)
}

export function titleFromFields(fields: Record<string, string>, body: string): string | null {
  const title = clip(fields.title ?? '', TITLE_MAX)
  if (title) return title
  const first = body.split('\n').find((line) => line.trim())
  if (!first) return null
  const heading = first.replace(/^#+\s*/, '').trim()
  return heading ? clip(heading, TITLE_MAX) : null
}

export function clipBody(body: string): string {
  return clip(body, BODY_MAX)
}
