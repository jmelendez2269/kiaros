import Link from 'next/link'
import { Suspense } from 'react'
import { ESTABLISHED_PATTERN_MIN_SAMPLE } from '@/lib/journal/pattern-discoveries'
import type { Json, Tables } from '@/types/database'
import { MiniConstellation, PatternConstellations, PatternYearStrips, StripLegend, YearStrip, type SkyPattern } from './PatternSky'
import { patternGlyph, patternTitle, TYPE_COLOR } from '@/lib/insights/pattern-sky'
import { K } from '@/components/almanac'
import { AskStelloquyButton } from './AskStelloquyButton'
import { PatternFocus } from './PatternFocus'
import { NewPatternMark, NewPatterns, type NewPatternCandidate } from './NewPatterns'
import { PatternBackdrop } from './PatternBackdrop'
import { RevealHash } from './RevealHash'
import type { BackdropSky } from '@/lib/insights/backdrop'
import { monthLabel, monthReviewHref } from '@/lib/insights/star-chart'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights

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

type EvidenceEntry = {
  entry_id: string
  entry_date: string
  title: string | null
}

const TYPE_ORDER = ['lunar_phase', 'lunar_sign', 'aspect', 'retrograde'] as const
type PatternType = (typeof TYPE_ORDER)[number]

const TYPE_LABEL: Record<PatternType, string> = {
  lunar_phase: 'Lunar phase',
  lunar_sign: 'Lunar sign',
  aspect: 'Transit aspects',
  retrograde: 'Retrogrades',
}

/**
 * A pattern earns the featured slot only once it has enough lived evidence
 * behind it. Everything thinner collapses into a one-line row so a handful of
 * two-entry coincidences can't crowd out a real signal.
 */
const MAX_FEATURED = 2
/** How many of a featured pattern's entries are shown, with their opening lines. */
export const FEATURED_EVIDENCE_SHOWN = 3

/**
 * The patterns that earn the featured slot. Rows arrive sorted by sample_size
 * then recency, so this is the strongest few that clear the evidence bar.
 * Shared with the loader, which only needs entry text for these.
 */
export function selectFeatured<T extends { sample_size: number }>(patterns: T[]): T[] {
  return patterns.filter((p) => p.sample_size >= ESTABLISHED_PATTERN_MIN_SAMPLE).slice(0, MAX_FEATURED)
}

export function parseEvidence(value: Json): EvidenceEntry[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    const record = item as Record<string, unknown>
    const entryId = typeof record.entry_id === 'string' ? record.entry_id : null
    const entryDate = typeof record.entry_date === 'string' ? record.entry_date : null
    if (!entryId || !entryDate) return []
    const title = typeof record.title === 'string' ? record.title : null
    return [{ entry_id: entryId, entry_date: entryDate, title }]
  })
}

function formatRange(first: string | null, last: string | null): string {
  if (!first && !last) return 'No date range yet'
  if (first && last && first === last) return first
  return `${first ?? '—'} → ${last ?? '—'}`
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text
  return text.slice(0, max).trimEnd() + '…'
}


