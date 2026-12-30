'use client'

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { writeOraclePreseed } from '@/lib/oracle/preseed'
import { writeFocus } from '@/lib/oracle/focus'
import type { Focus } from '@/lib/context/select'
import { StelloquySharedChatProvider } from './StelloquySharedChat'

interface StelloquyContextValue {
  /** True when the drawer is on-screen. */
  open: boolean
  /** Open the drawer with no preseed (e.g. from ⌘K or the dock). */
  openDrawer: () => void
  /** Close the drawer. */
  closeDrawer: () => void
  /** Toggle. */
  toggleDrawer: () => void
  /** Write a pre-seed prompt to sessionStorage and open the drawer.
   *  OracleConversation consumes the pre-seed on mount and fires it as the
   *  first user message. */
  openWith: (prompt: string, focus?: Focus) => void
  /** Monotonic counter incremented every `openWith`. OracleConversation
   *  watches it to re-consume the sessionStorage preseed when the drawer is
   *  already mounted (no remount → useEffect with empty deps won't fire). */
  preseedNonce: number
  /** Entitlement — true for Planner+Oracle subscribers. Components use this
   *  to decide between the conversation drawer and the paid upgrade state. */
  hasOracleAccess: boolean
  /** When true, Stelloquy capture buttons use the journal memory redesign copy. */
  memoryDefaultsCaptureEnabled: boolean
}

const StelloquyContext = createContext<StelloquyContextValue | null>(null)

interface Props {
  children: ReactNode
  hasOracleAccess: boolean
  memoryDefaultsCaptureEnabled?: boolean
  /** When true, drawer and /oracle page share one useChat thread. */
  sharedConversationEnabled?: boolean
}

export function StelloquyProvider({
  children,
  hasOracleAccess,
  memoryDefaultsCaptureEnabled = false,
  sharedConversationEnabled = false,
}: Props) {
  const [open, setOpen] = useState(false)
  const [preseedNonce, setPreseedNonce] = useState(0)

  const openDrawer = useCallback(() => setOpen(true), [])
  const closeDrawer = useCallback(() => setOpen(false), [])
  const toggleDrawer = useCallback(() => setOpen((v) => !v), [])
  const openWith = useCallback((prompt: string, focus?: Focus) => {
    writeOraclePreseed(prompt)
    writeFocus(focus ?? null)
    setPreseedNonce((n) => n + 1)
    setOpen(true)
  }, [])

  const value = useMemo<StelloquyContextValue>(
    () => ({
      open,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      openWith,
      preseedNonce,
      hasOracleAccess,
      memoryDefaultsCaptureEnabled,
    }),
    [
      open,
      openDrawer,
      closeDrawer,
      toggleDrawer,
      openWith,
      preseedNonce,
      hasOracleAccess,
      memoryDefaultsCaptureEnabled,
    ],
  )

  const tree = <StelloquyContext.Provider value={value}>{children}</StelloquyContext.Provider>

  if (sharedConversationEnabled) {
    return <StelloquySharedChatProvider>{tree}</StelloquySharedChatProvider>
  }

  return tree
}

export function useStelloquy(): StelloquyContextValue {
  const ctx = useContext(StelloquyContext)
  if (!ctx) {
    throw new Error('useStelloquy must be used within <StelloquyProvider>')
  }
  return ctx
}
