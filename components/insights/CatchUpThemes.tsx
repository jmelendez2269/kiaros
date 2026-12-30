'use client'
import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

/** Quietly asks for unread journal themes, a few batches per visit. */
export function CatchUpThemes({ wording = false }: { wording?: boolean }) {
  const router = useRouter()
  useEffect(() => {
    const key = 'kairos.themes.' + (wording ? 'w' : 't')
    try {
      if (Date.now() - Number(sessionStorage.getItem(key) ?? 0) < 10 * 60_000) return
      sessionStorage.setItem(key, String(Date.now()))
    } catch { return }
    let changed = false
    ;(async () => {
      for (let i = 0; i < 3; i++) {
        const res = await fetch('/api/insights/themes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wording }) })
        const json = await res.json().catch(() => null)
        if (!res.ok || !json?.success) break
        if (json.data.read || json.data.worded) changed = true
        if (json.data.read < 12 || wording) break
      }
    })().catch(() => {}).finally(() => { if (changed) router.refresh() })
  }, [router, wording])
  return null
}
