'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { addUtcDays, clampDate, daysBetween, yearOf } from '@/lib/life-timeline/dates'
import type { LayerKey, TimelineDetail, TimelineOverview, TimelineZoom } from '@/lib/life-timeline/types'
import { ZOOM_SPAN_DAYS, windowAround } from '@/lib/life-timeline/view'

const ACCENT = FEATURE_ACCENT.insights

const ZOOMS: { key: TimelineZoom; label: string }[] = [
  { key: 'months', label: 'Months' },
  { key: 'years', label: 'Years' },
  { key: 'decades', label: 'Decades' },
]

const LAYERS: { key: LayerKey; label: string }[] = [
  { key: 'transits', label: 'Major transits' },
  { key: 'plans', label: 'Plans' },
  { key: 'checkIns', label: 'Mood and energy' },
  { key: 'journal', label: 'Journal' },
  { key: 'moments', label: 'Life events' },
  { key: 'forecasts', label: 'Forecasts' },
  { key: 'releasing', label: 'Zodiacal releasing' },
  { key: 'progressions', label: 'Progressed Moon' },
  { key: 'solarReturns', label: 'Solar returns' },
]

function formatDay(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  )
}

function pct(date: string, from: string, to: string): number {
  const span = Math.max(1, daysBetween(from, to))
  return (daysBetween(from, date) / span) * 100
}

