import { TopicList } from '@/components/forecasts/TopicList'
import { CatchUpThemes } from './CatchUpThemes'
import { PatternExplorer } from './PatternExplorer'
import { researchCards } from './ResearchPreview'
import { loadExplorer } from '@/lib/insights/load-explorer'
import type { Reference } from '@/lib/forecasts/model'
import type { Tables } from '@/types/database'
import { PatternBackdrop } from './PatternBackdrop'
import type { BackdropSky } from '@/lib/insights/backdrop'

export type PatternRow = Pick<
  Tables<'user_pattern_insights'>,
  | 'id'
  | 'pattern_type'
  | 'pattern_key'
  | 'sample_size'
  | 'confidence'
  | 'first_seen'
  | 'last_seen'
  | 'summary'
  | 'evidence'
  | 'updated_at'
  | 'ai_summary'
  | 'ai_summary_voice_label'
  | 'ai_synthesizing_at'
>

export const MIN_ENTRIES_FOR_INSIGHTS = 10

interface PatternInsightsProps {
  references: Reference[]
  patterns: PatternRow[]
  journalEntriesCount: number
  voiceLabel: string
  /** Slow and always-on skies, shown behind the patterns rather than among them. */
  backdrop?: BackdropSky[]
}

export async function PatternInsights({
  references,
  patterns,
  journalEntriesCount,
  voiceLabel,
  backdrop = [],
}: PatternInsightsProps) {
  if (!patterns.length)
    return (
      <section className="shell-panel p-6">
        <h2 className="font-display text-2xl">Your first pattern</h2>
        <p className="mt-2 text-bone-muted">
          {journalEntriesCount < MIN_ENTRIES_FOR_INSIGHTS
            ? 'Keep writing across different Moon phases. '
            : ' '}
          When you write under the same sky several times, the memories appear together here.
        </p>
        <PatternBackdrop backdrop={backdrop} />
      </section>
    )
  const loaded = await loadExplorer(patterns)
  if (!loaded) return <p>We couldn’t load your patterns. Please try again.</p>
  const { topics, unread, ...data } = loaded
  const { cards: studies, error } = await researchCards(data.today, 100)
  const questions = Object.fromEntries(
    data.cards.map((p) => [
      p.id,
      studies.filter((s) => s.key === p.key && s.type === p.type).map((s) => s.card),
    ]),
  )
  return (
    <div className="space-y-5">
      {unread && <CatchUpThemes />}
      <PatternExplorer
        forecasts={Object.fromEntries(Object.entries(topics).filter(([, t]) => t.length).map(([id, t]) => [id, <TopicList key={id} heading="What astrologers said about this sky" topics={t} />]))}
        {...data}
        partial={data.partial || !!error}
        references={references}
        questions={questions}
        voiceLabel={voiceLabel}
      />
      <PatternBackdrop backdrop={backdrop} />
    </div>
  )
}
