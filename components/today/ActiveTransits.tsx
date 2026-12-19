'use client'

import { Fragment, useState } from 'react'
import { CaptureMoment } from '@/components/connections/CaptureMoment'
import Link from 'next/link'
import { FEATURE_TONE, Frame, K, Kicker, GLYPH } from '@/components/almanac'
import { AskOracleButton } from '@/components/oracle/AskOracleButton'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import type { TransitWritten } from '@/lib/insights/home'
import { buildActiveTransitPrompt } from '@/lib/oracle/preseed'
import { PlainTerm, PlainWords } from '@/components/shared/PlainWords'
import { ASPECTS_PLAIN, ORB_PLAIN, RARITY_PLAIN, TRANSIT_NAME_PLAIN, transitPlain } from '@/lib/plain-words/transits'
import type { ActiveTransitsResult, ActiveTransitRow } from '@/lib/today/get-active-transits'
import type { AspectKind } from '@/components/almanac/tokens'
import type { Planet } from '@/types/blueprint'

interface Props {
  /** Entries the member has written under each transit, keyed "Planet:aspect:NatalPlanet", with the pattern each links to. */
  writtenUnder?: Record<string, TransitWritten>
  data: ActiveTransitsResult
  /** Almanac: the user's lunar return when one falls in the next 48 hours. */
  lunarReturn?: { atLabel: string; natalMoonLabel: string } | null
}

const PLANET_GLYPH: Record<Planet, string> = {
  Sun: GLYPH.sun,
  Moon: GLYPH.moon,
  Mercury: GLYPH.mercury,
  Venus: GLYPH.venus,
  Mars: GLYPH.mars,
  Jupiter: GLYPH.jupiter,
  Saturn: GLYPH.saturn,
  Uranus: GLYPH.uranus,
  Neptune: GLYPH.neptune,
  Pluto: GLYPH.pluto,
}

const ASPECT_GLYPH: Record<AspectKind, string> = {
  conjunction: GLYPH.conjunction,
  opposition: GLYPH.opposition,
  square: GLYPH.square,
  trine: GLYPH.trine,
  sextile: GLYPH.sextile,
}

const ASPECT_TONE: Record<AspectKind, string> = {
  conjunction: K.copper,
  opposition: K.brickHi,
  square: K.aspectSquare,
  trine: K.sage,
  sextile: K.copperHi,
}

const RARITY_TONE: Record<string, string> = {
  common: K.inkDim,
  frequent: K.inkDim,
  uncommon: K.plum,
  rare: K.copperHi,
  'once-in-lifetime': K.ember,
}

function LunarReturnNote({ atLabel, natalMoonLabel }: { atLabel: string; natalMoonLabel: string }) {
  return (
    <div style={{ marginTop: 10, paddingBottom: 10, borderBottom: `1px solid ${K.line}` }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '2px 10px' }}>
        <span style={{ fontFamily: K.fSerif, fontSize: 17, color: K.ink }}>
          <span aria-hidden style={{ color: FEATURE_TONE.today, marginRight: 6 }}>☽ ☌ ☽</span>
          Your lunar return
        </span>
        <span style={{ fontFamily: K.fMono, fontVariantNumeric: 'tabular-nums', fontSize: 12, color: K.inkDim }}>{atLabel}</span>
      </div>
      <p style={{ margin: '4px 0 0', fontFamily: K.fBody, fontSize: 13.5, color: K.inkDim, lineHeight: 1.5 }}>
        The Moon comes back to {natalMoonLabel}, where it was when you were born. A natural time to set this month&rsquo;s intention.
      </p>
    </div>
  )
}

