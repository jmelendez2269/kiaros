import { auth } from '@clerk/nextjs/server'
import { notFound, redirect } from 'next/navigation'
import { HistoryImport } from '@/components/history-import/HistoryImport'
import { ConnectorPanel } from '@/components/history-import/ConnectorPanel'
import { aiConnectorEnabled } from '@/lib/connector/flag'
import { isMemoryImportEnabled, isReadingImportEnabled } from '@/lib/feature-flags'
import { historyImportEnabled } from '@/lib/history-import/flag'
import { listInbox, loadLifeStory, photosUsedThisMonth } from '@/lib/history-import/service'
import { createServerSupabase } from '@/lib/supabase/server'
import { DataUnavailable } from '@/components/shared/DataUnavailable'
import { PHOTO_MONTHLY_MAX } from '@/lib/history-import/limits'
import { isLifeTimelineEnabled } from '@/lib/life-timeline/flag'

export const metadata = { title: 'Bring in history · Kairos' }

export default async function HistoryImportPage() {
  if (!historyImportEnabled()) notFound()
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')
  const supabase = await createServerSupabase()
  const { data: profile } = await supabase.from('user_profiles').select('id').maybeSingle()
  if (!profile) return <DataUnavailable title="Your history could not load just now." />
  try {
    const [inbox, story, photosUsed] = await Promise.all([
      listInbox(profile.id),
      loadLifeStory(profile.id),
      photosUsedThisMonth(profile.id),
    ])
    return (
      <>
        <HistoryImport
          inbox={inbox}
          story={story}
          photosUsed={photosUsed}
          photoMonthlyMax={PHOTO_MONTHLY_MAX}
          readingImportOn={isReadingImportEnabled()}
          memoryImportOn={isMemoryImportEnabled()}
          timelineOn={isLifeTimelineEnabled()}
        />
        {aiConnectorEnabled() ? (
          <div className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
            <ConnectorPanel />
          </div>
        ) : null}
      </>
    )
  } catch {
    return <DataUnavailable title="Your history could not load just now." />
  }
}
