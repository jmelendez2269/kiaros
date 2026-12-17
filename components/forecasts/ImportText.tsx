'use client'
import { useState } from 'react'
import { tagsIn } from '@/lib/forecasts/compare'
import { FileUp } from 'lucide-react'
export function ImportText({
  initial = '',
  pending,
}: {
  initial?: string
  pending: (busy: boolean) => void
}) {
  const [value, set] = useState(initial),
    [issue, warn] = useState(''),
    [busy, wait] = useState(false)
  async function load(file: File) {
    warn('')
    if (value.trim() && !confirm('Replace the text in this draft with the selected file?')) return
    wait(true)
    pending(true)
    try {
      if (file.size > 8000000) throw Error('Choose a file smaller than 8 MB.')
      let text = ''
      if (/\.pdf$/i.test(file.name)) {
        const body = new FormData()
        body.set('file', file)
        const response = await fetch('/api/forecasts/extract', { method: 'POST', body })
        if (!response.ok) throw Error('Could not read this PDF. Try pasting the forecast text.')
        text = (await response.json()).text
      } else if (/\.(txt|md|srt|vtt)$/i.test(file.name)) text = await file.text()
      else throw Error('Choose PDF, TXT, Markdown, SRT or VTT.')
      if (!text.trim() || text.includes('\0'))
        throw Error('No readable text found. For scans, paste the text instead.')
      if (text.length > 120000)
        throw Error('This forecast exceeds 120,000 characters. Paste a shorter section.')
      set(text)
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Could not read the file.')
    } finally {
      wait(false)
      pending(false)
    }
  }
  const themes = [...tagsIn(value, true)].slice(0, 12)
  return (
    <section className="grid min-w-0 gap-3 rounded-2xl border border-leather-300/30 bg-leather-300/5 p-4 sm:col-span-2">
      <label className="grid gap-2 text-sm">
        <span className="flex items-center gap-2 text-leather-200">
          <FileUp size={17} />
          {busy ? 'Reading file…' : 'Upload a transcript or forecast'}
        </span>
        <input
          type="file"
          disabled={busy}
          className="w-full min-w-0 text-xs file:mr-2 file:rounded-xl file:border file:border-white/20 file:p-3"
          accept=".pdf,.txt,.md,.srt,.vtt"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void load(f)
            e.target.value = ''
          }}
        />
        <span className="text-xs text-bone-muted">Text PDF, TXT, Markdown, SRT or VTT · 8 MB max</span>
      </label>
      {issue && (
        <p role="alert" className="text-amber-200">
          {issue}
        </p>
      )}
      <label className="text-sm">
        Paste or check the forecast text
        <textarea
          name="note"
          required
          disabled={busy}
          value={value}
          onChange={(e) => {
            set(e.target.value)
            warn('')
          }}
          className="mt-2 block w-full rounded-xl border border-border bg-stone-950 p-3"
          rows={value ? 6 : 3}
          placeholder="Paste the astrologer’s forecast here…"
        />
      </label>
      {value.length > 120000 && <p role="alert">Please shorten to 120,000 characters before saving.</p>}
      {!!themes.length && (
        <div className="flex flex-wrap gap-2 text-xs" aria-live="polite">
          Topics found by keywords{' '}
          {themes.map((t) => (
            <span className="text-moss-200" key={t}>
              #{t}
            </span>
          ))}
        </div>
      )}
      <p className="text-xs text-bone-muted">
        Only the text is saved with this forecast. Your reflection comes later. PDFs are read on the server.
        No AI service receives your file.
      </p>
    </section>
  )
}
