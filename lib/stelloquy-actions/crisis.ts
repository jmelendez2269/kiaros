const CRISIS_PATTERNS: RegExp[] = [
  /\bkill myself\b/i,
  /\bkilling myself\b/i,
  /\bend my life\b/i,
  /\bwant to die\b/i,
  /\bwish i (was|were) dead\b/i,
  /\bsuicid/i,
  /\bself[- ]harm\b/i,
  /\bhurt myself\b/i,
  /\bcut myself\b/i,
  /\bno reason to live\b/i,
  /\bbetter off dead\b/i,
  /\boverdose\b/i,
  /\bdon'?t want to be here\b/i,
]

/** True when the latest member message looks like a crisis, so planning tools stay off. */
export function isCrisisMessage(text: string): boolean {
  const value = text.trim()
  if (!value) return false
  return CRISIS_PATTERNS.some((pattern) => pattern.test(value))
}
