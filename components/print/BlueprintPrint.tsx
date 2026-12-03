import { BRAND } from '@/lib/brand'
import { HOUSE_TOPIC, ordinal, type BlueprintYearAnchors } from '@/lib/blueprint/year-anchors'
import type { BlueprintOutput, EnergyType, PeriodRange } from '@/types/blueprint'

const ENERGY: Record<EnergyType, string> = { push: 'Push', initiate: 'Initiate', reflect: 'Reflect', rest: 'Rest' }
const MOON: Record<string, string> = { new: 'New Moon', 'first-quarter': 'First quarter', full: 'Full Moon', 'last-quarter': 'Last quarter' }

function day(date: string, withYear = false): string {
  if (!date) return ''
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}
const range = (p: Pick<PeriodRange, 'startDate' | 'endDate'>) => `${day(p.startDate)} – ${day(p.endDate)}`

/** One printed page: an A4/Letter-width sheet on screen, a page on paper. */
function Sheet({ children, last = false }: { children: React.ReactNode; last?: boolean }) {
  return (
    <section className={`print-sheet mx-auto mb-8 max-w-[210mm] bg-[#fbfaf7] px-[14mm] py-[16mm] text-[#1f1d2b] shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)] ${last ? '' : 'print-break'}`}>
      {children}
    </section>
  )
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#6b5fa6]">{children}</p>
}

