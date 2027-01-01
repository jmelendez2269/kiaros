'use client'

import { useEffect, useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { StarField, K } from '@/components/almanac'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'
import { AskOracleButton } from '@/components/oracle/AskOracleButton'
import { useStelloquy } from '@/components/oracle/StelloquyProvider'
import { buildTransitPlacementExplanation } from '@/lib/human-design'
import type { HumanDesignTransitWeather } from '@/lib/human-design-transit-model'
import { buildHumanDesignWeatherPrompt, buildPlacementPrompt } from '@/lib/oracle/preseed'
import {
  SKY_MOODS,
  SKY_MOOD_ORDER,
  SKY_SEASON_TINTS,
  skyMoodForHour,
  skySeasonForSunLongitude,
  type SkyHemisphere,
  type SkyMoodId,
} from '@/components/today/sky-moods'
import { MoonDayRitualNudge, type MoonDayRitualNudgeProps } from '@/components/today/MoonDayRitualNudge'
import type { TodayContext } from '@/lib/today/get-today-context'
import type { LunarPhase, Planet, ZodiacSign } from '@/types/blueprint'

interface Props {
  context: TodayContext
  weekTheme?: string | null
  /** Today's intention line. When present, it is the headline. */
  intentionLine?: string | null
  humanDesignWeather?: HumanDesignTransitWeather | null
  moonDayNudge?: MoonDayRitualNudgeProps | null
  /** Which hemisphere's seasons tint the sky (Settings). */
  hemisphere?: SkyHemisphere
}

/** Today's colour: the date, the Sabian rule and the horizon glow. */
const ACCENT = FEATURE_ACCENT.today

function placementPromptFor(planet: Planet, sign: ZodiacSign, degreeInSign: number): string {
  // No-aspects prompt for now — the SkyBanner doesn't carry today's per-day
  // aspect set yet. When we wire that in, swap aspects: [] for the real list.
  const explanation = buildTransitPlacementExplanation({
    planet,
    sign,
    degreeInSign,
    aspects: [],
  })
  return buildPlacementPrompt(explanation)
}

/** Seeded twinkling stars for the banner sky, so they never shift between renders. */
const BANNER_STARS = (() => {
  let h = 17
  const rand = () => (h = (h * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 30 }, () => ({
    x: rand() * 100,
    y: rand() * 70,
    r: rand() * 1.4 + 0.8,
    t: rand(),
  }))
})()

const PHASE_LABEL: Record<LunarPhase, string> = {
  new: 'New moon',
  'waxing-crescent': 'Waxing crescent',
  'first-quarter': 'First quarter',
  'waxing-gibbous': 'Waxing gibbous',
  full: 'Full moon',
  'waning-gibbous': 'Waning gibbous',
  'last-quarter': 'Last quarter',
  'waning-crescent': 'Waning crescent',
}

function isWaning(phase: LunarPhase): boolean {
  return phase === 'waning-gibbous' || phase === 'last-quarter' || phase === 'waning-crescent'
}

/** Days left in the calendar year of `isoDate`, counting today as lived. */
function daysLeftInYear(isoDate: string, dayOfYear: number): { daysLeft: number; nextYear: number } {
  const year = Number(isoDate.slice(0, 4))
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
  return { daysLeft: (leap ? 366 : 365) - dayOfYear, nextYear: year + 1 }
}

/**
 * Today's Moon, drawn large: lit fraction from the ephemeris, lit on the right
 * while waxing and on the left while waning (as seen from the northern
 * hemisphere). The dark side keeps a faint earthshine so the whole disc reads.
 */
function BannerMoon({ illumination, waning, darkSide }: { illumination: number; waning: boolean; darkSide: string }) {
  const k = Math.max(0, Math.min(1, illumination))
  const rx = Math.abs(1 - 2 * k) * 50
  // Right half of the disc, then back up along the terminator: it bulges
  // toward the lit side for a crescent and away from it for a gibbous moon.
  const lit = `M 50 0 A 50 50 0 0 1 50 100 A ${rx.toFixed(2)} 50 0 0 ${k < 0.5 ? 0 : 1} 50 0 Z`
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <radialGradient id="td-moon-shade" cx="0.4" cy="0.38" r="0.7">
          <stop offset="0" stopColor="#f4f2fb" />
          <stop offset="1" stopColor="#cfcbe3" />
        </radialGradient>
      </defs>
      <circle className="td-sky-blend" cx="50" cy="50" r="50" style={{ fill: darkSide }} />
      {k > 0.02 ? (
        <g transform={waning ? 'translate(100 0) scale(-1 1)' : undefined}>
          {k >= 0.98 ? (
            <circle cx="50" cy="50" r="50" fill="url(#td-moon-shade)" />
          ) : (
            <path d={lit} fill="url(#td-moon-shade)" />
          )}
        </g>
      ) : null}
      <circle cx="50" cy="50" r="49.5" fill="none" stroke="hsl(var(--bone) / 0.14)" strokeWidth="1" />
    </svg>
  )
}

