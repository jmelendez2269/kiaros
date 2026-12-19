'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { track } from '@vercel/analytics'
import type { NatalChart } from '@/types/blueprint'
import { buildFirstPlan, type FirstPlanData } from '@/lib/onboarding/first-plan'
import { localDate, type FirstVisit } from '@/lib/onboarding/first-visit'
import { defaultOnboardingTraditionPayload, persistIa5OnboardingRoutingFromDestination, onboardingGeneratingHref, iaOnboarding5FlagEnabled } from '@/lib/onboarding/ia-onboarding-routes'
import { FirstSky, FirstDiscovery, endorsedInsight, type FirstBirth, type SkyFeedback } from './FirstSky'
import { FirstFocusPicker, FirstPlan } from './FirstPlan'
import { FirstVisitProvider } from './FirstVisitProvider'
import { StarterBlueprint } from './StarterBlueprint'
import { FirstToday } from './FirstToday'

type Demo = {chart:NatalChart;unknown:NatalChart;moonUncertain:boolean;year:number}
const stages = ['Birth details','Your chart','Your focus','First week','Blueprint','Today']
async function send(path:string, body:unknown, chart=false) {
  const response = await fetch(path,{
    method:chart?'PATCH':'POST',
    headers:{'Content-Type':'application/json',...(chart?{'x-kairos-chart':'reveal'}:{})},
    body:JSON.stringify(body),
  })
  if (!response.ok) throw new Error('Setup unavailable')
  return response.json()
}

