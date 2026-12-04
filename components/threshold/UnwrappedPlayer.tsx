'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { K } from '@/components/almanac/tokens'
import { reflectionShareCard } from '@/lib/reflections/share-card'
import { EMPTY_ANSWERS, monthName, type TransitResonance, type UnwrappedAnswers, type WrappedCarryItem, type WrappedData, type WrappedMonth } from '@/lib/reflections/wrapped'
import type { WrappedReportState } from '@/lib/threshold/load-wrapped'

/** Yearly Unwrapped is an Insights card: it wears Insights cyan wherever it plays. */
const ACCENT = FEATURE_ACCENT.insights
const SERIF = 'var(--font-display), Georgia, serif'
/** How long a frame with nothing to tap stays before moving on. */
const FRAME_MS = 8000
const MOON_GLYPH: Record<string, string> = {
  New: '🌑', 'Waxing Crescent': '🌒', 'First Quarter': '🌓', 'Waxing Gibbous': '🌔',
  Full: '🌕', 'Waning Gibbous': '🌖', 'Last Quarter': '🌗', 'Waning Crescent': '🌘',
}

type CarryChoice = Record<WrappedCarryItem['key'], boolean>

interface Props {
  data: WrappedData
  report: WrappedReportState
  planYear: number
  /** Prepares the written Unwrapped. Resolves to an error message, or null once it is on its way. */
  prepare: () => Promise<string | null>
  carryItems: WrappedCarryItem[]
  carry: CarryChoice
  onCarry: (key: WrappedCarryItem['key'], value: boolean) => void
  /** After the last frame: on to intentions (or, for a lapsed member, to a plan). */
  onFinish: () => void
  finishLabel: string
  /** Extra actions under the cover (skip, build as-is, not now). */
  coverActions?: ReactNode
  /** Coming back from the next step: start on the last frame, already unwrapped. */
  resumeAtEnd?: boolean
  /** What the member already told their year, when they have answered before. */
  answers?: UnwrappedAnswers | null
}

/** A change to the member's answers, as the answers API takes it. */
interface AnswersPatch {
  bestMonth?: string | null
  hardestMonth?: string | null
  words?: string[]
  transit?: { id: string; title: string; resonance: TransitResonance } | null
}

type SaveAnswers = (patch: AnswersPatch) => void

