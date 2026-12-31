'use client'

import { useEffect, useState } from 'react'
import { FEATURE_ACCENT, K } from '@/components/almanac'
import { connectorCopy as copy, connectorFallbackPrompt } from '@/lib/connector/copy'

const ACCENT = FEATURE_ACCENT.insights
const button =
  'inline-flex items-center justify-center gap-2 rounded-full border border-leather-300/40 px-4 py-3 text-sm text-leather-200 hover:bg-leather-300/10 disabled:opacity-50'
const primary = button + ' bg-leather-300 !text-stone-950 hover:!bg-leather-200'

type TokenRow = { id: string; token_prefix: string; created_at: string; revoked_at: string | null }

export function ConnectorPanel() {
  const [available, setAvailable] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [tokens, setTokens] = useState<TokenRow[]>([])
  const [fresh, setFresh] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const prompt = connectorFallbackPrompt(origin || '')

  async function load() {
    const res = await fetch('/api/connector', { cache: 'no-store' })
    if (res.status === 404) return
    if (!res.ok) {
      setAvailable(true)
      setError(copy.errors.save)
      return
    }
    const data = (await res.json()) as { enabled: boolean; tokens: TokenRow[] }
    setAvailable(true)
    setEnabled(data.enabled)
    setTokens(data.tokens)
  }

  useEffect(() => {
    void load()
  }, [])

  if (!available) return null

  async function post(body: unknown) {
    setError(null)
    const res = await fetch('/api/connector', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = (await res.json().catch(() => ({}))) as { error?: string; token?: string; enabled?: boolean }
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : copy.errors.save)
      return null
    }
    await load()
    return data
  }

  return (
    <section className="grid gap-3 rounded-2xl border border-border p-5" style={{ background: K.bg2 }}>
      <h2 className="font-display text-2xl">{copy.title}</h2>
      <p className="text-sm" style={{ color: K.inkDim }}>
        {copy.lede}
      </p>
      <p className="text-sm" style={{ color: K.inkDim }}>
        {copy.chatgpt}
      </p>
      <p className="text-sm">
        {copy.addressLabel}: <code>{origin}/api/mcp</code>
      </p>
      <p className="text-sm" style={{ color: K.inkDim }}>
        {copy.tokenPath}
      </p>
      {error ? (
        <p role="alert" className="text-sm text-red-100">
          {error}
        </p>
      ) : null}
      <p className="text-sm" style={{ color: ACCENT.hi }}>
        {enabled ? copy.switchOn : copy.switchOff}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={primary}
          onClick={() => void post({ op: 'enable', enabled: !enabled })}
        >
          {enabled ? copy.turnOff : copy.turnOn}
        </button>
        <button type="button" className={button} disabled={!enabled} onClick={() => void post({ op: 'mint' }).then((d) => d?.token && setFresh(d.token))}>
          {copy.makeToken}
        </button>
      </div>
      {fresh ? (
        <p className="break-all rounded-xl border border-border p-3 text-sm">
          {copy.tokenOnce}
          <br />
          <code>{fresh}</code>
        </p>
      ) : null}
      <ul className="grid gap-2 text-sm">
        {tokens.map((token) => (
          <li key={token.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {token.token_prefix}… {token.revoked_at ? 'revoked' : 'active'}
            </span>
            {!token.revoked_at ? (
              <button type="button" className={button} onClick={() => void post({ op: 'revoke', id: token.id })}>
                {copy.revoke}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="grid gap-2">
        <h3 className="font-display text-xl">{copy.promptTitle}</h3>
        <p className="text-sm" style={{ color: K.inkDim }}>
          {copy.promptHelp}
        </p>
        <textarea className="block w-full rounded-xl border border-border bg-stone-950 px-3 py-3 text-sm text-bone" rows={4} readOnly value={prompt} />
        <button
          type="button"
          className={button + ' self-start'}
          onClick={() => {
            void navigator.clipboard.writeText(prompt)
            setCopied(true)
          }}
        >
          {copied ? 'Copied' : 'Copy the prompt'}
        </button>
      </div>
    </section>
  )
}
