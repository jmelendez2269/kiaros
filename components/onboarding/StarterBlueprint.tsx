'use client'

import {useEffect, useState, type ReactNode} from 'react'
import {useRouter} from 'next/navigation'
import {track} from '@vercel/analytics'
import {FirstPlan} from './FirstPlan'
import {useFirstVisit} from './FirstVisitProvider'

export function StarterBlueprint({onToday, fallback, ready=false, year}:{
  onToday?:()=>void; fallback?:ReactNode; ready?:boolean; year?:number
}) {
  const {visit,update,preview} = useFirstVisit()
  const router = useRouter()
  const [error,setError] = useState(false)
  const [busy,setBusy] = useState(false)
  const show = !!visit && (!year || year===visit.year)
  useEffect(()=>{ if (show && !preview) track('Starter Blueprint revisited') },[show,preview])
  if (!show) return fallback ?? null
  const today = onToday ?? (()=>router.push('/today'))
  async function add(){
    setBusy(true)
    setError(false)
    try { await update({added:true});today() }
    catch { setError(true);setBusy(false) }
  }
  const panel = <div className="mx-auto max-w-2xl">
    <FirstPlan compact plan={visit.plan} date={visit.date} year={visit.year} insight={visit.insight} added={visit.added}
      completed={visit.completed} busy={busy} onAdd={add} onSkip={today} onBack={today} onOpen={today} onChange={()=>{}}/>
    {visit.completed && <p className="mt-3 text-center text-sm text-bone-muted">
      First step complete{visit.feedback && ' · '+visit.feedback}
      {visit.journalEntryId && (preview ? ' · Reflection saved in preview' :
        <a className="ml-2 underline" href={'/journal?entry='+encodeURIComponent(visit.journalEntryId)}>Read my reflection</a>)}
    </p>}
    {error && <p role="alert">We couldn’t add that step. Refresh to see your current plan.</p>}
  </div>
  if (!ready) return panel
  return <details className="mx-auto mb-4 max-w-2xl"><summary className="cursor-pointer py-3 text-sm text-bone">
    ✧ Your first week · {visit.completed?'First step complete':visit.plan.action}</summary>{panel}</details>
}
