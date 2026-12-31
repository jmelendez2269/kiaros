'use client'

import { useState, useTransition } from 'react'
import { Frame, Kicker } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { BRAND } from '@/lib/brand'
import type { CalendarFeedSettings, LayerKey } from '@/lib/calendar-feed/model'
import {
  createFeedAction,
  disableFeedAction,
  replaceFeedAction,
  updateFeedLayersAction,
} from '@/app/(app)/year/subscribe/actions'

const ACCENT = FEATURE_ACCENT.year

const LAYERS: Array<{ key: LayerKey; label: string; hint: string }> = [
  { key: 'include_personal_transits', label: 'Personal transits', hint: 'Exact days when a slow planet meets a point in your chart.' },
  { key: 'include_moons', label: 'New and full moons', hint: 'The new moon and full moon, dated in your time zone.' },
  { key: 'include_eclipses_stations', label: 'Eclipses and stations', hint: 'Eclipse days, and the days a planet turns retrograde or direct.' },
  { key: 'include_rest_weeks', label: 'Rest weeks', hint: 'Weeks your Blueprint marks as rest.' },
  { key: 'include_planner_items', label: 'Planner items', hint: 'Off until you turn it on. Titles only, never journal text.' },
  { key: 'include_reminders', label: 'Gentle reminders', hint: 'Off until you turn it on. A subscribed calendar often drops these alarms. Google Calendar ignores them. Apple Calendar removes them unless you change that.' },
]

function layersFrom(settings: CalendarFeedSettings | null): Record<LayerKey, boolean> {
  return {
    include_personal_transits: settings?.include_personal_transits ?? true,
    include_moons: settings?.include_moons ?? true,
    include_eclipses_stations: settings?.include_eclipses_stations ?? true,
    include_rest_weeks: settings?.include_rest_weeks ?? true,
    include_planner_items: settings?.include_planner_items ?? false,
    include_reminders: settings?.include_reminders ?? false,
  }
}

