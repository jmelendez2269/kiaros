'use client'
import { useState } from 'react'
import { INPUT_CLASS } from './client'

export type KeptFile = { name: string; file: File }

/** Paste a transcript or upload a file. Uploaded files are kept with the forecast. */
export function TranscriptInput({
  value,
  onChange,
  files = [],
  onFiles,
  video = true,
}: {
  value: string
  onChange: (v: string) => void
  files?: KeptFile[]
  onFiles?: (files: KeptFile[]) => void
  video?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load(file: File) {
    setError('')
    setBusy(true)
    try {
      if (file.size > 8_000_000) throw Error('Choose a file smaller than 8 MB.')
      let text = ''
      if (/\.pdf$/i.test(file.name)) {
        const body = new FormData()
        body.set('file', file)
        const res = await fetch('/api/forecasts/extract', { method: 'POST', body })
        if (res.ok) text = (await res.json()).text ?? ''
      } else if (/\.(txt|md|srt|vtt)$/i.test(file.name)) {
        text = await file.text()
      } else if (!/\.(png|jpe?g|webp|docx)$/i.test(file.name)) {
        throw Error('Choose a PDF, Word file, image, or a TXT, Markdown, SRT or VTT file.')
      }
      if (text.includes('\0')) throw Error('No readable text found in that file.')
      if (text.trim()) onChange(text)
      else if (!/\.(png|jpe?g|webp|docx|pdf)$/i.test(file.name)) throw Error('No readable text found in that file.')
      if (files.length >= 5) throw Error('This forecast can keep five files.')
      onFiles?.([...files, { name: file.name, file }])
      if (!text.trim()) setError('The file will be kept. Paste the words if you want its topics placed across your year.')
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
        placeholder="Paste the transcript or forecast here…" className={`${INPUT_CLASS} text-sm`} />
      <label className="grid gap-1 text-sm text-bone-muted">
        {busy ? 'Reading file…' : 'Or upload a PDF, handout, image, or text file'}
        <input type="file" accept=".txt,.md,.srt,.vtt,.pdf,.docx,.png,.jpg,.jpeg,.webp" disabled={busy}
          className="w-full min-w-0 text-xs file:mr-2 file:rounded-xl file:border file:border-white/20 file:bg-transparent file:p-2 file:text-bone"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = '' }} />
      </label>
      {files.length > 0 && (
        <ul className="grid gap-1 text-sm text-bone">
          {files.map((item, index) => (
            <li key={`${item.name}-${index}`} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">{item.name}</span>
              <button type="button" className="text-xs text-bone-muted underline" onClick={() => onFiles?.(files.filter((_, i) => i !== index))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="text-sm text-amber-200">{error}</p>}
      <p className="text-xs leading-5 text-bone-muted/80">
        The file and the words stay with this forecast, credited to the person who made them. Only you see them. An AI model reads the text once to place the topics.
      </p>
    </div>
  )
}
