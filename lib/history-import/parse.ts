/**
 * Parsers for history files. Safe to run in the browser: no server imports.
 */
import { clip, isIsoDate, toIsoDate } from './dates'
import { clipBody, dateFromFields, splitFrontMatterDocs, titleFromFields } from './front-matter'
import {
  BODY_MAX,
  CONVERSATION_LIST_MAX,
  ICS_EVENTS_SCAN_MAX,
  INBOX_BATCH_MAX,
  TITLE_MAX,
  type AuthorKind,
  type HistorySource,
} from './limits'

export type ParsedPiece = {
  title: string | null
  body: string
  date: string | null
  source: HistorySource
  authorKind: AuthorKind
  transcript?: string | null
}

export type ConversationPreview = {
  id: string
  title: string
  date: string | null
  source: 'chatgpt' | 'claude'
  preview: string
  memberText: string
  transcript: string
}

function piece(
  partial: Omit<ParsedPiece, 'body'> & { body: string },
): ParsedPiece | null {
  const body = clipBody(partial.body)
  if (!body) return null
  return {
    ...partial,
    body,
    title: partial.title ? clip(partial.title, TITLE_MAX) : null,
  }
}

export function parseKairosMarkdown(raw: string, fallbackDate?: string | null): ParsedPiece[] {
  const docs = splitFrontMatterDocs(raw)
  const out: ParsedPiece[] = []
  for (const doc of docs) {
    const kairos = (doc.fields.kairos ?? '').toLowerCase()
    const source: HistorySource = kairos ? 'kairos_export' : 'journal_file'
    const authorKind: AuthorKind =
      kairos === 'ai' || doc.fields.author === 'ai' ? 'ai' : doc.fields.author === 'other' ? 'other' : 'self'
    const item = piece({
      title: titleFromFields(doc.fields, doc.body),
      body: doc.body,
      date: dateFromFields(doc.fields, fallbackDate),
      source,
      authorKind,
    })
    if (item) out.push(item)
  }
  return out
}

export function parsePlainText(raw: string, fallbackDate?: string | null): ParsedPiece[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
  if (!text) return []
  if (text.startsWith('---')) return parseKairosMarkdown(text, fallbackDate)

  const blocks = text.split(/\n{2,}/)
  const dated: ParsedPiece[] = []
  let currentDate: string | null = fallbackDate && isIsoDate(fallbackDate) ? fallbackDate : null
  let buffer: string[] = []
  const flush = () => {
    const body = buffer.join('\n\n').trim()
    buffer = []
    const item = piece({
      title: null,
      body,
      date: currentDate,
      source: 'journal_file',
      authorKind: 'self',
    })
    if (item) dated.push(item)
  }
  const dateLine = /^(?:#+\s*)?(\d{4}-\d{2}-\d{2})\b(.*)$/
  let sawDate = false
  for (const block of blocks) {
    const first = block.split('\n')[0] ?? ''
    const match = first.match(dateLine)
    if (match) {
      if (buffer.length) flush()
      sawDate = true
      currentDate = match[1]
      const rest = [match[2].trim(), ...block.split('\n').slice(1)].filter(Boolean).join('\n')
      buffer.push(rest || match[1])
    } else {
      buffer.push(block)
    }
  }
  if (buffer.length) flush()
  if (!sawDate) {
    const item = piece({
      title: null,
      body: text,
      date: fallbackDate && isIsoDate(fallbackDate) ? fallbackDate : null,
      source: 'journal_file',
      authorKind: 'self',
    })
    return item ? [item] : []
  }
  return dated
}

export function parseMarkdown(raw: string, fallbackDate?: string | null): ParsedPiece[] {
  const text = raw.replace(/^\uFEFF/, '')
  if (/^---\s*$/m.test(text) || text.trimStart().startsWith('---')) {
    return parseKairosMarkdown(text, fallbackDate)
  }
  const headingSplit = text.split(/^(?=# )/m).map((s) => s.trim()).filter(Boolean)
  if (headingSplit.length > 1) {
    return headingSplit.flatMap((chunk) => parsePlainText(chunk, fallbackDate))
  }
  return parsePlainText(text, fallbackDate)
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',' || ch === '\t' || ch === ';') {
      cells.push(cur)
      cur = ''
    } else cur += ch
  }
  cells.push(cur)
  return cells.map((c) => c.trim())
}

export function parseCsv(raw: string): ParsedPiece[] {
  const lines = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').filter((l) => l.trim())
  if (lines.length === 0) return []
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase())
  const looksLikeHeader = header.some((h) => /date|title|body|text|entry|content|journal/.test(h))
  const rows = looksLikeHeader ? lines.slice(1) : lines
  const idx = (names: string[]) => header.findIndex((h) => names.includes(h))
  const dateI = looksLikeHeader ? idx(['date', 'entry_date', 'day', 'created', 'created_at']) : 0
  const titleI = looksLikeHeader ? idx(['title', 'name', 'summary']) : 1
  const bodyI = looksLikeHeader ? idx(['body', 'text', 'entry', 'content', 'journal', 'note']) : 2
  const out: ParsedPiece[] = []
  for (const line of rows) {
    const cells = splitCsvLine(line)
    const date = toIsoDate(dateI >= 0 ? cells[dateI] : cells[0])
    const title = titleI >= 0 ? cells[titleI] : null
    const body = (bodyI >= 0 ? cells[bodyI] : cells.slice(1).join('\n')) || title || ''
    const item = piece({
      title: title || null,
      body,
      date,
      source: 'journal_file',
      authorKind: 'self',
    })
    if (item) out.push(item)
    if (out.length >= INBOX_BATCH_MAX * 4) break
  }
  return out
}

