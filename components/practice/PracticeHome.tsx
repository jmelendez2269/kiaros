'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { BRAND } from '@/lib/brand'
import { MAX_BIO, MAX_NAME, referralPath, type PracticeGuide, type PracticeProfile, type PracticeSpace } from '@/lib/practice/model'
import { createGuideAction, createSpaceAction, saveProfileAction, submitOptOutAction } from '@/app/(app)/forecasts/practice/actions'
import { field, primary, quiet } from './fields'

export function PracticeHome({
  profile,
  spaces,
  guides,
  referralCount,
  canWrite,
  origin,
}: {
  profile: PracticeProfile | null
  spaces: PracticeSpace[]
  guides: PracticeGuide[]
  referralCount: number
  canWrite: boolean
  origin: string
}) {
  return (
    <div className="grid gap-6">
      <ProfileForm profile={profile} canWrite={canWrite} origin={origin} referralCount={referralCount} />
      {profile ? (
        <>
          <SpacesPanel spaces={spaces} canWrite={canWrite} />
          <GuidesPanel guides={guides} canWrite={canWrite} />
        </>
      ) : null}
      <OptOutForm />
    </div>
  )
}

function ProfileForm({
  profile,
  canWrite,
  origin,
  referralCount,
}: {
  profile: PracticeProfile | null
  canWrite: boolean
  origin: string
  referralCount: number
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState(profile?.display_name ?? '')
  const [bio, setBio] = useState(profile?.bio ?? '')
  const [url, setUrl] = useState(profile?.website_url ?? '')

  return (
    <form
      className="channel-panel space-y-4 px-5 py-6"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        start(async () => {
          const result = await saveProfileAction({ displayName: name, bio, websiteUrl: url })
          if (result.error) setError(result.error)
          else router.refresh()
        })
      }}
    >
      <h2 className="font-display text-[1.35rem] text-bone">{profile ? 'Your practice' : 'Set up your practice'}</h2>
      <p className="text-sm leading-6 text-bone-muted">
        You keep the reading and the relationship. {BRAND.product} holds dates, reminders and the notes a client chooses to send.
      </p>
      <label className="block space-y-2">
        <span className="text-sm text-bone-muted">Name you practice under</span>
        <input className={field} value={name} maxLength={MAX_NAME} onChange={(e) => setName(e.target.value)} disabled={!canWrite} />
      </label>
      <label className="block space-y-2">
        <span className="text-sm text-bone-muted">A short bio</span>
        <textarea className={`${field} resize-y`} rows={3} value={bio} maxLength={MAX_BIO} onChange={(e) => setBio(e.target.value)} disabled={!canWrite} />
      </label>
      <label className="block space-y-2">
        <span className="text-sm text-bone-muted">Link to your work</span>
        <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" disabled={!canWrite} />
      </label>
      {profile ? (
        <div className="rounded-xl border border-border/70 px-4 py-3 text-sm text-bone-muted">
          <p>Referral link</p>
          <p className="mt-1 break-all text-bone">{origin}{referralPath(profile.referral_code)}</p>
          <p className="mt-2">{referralCount === 1 ? '1 person joined through your invite or guide.' : `${referralCount} people joined through your invite or guide.`}</p>
        </div>
      ) : null}
      {!canWrite ? <p className="text-sm text-amber-100">The practice side comes with an active plan.</p> : null}
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      <button type="submit" className={primary} disabled={pending || !canWrite}>{pending ? 'Saving…' : 'Save practice'}</button>
    </form>
  )
}

