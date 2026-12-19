'use client'
import { useState, useEffect, useMemo } from 'react'
import type { Snapshot } from '@/lib/insights/map-history'
import { bridgesFor, route, shared, nameOf } from '@/lib/insights/map-explorer'
import { control, field } from './MapSky'

export function MapDiscovery({
  owner,
  highlight,
  data,
  focus,
  pick,
}: {
  highlight: (ids: string[]) => void
  owner: string
  data: Snapshot
  focus: string
  pick: (ids: string[]) => void
}) {
  const [end, choose] = useState('')
  const [hidden, hide] = useState<string[]>([])
  const [path, trace] = useState<string[]>([])
  const key = 'kairos:map:discovery:' + owner
  useEffect(() => {
    try {
      const ids = JSON.parse(localStorage.getItem(key) ?? '[]')
      if (Array.isArray(ids)) hide(ids)
    } catch {}
  }, [key])
  function remember(ids: string[]) {
    hide(ids)
    try {
      localStorage.setItem(key, JSON.stringify(ids))
    } catch {}
  }
  const options = useMemo(() => bridgesFor(data), [data])
  const bridge = options.find((b) => !hidden.includes(b.ids.join('|')))
  const name = (id: string) => nameOf(data.nodes.find((n) => n.id === id)!)
  const pathToShow = path.length ? path : end ? route(data.edges, focus, end) : []
  return (
    <section className="grid gap-3 rounded-2xl border border-white/10 bg-white/[.03] p-3 text-sm">
      {bridge && (
        <div className="grid gap-2">
          <span className="text-xs uppercase tracking-widest text-moss-200">An indirect connection</span>
          <h2 className="font-display text-xl">{bridge.ids.map(name).join(' → ')}</h2>
          <p>
            {name(bridge.ids[0])} and {name(bridge.ids[2])} never appear together here. Both come up with{' '}
            {name(bridge.ids[1])}.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className={control}
              onClick={() => {
                choose('')
                trace(bridge.ids)
                highlight(bridge.ids)
              }}
            >
              Show both links
            </button>
            <button
              className={control}
              onClick={() => {
                trace([])
                highlight([])
                remember([...hidden, bridge.ids.join('|')])
              }}
            >
              Hide on this device
            </button>
          </div>
        </div>
      )}
      {!!hidden.length && (
        <button className="w-fit text-moss-200" onClick={() => remember([])}>
          Restore hidden suggestions
        </button>
      )}
      <label className="flex flex-wrap items-center gap-2">
        Shortest path from {name(focus)}
        <select
          className={field}
          aria-label="Find a path to"
          value={end}
          onChange={(e) => {
            choose(e.target.value)
            highlight(route(data.edges, focus, e.target.value))
            trace([])
          }}
        >
          <option value="">Choose a destination</option>
          {data.nodes
            .filter((n) => n.id !== focus)
            .map((n) => (
              <option key={n.id} value={n.id}>
                {nameOf(n)}
              </option>
            ))}
        </select>
      </label>
      {end && !pathToShow.length && <p>No path in this view. Try a longer period.</p>}
      {!!pathToShow.length && (
        <div className="flex flex-wrap gap-2">
          {pathToShow.slice(1).map((id, i) => {
            const pair = [pathToShow[i], id]
            return (
              <button key={id} className={control} onClick={() => pick(pair)}>
                {pair.map(name).join(' + ')} · {shared(data, pair).length} together
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
