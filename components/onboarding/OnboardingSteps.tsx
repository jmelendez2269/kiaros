'use client'

import { useState } from 'react'
import { ChartWheel } from '@/components/journey/ChartWheel'
import { J, JourneyPanel, motion } from '@/components/journey/Journey'
import { allAreaDefinitions } from '@/lib/areas'
import type { JourneyYear } from '@/lib/journey/year'
import { ordinal } from '@/lib/look-ahead/sky'
import {
  MAX_AREAS, MAX_GOAL, POINT_INFO, POINT_LEAD, SIGN_THEME, areaName, pointsOf, signOfPoint,
  type AreaChoice, type ChartPoint, type Feedback, type QuestionIdea,
} from '@/lib/onboarding/journey'
import type { NatalChart } from '@/types/blueprint'

export function ChartStep({ chart, feedback, onFeedback, moonUncertain, approximate, limited }: {
  chart: NatalChart; feedback: Feedback; onFeedback: (f: Feedback) => void; moonUncertain: boolean; approximate: boolean; limited: boolean
}) {
  const points = pointsOf(chart)
  const [active, setActive] = useState<ChartPoint>('sun')
  const info = POINT_INFO[active]
  const sign = signOfPoint(chart, active)
  const unsure = active === 'moon' && moonUncertain
  const house = active !== 'rising' && !chart.birthTimeUnknown ? chart[active].house : null
  const respond = (v: 'yes' | 'no') => {
    const next = { ...feedback }
    if (next[active] === v) delete next[active]
    else next[active] = v
    onFeedback(next)
  }
  const count = points.filter((p) => feedback[p] === 'yes').length
  return (
    <JourneyPanel>
      <div className="grid items-center gap-8 md:grid-cols-2">
        <ChartWheel chart={chart} active={active} selectable={points} onSelect={(k) => setActive(k as ChartPoint)} />
        <div className="grid gap-5">
          <div role="group" aria-label="Placements" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {points.map((p) => (
              <button key={p} type="button" aria-pressed={p === active} onClick={() => setActive(p)}
                className="rounded-2xl border border-white/15 px-3 py-2 text-left transition-colors hover:border-white/35 aria-pressed:border-leather-300 aria-pressed:bg-leather-400/15">
                <span className="block text-xs text-bone-muted">{POINT_INFO[p].glyph}︎ {POINT_INFO[p].name}{feedback[p] === 'yes' ? ' ✓' : ''}</span>
                <span className="block text-[15px]">{p === 'moon' && moonUncertain ? 'Uncertain' : signOfPoint(chart, p)}</span>
              </button>
            ))}
          </div>
          <div aria-live="polite" key={active} className={`${J.tile} ${motion.enter} grid gap-3`}>
            <p className="shell-kicker">{info.heading}</p>
            <h2 className="font-serif text-3xl">{unsure ? 'An uncertain Moon' : active === 'rising' ? `${sign} rising` : `${info.name} in ${sign}`}</h2>
            {unsure ? <p className={J.body}>The Moon changed signs on the day you were born. A birth time would tell us which sign it was in.</p> : (
              <>
                {house ? <p className="text-sm text-bone-muted">In your {ordinal(house)} house</p> : null}
                <p className="leading-7">In astrology, this can suggest {POINT_LEAD[active]} <strong className="font-semibold text-leather-200">{SIGN_THEME[sign][0]}</strong>. {SIGN_THEME[sign][1]}</p>
                <p className={J.small}>{info.about}</p>
                {approximate && <p className={J.small}>{active === 'rising' || active === 'moon' ? 'Your birth time is approximate, so hold this one lightly.' : 'Your birth time is approximate, so the house may differ.'}</p>}
                {!limited && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" className={J.chip} aria-pressed={feedback[active] === 'yes'} onClick={() => respond('yes')}>That feels true</button>
                    <button type="button" className={J.chip} aria-pressed={feedback[active] === 'no'} onClick={() => respond('no')}>Not quite</button>
                  </div>
                )}
              </>
            )}
          </div>
          {chart.birthTimeUnknown && <p className={J.small}>These positions are estimated for noon. Your rising sign and houses need a birth time.</p>}
          {!limited && <p role="status" className={J.small}>{count ? `${count} ${count === 1 ? 'reading feels' : 'readings feel'} true. Only those carry into your plan.` : 'Mark any that feel true, or carry on without choosing.'}</p>}
        </div>
      </div>
    </JourneyPanel>
  )
}

