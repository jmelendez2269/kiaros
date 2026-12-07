'use client'

import { useEffect, useState, type CSSProperties } from 'react'
import { featureAccentVars } from '@/components/almanac/feature-tones'
import { CHATGPT_MEMORY_PROMPT, memoryImportCopy as copy } from '@/lib/copy/memory-import'
import {
  MAX_MEMORY_CHARS,
  MAX_PASTE_CHARS,
  type ExtractedMemory,
  type ImportedMemory,
} from '@/lib/memory-import/types'

type Draft = ExtractedMemory & { key: number; include: boolean }
type Step = 'idle' | 'paste' | 'review'

// This card belongs to Stelloquy, so it wears Stelloquy's colour wherever it sits.
const STELLOQUY_SCOPE = featureAccentVars('stelloquy') as CSSProperties

async function readError(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: unknown }
  return typeof data.error === 'string' ? data.error : fallback
}

export function MemoryImportPanel() {
  const [available, setAvailable] = useState(false)
  const [hasOracleAccess, setHasOracleAccess] = useState(false)
  const [memories, setMemories] = useState<ImportedMemory[]>([])
  const [step, setStep] = useState<Step>('idle')
  const [pasted, setPasted] = useState('')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editText, setEditText] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const res = await fetch('/api/memory-import', { cache: 'no-store' })
        if (res.status === 404) return // feature off: show nothing
        if (!res.ok) {
          if (!cancelled) {
            setAvailable(true)
            setError(await readError(res, copy.errors.couldNotLoad))
          }
          return
        }
        const data = (await res.json()) as { memories: ImportedMemory[]; hasOracleAccess: boolean }
        if (cancelled) return
        setAvailable(true)
        setMemories(data.memories)
        setHasOracleAccess(data.hasOracleAccess)
      } catch {
        if (!cancelled) setError(copy.errors.couldNotLoad)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  if (!available) return null
  // Members without Stelloquy only see this card if they have something to manage.
  if (!hasOracleAccess && memories.length === 0 && !error) return null

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(CHATGPT_MEMORY_PROMPT)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  async function readPaste() {
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await fetch('/api/memory-import/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: pasted }),
      })
      if (!res.ok) throw new Error(await readError(res, copy.errors.couldNotSave))
      const data = (await res.json()) as { items: ExtractedMemory[] }
      if (data.items.length === 0) {
        setError(copy.nothingFound)
        return
      }
      setDrafts(data.items.map((item, key) => ({ ...item, key, include: false })))
      setPasted('') // the pasted text is not needed past this point
      setStep('review')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : copy.errors.couldNotSave)
    } finally {
      setBusy(false)
    }
  }

  function updateDraft(key: number, patch: Partial<Draft>) {
    setDrafts((current) => current.map((d) => (d.key === key ? { ...d, ...patch } : d)))
  }

  function tickAll() {
    setDrafts((current) => current.map((d) => (d.sensitive ? d : { ...d, include: true })))
  }

  async function saveDrafts() {
    const kept = drafts.filter((d) => d.include && d.body.trim())
    if (kept.length === 0) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/memory-import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: kept.map((d) => ({
            body: d.body.trim(),
            category: d.category,
            sensitive: d.sensitive,
            include_in_stelloquy: true,
          })),
        }),
      })
      if (!res.ok) throw new Error(await readError(res, copy.errors.couldNotSave))
      const list = await fetch('/api/memory-import', { cache: 'no-store' })
      if (list.ok) {
        const data = (await list.json()) as { memories: ImportedMemory[] }
        setMemories(data.memories)
      }
      setNotice(copy.savedNote(kept.length))
      setDrafts([])
      setStep('idle')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : copy.errors.couldNotSave)
    } finally {
      setBusy(false)
    }
  }

  async function patchMemory(id: string, patch: { body?: string; include_in_stelloquy?: boolean }) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/memory-import/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      if (!res.ok) throw new Error(await readError(res, copy.errors.couldNotSave))
      const data = (await res.json()) as { memory: ImportedMemory }
      setMemories((current) => current.map((m) => (m.id === id ? data.memory : m)))
      setEditingId(null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : copy.errors.couldNotSave)
    } finally {
      setBusy(false)
    }
  }

  async function deleteMemory(id: string) {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/memory-import/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(await readError(res, copy.errors.couldNotSave))
      setMemories((current) => current.filter((m) => m.id !== id))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : copy.errors.couldNotSave)
    } finally {
      setBusy(false)
    }
  }

  async function deleteAll() {
    if (!window.confirm(copy.deleteAllConfirm)) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/memory-import', { method: 'DELETE' })
      if (!res.ok) throw new Error(await readError(res, copy.errors.couldNotSave))
      setMemories([])
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : copy.errors.couldNotSave)
    } finally {
      setBusy(false)
    }
  }

  const keptCount = drafts.filter((d) => d.include && d.body.trim()).length
  const buttonPrimary =
    'min-h-10 rounded-xl bg-leather-300 px-4 py-2 text-sm font-medium text-stone-950 disabled:cursor-not-allowed disabled:opacity-50'
  const buttonQuiet =
    'min-h-10 rounded-xl border border-border/70 px-4 py-2 text-sm text-bone-muted hover:text-bone disabled:opacity-50'

  return (
    <section className="channel-card space-y-4 p-5" data-feature="stelloquy" style={STELLOQUY_SCOPE}>
      <div>
        <h2 className="font-serif text-[1.25rem] text-bone">{copy.heading}</h2>
        <p className="mt-2 text-sm leading-6 text-bone-muted">{copy.intro}</p>
      </div>

      {step === 'idle' && hasOracleAccess ? (
        <button type="button" onClick={() => setStep('paste')} className={buttonPrimary}>
          {copy.start}
        </button>
      ) : null}

      {step === 'paste' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-border/65 bg-stone-950/45 p-4 text-sm leading-6 text-bone-muted">
            <p className="font-medium text-bone">{copy.howToHeading}</p>
            <p className="mt-2">{copy.howToManage}</p>
            <p className="mt-2">{copy.howToAsk}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="rounded-lg border border-border/60 bg-stone-950/70 px-3 py-2 text-xs text-bone">
                {CHATGPT_MEMORY_PROMPT}
              </code>
              <button type="button" onClick={copyPrompt} className="text-xs text-leather-200 underline-offset-2 hover:underline">
                {copied ? copy.copiedPrompt : copy.copyPrompt}
              </button>
            </div>
          </div>
          <label className="block space-y-2">
            <span className="text-sm font-medium text-bone">{copy.pasteLabel}</span>
            <textarea
              rows={8}
              value={pasted}
              maxLength={MAX_PASTE_CHARS}
              onChange={(event) => setPasted(event.target.value)}
              placeholder={copy.pastePlaceholder}
              className="w-full rounded-xl border border-border/70 bg-stone-950/70 px-3 py-2 text-sm text-bone focus:border-leather-300/60 focus:outline-none"
            />
            <span className="block text-xs leading-5 text-bone-muted">{copy.pasteHelper}</span>
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy || !pasted.trim()} onClick={readPaste} className={buttonPrimary}>
              {busy ? copy.reading : copy.read}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setStep('idle')
                setPasted('')
                setError(null)
              }}
              className={buttonQuiet}
            >
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'review' ? (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-medium text-bone">{copy.reviewHeading(drafts.length)}</h3>
            <p className="mt-1 text-xs leading-5 text-bone-muted">{copy.reviewIntro}</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={tickAll} className="text-sm text-leather-200 underline-offset-2 hover:underline">
              {copy.includeAll}
            </button>
            <span className="text-xs text-bone-muted">{copy.includeAllHelper}</span>
          </div>
          <ul className="space-y-2">
            {drafts.map((draft) => (
              <li key={draft.key} className="flex items-start gap-3 rounded-xl border border-border/60 bg-stone-950/45 p-3">
                <input
                  type="checkbox"
                  aria-label={copy.includeToggle}
                  checked={draft.include}
                  onChange={(event) => updateDraft(draft.key, { include: event.target.checked })}
                  className="mt-2 h-4 w-4 rounded border-border/80 bg-stone-950/80 text-leather-300"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap gap-2 text-[0.7rem] uppercase tracking-wide text-bone-muted">
                    <span>{copy.categories[draft.category]}</span>
                    {draft.sensitive ? <span className="text-leather-200">{copy.sensitiveBadge}</span> : null}
                  </div>
                  <textarea
                    rows={2}
                    value={draft.body}
                    maxLength={MAX_MEMORY_CHARS}
                    onChange={(event) => updateDraft(draft.key, { body: event.target.value })}
                    className="w-full resize-y rounded-lg border border-transparent bg-transparent px-1 py-1 text-sm text-bone focus:border-border/70 focus:outline-none"
                  />
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy || keptCount === 0} onClick={saveDrafts} className={buttonPrimary}>
              {busy ? copy.saving : copy.save(keptCount)}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setDrafts([])
                setStep('idle')
              }}
              className={buttonQuiet}
            >
              {copy.cancel}
            </button>
          </div>
        </div>
      ) : null}

      {step === 'idle' && memories.length > 0 ? (
        <div className="border-t border-border/55 pt-4">
          <h3 className="text-sm font-medium text-bone">{copy.listHeading}</h3>
          <ul className="mt-3 space-y-2">
            {memories.map((memory) => (
              <li key={memory.id} className="rounded-xl border border-border/60 bg-stone-950/45 p-3">
                {editingId === memory.id ? (
                  <div className="space-y-2">
                    <textarea
                      rows={2}
                      value={editText}
                      maxLength={MAX_MEMORY_CHARS}
                      onChange={(event) => setEditText(event.target.value)}
                      className="w-full rounded-lg border border-border/70 bg-stone-950/70 px-2 py-1 text-sm text-bone focus:outline-none"
                    />
                    <div className="flex gap-3 text-xs">
                      <button
                        type="button"
                        disabled={busy || !editText.trim()}
                        onClick={() => patchMemory(memory.id, { body: editText.trim() })}
                        className="text-leather-200 disabled:opacity-50"
                      >
                        {copy.saveEdit}
                      </button>
                      <button type="button" onClick={() => setEditingId(null)} className="text-bone-muted">
                        {copy.cancel}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-bone">{memory.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-bone-muted">
                      <span>{copy.categories[memory.category]}</span>
                      <label className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={memory.include_in_stelloquy}
                          disabled={busy || (!hasOracleAccess && !memory.include_in_stelloquy)}
                          onChange={(event) =>
                            patchMemory(memory.id, { include_in_stelloquy: event.target.checked })
                          }
                          className="h-3.5 w-3.5 rounded border-border/80 bg-stone-950/80 text-leather-300"
                        />
                        {copy.includeToggle}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(memory.id)
                          setEditText(memory.body)
                        }}
                        className="hover:text-bone"
                      >
                        {copy.edit}
                      </button>
                      <button type="button" disabled={busy} onClick={() => deleteMemory(memory.id)} className="hover:text-bone">
                        {copy.delete}
                      </button>
                    </div>
                  </>
                )}
              </li>
            ))}
          </ul>
          <button type="button" disabled={busy} onClick={deleteAll} className="mt-4 text-xs text-bone-muted underline-offset-2 hover:text-bone hover:underline">
            {copy.deleteAll}
          </button>
        </div>
      ) : null}

      {step === 'idle' && memories.length === 0 && hasOracleAccess ? (
        <p className="text-xs text-bone-muted">{copy.listEmpty}</p>
      ) : null}

      {error ? <p className="text-sm text-red-300">{error}</p> : null}
      {notice ? <p className="text-sm text-leather-200">{notice}</p> : null}
    </section>
  )
}