function TurningPoints({ anchors }: { anchors: BlueprintYearAnchors }) {
  if (!anchors.eclipses.length && !anchors.profection) return null
  return (
    <div className="mt-8 grid gap-5 border-t border-[#e3dfd4] pt-6">
      {anchors.profection ? (
        <div>
          <Kicker>Profection year</Kicker>
          {anchors.profection.map((p) => (
            <p key={p.from} className="text-[13px] leading-6">
              <strong className="font-semibold">{day(p.from)} – {day(p.to)}:</strong> a {ordinal(p.house)}-house year in {p.sign} ({p.topic}). Lord of the Year: {p.lord}.
            </p>
          ))}
        </div>
      ) : null}
      {anchors.eclipses.length ? (
        <div>
          <Kicker>The year’s eclipses</Kicker>
          <ul className="grid gap-1">
            {anchors.eclipses.map((e) => (
              <li key={e.date} className="text-[13px] leading-6">
                <strong className="font-semibold">{day(e.date)}</strong> · {e.type} {e.kind} eclipse in {e.sign}
                {e.house ? `, your ${ordinal(e.house)} house (${HOUSE_TOPIC[e.house]})` : ''}
                {e.touches.length ? `, ${e.touches.map((t) => `${t.aspect === 'conjunction' ? 'on' : 'opposite'} your ${t.point}`).join(', ')}` : ''}
                {e.faint ? ' · faint' : ''}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function YearSheet({ bp, planYear, name, anchors }: { bp: BlueprintOutput; planYear: number; name: string | null; anchors: BlueprintYearAnchors | null }) {
  return (
    <Sheet>
      <div className="flex items-start justify-between gap-6">
        <div>
          <Kicker>{BRAND.product} · {planYear} Blueprint{name ? ` · ${name}` : ''}</Kicker>
          <h1 className="font-serif text-[34px] leading-[1.15]">{bp.yearTheme || `Your ${planYear}`}</h1>
        </div>
        <svg aria-hidden viewBox="0 0 120 120" className="h-14 w-14 flex-none"><circle cx="60" cy="60" r="52" fill="none" stroke="#b9b1d8" strokeDasharray="2 6" /><circle cx="60" cy="60" r="34" fill="none" stroke="#9d93c6" /><circle cx="60" cy="60" r="7" fill="#6b5fa6" /></svg>
      </div>
      {bp.yearSummary ? <p className="mt-5 font-serif text-[15.5px] leading-[1.75]">{bp.yearSummary}</p> : null}
      {(bp.pushPeriods?.length || bp.restPeriods?.length) ? (
        <div className="mt-7 grid grid-cols-2 gap-6">
          <div>
            <Kicker>Times to push</Kicker>
            {(bp.pushPeriods ?? []).map((p) => <p key={p.startDate} className="text-[12.5px] leading-6"><strong className="font-semibold">{range(p)}</strong> {p.reason}</p>)}
          </div>
          <div>
            <Kicker>Times to rest</Kicker>
            {(bp.restPeriods ?? []).map((p) => <p key={p.startDate} className="text-[12.5px] leading-6"><strong className="font-semibold">{range(p)}</strong> {p.reason}</p>)}
          </div>
        </div>
      ) : null}
      {anchors ? <TurningPoints anchors={anchors} /> : null}
    </Sheet>
  )
}

function QuarterSheet({ bp, quarter }: { bp: BlueprintOutput; quarter: number }) {
  const q = bp.quarters.find((x) => x.quarter === quarter)
  const months = bp.months.filter((m) => Math.ceil(m.month / 3) === quarter)
  const weeks = bp.weeks.filter((w) => w.startDate && Math.ceil(Number(w.startDate.slice(5, 7)) / 3) === quarter && w.theme)
  if (!q && !months.length && !weeks.length) return null
  return (
    <Sheet last={quarter === 4}>
      <Kicker>Quarter {quarter}</Kicker>
      <h2 className="font-serif text-[26px] leading-tight">{q?.theme || `Quarter ${quarter}`}</h2>
      {q?.intention ? <p className="mt-2 font-serif text-[15px] italic leading-7">{q.intention}</p> : null}
      {q?.cosmicHighlights?.length ? (
        <ul className="mt-3 grid gap-0.5">{q.cosmicHighlights.map((h) => <li key={h} className="text-[12.5px] leading-6">✦ {h}</li>)}</ul>
      ) : null}

      <div className="mt-6 grid gap-5">
        {months.map((m) => (
          <div key={m.month} className="print-keep border-t border-[#e3dfd4] pt-4">
            <div className="flex items-baseline justify-between gap-4">
              <h3 className="font-serif text-[19px]">{m.name}</h3>
              <span className="text-[11px] uppercase tracking-[0.16em] text-[#6b5fa6]">{m.theme}</span>
            </div>
            {m.energyArc ? <p className="mt-1.5 text-[12.5px] leading-6">{m.energyArc}</p> : null}
            <div className="mt-2 grid grid-cols-2 gap-5">
              {m.intentions?.length ? <ul className="grid gap-0.5">{m.intentions.map((i) => <li key={i} className="text-[12.5px] leading-6">○ {i}</li>)}</ul> : <span />}
              {m.moonPhases?.length ? (
                <ul className="grid gap-0.5">
                  {m.moonPhases.map((p) => <li key={p.date} className="text-[12px] leading-5"><strong className="font-semibold">{day(p.date)} {MOON[p.phase] ?? p.phase}</strong> {p.significance}</li>)}
                </ul>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {weeks.length ? (
        <table className="mt-6 w-full border-collapse text-left text-[11.5px] leading-5">
          <thead>
            <tr className="border-b border-[#cfc9db] text-[10px] uppercase tracking-[0.14em] text-[#6b5fa6]">
              <th className="py-1.5 pr-3 font-semibold">Week</th>
              <th className="py-1.5 pr-3 font-semibold">Theme</th>
              <th className="py-1.5 pr-3 font-semibold">Energy</th>
              <th className="py-1.5 font-semibold">Intentions</th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((w) => (
              <tr key={w.weekNumber} className="print-keep border-b border-[#ece8df] align-top">
                <td className="whitespace-nowrap py-1.5 pr-3">{w.weekNumber} · {day(w.startDate)}</td>
                <td className="py-1.5 pr-3 font-serif text-[12.5px]">{w.theme}</td>
                <td className="py-1.5 pr-3">{ENERGY[w.energyType] ?? w.energyType}</td>
                <td className="py-1.5">{(w.intentions ?? []).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Sheet>
  )
}

/** The Blueprint as print sheets: the year and its turning points, then one page per quarter. Pure. */
export function BlueprintPrintDocument({ bp, planYear, name, anchors }: { bp: BlueprintOutput; planYear: number; name: string | null; anchors: BlueprintYearAnchors | null }) {
  return (
    <>
      <YearSheet bp={bp} planYear={planYear} name={name} anchors={anchors} />
      {[1, 2, 3, 4].map((q) => <QuarterSheet key={q} bp={bp} quarter={q} />)}
    </>
  )
}
