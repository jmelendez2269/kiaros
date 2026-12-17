'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Grid3X3, Orbit } from 'lucide-react'
import { hub } from '@/lib/connections/model'
import { perspective, type Source } from '@/lib/forecasts/compare'
import type { Reading } from '@/lib/forecasts/perspectives'
import { perspectiveGraph, type Point, type SharedRecord } from '@/lib/forecasts/perspective-graph'
import { SourceLink } from './SourceCredit'
import { pretty } from '@/lib/insights/memories'

const button =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 text-sm hover:bg-white/10 aria-pressed:bg-violet-400/20 aria-pressed:border-violet-300'
const subdued = 'text-sm leading-5 text-bone-muted'
const tones = {
  Theme: 'text-violet-200 border-violet-300/50',
  Memory: 'text-teal-200 border-teal-300/50',
  Forecast: 'text-amber-200 border-amber-300/50',
}
type Props = {
  rows: Reading[]
  shared: SharedRecord[]
  open: (s: Source) => void
  initialTag?: string
}

function Pager({ count, start, move }: { count: number; start: number; move: (n: number) => void }) {
  if (count <= 6) return null
  return (
    <div className="flex items-center justify-between gap-1 text-xs">
      <button className={button} disabled={!start} onClick={() => move(start - 6)}>
        Previous
      </button>
      {start + 1}–{Math.min(start + 6, count)} of {count}
      <button className={button} disabled={start + 6 >= count} onClick={() => move(start + 6)}>
        Next
      </button>
    </div>
  )
}

