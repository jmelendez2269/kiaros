import { demoChannel } from '@/lib/forecasts/model'

const faces = [
  ['#9cdec2', '#b66e55', '#2a2028', '#3a6564'],
  ['#a3cdf4', '#eab794', '#2c243c', '#44668a'],
  ['#f0a8c5', '#97533b', '#311f30', '#943863'],
  ['#c3acff', '#d6966b', '#e5d5cd', '#5a4b88'],
  ['#edaa73', '#f2bb94', '#99412f', '#67425c'],
]
function index(name: string, channel?: string | null) {
  if (demoChannel(channel ?? null)) return Number(channel!.split(':').at(-1)) % faces.length || 0
  return Array.from(channel || name).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % faces.length, 0)
}
export const creatorTint = (name: string, channel?: string | null) => faces[index(name, channel)][0]

// These five illustrated cameos belong only to the fictional seed channels.
export function ForecastPortrait({ name, channel }: { name: string; channel?: string | null }) {
  const i = index(name, channel)
  const [accent, skin, hair, coat] = faces[i]
  if (!demoChannel(channel ?? null)) {
    const initials = name
      .split(' · ')[0]
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => Array.from(w)[0])
      .join('')
      .toUpperCase()
    return (
      <span
        aria-hidden
        className="grid size-full place-items-center rounded-full border font-display text-lg"
        style={{ color: accent, background: accent + '1a', borderColor: accent + '66' }}
      >
        {initials}
      </span>
    )
  }
  return (
    <svg aria-hidden viewBox="0 0 80 80" className="size-full rounded-full" style={{ background: accent }}>
      <path d="M0 0h80v80H0z" fill={coat} opacity=".48" />
      <circle cx="40" cy="36" r="29" fill={accent} />
      <circle cx="40" cy="36" r="32" stroke={accent} fill="none" strokeDasharray="1 4" />
      {i === 1 && <path fill={hair} d="M14 72Q16 1 44 10Q61 11 62 44L69 70Z" />}
      {i === 2 && (
        <g fill={hair}>
          {[
            [29, 19],
            [44, 15],
            [56, 24],
            [23, 32],
            [58, 39],
            [21, 45],
            [49, 47],
          ].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r={14} />
          ))}
        </g>
      )}
      {i === 4 && <circle cx="52" cy="13" r="10" fill={hair} />}
      <path fill={skin} d="M32 47H48L50 60Q66 63 72 80H8Q14 64 30 60Z" />
      <path fill="#50213d" opacity=".3" d="M32 48H48L49 55L31 60Z" />
      <path fill={coat} d="M5 80Q10 63 29 58L40 70L51 58Q70 63 75 80Z" />
      <path stroke={accent} fill="none" d="M25 60L40 76L55 60" />
      <ellipse cx="40" cy="36" rx="19" ry="20" fill={hair} />
      <circle cx="24" cy="39" r="4" fill={skin} />
      <circle cx="56" cy="39" r="4" fill={skin} />
      <path fill={skin} d="M24 31Q24 15 40 15Q56 15 56 31V39Q55 52 40 56Q25 52 24 39Z" />
      <path
        fill={hair}
        d={
          [
            'M22 38Q11 13 34 12Q53 2 60 31L50 24Q36 32 27 29Z',
            'M22 51Q13 12 40 12Q61 12 57 47L53 31Q44 27 39 19Q36 28 26 32Z',
            'M22 34Q22 6 52 15L57 32Q48 24 44 24Q37 32 22 34',
            'M22 35Q13 19 37 10L54 6L50 12L60 12Q54 30 31 26Z',
            'M22 35Q14 12 43 10Q66 14 57 41L52 29L45 23L45 29L25 27Z',
          ][i]
        }
      />
      <g stroke="#361c29" fill="none" strokeLinecap="round">
        <path
          d="M29 33q3-2 7 0m8 0q4-2 7 0M30 37q3 3 6 0M44 37q3 3 6 0M40 39l-2 4h3M36 47q4 3 8 0"
          strokeWidth="1.35"
        />
        {(i === 0 || i === 4) && (
          <>
            <circle cx="32" cy="38" r="6" />
            <circle cx="48" cy="38" r="6" />
            <path d="M38 37h4" />
          </>
        )}
      </g>
      {i === 0 && <path fill={hair} d="M24 40Q40 62 56 40Q54 58 40 59Q26 58 24 40" />}
      {i === 2 && (
        <g stroke="#ffdf9f" fill="none" strokeWidth="2">
          <circle cx="23" cy="46" r="4" />
          <circle cx="57" cy="46" r="4" />
        </g>
      )}
      <path
        fill="#ffedb8"
        d="M12 12l1.6 5L18 19l-4.4 1.4L12 26l-1.5-5.6L6 19l4.5-2ZM67 39l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z"
      />
    </svg>
  )
}
