'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'

type Provider = 'anthropic' | 'openai'

interface BriefResult {
  provider: Provider
  modelId: string | null
  briefText: string | null
  error: string | null
  durationMs: number
  inputTokens: number
  outputTokens: number
}

interface Props {
  openAiModel: string
  defaultYear: number
  defaultMonth: number
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function providerName(provider: Provider, openAiModel: string): string {
  return provider === 'anthropic' ? 'Claude (claude-sonnet-4-6)' : `OpenAI (${openAiModel})`
}

function messageText(message: UIMessage): string {
  return message.parts
    .map((part) => (part.type === 'text' ? part.text : ''))
    .join('')
}

export function ModelTrialView({ openAiModel, defaultYear, defaultMonth }: Props) {
  // Blind by default: the two columns are "A" and "B", in a random order,
  // until you reveal which model wrote which.
  const [order, setOrder] = useState<[Provider, Provider]>(['anthropic', 'openai'])
  const [revealed, setRevealed] = useState(false)
  useEffect(() => {
    if (Math.random() < 0.5) setOrder(['openai', 'anthropic'])
  }, [])

  function label(provider: Provider): string {
    const letter = order.indexOf(provider) === 0 ? 'A' : 'B'
    return revealed ? `${letter} · ${providerName(provider, openAiModel)}` : letter
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setRevealed((value) => !value)}
          className="rounded-md border border-leather-400/60 bg-leather-500/15 px-3 py-1.5 text-sm hover:bg-leather-500/25"
        >
          {revealed ? 'Hide which model is which' : 'Reveal which model is which'}
        </button>
        <span className="text-xs text-muted-foreground">
          Columns are shuffled on each page load, so judge the writing before you reveal.
        </span>
      </div>

      <StelloquyComparison order={order} label={label} />
      <MonthBriefComparison
        order={order}
        label={label}
        defaultYear={defaultYear}
        defaultMonth={defaultMonth}
      />
    </div>
  )
}

function useProviderChat(provider: Provider) {
  const transport = useMemo(
    () => new DefaultChatTransport({ api: '/api/oracle/chat', headers: { 'X-Kiaros-Model': provider } }),
    [provider],
  )
  return useChat({ id: `model-trial-${provider}`, transport })
}

function StelloquyComparison({
  order,
  label,
}: {
  order: [Provider, Provider]
  label: (provider: Provider) => string
}) {
  const chats: Record<Provider, ReturnType<typeof useProviderChat>> = {
    anthropic: useProviderChat('anthropic'),
    openai: useProviderChat('openai'),
  }
  const [draft, setDraft] = useState('')
  const busy = Object.values(chats).some(
    (chat) => chat.status === 'submitted' || chat.status === 'streaming',
  )

  function send() {
    const text = draft.trim()
    if (!text || busy) return
    setDraft('')
    chats.anthropic.sendMessage({ text })
    chats.openai.sendMessage({ text })
  }

  function reset() {
    chats.anthropic.setMessages([])
    chats.openai.setMessages([])
  }

  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-xl">Stelloquy</h2>
        <button type="button" onClick={reset} className="text-xs text-muted-foreground hover:text-foreground">
          Start a new conversation
        </button>
      </div>
      <p className="text-sm text-muted-foreground">
        One message goes to both. Each model keeps its own thread, with the same system prompt, chart,
        Blueprint and journal recall.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {order.map((provider) => {
          const chat = chats[provider]
          return (
            <div key={provider} className="flex min-h-64 flex-col rounded-lg border border-border bg-card/80">
              <div className="border-b border-border px-4 py-2 text-sm font-medium">{label(provider)}</div>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm">
                {chat.messages.length === 0 && (
                  <p className="text-muted-foreground">Nothing asked yet.</p>
                )}
                {chat.messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      'whitespace-pre-wrap leading-relaxed',
                      message.role === 'user' ? 'text-leather-200' : 'text-foreground',
                    )}
                  >
                    {messageText(message)}
                  </div>
                ))}
                {chat.status === 'submitted' && <p className="text-muted-foreground">Thinking…</p>}
                {chat.error && (
                  <p className="text-red-300">This model could not answer: {chat.error.message}</p>
                )}
              </div>
            </div>
          )
        })}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          send()
        }}
        className="flex flex-col gap-2 sm:flex-row"
      >
        <textarea
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              send()
            }
          }}
          rows={2}
          placeholder="Ask both the same thing…"
          className="flex-1 resize-y rounded-md border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-ring"
        />
        <button
          type="submit"
          disabled={busy || !draft.trim()}
          className="rounded-md bg-leather-300 px-4 py-2 text-sm font-medium text-background disabled:opacity-50"
        >
          Send to both
        </button>
      </form>
    </section>
  )
}

function MonthBriefComparison({
  order,
  label,
  defaultYear,
  defaultMonth,
}: {
  order: [Provider, Provider]
  label: (provider: Provider) => string
  defaultYear: number
  defaultMonth: number
}) {
  const [year, setYear] = useState(defaultYear)
  const [month, setMonth] = useState(defaultMonth)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<BriefResult[] | null>(null)

  async function run() {
    setLoading(true)
    setError(null)
    setResults(null)
    try {
      const response = await fetch('/api/admin/model-trial/month-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year, month }),
      })
      const data = (await response.json()) as { results?: BriefResult[]; error?: string }
      if (!response.ok || !data.results) {
        setError(data.error ?? 'The comparison did not finish.')
        return
      }
      setResults(data.results)
    } catch {
      setError('The comparison did not finish. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-serif text-xl">Month brief</h2>
      <p className="text-sm text-muted-foreground">
        Both models get the identical prompt your real brief uses. Nothing is saved, and your existing
        brief is left alone.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={month}
          onChange={(event) => setMonth(Number(event.target.value))}
          className="rounded-md border border-border bg-background/60 px-2 py-1.5 text-sm"
        >
          {MONTHS.map((name, index) => (
            <option key={name} value={index + 1}>{name}</option>
          ))}
        </select>
        <input
          type="number"
          value={year}
          onChange={(event) => setYear(Number(event.target.value))}
          className="w-24 rounded-md border border-border bg-background/60 px-2 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={run}
          disabled={loading}
          className="rounded-md bg-leather-300 px-4 py-1.5 text-sm font-medium text-background disabled:opacity-50"
        >
          {loading ? 'Writing both…' : 'Write both briefs'}
        </button>
      </div>
      {error && <p className="text-sm text-red-300">{error}</p>}
      {results && (
        <div className="grid gap-4 md:grid-cols-2">
          {order.map((provider) => {
            const result = results.find((item) => item.provider === provider)
            if (!result) return null
            return (
              <div key={provider} className="rounded-lg border border-border bg-card/80">
                <div className="flex items-baseline justify-between gap-2 border-b border-border px-4 py-2">
                  <span className="text-sm font-medium">{label(provider)}</span>
                  <span className="text-xs text-muted-foreground">
                    {(result.durationMs / 1000).toFixed(1)}s · {result.inputTokens} in / {result.outputTokens} out
                  </span>
                </div>
                <div className="whitespace-pre-wrap px-4 py-3 text-sm leading-relaxed">
                  {result.briefText ?? (
                    <span className="text-red-300">This model could not write the brief: {result.error}</span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
