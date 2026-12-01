import { K, Seal } from '@/components/almanac'
import type { NatalChart } from '@/types/blueprint'
import { FEATURE_ACCENT } from '@/components/almanac/feature-tones'

/** This section's accent (see feature-tones.ts). */
const ACCENT = FEATURE_ACCENT.self

const label = { fontFamily: K.fMono, fontWeight: 600, fontSize: 12, letterSpacing: '0.01em', color: K.inkDim }
const ordinal = (n: number) => `${n}${[, 'st', 'nd', 'rd'][n % 10 > 3 || Math.floor(n / 10) === 1 ? 0 : n % 10] ?? 'th'}`

/** Sun, Moon and rising as seals. Rising needs a known birth time, so it is left out without one. */
export function BigThreeSeals({ natalChart, birthTimeKnown }: { natalChart: NatalChart; birthTimeKnown: boolean }) {
  const items = [
    { glyph: '☉', color: K.ember, name: `Sun · ${ordinal(natalChart.sun.house)} house`, value: `${Math.floor(natalChart.sun.degree)}° ${natalChart.sun.sign}`, show: true },
    { glyph: '☽', color: K.starlight, name: `Moon · ${ordinal(natalChart.moon.house)} house`, value: `${Math.floor(natalChart.moon.degree)}° ${natalChart.moon.sign}`, show: true },
    { glyph: 'AC', color: ACCENT.base, name: 'Rising', value: natalChart.rising, show: birthTimeKnown },
  ].filter((i) => i.show)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
      {items.map((i, index) => (
        <div key={i.name} className="sf-seal" style={{ borderRadius: 16, border: `1px solid ${i.color}33`, background: `radial-gradient(90% 120% at 0% 0%, ${i.color}1a, transparent 60%), ${K.bg2}`, padding: 22, display: 'flex', gap: 16, alignItems: 'center', animationDelay: `${(0.1 + index * 0.1).toFixed(2)}s`, ['--sf-glow' as string]: `${i.color}66` }}>
          <Seal color={i.color} size={52}>{i.glyph}</Seal>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={label}>{i.name}</span>
            <span style={{ fontFamily: K.fSerif, fontSize: 25, color: K.ink }}>{i.value}</span>
          </div>
        </div>
      ))}
    </div>
  )
}
