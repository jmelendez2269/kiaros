'use client'

import { useEffect, useState } from 'react'
import { J, JourneyError, JourneyHeading, JourneyPanel } from '@/components/journey/Journey'
import type { PlaceSearchResult } from '@/lib/artifacts/fulfillment/place-search'
import { BRAND } from '@/lib/brand'
import { FIELD_NOTES_ONBOARDING_OPT_IN } from '@/lib/marketing/field-notes-copy'
import { HOUSES, TRADITIONS, type MoreChoices } from '@/lib/onboarding/journey'
import { TRADITION_HOUSE_DEFAULTS, type HouseSystem, type Tradition } from '@/types/blueprint'
import type { FirstBirth } from './FirstSky'

const placeName = (p: PlaceSearchResult) => [p.city, p.state, p.country].filter(Boolean).join(', ')
const MODES = [
  { id: 'Exact', label: 'I know it', note: 'Use the local time at your birthplace. This gives your rising sign and houses.' },
  { id: 'Approximate', label: 'Roughly', note: 'The rising sign changes about every two hours, so we’ll mark your rising sign and houses as tentative.' },
  { id: 'Unknown', label: 'I don’t know', note: 'We’ll use local noon as an estimate and leave out your rising sign. If the Moon changed signs that day, we’ll say so.' },
] as const

