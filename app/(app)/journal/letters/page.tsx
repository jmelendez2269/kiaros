import Link from 'next/link'
import { notFound } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { SkyHeader } from '@/components/insights/HomeParts'
import { SealedLetters } from '@/components/journal/SealedLetters'
import { requireActivePlannerAccess } from '@/lib/commerce/access'
import { isIaJournalEnabled, isSealedLettersEnabled } from '@/lib/feature-flags'
import { letterContext, loadLetters } from '@/lib/letters/service'
import { openingSkies } from '@/lib/letters/sky'

export const metadata = { title: 'Sealed letters' }

export default async function SealedLettersPage() {
  if (!isSealedLettersEnabled()) notFound()
  const ia = isIaJournalEnabled()
  const { userId } = await auth()
  const c = userId ? await letterContext() : null
  const [letters, denied] = c && userId ? await Promise.all([loadLetters(c), requireActivePlannerAccess(userId)]) : [null, true]

  return (
    <div className="jr-page space-y-6">
      <SkyHeader feature="journal" level={ia ? 2 : 1} kicker={ia ? null : 'Journal'} title="Sealed letters"
        lede="Write something now and let it wait until this sky comes around again."
        aside={<Link href="/journal" className="channel-pill transition-colors hover:text-bone">Back to journal</Link>} />
      {!c || !letters?.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">Your letters couldn't load. Please refresh the page.</p>
      ) : (
        <SealedLetters letters={letters.data} today={c.today} canWrite={!denied} skies={denied ? [] : openingSkies(c.now, c.timeZone)} />
      )}
    </div>
  )
}