interface Frame {
  key: string
  label: string
  interactive: boolean
  render: () => ReactNode
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = () => setReduced(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  return reduced
}

function seeded(seed: number) {
  let h = seed || 1
  return () => ((h = (h * 16807) % 2147483647) / 2147483647)
}

function Stars({ seed, count }: { seed: number; count: number }) {
  const rand = seeded(seed)
  return (
    <svg aria-hidden viewBox="0 0 220 440" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full">
      {Array.from({ length: count }, (_, i) => <circle key={i} cx={rand() * 220} cy={rand() * 440} r={rand() * 0.9 + 0.25} fill={K.ink} opacity={rand() * 0.45 + 0.1} />)}
    </svg>
  )
}

function shortDate(date: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

/** "Feb 14 – Apr 4", with years shown when the span crosses one. */
function dateSpan(start: string, end: string) {
  if (start.slice(0, 4) === end.slice(0, 4)) return `${shortDate(start)} – ${shortDate(end)}`
  return `${shortDate(start)}, ${start.slice(0, 4)} – ${shortDate(end)}, ${end.slice(0, 4)}`
}

function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-[0.8125rem] font-semibold tracking-wide" style={{ color: ACCENT.hi }}>{children}</p>
}

function Big({ children, size = 34 }: { children: ReactNode; size?: number }) {
  return <h2 style={{ fontFamily: SERIF, fontWeight: 500, fontSize: size, lineHeight: 1.1, color: K.ink }}>{children}</h2>
}

function Small({ children }: { children: ReactNode }) {
  return <p className="mt-3 max-w-sm text-[15px] leading-relaxed" style={{ color: K.inkDim }}>{children}</p>
}

const chip = 'rounded-full border px-4 py-2 text-sm transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60'

/* ── Frames ─────────────────────────────────────────────────────────────── */

function CountUp({ to, reduced }: { to: number; reduced: boolean }) {
  const [value, setValue] = useState(reduced ? to : 0)
  useEffect(() => {
    if (reduced) { setValue(to); return }
    let frame = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 1400)
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [to, reduced])
  return <>{value}</>
}

function GuessFrame({ data }: { data: WrappedData }) {
  const guess = data.guess!
  const [picked, setPicked] = useState<string | null>(null)
  const max = Math.max(1, ...data.months.map(m => m.days))
  const answer = data.months.find(m => m.month === guess.answer)!
  return (
    <div className="space-y-5">
      <Kicker>Before we look</Kicker>
      <Big size={30}>Which month do you think you showed up most?</Big>
      {!picked ? (
        <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Choose a month">
          {guess.options.map(m => (
            <button key={m} type="button" onClick={() => setPicked(m)} className={`${chip} py-3 text-base`}
              style={{ borderColor: `${ACCENT.base}55`, color: K.ink, background: `${ACCENT.deeper}22` }}>
              {monthName(m)}
            </button>
          ))}
        </div>
      ) : (
        <div className="space-y-4" aria-live="polite">
          <p style={{ fontFamily: SERIF, fontSize: 24, color: K.ink }}>
            {picked === guess.answer ? 'You knew it.' : `It was ${answer.name}.`}{' '}
            <span style={{ color: K.inkDim, fontSize: 17 }}>{answer.days} days.</span>
          </p>
          <div className="flex h-32 items-end gap-1.5" aria-hidden>
            {data.months.map((m, i) => (
              <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                <div className="uw-bar w-full rounded-t"
                  style={{ height: `${Math.max(4, (m.days / max) * 100)}px`, animationDelay: `${i * 60}ms`,
                    background: m.month === guess.answer ? ACCENT.hi : m.month === picked ? `${ACCENT.base}88` : `${K.ink}2a` }} />
                <span className="text-[10px]" style={{ color: K.inkDim }}>{m.name.slice(0, 1)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function StarsFrame({ data, reduced }: { data: WrappedData; reduced: boolean }) {
  const fullest = [...data.months].sort((a, b) => b.days - a.days)[0]
  const rand = seeded(data.year)
  let n = 0
  return (
    <div className="space-y-4">
      <Kicker>Your year in stars</Kicker>
      <svg viewBox="0 0 330 150" className="w-full" aria-hidden>
        {data.months.map((m, i) => (
          <g key={m.month}>
            {Array.from({ length: m.days }, (_, d) => {
              const delay = (n++) * Math.min(18, 1800 / Math.max(1, data.observedDays))
              return <circle key={d} className="uw-star" cx={i * 30 + 6 + rand() * 18} cy={8 + rand() * 120} r={1.1 + rand() * 1.3}
                fill={m === fullest ? ACCENT.hi : K.ink} opacity={0.55 + rand() * 0.45} style={{ animationDelay: `${delay}ms` }} />
            })}
            <text x={i * 30 + 15} y={146} textAnchor="middle" fontSize="9" fill={K.inkDim}>{m.name.slice(0, 1)}</text>
          </g>
        ))}
      </svg>
      <div>
        <p style={{ fontFamily: SERIF, fontSize: 88, lineHeight: 1, color: ACCENT.hi }}><CountUp to={data.observedDays} reduced={reduced} /></p>
        <Small>
          {data.observedDays === 1 ? 'day' : 'days'} you showed up here, January through November. Each star is one of them.
          {fullest && fullest.days > 0 ? ` ${fullest.name} shone brightest, with ${fullest.days}.` : ''}
        </Small>
      </div>
    </div>
  )
}

function SkyFrame({ data }: { data: WrappedData }) {
  const [open, setOpen] = useState<string | null>(null)
  const personal = data.transits.some(t => t.personal)
  return (
    <div className="space-y-4">
      <Kicker>Your sky in {data.year}</Kicker>
      <Big size={28}>{personal ? 'The sky that moved through your chart' : 'The sky you moved through'}</Big>
      <ul className="grid gap-2.5" style={{ listStyle: 'none' }}>
        {data.transits.map(t => {
          const isOpen = open === t.id
          return (
            <li key={t.id}>
              <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.id)}
                className="w-full rounded-2xl border p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style={{ borderColor: isOpen ? `${ACCENT.base}88` : K.line, background: isOpen ? `${ACCENT.deeper}33` : `${K.bg}99` }}>
                <span className="flex items-center justify-between gap-3">
                  <span style={{ fontFamily: SERIF, fontSize: 19, color: K.ink }}>{t.title}</span>
                  <span aria-hidden style={{ color: ACCENT.hi }}>{isOpen ? '−' : '+'}</span>
                </span>
                {t.theme ? <span className="mt-1 block text-sm" style={{ color: ACCENT.hi }}>{t.theme}</span> : null}
                <span className="mt-0.5 block text-xs" style={{ color: K.inkDim }}>{dateSpan(t.start, t.end)}</span>
                {isOpen ? (
                  <span className="mt-3 block text-sm leading-relaxed" style={{ color: K.inkDim }}>
                    {t.meaning ? <span className="mb-2 block" style={{ color: K.ink }}>{t.meaning}</span> : null}
                    {t.subtitle ? `${t.subtitle}. ` : ''}
                    {t.daysRecorded > 0
                      ? `You were here on ${t.daysRecorded} ${t.daysRecorded === 1 ? 'day' : 'days'} while it was overhead.`
                      : 'It moved through quietly, off the page.'}
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-xs" style={{ color: K.inkDim }}>Tap one to read more.</p>
    </div>
  )
}

function RhythmFrame({ data }: { data: WrappedData }) {
  const rhythm = data.rhythm!
  const [selected, setSelected] = useState(rhythm.brightest ?? Object.keys(rhythm.lines)[0] ?? 'Full')
  const max = Math.max(1, ...rhythm.phases.map(p => p.checkIns))
  const current = rhythm.phases.find(p => p.phase === selected)
  return (
    <div className="space-y-4">
      <Kicker>Your rhythm</Kicker>
      <Big size={28}>{rhythm.brightest ? `You ran brightest near the ${rhythm.brightest} Moon` : 'How you moved with the moon'}</Big>
      <div className="relative mx-auto aspect-square w-full max-w-[260px]">
        <svg viewBox="-110 -110 220 220" className="absolute inset-0 h-full w-full" aria-hidden>
          <circle r="78" fill="none" stroke={`${K.ink}22`} strokeDasharray="2 5" />
        </svg>
        {rhythm.phases.map((p, i) => {
          const angle = (i / 8) * Math.PI * 2 - Math.PI / 2
          const size = 30 + (p.checkIns / max) * 18
          const on = p.phase === selected
          return (
            <button key={p.phase} type="button" aria-pressed={on} aria-label={`${p.phase} Moon, ${p.checkIns} check-ins`}
              onClick={() => setSelected(p.phase)}
              className={`absolute flex items-center justify-center rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 ${p.phase === rhythm.brightest ? 'uw-glow' : ''}`}
              style={{ ['--uw-glow' as string]: ACCENT.base, width: size, height: size, left: `calc(50% + ${Math.cos(angle) * 36}% - ${size / 2}px)`, top: `calc(50% + ${Math.sin(angle) * 36}% - ${size / 2}px)`,
                fontSize: size * 0.55, borderColor: on ? ACCENT.hi : 'transparent', background: on ? `${ACCENT.deeper}55` : 'transparent' }}>
              <span aria-hidden>{MOON_GLYPH[p.phase] ?? '●'}</span>
            </button>
          )
        })}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span style={{ fontFamily: SERIF, fontSize: 18, color: K.ink }}>{selected}</span>
          <span className="text-xs" style={{ color: K.inkDim }}>{current?.checkIns ?? 0} check-ins</span>
        </div>
      </div>
      <p className="min-h-[3em] text-sm leading-relaxed" style={{ color: K.inkDim }} aria-live="polite">
        {rhythm.lines[selected] ?? `Still gathering under the ${selected} Moon. Nothing to read into yet.`}
      </p>
    </div>
  )
}

function ThemesFrame({ data }: { data: WrappedData }) {
  const [open, setOpen] = useState<string | null>(null)
  const max = Math.max(1, ...data.themes.map(t => t.distinctDays))
  const headline = data.story.showed
  const current = data.themes.find(t => t.key === open)
  return (
    <div className="space-y-4">
      <Kicker>What kept showing up</Kicker>
      <Big size={headline ? 30 : 28}>{headline?.big ?? 'The threads that ran through your year'}</Big>
      {headline?.small ? <Small>{headline.small}</Small> : null}
      <div className="flex flex-wrap items-center justify-center gap-3 py-2">
        {data.themes.map((t, i) => {
          const size = 74 + (t.distinctDays / max) * 46
          return (
            <button key={t.key} type="button" aria-pressed={open === t.key} onClick={() => setOpen(open === t.key ? null : t.key)}
              className="uw-float flex items-center justify-center rounded-full border p-2 text-center text-[13px] leading-tight transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              style={{ width: size, height: size, animationDelay: `${i * 0.7}s`, color: K.ink,
                borderColor: open === t.key ? ACCENT.hi : `${ACCENT.base}55`, background: `radial-gradient(circle at 30% 30%, ${ACCENT.base}44, ${ACCENT.deeper}22)` }}>
              {t.label}
            </button>
          )
        })}
      </div>
      <p className="min-h-[1.5em] text-center text-sm" style={{ color: K.inkDim }} aria-live="polite">
        {current ? `${current.label}: on ${current.distinctDays} ${current.distinctDays === 1 ? 'day' : 'days'}${current.recurring ? ', and it kept coming back' : ''}.` : 'Tap a thread.'}
      </p>
    </div>
  )
}

function MonthsFrame({ data }: { data: WrappedData }) {
  const fullestIndex = data.months.reduce((best, m, i, all) => (m.days > all[best].days ? i : best), 0)
  const [index, setIndex] = useState(fullestIndex)
  const month = data.months[index]
  return (
    <div className="space-y-5">
      <Kicker>Month by month</Kicker>
      <div className="flex justify-center gap-1.5" role="group" aria-label="Choose a month">
        {data.months.map((m, i) => (
          <button key={m.month} type="button" aria-pressed={i === index} aria-label={m.name} onClick={() => setIndex(i)}
            className="h-7 w-5 rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
            style={{ background: i === index ? ACCENT.hi : m.days > 0 ? `${ACCENT.base}55` : `${K.ink}1a` }}>
            <span aria-hidden className="text-[9px]" style={{ color: i === index ? K.bg : K.inkDim }}>{m.name.slice(0, 1)}</span>
          </button>
        ))}
      </div>
      <div key={month.month} className="uw-frame min-h-[11rem] space-y-2" aria-live="polite">
        <Big size={36}>{month.name}</Big>
        <p className="text-sm" style={{ color: ACCENT.hi }}>
          {month.days > 0 ? `${month.days} ${month.days === 1 ? 'day' : 'days'} recorded` : 'A quieter month on the page'}
        </p>
        <Small>{month.line ?? (month.days > 0 ? 'Its look back is waiting for you in Insights.' : 'Time lived off the page is still time lived.')}</Small>
      </div>
      <div className="flex justify-between">
        <button type="button" disabled={index === 0} onClick={() => setIndex(i => i - 1)} className={chip} style={{ borderColor: K.lineHi, color: K.ink, opacity: index === 0 ? 0.4 : 1 }}>← {index > 0 ? data.months[index - 1].name : ''}</button>
        <button type="button" disabled={index === data.months.length - 1} onClick={() => setIndex(i => i + 1)} className={chip} style={{ borderColor: K.lineHi, color: K.ink, opacity: index === data.months.length - 1 ? 0.4 : 1 }}>{index < data.months.length - 1 ? data.months[index + 1].name : ''} →</button>
      </div>
    </div>
  )
}

function CarryFrame({ items, carry, onCarry, year, planYear, onDone }: {
  items: WrappedCarryItem[]; carry: CarryChoice; onCarry: Props['onCarry']; year: number; planYear: number; onDone: () => void
}) {
  const [index, setIndex] = useState(0)
  const [dx, setDx] = useState(0)
  const start = useRef<number | null>(null)
  const item = items[index]
  const decide = (value: boolean) => {
    onCarry(item.key, value)
    setDx(0)
    if (index + 1 >= items.length) onDone()
    else setIndex(i => i + 1)
  }
  if (!item) {
    return (
      <div className="space-y-3">
        <Kicker>Carry or leave</Kicker>
        <Big size={28}>Sorted.</Big>
        <ul className="space-y-2 text-sm" style={{ color: K.inkDim, listStyle: 'none' }}>
          {items.map(i => <li key={i.key}>{i.label}: <span style={{ color: carry[i.key] ? ACCENT.hi : K.inkDim }}>{carry[i.key] ? `into ${planYear}` : `left in ${year}`}</span></li>)}
        </ul>
        <button type="button" onClick={() => setIndex(0)} className="text-sm underline underline-offset-4" style={{ color: K.inkDim }}>Sort again</button>
      </div>
    )
  }
  const lean = dx > 40 ? 'carry' : dx < -40 ? 'leave' : null
  return (
    <div className="space-y-4">
      <Kicker>Carry or leave · {index + 1} of {items.length}</Kicker>
      <Big size={26}>What you set for {year}. Some of it may still be true; some of it may have done its work.</Big>
      <div
        className="relative touch-pan-y select-none rounded-2xl border p-5"
        style={{ transform: `translateX(${dx}px) rotate(${dx / 30}deg)`, transition: start.current === null ? 'transform 0.25s ease' : 'none',
          borderColor: lean === 'carry' ? ACCENT.hi : lean === 'leave' ? K.inkSoft : K.lineHi, background: `${K.bg}cc` }}
        onPointerDown={e => { start.current = e.clientX; (e.target as HTMLElement).setPointerCapture?.(e.pointerId) }}
        onPointerMove={e => { if (start.current !== null) setDx(e.clientX - start.current) }}
        onPointerUp={() => { const d = dx; start.current = null; if (d > 90) decide(true); else if (d < -90) decide(false); else setDx(0) }}
        onPointerCancel={() => { start.current = null; setDx(0) }}
      >
        <p className="text-[11px] uppercase tracking-[0.18em]" style={{ color: K.inkDim }}>{item.label}</p>
        <p className={`mt-2 whitespace-pre-line ${item.key === 'word' ? 'text-3xl italic' : 'text-[15px] leading-relaxed'}`} style={{ fontFamily: item.key === 'word' ? SERIF : undefined, color: K.ink }}>
          {item.text.length > 280 ? `${item.text.slice(0, 277)}…` : item.text}
        </p>
        {lean ? <p className="mt-3 text-sm" style={{ color: lean === 'carry' ? ACCENT.hi : K.inkDim }}>{lean === 'carry' ? `Into ${planYear} →` : `← Leave in ${year}`}</p> : null}
      </div>
      <div className="flex justify-between gap-3">
        <button type="button" onClick={() => decide(false)} className={chip} style={{ borderColor: K.lineHi, color: K.ink }}>← Leave in {year}</button>
        <button type="button" onClick={() => decide(true)} className={chip} style={{ borderColor: ACCENT.base, color: K.bg, background: ACCENT.hi }}>Carry into {planYear} →</button>
      </div>
      <p className="text-center text-xs" style={{ color: K.inkDim }}>Swipe the card, or use the buttons.</p>
    </div>
  )
}

/* ── Frames for a year mostly lived off the page (mode: 'sky') ──────────── */

function ArrivalFrame({ data }: { data: WrappedData }) {
  const big3 = data.bigThree
  return (
    <div className="space-y-3">
      <Kicker>Your {data.year}</Kicker>
      <Big size={32}>
        {data.arrived ? `You arrived in ${monthName(data.arrived)}. The sky was moving through your chart long before that.` : `Most of ${data.year} was lived off the page.`}
      </Big>
      <Small>That&apos;s all right. The sky kept its own record of your year, and you can tell the rest in a few taps.</Small>
      {big3 ? (
        <p className="pt-2 text-sm" style={{ color: ACCENT.hi }}>{big3.sun} Sun · {big3.moon} Moon{big3.rising ? ` · ${big3.rising} Rising` : ''}</p>
      ) : null}
    </div>
  )
}

const RESONANCE: Array<{ value: TransitResonance; label: string; reply: string }> = [
  { value: 'yes', label: 'Yes, it did', reply: 'Then it was part of your year. It will be part of how next year is planned, too.' },
  { value: 'not_really', label: 'Not really', reply: 'Fair enough. The sky offers a lens, not a verdict.' },
  { value: 'not_sure', label: 'Not sure', reply: 'That is honest. Some of these only make sense later.' },
]

function FeatureFrame({ data, answers, save }: { data: WrappedData; answers: UnwrappedAnswers; save: SaveAnswers }) {
  const t = data.feature!
  const picked = answers.transitId === t.id ? answers.resonance : null
  return (
    <div className="space-y-4">
      <Kicker>The biggest one in your chart</Kicker>
      <Big size={30}>{t.title}</Big>
      <p className="text-base" style={{ color: ACCENT.hi }}>{t.theme}</p>
      <p className="text-xs" style={{ color: K.inkDim }}>{dateSpan(t.start, t.end)}</p>
      {t.meaning ? <Small>{t.meaning}</Small> : null}
      <p className="pt-2" style={{ fontFamily: SERIF, fontSize: 21, color: K.ink }}>Does that ring true for your {data.year}?</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Does it ring true?">
        {RESONANCE.map(r => (
          <button key={r.value} type="button" aria-pressed={picked === r.value}
            onClick={() => save({ transit: { id: t.id, title: t.title, resonance: r.value } })}
            className={chip}
            style={{ borderColor: picked === r.value ? ACCENT.base : `${ACCENT.base}55`, color: picked === r.value ? K.bg : K.ink, background: picked === r.value ? ACCENT.hi : `${ACCENT.deeper}22` }}>
            {r.label}
          </button>
        ))}
      </div>
      <p className="min-h-[1.5rem] text-sm" style={{ color: K.inkDim }} aria-live="polite">{RESONANCE.find(r => r.value === picked)?.reply ?? ''}</p>
    </div>
  )
}

function MonthSky({ label, month }: { label: string; month: WrappedMonth }) {
  return (
    <div className="rounded-2xl border p-4" style={{ borderColor: `${ACCENT.base}44`, background: `${K.bg}99` }}>
      <p className="text-xs" style={{ color: K.inkDim }}>{label}</p>
      <p style={{ fontFamily: SERIF, fontSize: 24, color: K.ink }}>{month.name}</p>
      {month.sky.length ? (
        <ul className="mt-2 space-y-1.5" style={{ listStyle: 'none' }}>
          {month.sky.map(e => (
            <li key={e.title} className="text-sm leading-snug">
              <span style={{ color: K.ink }}>{e.title}</span>
              <span className="block" style={{ color: ACCENT.hi }}>{e.theme}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm" style={{ color: K.inkDim }}>A quiet sky that month.</p>}
    </div>
  )
}

function PickMonthsFrame({ data, answers, save }: { data: WrappedData; answers: UnwrappedAnswers; save: SaveAnswers }) {
  const best = data.months.find(m => m.month === answers.bestMonth) ?? null
  const hardest = data.months.find(m => m.month === answers.hardestMonth) ?? null
  const [step, setStep] = useState<'best' | 'hardest' | 'reveal'>(best && hardest ? 'reveal' : best ? 'hardest' : 'best')
  if (step === 'reveal' && best && hardest) {
    return (
      <div className="space-y-4">
        <Kicker>What the sky was doing</Kicker>
        <Big size={28}>Your best month and your hardest, under the sky</Big>
        <div className="grid gap-2.5">
          <MonthSky label="Felt best" month={best} />
          <MonthSky label="Felt hardest" month={hardest} />
        </div>
        <button type="button" onClick={() => setStep('best')} className="text-sm underline underline-offset-4" style={{ color: K.inkDim }}>Choose again</button>
      </div>
    )
  }
  const choosingBest = step === 'best'
  return (
    <div className="space-y-5">
      <Kicker>Tell it your way</Kicker>
      <Big size={30}>{choosingBest ? `Which month of ${data.year} felt best?` : 'And which one felt hardest?'}</Big>
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={choosingBest ? 'Month that felt best' : 'Month that felt hardest'}>
        {data.months.map(m => {
          const taken = !choosingBest && m.month === answers.bestMonth
          return (
            <button key={m.month} type="button" disabled={taken}
              onClick={() => {
                if (choosingBest) { save({ bestMonth: m.month, ...(answers.hardestMonth === m.month ? { hardestMonth: null } : {}) }); setStep('hardest') }
                else { save({ hardestMonth: m.month }); setStep('reveal') }
              }}
              className={`${chip} py-2.5`}
              style={{ borderColor: `${ACCENT.base}55`, color: K.ink, background: `${ACCENT.deeper}22`, opacity: taken ? 0.35 : 1 }}>
              {m.name.slice(0, 3)}
            </button>
          )
        })}
      </div>
      {!choosingBest ? (
        <button type="button" onClick={() => setStep('best')} className="text-sm underline underline-offset-4" style={{ color: K.inkDim }}>← Back to the best month</button>
      ) : null}
    </div>
  )
}

const WORD_IDEAS = ['Rest', 'Change', 'Growth', 'Courage', 'Home', 'Healing', 'Love', 'Grief', 'Work', 'Play', 'Patience', 'Becoming']

function WordsFrame({ data, answers, save }: { data: WrappedData; answers: UnwrappedAnswers; save: SaveAnswers }) {
  const [words, setWords] = useState<string[]>(answers.words)
  const [draft, setDraft] = useState('')
  const [kept, setKept] = useState(answers.words.length > 0)
  const add = (w: string) => {
    const word = w.trim().replace(/\s+/g, ' ').slice(0, 24)
    if (!word || words.length >= 3 || words.some(x => x.toLowerCase() === word.toLowerCase())) return
    setWords([...words, word]); setKept(false)
  }
  const remove = (w: string) => { setWords(words.filter(x => x !== w)); setKept(false) }
  return (
    <div className="space-y-4">
      <Kicker>Three words</Kicker>
      <Big size={30}>If {data.year} had three words, what would they be?</Big>
      <div className="flex min-h-[2.75rem] flex-wrap gap-2" aria-live="polite">
        {words.map(w => (
          <button key={w} type="button" onClick={() => remove(w)} aria-label={`Remove ${w}`} className={chip}
            style={{ borderColor: ACCENT.base, color: K.bg, background: ACCENT.hi }}>{w} ×</button>
        ))}
        {words.length === 0 ? <span className="self-center text-sm" style={{ color: K.inkDim }}>Tap a word below, or write your own.</span> : null}
      </div>
      {words.length < 3 ? (
        <>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(draft); setDraft('') }}>
            <label className="sr-only" htmlFor="uw-word">A word for your year</label>
            <input id="uw-word" value={draft} onChange={e => setDraft(e.target.value)} maxLength={24} placeholder="Your own word"
              className="min-w-0 flex-1 rounded-full border bg-transparent px-4 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
              style={{ borderColor: K.lineHi, color: K.ink }} />
            <button type="submit" className={chip} style={{ borderColor: K.lineHi, color: K.ink }}>Add</button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {WORD_IDEAS.filter(w => !words.includes(w)).map(w => (
              <button key={w} type="button" onClick={() => add(w)} className="rounded-full border px-3 py-1 text-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
                style={{ borderColor: `${ACCENT.base}44`, color: K.inkDim }}>{w}</button>
            ))}
          </div>
        </>
      ) : null}
      {words.length > 0 ? (
        <button type="button" disabled={kept} onClick={() => { save({ words }); setKept(true) }} className={chip}
          style={{ borderColor: ACCENT.base, color: kept ? ACCENT.hi : K.bg, background: kept ? 'transparent' : ACCENT.hi }}>
          {kept ? 'Kept ✓' : words.length === 3 ? 'Keep these three' : `Keep ${words.length === 1 ? 'this one' : 'these two'}`}
        </button>
      ) : null}
    </div>
  )
}

async function downloadCard(title: string, text: string) {
  const svgUrl = URL.createObjectURL(new Blob([reflectionShareCard(title, text)], { type: 'image/svg+xml' }))
  try {
    const picture = new Image()
    picture.src = svgUrl
    await picture.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1080
    const context = canvas.getContext('2d')
    if (!context) return false
    context.drawImage(picture, 0, 0)
    const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!png) return false
    const pngUrl = URL.createObjectURL(png)
    const link = document.createElement('a')
    link.href = pngUrl
    link.download = 'my-year-unwrapped.png'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000)
    return true
  } catch {
    return false
  } finally {
    URL.revokeObjectURL(svgUrl)
  }
}

function FinaleFrame({ data, answers, planYear, onFinish, finishLabel }: { data: WrappedData; answers: UnwrappedAnswers; planYear: number; onFinish: () => void; finishLabel: string }) {
  const [shareError, setShareError] = useState('')
  const sky = data.mode === 'sky'
  const best = answers.bestMonth ? monthName(answers.bestMonth) : null
  const shareText = data.story.carry?.big
    ?? (sky
      ? [answers.words.length ? `${data.year} in ${answers.words.length === 3 ? 'three words' : 'a word or two'}: ${answers.words.join(', ')}.` : null, best ? `${best} felt best.` : null, data.word ? `My word was ${data.word}.` : null].filter(Boolean).join(' ')
      : [data.word ? `My word was ${data.word}.` : null, data.observedDays ? `I showed up on ${data.observedDays} days.` : null].filter(Boolean).join(' '))
  return (
    <div className="space-y-5">
      <Kicker>That was {data.year}</Kicker>
      <Big size={38}>{data.displayName ? `${data.displayName}, your` : 'Your'} {data.year}, unwrapped.</Big>
      <dl className="grid grid-cols-2 gap-3 text-sm">
        {data.word ? <div><dt style={{ color: K.inkDim }}>Your word</dt><dd className="italic" style={{ fontFamily: SERIF, fontSize: 22, color: K.ink }}>{data.word}</dd></div> : null}
        {sky && answers.words.length ? <div><dt style={{ color: K.inkDim }}>In your words</dt><dd className="italic" style={{ fontFamily: SERIF, fontSize: 19, color: K.ink }}>{answers.words.join(' · ')}</dd></div> : null}
        {sky && best ? <div><dt style={{ color: K.inkDim }}>Felt best</dt><dd style={{ fontFamily: SERIF, fontSize: 22, color: ACCENT.hi }}>{best}</dd></div> : null}
        {sky && data.feature ? <div className="col-span-2"><dt style={{ color: K.inkDim }}>Your biggest sky</dt><dd style={{ color: K.ink }}>{data.feature.title}<span className="block text-xs" style={{ color: ACCENT.hi }}>{data.feature.theme}</span></dd></div> : null}
        {!sky && data.observedDays ? <div><dt style={{ color: K.inkDim }}>Days you showed up</dt><dd style={{ fontFamily: SERIF, fontSize: 22, color: ACCENT.hi }}>{data.observedDays}</dd></div> : null}
        {data.themes[0] ? <div><dt style={{ color: K.inkDim }}>Your thread</dt><dd style={{ color: K.ink }}>{data.themes[0].label}</dd></div> : null}
        {data.rhythm?.brightest ? <div><dt style={{ color: K.inkDim }}>Brightest moon</dt><dd style={{ color: K.ink }}>{data.rhythm.brightest} Moon</dd></div> : null}
      </dl>
      {data.story.carry ? <p className="rounded-2xl border p-4 text-[15px] leading-relaxed" style={{ borderColor: `${ACCENT.base}44`, color: K.ink }}>{data.story.carry.big}</p> : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <button type="button" onClick={onFinish} className={`${chip} px-6 py-3 text-base font-medium`} style={{ borderColor: ACCENT.base, color: K.bg, background: ACCENT.hi }}>{finishLabel}</button>
        {shareText ? (
          <button type="button" className={chip} style={{ borderColor: K.lineHi, color: K.ink }}
            onClick={async () => setShareError((await downloadCard(`My ${data.year}, unwrapped`, shareText)) ? '' : 'Your card could not be downloaded. Please try again.')}>
            Download a share card
          </button>
        ) : null}
      </div>
      {shareError ? <p role="alert" className="text-sm" style={{ color: K.inkDim }}>{shareError}</p> : null}
      {new Date().toISOString().startsWith(`${data.year}-12`) ? (
        <p className="text-xs" style={{ color: K.inkDim }}>December is still yours to live. It will be read in its own look back, and {planYear} is next.</p>
      ) : null}
    </div>
  )
}

/* ── Player ─────────────────────────────────────────────────────────────── */

/**
 * Yearly Unwrapped, played one frame at a time: a cover to unwrap, then
 * frames to tap, guess and swipe, ending with carry or leave and a share
 * card. Frames without data are left out rather than padded.
 */
export function UnwrappedPlayer({ data, report, planYear, prepare, carryItems, carry, onCarry, onFinish, finishLabel, coverActions, resumeAtEnd = false, answers: savedAnswers = null }: Props) {
  const reduced = usePrefersReducedMotion()
  const [answers, setAnswers] = useState<UnwrappedAnswers>(savedAnswers ?? EMPTY_ANSWERS)
  const [saveError, setSaveError] = useState('')
  const save = useCallback<SaveAnswers>(patch => {
    setAnswers(a => ({
      ...a,
      ...(patch.bestMonth !== undefined ? { bestMonth: patch.bestMonth } : {}),
      ...(patch.hardestMonth !== undefined ? { hardestMonth: patch.hardestMonth } : {}),
      ...(patch.words !== undefined ? { words: patch.words } : {}),
      ...(patch.transit !== undefined ? { transitId: patch.transit?.id ?? null, transitTitle: patch.transit?.title ?? null, resonance: patch.transit?.resonance ?? null } : {}),
    }))
    setSaveError('')
    fetch('/api/reflections/wrapped/answers', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ year: data.year, ...patch }) })
      .then(res => { if (!res.ok) throw new Error(String(res.status)) })
      .catch(() => setSaveError("Your answer is here, but it couldn't be saved just now. Try it again in a moment."))
  }, [data.year])
  const [opened, setOpened] = useState(resumeAtEnd)
  const [opening, setOpening] = useState(false)
  const [waiting, setWaiting] = useState(report === 'preparing')
  const [prepareError, setPrepareError] = useState('')
  const [index, setIndex] = useState(resumeAtEnd ? Number.MAX_SAFE_INTEGER : 0)
  const [paused, setPaused] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)

  const frames = useMemo<Frame[]>(() => {
    const list: Frame[] = []
    const { story } = data
    if (story.year) list.push({ key: 'year', label: 'Your year', interactive: false, render: () => (
      <div className="space-y-2"><Kicker>Your year</Kicker><Big size={story.year!.big.length > 90 ? 28 : 34}>{story.year!.big}</Big>{story.year!.small ? <Small>{story.year!.small}</Small> : null}</div>
    ) })
    const sky = data.mode === 'sky'
    if (sky) list.push({ key: 'arrival', label: `Your ${data.year}`, interactive: false, render: () => <ArrivalFrame data={data} /> })
    if (!sky && data.guess) list.push({ key: 'guess', label: 'Guess your month', interactive: true, render: () => <GuessFrame data={data} /> })
    if (!sky && data.observedDays > 0) list.push({ key: 'stars', label: 'Your year in stars', interactive: false, render: () => <StarsFrame data={data} reduced={reduced} /> })
    if (data.transits.length) list.push({ key: 'sky', label: 'Your sky', interactive: true, render: () => <SkyFrame data={data} /> })
    if (sky && data.feature) list.push({ key: 'feature', label: 'The biggest one', interactive: true, render: () => <FeatureFrame data={data} answers={answers} save={save} /> })
    if (sky && data.months.length) list.push({ key: 'pick-months', label: 'Best and hardest', interactive: true, render: () => <PickMonthsFrame data={data} answers={answers} save={save} /> })
    if (sky) list.push({ key: 'words', label: 'Three words', interactive: true, render: () => <WordsFrame data={data} answers={answers} save={save} /> })
    if (data.rhythm) list.push({ key: 'rhythm', label: 'Your rhythm', interactive: true, render: () => <RhythmFrame data={data} /> })
    if (data.themes.length) list.push({ key: 'themes', label: 'What kept showing up', interactive: true, render: () => <ThemesFrame data={data} /> })
    else if (story.showed) list.push({ key: 'showed', label: 'What showed up', interactive: false, render: () => (
      <div className="space-y-2"><Kicker>What showed up</Kicker><Big>{story.showed!.big}</Big>{story.showed!.small ? <Small>{story.showed!.small}</Small> : null}</div>
    ) })
    if (story.turning) list.push({ key: 'turning', label: 'Turning point', interactive: false, render: () => (
      <div className="space-y-2"><Kicker>Turning point</Kicker>{story.turning!.meta ? <p className="text-sm" style={{ color: K.ember }}>{story.turning!.meta}</p> : null}<Big size={30}>{story.turning!.big}</Big></div>
    ) })
    if (!sky && data.months.length) list.push({ key: 'months', label: 'Month by month', interactive: true, render: () => <MonthsFrame data={data} /> })
    if (story.carry) list.push({ key: 'carry-forward', label: 'Carry forward', interactive: false, render: () => (
      <div className="space-y-2"><Kicker>Carry forward</Kicker><Big size={32}>{story.carry!.big}</Big></div>
    ) })
    if (carryItems.length) list.push({ key: 'carry', label: 'Carry or leave', interactive: true, render: () => (
      <CarryFrame items={carryItems} carry={carry} onCarry={onCarry} year={data.year} planYear={planYear} onDone={() => setIndex(i => i + 1)} />
    ) })
    list.push({ key: 'finale', label: 'Your year, unwrapped', interactive: true, render: () => <FinaleFrame data={data} answers={answers} planYear={planYear} onFinish={onFinish} finishLabel={finishLabel} /> })
    return list
  }, [data, reduced, carryItems, carry, onCarry, planYear, onFinish, finishLabel, answers, save])

  const total = frames.length
  const at = Math.min(index, total - 1)
  const frame = frames[at]

  const go = useCallback((delta: number) => setIndex(i => Math.max(0, Math.min(total - 1, Math.min(i, total - 1) + delta))), [total])

  const open = useCallback(() => {
    setOpening(true)
    window.setTimeout(() => { setOpened(true); setOpening(false); setIndex(0) }, reduced ? 0 : 900)
  }, [reduced])

  // The written Unwrapped arrived while waiting on the cover: open it.
  useEffect(() => {
    if (waiting && report === 'ready') { setWaiting(false); open() }
  }, [waiting, report, open])

  async function unwrap() {
    setPrepareError('')
    if (report !== 'can-prepare') { open(); return }
    setWaiting(true)
    const error = await prepare()
    if (error) { setWaiting(false); setPrepareError(error) }
  }

  // Frames with nothing to tap move on by themselves, unless motion is reduced or the member paused.
  useEffect(() => {
    if (!opened || reduced || paused || frame.interactive || at >= total - 1) return
    const timer = window.setTimeout(() => go(1), FRAME_MS)
    return () => window.clearTimeout(timer)
  }, [opened, reduced, paused, frame, at, total, go])

  useEffect(() => {
    if (!opened) return
    stageRef.current?.focus({ preventScroll: true })
  }, [opened, at])

  function onKey(e: React.KeyboardEvent) {
    if (!opened) return
    const target = e.target as HTMLElement
    if (target !== stageRef.current) return
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1) }
    else if (e.key === ' ') { e.preventDefault(); setPaused(p => !p) }
  }

  const cardStyle = {
    background: `radial-gradient(90% 60% at 80% 0%, ${ACCENT.deeper}55, transparent 65%), linear-gradient(175deg, ${K.bg3}, ${K.bg2} 55%, ${K.midnight})`,
    border: `1px solid ${ACCENT.base}2e`,
  }

  if (!opened) {
    const busy = waiting || opening
    return (
      <section aria-label={`${data.year}, unwrapped`} className="mx-auto w-full max-w-[460px] space-y-5">
        <div className={`relative flex min-h-[560px] flex-col items-center justify-center overflow-hidden rounded-[24px] p-8 text-center ${opening ? 'uw-opening' : ''}`} style={cardStyle}>
          <Stars seed={data.year % 97} count={70} />
          <div className="uw-lid relative">
            <div className={`relative mx-auto flex h-52 w-52 items-center justify-center rounded-[28px] ${waiting ? 'uw-glow' : ''}`}
              style={{ ['--uw-glow' as string]: ACCENT.base, background: `linear-gradient(150deg, ${ACCENT.deep}, ${ACCENT.deeper})`, boxShadow: `0 30px 80px -30px ${ACCENT.base}` }}>
              <span aria-hidden className="uw-ribbon-v absolute left-1/2 top-0 h-full w-5 -translate-x-1/2" style={{ background: `${K.ink}cc` }} />
              <span aria-hidden className="uw-ribbon-h absolute left-0 top-1/2 h-5 w-full -translate-y-1/2" style={{ background: `${K.ink}cc` }} />
              <span className="relative rounded-full px-4 py-1" style={{ fontFamily: SERIF, fontSize: 46, color: K.bg, background: K.ink }}>{data.year}</span>
            </div>
          </div>
          <div className="relative mt-8 space-y-2">
            <Kicker>January through November</Kicker>
            <h1 style={{ fontFamily: SERIF, fontSize: 36, lineHeight: 1.1, color: K.ink }}>
              {waiting ? `Wrapping your ${data.year}…` : `${data.displayName ? `${data.displayName}, your` : 'Your'} ${data.year} is wrapped`}
            </h1>
            <p className="mx-auto max-w-xs text-sm leading-relaxed" style={{ color: K.inkDim }} aria-live="polite">
              {waiting
                ? 'Gathering your days, your words and the sky you moved through. A minute or two; stay right here.'
                : data.bigThree
                  ? `${data.bigThree.sun} Sun · ${data.bigThree.moon} Moon${data.bigThree.rising ? ` · ${data.bigThree.rising} Rising` : ''}${data.word ? ` · “${data.word}”` : ''}`
                  : data.mode === 'sky' ? 'The sky you moved through, and the year as you remember it.' : 'The days you showed up, what kept returning, and what to carry forward.'}
            </p>
          </div>
          <div className="relative mt-8 flex flex-col items-center gap-3">
            {!busy ? (
              <button type="button" onClick={unwrap} className={`${chip} px-7 py-3 text-base font-medium`} style={{ borderColor: ACCENT.base, color: K.bg, background: ACCENT.hi, boxShadow: `0 0 30px ${ACCENT.base}66` }}>
                Tap to unwrap
              </button>
            ) : null}
            {waiting ? (
              <button type="button" onClick={() => { setWaiting(false); open() }} className="text-sm underline underline-offset-4" style={{ color: K.inkDim }}>
                Play what&apos;s here while it wraps
              </button>
            ) : null}
            {prepareError ? (
              <div role="alert" className="space-y-2 text-sm" style={{ color: K.inkDim }}>
                <p>{prepareError}</p>
                <button type="button" onClick={open} className="underline underline-offset-4">Play what&apos;s here instead</button>
              </div>
            ) : null}
          </div>
        </div>
        {coverActions ? <div className="flex flex-col items-center gap-3">{coverActions}</div> : null}
      </section>
    )
  }

  return (
    <section aria-label={`${data.year}, unwrapped`} className="mx-auto w-full max-w-[460px] space-y-3">
      <div className="flex gap-1" aria-hidden>
        {frames.map((f, i) => (
          <span key={f.key} className="h-1 flex-1 overflow-hidden rounded-full" style={{ background: `${K.ink}26` }}>
            {i < at ? <span className="block h-full w-full" style={{ background: K.ink }} /> : null}
            {i === at ? (
              <span key={`${f.key}-${at}`} className={`block h-full w-full ${!f.interactive && !reduced ? `uw-progress-fill${paused ? ' uw-paused' : ''}` : ''}`}
                style={{ background: K.ink, ['--uw-ms' as string]: `${FRAME_MS}ms`, transform: f.interactive || reduced ? 'scaleX(1)' : undefined, opacity: f.interactive || reduced ? 0.6 : 1 }} />
            ) : null}
          </span>
        ))}
      </div>
      <div
        ref={stageRef}
        tabIndex={-1}
        onKeyDown={onKey}
        role="group"
        aria-roledescription="slide"
        aria-label={`${at + 1} of ${total}: ${frame.label}`}
        className="relative min-h-[560px] overflow-hidden rounded-[24px] p-6 focus:outline-none sm:p-7"
        style={cardStyle}
      >
        <Stars seed={at * 31 + data.year} count={36} />
        {/* Tap the edges to move on frames with nothing else to tap. */}
        {!frame.interactive ? (
          <>
            <button type="button" aria-label="Previous" onClick={() => go(-1)} className="absolute inset-y-0 left-0 z-10 w-1/3 cursor-w-resize focus:outline-none" />
            <button type="button" aria-label="Next" onClick={() => go(1)} className="absolute inset-y-0 right-0 z-10 w-2/3 cursor-e-resize focus:outline-none" />
          </>
        ) : null}
        <div key={frame.key} className="uw-frame relative flex min-h-[500px] flex-col justify-center">{frame.render()}</div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={() => go(-1)} disabled={at === 0} className={chip} style={{ borderColor: K.lineHi, color: K.ink, opacity: at === 0 ? 0.4 : 1 }}>← Back</button>
        {!frame.interactive && !reduced ? (
          <button type="button" onClick={() => setPaused(p => !p)} className="text-xs underline underline-offset-4" style={{ color: K.inkDim }}>{paused ? 'Play' : 'Pause'}</button>
        ) : <span className="text-xs" style={{ color: K.inkDim }}>{at + 1} / {total}</span>}
        {at < total - 1 ? (
          <button type="button" onClick={() => go(1)} className={chip} style={{ borderColor: K.lineHi, color: K.ink }}>{frame.key === 'carry' ? 'Skip →' : 'Next →'}</button>
        ) : <span className="w-[72px]" />}
      </div>
      {saveError ? <p role="alert" className="text-center text-xs" style={{ color: K.inkDim }}>{saveError}</p> : null}
    </section>
  )
}
