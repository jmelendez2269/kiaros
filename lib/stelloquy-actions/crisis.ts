const CRISIS_PATTERNS: RegExp[] = [
  /\bkill myself\b/i,
  /\bkilling myself\b/i,
  /\bend my life\b/i,
  /\bending my life\b/i,
  /\bend it all\b/i,
  /\bwant to die\b/i,
  /\bwish i (was|were) dead\b/i,
  /\bdon'?t want to (live|be alive|exist)\b/i,
  /\bdo not want to (live|be alive|exist)\b/i,
  /\bno reason to (live|go on)\b/i,
  /\bbetter off dead\b/i,
  /\bsuicid/i,
  /\bself[- ]harm\b/i,
  /\bhurt myself\b/i,
  /\bcut myself\b/i,
  /\boverdose\b/i,
  /\bdon'?t want to be here\b/i,
  /\bwant to disappear\b/i,
  /\bwish i (could|would) disappear\b/i,
  /\bnot want to (be here|go on|wake up)\b/i,
  /\bcan'?t go on\b/i,
  /\bcannot go on\b/i,
]

/** True when a member message looks like a crisis, so planning tools stay off. */
export function isCrisisMessage(text: string): boolean {
  const value = text.trim()
  if (!value) return false
  return CRISIS_PATTERNS.some((pattern) => pattern.test(value))
}

export function threadHasCrisis(texts: readonly string[]): boolean {
  return texts.some((text) => isCrisisMessage(text))
}

export function userTextsFromMessages(messages: ReadonlyArray<{ role?: string; parts?: Array<{ type?: string; text?: string }> }>): string[] {
  return messages.flatMap((message) => {
    if (message.role !== 'user' || !Array.isArray(message.parts)) return []
    const text = message.parts.filter((part) => part.type === 'text' && typeof part.text === 'string').map((part) => part.text).join(' ')
    return text ? [text] : []
  })
}
