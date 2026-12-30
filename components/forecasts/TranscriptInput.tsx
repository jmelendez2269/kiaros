'use client'
import { useState } from 'react'
import { INPUT_CLASS } from './client'

/** Paste a transcript or upload a file, with short steps for copying from YouTube. */
export function TranscriptInput({ value, onChange, video = true }: { value: string; onChange: (v: string) => void; video?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load(file: File) {
    setError('')
    setBusy(true)
    try {
      if (file.size > 8_000_000) throw Error('Choose a file smaller than 8 MB.')
      let text: string
      if (/\.pdf$/i.test(file.name)) {
        const body = new FormData()
        body.set('file', file)
        const res = await fetch('/api/forecasts/extract', { method: 'POST', body })
        if (!res.ok) throw Error('Could not read this PDF. Try pasting the text.')
        text = (await res.json()).text
      } else if (/\.(txt|md|srt|vtt)$/i.test(file.name)) text = await file.text()
      else throw Error('Choose a TXT, Markdown, SRT, VTT or PDF file.')
      if (!text.trim() || text.includes('\0')) throw Error('No readable text found in that file.')
      onChange(text)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read the file.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="grid min-w-0 gap-3">
      {video && (
        <ol className="list-decimal space-y-1 pl-5 text-sm leading-6 text-bone-muted">
          <li>Open the video on YouTube in a computer browser and expand its description.</li>
          <li>Choose <span className="text-bone">Show transcript</span>.</li>
          <li>Select all of the transcript, copy it and paste it below. Times are optional.</li>
        </ol>
      )}
      <textarea aria-label="Transcript" rows={6} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder="Paste the transcript here…" className={`${INPUT_CLASS} text-sm`} />
      <label className="grid gap-1 text-sm text-bone-muted">
        {busy ? 'Reading file…' : 'Or upload a file (TXT, Markdown, SRT, VTT, PDF)'}
        <input type="file" accept=".txt,.md,.srt,.vtt,.pdf" disabled={busy}
          className="w-full min-w-0 text-xs file:mr-2 file:rounded-xl file:border file:border-white/20 file:bg-transparent file:p-2 file:text-bone"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = '' }} />
      </label>
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
      <p className="text-xs leading-5 text-bone-muted/80">
        AI reads this once to note each topic and the gist of the astrologer&apos;s take. Kairos doesn&apos;t keep the pasted text, and only you see your forecasts.
      </p>
    </div>
  )
}
