import { GLYPH, K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { Stars } from '@/components/insights/HomeParts'
import { HOUSE_TOPIC, ordinal, type BlueprintYearAnchors, type ChartEclipse, type EclipseType } from '@/lib/blueprint/year-anchors'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.blueprint

const TYPE_LABEL: Record<EclipseType, string> = {
  total: 'Total', annular: 'Annular', hybrid: 'Hybrid', partial: 'Partial', penumbral: 'Faint',
}

const label = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim } as const

function dayLabel(date: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
}

function planetGlyph(name: string): string {
  return (GLYPH as Record<string, string>)[name.charAt(0).toLowerCase() + name.slice(1)] ?? ''
}

function EclipseRow({ eclipse, past, index }: { eclipse: ChartEclipse; past: boolean; index: number }) {
  const solar = eclipse.kind === 'solar'
  const deg = Math.floor(eclipse.degree)
  return (
    <li className="bp-turn flex flex-wrap items-start gap-4 rounded-xl px-4 py-3.5"
      style={{ animationDelay: `${(0.1 + index * 0.08).toFixed(2)}s`, opacity: eclipse.faint || past ? 0.72 : 1, background: `hsl(var(--stone-950) / 0.53)`, border: `1px solid ${eclipse.faint ? K.line : `${ACCENT.base}33`}` }}>
      <span aria-hidden className="grid flex-none place-items-center rounded-full"
        style={{ width: 40, height: 40, fontSize: 18, color: solar ? K.ink : ACCENT.hi, background: solar ? `radial-gradient(circle, hsl(var(--stone-950)) 46%, ${ACCENT.base}66 52%, transparent 72%)` : `radial-gradient(circle, ${ACCENT.base}30, transparent 70%)`, border: `1px solid ${ACCENT.base}55`, boxShadow: eclipse.faint ? 'none' : `0 0 18px ${ACCENT.base}33` }}>
        {solar ? '●' : '◐'}
      </span>
      <div className="min-w-0 flex-1">
        <p style={{ margin: 0, fontFamily: K.fSerif, fontSize: 18, lineHeight: 1.3, color: K.ink }}>
          {TYPE_LABEL[eclipse.type]} {eclipse.kind} eclipse in {eclipse.sign}
          <span style={{ ...label, marginLeft: 10 }}>{dayLabel(eclipse.date)} · {deg}° {eclipse.sign}{past ? ' · passed' : ''}</span>
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.6, color: K.inkDim }}>
          {eclipse.house
            ? <>In your <span style={{ color: K.ink }}>{ordinal(eclipse.house)} house</span>: {HOUSE_TOPIC[eclipse.house]}.</>
            : 'Add your birth time to see which part of your chart it lights.'}
          {eclipse.faint ? ' A faint eclipse: something to notice rather than plan around.' : ''}
        </p>
        {eclipse.touches.length ? (
          <ul className="mt-2 flex flex-wrap gap-2" style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
            {eclipse.touches.map((t) => (
              <li key={t.point} className="rounded-full px-2.5 py-0.5" style={{ ...label, fontSize: 11.5, color: ACCENT.hi, border: `1px solid ${ACCENT.base}44`, background: `${ACCENT.base}12` }}>
                {planetGlyph(t.point)} {t.aspect === 'conjunction' ? 'On' : 'Opposite'} your {t.point} · {t.orb}°
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </li>
  )
}

/**
 * The year's turning points: the profection year (its life topic and Lord of
 * the Year, birthday to birthday) and every eclipse, placed in the member's
 * chart. Calculated, not generated, so existing Blueprints show them too.
 */
export function YearTurningPoints({ anchors, planYear, today }: { anchors: BlueprintYearAnchors; planYear: number; today: string }) {
  if (!anchors.eclipses.length && !anchors.profection) return null
  return (
    <section aria-labelledby="bp-turning-heading" className="bp-turning shell-panel relative overflow-hidden px-6 py-6 md:px-8 md:py-7"
      style={{ background: `radial-gradient(70% 90% at 0% 0%, ${ACCENT.base}14, transparent 60%), radial-gradient(60% 80% at 100% 100%, ${ACCENT.deeper}12, transparent 70%)` }}>
      <Stars seed={127} count={24} />
      <div className="relative grid gap-6">
        <header>
          <p className="shell-kicker mb-2" style={{ color: ACCENT.hi }}>Turning points of {planYear}</p>
          <h2 id="bp-turning-heading" style={{ margin: 0, fontFamily: K.fSerif, fontSize: 26, fontWeight: 500, lineHeight: 1.2 }}>
            The year&rsquo;s topic, and where its eclipses land in your chart
          </h2>
          <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.65, color: K.inkDim, maxWidth: 720 }}>
            Calculated from your birth chart and the real sky. Themes to work with, not events to brace for.
          </p>
        </header>

        <div className="grid gap-3">
          <p style={label}>Your profection year</p>
          {anchors.profection ? (
            <div className={anchors.profection.length > 1 ? 'grid gap-3 md:grid-cols-2' : 'grid gap-3'}>
              {anchors.profection.map((p, i) => {
                const now = p.from <= today && today <= p.to
                return (
                  <article key={p.from} className="bp-turn relative rounded-xl px-5 py-4"
                    style={{ animationDelay: `${(i * 0.1).toFixed(2)}s`, background: now ? `radial-gradient(80% 120% at 0% 0%, ${ACCENT.base}1f, transparent 65%), hsl(var(--stone-950) / 0.67)` : `hsl(var(--stone-950) / 0.53)`, border: `1px solid ${now ? `${ACCENT.base}66` : `${ACCENT.base}2a`}`, boxShadow: now ? `0 16px 50px -30px ${ACCENT.base}` : 'none' }}>
                    <p style={{ ...label, margin: 0 }}>{dayLabel(p.from)} – {dayLabel(p.to)}{now ? ' · now' : ''}</p>
                    <p style={{ margin: '6px 0 0', fontFamily: K.fSerif, fontSize: 20, lineHeight: 1.25, color: K.ink }}>
                      A {ordinal(p.house)}-house year, in {p.sign}
                    </p>
                    <p style={{ margin: '4px 0 0', fontSize: 14, lineHeight: 1.6, color: K.inkDim }}>{p.topic.charAt(0).toUpperCase() + p.topic.slice(1)}.</p>
                    <p style={{ margin: '10px 0 0', display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: K.ink }}>
                      <span aria-hidden className="grid place-items-center rounded-full" style={{ width: 28, height: 28, fontFamily: K.fSerif, color: ACCENT.hi, border: `1px solid ${ACCENT.base}55`, background: `radial-gradient(circle, ${ACCENT.base}2a, transparent 70%)` }}>{planetGlyph(p.lord)}</span>
                      Lord of the Year: {p.lord}
                      <span style={{ ...label, fontWeight: 500 }}>· age {p.age}</span>
                    </p>
                  </article>
                )
              })}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: K.inkDim }}>
              A profection year is counted from your rising sign, which needs your birth time. Add it on the Self screen to see the year&rsquo;s topic.
            </p>
          )}
        </div>

        {anchors.eclipses.length ? (
          <div className="grid gap-3">
            <p style={label}>The year&rsquo;s eclipses</p>
            <ul className="grid gap-2.5" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {anchors.eclipses.map((e, i) => <EclipseRow key={e.date} eclipse={e} index={i} past={e.date < today} />)}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  )
}