const cellLabel: React.CSSProperties = {
  fontFamily: K.fMono,
  fontWeight: 600,
  fontSize: 12.5,
  letterSpacing: '0.02em',
  color: K.inkDim,
}

const cellValue: React.CSSProperties = {
  marginTop: 4,
  fontFamily: K.fSerif,
  fontSize: 'clamp(17px, 1.5vw, 21px)',
  lineHeight: 1.25,
  color: K.ink,
}

const cellSub: React.CSSProperties = {
  marginTop: 3,
  fontFamily: K.fBody,
  fontSize: 13,
  color: K.inkDim,
}

// The editorial moment of the page: tonight's Moon as the hero, the week's
// theme beside it, and one readout bar for the Sun, the Moon, the year and
// the live Human Design weather.
/**
 * The sky's mood from the user's own clock. The server can't know the
 * viewer's local time, so the first render is always night; after mount the
 * banner blends to the right mood in a few seconds, then rechecks each minute
 * and drifts slowly when the hour crosses into the next mood.
 */
function useSkyMood(): { mood: SkyMoodId; blendSeconds: number } {
  const [state, setState] = useState<{ mood: SkyMoodId; blendSeconds: number }>({ mood: 'night', blendSeconds: 3 })
  useEffect(() => {
    const read = (blendSeconds: number) => {
      const mood = skyMoodForHour(new Date().getHours())
      setState((prev) => (prev.mood === mood ? prev : { mood, blendSeconds }))
    }
    read(3)
    const timer = window.setInterval(() => read(90), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return state
}

export function SkyBanner({ context, weekTheme, intentionLine, humanDesignWeather, moonDayNudge, hemisphere = 'north' }: Props) {
  const { today, sabian, meta } = context
  const { hasOracleAccess } = useStelloquy()
  const [hdOpen, setHdOpen] = useState(false)
  const { mood: moodId, blendSeconds } = useSkyMood()
  const mood = SKY_MOODS[moodId]
  // From the Sun's real position, so server and browser agree.
  const seasonTint = SKY_SEASON_TINTS[skySeasonForSunLongitude(today.sun.longitude, hemisphere)]
  const hdPanelId = useId()
  const illumPct = Math.round(today.moonIllumination * 100)
  const sunDeg = Math.round(today.sun.degreeInSign)
  const moonDeg = Math.round(today.moon.degreeInSign)
  const phaseLabel = PHASE_LABEL[today.moonPhase] ?? 'Moon'
  const { daysLeft, nextYear } = daysLeftInYear(today.date, meta.dayOfYear)
  const sunPrompt = placementPromptFor('Sun' as Planet, today.sun.sign as ZodiacSign, today.sun.degreeInSign)
  const moonPrompt = placementPromptFor('Moon' as Planet, today.moon.sign as ZodiacSign, today.moon.degreeInSign)
  const humanDesignPrompt = humanDesignWeather ? buildHumanDesignWeatherPrompt(humanDesignWeather, 'today') : null
  const holdingPrompt = humanDesignWeather?.holding
    ? buildHumanDesignWeatherPrompt(humanDesignWeather, 'holding')
    : null
  const hasHd = Boolean(humanDesignWeather && humanDesignPrompt)
  const moonHeadline = `${phaseLabel} · Moon in ${today.moon.sign}`
  const headline = intentionLine?.trim() || moonHeadline
  const dayRead = [
    moonHeadline,
    humanDesignWeather?.today.headline,
  ].filter(Boolean).join('. ')

  return (
    <div
      className="td-banner"
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 14,
        padding: '28px 28px 20px',
        border: `1px solid ${K.stelloBlueSoft}2e`,
        background: K.midnight,
        ['--td-sky-blend' as string]: `${blendSeconds}s`,
      }}
      data-sky-mood={moodId}
      data-sky-season={seasonTint.id}
    >
      {/* One layer per mood, cross-faded: gradients can't transition, opacity can. */}
      {SKY_MOOD_ORDER.map((id) => (
        <div
          key={id}
          aria-hidden
          className="td-sky-blend"
          style={{
            position: 'absolute',
            inset: 0,
            background: SKY_MOODS[id].background,
            opacity: id === moodId ? 1 : 0,
          }}
        />
      ))}
      <div
        aria-hidden
        className="td-sky-blend"
        style={{
          position: 'absolute',
          inset: 0,
          background: seasonTint.background,
          opacity: seasonTint.strength[moodId],
        }}
      />
      <div aria-hidden className="td-sky-blend" style={{ position: 'absolute', inset: 0, opacity: mood.stars }}>
        <StarField count={28} seed={3} opacity={0.5} />
      </div>
      <div
        aria-hidden
        className="td-sky-blend"
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: mood.stars }}
      >
        {BANNER_STARS.map((star, i) => (
          <span
            key={i}
            className="td-twinkle"
            style={{
              position: 'absolute',
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: star.r,
              height: star.r,
              borderRadius: 999,
              background: K.ink,
              boxShadow: `0 0 ${star.r * 3}px ${K.ink}`,
              animationDelay: `${(star.t * 6).toFixed(2)}s`,
              animationDuration: `${(3.5 + star.t * 4).toFixed(2)}s`,
            }}
          />
        ))}
        <span
          className="td-meteor"
          style={{
            position: 'absolute',
            top: '10%',
            left: '42%',
            width: 110,
            height: 1.4,
            borderRadius: 2,
            background: `linear-gradient(90deg, transparent, ${K.ink})`,
            transform: 'rotate(16deg)',
          }}
        />
      </div>

      {moonDayNudge ? (
        <div style={{ position: 'relative', zIndex: 2 }}>
          <MoonDayRitualNudge {...moonDayNudge} />
        </div>
      ) : null}

      <div className="relative z-[1] flex items-start justify-between gap-6">
        <div
          className="min-w-0 flex-1"
          style={{ maxWidth: 680, textShadow: '0 1px 14px hsl(var(--stone-950) / 0.45)' }}
        >
          <div
            className="td-rise"
            style={{
              fontFamily: K.fMono,
              fontWeight: 600,
              fontSize: 13.5,
              letterSpacing: '0.01em',
              color: ACCENT.hi,
            }}
          >
            {meta.longLabel}
            {weekTheme ? ` · ${weekTheme}` : ''}
          </div>
          <h1
            aria-label={headline}
            style={{
              margin: '8px 0 0',
              fontFamily: K.fSerif,
              fontWeight: 400,
              fontSize: 'clamp(30px, 4.2vw, 46px)',
              color: K.ink,
              lineHeight: 1.06,
              textWrap: 'balance',
            }}
          >
            {headline.split(' ').map((word, i) => (
              <span key={i} aria-hidden>
                <span
                  className="td-rise"
                  style={{
                    display: 'inline-block',
                    animationDelay: `${(0.2 + i * 0.07).toFixed(2)}s`,
                  }}
                >
                  {word}
                </span>{' '}
              </span>
            ))}
          </h1>
          <p
            className="td-rise"
            style={{
              margin: '14px 0 0',
              fontFamily: K.fBody,
              fontSize: 16,
              lineHeight: 1.45,
              color: K.starlight,
              animationDelay: '0.55s',
            }}
          >
            {dayRead}.
          </p>
          <p
            className="td-rise"
            style={{
              margin: '10px 0 0',
              paddingLeft: 14,
              borderLeft: `1px solid ${ACCENT.base}80`,
              fontFamily: K.fSerif,
              fontStyle: 'italic',
              fontSize: 15,
              lineHeight: 1.45,
              color: K.inkDim,
              animationDelay: '0.7s',
            }}
          >
            “{sabian.symbol}”{' '}
            <span
              style={{
                fontFamily: K.fBody,
                fontStyle: 'normal',
                fontSize: 13,
                color: K.inkDim,
              }}
            >
              Sabian for the Sun, {sabian.position}
            </span>
          </p>
        </div>

        <figure className="m-0 flex shrink-0 flex-col items-center" style={{ marginRight: 'clamp(0px, 3vw, 48px)' }}>
          <div className="relative h-20 w-20 sm:h-32 sm:w-32 lg:h-36 lg:w-36">
            <div
              aria-hidden
              className="td-sky-blend"
              style={{ position: 'absolute', inset: '-45%', opacity: mood.halo }}
            >
              <div
                className="td-moon-halo"
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  background: `radial-gradient(circle, ${K.starlight}33, transparent 62%)`,
                }}
              />
            </div>
            <div className="td-moon" style={{ position: 'absolute', inset: 0 }}>
              <div
                className="td-sky-blend"
                style={{ width: '100%', height: '100%', opacity: mood.moon, filter: mood.moonFilter }}
              >
                <BannerMoon
                  illumination={today.moonIllumination}
                  waning={isWaning(today.moonPhase)}
                  darkSide={mood.moonDark}
                />
              </div>
            </div>
            <div
              aria-hidden
              className="td-moon-haze"
              style={{
                position: 'absolute',
                left: '5%',
                top: '56%',
                width: '90%',
                height: '22%',
                borderRadius: '50%',
                background: `${K.stelloBlueDeep}59`,
                filter: 'blur(10px)',
              }}
            />
          </div>
          <figcaption
            className="td-rise mt-3 hidden text-center sm:block"
            style={{
              fontFamily: K.fMono,
              fontSize: 12.5,
              color: K.starlight,
              animationDelay: '0.9s',
            }}
          >
            {phaseLabel} · {illumPct}% lit
          </figcaption>
        </figure>
      </div>

      <div
        className={`relative z-[1] mt-6 grid grid-cols-2 overflow-hidden rounded-xl ${hasHd ? 'lg:grid-cols-[1fr_1fr_1fr_1.45fr]' : 'lg:grid-cols-3'}`}
        style={{
          border: `1px solid ${K.line}`,
          background: 'hsl(var(--stone-950) / 0.55)',
        }}
      >
        <div className="td-rise" style={{ animationDelay: '0.9s' }}>
          <AskOracleButton
            prompt={sunPrompt}
            hasOracleAccess={hasOracleAccess}
            label={`the Sun at ${sunDeg}° ${today.sun.sign}`}
            triggerClassName="td-cell flex h-full w-full flex-col items-start justify-start px-5 py-3 text-left"
          >
            <span className="block">
              <span className="block" style={cellLabel}>
                ☉ Sun
              </span>
              <span className="block" style={{ ...cellValue, color: ACCENT.hi }}>
                {sunDeg}° {today.sun.sign}
              </span>
              <span className="block" style={{ ...cellSub, color: K.stelloBlueSoft }}>
                Ask Stelloquy →
              </span>
            </span>
          </AskOracleButton>
        </div>
        <div className="td-rise border-l" style={{ borderColor: K.line, animationDelay: '0.95s' }}>
          <AskOracleButton
            prompt={moonPrompt}
            hasOracleAccess={hasOracleAccess}
            label={`the Moon at ${moonDeg}° ${today.moon.sign}`}
            triggerClassName="td-cell flex h-full w-full flex-col items-start justify-start px-5 py-3 text-left"
          >
            <span className="block">
              <span className="block" style={cellLabel}>
                ☽ Moon
              </span>
              <span className="block" style={cellValue}>
                {moonDeg}° {today.moon.sign}
              </span>
              <span className="block" style={cellSub}>
                {phaseLabel} · {illumPct}% lit
              </span>
            </span>
          </AskOracleButton>
        </div>
        <div
          className={`td-rise border-t px-5 py-3 lg:border-l lg:border-t-0 col-span-2 lg:col-span-1`}
          style={{ borderColor: K.line, animationDelay: '1s' }}
        >
          <div style={cellLabel}>The year</div>
          <div style={{ ...cellValue, fontVariantNumeric: 'tabular-nums' }}>
            Week {meta.isoWeek} · day {meta.dayOfYear}
          </div>
          <div style={cellSub}>
            {daysLeft === 0
              ? `${nextYear} begins tomorrow`
              : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} to ${nextYear}`}
          </div>
        </div>
        {humanDesignWeather && hasHd ? (
          <button
            type="button"
            aria-expanded={hdOpen}
            aria-controls={hdPanelId}
            onClick={() => setHdOpen((open) => !open)}
            className="td-cell td-rise col-span-2 min-w-0 cursor-pointer border-0 border-t px-5 py-3 text-left lg:col-span-1 lg:border-l lg:border-t-0"
            style={{
              borderColor: K.line,
              background: `${K.kairos}1f`,
              color: 'inherit',
              animationDelay: '1.05s',
            }}
          >
            <span className="flex items-center gap-2" style={{ ...cellLabel, color: K.kairosHi }}>
              <span
                aria-hidden
                className="td-live h-[7px] w-[7px] shrink-0 rounded-full"
                style={{ background: K.kairosHi }}
              />
              <span className="truncate">
                Live Human Design · {humanDesignWeather.body ? `${humanDesignWeather.body.type}` : 'shared weather'}
              </span>
            </span>
            <span className="line-clamp-2 block" style={cellValue}>
              {humanDesignWeather.today.headline}
            </span>
            {humanDesignWeather.stillWithYou ? (
              <span className="line-clamp-2 block" style={cellSub}>
                {humanDesignWeather.stillWithYou}
              </span>
            ) : null}
            <span className="flex items-center gap-1" style={{ ...cellSub, color: K.kairosHi }}>
              {hdOpen ? 'Close today’s design' : 'Read today’s design'}
              <ChevronDown
                size={14}
                aria-hidden
                className="transition-transform duration-200"
                style={{ transform: hdOpen ? 'rotate(180deg)' : undefined }}
              />
            </span>
          </button>
        ) : null}
      </div>

      {humanDesignWeather && humanDesignPrompt && hdOpen ? (
        <div id={hdPanelId} className="td-hd-open relative z-[1] mt-3" style={{ maxWidth: 860 }}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1" style={{ marginTop: 10 }}>
            <details>
              <summary
                style={{
                  cursor: 'pointer',
                  fontFamily: K.fMono,
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: 12.5,
                  letterSpacing: '0.01em',
                  color: K.inkDim,
                }}
              >
                What is this?
              </summary>
              <p
                style={{
                  marginTop: 6,
                  maxWidth: 480,
                  fontFamily: K.fBody,
                  fontSize: 13.5,
                  color: K.inkDim,
                  lineHeight: 1.55,
                }}
              >
                <strong style={{ color: K.ink, fontWeight: 600 }}>Today</strong> is what the sky is activating right
                now. <strong style={{ color: K.ink, fontWeight: 600 }}>Holding</strong> is a slower transit that's been
                building for weeks, checked against the pattern in your natal Human Design chart.
              </p>
            </details>
          </div>

          {/* AskOracleButton wraps its children in a real <button>, so the
              collapsible technical-details block below lives outside it —
              nesting <details> inside a <button> is invalid HTML and would
              make expanding it also fire the Oracle overlay. */}
          <div
            className="group mt-3 rounded-xl p-5 text-left sm:p-6"
            style={{
              border: `1px solid ${K.kairosHi}55`,
              background: `linear-gradient(110deg, hsl(var(--stone-950) / 0.91), ${K.kairos}2e)`,
              boxShadow: `inset 0 1px 0 ${K.starlight}12`,
            }}
          >
            <AskOracleButton
              prompt={humanDesignPrompt}
              hasOracleAccess={hasOracleAccess}
              label="today's Human Design weather"
              triggerClassName="block w-full text-left"
            >
              <div className="min-w-0">
                <h3
                  style={{
                    fontFamily: K.fSerif,
                    fontSize: 'clamp(23px, 3.2vw, 28px)',
                    color: K.ink,
                    lineHeight: 1.25,
                    textWrap: 'balance',
                  }}
                >
                  {humanDesignWeather.today.headline}
                </h3>
                <p
                  style={{
                    marginTop: 8,
                    maxWidth: 760,
                    fontFamily: K.fBody,
                    fontSize: 16.5,
                    color: K.starlight,
                    lineHeight: 1.65,
                  }}
                >
                  {humanDesignWeather.today.detail}
                </p>
                {humanDesignWeather.stillWithYou ? (
                  <p
                    style={{
                      marginTop: 10,
                      maxWidth: 720,
                      fontFamily: K.fBody,
                      fontSize: 14.5,
                      color: K.inkDim,
                      lineHeight: 1.5,
                    }}
                  >
                    {humanDesignWeather.stillWithYou}
                  </p>
                ) : null}
                <p
                  style={{
                    marginTop: 10,
                    maxWidth: 720,
                    fontFamily: K.fBody,
                    fontStyle: 'italic',
                    fontSize: 14.5,
                    color: K.inkDim,
                    lineHeight: 1.5,
                  }}
                >
                  {humanDesignWeather.guidance}
                </p>

                <div className="mt-3 flex justify-end">
                  <span
                    className="whitespace-nowrap transition-colors group-hover:text-white"
                    style={{
                      fontFamily: K.fMono,
                      fontWeight: 600,
                      fontSize: 15,
                      letterSpacing: '0.01em',
                      color: K.kairosHi,
                    }}
                  >
                    Unpack this with Stelloquy →
                  </span>
                </div>
              </div>
            </AskOracleButton>

            <details className="mt-4 border-t pt-3" style={{ borderColor: K.lineHi }}>
              <summary
                style={{
                  cursor: 'pointer',
                  fontFamily: K.fMono,
                  fontWeight: 600,
                  fontSize: 14.5,
                  letterSpacing: '0.01em',
                  color: K.inkDim,
                }}
              >
                Technical details
              </summary>
              <div
                style={{
                  marginTop: 6,
                  fontFamily: K.fBody,
                  fontSize: 14.5,
                  color: K.inkDim,
                  lineHeight: 1.55,
                  overflowWrap: 'anywhere',
                }}
              >
                {humanDesignWeather.today.technicalDetail}
                {humanDesignWeather.today.boundaryNote ? ` ${humanDesignWeather.today.boundaryNote}` : ''}
              </div>
            </details>
          </div>

          {humanDesignWeather.holding && holdingPrompt ? (
            <div
              className="group mt-3 rounded-lg p-4 text-left"
              style={{
                border: `1px solid ${K.lineHi}`,
                background: `hsl(var(--stone-950) / 0.69)`,
              }}
            >
              <AskOracleButton
                prompt={holdingPrompt}
                hasOracleAccess={hasOracleAccess}
                label="the slower Human Design pattern holding right now"
                triggerClassName="block w-full text-left"
              >
                <div
                  style={{
                    fontFamily: K.fMono,
                    fontWeight: 600,
                    fontSize: 13.5,
                    letterSpacing: '0.01em',
                    color: K.inkDim,
                  }}
                >
                  Holding
                </div>
                <h4
                  style={{
                    marginTop: 6,
                    fontFamily: K.fSerif,
                    fontSize: 18,
                    color: K.ink,
                    lineHeight: 1.3,
                    textWrap: 'balance',
                  }}
                >
                  {humanDesignWeather.holding.headline}
                </h4>
                <p
                  style={{
                    marginTop: 6,
                    maxWidth: 720,
                    fontFamily: K.fBody,
                    fontSize: 14.5,
                    color: K.inkDim,
                    lineHeight: 1.6,
                  }}
                >
                  {humanDesignWeather.holding.detail}
                </p>
              </AskOracleButton>

              <details className="mt-3">
                <summary
                  style={{
                    cursor: 'pointer',
                    fontFamily: K.fMono,
                    fontWeight: 600,
                    fontSize: 13.5,
                    letterSpacing: '0.01em',
                    color: K.inkDim,
                  }}
                >
                  Technical details
                </summary>
                <div
                  style={{
                    marginTop: 6,
                    fontFamily: K.fBody,
                    fontSize: 13.5,
                    color: K.inkDim,
                    lineHeight: 1.5,
                    overflowWrap: 'anywhere',
                  }}
                >
                  {humanDesignWeather.holding.technicalDetail}
                  {humanDesignWeather.holding.boundaryNote ? ` ${humanDesignWeather.holding.boundaryNote}` : ''}
                </div>
              </details>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
