'use client'

import { useState } from 'react'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Frame } from '@/components/almanac/Frame'
import { ACTION_COPY } from '@/lib/stelloquy-actions/copy'

const ACCENT = FEATURE_ACCENT.stelloquy

type ToolPart = {
  type?: string
  toolName?: string
  state?: string
  output?: unknown
  errorText?: string
}

function nameOf(part: ToolPart): string {
  if (part.type === 'dynamic-tool') return part.toolName ?? ''
  return (part.type ?? '').replace(/^tool-/, '')
}

function CardShell({ kicker, children }: { kicker: string; children: React.ReactNode }) {
  return (
    <div className="mt-2">
      <Frame feature="stelloquy" padding={16}>
        <p className="mb-2 text-xs font-semibold" style={{ color: ACCENT.hi }}>{kicker}</p>
        {children}
      </Frame>
    </div>
  )
}

function SkyCard({ data }: { data: Record<string, unknown> }) {
  if (typeof data.error === 'string') {
    return <p className="text-sm text-red-200">{data.error}</p>
  }
  const planets = Array.isArray(data.planets) ? data.planets as Array<Record<string, unknown>> : []
  const transits = Array.isArray(data.transits) ? data.transits as Array<Record<string, unknown>> : []
  return (
    <CardShell kicker={ACTION_COPY.calculatedSky}>
      <p className="text-sm text-bone">{String(data.date)} · Moon {String(data.moonPhase)} in {String(data.moonSign)}</p>
      <p className="mt-1 text-xs text-bone-muted">{ACTION_COPY.calculatedSkyNote}</p>
      <p className="mt-2 text-xs text-bone-muted">Planetary day: {String(data.planetaryDay)}</p>
      {Array.isArray(data.retrogrades) && data.retrogrades.length > 0 ? (
        <p className="mt-1 text-xs text-bone-muted">Retrograde: {(data.retrogrades as string[]).join(', ')}</p>
      ) : null}
      {data.eclipse ? <p className="mt-1 text-xs text-bone-muted">Eclipse on this date.</p> : null}
      <ul className="mt-3 grid grid-cols-2 gap-1 text-xs text-bone-muted sm:grid-cols-3">
        {planets.map((p) => (
          <li key={String(p.planet)}>{String(p.planet)} {String(p.degree)} {String(p.sign)}{p.retrograde ? ' Rx' : ''}</li>
        ))}
      </ul>
      {transits.length > 0 ? (
        <ul className="mt-3 space-y-1 text-xs text-bone">
          {transits.slice(0, 6).map((t, i) => (
            <li key={i}>{String(t.planet)} {String(t.aspect)} natal {String(t.natalPlanet)} ({String(t.orb)} deg)</li>
          ))}
        </ul>
      ) : null}
    </CardShell>
  )
}

function TimelineCard({ data }: { data: Record<string, unknown> }) {
  const events = Array.isArray(data.events) ? data.events as Array<Record<string, unknown>> : []
  return (
    <CardShell kicker={ACTION_COPY.timelineTitle}>
      <p className="text-xs text-bone-muted">{String(data.start)} to {String(data.end)}</p>
      <p className="mt-1 text-xs text-bone-muted">{ACTION_COPY.timelineNote}</p>
      <ol className="mt-3 space-y-2 border-l border-white/15 pl-3">
        {events.map((e, i) => (
          <li key={i} className="text-sm text-bone">
            <span className="text-xs text-bone-muted">{String(e.date)}</span>
            <span className="ml-2">{String(e.label)}</span>
          </li>
        ))}
      </ol>
    </CardShell>
  )
}

