import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SkyHeader, Stars } from '@/components/insights/HomeParts'
import { BRAND } from '@/lib/brand'
import { isIaJournalEnabled, isReadingImportEnabled } from '@/lib/feature-flags'
import { loadReadingTiles } from '@/lib/journal/load-readings'
import { formatCard, sourcePhrase } from '@/lib/journal/reading-import'
import { createServerSupabase } from '@/lib/supabase/server'

export const metadata = { title: 'Brought in' }

const MAX_CARDS_ON_TILE = 3

function tileDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${iso}T12:00:00Z`),
  )
}

export default async function ReadingsPage() {
  if (!isReadingImportEnabled()) notFound()

  const iaJournalShell = isIaJournalEnabled()
  const supabase = await createServerSupabase()
  const readings = await loadReadingTiles(supabase)

  return (
    <div className="jr-page space-y-6">
      <SkyHeader
        feature="journal"
        level={iaJournalShell ? 2 : 1}
        kicker={iaJournalShell ? null : 'Journal'}
        title="Brought in"
        lede={`Every conversation and reading you've brought in, from ChatGPT, another AI or a reader, with ${BRAND.product}'s read of each.`}
        aside={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/journal/bring-in"
              className="jr-save rounded-xl border border-moss-400/50 bg-moss-500/30 px-4 py-2 text-sm font-medium text-bone transition-colors hover:bg-moss-500/40"
            >
              Bring in a conversation
            </Link>
            <Link href="/journal" className="channel-pill transition-colors hover:text-bone">
              Journal
            </Link>
          </div>
        }
      />

      {!readings.success ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">
          {readings.error}
        </p>
      ) : readings.data.length === 0 ? (
        <section className="channel-panel px-6 py-6">
          <p className="text-sm leading-7 text-bone-muted">
            Nothing brought in yet. When you talk a question through in ChatGPT or another AI, or pull cards with a reader,
            bring it here and it will keep its place in your year. Cards are optional.
          </p>
          <Link
            href="/journal/bring-in"
            className="mt-4 inline-block text-sm text-bone underline decoration-border underline-offset-4 hover:text-bone"
          >
            Bring in your first conversation →
          </Link>
        </section>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {readings.data.map((reading, index) => {
            const shownCards = reading.cards.slice(0, MAX_CARDS_ON_TILE)
            const moreCards = reading.cards.length - shownCards.length
            return (
              <li key={reading.id} className="ih-item" style={{ animationDelay: `${Math.min(0.1 + index * 0.05, 0.6).toFixed(2)}s` }}>
                <Link
                  href={`/journal?entry=${encodeURIComponent(reading.id)}`}
                  className="jr-entry channel-mine channel-card group flex h-full flex-col overflow-hidden transition-colors hover:border-leather-400/45"
                >
                  {reading.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link to a private photo
                    <img
                      src={reading.photoUrl}
                      alt=""
                      loading="lazy"
                      className="aspect-[4/3] w-full object-cover transition-opacity group-hover:opacity-90"
                    />
                  ) : (
                    <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden bg-stone-950/70 px-6 text-center">
                      <Stars seed={211 + index} count={22} />
                      <p className="relative font-display text-lg leading-snug text-bone/85">
                        {shownCards.length > 0 ? shownCards.map((card) => card.name).join(' · ') : 'A conversation'}
                      </p>
                    </div>
                  )}
                  <div className="flex flex-1 flex-col px-5 py-4">
                    <p className="text-xs font-semibold text-bone-muted/80">
                      {tileDate(reading.entryDate)}
                      {reading.moon ? ` · ${reading.moon}` : ''}
                    </p>
                    <p className="mt-1.5 font-medium leading-6 text-bone">
                      {reading.title?.trim() || (reading.source === 'other' ? 'A reading' : `A reading from ${sourcePhrase(reading.source)}`)}
                    </p>
                    {shownCards.length > 0 ? (
                      <p className="mt-2 text-xs leading-5 text-bone-muted">
                        {shownCards.map(formatCard).join(' · ')}
                        {moreCards > 0 ? ` · ${moreCards} more` : ''}
                      </p>
                    ) : null}
                    {reading.readOpening ? (
                      <p className="mt-3 line-clamp-3 text-sm leading-6 text-bone-muted">{reading.readOpening}</p>
                    ) : (
                      <p className="mt-3 text-sm italic leading-6 text-bone-muted/70">{BRAND.product} reads it when you open it.</p>
                    )}
                    <p className="mt-auto pt-3 text-xs text-bone-muted/60">
                      {reading.source === 'other' ? 'Brought in' : `From ${sourcePhrase(reading.source)}`}
                    </p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
