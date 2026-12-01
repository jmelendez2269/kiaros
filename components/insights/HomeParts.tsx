import Link from 'next/link'
import type { ReactNode } from 'react'
import { K, Kicker } from '@/components/almanac'
import { FEATURE_ACCENT, type FeatureKey } from '@/components/almanac/feature-tones'
import type { LunarPhase } from '@/types/blueprint'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.insights
const serif = { fontFamily: K.fSerif, fontWeight: 500 } as const

/** Seeded faint stars for a card's sky, so they never shift between renders. */
function faintStars(seed: number, count: number) {
  let h = seed
  const rand = () => ((h = (h * 16807) % 2147483647) / 2147483647)
  return Array.from({ length: count }, () => ({ x: rand() * 100, y: rand() * 100, r: rand() * 1.2 + 0.6, t: rand() }))
}

/** Faint twinkling stars behind a card or band. */
export function Stars({ seed, count }: { seed: number; count: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {faintStars(seed, count).map((s, i) => (
        <span key={i} className={i % 2 ? 'ih-twinkle absolute rounded-full' : 'absolute rounded-full'}
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r, height: s.r, background: K.ink, opacity: 0.28, animationDelay: i % 2 ? `${(s.t * 6).toFixed(2)}s` : undefined }} />
      ))}
    </div>
  )
}

/** A card on the Insights home: a small sky of its own, a glowing icon, and one way onward. */
export function HomeCard({ kicker, icon, children, href, cta, delay = 0, seed = 7 }: {
  kicker: string
  icon?: ReactNode
  children: ReactNode
  href: string
  cta: string
  /** Seconds before it rises in, to stagger the page. */
  delay?: number
  seed?: number
}) {
  return (
    <section className="ih-card relative flex flex-col gap-4 overflow-hidden rounded-2xl p-5 sm:p-6"
      style={{
        animationDelay: `${delay}s`,
        ['--ih-glow' as string]: `${ACCENT.base}55`,
        background: `radial-gradient(70% 90% at 0% 0%, ${ACCENT.base}16, transparent 65%), radial-gradient(60% 70% at 100% 100%, ${ACCENT.deeper}12, transparent 70%), ${K.bg2}`,
        border: `1px solid ${ACCENT.base}33`,
        color: K.ink,
      }}>
      <Stars seed={seed} count={18} />
      <div className="relative flex items-center gap-3">
        {icon ? (
          <span aria-hidden className="grid flex-none place-items-center rounded-full"
            style={{ width: 34, height: 34, color: ACCENT.hi, background: `radial-gradient(circle, ${ACCENT.base}2e, transparent 70%)`, border: `1px solid ${ACCENT.base}55`, boxShadow: `0 0 16px ${ACCENT.base}26` }}>
            {icon}
          </span>
        ) : null}
        <Kicker color={ACCENT.hi}>{kicker}</Kicker>
      </div>
      <div className="relative grid gap-3">{children}</div>
      <Link href={href} className="ih-cta relative mt-auto inline-flex items-center gap-2 self-start rounded-full px-4 py-2 text-sm"
        style={{ color: K.ink, background: `${ACCENT.base}14`, border: `1px solid ${ACCENT.base}44` }}>
        {cta} <span aria-hidden className="ih-arrow">→</span>
      </Link>
    </section>
  )
}

/** One look back, set off by a rule in the section's colour. */
export function LookBackRow({ title, label, line, href }: { title: string; label: string; line: string | null; href: string }) {
  return (
    <div className="pl-4" style={{ borderLeft: `2px solid ${ACCENT.base}77` }}>
      <div className="flex flex-wrap items-center gap-2" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>
        <span style={{ color: ACCENT.hi }}>{title}</span>
        <span className="rounded-full px-2.5 py-0.5" style={{ border: `1px solid ${K.line}` }}>{label}</span>
      </div>
      <p style={{ ...serif, margin: '8px 0 0', fontSize: 21, lineHeight: 1.35 }}>
        {line ?? 'Ready to look back on: the sky you moved through, and whatever you shared.'}
      </p>
      <Link href={href} className="ih-link mt-2 inline-flex items-center gap-1.5 text-sm" style={{ color: ACCENT.hi }}>
        {line ? 'Read it' : 'Look back'} <span aria-hidden className="ih-arrow">→</span>
      </Link>
    </div>
  )
}

