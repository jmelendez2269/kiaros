'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { firstVisitMilestones, saveLineForToday } from '@/app/(app)/today/actions'
import { JoinedPatternsNote } from '@/components/insights/JoinedPatternsNote'
import type { JoinedPattern } from '@/lib/journal/pattern-discoveries'
import { nextDiscovery } from '@/lib/today/first-discovery'
import { Invitation, guideButton, useGuide } from '@/components/guide/GuideProvider'
import { FIRST_STEPS_OFF, GUIDE_OFFERED, NOTICE_ORDER, firstStepNotice, stepsResting } from '@/lib/guide/guide'
import { useFirstVisit } from './FirstVisitProvider'

const pill = 'rounded-full border border-white/25 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50'
const primary = 'rounded-full bg-[#bfe6dc] px-4 py-2 text-sm font-semibold text-[#101922] hover:bg-white disabled:opacity-50'
const link = 'py-2 text-sm font-semibold text-[#c4dff8] hover:underline'
const card = 'grid min-w-0 gap-3 rounded-2xl border border-[#75cabe]/30 bg-[#111725] p-5 text-[#efedf9] sm:p-6 [overflow-wrap:anywhere]'
const quiet = 'text-sm leading-relaxed text-[#c0c4d2]'
const heading = { fontFamily: 'var(--font-display, Georgia), serif' }
const feelings = ['Energizing', 'Difficult', 'Surprisingly good', 'Not for me']

