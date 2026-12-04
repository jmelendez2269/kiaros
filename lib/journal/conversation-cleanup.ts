import type { ConversationTurn } from '@/lib/journal/reading-import'

/**
 * Cleans a pasted conversation and splits it into turns without changing a
 * word of what was said. It only removes interface text the other app copies
 * along with the conversation ("Copy", "Thought for 8s", the disclaimer) and
 * splits on speaker labels ("You said:", "ChatGPT said:", "Me: ...").
 *
 * When no labels are found it returns one turn with role "unknown"; the server
 * can then ask a model to say where the speaker changes (see
 * conversation-segmenter), still without rewording anything.
 */

export type CleanupMode = 'headers' | 'inline' | 'none'

export type CleanedConversation = {
  turns: ConversationTurn[]
  mode: CleanupMode
}

/** Whole lines the ChatGPT, Claude and Gemini apps copy along with a conversation. */
const NOISE_EXACT = new Set(
  [
    'copy',
    'copy code',
    'copied',
    'edit',
    'edit message',
    'share',
    'regenerate',
    'retry',
    'read aloud',
    'good response',
    'bad response',
    'more actions',
    'sources',
    'memory updated',
    'updated saved memory',
    'saved memory full',
    'uploaded image',
    'uploaded an image',
    'image',
    'is this conversation helpful so far?',
    'message chatgpt',
    'ask anything',
    'show thinking',
    'show drafts',
    'thinking',
    'analysis paused',
    'searching the web',
  ].map((line) => line.toLowerCase()),
)

const NOISE_PATTERNS: RegExp[] = [
  /^thought for .{1,40}$/i,
  /^reasoned for .{1,40}$/i,
  /^searched (the web|\d+ sites?)$/i,
  /^chatgpt can make mistakes.*$/i,
  /^claude can make mistakes.*$/i,
  /^gemini (can|may) (make mistakes|display inaccurate).*$/i,
  /^\d+\s*\/\s*\d+$/, // branch counters such as "2/2"
]

const HEADER_MEMBER = /^(you|i|me) said\s*:?$/i
const HEADER_OTHER = /^(chatgpt|gemini|claude|copilot|the ai|ai|assistant) said\s*:?$/i
const BARE_MEMBER = /^(you|me)$/i
const BARE_OTHER = /^(chatgpt|gemini|claude|copilot|assistant)$/i
const INLINE_MEMBER = /^(you|me|user|i)\s*:\s*(\S.*)$/i
const INLINE_OTHER = /^(chatgpt|assistant|ai|gemini|claude|copilot|gpt[-\s]?[\w.]+)\s*:\s*(\S.*)$/i

function isNoise(line: string): boolean {
  const trimmed = line.trim()
  if (!trimmed) return false
  if (NOISE_EXACT.has(trimmed.toLowerCase())) return true
  return NOISE_PATTERNS.some((pattern) => pattern.test(trimmed))
}

function tidy(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function pushTurn(turns: ConversationTurn[], role: ConversationTurn['role'], lines: string[]) {
  const text = tidy(lines.join('\n'))
  if (!text) return
  const last = turns[turns.length - 1]
  if (last && last.role === role) {
    last.text = `${last.text}\n\n${text}`
    return
  }
  turns.push({ role, text })
}

export function normalizePaste(raw: string): string[] {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/[​-‍﻿]/g, '')
    .split('\n')
    .filter((line) => !isNoise(line))
}

function headerRole(line: string): ConversationTurn['role'] | null {
  const trimmed = line.trim()
  if (HEADER_MEMBER.test(trimmed) || BARE_MEMBER.test(trimmed)) return 'member'
  if (HEADER_OTHER.test(trimmed) || BARE_OTHER.test(trimmed)) return 'other'
  return null
}

function inlineRole(line: string): { role: ConversationTurn['role']; rest: string } | null {
  const trimmed = line.trim()
  const member = INLINE_MEMBER.exec(trimmed)
  if (member) return { role: 'member', rest: member[2] }
  const other = INLINE_OTHER.exec(trimmed)
  if (other) return { role: 'other', rest: other[2] }
  return null
}

export function cleanConversation(raw: string): CleanedConversation {
  const lines = normalizePaste(raw)

  // Labels on their own line ("You said:" / "ChatGPT said:") are what a
  // select-all copy from chatgpt.com produces. Use them only when both sides
  // appear, so a stray "You" inside a message can't split the conversation.
  const headerRoles = lines.map(headerRole)
  const headerMembers = headerRoles.filter((role) => role === 'member').length
  const headerOthers = headerRoles.filter((role) => role === 'other').length
  const strictHeaders = lines.filter((line) => HEADER_MEMBER.test(line.trim()) || HEADER_OTHER.test(line.trim())).length

  if (headerMembers >= 1 && headerOthers >= 1 && (strictHeaders >= 2 || headerMembers + headerOthers >= 4)) {
    const turns: ConversationTurn[] = []
    let role: ConversationTurn['role'] = 'unknown'
    let buffer: string[] = []
    lines.forEach((line, index) => {
      const next = headerRoles[index]
      if (next) {
        pushTurn(turns, role, buffer)
        role = next
        buffer = []
      } else {
        buffer.push(line)
      }
    })
    pushTurn(turns, role, buffer)
    return { turns, mode: 'headers' }
  }

  // "Me: ..." / "ChatGPT: ..." at the start of a line, as people often type
  // or as some exports write it.
  const inline = lines.map(inlineRole)
  const inlineMembers = inline.filter((match) => match?.role === 'member').length
  const inlineOthers = inline.filter((match) => match?.role === 'other').length
  if (inlineMembers >= 1 && inlineOthers >= 1) {
    const turns: ConversationTurn[] = []
    let role: ConversationTurn['role'] = 'unknown'
    let buffer: string[] = []
    lines.forEach((line, index) => {
      const match = inline[index]
      if (match) {
        pushTurn(turns, role, buffer)
        role = match.role
        buffer = [match.rest]
      } else {
        buffer.push(line)
      }
    })
    pushTurn(turns, role, buffer)
    return { turns, mode: 'inline' }
  }

  const text = tidy(lines.join('\n'))
  return { turns: text ? [{ role: 'unknown', text }] : [], mode: 'none' }
}

/**
 * Splits cleaned lines at the given line numbers, as the segmenter decides.
 * Lines are copied, never changed. Returns null when the boundaries don't make
 * sense, so the caller keeps the single block.
 */
export function splitAtBoundaries(
  lines: string[],
  boundaries: { startLine: number; speaker: 'member' | 'other' }[],
): ConversationTurn[] | null {
  if (boundaries.length === 0) return null
  const sorted = [...boundaries].sort((a, b) => a.startLine - b.startLine)
  for (let i = 0; i < sorted.length; i++) {
    const { startLine } = sorted[i]
    if (!Number.isInteger(startLine) || startLine < 1 || startLine > lines.length) return null
    if (i > 0 && startLine === sorted[i - 1].startLine) return null
  }
  const turns: ConversationTurn[] = []
  if (sorted[0].startLine > 1) pushTurn(turns, 'unknown', lines.slice(0, sorted[0].startLine - 1))
  sorted.forEach((boundary, i) => {
    const end = i + 1 < sorted.length ? sorted[i + 1].startLine - 1 : lines.length
    pushTurn(turns, boundary.speaker, lines.slice(boundary.startLine - 1, end))
  })
  return turns.length > 0 ? turns : null
}
