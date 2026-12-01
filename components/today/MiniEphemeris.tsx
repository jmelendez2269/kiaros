import { Kicker, EphemerisWheel, K, type PlanetMap } from '@/components/almanac'
import type { DailyPlanetLongitudes } from '@/lib/ephemeris/astronomia-adapter'

interface Props {
  /** Today's longitudes — always provided. */
  transit: DailyPlanetLongitudes
  /** Natal longitudes if the user has a chart on file. Optional. */
  natal?: PlanetMap | null
}

// Map our DailyPlanetLongitudes shape (sun/moon/mercury/...) to the
// EphemerisWheel's GlyphKey-typed PlanetMap.
function asPlanetMap(l: DailyPlanetLongitudes): PlanetMap {
  return {
    sun: l.sun,
    moon: l.moon,
    mercury: l.mercury,
    venus: l.venus,
    mars: l.mars,
    jupiter: l.jupiter,
    saturn: l.saturn,
    uranus: l.uranus,
    neptune: l.neptune,
    pluto: l.pluto,
  }
}

export function MiniEphemeris({ transit, natal }: Props) {
  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          marginBottom: 6,
        }}
      >
        <Kicker color={K.violetDim} opacity={1}>Sky now</Kicker>
        <div
          style={{
            fontFamily: K.fMono,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 10,
            color: K.inkDim,
            letterSpacing: '0.01em',
          }}
        >
          {natal ? 'Natal · transit' : 'Transit'}
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <EphemerisWheel size={260} natal={natal ?? null} transit={asPlanetMap(transit)} aspects={[]} />
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginTop: 10,
          fontFamily: K.fMono,
          fontVariantNumeric: 'tabular-nums',
          fontSize: 10,
          color: K.inkDim,
          letterSpacing: '0.01em',
        }}
      >
        {natal ? <span style={{ color: K.copperHi }}>◯ Natal</span> : <span />}
        <span style={{ color: K.starlight }}>◌ Transit</span>
        <span style={{ color: K.sage }}>— Aspect</span>
      </div>
    </div>
  )
}