function SpacesPanel({ spaces, canWrite }: { spaces: PracticeSpace[]; canWrite: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [themes, setThemes] = useState('')

  return (
    <section className="channel-panel space-y-4 px-5 py-6">
      <h2 className="font-display text-[1.35rem] text-bone">Follow-along spaces</h2>
      <p className="text-sm leading-6 text-bone-muted">After a session, open a space with the themes and dates you named. Your client can join with a single-use invite.</p>
      <ul className="grid gap-2">
        {spaces.map((space) => (
          <li key={space.id}>
            <Link href={`/forecasts/practice/spaces/${space.id}`} className="flex min-h-11 items-center justify-between rounded-xl border border-border/70 px-4 py-3 text-sm text-bone hover:border-leather-400/50">
              <span>{space.title}</span>
              <span className="text-bone-muted">{space.status === 'ended' ? 'Closed' : space.client_user_id ? 'Joined' : 'Waiting'}</span>
            </Link>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          start(async () => {
            const result = await createSpaceAction({
              title,
              themes: themes.split('\n').map((t) => t.trim()).filter(Boolean),
            })
            if (result.error) setError(result.error)
            else if (result.id) router.push(`/forecasts/practice/spaces/${result.id}`)
          })
        }}
      >
        <label className="block space-y-2">
          <span className="text-sm text-bone-muted">Space name</span>
          <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} disabled={!canWrite} />
        </label>
        <label className="block space-y-2">
          <span className="text-sm text-bone-muted">Themes, one per line, in your words</span>
          <textarea className={`${field} resize-y`} rows={3} value={themes} onChange={(e) => setThemes(e.target.value)} disabled={!canWrite} />
        </label>
        {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
        <button type="submit" className={primary} disabled={pending || !canWrite}>{pending ? 'Opening…' : 'Open a space'}</button>
      </form>
    </section>
  )
}

function GuidesPanel({ guides, canWrite }: { guides: PracticeGuide[]; canWrite: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [credit, setCredit] = useState('')
  const [url, setUrl] = useState('')
  const [year, setYear] = useState(String(new Date().getFullYear() + 1))

  return (
    <section className="channel-panel space-y-4 px-5 py-6">
      <h2 className="font-display text-[1.35rem] text-bone">Companion guides</h2>
      <p className="text-sm leading-6 text-bone-muted">Publish dated entries that sit beside your year-ahead forecast, with credit and a link to the original.</p>
      <ul className="grid gap-2">
        {guides.map((guide) => (
          <li key={guide.id}>
            <Link href={`/forecasts/practice/guides/${guide.id}`} className="flex min-h-11 items-center justify-between rounded-xl border border-border/70 px-4 py-3 text-sm text-bone hover:border-leather-400/50">
              <span>{guide.title}</span>
              <span className="text-bone-muted">{guide.published_at ? 'Published' : 'Draft'}</span>
            </Link>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          setError(null)
          start(async () => {
            const result = await createGuideAction({
              title,
              credit,
              originalUrl: url,
              planYear: Number(year),
            })
            if (result.error) setError(result.error)
            else if (result.id) router.push(`/forecasts/practice/guides/${result.id}`)
          })
        }}
      >
        <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Guide title" disabled={!canWrite} />
        <input className={field} value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="Credit line" disabled={!canWrite} />
        <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https:// link to the original forecast" disabled={!canWrite} />
        <input className={field} value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" disabled={!canWrite} />
        {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
        <button type="submit" className={primary} disabled={pending || !canWrite}>{pending ? 'Saving…' : 'Start a guide'}</button>
      </form>
    </section>
  )
}

function OptOutForm() {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')

  return (
    <form
      className="channel-panel space-y-4 px-5 py-6"
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        start(async () => {
          const result = await submitOptOutAction({ astrologerName: name, workUrl: url, note })
          if (result.error) setError(result.error)
          else setDone(true)
        })
      }}
    >
      <h2 className="font-display text-[1.35rem] text-bone">Leave a name or work out of {BRAND.product}</h2>
      <p className="text-sm leading-6 text-bone-muted">If you want your name or work left out, send a request. The owner reviews each one.</p>
      <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
      <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https:// link to the work, if there is one" />
      <textarea className={`${field} resize-y`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Anything the owner should know" />
      {error ? <p role="alert" className="text-sm text-red-300">{error}</p> : null}
      {done ? <p role="status" className="text-sm text-leather-200">Request saved for review.</p> : null}
      <button type="submit" className={quiet} disabled={pending}>{pending ? 'Sending…' : 'Send request'}</button>
    </form>
  )
}
