import type { ImportedReading } from '@/lib/journal/load-imported-reading'
import { formatCard, outsideReadingHeading, READING_SOURCE_LABEL } from '@/lib/journal/reading-import'

/** What came in with a reading, shown read-only above the entry. */
export function ImportedReadingPanel({ reading, photoFailed = false }: { reading: ImportedReading; photoFailed?: boolean }) {
  const from = READING_SOURCE_LABEL[reading.source]
  return (
    <div className="channel-memory mt-5 space-y-4 rounded-[1.1rem] border border-border/60 bg-stone-950/50 p-5">
      <p className="channel-kicker">Brought in{reading.source === 'other' ? '' : ` from ${from}`}</p>

      {photoFailed ? (
        <p role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-100">
          The entry is saved, but the photo could not be stored.
        </p>
      ) : null}

      {reading.photoUrls.length > 0 || reading.cards.length > 0 ? (
        <div className="flex flex-wrap items-start gap-4">
          {reading.photoUrls.map((url) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" className="block">
              {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived signed link to a private photo */}
              <img src={url} alt="The spread" className="h-40 w-auto rounded-lg border border-white/10 object-cover" />
            </a>
          ))}
          {reading.cards.length > 0 ? (
            <ul className="flex flex-wrap gap-2" aria-label="Cards drawn">
              {reading.cards.map((card, index) => (
                <li key={`${card.name}-${index}`} className="channel-pill">
                  {formatCard(card)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {reading.outsideReading ? (
        <div>
          <p className="text-[0.8125rem] font-medium text-bone-muted/60">{outsideReadingHeading(reading.source)}</p>
          <p className="mt-1.5 whitespace-pre-wrap text-sm leading-7 text-bone-muted">{reading.outsideReading}</p>
        </div>
      ) : null}

      {reading.transcript ? (
        <details className="rounded-xl border border-border/60 bg-stone-950/50 px-4 py-3">
          <summary className="cursor-pointer text-sm text-bone-muted">The full conversation</summary>
          <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap text-xs leading-6 text-bone-muted">{reading.transcript}</pre>
        </details>
      ) : null}
    </div>
  )
}