export function ActiveTransits({ data, writtenUnder = {}, lunarReturn = null }: Props) {
  const { hasOracleAccess } = useStelloquy()
  const [lifetimeOpen, setLifetimeOpen] = useState(false)

  if (data.status === 'no-chart') {
    return (
      <Frame tone="umber" padding={20}>
        <Kicker color={FEATURE_TONE.today} opacity={1}>Active transits</Kicker>
        <p
          style={{
            marginTop: 10,
            fontFamily: K.fSerif,
            fontSize: 16.5,
            color: K.inkDim,
            lineHeight: 1.5,
          }}
        >
          Complete your birth chart on the Self screen to see today's personal
          transits.
        </p>
      </Frame>
    )
  }

  const { current, lifetime } = data
  const hasAny = current.length > 0 || lifetime.length > 0

  if (!hasAny) {
    return (
      <Frame tone="umber" padding={20}>
        <Kicker color={FEATURE_TONE.today} opacity={1}>Active transits</Kicker>
        {lunarReturn ? <LunarReturnNote {...lunarReturn} /> : null}
        <p
          style={{
            marginTop: 10,
            fontFamily: K.fSerif,
            fontSize: 16.5,
            color: K.inkDim,
            lineHeight: 1.5,
          }}
        >
          No personal transits inside a tight orb today. The moon is doing more
          of the carrying.
        </p>
      </Frame>
    )
  }

  return (
    <Frame tone="umber" padding={20}>
      <Kicker color={FEATURE_TONE.today} opacity={1}>Active transits</Kicker>
      {lunarReturn ? <LunarReturnNote {...lunarReturn} /> : null}

      {/* Current / short-wave transits */}
      {current.length > 0 ? (
        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column' }}>
          {current.map((row, i) => (
            <Fragment key={`${row.planet}-${row.aspect}-${row.natalPlanet}`}>
            <AskOracleButton
              prompt={buildActiveTransitPrompt(row)}
              hasOracleAccess={hasOracleAccess}
              label={`this ${row.technical}`}
              triggerClassName="block w-full text-left rounded-sm transition-colors hover:bg-[rgba(255,245,224,0.04)]"
            >
              <TransitRow row={row} first={i === 0} />
            </AskOracleButton>
            <SkyLinks row={row} written={writtenUnder[`${row.planet}:${row.aspect}:${row.natalPlanet}`]} />
          </Fragment>
          ))}
        </div>
      ) : (
        <p
          style={{
            marginTop: 10,
            fontFamily: K.fSerif,
            fontSize: 15,
            color: K.inkDim,
            lineHeight: 1.5,
          }}
        >
          No fast-moving transits today — the slower planets are holding the field.
        </p>
      )}

      {/* Lifetime / outer-planet transits — collapsible */}
      {lifetime.length > 0 && (
        <div style={{ marginTop: 10, borderTop: `1px solid ${K.line}`, paddingTop: 10 }}>
          <button
            type="button"
            onClick={() => setLifetimeOpen((o) => !o)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 0,
              color: K.ember,
              fontFamily: K.fMono,
              fontWeight: 600,
              fontSize: 15,
              letterSpacing: '0.01em',
            }}
          >
            <span
              style={{
                display: 'inline-block',
                transition: 'transform 180ms',
                transform: lifetimeOpen ? 'rotate(90deg)' : 'rotate(0deg)',
                fontSize: 13,
              }}
            >
              ▶
            </span>
            Era currents ({lifetime.length})
          </button>

          {lifetimeOpen && (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column' }}>
              <p
                style={{
                  fontFamily: K.fSerif,
                  fontSize: 16,
                  color: K.inkDim,
                  lineHeight: 1.5,
                  marginBottom: 8,
                }}
              >
                Slow outer-planet transits that define a years-long season of your life.
              </p>
              {lifetime.map((row, i) => (
                <Fragment key={`${row.planet}-${row.aspect}-${row.natalPlanet}`}>
                <AskOracleButton
                  prompt={buildActiveTransitPrompt(row)}
                  hasOracleAccess={hasOracleAccess}
                  label={`this ${row.technical}`}
                  triggerClassName="block w-full text-left rounded-sm transition-colors hover:bg-[rgba(255,245,224,0.04)]"
                >
                  <TransitRow row={row} first={i === 0} />
                </AskOracleButton>
                <SkyLinks row={row} written={writtenUnder[`${row.planet}:${row.aspect}:${row.natalPlanet}`]} />
              </Fragment>
              ))}
            </div>
          )}
        </div>
      )}

      <PlainWords style={{ marginTop: 12 }}>
        <p style={{ margin: 0 }}>{TRANSIT_NAME_PLAIN}</p>
        <p style={{ margin: 0, color: K.inkDim }}>
          The symbols on the left say the same thing in glyphs: the planet in the sky now, the
          angle, then your birth planet. {ASPECTS_PLAIN}
        </p>
        <p style={{ margin: 0, color: K.inkDim }}>{ORB_PLAIN}</p>
        {[...current.slice(0, PLAIN_ROW_LIMIT), ...lifetime].map((row) => (
          <PlainTerm key={`${row.planet}-${row.aspect}-${row.natalPlanet}`} term={row.technical}>
            {transitPlain(row)}
          </PlainTerm>
        ))}
        {current.length > PLAIN_ROW_LIMIT ? (
          <p style={{ margin: 0, color: K.inkDim }}>
            Those are the closest of today&apos;s faster transits. The others above read the same
            way: the planet in the sky now, the angle, then the birth planet it touches.
          </p>
        ) : null}
        {lifetime.length > 0 ? <p style={{ margin: 0, color: K.inkDim }}>{RARITY_PLAIN}</p> : null}
      </PlainWords>
    </Frame>
  )
}

