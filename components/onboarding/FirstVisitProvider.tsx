'use client'

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import Link from 'next/link'
import { track } from '@vercel/analytics'
import type { FirstVisit } from '@/lib/onboarding/first-visit'

export type { FirstVisit }
type VisitContext = {
  visit: FirstVisit | null
  update: (patch: Partial<FirstVisit>) => Promise<void>
  preview: boolean
  openBlueprint: () => void
}
const Context = createContext<VisitContext | null>(null)
export function useFirstVisit() {
  const value = useContext(Context)
  if (!value) throw new Error('FirstVisitProvider missing')
  return value
}

export function FirstVisitProvider({initial, onPreviewOpen, children}:{
  initial: FirstVisit|null
  onPreviewOpen?:()=>void
  children: ReactNode
}) {
  const [visit,setVisit] = useState(initial)
  const current = useRef(initial)
  const pending = useRef(Promise.resolve())
  const router = useRouter()
  const path = usePathname()
  const preview = !!onPreviewOpen
  function update(patch:Partial<FirstVisit>) {
    const save = pending.current.then(async()=>{
      const prior = current.current
      if (!prior) throw new Error('No active plan')
      let next = {...prior,...patch}
      if (!preview) {
        const response = await fetch('/api/onboarding/first-visit',{method:'PATCH',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({patch,revision:prior.revision})})
        if (!response.ok) throw new Error('Refresh to see your latest plan and try again.')
        next = await response.json()
      }
      current.current = next
      setVisit(next)
      if (!preview && patch.completed && !prior.completed) track('First action completed')
    })
    pending.current = save.catch(()=>{})
    return save
  }
  const href = '/blueprint?year='+visit?.year
  return <Context.Provider value={{visit,update,preview,openBlueprint:onPreviewOpen ?? (()=>router.push(href))}}>
    {!preview && visit && (path==='/today'||path==='/blueprint') &&
      <BuildStatus year={visit.year} href={href} onBlueprint={path==='/blueprint'} startedAt={visit.startedAt}/>}
    {children}
  </Context.Provider>
}

function BuildStatus({year,href,onBlueprint,startedAt}:{year:number,href:string,onBlueprint:boolean,startedAt:string}) {
  const [state,setState] = useState<'loading'|'building'|'error'|'ready'|'offline'>('loading')
  const [attempt,retry] = useState(0)
  const router = useRouter()
  useEffect(()=>{
    if (year < new Date().getFullYear()) return
    let stopped = false
    let timer:ReturnType<typeof setTimeout>
    let failures = 0
    let started = false
    async function poll() {
      try {
        const res = await fetch('/api/blueprint/status?year='+year,{cache:'no-store'})
        const data = await res.json()
        if (stopped) return
        if (!res.ok) throw new Error()
        if (data.status==='ready') {
          setState('ready')
          if (started) router.refresh()
          return
        }
        if (data.status==='error' || data.stalled) {
          if ((data.missing && !started) || (attempt && !started && data.plannerYear)) {
            const start = await fetch('/api/blueprint/generate',{method:'POST',headers:{'Content-Type':'application/json'},
              body:JSON.stringify({planYear:year,retryStalled:!!data.stalled,localTimezone:Intl.DateTimeFormat().resolvedOptions().timeZone})})
            if (!start.ok) { if (!stopped) setState('error'); return }
          } else if (!data.plannerYear) throw new Error()
          else { setState('error'); return }
        }
        if (stopped) return
        setState('building')
        started = true
        failures = 0
      } catch {
        if (stopped) return
        if (++failures>=3) { setState('offline'); return }
      }
      timer = setTimeout(poll,12000)
    }
    void poll()
    return ()=>{stopped=true;clearTimeout(timer)}
  },[year,attempt,router,startedAt])
  if (state==='ready' && !onBlueprint && Date.now()-Date.parse(startedAt)<7*86400000) {
    return <Link className="mb-3 block rounded-xl border border-white/10 px-4 py-3 text-sm text-bone" href={href}>
      ✧ Your {year} Blueprint is ready. Explore your year →
    </Link>
  }
  if (state==='loading' || state==='ready') return null
  return <div role="status" className="mb-3 rounded-xl border border-white/10 px-4 py-3 text-sm text-bone-muted">
    {state==='building' ? <>✧ Your {year} Blueprint is taking shape. You can leave and come back. {!onBlueprint && <Link className="underline" href={href}>View starter plan</Link>}</>
      : <>{state==='offline'?'We couldn’t check your Blueprint.':'Your Blueprint needs another try.'} Your first step is saved. <button type="button" className="underline" onClick={()=>{setState('loading');retry(n=>n+1)}}>Try again</button></>}
  </div>
}