export function ArrivalStep({ initial = {}, choices, onChoices, onSubmit, busy, error, preview }: {
  initial?: Partial<FirstBirth>
  choices: MoreChoices
  onChoices: (c: MoreChoices) => void
  onSubmit: (b: FirstBirth) => void
  busy: boolean
  error: string
  preview: boolean
}) {
  const [name, setName] = useState(initial.display_name ?? '')
  const [date, setDate] = useState(initial.birth_date ?? '')
  const [time, setTime] = useState(initial.birth_time?.slice(0, 5) ?? '')
  const [mode, setMode] = useState<(typeof MODES)[number]['id']>(initial.birth_time_unknown ? 'Unknown' : initial.birth_time_approximate ? 'Approximate' : 'Exact')
  const [place, setPlace] = useState<PlaceSearchResult | null>(() =>
    initial.birth_city && initial.birth_tz && initial.birth_lat != null && initial.birth_lng != null
      ? { id: 0, city: initial.birth_city, state: initial.birth_state ?? '', country: initial.birth_country ?? '', latitude: initial.birth_lat, longitude: initial.birth_lng, timezone: initial.birth_tz }
      : null)
  const [query, setQuery] = useState(place ? placeName(place) : '')
  const [matches, setMatches] = useState<PlaceSearchResult[]>([])
  const [status, setStatus] = useState('')
  const [retry, setRetry] = useState(0)
  const unknown = mode === 'Unknown'
  const now = new Date()
  const max = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)

  useEffect(() => {
    if (place || preview || query.trim().length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setStatus('Finding places…')
      try {
        const res = await fetch('/api/geocode?q=' + encodeURIComponent(query.trim()), { signal: controller.signal })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error()
        if (controller.signal.aborted) return
        setMatches(data.places)
        setStatus(data.places.length ? 'Choose your birthplace below.' : 'No matches. Try a nearby town or add the country.')
      } catch {
        if (!controller.signal.aborted) setStatus('City search unavailable.')
      }
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [place, preview, query, retry])

  return (
    <>
      <JourneyHeading center title="Welcome. Let’s begin with your sky.">
        {preview ? 'Explore with a sample birth chart. Try changing how well you know the birth time.' : 'Kairos keeps an account of your life alongside the sky. It starts with the sky you were born under.'}
      </JourneyHeading>
      <JourneyPanel>
        <form className="grid gap-6" onSubmit={(e) => {
          e.preventDefault()
          if (busy) return
          if (!place) { setStatus('Choose your birthplace from the search results.'); return }
          onSubmit({
            display_name: name.trim(), birth_date: date, birth_time: unknown ? null : time,
            birth_time_unknown: unknown, birth_time_approximate: mode === 'Approximate',
            birth_city: place.city, birth_state: place.state, birth_country: place.country,
            birth_lat: place.latitude, birth_lng: place.longitude, birth_tz: place.timezone,
          })
        }}>
          <fieldset disabled={busy} className="grid min-w-0 gap-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="grid min-w-0 gap-2"><span className={J.label}>First name</span>
                <input className={J.field} required readOnly={preview} value={name} pattern=".*\S.*" maxLength={80} autoComplete="given-name" onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="grid min-w-0 gap-2"><span className={J.label}>Birth date</span>
                <input className={J.field} required type="date" readOnly={preview} value={date} max={max} autoComplete="bday" onChange={(e) => setDate(e.target.value)} />
              </label>
            </div>
            <div className="grid gap-2">
              <label className="grid gap-2"><span className={J.label}>Birthplace</span>
                <input className={J.field} required readOnly={preview} autoComplete="off" maxLength={200} placeholder="City or town" value={query}
                  onChange={(e) => { setQuery(e.target.value); setPlace(null); setStatus(''); setMatches([]) }} />
              </label>
              <p role="status" className={`${J.small} empty:hidden`}>{status}</p>
              {status === 'City search unavailable.' && <button type="button" className={`${J.chip} justify-self-start`} onClick={() => setRetry((n) => n + 1)}>Try again</button>}
              {matches.length > 0 && (
                <ul className="grid overflow-hidden rounded-2xl border border-white/15">
                  {matches.map((p) => (
                    <li key={p.id}><button type="button" className="min-h-11 w-full px-4 py-2 text-left text-[15px] hover:bg-white/10"
                      onClick={() => { setPlace(p); setQuery(placeName(p)); setMatches([]); setStatus('') }}>{placeName(p)}</button></li>
                  ))}
                </ul>
              )}
            </div>
            <fieldset className="grid min-w-0 gap-3">
              <legend className={`${J.label} mb-2`}>Birth time</legend>
              <div className="flex flex-wrap gap-2">
                {MODES.map((m) => <button key={m.id} type="button" className={J.chip} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>{m.label}</button>)}
              </div>
              {!unknown && <input className={`${J.field} sm:max-w-xs`} aria-label="Local birth time" required type="time" readOnly={preview} value={time} onChange={(e) => setTime(e.target.value)} />}
              <p className={J.small}>{MODES.find((m) => m.id === mode)?.note}</p>
            </fieldset>

            <details className="rounded-2xl border border-white/10 px-4 py-1">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm text-bone-muted hover:text-bone">
                <span>More choices</span><span className="text-xs">Tradition, houses, emails</span>
              </summary>
              <div className="grid gap-5 pb-4 pt-3">
                <label className="grid gap-2"><span className={J.label}>Astrology tradition</span>
                  <select className={J.field} value={choices.tradition} onChange={(e) => { const t = e.target.value as Tradition; onChoices({ ...choices, tradition: t, houseSystem: TRADITION_HOUSE_DEFAULTS[t] }) }}>
                    {TRADITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </select>
                  <span className={J.small}>{TRADITIONS.find((t) => t.id === choices.tradition)?.about}</span>
                </label>
                <label className="grid gap-2"><span className={J.label}>House system</span>
                  <select className={J.field} value={choices.houseSystem} onChange={(e) => onChoices({ ...choices, houseSystem: e.target.value as HouseSystem })}>
                    {HOUSES.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
                  </select>
                  <span className={J.small}>{HOUSES.find((h) => h.id === choices.houseSystem)?.about} You can change both later in Settings.</span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-bone-muted">
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={choices.marketing} onChange={(e) => onChoices({ ...choices, marketing: e.target.checked })} />
                  <span>Send me marketing emails and product updates from Project Parallax, {BRAND.product}&apos;s studio.</span>
                </label>
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-bone-muted">
                  <input type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={choices.fieldNotes} onChange={(e) => onChoices({ ...choices, fieldNotes: e.target.checked })} />
                  <span>{FIELD_NOTES_ONBOARDING_OPT_IN}</span>
                </label>
              </div>
            </details>
          </fieldset>
          <JourneyError>{error}</JourneyError>
          <div className="flex flex-wrap items-center justify-between gap-4">
            {!preview ? <a className={`${J.small} underline underline-offset-4`} href="/privacy" target="_blank" rel="noreferrer">How we handle your data</a> : <span />}
            <button disabled={busy} className={J.primary}>{busy ? 'Mapping your sky…' : 'Show me my chart'}</button>
          </div>
        </form>
      </JourneyPanel>
    </>
  )
}
