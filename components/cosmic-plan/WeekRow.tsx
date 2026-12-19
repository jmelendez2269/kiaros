import type { EnergyType, WeekBlueprint } from '@/types/blueprint'
import { cn } from '@/lib/utils'

type Tone = 'plum' | 'leather' | 'ember' | 'moss'

const ENERGY_TONES: Record<EnergyType, { chip: string; label: string }> = {
  push: {
    chip: 'border-leather-400/35 bg-leather-500/15 text-leather-200',
    label: 'Active',
  },
  rest: {
    chip: 'border-moss-500/35 bg-moss-500/12 text-moss-200',
    label: 'Passive',
  },
  reflect: {
    chip: 'border-plum-400/35 bg-plum-400/12 text-plum-300',
    label: 'Reflect',
  },
  initiate: {
    chip: 'border-ember-400/35 bg-ember-400/12 text-ember-300',
    label: 'Initiate',
  },
}

const TONE_ACCENT: Record<Tone, string> = {
  plum: 'text-plum-300',
  leather: 'text-leather-200',
  ember: 'text-ember-300',
  moss: 'text-moss-200',
}

interface WeekRowProps {
  week: WeekBlueprint
  tone: Tone
}

export function WeekRow({ week, tone }: WeekRowProps) {
  const energy = ENERGY_TONES[week.energyType]
  const accent = TONE_ACCENT[tone]

  const dates = [week.startDate,week.endDate].map(date =>
    new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}))
  const [first,...more] = week.intentions.filter(Boolean)
  return (
    <article className="rounded-2xl border border-border/55 bg-stone-950/45 p-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <h4 className={cn('font-semibold',accent)}>Week {week.weekNumber}</h4>
        <span className="text-bone-muted">{dates[0]}{dates[0]!==dates[1] && ' – '+dates[1]}</span>
        {energy && <span className={cn('rounded-full border px-2 py-0.5 text-xs',energy.chip)}>{energy.label}</span>}
      </div>
      <p className="mt-3 text-lg leading-snug text-bone">{first || week.theme}</p>
      {more.map((idea,i)=><p key={i} className="mt-2 text-sm leading-relaxed text-bone-muted">{idea}</p>)}
      {week.goalCategoryFocus.length>0 && <p className="mt-2 text-sm text-bone-muted">{week.goalCategoryFocus.join(' · ')}</p>}
      {((first && week.theme) || week.cosmicContext) && <details className="mt-3">
        <summary className={cn('cursor-pointer text-sm font-semibold',accent)}>Astrology behind this week</summary>
        {first && week.theme && <p className="mt-3 text-bone">{week.theme}</p>}
        <p className="mt-1 text-sm leading-relaxed text-bone-muted">{week.cosmicContext}</p>
      </details>}
    </article>
  )
}
