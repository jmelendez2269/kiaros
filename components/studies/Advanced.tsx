'use client'

import { useState } from 'react'
import { Download, Telescope } from 'lucide-react'
import { researchSky } from '@/app/(app)/insights/research/analysis'
import { aspects, planets, options, label, type Observation, type Study } from '@/lib/studies/model'
import { around, rate, seasons, week, type SkyRule, type Buckets } from '@/lib/studies/advanced'

const modes = [
  'Original comparison',
  'Weekdays & weekends',
  'Day of week',
  'Season by month',
  'Before, during & after',
  'Another sky condition',
  'Natal houses',
  'Applying & separating',
  'Retrograde shadows',
]
const field =
  'block w-full min-w-0 rounded-xl border border-border bg-stone-950 px-3 py-2 mt-1 min-h-11 text-bone'
const button =
  'flex items-center justify-center gap-2 min-h-11 border border-moss-200/40 rounded-full text-moss-200 px-3 hover:bg-moss-900/30 disabled:opacity-60'
const note =
  'Approximate 95% Wilson ranges assume independent days. Consecutive answers can be related. Small groups and repeated comparisons can be misleading. These results cannot establish a cause.'
const defaults: SkyRule = {
  kind: 'lunar_phase',
  key: 'Full',
  planet: 'Moon',
  aspect: 'trine',
  natal: 'Venus',
  orb: 5,
}
function pick(name: string, values: string[], current: string, onChange: (value: string) => void) {
  return (
    <label>
      {name}
      <select className={field} value={current} onChange={(e) => onChange(e.target.value)}>
        {values.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  )
}
function download(lines: string[]) {
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'kairos-research.txt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Advanced({
  study,
  observations,
  dates,
  today,
}: {
  study: Study
  observations: Observation[]
  dates: string[]
  today: string
}) {
  const [mode, choose] = useState(0)
  const [rule, setRule] = useState<SkyRule>(defaults)
  const [sky, show] = useState<Buckets | null>(null)
  const [pending, wait] = useState(false)
  const [error, say] = useState('')
  const [width, setWidth] = useState('1')
  const [split, toggle] = useState(false)
  const [filter, restrict] = useState('All recorded days')
  const base = label(study)
  const end = study.finished ?? today
  const rows = observations.filter((o) => o.day >= study.started && o.day <= end)
  const matches = new Set(dates.filter((d) => d <= end && d >= study.started))
  const custom = mode >= 5
  const kind = rule.kind
  const basic = kind === 'lunar_phase' || kind === 'lunar_sign' || kind === 'retrograde'
  const ready = !custom || !!sky
  const combined = mode !== 0 && mode !== 4 && split
  const description = [
    base,
    'Monday–Friday vs Saturday–Sunday',
    'Each weekday',
    'Three-month groups',
    width + ' day(s) on either side of ' + base + ' within the study. Equal gaps count as Between.',
    basic ? label({ condition_type: kind, condition_key: rule.key }) : '',
    rule.planet + ' through your current natal houses',
    rule.planet +
      ' ' +
      rule.aspect +
      ' natal ' +
      rule.natal +
      ' · ' +
      rule.orb +
      '° orb. Applying means closer to exact than yesterday using your current chart.',
    rule.planet +
      ' · Direct passes through the degrees retraced during retrograde. Station days are approximate.',
  ][mode]
  function adjust(change: Partial<SkyRule>) {
    show(null)
    say('')
    setRule({ ...rule, ...change })
  }
  async function calculate() {
    wait(true)
    say('')
    try {
      const res = await researchSky(study.id, rule)
      if ('error' in res) say(res.error)
      else show(res.days)
    } catch {
      say('Could not calculate this comparison. Please try again.')
    } finally {
      wait(false)
    }
  }
  const groups = new Map<string, Observation[]>()
  if (ready)
    for (const o of rows) {
      const d = new Date(o.day + 'T12:00:00Z')
      const wd = d.getUTCDay()
      const weekend = wd === 0 || wd === 6
      if (
        (filter === 'Weekends' && !weekend) ||
        (filter === 'Weekdays' && weekend) ||
        (week.includes(filter) && week[wd] !== filter)
      )
        continue
      const original = o.matched ? base : 'Other days'
      const key =
        mode === 0
          ? original
          : mode === 1
            ? weekend
              ? 'Weekend'
              : 'Weekday'
            : mode === 2
              ? week[wd]
              : mode === 3
                ? seasons[Math.floor(((d.getUTCMonth() + 1) % 12) / 3)]
                : mode === 4
                  ? around(o.day, matches, Number(width))
                  : (sky?.[o.day] ?? 'Refresh comparison')
      const title = key + (combined ? ' · ' + original : '')
      if (!groups.has(title)) groups.set(title, [])
      groups.get(title)!.push(o)
    }
  const order = [
    [base, 'Other days'],
    ['Weekday', 'Weekend'],
    week,
    seasons,
    ['Before', 'During', 'After', 'Between', 'Outside'],
    ['Present', 'Absent'],
    [],
    ['Applying', 'Exact', 'Separating', 'Unchanged', 'Outside orb'],
    ['Pre-shadow', 'Retrograde', 'Post-shadow', 'Direct'],
  ][mode]
  const rank = (title: string) => order.findIndex((k) => title === k || title.startsWith(k + ' · '))
  const results = Array.from(groups, ([title, entries]) => ({ title, ...rate(entries) })).sort(
    (a, b) => rank(a.title) - rank(b.title) || a.title.localeCompare(b.title, 'en', { numeric: true }),
  )
  const summary = results.map(
    (r) =>
      r.title +
      ' · ' +
      (r.percent === null
        ? 'No definite answers'
        : r.yes + '/' + r.known + ' yes · ' + r.percent + '% · range ' + r.interval) +
      ' · ' +
      r.unsure +
      ' unsure',
  )
  return (
    <section className="min-w-0 rounded-2xl border border-border bg-stone-950/40 p-4 text-sm">
      <h3 className="font-display text-xl text-moss-200">
        <Telescope className="inline mr-2" size={18} />
        Advanced comparisons & report
      </h3>
      <div className="grid min-w-0 gap-4 pt-3">
        <p className="text-bone-muted">
          Try a different explanation. Your original question and answers stay unchanged.
        </p>
        <fieldset disabled={pending} className="grid min-w-0 gap-3">
          {pick('Compare by', modes, modes[mode], (v) => {
            const m = modes.indexOf(v)
            choose(m)
            toggle(m === 5)
            restrict('All recorded days')
            adjust({
              ...defaults,
              kind: m === 6 ? 'house' : m === 7 ? 'aspect' : m === 8 ? 'shadow' : 'lunar_phase',
              planet: m === 8 ? 'Mercury' : 'Moon',
            })
          })}
          {mode === 4 && pick('Days on each side', ['1', '2', '3', '7'], width, setWidth)}
          {mode === 5 && basic && (
            <>
              {pick(
                'Second condition',
                ['Moon phase', 'Moon sign', 'Retrograde'],
                rule.kind === 'lunar_phase'
                  ? 'Moon phase'
                  : rule.kind === 'lunar_sign'
                    ? 'Moon sign'
                    : 'Retrograde',
                (v) => {
                  const kind =
                    v === 'Moon phase' ? 'lunar_phase' : v === 'Moon sign' ? 'lunar_sign' : 'retrograde'
                  adjust({ kind, key: options[kind][0] })
                },
              )}
              {pick('Look for', options[kind], rule.key, (key) => adjust({ key }))}
            </>
          )}
          {mode >= 6 &&
            pick(
              'Transiting planet',
              mode === 8 ? ['Mercury', 'Venus', 'Mars'] : planets,
              rule.planet,
              (planet) => adjust({ planet }),
            )}
          {mode === 7 && (
            <>
              {pick('Aspect', aspects, rule.aspect, (aspect) => adjust({ aspect }))}
              {pick('Natal planet', planets, rule.natal, (natal) => adjust({ natal }))}
              <label>
                Orb · {rule.orb}° from exact
                <input
                  className="block w-full min-h-10"
                  type="range"
                  min="0.1"
                  max="15"
                  step="0.1"
                  value={rule.orb}
                  onChange={(e) => adjust({ orb: e.target.valueAsNumber })}
                />
              </label>
            </>
          )}
          {[0, 4, 5, 6, 7, 8].includes(mode) &&
            pick('Include', ['All recorded days', 'Weekdays', 'Weekends', ...week], filter, restrict)}
          {mode !== 0 && mode !== 4 && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={split} onChange={(e) => toggle(e.target.checked)} />
              Separate {base} days from other days
            </label>
          )}
          <p className="text-bone-muted">
            {description}
            {custom ? ' · Noon UTC' : ''}
          </p>
          {custom && !ready && (
            <button type="button" className={button} onClick={calculate}>
              {pending ? 'Calculating…' : 'Compare recorded days'}
            </button>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="text-amber-200">
            {error}
          </p>
        )}
        {ready &&
          (!results.length ? (
            <p>No entries in this selection.</p>
          ) : (
            <>
              <div className="grid max-h-80 gap-3 overflow-auto" aria-live="polite">
                {results.map((r) => (
                  <div key={r.title}>
                    <div className="flex flex-wrap justify-between gap-1">
                      <span>{r.title}</span>
                      <strong>{r.percent === null ? '—' : r.percent + '%'}</strong>
                    </div>
                    <div className="my-1.5 h-1.5 rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-moss-200"
                        style={{ width: (r.percent ?? 0) + '%' }}
                      />
                    </div>
                    <div className="text-xs text-bone-muted">
                      {r.yes} of {r.known} yes · {r.unsure} unsure {r.interval && ' · range ' + r.interval}
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs leading-relaxed text-bone-muted">
                Only groups with entries appear. {note}
              </p>
              <button
                type="button"
                className={button}
                onClick={() =>
                  download([
                    'Kairos · Private research',
                    study.title,
                    study.started + ' – ' + end,
                    base,
                    study.threshold != null
                      ? study.metric + ' ≥ ' + study.threshold + ' counts as yes'
                      : 'Yes / no',
                    modes[mode],
                    description,
                    filter,
                    combined ? 'Split by ' + base : '',
                    '',
                    ...summary,
                    '',
                    'Only groups with entries appear. Unsure answers are excluded from rates.',
                    note,
                  ])
                }
              >
                <Download size={16} />
                Download private report
              </button>
              <p className="text-xs text-bone-muted">
                Text file with your question and these totals. Private notes stay here.
              </p>
            </>
          ))}
      </div>
    </section>
  )
}