/** Faster transits explained one by one in the fold; a busy sky can have many. */
const PLAIN_ROW_LIMIT = 5

function TransitRow({ row, first }: { row: ActiveTransitRow; first: boolean }) {
  const aspectKey = row.aspect as AspectKind
  const tone = ASPECT_TONE[aspectKey] ?? K.copper
  const rarityColor = RARITY_TONE[row.rarity] ?? K.inkDim

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '92px minmax(0, 1fr) auto auto',
        alignItems: 'center',
        gap: 12,
        padding: '6px 0',
        borderTop: first ? 'none' : `1px solid ${K.line}`,
      }}
    >
      <div
        style={{
          fontFamily: K.fSerif,
          fontSize: 24,
          color: tone,
          letterSpacing: '0.12em',
          whiteSpace: 'nowrap',
        }}
        aria-label={row.technical}
      >
        {PLANET_GLYPH[row.planet]} {ASPECT_GLYPH[aspectKey]} {PLANET_GLYPH[row.natalPlanet]}
      </div>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontFamily: K.fBody,
            fontSize: 16,
            color: K.ink,
            lineHeight: 1.35,
          }}
        >
          {row.technical}
        </div>
        <div
          style={{
            marginTop: 3,
            fontFamily: K.fMono,
            fontWeight: 600,
            fontSize: 14,
            color: rarityColor,
            letterSpacing: '0.01em',
          }}
        >
          {row.rarityLabel}
        </div>
      </div>
      <div
        style={{
          fontFamily: K.fMono,
          fontVariantNumeric: 'tabular-nums',
          fontSize: 13,
          color: K.inkDim,
          whiteSpace: 'nowrap',
        }}
      >
        {row.orb.toFixed(1)}°
      </div>
      <div
        style={{
          fontFamily: K.fMono,
          fontWeight: 600,
          fontSize: 13,
          color: K.inkDim,
          letterSpacing: '0.01em',
          whiteSpace: 'nowrap',
        }}
      >
        {row.applying ? 'applying' : 'separating'}
      </div>
    </div>
  )
}

/** Back into Insights: the pattern for this sky. Same link for every member; without Stelloquy access it lands on the names-and-counts preview. */
/** A journal prompt for writing under one transit. Asks, never tells. */
export function transitJournalPrompt(row: Pick<ActiveTransitRow, 'planet' | 'aspect' | 'natalPlanet'>): string {
  return `${row.planet} ${row.aspect} your ${row.natalPlanet} is in the sky today. Where do you notice it?`
}

const skyLink = { fontFamily: K.fBody, fontSize: 13.5, textDecoration: 'underline', textUnderlineOffset: 4 } as const

/** Under each transit: write under it now, and the pattern when the member has before. */
function SkyLinks({ row, written }: { row: ActiveTransitRow; written?: TransitWritten }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px', padding: '4px 0 8px' }}>
      <Link href={`/journal?${new URLSearchParams({ prompt: transitJournalPrompt(row) }).toString()}`} style={{ ...skyLink, color: FEATURE_TONE.journal }}>
        Write under this sky →
      </Link>
      <CaptureMoment transit={row.technical} />
      {written ? (
        <Link href={written.href} style={{ ...skyLink, color: K.copperHi }}>
          You have written under it {written.count === 1 ? 'once' : `${written.count} times`} →
        </Link>
      ) : null}
    </div>
  )
}