export function parseDayOne(raw: string): ParsedPiece[] {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  const entries = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { entries?: unknown }).entries)
      ? ((data as { entries: unknown[] }).entries)
      : []
  const out: ParsedPiece[] = []
  for (const row of entries) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const text = String(rec.text ?? rec.body ?? rec.content ?? '')
    const date = toIsoDate(
      (typeof rec.creationDate === 'string' || typeof rec.creationDate === 'number'
        ? rec.creationDate
        : null) ??
        (typeof rec.created_at === 'string' ? rec.created_at : null) ??
        (typeof rec.date === 'string' ? rec.date : null),
    )
    const item = piece({
      title: typeof rec.title === 'string' ? rec.title : null,
      body: text,
      date,
      source: 'journal_file',
      authorKind: 'self',
    })
    if (item) out.push(item)
  }
  return out
}

function unfoldIcs(raw: string): string[] {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length) out[out.length - 1] += line.slice(1)
    else out.push(line)
  }
  return out
}

function icsDate(value: string): string | null {
  const compact = value.trim()
  const m = compact.match(/^(\d{4})(\d{2})(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  return toIsoDate(compact)
}

export function parseIcs(raw: string): ParsedPiece[] {
  const lines = unfoldIcs(raw)
  const out: ParsedPiece[] = []
  let inEvent = false
  let summary = ''
  let description = ''
  let date: string | null = null
  let scanned = 0
  const flush = () => {
    const body = clip([description, summary].filter(Boolean).join('\n\n') || summary, BODY_MAX)
    const item = piece({
      title: summary || null,
      body: body || summary,
      date,
      source: 'calendar',
      authorKind: 'self',
    })
    if (item) out.push(item)
  }
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true
      summary = ''
      description = ''
      date = null
      scanned++
      if (scanned > ICS_EVENTS_SCAN_MAX) break
      continue
    }
    if (line === 'END:VEVENT') {
      if (inEvent) flush()
      inEvent = false
      continue
    }
    if (!inEvent) continue
    const cut = line.indexOf(':')
    if (cut < 0) continue
    const key = line.slice(0, cut).split(';')[0].toUpperCase()
    const value = line.slice(cut + 1).replace(/\\n/g, '\n').replace(/\\,/g, ',').replace(/\\;/g, ';')
    if (key === 'SUMMARY') summary = value
    if (key === 'DESCRIPTION') description = value
    if (key === 'DTSTART') date = icsDate(value)
  }
  return out
}

function chatgptParts(content: unknown): string {
  if (!content || typeof content !== 'object') return ''
  const rec = content as { parts?: unknown; text?: unknown }
  if (Array.isArray(rec.parts)) {
    return rec.parts.map((p) => (typeof p === 'string' ? p : '')).filter(Boolean).join('\n')
  }
  return typeof rec.text === 'string' ? rec.text : ''
}

export function listAiConversations(raw: string): ConversationPreview[] {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as { conversations?: unknown }).conversations)
      ? ((data as { conversations: unknown[] }).conversations)
      : []
  const out: ConversationPreview[] = []
  for (const [index, row] of rows.entries()) {
    if (!row || typeof row !== 'object') continue
    const rec = row as Record<string, unknown>
    const chatgpt = rec.mapping && typeof rec.mapping === 'object'
    const claude = Array.isArray(rec.chat_messages) || Array.isArray(rec.messages)
    if (!chatgpt && !claude) continue
    const source: 'chatgpt' | 'claude' = claude && !chatgpt ? 'claude' : 'chatgpt'
    const title = String(rec.title ?? rec.name ?? `Conversation ${index + 1}`)
    const date =
      toIsoDate(typeof rec.create_time === 'number' || typeof rec.create_time === 'string' ? rec.create_time : null) ??
      toIsoDate(typeof rec.created_at === 'string' ? rec.created_at : null) ??
      toIsoDate(typeof rec.update_time === 'number' ? rec.update_time : null)
    const turns = chatgpt ? chatgptTurns(rec.mapping as Record<string, unknown>) : claudeTurns(rec)
    const memberText = turns.filter((t) => t.role === 'member').map((t) => t.text).join('\n\n')
    const transcript = turns.map((t) => `${t.role === 'member' ? 'You' : 'AI'}: ${t.text}`).join('\n\n')
    const preview = (memberText || transcript).slice(0, 220)
    if (!transcript.trim()) continue
    out.push({
      id: String(rec.id ?? rec.uuid ?? rec.conversation_id ?? index),
      title: clip(title, TITLE_MAX),
      date,
      source,
      preview,
      memberText: clipBody(memberText || 'A conversation brought in. The member turns were not labelled.'),
      transcript: clip(transcript, 60_000),
    })
    if (out.length >= CONVERSATION_LIST_MAX) break
  }
  return out
}