const PHASE_LIGHT: Record<LunarPhase, { lit: number; waxing: boolean }> = {
  'new': { lit: 0, waxing: true },
  'waxing-crescent': { lit: 0.25, waxing: true },
  'first-quarter': { lit: 0.5, waxing: true },
  'waxing-gibbous': { lit: 0.75, waxing: true },
  'full': { lit: 1, waxing: true },
  'waning-gibbous': { lit: 0.75, waxing: false },
  'last-quarter': { lit: 0.5, waxing: false },
  'waning-crescent': { lit: 0.25, waxing: false },
}

/** Tonight's moon, drawn at its phase, with a soft glow that breathes. */
export function MoonDisc({ phase, size = 64 }: { phase: LunarPhase; size?: number }) {
  const { lit, waxing } = PHASE_LIGHT[phase] ?? PHASE_LIGHT.full
  const c = 32, r = 22
  const rx = Math.abs(1 - 2 * lit) * r
  // The lit limb runs top to bottom on the lit side; the terminator comes back
  // bulging toward the dark side when more than half is lit.
  const limb = waxing ? 1 : 0
  const term = waxing ? (lit > 0.5 ? 1 : 0) : (lit > 0.5 ? 0 : 1)
  const d = `M ${c} ${c - r} A ${r} ${r} 0 0 ${limb} ${c} ${c + r} A ${rx} ${r} 0 0 ${term} ${c} ${c - r} Z`
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden style={{ overflow: 'visible', flex: 'none' }}>
      <defs>
        <radialGradient id="ih-moon-glow"><stop offset="0%" stopColor={ACCENT.base} stopOpacity={0.35} /><stop offset="100%" stopColor={ACCENT.base} stopOpacity={0} /></radialGradient>
        <radialGradient id="ih-moon-lit" cx="40%" cy="35%"><stop offset="0%" stopColor="#ffffff" /><stop offset="100%" stopColor="#d9dcef" /></radialGradient>
      </defs>
      <circle className="ih-breathe" cx={c} cy={c} r={31} fill="url(#ih-moon-glow)" />
      <circle cx={c} cy={c} r={r} fill="#1c1f33" stroke={`${ACCENT.base}55`} strokeWidth={1} />
      {lit >= 1 ? <circle cx={c} cy={c} r={r} fill="url(#ih-moon-lit)" /> : lit > 0 ? <path d={d} fill="url(#ih-moon-lit)" /> : null}
    </svg>
  )
}

/** A bright star with spikes that slowly twinkles, for the Brightest star card. */
export function BrightStar({ size = 46 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden style={{ overflow: 'visible', flex: 'none' }}>
      <defs>
        <filter id="ih-star-glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <circle className="ih-breathe" cx={20} cy={20} r={9} fill={ACCENT.base} opacity={0.55} filter="url(#ih-star-glow)" />
      <g className="ih-spikes">
        <line x1={4} y1={20} x2={36} y2={20} stroke="#ffffff" strokeOpacity={0.7} strokeWidth={0.9} strokeLinecap="round" />
        <line x1={20} y1={4} x2={20} y2={36} stroke="#ffffff" strokeOpacity={0.7} strokeWidth={0.9} strokeLinecap="round" />
      </g>
      <circle cx={20} cy={20} r={4.2} fill="#ffffff" />
    </svg>
  )
}

/** A ring that fills to a share, as the long sky band draws it. */
export function ShareRing({ count, of, size = 56, feature = 'insights' }: { count: number; of: number; size?: number; /** Whose colour the ring wears. */ feature?: FeatureKey }) {
  const share = of > 0 ? Math.min(1, count / of) : 0
  const accent = FEATURE_ACCENT[feature]
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden style={{ flex: 'none' }}>
      <circle cx={32} cy={32} r={26} fill="none" stroke={K.line} strokeWidth={2} />
      <circle cx={32} cy={32} r={26} fill="none" stroke={accent.base} strokeWidth={2.4} strokeLinecap="round" pathLength={100}
        strokeDasharray={`${(share * 100).toFixed(1)} 100`} transform="rotate(-90 32 32)" className="ih-fill"
        style={{ ['--lb-share' as string]: (share * 100).toFixed(1) }} />
      <text x={32} y={33} textAnchor="middle" dominantBaseline="middle" fontFamily={K.fSerif} fontSize={17} fill={K.ink}>{count}</text>
    </svg>
  )
}

