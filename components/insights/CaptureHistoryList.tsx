'use client'

import { useState } from 'react'
import Link from 'next/link'
import type { UIMessage } from 'ai'
import { MessagesSquare } from 'lucide-react'
import { journalMemoryCopy } from '@/lib/copy/journal-memory'
import { ThreadViewer } from '@/components/oracle/ThreadViewer'

export type OracleCaptureRow = {
  id: string
  captured_text: string
  source_role: string
  include_in_insights: boolean
  include_in_planner: boolean
  created_at: string
  thread_messages: unknown
  tradition: string | null
}

/** A journal draft from a saved moment: the words, and room to say what they stirred. Kept under the 500-character prompt cap. */
function journalFromCaptureHref(capture: OracleCaptureRow): string {
  const who = capture.source_role === 'user' ? 'I said to Stelloquy' : 'Stelloquy said'
  const words = capture.captured_text.replace(/\s+/g, ' ').trim()
  const quoted = words.length > 380 ? `${words.slice(0, 379).trimEnd()}…` : words
  return `/journal?${new URLSearchParams({ prompt: `${who}: “${quoted}” What does it stir now?` }).toString()}`
}

function truncate(value: string, max = 220) {
  return value.length <= max ? value : `${value.slice(0, max - 1)}...`
}

export function CaptureHistoryList({
  captures,
  memoryDefaultsEnabled = false,
}: {
  captures: OracleCaptureRow[]
  memoryDefaultsEnabled?: boolean
}) {
  const [viewing, setViewing] = useState<OracleCaptureRow | null>(null)

  return (
    <div className="channel-memory mt-5 space-y-3">
      {captures.length > 0 ? (
        captures.map((capture, index) => {
          const hasThread = Array.isArray(capture.thread_messages) && capture.thread_messages.length > 0
          return (
            <div key={capture.id} className="ih-entry channel-card relative overflow-hidden px-5 py-5 md:px-6" style={{ animationDelay: `${Math.min(index, 8) * 0.06}s` }}>
              <span aria-hidden className="pointer-events-none absolute -left-1 -top-6 select-none font-serif text-[6rem] leading-none" style={{ color: 'hsl(var(--channel) / 0.16)' }}>&ldquo;</span>
              <div className="relative flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-bone-muted/70">
                  <span className="channel-dot" style={{ background: 'hsl(var(--channel))', boxShadow: '0 0 8px hsl(var(--channel) / 0.7)' }} />
                  {capture.source_role === 'user' ? 'You said' : 'Stelloquy said'} ·{' '}
                  {new Date(capture.created_at).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
                <div className="flex flex-wrap gap-2">
                  {memoryDefaultsEnabled ? (
                    <span className="shell-pill">
                      {capture.include_in_insights || capture.include_in_planner
                        ? 'From Stelloquy'
                        : 'From Stelloquy · private'}
                    </span>
                  ) : (
                    <>
                      {capture.include_in_insights ? <span className="channel-pill">Insights</span> : null}
                      {capture.include_in_planner ? <span className="channel-pill">Planner</span> : null}
                      {!capture.include_in_insights && !capture.include_in_planner ? (
                        <span className="shell-pill">Saved</span>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
              <p className="relative mt-3 font-serif text-[1.05rem] leading-8 text-bone/90">{truncate(capture.captured_text, 220)}</p>
              {capture.include_in_insights && <a className="relative inline-block py-2 text-sm text-moss-200 underline" href={'/insights/connections?focus=capture:'+capture.id}>Explore connections →</a>}
              <div className="relative mt-4 flex flex-wrap items-center gap-2">
              <Link
                href={journalFromCaptureHref(capture)}
                className="ih-channel-btn inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[0.78rem] font-medium text-bone transition-colors"
              >
                Write about it in your journal →
              </Link>
              {hasThread ? (
                <button
                  type="button"
                  onClick={() => setViewing(capture)}
                  className="ih-channel-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[0.78rem] font-medium text-bone-muted transition-colors hover:text-bone"
                >
                  <MessagesSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  View conversation
                </button>
              ) : null}
              </div>
            </div>
          )
        })
      ) : (
        <div className="ih-entry channel-card px-5 py-6 text-sm leading-7 text-bone-muted">
          No Stelloquy captures yet. In a conversation, highlight the text you want to keep and use Capture, or save the
          full thread to revisit it here.
        </div>
      )}

      {viewing && Array.isArray(viewing.thread_messages) ? (
        <ThreadViewer
          messages={viewing.thread_messages as unknown as UIMessage[]}
          savedAt={viewing.created_at}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </div>
  )
}