export function FirstToday({ today, recurring = false, consentEnabled = false }: { today?: string; recurring?: boolean; consentEnabled?: boolean }) {
  const { visit, update, preview, openBlueprint } = useFirstVisit()
  const guide = useGuide()
  const [include, setInclude] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [joined, setJoined] = useState<JoinedPattern[]>([])
  const [written, setWritten] = useState('')
  const [facts, setFacts] = useState<Awaited<ReturnType<typeof firstVisitMilestones>>>(null)
  const date = today ?? visit?.date ?? ''
  const days = visit ? Math.max(0, Math.floor((Date.parse(date) - Date.parse(visit.date)) / 86400000)) : 0
  const showWelcome = !!visit && !visit.dismissedAt && days < 7
  const showDiscovery = !!visit && days < 31 && visit.discoveryDate !== date && (!showWelcome || visit.completed || days > 0)
  const entry = visit?.journalEntryId || written

  useEffect(() => {
    if (preview || !showDiscovery) return
    let current = true
    firstVisitMilestones().then(result => {
      if (current) setFacts(result)
    }).catch(() => {})
    return () => { current = false }
  }, [showDiscovery, entry, preview])

  if (!visit) return null
  const { name, plan, added, completed, feedback, discoveries = [] } = visit
  const milestones = preview
    ? { hasEntry: !!visit.previewLine, included: 0, oracle: false, map: false, following: false }
    : facts
  // What a member has already followed from the first steps isn't suggested again.
  const followed = Object.keys(guide?.notices ?? {}).filter(id => id.startsWith(firstStepNotice('')))
    .map(id => id.slice(firstStepNotice('').length)).map(id => ({ study: 'research', forecast: 'forecasts' })[id] ?? id)
  const found = showDiscovery && milestones && nextDiscovery(milestones, days, recurring, [...discoveries, ...followed])
  const tip = preview ? found : null
  const seen = () => {
    if (!found || !guide) return
    guide.remember(firstStepNotice(`seen-${found.id}`))
    void update({ discoveries: [...discoveries, found.id], discoveryDate: date }).catch(() => {})
  }
  const notice = !preview && found && guide?.ready && (!guide.newMember || guide.notices[GUIDE_OFFERED]) && !stepsResting(guide.notices, Date.now()) ? (
    <Invitation id={`discovery:${found.id}`} order={NOTICE_ORDER.discovery} tone="insights" kicker="An idea for you" title={found.label} onDismiss={seen}>
      <p>{found.text}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={found.href} className={guideButton.primary} onClick={seen}>{found.label} →</Link>
        <button type="button" className={guideButton.quiet} onClick={() => guide.remember(FIRST_STEPS_OFF)}>Stop suggesting these</button>
      </div>
    </Invitation>
  ) : null
  if (!showWelcome && !tip) return notice

  async function run(work: () => Promise<void>) {
    if (saving) return
    setSaving(true)
    setError('')
    try {
      await work()
    } catch {
      setError('We couldn’t sync your Blueprint. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function saveLine() {
    void run(async () => {
      if (preview) {
        await update({ previewLine: draft.trim(), journalEntryId: 'demo' })
      } else {
        const result = await saveLineForToday(draft, [], plan.action, consentEnabled ? include : undefined)
        if (!result.ok) {
          setError(result.error)
          return
        }
        // If Blueprint sync fails, retry the link only, never resubmit the journal entry.
        setWritten(result.entryId)
        setJoined(result.joinedPatterns)
        await update({ journalEntryId: result.entryId })
      }
      setDraft('')
    })
  }

  return (<>
    {notice}
    <section className={card} aria-label="Your first week" style={{
      backgroundImage: 'radial-gradient(ellipse at top right, #586cc334, transparent 60%), radial-gradient(ellipse at left, #256c681f, transparent 70%)',
    }}>
      {showWelcome && <>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#a4e1cb]">✧ Your first week</span>
          {!preview && <button className={link} disabled={saving} onClick={() => run(() => update({ dismissedAt: new Date().toISOString() }))}>Hide welcome</button>}
        </div>
        <div>
          <h2 className="text-2xl sm:text-3xl" style={heading}>{days ? 'Your first step' : name ? 'Welcome, ' + name + '.' : 'Welcome to Kairos.'}</h2>
          <p className={quiet + ' mt-1'}>{plan.week}</p>
        </div>
        <div className="grid gap-2 rounded-xl border border-white/10 bg-black/20 p-4">
          <span className={quiet}>{added ? 'From your Blueprint' : 'Suggested by your Blueprint'}</span>
          {added ? (
            <label className="flex cursor-pointer items-start gap-3 py-1 text-base font-medium">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#a4e1cb]" disabled={saving}
                checked={completed} onChange={() => run(() => update({ completed: !completed, feedback: completed ? '' : feedback }))} />
              <span className={completed ? 'text-[#b5c6cd] line-through' : ''}>{plan.action}</span>
            </label>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{plan.action}</span>
              <button className={primary} disabled={saving} onClick={() => run(() => update({ added: true }))}>Add to Today</button>
            </div>
          )}
        </div>
        {completed && <>
          <fieldset disabled={saving}>
            <legend className="mb-2 font-medium">How did that feel?</legend>
            <div className="flex flex-wrap gap-2">
              {feelings.map(feeling => <button key={feeling} className={pill + ' aria-pressed:bg-[#bfe6dc] aria-pressed:text-[#101922]'}
                aria-pressed={feedback === feeling}
                onClick={() => run(() => update({ feedback: feedback === feeling ? '' : feeling }))}>{feeling}</button>)}
            </div>
          </fieldset>
          {entry ? (
            <div role="status" className={quiet}>
              {preview
                ? <><p>Saved in this preview only</p><p className="mt-1 text-base text-white">{visit.previewLine}</p></>
                : <a href={'/journal?entry=' + encodeURIComponent(entry)} className={link}>Read your saved journal line →</a>}
              {joined.length > 0 && <JoinedPatternsNote patterns={joined} />}
              {!visit.journalEntryId && saving && <span> Linking to your Blueprint…</span>}
              {!visit.journalEntryId && !saving && <button className={pill} disabled={saving} onClick={() => run(() => update({ journalEntryId: entry }))}>Retry Blueprint sync</button>}
            </div>
          ) : (
            <div className="grid gap-2">
              <label className={quiet} htmlFor="first-reflection">{plan.prompt} (optional)</label>
              <textarea id="first-reflection" rows={2} maxLength={4000} value={draft} disabled={saving}
                onChange={event => setDraft(event.target.value)}
                className="w-full resize-y rounded-xl border border-white/20 bg-black/20 p-3 text-base"
                placeholder="A line to remember…" />
              {consentEnabled && <label className="flex items-start gap-2 text-sm"><input className="mt-1 size-4 shrink-0" type="checkbox" checked={include} disabled={saving} onChange={e=>setInclude(e.target.checked)}/><span>Include this memory in Insights and reviews so it can return under similar skies. Stelloquy stays off for this entry.</span></label>}
              <button className={primary + ' justify-self-start'} disabled={saving || !draft.trim()} onClick={saveLine}>
                {preview ? 'Save in preview' : 'Save to journal'}
              </button>
            </div>
          )}
        </>}
        <button className={link + ' justify-self-start'} disabled={saving} onClick={openBlueprint}>Revisit my Blueprint →</button>
      </>}
      {tip && (
        <aside className={'flex flex-wrap items-center justify-between gap-2 ' + (showWelcome ? 'border-t border-white/10 pt-3' : '')}>
          <div>
            <p className="mb-1 font-medium text-[#a4e1cb]">Your first journal memory</p>
            <p className={quiet}>In your planner, each line keeps a snapshot of the sky. You choose what appears in Insights.</p>
          </div>
          <button className={pill} disabled={saving} onClick={() => run(() => update({ discoveries: [...discoveries, tip.id], discoveryDate: date }))}>Dismiss</button>
        </aside>
      )}
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
    </section>
  </>)
}