export function FirstJourney({initial,demo}:{initial?:Partial<FirstBirth>;demo?:Demo}) {
  const [step,move] = useState(0)
  const [birth,setBirth] = useState<FirstBirth>()
  const [chart,setChart] = useState<NatalChart>()
  const [uncertain,setUncertain] = useState(false)
  const [year,setYear] = useState<number>()
  const [limited,setLimited] = useState('')
  const [sky,setSky] = useState<SkyFeedback>({})
  const [plan,setPlan] = useState<FirstPlanData>()
  const [visit,setVisit] = useState<FirstVisit|null>(null)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const main = useRef<HTMLElement>(null)
  const started = useRef(0)
  const router = useRouter()
  const insight = chart ? endorsedInsight(chart,sky) : undefined
  useEffect(()=>{
    if (!started.current) started.current = Date.now()
    main.current?.focus({preventScroll:true})
    window.scrollTo(0,0)
    if (!demo) track('Guided setup',{screen:stages[step],seconds:Math.round((Date.now()-started.current)/1000)})
  },[step,demo])
  function go(n:number){setError('');move(n)}
  async function reveal(b:FirstBirth){
    setError('')
    setBusy(true)
    try {
      if (demo) {
        setChart(b.birth_time_unknown ? demo.unknown : demo.chart)
        setUncertain(b.birth_time_unknown && demo.moonUncertain)
        setYear(demo.year)
      } else {
        const reading = await send('/api/profile',{
          display_name:b.display_name,birth_date:b.birth_date,birth_time:b.birth_time,
          birth_time_unknown:b.birth_time_unknown,birth_city:b.birth_city,birth_lat:b.birth_lat,
          birth_lng:b.birth_lng,birth_tz:b.birth_tz,...defaultOnboardingTraditionPayload(),
        },true)
        const access = await send('/api/onboarding/complete',{stage:'chart_foundation'})
        setYear(access.year)
        setLimited(access.year ? '' : access.destination)
        setChart(reading.chart)
        setUncertain(reading.moonUncertain)
      }
      setBirth(b)
      setSky({})
      setPlan(undefined)
      go(1)
    } catch {setError('We couldn’t open your chart. Check your details and try again.')}
    finally {setBusy(false)}
  }
  async function finish(destination:'today'|'blueprint',added:boolean){
    if (!birth || !plan || !year || busy) return
    setBusy(true)
    setError('')
    const date = localDate()
    const data = {plan,added,insight,sky,approximate:!!birth.birth_time_approximate}
    if (demo) {
      setVisit({...data,date,year,revision:0,name:birth.display_name,startedAt:new Date().toISOString(),completed:false})
      go(destination==='today'?5:4)
      setBusy(false)
      return
    }
    try {
      const result = await send('/api/onboarding/complete',{stage:'first_plan',visit:data,date})
      track('Starter plan saved',{added,destination,seconds:Math.round((Date.now()-started.current)/1000)})
      router.replace(destination==='today'?'/today':'/blueprint?year='+result.year)
    } catch { setError('We couldn’t confirm your plan. Try again or refresh to check your progress.');setBusy(false) }
  }
  return <main ref={main} tabIndex={-1} aria-label={stages[step]}
    className="grid min-h-screen content-center gap-5 px-3 py-6 text-[#f5f1ed] outline-none sm:px-6"
    style={{background:'radial-gradient(ellipse at 20% 25%,#202a43,transparent 55%),radial-gradient(ellipse at 88% 85%,#211e33,transparent 55%),#090b13'}}>
    <header className="mx-auto flex w-full max-w-[1040px] items-center justify-between gap-3 px-2">
      <span className="font-serif text-sm tracking-[.24em]">✧ KAIROS</span>
      {step<4 && <div className="flex gap-1.5" aria-hidden="true">
        {stages.slice(0,limited?2:4).map((stage,i)=><span key={stage} className={'h-1 w-5 rounded-full sm:w-10 '+(i<=step?'bg-[#a7ddd9]':'bg-white/15')}/>)}
      </div>}
      <span className="text-sm text-[#c6c8dc]">{stages[step]}</span>
    </header>
    {step===0 && <FirstSky key={birth?'edit':'new'} initial={demo && birth ? {...birth,birth_time:initial?.birth_time} : birth ?? initial} onSubmit={reveal} preview={!!demo} busy={busy} error={error}/>}
    {step===1 && chart && birth && <FirstDiscovery birth={birth} chart={chart} initial={sky} moonUncertain={uncertain}
      limited={!!limited} onBack={()=>go(0)} onNext={feedback=>{
        if (limited) {
          const flag = iaOnboarding5FlagEnabled()
          if (flag) persistIa5OnboardingRoutingFromDestination(limited)
          router.push(onboardingGeneratingHref(flag,limited))
          return
        }
        if (endorsedInsight(chart,feedback)!==insight) setPlan(undefined)
        setSky(feedback)
        go(2)
      }}/>}
    {step===2 && <FirstFocusPicker initial={plan?.focus} chart={chart} onBack={()=>go(1)} onNext={focus=>{
      if (!plan || focus.key!==plan.focus.key || focus.detail!==plan.focus.detail) setPlan(buildFirstPlan(focus,insight))
      go(3)
    }}/>}
    {step===3 && plan && <FirstPlan plan={plan} chart={chart} onChange={setPlan} onOpen={()=>finish('blueprint',false)}
      insight={insight} busy={busy} date={localDate()} year={year} onBack={()=>go(2)}
      onAdd={()=>finish('today',true)} onSkip={()=>finish('today',false)}/>}
    {error && step!==0 && <p className="text-center text-rose-200" role="alert">{error}</p>}
    {demo && visit && <FirstVisitProvider initial={visit} onPreviewOpen={()=>go(4)}>
      <div className="mx-auto w-full max-w-2xl">
        {step===4 ? <StarterBlueprint onToday={()=>go(5)}/> : <FirstToday/>}
      </div>
    </FirstVisitProvider>}
    <footer className="mx-auto flex w-full max-w-[1040px] flex-wrap items-center justify-center gap-4 px-2 text-center text-sm text-[#bebfd2]">
      {demo ? <>Sample planner · Nothing saved to your account <button className="underline underline-offset-4" onClick={()=>{
        setBirth(undefined);setVisit(null);setChart(undefined);setPlan(undefined);setSky({});go(0)
      }}>Start over ↻</button></> :
        step===0 && <a href="/onboarding?setup=detailed" className="underline underline-offset-4">Prefer detailed setup? Choose your astrology tradition, goals and theme</a>}
      {busy && step===3 && <span role="status">Saving your first week…</span>}
    </footer>
  </main>
}