/** Walk a JSON array one object at a time so a large export is not parsed as one value. */
export function listAiConversationsIncremental(raw: string): {
  conversations: ConversationPreview[]
  truncated: boolean
} {
  const start = raw.indexOf('[')
  if (start < 0) return { conversations: listAiConversations(raw), truncated: false }
  const conversations: ConversationPreview[] = []
  let i = start + 1
  let truncated = false
  while (i < raw.length) {
    while (i < raw.length && /[\s,]/.test(raw[i] ?? '')) i++
    if (raw[i] === ']' || i >= raw.length) break
    if (raw[i] !== '{') {
      i++
      continue
    }
    const end = endOfJsonObject(raw, i)
    if (end < 0) break
    const slice = raw.slice(i, end + 1)
    const listed = listAiConversations(`[${slice}]`)
    if (listed[0]) {
      conversations.push({
        ...listed[0],
        id: listed[0].id === '0' ? `row-${conversations.length}` : listed[0].id,
      })
    }
    if (conversations.length >= CONVERSATION_LIST_MAX) {
      truncated = endOfJsonObject(raw, end + 1) > 0 || raw.slice(end + 1).includes('{')
      break
    }
    i = end + 1
  }
  return { conversations, truncated }
}

function endOfJsonObject(raw: string, start: number): number {
  let depth = 0
  let inString = false
  let escape = false
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i]
    if (inString) {
      if (escape) escape = false
      else if (ch === '\\') escape = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

function chatgptTurns(mapping: Record<string, unknown>): Array<{ role: 'member' | 'ai'; text: string }> {
  const nodes = Object.values(mapping)
    .map((node) => {
      if (!node || typeof node !== 'object') return null
      const message = (node as { message?: Record<string, unknown> }).message
      if (!message) return null
      const role = String((message.author as { role?: string } | undefined)?.role ?? '')
      const text = chatgptParts(message.content).trim()
      const time = typeof message.create_time === 'number' ? message.create_time : 0
      if (!text || role === 'system' || role === 'tool') return null
      return { role: role === 'user' ? ('member' as const) : ('ai' as const), text, time }
    })
    .filter((n): n is { role: 'member' | 'ai'; text: string; time: number } => Boolean(n))
    .sort((a, b) => a.time - b.time)
  return nodes.map(({ role, text }) => ({ role, text }))
}

function claudeTurns(rec: Record<string, unknown>): Array<{ role: 'member' | 'ai'; text: string }> {
  const messages = (Array.isArray(rec.chat_messages) ? rec.chat_messages : rec.messages) as unknown[]
  const turns: Array<{ role: 'member' | 'ai'; text: string }> = []
  for (const row of messages ?? []) {
    if (!row || typeof row !== 'object') continue
    const msg = row as Record<string, unknown>
    const sender = String(msg.sender ?? msg.role ?? '')
    const text = String(msg.text ?? msg.content ?? '').trim()
    if (!text) continue
    turns.push({
      role: sender === 'human' || sender === 'user' ? 'member' : 'ai',
      text,
    })
  }
  return turns
}

export function parseHistoryFile(params: {
  name: string
  text: string
  fallbackDate?: string | null
}): { pieces: ParsedPiece[]; conversations?: ConversationPreview[]; error?: string } {
  const name = params.name.toLowerCase()
  if (name.endsWith('.ics')) return { pieces: parseIcs(params.text) }
  if (name.endsWith('.csv')) return { pieces: parseCsv(params.text) }
  if (name.endsWith('.json')) {
    const listed = listAiConversationsIncremental(params.text)
    if (listed.conversations.length) return { pieces: [], conversations: listed.conversations }
    const dayOne = parseDayOne(params.text)
    if (dayOne.length) return { pieces: dayOne }
    return { pieces: [], error: 'That JSON did not look like Day One or a ChatGPT or Claude export.' }
  }
  if (name.endsWith('.md') || name.endsWith('.markdown')) {
    return { pieces: parseMarkdown(params.text, params.fallbackDate) }
  }
  return { pieces: parsePlainText(params.text, params.fallbackDate) }
}

export function conversationsToPieces(chosen: ConversationPreview[]): ParsedPiece[] {
  return chosen.map((c) => ({
    title: c.title,
    body: c.memberText,
    date: c.date,
    source: c.source,
    authorKind: 'ai' as const,
    transcript: c.transcript,
  }))
}