/** A pattern's glyph in a small glowing ring. */
export function GlyphBadge({ glyph }: { glyph: string }) {
  const long = [...glyph.replace(/\s/g, '')].length > 2
  return (
    <span aria-hidden className="grid flex-none place-items-center rounded-full"
      style={{ width: 36, height: 36, fontFamily: K.fSerif, fontSize: long ? 12 : 18, color: ACCENT.hi, background: `radial-gradient(circle, ${ACCENT.base}26, transparent 70%)`, border: `1px solid ${ACCENT.base}44` }}>
      {glyph}
    </span>
  )
}

/** A page header as a wide band of sky, with something of the moment on the right. */
export function SkyHeader({ kicker = 'Insights', title, lede, aside, feature = 'insights', level = 1 }: {
  /** null for no kicker, e.g. under a section's own tabs. */
  kicker?: string | null
  title: string
  lede: ReactNode
  aside?: ReactNode
  /** Whose colour the sky wears (see feature-tones.ts). */
  feature?: FeatureKey
  /** h1 on its own page, h2 under a section's chrome. */
  level?: 1 | 2
}) {
  const accent = FEATURE_ACCENT[feature]
  const Heading = level === 1 ? 'h1' : 'h2'
  return (
    <header className="ih-hero relative overflow-hidden rounded-2xl px-5 py-6 sm:px-7 sm:py-8"
      style={{ background: `radial-gradient(60% 120% at 100% 0%, ${accent.base}1c, transparent 60%), radial-gradient(50% 90% at 0% 100%, ${accent.deeper}18, transparent 70%), ${K.bg}`, border: `1px solid ${accent.base}2a` }}>
      <Stars seed={29} count={40} />
      <div aria-hidden className="ih-horizon pointer-events-none absolute inset-x-0 bottom-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent.base}88, transparent)` }} />
      <div className="relative flex flex-wrap items-center justify-between gap-6">
        <div className="grid max-w-2xl gap-2">
          {kicker ? <Kicker color={accent.hi}>{kicker}</Kicker> : null}
          <Heading style={{ ...serif, margin: 0, fontSize: 'clamp(30px, 5vw, 42px)', lineHeight: 1.1 }}>{title}</Heading>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.65, color: K.inkDim }}>{lede}</p>
        </div>
        {aside ? <div className="flex flex-wrap items-center gap-4">{aside}</div> : null}
      </div>
    </header>
  )
}

/** Small mono lines beside a header's emblem. */
export function AsideLines({ top, bottom }: { top: string; bottom: string }) {
  return (
    <div className="grid gap-1" style={{ fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }}>
      <span style={{ color: K.ink }}>{top}</span>
      <span>{bottom}</span>
    </div>
  )
}

/** The Insights home header: the sky band with tonight's moon and the date. */
export function HomeHero({ title, lede, moonPhase, moonLabel, dateLabel }: { title: string; lede: string; moonPhase: LunarPhase; moonLabel: string; dateLabel: string }) {
  return <SkyHeader title={title} lede={lede} aside={<><MoonDisc phase={moonPhase} size={72} /><AsideLines top={`${moonLabel} moon`} bottom={dateLabel} /></>} />
}
