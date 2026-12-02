/**
 * While the Blueprint is built: a small orrery. A glowing centre, three
 * orbits, and a planet on each turning at its own pace. Pure SVG and CSS
 * (ob-* in globals.css); still under reduced motion.
 */
export function BuildingOrrery({ size = 220 }: { size?: number }) {
  const orbits = [
    { r: 42, planet: 5, cls: 'ob-orbit-a', angle: 20 },
    { r: 68, planet: 6.5, cls: 'ob-orbit-b', angle: 150 },
    { r: 94, planet: 4.5, cls: 'ob-orbit-c', angle: 260 },
  ]
  return (
    <svg viewBox="0 0 220 220" width={size} height={size} aria-hidden className="ob-orrery" style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id="ob-core">
          <stop offset="0%" stopColor="hsl(var(--leather-200))" />
          <stop offset="45%" stopColor="hsl(var(--leather-400))" stopOpacity={0.85} />
          <stop offset="100%" stopColor="hsl(var(--leather-500))" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="ob-halo">
          <stop offset="0%" stopColor="hsl(var(--leather-400))" stopOpacity={0.35} />
          <stop offset="100%" stopColor="hsl(var(--leather-400))" stopOpacity={0} />
        </radialGradient>
      </defs>
      <circle cx={110} cy={110} r={108} fill="url(#ob-halo)" className="ob-halo" />
      {orbits.map((o) => (
        <circle key={o.r} cx={110} cy={110} r={o.r} fill="none" stroke="hsl(var(--leather-300) / 0.22)" strokeDasharray={o.r === 68 ? '2 5' : undefined} />
      ))}
      <circle cx={110} cy={110} r={20} fill="url(#ob-core)" className="ob-core" />
      {orbits.map((o) => (
        <g key={o.cls} transform={`rotate(${o.angle} 110 110)`}>
          <g className={`ob-orbit ${o.cls}`}>
            <circle cx={110 + o.r} cy={110} r={o.planet} fill="hsl(var(--leather-200))" style={{ filter: 'drop-shadow(0 0 6px hsl(var(--leather-300)))' }} />
          </g>
        </g>
      ))}
    </svg>
  )
}
