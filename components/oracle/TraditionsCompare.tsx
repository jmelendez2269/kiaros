'use client'

import { useState } from 'react'
import { ACTION_COPY } from '@/lib/stelloquy-actions/copy'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Frame } from '@/components/almanac/Frame'

const TRADITIONS = [
  { id: 'traditional', label: 'Traditional / Hellenistic' },
  { id: 'psychological', label: 'Psychological / modern' },
  { id: 'evolutionary', label: 'Evolutionary' },
  { id: 'karmic', label: 'Karmic' },
  { id: 'synthesis', label: 'Synthesis' },
] as const

type TraditionId = (typeof TRADITIONS)[number]['id']

export function TraditionsCompare() {
  const [question, setQuestion] = useState('')
  const [left, setLeft] = useState<TraditionId>('traditional')
  const [right, setRight] = useState<TraditionId>('psychological')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{
    left: { label: string; text: string }
    right: { label: string; text: string }
  } | null>(null)

  async function ask() {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/oracle/traditions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, left, right }),
      })
      const payload = await response.json() as {
        error?: string
        left?: { label: string; text: string }
        right?: { label: string; text: string }
      }
      if (!response.ok || !payload.left || !payload.right) {
        throw new Error(payload.error || 'The readings could not be written.')
      }
      setResult({ left: payload.left, right: payload.right })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The readings could not be written.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-sm leading-7 text-bone-muted">{ACTION_COPY.traditionsLede}</p>
      <p className="text-xs text-bone-muted">{ACTION_COPY.traditionsUsage}</p>
      <label className="block text-sm text-bone">
        Question
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={3}
          className="mt-2 w-full rounded-xl border border-white/15 bg-stone-950/70 px-3 py-2 text-sm text-bone"
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-bone">
          Left tradition
          <select value={left} onChange={(e) => setLeft(e.target.value as TraditionId)} className="mt-2 w-full rounded-xl border border-white/15 bg-stone-950/70 px-3 py-2 text-sm">
            {TRADITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label className="text-sm text-bone">
          Right tradition
          <select value={right} onChange={(e) => setRight(e.target.value as TraditionId)} className="mt-2 w-full rounded-xl border border-white/15 bg-stone-950/70 px-3 py-2 text-sm">
            {TRADITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
      </div>
      <button
        type="button"
        disabled={busy || question.trim().length < 4 || left === right}
        onClick={ask}
        className="rounded-full bg-leather-300 px-5 py-2 text-sm font-semibold text-stone-950 disabled:opacity-50"
      >
        {busy ? 'Writing both readings' : 'Ask both traditions'}
      </button>
      {error ? <p role="alert" className="rounded-xl border border-red-500/30 bg-red-950/25 p-3 text-sm text-red-100">{error}</p> : null}
      {result ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[result.left, result.right].map((col) => (
            <Frame key={col.label} feature="stelloquy" padding={18}>
              <p className="text-xs font-semibold" style={{ color: FEATURE_ACCENT.stelloquy.hi }}>{col.label}</p>
              <p className="mt-1 text-[0.7rem] uppercase tracking-wide text-bone-muted">{ACTION_COPY.aiWritten}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-bone">{col.text}</p>
            </Frame>
          ))}
        </div>
      ) : null}
      <p className="text-xs leading-6 text-bone-muted">{ACTION_COPY.humanAstrologer}</p>
    </div>
  )
}