export function CalendarFeedPanel({
  settings,
  canWrite,
  timeZone,
}: {
  settings: CalendarFeedSettings | null
  canWrite: boolean
  timeZone: string
}) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [fresh, setFresh] = useState<{ url: string; webcal: string; google: string } | null>(null)
  const [layers, setLayers] = useState(() => layersFrom(settings))
  const [enabled, setEnabled] = useState(settings?.enabled ?? false)
  const [copied, setCopied] = useState(false)

  function run(act: () => Promise<{ error?: string; url?: string; webcal?: string; google?: string }>, after?: () => void) {
    setError(null)
    start(async () => {
      const result = await act()
      if (result.error) {
        setError(result.error)
        return
      }
      if (result.url && result.webcal && result.google) {
        setFresh({ url: result.url, webcal: result.webcal, google: result.google })
        setEnabled(true)
      }
      after?.()
    })
  }

  async function copyUrl() {
    if (!fresh) return
    try {
      await navigator.clipboard.writeText(fresh.url)
      setCopied(true)
    } catch {
      setError('The link could not be copied. You can select it and copy it yourself.')
    }
  }

  return (
    <div className="grid gap-5">
      {error ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{error}</p>
      ) : null}

      <Frame feature="year">
        <Kicker color={ACCENT.hi}>Private link</Kicker>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-bone-muted">
          The URL is shown once, when you create or replace it. Anyone with the link can read the dates on it, so keep it to yourself.
          Dates follow {timeZone.replaceAll('_', ' ')}.
        </p>

        {fresh ? (
          <div className="mt-4 grid gap-3">
            <label className="grid gap-1 text-sm text-bone">
              Subscription URL
              <input
                readOnly
                value={fresh.url}
                className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2 font-mono text-xs text-bone"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copyUrl()} className="rounded-full px-4 py-2 text-sm" style={{ color: '#1a120c', background: ACCENT.base }}>
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <a href={fresh.webcal} className="rounded-full border px-4 py-2 text-sm text-bone" style={{ borderColor: `${ACCENT.base}66` }}>
                Open in calendar
              </a>
              <a href={fresh.google} target="_blank" rel="noreferrer" className="rounded-full border px-4 py-2 text-sm text-bone" style={{ borderColor: `${ACCENT.base}66` }}>
                Add to Google Calendar
              </a>
            </div>
            <p className="text-xs leading-6 text-bone-muted">Save this URL. {BRAND.product} cannot show it again.</p>
          </div>
        ) : enabled ? (
          <p className="mt-4 text-sm leading-7 text-bone-muted">
            A private link is on. If you no longer have the URL, replace it. The old link will stop working.
          </p>
        ) : (
          <p className="mt-4 text-sm leading-7 text-bone-muted">
            No calendar link is on yet. Create one to subscribe from Apple Calendar, Google Calendar, or another calendar app.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {!enabled ? (
            <button
              type="button"
              disabled={!canWrite || pending}
              onClick={() => run(() => createFeedAction())}
              className="rounded-full px-4 py-2 text-sm disabled:opacity-50"
              style={{ color: '#1a120c', background: ACCENT.base }}
            >
              Create a private link
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={!canWrite || pending}
                onClick={() => run(() => replaceFeedAction())}
                className="rounded-full px-4 py-2 text-sm disabled:opacity-50"
                style={{ color: '#1a120c', background: ACCENT.base }}
              >
                Replace the link
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() => run(() => disableFeedAction(), () => { setEnabled(false); setFresh(null) })}
                className="rounded-full border px-4 py-2 text-sm text-bone disabled:opacity-50"
                style={{ borderColor: `${ACCENT.base}66` }}
              >
                Turn the link off
              </button>
            </>
          )}
        </div>
        {!canWrite ? (
          <p className="mt-3 text-sm text-bone-muted">Creating or replacing a link comes with an active plan. You can still turn a link off.</p>
        ) : null}
      </Frame>

      <Frame feature="year">
        <Kicker color={ACCENT.hi}>What the calendar holds</Kicker>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-bone-muted">
          {BRAND.product} calculates and records these dates. The calendar names the day. It does not tell you what the day means.
        </p>
        <ul className="mt-4 grid gap-3">
          {LAYERS.map((layer) => (
            <li key={layer.key} className="flex items-start gap-3">
              <input
                id={layer.key}
                type="checkbox"
                className="mt-1"
                checked={layers[layer.key]}
                disabled={!enabled || pending}
                onChange={(e) => {
                  const next = { ...layers, [layer.key]: e.target.checked }
                  setLayers(next)
                  if (enabled) run(() => updateFeedLayersAction(next))
                }}
              />
              <label htmlFor={layer.key} className="grid gap-0.5 text-sm text-bone">
                {layer.label}
                <span className="text-bone-muted">{layer.hint}</span>
              </label>
            </li>
          ))}
        </ul>
        <div className="mt-4 grid gap-3 text-sm leading-7 text-bone-muted">
          <p>
            Google Calendar ignores alarms that arrive with a subscribed calendar. You can add a notification for that whole calendar in Google Calendar settings.
          </p>
          <p>
            Apple Calendar removes subscription alerts unless you change that. On a Mac, when you subscribe, deselect the Remove checkbox for alerts, and leave Ignore alerts off. On iPhone, open Subscription Details and turn Remove Alerts off before you confirm. If the calendar is already subscribed, remove it and subscribe again with Remove Alerts off.
          </p>
          <p>
            A downloaded reminder file is one event you add yourself, with its alarm attached. Google Calendar may still ignore an imported alarm.
          </p>
          {layers.include_reminders && enabled && !pending ? (
            <p>
              <a
                href="/year/subscribe/reminder"
                className="underline-offset-4 hover:underline"
                style={{ color: ACCENT.hi }}
              >
                Download the next reminder file
              </a>
            </p>
          ) : null}
        </div>
        <p className="mt-4 text-sm leading-7 text-bone-muted">
          Sky cycle emails, if you already turned them on, stay a separate note in your inbox. This calendar does not send email or push notices.
        </p>
      </Frame>
    </div>
  )
}