function Passage({ source, tag, open }: { source: Source; tag?: string; open: Props['open'] }) {
  const text = tag ? perspective(source.note, tag, source.origin === 'import') : source.note
  return (
    <article className="grid min-w-0 content-start gap-1 rounded-2xl border border-white/10 bg-white/[.03] p-3 text-sm">
      <h4 className="font-medium text-amber-200">{source.astrologer}</h4>
      <p>{source.title}</p>
      <p className="text-xs text-bone-muted">
        {source.cadence} · {pretty(source.starts)} – {pretty(source.ends)}
      </p>
      {text && (
        <div className="my-1 rounded-xl bg-violet-300/10 p-3">
          <p className="mb-1 text-xs text-violet-200">
            {source.origin === 'import'
              ? 'Imported passage'
              : source.origin === 'note'
                ? 'Private note'
                : 'Saved forecast text'}
          </p>
          <p className="max-h-44 overflow-auto whitespace-pre-wrap" tabIndex={0}>
            {text.length > 480 ? text.slice(0, 480) + '…' : text}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SourceLink source={source} />
        <button className="min-h-11 text-moss-200" onClick={() => open(source)}>
          Open forecast →
        </button>
      </div>
    </article>
  )
}

const positions = [
  [50, 12],
  [82, 30],
  [82, 70],
  [50, 88],
  [18, 70],
  [18, 30],
] as const
const layouts = [[], [0], [0, 3], [0, 2, 4], [1, 2, 4, 5], [0, 1, 2, 4, 5], [0, 1, 2, 3, 4, 5]]
function Constellation({
  center,
  neighbors,
  visit,
}: {
  center: Point
  neighbors: Point[]
  visit: (point: Point) => void
}) {
  const coordinates = layouts[neighbors.length].map((i) => positions[i])
  const style =
    'absolute grid min-h-14 w-[32%] -translate-x-1/2 -translate-y-1/2 content-center gap-1 rounded-2xl border bg-stone-950 px-1 py-2 text-center text-xs'
  return (
    <div className="relative mx-auto h-[20rem] w-full max-w-xl rounded-3xl bg-[radial-gradient(ellipse_at_center,rgba(154,123,206,.24),transparent_70%)]">
      <svg
        aria-hidden
        className="absolute inset-0 size-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        {coordinates.map(([x, y]) => (
          <line
            key={x + '-' + y}
            x1="50"
            y1="50"
            x2={x}
            y2={y}
            stroke="#cdb9eb"
            strokeWidth=".5"
            strokeOpacity=".65"
          />
        ))}
      </svg>
      <div className={style + ' left-1/2 top-1/2 shadow-[0_0_24px_#c69cff30] ' + tones[center.type]}>
        <span>{center.type}</span>
        <span className="line-clamp-2 text-bone">{center.label}</span>
      </div>
      {neighbors.map((n, i) => (
        <button
          key={n.key}
          onClick={() => visit(n)}
          title={n.label}
          aria-label={'Explore ' + n.type + ' · ' + n.label}
          style={{ left: coordinates[i][0] + '%', top: coordinates[i][1] + '%' }}
          className={style + ' hover:bg-stone-800 ' + tones[n.type]}
        >
          <span>{n.type}</span>
          <span className="line-clamp-2 text-bone">
            {n.type === 'Forecast' ? n.source.astrologer.split(' · ')[0] : n.label}
          </span>
          {n.type === 'Forecast' && (
            <span className="truncate">
              {n.source.cadence} · {n.source.starts.slice(5)}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

export function PerspectiveExplorer({ rows, shared, open, initialTag }: Props) {
  const { points, topics, forecasts } = useMemo(() => perspectiveGraph(rows, shared), [rows, shared])
  const [mode, setMode] = useState<'Matrix' | 'Constellation' | null>(null)
  const [path, setPath] = useState<string[]>([])
  const [offset, move] = useState(0)
  const [highlight, select] = useState<string>()
  const initial = (initialTag && points.get('tag:' + initialTag)) || topics[0] || forecasts[0]
  if (!initial) return null
  const chosen = points.get(path.at(-1) ?? '') ?? initial
  const connected = [...chosen.links].map((key) => points.get(key)!)
  const start = offset < connected.length ? offset : 0
  const page = connected.slice(start, start + 6)
  function visit(point: Point) {
    move(0)
    setPath((old) => [...old, point.key])
  }
  const theme = chosen.type === 'Theme' ? chosen : undefined
  const marked = highlight && theme?.links.has(highlight) ? points.get(highlight) : undefined
  const matches = connected.filter((p) => p.type === 'Forecast')
  const show = marked?.type === 'Forecast' ? [marked] : matches
  return (
    <section className="grid min-w-0 gap-3 [overflow-wrap:anywhere]" aria-label="Explore forecast links">
      <div className="grid grid-cols-2 gap-2">
        {(['Matrix', 'Constellation'] as const).map((name, i) => {
          const Icon = i ? Orbit : Grid3X3
          return (
            <button
              key={name}
              className={button + ' !grid justify-items-center !gap-1 !p-2'}
              aria-expanded={mode === name}
              aria-pressed={mode === name}
              onClick={() => {
                move(0)
                select(undefined)
                if (name === 'Matrix' && !theme) setPath([])
                setMode(mode === name ? null : name)
              }}
            >
              <span className="inline-flex items-center gap-2">
                <Icon size={16} aria-hidden />
                {name}
              </span>
              <span className="text-xs text-bone-muted">{i ? 'Trace memories' : 'Compare themes'}</span>
            </button>
          )
        })}
      </div>
      {mode === 'Matrix' && (
        <>
          <p className={subdued}>
            Select a column heading to compare passages or a dot for one forecast. Shared themes can include
            opposing views.
          </p>
          {!topics.length ? (
            <p>No tagged passages yet. Explore saved links in Constellation.</p>
          ) : (
            <div
              className="max-h-72 overflow-auto rounded-xl border border-white/10"
              tabIndex={0}
              role="region"
              aria-label="Scrollable forecast matrix"
            >
              <table className="w-full border-separate border-spacing-0 text-left text-xs">
                <caption className="sr-only">Themes tagged in each forecast</caption>
                <thead className="sticky top-0 z-10 bg-stone-950">
                  <tr>
                    <th scope="col" className="sticky left-0 bg-stone-950 px-2">
                      Forecast
                    </th>
                    {topics.map((t) => (
                      <th scope="col" key={t.key}>
                        <button
                          className="min-h-11 min-w-12 max-w-24 px-2 aria-pressed:bg-violet-400/20"
                          aria-pressed={theme?.key === t.key && !marked}
                          onClick={() => {
                            setPath([t.key])
                            select(undefined)
                          }}
                        >
                          {t.label} · {t.links.size}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {forecasts.map((f) => (
                    <tr key={f.key}>
                      <th
                        scope="row"
                        className="sticky left-0 max-w-40 border-t border-white/10 bg-stone-950 p-2 font-normal"
                      >
                        <button
                          className="grid min-h-11 min-w-24 content-center text-left"
                          title={f.label}
                          onClick={() => open(f.source)}
                        >
                          <span className="text-moss-200">{f.source.astrologer.split(' · ')[0]} ↗</span>
                          <span className="line-clamp-1 text-bone-muted">{f.source.title}</span>
                          <span>
                            {f.source.cadence} · {f.source.starts}
                          </span>
                        </button>
                      </th>
                      {topics.map((t) => (
                        <td key={t.key} className="border-t border-white/10 text-center">
                          {t.links.has(f.key) ? (
                            <button
                              className="min-h-11 w-full rounded-xl text-lg text-violet-200 hover:bg-white/10 aria-pressed:bg-violet-400/20"
                              aria-label={t.label + ' · ' + f.label}
                              aria-pressed={theme?.key === t.key && marked?.key === f.key}
                              onClick={() => {
                                setPath([t.key])
                                select(f.key)
                              }}
                            >
                              ●
                            </button>
                          ) : (
                            <span className="text-bone-muted" aria-label="No tag">
                              –
                            </span>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {theme && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-lg" aria-live="polite">
                  {theme.label} · {show.length} of {matches.length}
                </h3>
                {marked && (
                  <button className={button} onClick={() => select(undefined)}>
                    Show all
                  </button>
                )}
              </div>
              <div className="grid max-h-[55vh] gap-2 overflow-auto sm:grid-cols-2">
                {show.map((p) => (
                  <Passage key={p.key} source={p.source} tag={theme.tag} open={open} />
                ))}
              </div>
            </>
          )}
        </>
      )}
      {mode === 'Constellation' && (
        <>
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-1" role="group" aria-label="Explore from">
            {[...topics, ...Array.from(points.values()).filter((node) => node.type !== 'Theme')].map(
              (node) => (
                <button
                  type="button"
                  key={node.key}
                  className={button + ' max-w-60 shrink-0 !rounded-full ' + tones[node.type]}
                  aria-pressed={chosen.key === node.key}
                  aria-label={'Start from ' + node.type + ' · ' + node.label}
                  title={node.label}
                  onClick={() => {
                    if (chosen.key !== node.key) visit(node)
                  }}
                >
                  <span className="truncate">
                    {node.type === 'Forecast'
                      ? node.source.astrologer.split(' · ')[0] + ' · ' + node.source.starts
                      : node.label}
                  </span>
                </button>
              ),
            )}
          </div>
          {path.length > 0 && (
            <button
              className={button + ' justify-self-start'}
              onClick={() => {
                move(0)
                setPath((old) => old.slice(0, -1))
              }}
            >
              ← Previous point
            </button>
          )}
          <h3 className="text-sm" aria-live="polite">
            {chosen.label} · {connected.length} linked
          </h3>
          {page.length > 0 ? (
            <Constellation center={chosen} neighbors={page} visit={visit} />
          ) : (
            <p className={subdued}>No saved links or themes for this forecast.</p>
          )}
          <Pager count={connected.length} start={start} move={move} />
          {chosen.type === 'Forecast' && <Passage source={chosen.source} open={open} />}
          {chosen.type === 'Memory' && (
            <Link className={button} href={hub(chosen.item.key)}>
              Open memory in Connections →
            </Link>
          )}
        </>
      )}
    </section>
  )
}
