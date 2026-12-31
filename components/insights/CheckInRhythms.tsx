import Link from 'next/link'
import { K } from '@/components/almanac'
import { loadOwnConsent } from '@/lib/context/load-consent'
import { createServerSupabase } from '@/lib/supabase/server'
import { checkInRhythms, phaseOverview, type CheckInRow } from '@/lib/insights/check-in-rhythms'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { MoonDisc, Stars } from '@/components/insights/HomeParts'
import { phaseKey } from '@/lib/moon/phase-key'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

const mono = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12.5, letterSpacing: '0.01em' } as const

/**
 * Patterns: how the member's daily check-ins have sat under each moon phase.
 * Read through their own row-level access. Before their first check-in it
 * renders nothing, or with `emptyNote` a short invitation (for a tab of its
 * own). Never fails the page it sits on.
 */
export async function CheckInRhythms({ emptyNote = false }: { emptyNote?: boolean } = {}) {
  let rows: CheckInRow[] = []
  let hidden = false
  try {
    const supabase = await createServerSupabase()
    const consent = await loadOwnConsent(supabase)
    if (consent.failed) return null
    hidden = !consent.checkIns
    const { data, error } = hidden ? { data: [], error: null } : await supabase
      .from('daily_logs')
      .select('log_date, energy_level, mood_tag, lunar_phase')
      .order('log_date', { ascending: false })
      .limit(400)
    if (error) return null
    rows = data ?? []
  } catch {
    return null
  }

  const rhythms = checkInRhythms(rows)
  if (rhythms.total === 0) {
    if (!emptyNote) return null
    return (
      <section aria-labelledby="check-in-rhythms" className="relative grid gap-3 rounded-2xl p-6" style={{ background: K.bg2, border: `1px dashed ${ACCENT.base}44` }}>
        <h2 id="check-in-rhythms" style={{ margin: 0, fontFamily: K.fSerif, fontWeight: 500, fontSize: 24 }}>Under each moon</h2>
        <p style={{ margin: 0, maxWidth: 620, fontSize: 14, lineHeight: 1.65, color: K.inkDim }}>
          {hidden
            ? 'Your check-ins are kept out of Insights. You can include them again in Settings.'
            : 'Once you check in on Today, this shows how your energy and mood have sat under each moon phase. It waits for a few check-ins before saying anything.'}
        </p>
        <Link href={hidden ? '/settings#sharing' : '/today'} className="ih-link w-fit" style={{ ...mono, color: ACCENT.hi, textDecoration: 'none' }}>{hidden ? 'Open Settings' : 'Check in on today'} <span className="ih-arrow inline-block">→</span></Link>
      </section>
    )
  }
  const phases = phaseOverview(rows)

  return (
    <section aria-labelledby="check-in-rhythms" className="ih-rhythms relative grid gap-5 overflow-hidden rounded-2xl p-6 md:p-7"
      style={{ background: `radial-gradient(70% 90% at 0% 0%, ${ACCENT.base}16, transparent 60%), radial-gradient(60% 80% at 100% 100%, ${ACCENT.deeper}14, transparent 70%), ${K.bg2}`, border: `1px solid ${ACCENT.base}33` }}>
      <Stars seed={83} count={22} />
      <header className="relative grid gap-1.5">
        <span style={{ ...mono, color: ACCENT.hi }}>From your check-ins</span>
        <h2 id="check-in-rhythms" style={{ margin: 0, fontFamily: K.fSerif, fontWeight: 500, fontSize: 28 }}>Under each moon</h2>
        <p style={{ margin: 0, maxWidth: 620, fontSize: 14, lineHeight: 1.65, color: K.inkDim }}>
          {rhythms.toGo > 0
            ? `${rhythms.total} ${rhythms.total === 1 ? 'check-in' : 'check-ins'} so far. After about ${rhythms.toGo} more, this begins to show how your energy and mood have sat in each phase.`
            : `How your energy and mood have tended to sit in each phase, from ${rhythms.total} check-ins.`}
          {' '}Days without a check-in are left out, never counted against you.
        </p>
      </header>

      <ul className="relative grid gap-2.5" style={{ listStyle: 'none', padding: 0, margin: 0, gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))' }}>
        {phases.map((p, i) => {
          const moon = phaseKey(p.phase)
          return (
          <li key={p.phase} className="ih-phase grid gap-2.5 rounded-xl p-3.5" style={{ animationDelay: `${(i * 0.07).toFixed(2)}s`, background: `hsl(var(--stone-950) / 0.67)`, border: `1px solid ${p.energy === null ? K.line : `${ACCENT.base}33`}` }}>
            <div role="img" aria-label={p.energy === null ? `${p.phase}: still gathering` : `${p.phase}: energy about ${p.energy.toFixed(1)} of 5`} className="flex items-end justify-between gap-2" style={{ height: 64 }}>
              {p.energy === null ? (
                <div style={{ flex: 1, height: 2, borderTop: `1px dashed ${K.inkSoft}` }} />
              ) : (
                <div className="ih-bar" style={{ width: 16, height: `${(p.energy / 5) * 100}%`, borderRadius: 999, background: `linear-gradient(to top, ${ACCENT.deep}, ${ACCENT.hi})`, boxShadow: `0 0 16px ${ACCENT.base}55`, animationDelay: `${(0.2 + i * 0.07).toFixed(2)}s` }} />
              )}
              {moon ? <MoonDisc phase={moon} size={34} /> : null}
            </div>
            <span style={{ fontSize: 13.5 }}>{p.phase}</span>
            {p.mood ? <span style={{ fontFamily: K.fSerif, fontSize: 15 }}>{p.mood}</span> : null}
            <span style={{ ...mono, fontSize: 11, color: K.ink }}>{p.verb} · {p.checkIns} {p.checkIns === 1 ? 'check-in' : 'check-ins'}</span>
          </li>
          )
        })}
      </ul>

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <span className="flex items-center gap-1.5" style={{ ...mono, fontSize: 11, color: K.ink }}>
          <span aria-hidden style={{ width: 8, height: 14, borderRadius: 999, background: `linear-gradient(to top, ${ACCENT.deep}, ${ACCENT.hi})` }} />Energy · a phase fills in after a few check-ins
        </span>
        <Link href="/today" className="ih-link" style={{ ...mono, color: ACCENT.hi, textDecoration: 'none' }}>Check in on today <span className="ih-arrow inline-block">→</span></Link>
      </div>
    </section>
  )
}