export function MattersStep({ year, sky, areas, onAreas, vision, onVision, word, onWord, suggestion }: {
  year: number; sky: JourneyYear | null; areas: AreaChoice[]; onAreas: (a: AreaChoice[]) => void
  vision: string; onVision: (v: string) => void; word: string; onWord: (v: string) => void
  suggestion: { word: string; rationale: string } | null
}) {
  const list = sky?.areas.length ? sky.areas : allAreaDefinitions().map((a) => ({ slug: a.slug, name: a.name, summary: a.summary, timing: '', lead: '' }))
  const words = Array.from(new Set([suggestion?.word, ...(sky?.focus ?? []).map((f) => f.word)].filter((w): w is string => !!w))).slice(0, 3)
  return (
    <>
      <div role="group" aria-label="Life areas" className="grid gap-3 sm:grid-cols-2">
        {list.map((a) => {
          const on = areas.some((x) => x.slug === a.slug)
          return (
            <button key={a.slug} type="button" aria-pressed={on} disabled={!on && areas.length >= MAX_AREAS}
              onClick={() => onAreas(on ? areas.filter((x) => x.slug !== a.slug) : [...areas, { slug: a.slug, goal: '' }])}
              className="grid content-start gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-left transition-colors hover:border-white/30 disabled:opacity-40 aria-pressed:border-leather-300 aria-pressed:bg-leather-400/15">
              <span className="font-serif text-xl">{on ? '✓ ' : ''}{a.name}</span>
              {a.timing && <span className="text-[13px] text-leather-300">{a.timing}</span>}
              <span className="text-sm leading-6 text-bone-muted">{on && a.lead ? a.lead : a.summary}</span>
            </button>
          )
        })}
      </div>
      <p className={J.small}>Choose up to {MAX_AREAS}. You can add more later.</p>
      {areas.length > 0 && (
        <JourneyPanel className={`${motion.enter} grid gap-5`}>
          <h2 className="font-serif text-2xl">In your own words</h2>
          {areas.map((a) => (
            <label key={a.slug} className="grid gap-2"><span className={J.label}>A goal for {areaName(a.slug)}</span>
              <input className={J.field} maxLength={MAX_GOAL} value={a.goal} placeholder="What would you like to move toward?"
                onChange={(e) => onAreas(areas.map((x) => (x.slug === a.slug ? { ...x, goal: e.target.value } : x)))} />
            </label>
          ))}
        </JourneyPanel>
      )}
      <JourneyPanel feature="blueprint" className="grid gap-6">
        <label className="grid gap-2"><span className={J.label}>Your vision for {year} <span className="font-normal text-bone-muted">(optional)</span></span>
          <textarea className={J.field} rows={3} maxLength={2000} value={vision} onChange={(e) => onVision(e.target.value)} placeholder={`By the end of ${year}, I'd like…`} />
        </label>
        <div className="grid gap-3">
          <label className="grid gap-2"><span className={J.label}>A word for {year} <span className="font-normal text-bone-muted">(optional)</span></span>
            <input className={`${J.field} font-serif text-xl italic`} maxLength={80} value={word} onChange={(e) => onWord(e.target.value)} placeholder="One word to come back to" />
          </label>
          {words.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Words suggested by your sky">
              {words.map((w) => <button key={w} type="button" className={J.chip} aria-pressed={word === w} onClick={() => onWord(w)}>{w}</button>)}
            </div>
          )}
          {suggestion && <p className={J.small}>{suggestion.word}: {suggestion.rationale}</p>}
        </div>
      </JourneyPanel>
    </>
  )
}

export function QuestionStep({ ideas, chosen, onChoose }: { ideas: QuestionIdea[]; chosen: QuestionIdea | null; onChoose: (q: QuestionIdea | null) => void }) {
  const same = (q: QuestionIdea) => chosen?.type === q.type && chosen.key === q.key && chosen.reason === q.reason
  return (
    <JourneyPanel className="grid gap-4">
      {ideas.map((q) => (
        <div key={q.reason} className={`rounded-2xl border transition-colors ${same(q) ? 'border-leather-300 bg-leather-400/10' : 'border-white/10'}`}>
          <button type="button" aria-pressed={same(q)} onClick={() => onChoose(same(q) ? null : q)} className="grid w-full gap-1.5 p-5 text-left">
            <span className="shell-kicker">{q.sky}</span>
            <span className="font-serif text-xl leading-snug">{q.question}</span>
            <span className={J.small}>{q.reason}</span>
          </button>
          {same(q) && chosen && (
            <label className="grid gap-2 px-5 pb-5"><span className="text-sm">Make it yours</span>
              <input className={J.field} maxLength={180} value={chosen.question} onChange={(e) => onChoose({ ...chosen, question: e.target.value })} />
            </label>
          )}
        </div>
      ))}
      <p className={J.small}>Answer yes or no on the days you remember. Over time you can compare days during {chosen ? chosen.sky : 'that part of the sky'} with other days. The question stays private unless you later choose to share it.</p>
    </JourneyPanel>
  )
}
