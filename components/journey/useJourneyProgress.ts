'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  localJourneyKey,
  newestRecord,
  parseRecord,
  type JourneyData,
  type JourneyRecord,
  type JourneySnapshot,
} from '@/lib/journey/progress'

export function readLocal(owner: string, journey: string): JourneyRecord | null {
  try {
    return parseRecord(window.localStorage.getItem(localJourneyKey(owner, journey)))
  } catch {
    return null
  }
}

export function writeLocal(owner: string, journey: string, data: JourneyData) {
  try {
    window.localStorage.setItem(localJourneyKey(owner, journey), JSON.stringify({ data, savedAt: new Date().toISOString() }))
  } catch {
    // Private browsing: the draft lasts for this visit.
  }
}

export function pushRemote(journey: string, data: JourneyData): Promise<boolean> {
  return fetch('/api/journey', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ journey, data }),
    keepalive: true,
  }).then((r) => r.ok, () => false)
}

/**
 * Restores a draft once, then keeps `data` saved: at once in the browser and,
 * when the account can hold it, shortly after on the account.
 * Pass `data: null` to hold off saving.
 */
export function useJourneyProgress({ owner, journey, snapshot, data, onRestore }: {
  owner: string
  journey: string
  snapshot: JourneySnapshot
  data: JourneyData | null
  onRestore: (data: JourneyData) => void
}) {
  const [ready, setReady] = useState(false)
  const restore = useRef(onRestore)
  const remote = useRef(snapshot.stored)
  const pending = useRef<JourneyData | null>(null)
  const timer = useRef<number | null>(null)
  const cleared = useRef(false)
  const [where, setWhere] = useState<'account' | 'device'>(snapshot.stored ? 'account' : 'device')

  useEffect(() => {
    const record = newestRecord(snapshot.record, readLocal(owner, journey))
    if (record) restore.current(record.data)
    setReady(true)
    // Restored once per visit; a server refresh must not overwrite what is being typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const flush = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    const next = pending.current
    pending.current = null
    if (!next || !remote.current || cleared.current) return
    void pushRemote(journey, next).then((ok) => setWhere(ok ? 'account' : 'device'))
  }, [journey])

  const serial = data ? JSON.stringify(data) : null
  useEffect(() => {
    if (!ready || serial === null || cleared.current) return
    const next = JSON.parse(serial) as JourneyData
    writeLocal(owner, journey, next)
    if (!remote.current) return
    pending.current = next
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, 900)
  }, [ready, serial, owner, journey, flush])

  useEffect(() => {
    window.addEventListener('pagehide', flush)
    return () => {
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  const clear = useCallback(async () => {
    cleared.current = true
    pending.current = null
    if (timer.current) window.clearTimeout(timer.current)
    try {
      window.localStorage.removeItem(localJourneyKey(owner, journey))
    } catch {
      // Nothing was stored.
    }
    if (remote.current) await fetch(`/api/journey?journey=${encodeURIComponent(journey)}`, { method: 'DELETE' }).catch(() => null)
  }, [owner, journey])

  return { ready, where, flush, clear }
}