function WindowCard({ data }: { data: Record<string, unknown> }) {
  if (typeof data.error === 'string') return <p className="mt-2 text-sm text-red-200">{data.error}</p>
  const days = Array.isArray(data.days) ? data.days as Array<Record<string, unknown>> : []
  const rules = Array.isArray(data.rules) ? data.rules as string[] : []
  return (
    <CardShell kicker={ACTION_COPY.windowTitle}>
      <p className="text-sm text-bone">For {String(data.intentionLabel)}</p>
      <p className="mt-1 text-xs text-bone-muted">{ACTION_COPY.windowNote}</p>
      {(Array.isArray(data.notes) ? data.notes as unknown[] : []).map((note, i) => (
        <p key={i} className="mt-1 text-xs text-bone-muted">{String(note)}</p>
      ))}
      <ul className="mt-3 space-y-3">
        {days.map((day) => (
          <li key={`${String(day.date)}-${String(day.when ?? '')}`}>
            <p className="text-sm text-bone">{String(day.date)}{day.when ? ` · ${String(day.when)}` : ''}{day.tier ? ` · ${String(day.tier)}` : ''}</p>
            <ul className="mt-1 space-y-1 text-xs text-bone-muted">
              {(Array.isArray(day.reasons) ? day.reasons as Array<Record<string, unknown>> : []).map((r, i) => (
                <li key={i}>{String(r.text)}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {rules.length > 0 ? (
        <details className="mt-3 text-xs text-bone-muted">
          <summary className="cursor-pointer">Rules used</summary>
          <ul className="mt-2 space-y-1">{rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
        </details>
      ) : null}
    </CardShell>
  )
}

function ProposalActions({ proposalId, status }: { proposalId: string; status: string }) {
  const [state, setState] = useState(status)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function decide(decision: 'approve' | 'decline') {
    setBusy(true)
    setError(null)
    try {
      const response = await fetch('/api/stelloquy-actions/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId, decision }),
      })
      const payload = await response.json() as { error?: string; status?: string }
      if (!response.ok) throw new Error(payload.error || 'The proposal could not be updated.')
      setState(payload.status ?? (decision === 'approve' ? 'approved' : 'declined'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The proposal could not be updated.')
    } finally {
      setBusy(false)
    }
  }

  if (state === 'approved') return <p className="mt-3 text-xs text-moss-100">{ACTION_COPY.approved}</p>
  if (state === 'declined') return <p className="mt-3 text-xs text-bone-muted">{ACTION_COPY.declined}</p>
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => decide('approve')} className="rounded-lg border border-leather-400/40 bg-leather-500/20 px-3 py-1.5 text-xs text-bone disabled:opacity-50">{ACTION_COPY.approve}</button>
      <button type="button" disabled={busy} onClick={() => decide('decline')} className="rounded-lg border border-white/15 px-3 py-1.5 text-xs text-bone-muted disabled:opacity-50">{ACTION_COPY.decline}</button>
      {error ? <p className="w-full text-xs text-red-200">{error}</p> : null}
    </div>
  )
}

function PlannerCard({ data }: { data: Record<string, unknown> }) {
  if (typeof data.error === 'string') return <p className="mt-2 text-sm text-red-200">{data.error}</p>
  const changes = Array.isArray(data.changes) ? data.changes as Array<Record<string, unknown>> : []
  return (
    <CardShell kicker={ACTION_COPY.proposalTitle}>
      <p className="text-sm text-bone">{String(data.summary ?? '')}</p>
      <p className="mt-1 text-xs text-bone-muted">{ACTION_COPY.proposalNote}</p>
      <ul className="mt-3 space-y-1 text-xs text-bone-muted">
        {changes.map((c, i) => (
          <li key={i}>
            {c.action === 'add' ? `Add ${String(c.title)} on ${String(c.itemDate)}` : null}
            {c.action === 'move' ? `Move ${String(c.title ?? '')} from ${String(c.currentDate ?? '')} to ${String(c.itemDate)}` : null}
            {c.action === 'set_aside' ? `Set aside ${String(c.title ?? '')} on ${String(c.currentDate ?? c.itemDate ?? '')}` : null}
          </li>
        ))}
      </ul>
      {typeof data.proposalId === 'string' ? <ProposalActions proposalId={data.proposalId} status={String(data.status ?? 'pending')} /> : null}
    </CardShell>
  )
}

function ReworkCard({ data }: { data: Record<string, unknown> }) {
  if (typeof data.error === 'string') return <p className="mt-2 text-sm text-red-200">{data.error}</p>
  if (data.kind === 'year-rework-draft') {
    const weeks = Array.isArray(data.futureWeeks) ? data.futureWeeks as Array<Record<string, unknown>> : []
    return (
      <CardShell kicker={ACTION_COPY.reworkTitle}>
        <p className="text-xs text-bone-muted">{ACTION_COPY.reworkNote}</p>
        <ul className="mt-3 space-y-1 text-xs text-bone-muted">
          {weeks.slice(0, 8).map((w) => (
            <li key={String(w.weekNumber)}>Week {String(w.weekNumber)} · {String(w.theme)}</li>
          ))}
        </ul>
      </CardShell>
    )
  }
  const preview = Array.isArray(data.preview) ? data.preview as Array<Record<string, unknown>> : []
  return (
    <CardShell kicker={ACTION_COPY.reworkTitle}>
      <p className="text-sm text-bone">{String(data.lifeChange ?? '')}</p>
      <p className="mt-1 text-xs text-bone-muted">{ACTION_COPY.reworkNote}</p>
      <ul className="mt-3 space-y-3 text-xs text-bone">
        {preview.map((week) => {
          const current = (week.current ?? {}) as Record<string, unknown>
          const proposed = (week.proposed ?? {}) as Record<string, unknown>
          return (
            <li key={String(week.weekNumber)}>
              <p>Week {String(week.weekNumber)} · {String(week.startDate)} to {String(week.endDate)}</p>
              <p className="text-bone-muted">Theme now: {String(current.theme ?? '')}</p>
              <p>Theme proposed: {String(proposed.theme ?? '')}</p>
              <p className="text-bone-muted">Intentions now: {Array.isArray(current.intentions) ? (current.intentions as string[]).join(', ') : ''}</p>
              <p>Intentions proposed: {Array.isArray(proposed.intentions) ? (proposed.intentions as string[]).join(', ') : ''}</p>
              <p className="text-bone-muted">Energy now: {String(current.energyType ?? '')}</p>
              <p>Energy proposed: {String(proposed.energyType ?? '')}</p>
              <p className="text-bone-muted">Sky note now: {String(current.cosmicContext ?? '')}</p>
              <p>Sky note proposed: {String(proposed.cosmicContext ?? '')}</p>
            </li>
          )
        })}
      </ul>
      {typeof data.proposalId === 'string' ? <ProposalActions proposalId={data.proposalId} status={String(data.status ?? 'pending')} /> : null}
      <VersionRestore planYear={Number(data.planYear)} />
    </CardShell>
  )
}

function VersionRestore({ planYear }: { planYear: number }) {
  const [versions, setVersions] = useState<Array<{ version: number; year_theme: string | null }>>([])
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)

  async function load() {
    setError(null)
    const response = await fetch(`/api/stelloquy-actions/blueprint?planYear=${planYear}`)
    const payload = await response.json() as { error?: string; versions?: Array<{ version: number; year_theme: string | null }> }
    if (!response.ok) {
      setError(payload.error || 'Versions could not load.')
      return
    }
    setVersions(payload.versions ?? [])
  }

  async function restore(version: number) {
    setError(null)
    const response = await fetch('/api/stelloquy-actions/blueprint', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ planYear, version }),
    })
    const payload = await response.json() as { error?: string; version?: number }
    if (!response.ok) {
      setError(payload.error || 'That version could not be restored.')
      return
    }
    setNote(`Restored as version ${payload.version}.`)
  }

  if (!Number.isFinite(planYear)) return null
  return (
    <div className="mt-3">
      <button type="button" onClick={load} className="text-xs underline text-bone-muted">{ACTION_COPY.viewVersions}</button>
      {versions.length > 0 ? (
        <ul className="mt-2 space-y-1 text-xs text-bone-muted">
          {versions.map((v) => (
            <li key={v.version} className="flex items-center justify-between gap-2">
              <span>Version {v.version}{v.year_theme ? ` · ${v.year_theme}` : ''}</span>
              <button type="button" onClick={() => restore(v.version)} className="underline">{ACTION_COPY.restore}</button>
            </li>
          ))}
        </ul>
      ) : null}
      {note ? <p className="mt-2 text-xs text-moss-100">{note}</p> : null}
      {error ? <p className="mt-2 text-xs text-red-200">{error}</p> : null}
    </div>
  )
}

export function StelloquyActionCards({ parts }: { parts: ToolPart[] }) {
  if (parts.length === 0) return null
  return (
    <div className="space-y-2">
      {parts.map((part, index) => {
        const name = nameOf(part)
        if (part.state && part.state !== 'output-available' && part.state !== 'output-error') {
          return <p key={index} className="text-xs text-bone-muted">Calculating...</p>
        }
        if (part.state === 'output-error') {
          return <p key={index} className="text-xs text-red-200">{part.errorText || 'That calculation could not finish.'}</p>
        }
        const output = (part.output ?? {}) as Record<string, unknown>
        if (name === 'calculateSky' || output.kind === 'sky') return <SkyCard key={index} data={output} />
        if (name === 'skyTimeline' || output.kind === 'timeline') return <TimelineCard key={index} data={output} />
        if (name === 'findIntentionWindow' || output.kind === 'windows') return <WindowCard key={index} data={output} />
        if (name === 'proposePlannerChanges' || output.kind === 'planner-proposal') return <PlannerCard key={index} data={output} />
        if (name === 'proposeYearRework' || output.kind === 'year-rework' || output.kind === 'year-rework-draft') {
          return <ReworkCard key={index} data={output} />
        }
        return null
      })}
    </div>
  )
}