/** The evidence list — the user's own entries, so it reads moss. */
function EvidenceList({
  evidence,
  bodyByEntryId,
  compact,
}: {
  evidence: EvidenceEntry[]
  bodyByEntryId: Map<string, string>
  compact?: boolean
}) {
  if (evidence.length === 0) return null

  return (
    <div className="channel-mine channel-rule pl-4">
      <p className="channel-kicker">Built from your entries</p>
      <ul className="mt-2.5 space-y-2.5">
        {evidence.map((entry) => {
          const body = bodyByEntryId.get(entry.entry_id)
          return (
            <li key={entry.entry_id} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <Link
                  href={`/journal?entry=${entry.entry_id}`}
                  className="text-bone underline decoration-moss-400/40 underline-offset-4 transition-colors hover:decoration-moss-300"
                >
                  {entry.title?.trim() || 'Untitled entry'}
                </Link>
                <span className="shrink-0 text-[0.8125rem] text-bone-muted/55 font-semibold">
                  {entry.entry_date}
                </span>
              </div>
              {body && !compact ? (
                <p className="mt-1 text-xs leading-6 text-bone-muted/85">{truncate(body, 160)}</p>
              ) : null}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** The read itself is Kiaros's synthesis, so it renders in the leather channel. */
function PatternRead({ pattern }: { pattern: PatternRow }) {
  if (pattern.ai_summary) {
    return (
      <div>
        <p className="shell-prose-lead text-bone">{pattern.ai_summary}</p>
        {pattern.ai_summary_voice_label ? (
          <p className="mt-2 text-[0.8125rem] text-bone-muted/55 font-semibold">
            Voice · {pattern.ai_summary_voice_label}
          </p>
        ) : null}
      </div>
    )
  }

  if (pattern.ai_synthesizing_at) {
    return (
      <p className="flex items-center gap-2 text-sm leading-7 text-bone-muted">
        <span className="channel-dot animate-pulse" />
        Synthesising in your voice…
      </p>
    )
  }

  return <p className="text-sm leading-7 text-bone-muted">{pattern.summary}</p>
}

/** The months this pattern's entries fall in, newest first, each opening that month in Reviews. */
function PatternMonths({ evidence }: { evidence: EvidenceEntry[] }) {
  const months = [...new Set(evidence.map((e) => e.entry_date.slice(0, 7)))].sort().reverse().slice(0, 6)
  if (!months.length) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[0.8125rem] text-bone-muted/55 font-semibold">You wrote under it in</span>
      {months.map((month) => (
        <Link
          key={month}
          href={monthReviewHref(month)}
          aria-label={`${monthLabel(month)}: open that month in Reviews`}
          className="rounded-full border border-border/70 px-3 py-1 text-xs text-bone transition-colors hover:border-bone/40"
        >
          {monthLabel(month)}
        </Link>
      ))}
    </div>
  )
}

type StripContext = { year: number; today: string; skyDaysByPatternId: Record<string, string[]> }

function PatternStrip({ pattern, strip, legend }: { pattern: PatternRow; strip: StripContext; legend?: boolean }) {
  const color = TYPE_COLOR[pattern.pattern_type] ?? ACCENT.base
  return (
    <div className="space-y-2">
      <YearStrip year={strip.year} today={strip.today} color={color} label={patternTitle(pattern.pattern_type, pattern.pattern_key)}
        entryDates={parseEvidence(pattern.evidence).map((e) => e.entry_date)} skyDates={strip.skyDaysByPatternId[pattern.id] ?? []} />
      {legend ? <StripLegend color={color} /> : null}
    </div>
  )
}

/** A pattern's glyph in a small glowing ring, as the year strips draw it. */
function GlyphRing({ pattern, size }: { pattern: PatternRow; size: number }) {
  const color = TYPE_COLOR[pattern.pattern_type] ?? ACCENT.base
  const glyph = patternGlyph(pattern.pattern_type, pattern.pattern_key)
  return (
    <span aria-hidden className="grid flex-none place-items-center rounded-full"
      style={{ width: size, height: size, fontFamily: K.fSerif, fontSize: size * (pattern.pattern_type === 'aspect' ? 0.36 : 0.52), color,
        background: `radial-gradient(circle, ${color}30, transparent 70%)`, border: `1px solid ${color}55`, boxShadow: `0 0 18px ${color}22` }}>
      {glyph}
    </span>
  )
}

function FeaturedPattern({
  pattern,
  bodyByEntryId,
  strip,
  index,
  isNew,
}: {
  pattern: PatternRow
  bodyByEntryId: Map<string, string>
  strip: StripContext
  index: number
  isNew: boolean
}) {
  const evidence = parseEvidence(pattern.evidence)
  const color = TYPE_COLOR[pattern.pattern_type] ?? ACCENT.base
  const forming = pattern.sample_size < ESTABLISHED_PATTERN_MIN_SAMPLE
  const title = patternTitle(pattern.pattern_type, pattern.pattern_key)
  const shown = evidence.slice(0, FEATURED_EVIDENCE_SHOWN)
  return (
    <article id={`pattern-${pattern.id}`} className="pcard relative grid scroll-mt-24 gap-6 overflow-hidden rounded-2xl p-6 sm:p-7 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8"
      style={{
        animationDelay: `${index * 0.15}s`,
        ['--pcard-glow' as string]: `${color}55`,
        background: `radial-gradient(80% 70% at 100% 0%, ${color}24, transparent 60%), radial-gradient(60% 60% at 0% 100%, ${ACCENT.deeper}14, transparent 70%), ${K.bg2}`,
        border: `1px solid ${K.line}`,
      }}>
      {/* Left: what the pattern is and how it reads. */}
      <div className="relative grid min-w-0 content-start gap-6">
        <div aria-hidden className="pointer-events-none absolute right-0 top-0 w-[40%] max-w-[220px] opacity-60 sm:w-[44%] sm:opacity-90">
          <MiniConstellation id={pattern.id} stars={pattern.sample_size} color={color} forming={forming} />
        </div>

        <header className="relative grid gap-3 sm:max-w-[70%]">
          <p className="channel-kicker" style={{ color: ACCENT.hi, margin: 0 }}>{TYPE_LABEL[pattern.pattern_type as PatternType] ?? 'Pattern'}</p>
          <div className="flex items-center gap-4">
            <GlyphRing pattern={pattern} size={52} />
            <h3 style={{ margin: 0, fontFamily: K.fSerif, fontWeight: 500, fontSize: 'clamp(24px, 4.6vw, 30px)', lineHeight: 1.12 }}>{title}</h3>
          </div>
          <div className="flex flex-wrap gap-2" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>
            <span className="rounded-full px-3 py-1" style={{ border: `1px solid ${color}55`, color: K.ink, background: `${color}14` }}>
              {pattern.sample_size} {pattern.sample_size === 1 ? 'entry' : 'entries'}
            </span>
            <span className="rounded-full px-3 py-1" style={{ border: `1px solid ${K.line}` }}>{formatRange(pattern.first_seen, pattern.last_seen)}</span>
            {forming ? <span className="rounded-full px-3 py-1" style={{ border: `1px dashed ${K.line}` }}>Forming</span> : null}
          </div>
        </header>

        <div className="relative rounded-xl px-4 py-3" style={{ background: `hsl(var(--stone-950) / 0.53)`, border: `1px solid ${K.line}` }}>
          <PatternStrip pattern={pattern} strip={strip} legend />
        </div>

        <div className="relative pl-4" style={{ borderLeft: `2px solid ${color}88` }}>
          <PatternRead pattern={pattern} />
          <p className="mt-3 text-sm text-bone-muted">An observation from your recorded entries, not a measure of certainty.</p>
        </div>
      </div>

<<<<<<< HEAD
      {/* Right: the entries behind it and where to go next. */}
      <div className="relative grid min-w-0 content-start gap-5 lg:border-l lg:pl-8" style={{ borderColor: K.line }}>
        {shown.length ? (
          <div className="grid gap-3 rounded-xl p-4" style={{ background: `hsl(var(--stone-850) / 0.8)`, border: `1px solid ${K.sage}44` }}>
            <EvidenceList evidence={shown} bodyByEntryId={bodyByEntryId} compact />
            {evidence.length > shown.length ? (
              <Link href="/journal" className="text-sm underline underline-offset-4" style={{ color: K.stelloBlueSoft }}>All {evidence.length} entries →</Link>
            ) : null}
          </div>
        ) : null}
=======
      <header className="relative grid gap-3 sm:max-w-[70%]">
        <p className="channel-kicker" style={{ color: ACCENT.hi, margin: 0 }}>{TYPE_LABEL[pattern.pattern_type as PatternType] ?? 'Pattern'}</p>
        <div className="flex items-center gap-4">
          <GlyphRing pattern={pattern} size={52} />
          <h3 style={{ margin: 0, fontFamily: K.fSerif, fontWeight: 500, fontSize: 'clamp(24px, 4.6vw, 30px)', lineHeight: 1.12 }}>{title}</h3>
          {isNew ? <NewPatternMark id={pattern.id} /> : null}
        </div>
        <div className="flex flex-wrap gap-2" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>
          <span className="rounded-full px-3 py-1" style={{ border: `1px solid ${color}55`, color: K.ink, background: `${color}14` }}>
            {pattern.sample_size} {pattern.sample_size === 1 ? 'entry' : 'entries'}
          </span>
          <span className="rounded-full px-3 py-1" style={{ border: `1px solid ${K.line}` }}>{formatRange(pattern.first_seen, pattern.last_seen)}</span>
          {forming ? <span className="rounded-full px-3 py-1" style={{ border: `1px dashed ${K.line}` }}>Forming</span> : null}
        </div>
      </header>

      <div className="relative rounded-xl px-4 py-3" style={{ background: `${K.bg}88`, border: `1px solid ${K.line}` }}>
        <PatternStrip pattern={pattern} strip={strip} legend />
      </div>

      <div className="relative pl-4" style={{ borderLeft: `2px solid ${color}88` }}>
        <PatternRead pattern={pattern} />
        <p className="mt-3 text-sm text-bone-muted">An observation from your recorded entries, not a measure of certainty.</p>
      </div>

      {shown.length ? (
        <div className="relative grid gap-3 rounded-xl p-4" style={{ background: `${K.bg3}cc`, border: `1px solid ${K.sage}44` }}>
          <EvidenceList evidence={shown} bodyByEntryId={bodyByEntryId} compact />
          {evidence.length > shown.length ? (
            <Link href="/journal" className="text-sm underline underline-offset-4" style={{ color: K.stelloBlueSoft }}>All {evidence.length} entries →</Link>
          ) : null}
        </div>
      ) : null}

      <div className="relative grid gap-4">
>>>>>>> origin/claude/elegant-tesla-6ohe62
        <PatternMonths evidence={evidence} />
        <div className="flex flex-wrap gap-2.5">
          <AskStelloquyButton question={`In my journal, I have written ${pattern.sample_size} ${pattern.sample_size === 1 ? 'entry' : 'entries'} under ${title}. What do you notice about it?`}>
            Ask Stelloquy about this sky →
          </AskStelloquyButton>
          <Link href="/settings#insight-voice" className="rounded-full px-5 py-2.5 text-sm" style={{ color: K.inkDim }}>Change the voice</Link>
        </div>
      </div>
    </article>
  )
}

/** Thin patterns: one scannable line that opens to the same detail on demand. */
function CompactPattern({
  pattern,
  bodyByEntryId,
  strip,
  isNew,
}: {
  pattern: PatternRow
  bodyByEntryId: Map<string, string>
  strip: StripContext
  isNew: boolean
}) {
  const evidence = parseEvidence(pattern.evidence)
  const color = TYPE_COLOR[pattern.pattern_type] ?? ACCENT.base

  return (
    <details id={`pattern-${pattern.id}`} className="pcompact group scroll-mt-24 rounded-xl" style={{ ['--pcard-glow' as string]: `${color}44` }}>
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors">
        <GlyphRing pattern={pattern} size={32} />
        <span className="min-w-0 flex-1 truncate" style={{ fontFamily: K.fSerif, fontSize: 16, color: K.ink }}>
          {patternTitle(pattern.pattern_type, pattern.pattern_key)}
        </span>
        {isNew ? <NewPatternMark id={pattern.id} /> : null}
        <span className="hidden w-48 shrink-0 md:block">
          <PatternStrip pattern={pattern} strip={strip} />
        </span>
        <span className="shrink-0 rounded-full px-2.5 py-0.5" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, border: `1px solid ${K.line}` }}>
          {pattern.sample_size} {pattern.sample_size === 1 ? 'entry' : 'entries'}
        </span>
        <span aria-hidden="true" className="shrink-0 text-bone-muted/60 transition-transform duration-300 group-open:rotate-90">›</span>
      </summary>
      <div className="pcompact-body mx-3 mb-3 space-y-4 rounded-xl p-4" style={{ background: `radial-gradient(70% 90% at 100% 0%, ${color}14, transparent 70%), hsl(var(--stone-850) / 0.67)`, border: `1px solid ${K.line}` }}>
        <PatternRead pattern={pattern} />
        <EvidenceList evidence={evidence} bodyByEntryId={bodyByEntryId} compact />
      </div>
    </details>
  )
}

function CompactList({
  rows,
  bodyByEntryId,
  strip,
  bare,
}: {
  rows: PatternRow[]
  bodyByEntryId: Map<string, string>
  strip: StripContext
  /** Already inside a framed container. */
  bare?: boolean
}) {
  return (
    <div className={bare ? 'space-y-1' : 'space-y-1 rounded-2xl p-1.5'} style={bare ? undefined : { background: K.bg2, border: `1px solid ${K.line}` }}>
      {rows.map((pattern) => (
        <CompactPattern key={pattern.id} pattern={pattern} bodyByEntryId={bodyByEntryId} strip={strip} />
      ))}
    </div>
  )
}

export const MIN_ENTRIES_FOR_INSIGHTS = 10

interface PatternInsightsProps {
  patterns: PatternRow[]
  bodyByEntryId: Map<string, string>
  journalEntriesCount: number
  voiceLabel: string
  /** The year the strips show, and per pattern the dates its sky was overhead. */
  skyYear?: number
  skyDaysByPatternId?: Record<string, string[]>
  /** Slow and always-on skies, shown behind the patterns rather than among them. */
  backdrop?: BackdropSky[]
  /** Established patterns the member has not opened yet, worked out on the server. */
  newPatterns?: NewPatternCandidate[]
}

export function PatternInsights({
  patterns,
  bodyByEntryId,
  journalEntriesCount,
  voiceLabel,
  skyYear,
  skyDaysByPatternId = {},
  backdrop = [],
  newPatterns = [],
}: PatternInsightsProps) {
  const newIds = newPatterns.map((p) => p.id)
  const newIdSet = new Set(newIds)
  const today = new Date().toISOString().slice(0, 10)
  const strip: StripContext = { year: skyYear ?? Number(today.slice(0, 4)), today, skyDaysByPatternId }
  const skyPatterns: SkyPattern[] = patterns.map((p) => ({
    id: p.id,
    type: p.pattern_type,
    key: p.pattern_key,
    dates: parseEvidence(p.evidence).map((e) => e.entry_date),
    count: p.sample_size,
    forming: p.sample_size < ESTABLISHED_PATTERN_MIN_SAMPLE,
  }))
  const featured = selectFeatured(patterns)

  const featuredIds = new Set(featured.map((p) => p.id))
  const rest = patterns.filter((p) => !featuredIds.has(p.id))

  const restByType = TYPE_ORDER.map((type) => ({
    type,
    rows: rest.filter((p) => p.pattern_type === type),
  })).filter((group) => group.rows.length > 0)
  // Transit aspects run long, so they close behind a "see more" at the end of the list.
  const openGroups = restByType.filter((group) => group.type !== 'aspect')
  const aspectGroup = restByType.find((group) => group.type === 'aspect')

  if (patterns.length === 0) {
    const early = journalEntriesCount < MIN_ENTRIES_FOR_INSIGHTS
    return (
      <section className="shell-panel px-6 py-10 text-center md:px-8">
        <h2 className="font-display text-[1.5rem] text-bone">
          {early ? 'Patterns surface as the journal grows' : 'No patterns yet'}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-bone-muted">
          {early ? (
            <>
              You have {journalEntriesCount} {journalEntriesCount === 1 ? 'entry' : 'entries'} so far. Once a few more
              land — ideally across different moon phases — patterns will start surfacing here. Nothing here yet is
              wrong; there is just not enough lived evidence to call anything a pattern.
            </>
          ) : (
            <>
              Your entries are recorded with sky context, but nothing has recurred often enough yet to call out as a
              pattern. Keep writing — the picture sharpens as the moon moves.
            </>
          )}
        </p>
        {backdrop.length > 0 ? <div className="mx-auto mt-8 max-w-xl text-left"><PatternBackdrop backdrop={backdrop} /></div> : null}
        <section aria-label={`Every pattern across ${strip.year}`} className="mx-auto mt-8 max-w-xl rounded-2xl p-5 text-left" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
          <p className="channel-kicker mb-2" style={{ color: ACCENT.hi }}>Every pattern across {strip.year}</p>
          <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65, color: K.inkDim }}>
            Each pattern will get its own row here: a soft band for when that sky is overhead, and a bright mark for each day you wrote under it.
          </p>
        </section>
      </section>
    )
  }

  return (
    <div className="space-y-8">
      <Suspense fallback={null}>
        <PatternFocus newIds={newIds} />
      </Suspense>
      <NewPatterns patterns={newPatterns} />
      <div className="space-y-2">
        <PatternConstellations patterns={skyPatterns} />
        <p className="text-xs leading-5 text-bone-muted/80">
          Each pattern is a constellation. Every star is an entry you wrote while that sky was overhead, joined in the order you
          wrote them. Bright ones have enough entries to trust; dotted ones are still forming.
        </p>
      </div>

      {featured.length > 0 ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="shell-eyebrow">
              {featured.length === 1 ? 'Strongest signal' : 'Strongest signals'}
            </p>
            <Link
              href="/settings#insight-voice"
              className="text-xs text-bone-muted/70 underline decoration-border underline-offset-4 transition-colors hover:text-bone"
            >
              Voice · {voiceLabel}
            </Link>
          </div>
          <div className="grid gap-4">
            {featured.map((pattern, index) => (
              <FeaturedPattern key={pattern.id} pattern={pattern} bodyByEntryId={bodyByEntryId} strip={strip} index={index} isNew={newIdSet.has(pattern.id)} />
            ))}
          </div>
        </section>
      ) : null}

      {restByType.length > 0 ? (
        <section className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="shell-eyebrow">Also showing up</p>
            {featured.length === 0 ? (
              <Link
                href="/settings#insight-voice"
                className="text-xs text-bone-muted/70 underline decoration-border underline-offset-4 transition-colors hover:text-bone"
              >
                Voice · {voiceLabel}
              </Link>
            ) : null}
          </div>
          <div className="space-y-6">
            {openGroups.map(({ type, rows }) => (
              <div key={type}>
                <p className="channel-kicker mb-2">{TYPE_LABEL[type]}</p>
<<<<<<< HEAD
                <CompactList rows={rows} bodyByEntryId={bodyByEntryId} strip={strip} />
=======
                <div className="space-y-1 rounded-2xl p-1.5" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
                  {rows.map((pattern) => (
                    <CompactPattern key={pattern.id} pattern={pattern} bodyByEntryId={bodyByEntryId} strip={strip} isNew={newIdSet.has(pattern.id)} />
                  ))}
                </div>
>>>>>>> origin/claude/elegant-tesla-6ohe62
              </div>
            ))}
            {aspectGroup ? (
              <details className="group rounded-2xl" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
                <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3.5 [&::-webkit-details-marker]:hidden">
                  <span className="channel-kicker min-w-0 flex-1" style={{ margin: 0 }}>{TYPE_LABEL.aspect}</span>
                  <span className="shrink-0 rounded-full px-2.5 py-0.5" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim, border: `1px solid ${K.line}` }}>
                    {aspectGroup.rows.length} {aspectGroup.rows.length === 1 ? 'pattern' : 'patterns'}
                  </span>
                  <span aria-hidden="true" className="shrink-0 text-bone-muted/60 transition-transform duration-300 group-open:rotate-90">›</span>
                </summary>
                <div className="px-1.5 pb-1.5">
                  <CompactList rows={aspectGroup.rows} bodyByEntryId={bodyByEntryId} strip={strip} bare />
                </div>
              </details>
            ) : null}
          </div>
        </section>
      ) : null}

      <section aria-label={`Every pattern across ${strip.year}`} className="rounded-2xl p-6" style={{ background: K.bg2, border: `1px solid ${K.line}` }}>
        <p className="channel-kicker mb-3" style={{ color: ACCENT.hi }}>Every pattern across {strip.year}</p>
        <PatternYearStrips patterns={skyPatterns} year={strip.year} today={strip.today} skyDaysByPatternId={skyDaysByPatternId} />
      </section>

      <PatternBackdrop backdrop={backdrop} />
      <RevealHash />
    </div>
  )
}
