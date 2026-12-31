import type { UIMessage } from 'ai'

const PREFIX = 'kiaros.stelloquy.thread.'

export function threadStorageKey(tradition?: string | null, shared = false): string {
  if (shared) return `${PREFIX}shared`
  return `${PREFIX}${tradition || 'default'}`
}

export function readPersistedThread(key: string): UIMessage[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.sessionStorage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((m): m is UIMessage => {
      return !!m && typeof m === 'object' && typeof (m as UIMessage).id === 'string' && Array.isArray((m as UIMessage).parts)
    })
  } catch {
    return []
  }
}

export function writePersistedThread(key: string, messages: UIMessage[]): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(key, JSON.stringify(messages))
  } catch {
    // Storage can be full or blocked. The live thread still works.
  }
}

export function threadHasToolParts(messages: UIMessage[]): boolean {
  return messages.some((message) => toolPartsOf(message).length > 0)
}

/** Keep flag-off chat as it is today: only persist a thread that used action cards. */
export function shouldPersistThread(key: string, messages: UIMessage[]): boolean {
  if (threadHasToolParts(messages)) return true
  if (typeof window === 'undefined') return false
  try {
    return window.sessionStorage.getItem(key) != null
  } catch {
    return false
  }
}

export function toolPartsOf(message: UIMessage): Array<Record<string, unknown>> {
  const parts = message.parts ?? []
  return parts.filter((part) => {
    const type = (part as { type?: string }).type ?? ''
    return type.startsWith('tool-') || type === 'dynamic-tool'
  }) as Array<Record<string, unknown>>
}