export function LifeTimeline({
  initialOverview,
  initialDetail,
  initialZoom,
}: {
  initialOverview: TimelineOverview
  initialDetail: TimelineDetail
  initialZoom: TimelineZoom
}) {
  const overview = initialOverview
  const min = overview.horizon.from
  const max = overview.horizon.to
  const [zoom, setZoom] = useState<TimelineZoom>(initialZoom)
  const [date, setDate] = useState(initialDetail.date)
  const [detail, setDetail] = useState(initialDetail)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [yearJump, setYearJump] = useState(String(yearOf(initialDetail.date)))
  const [layers, setLayers] = useState<Record<LayerKey, boolean>>({
    transits: true,
    plans: true,
    checkIns: true,
    journal: true,
    moments: true,
    forecasts: true,
    releasing: overview.birthTimeKnown,
    progressions: overview.birthTimeKnown,
    solarReturns: true,
  })
  const spanDays = ZOOM_SPAN_DAYS[zoom]
  const view = useMemo(() => windowAround(date, spanDays, min, max), [date, spanDays, min, max])
  const trackRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; date: string; moved: boolean } | null>(null)
  const fetchTimer = useRef<number | null>(null)

  const load = useCallback(
    async (nextDate: string, nextView: { from: string; to: string }) => {
      setLoading(true)
      setError(null)
      try {
        const qs = new URLSearchParams({ date: nextDate, from: nextView.from, to: nextView.to, zoom })
        const res = await fetch(`/api/insights/timeline?${qs}`)
        const json = (await res.json()) as { success: boolean; error?: string; data?: { detail: TimelineDetail } }
        if (!res.ok || !json.success || !json.data) {
          setError(json.error ?? 'The timeline could not load this stretch.')
          return
        }
        setDetail(json.data.detail)
      } catch {
        setError('The timeline could not load this stretch. Refresh the page to try again.')
      } finally {
        setLoading(false)
      }
    },
    [zoom],
  )

  useEffect(() => {
    if (fetchTimer.current) window.clearTimeout(fetchTimer.current)
    fetchTimer.current = window.setTimeout(() => {
      void load(date, view)
    }, 180)
    return () => {
      if (fetchTimer.current) window.clearTimeout(fetchTimer.current)
    }
  }, [date, view, load])

  const moveTo = (next: string) => {
    const clamped = clampDate(next, min, max)
    setDate(clamped)
    setYearJump(String(yearOf(clamped)))
  }

  const dateFromClientX = (clientX: number) => {
    if (!trackRef.current) return date
    const rect = trackRef.current.getBoundingClientRect()
    const width = rect.width || 1
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / width))
    return addUtcDays(view.from, Math.round(ratio * daysBetween(view.from, view.to)))
  }
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, date, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current || !trackRef.current) return
    const width = trackRef.current.clientWidth || 1
    const dx = e.clientX - drag.current.x
    if (Math.abs(dx) > 4) drag.current.moved = true
    if (!drag.current.moved) return
    const deltaDays = Math.round((-dx / width) * daysBetween(view.from, view.to))
    moveTo(addUtcDays(drag.current.date, deltaDays))
  }
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current && !drag.current.moved) moveTo(dateFromClientX(e.clientX))
    drag.current = null
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = zoom === 'months' ? 1 : zoom === 'years' ? 14 : 90
    if (e.key === 'ArrowLeft') {
      e.preventDefault()
      moveTo(addUtcDays(date, -step))
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      moveTo(addUtcDays(date, step))
    } else if (e.key === 'Home') {
      e.preventDefault()
      moveTo(min)
    } else if (e.key === 'End') {
      e.preventDefault()
      moveTo(max)
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      setZoom(zoom === 'decades' ? 'years' : 'months')
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault()
      setZoom(zoom === 'months' ? 'years' : 'decades')
    }
  }

  const jumpYear = () => {
    const year = Number.parseInt(yearJump, 10)
    if (!Number.isInteger(year)) {
      setError('Enter a year as four digits.')
      return
    }
    const next = clampDate(`${year}-06-15`, min, max)
    moveTo(next)
  }

  const recordsOnDate = {
    checkIns: detail.checkIns.filter((r) => r.log_date === date),
    journal: detail.journal.filter((r) => r.entry_date === date),
    plans: detail.plans.filter((r) => r.item_date === date),
    moments: detail.moments.filter((r) => r.day === date),
    forecasts: detail.forecasts.filter((r) => r.start <= date && date <= r.end),
  }

  const releasing = overview.cycles.releasing
  const hidden = overview.cycles.hidden

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div role="group" aria-label="Zoom" className="flex flex-wrap gap-1.5">
          {ZOOMS.map((z) => (
            <button
              key={z.key}
              type="button"
              onClick={() => setZoom(z.key)}
              className="rounded-full px-3 py-2 text-sm"
              style={{
                minHeight: 44,
                border: `1px solid ${zoom === z.key ? `${ACCENT.base}88` : K.line}`,
                background: zoom === z.key ? `${ACCENT.base}22` : 'transparent',
                color: K.ink,
              }}
            >
              {z.label}
            </button>
          ))}
        </div>
        <label className="grid gap-1 text-sm" style={{ color: K.inkDim }}>
          Jump to a year
          <span className="flex gap-2">
            <input
              value={yearJump}
              onChange={(e) => setYearJump(e.target.value)}
              inputMode="numeric"
              className="w-24 rounded-xl px-3 py-2"
              style={{ minHeight: 44, background: K.bg3, border: `1px solid ${K.line}`, color: K.ink }}
            />
            <button
              type="button"
              onClick={jumpYear}
              className="rounded-xl px-3 py-2 text-sm"
              style={{ minHeight: 44, border: `1px solid ${ACCENT.base}66`, color: K.ink }}
            >
              Go
            </button>
          </span>
        </label>
        <button
          type="button"
          onClick={() => moveTo(overview.today)}
          className="rounded-xl px-3 py-2 text-sm"
          style={{ minHeight: 44, border: `1px solid ${K.line}`, color: K.ink }}
        >
          Today
        </button>
        <p className="text-sm" style={{ color: K.inkDim }}>
          {formatDay(date)}
          {loading ? ' · loading this stretch' : ''}
        </p>
      </div>

      <fieldset className="grid gap-2">
        <legend className="text-sm" style={{ color: K.inkDim }}>
          Layers
        </legend>
        <div className="flex flex-wrap gap-2">
          {LAYERS.map((layer) => {
            const locked =
              (layer.key === 'releasing' || layer.key === 'progressions') && !overview.birthTimeKnown
            return (
              <label
                key={layer.key}
                className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm"
                style={{
                  minHeight: 44,
                  border: `1px solid ${layers[layer.key] && !locked ? `${ACCENT.base}66` : K.line}`,
                  color: locked ? K.inkDim : K.ink,
                  opacity: locked ? 0.7 : 1,
                }}
              >
                <input
                  type="checkbox"
                  checked={layers[layer.key] && !locked}
                  disabled={locked}
                  onChange={() => setLayers((prev) => ({ ...prev, [layer.key]: !prev[layer.key] }))}
                />
                {layer.label}
              </label>
            )
          })}
        </div>
      </fieldset>

      {hidden.length > 0 ? (
        <div className="rounded-2xl p-4 text-sm" style={{ border: `1px solid ${K.line}`, color: K.inkDim }}>
          {hidden.map((h) => (
            <p key={h.id} style={{ margin: '0 0 8px' }}>
              {h.reason}
            </p>
          ))}
          {overview.cycles.solarReturnNote ? <p style={{ margin: 0 }}>{overview.cycles.solarReturnNote}</p> : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {error}
        </p>
      ) : null}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Life timeline"
        aria-valuemin={yearOf(min)}
        aria-valuemax={yearOf(max)}
        aria-valuenow={yearOf(date)}
        aria-valuetext={formatDay(date)}
        onKeyDown={onKey}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="relative overflow-hidden rounded-2xl"
        style={{
          minHeight: 300,
          touchAction: 'none',
          cursor: 'grab',
          background: K.bg2,
          border: `1px solid ${ACCENT.base}33`,
          outline: 'none',
        }}
      >
        <div className="absolute inset-x-0 top-2 px-3 text-xs" style={{ color: K.inkDim, fontFamily: K.fMono }}>
          {formatDay(view.from)} to {formatDay(view.to)}
        </div>
        {layers.releasing && releasing
          ? releasing.level1
              .filter((p) => p.end >= view.from && p.start <= view.to)
              .map((p) => (
                <Band
                  key={`l1-${p.start}`}
                  from={view.from}
                  to={view.to}
                  start={p.start}
                  end={p.end}
                  top={36}
                  height={26}
                  label={p.peak ? `${p.sign}, peak from Fortune` : p.sign}
                  color={`${ACCENT.base}33`}
                />
              ))
          : null}
        {layers.releasing && releasing
          ? releasing.level2
              .filter((p) => p.end >= view.from && p.start <= view.to)
              .map((p) => (
                <Band
                  key={`l2-${p.start}-${p.sign}`}
                  from={view.from}
                  to={view.to}
                  start={p.start}
                  end={p.end}
                  top={66}
                  height={22}
                  label={p.loosingOfBond ? `${p.sign}, loosing of the bond` : p.sign}
                  color={p.loosingOfBond ? `${ACCENT.hi}44` : `${ACCENT.deeper}33`}
                />
              ))
          : null}
        {layers.progressions
          ? overview.cycles.progressedMoon
              .filter((p) => p.end >= view.from && p.start <= view.to)
              .map((p) => (
                <Band
                  key={`pm-${p.start}`}
                  from={view.from}
                  to={view.to}
                  start={p.start}
                  end={p.end}
                  top={92}
                  height={22}
                  label={`${p.sign}, ${p.lunationPhase.replace('-', ' ')}`}
                  color={`${ACCENT.deep}33`}
                />
              ))
          : null}
        {layers.transits
          ? transitBands(detail, overview)
              .filter((p) => p.end >= view.from && p.start <= view.to)
              .slice(0, 18)
              .map((p, i) => (
                <Band
                  key={`${p.planet}-${p.natal}-${p.aspect}-${p.start}`}
                  from={view.from}
                  to={view.to}
                  start={p.start}
                  end={p.end}
                  top={118 + (i % 3) * 18}
                  height={16}
                  label={`${p.planet} ${p.aspect} natal ${p.natal}`}
                  color={`${ACCENT.base}28`}
                />
              ))
          : null}
        {layers.solarReturns
          ? overview.cycles.solarReturns
              .filter((p) => p.date >= view.from && p.date <= view.to)
              .map((p) => <Tick key={`sr-${p.year}`} from={view.from} to={view.to} date={p.date} top={176} label={`Solar return ${p.year}`} />)
          : null}
        {layers.checkIns
          ? detail.checkIns.map((r) => (
              <Tick key={`c-${r.log_date}`} from={view.from} to={view.to} date={r.log_date} top={196} label="" />
            ))
          : null}
        {layers.journal
          ? detail.journal.map((r) => (
              <Tick key={r.id} from={view.from} to={view.to} date={r.entry_date} top={214} label="" />
            ))
          : null}
        {layers.plans
          ? detail.plans.map((r, i) => (
              <Tick key={`${r.item_date}-${i}`} from={view.from} to={view.to} date={r.item_date} top={232} label="" />
            ))
          : null}
        {layers.moments
          ? detail.moments.map((r) => (
              <Tick key={r.id} from={view.from} to={view.to} date={r.day} top={250} label="" />
            ))
          : null}
        {layers.forecasts
          ? detail.forecasts.map((r) => (
              <Band
                key={r.id}
                from={view.from}
                to={view.to}
                start={r.start}
                end={r.end}
                top={268}
                height={16}
                label={r.title}
                color={`${ACCENT.hi}22`}
              />
            ))
          : null}
        <div
          aria-hidden
          className="absolute top-0 bottom-0 w-px"
          style={{ left: `${pct(date, view.from, view.to)}%`, background: ACCENT.hi }}
        />
      </div>
      <p className="text-xs" style={{ color: K.inkDim }}>
        Drag the band, click a date, use the arrow keys, or jump to a year. Plus and minus change the zoom.
      </p>
      {detail.transitPartial ? (
        <p className="text-sm" style={{ color: K.inkDim }}>
          Finer transit detail is drawn from {formatDay(detail.transitFrom)} to {formatDay(detail.transitTo)}, around the
          selected date. The rest of this span still shows the coarser lifetime bands.
        </p>
      ) : null}
      {detail.recordsTruncated ? (
        <p className="text-sm" style={{ color: K.inkDim }}>
          This stretch holds more records than the timeline can show at once. Marks from the start of the span are shown.
        </p>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl p-4 sm:p-5" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
          <h2 className="font-serif text-2xl" style={{ color: K.ink }}>
            Sky on {formatDay(date)}
          </h2>
          <p className="mt-2 text-sm" style={{ color: K.inkDim }}>
            Moon in {detail.sky.moonSign}, {detail.sky.moonPhase.replace('-', ' ')}. Calculated positions, noon UTC.
          </p>
          <ul className="mt-3 grid gap-1 text-sm" style={{ color: K.ink }}>
            {detail.sky.bodies.map((b) => (
              <li key={b.name}>
                {b.name} in {b.sign} {b.degree.toFixed(1)}°
              </li>
            ))}
          </ul>
          {detail.sky.transits.length ? (
            <ul className="mt-3 grid gap-1 text-sm" style={{ color: K.inkDim }}>
              {detail.sky.transits.slice(0, 8).map((t) => (
                <li key={`${t.planet}-${t.natal}-${t.aspect}`}>
                  {t.planet} {t.aspect} natal {t.natal}, {t.orb.toFixed(1)}° from exact
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm" style={{ color: K.inkDim }}>
              No major outer-planet transit to the Sun, Moon, or Ascendant sits within 3° on this date.
            </p>
          )}
          {detail.releasing.level1 ? (
            <p className="mt-3 text-sm" style={{ color: K.inkDim }}>
              Zodiacal releasing from Spirit, after Vettius Valens: level 1 in {detail.releasing.level1.sign}
              {detail.releasing.level2 ? `, level 2 in ${detail.releasing.level2.sign}` : ''}
              {detail.releasing.level2?.loosingOfBond ? '. This level 2 period opens a loosing of the bond.' : '.'}
              {detail.releasing.level1.peak ? ' This level 1 sign is a peak place from Fortune.' : ''}
            </p>
          ) : null}
          {detail.progressed ? (
            <p className="mt-2 text-sm" style={{ color: K.inkDim }}>
              Secondary progression, a day for a year: progressed Moon in {detail.progressed.moonSign}{' '}
              {detail.progressed.moonDegree.toFixed(1)}°, progressed lunation {detail.progressed.lunationPhase.replace('-', ' ')}.
            </p>
          ) : null}
        </section>

        <section className="rounded-2xl p-4 sm:p-5" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
          <h2 className="font-serif text-2xl" style={{ color: K.ink }}>
            What you recorded
          </h2>
          {detail.errors.length ? (
            <ul className="mt-2 grid gap-1 text-sm text-red-100">
              {detail.errors.map((e) => (
                <li key={e.layer}>{e.message}</li>
              ))}
            </ul>
          ) : null}
          {layers.checkIns ? (
            <RecordBlock
              title="Check-in"
              empty="No mood or energy check-in on this date."
              lines={recordsOnDate.checkIns.map(
                (r) => `${r.mood_tag ?? 'Mood unrecorded'}${r.energy_level != null ? `, energy ${r.energy_level}` : ''}`,
              )}
            />
          ) : null}
          {layers.journal ? (
            <RecordBlock
              title="Journal"
              empty="No journal entry on this date."
              lines={recordsOnDate.journal.map((r) => r.title || r.excerpt || 'Untitled entry')}
            />
          ) : null}
          {layers.plans ? (
            <RecordBlock
              title="Plans"
              empty="No plan items on this date."
              lines={recordsOnDate.plans.map((r) => `${r.title}${r.completed_at ? ', done' : ''}`)}
            />
          ) : null}
          {layers.moments ? (
            <RecordBlock
              title="Life events"
              empty="No life event marked on this date."
              lines={recordsOnDate.moments.map((r) => `${r.kind}: ${r.title}`)}
            />
          ) : null}
          {layers.forecasts ? (
            <RecordBlock
              title="Forecasts"
              empty="No saved forecast covers this date."
              lines={recordsOnDate.forecasts.map((r) => `${r.title}, credited to ${r.astrologer}`)}
            />
          ) : null}
          {detail.derived.checkIns ? (
            <p className="mt-3 text-sm" style={{ color: K.inkDim }}>
              Across this stretch you checked in on {detail.derived.checkIns.days}{' '}
              {detail.derived.checkIns.days === 1 ? 'day' : 'days'}
              {detail.derived.checkIns.meanEnergy != null
                ? `, with mean energy ${detail.derived.checkIns.meanEnergy.toFixed(1)}`
                : ''}
              {detail.derived.checkIns.commonMood ? `. The mood you marked most often was ${detail.derived.checkIns.commonMood}` : ''}
              . This is a count of your own records.
            </p>
          ) : detail.consent.checkIns ? null : (
            <p className="mt-3 text-sm" style={{ color: K.inkDim }}>
              Check-in counts stay off this page while sharing of check-ins is turned off. Each day you recorded is still listed above.
            </p>
          )}
          {detail.derived.plans ? (
            <p className="mt-2 text-sm" style={{ color: K.inkDim }}>
              Across this stretch you wrote {detail.derived.plans.items} plan{' '}
              {detail.derived.plans.items === 1 ? 'item' : 'items'}, and marked {detail.derived.plans.completed} done.
            </p>
          ) : detail.consent.plans ? null : (
            <p className="mt-2 text-sm" style={{ color: K.inkDim }}>
              Plan counts stay off this page while sharing of plans is turned off. Each item you wrote is still listed above.
            </p>
          )}
        </section>
      </div>

      <p className="text-xs leading-5" style={{ color: K.inkDim }}>
        Software calculates the sky, the lots, the releasing periods, the progressions, and the solar returns.
        Zodiacal releasing follows Vettius Valens. Secondary progressions follow the day-for-a-year measure.
        Solar returns mark the Sun coming back to its natal place. These are timing frames from those traditions.
        They do not decide what a year will bring.
      </p>
    </div>
  )
}

function Band({
  from,
  to,
  start,
  end,
  top,
  height,
  label,
  color,
}: {
  from: string
  to: string
  start: string
  end: string
  top: number
  height: number
  label: string
  color: string
}) {
  const left = Math.max(0, pct(start < from ? from : start, from, to))
  const right = Math.min(100, pct(end > to ? to : end, from, to))
  const width = Math.max(0.4, right - left)
  return (
    <div
      className="absolute overflow-hidden rounded-sm px-1 text-[10px] leading-none"
      title={label}
      style={{
        left: `${left}%`,
        width: `${width}%`,
        top,
        height,
        background: color,
        color: K.ink,
        whiteSpace: 'nowrap',
        textOverflow: 'ellipsis',
      }}
    >
      {width > 6 ? label : ''}
    </div>
  )
}

function Tick({
  from,
  to,
  date,
  top,
  label,
}: {
  from: string
  to: string
  date: string
  top: number
  label: string
}) {
  if (date < from || date > to) return null
  return (
    <div
      title={label || date}
      className="absolute w-1 rounded-full"
      style={{ left: `${pct(date, from, to)}%`, top, height: 12, background: ACCENT.hi }}
    />
  )
}

function transitBands(detail: TimelineDetail, overview: TimelineOverview) {
  if (!detail.transitPartial) return detail.transits.length ? detail.transits : overview.transits
  const coarse = overview.transits.filter((p) => p.end < detail.transitFrom || p.start > detail.transitTo)
  return [...coarse, ...detail.transits]
}

function RecordBlock({ title, empty, lines }: { title: string; empty: string; lines: string[] }) {
  return (
    <div className="mt-3">
      <h3 className="text-sm font-semibold" style={{ color: K.ink }}>
        {title}
      </h3>
      {lines.length === 0 ? (
        <p className="text-sm" style={{ color: K.inkDim }}>
          {empty}
        </p>
      ) : (
        <ul className="mt-1 grid gap-1 text-sm" style={{ color: K.inkDim }}>
          {lines.map((line, i) => (
            <li key={`${title}-${i}`}>{line}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
