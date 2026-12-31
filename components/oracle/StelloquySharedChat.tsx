'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { readPersistedThread, shouldPersistThread, threadStorageKey, writePersistedThread } from '@/lib/stelloquy-actions/persist'

export type StelloquySharedChatValue = {
  messages: UIMessage[]
  sendMessage: ReturnType<typeof useChat>['sendMessage']
  status: ReturnType<typeof useChat>['status']
  error: ReturnType<typeof useChat>['error']
  setMessages: ReturnType<typeof useChat>['setMessages']
}

const StelloquySharedChatContext = createContext<StelloquySharedChatValue | null>(null)

export function StelloquySharedChatProvider({ children }: { children: ReactNode }) {
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/oracle/chat',
        fetch: async (input, init) => fetch(input, init),
      }),
    [],
  )
  const persistKey = threadStorageKey(null, true)
  const { messages, sendMessage, status, error, setMessages } = useChat({ transport })
  const restored = useRef(false)

  useEffect(() => {
    const stored = readPersistedThread(persistKey)
    if (stored.length > 0) setMessages(stored)
    restored.current = true
    // Restore once for the shared drawer thread.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistKey])

  useEffect(() => {
    if (!restored.current || messages.length === 0) return
    if (!shouldPersistThread(persistKey, messages)) return
    writePersistedThread(persistKey, messages)
  }, [messages, persistKey])

  const value = useMemo(
    () => ({ messages, sendMessage, status, error, setMessages }),
    [messages, sendMessage, status, error, setMessages],
  )

  return (
    <StelloquySharedChatContext.Provider value={value}>{children}</StelloquySharedChatContext.Provider>
  )
}

export function useStelloquySharedChat(): StelloquySharedChatValue | null {
  return useContext(StelloquySharedChatContext)
}
