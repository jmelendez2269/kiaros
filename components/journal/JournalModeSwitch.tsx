import Link from 'next/link'

export type JournalMode = 'write' | 'bring-in'

const MODES: { key: JournalMode; href: string; label: string; hint: string }[] = [
  { key: 'write', href: '/journal', label: 'Write', hint: 'An entry in your own words' },
  {
    key: 'bring-in',
    href: '/journal/bring-in',
    label: 'Bring in',
    hint: 'A ChatGPT chat or a reading. Cards optional',
  },
]

/**
 * The two ways into the Journal, side by side: writing here, or bringing in a
 * conversation had somewhere else. Shown on the new-entry desk and the bring-in page.
 */
export function JournalModeSwitch({ active }: { active: JournalMode }) {
  return (
    <nav aria-label="New journal entry" className="grid gap-2 sm:grid-cols-2">
      {MODES.map((mode) => {
        const isActive = mode.key === active
        return (
          <Link
            key={mode.key}
            href={mode.href}
            aria-current={isActive ? 'page' : undefined}
            className={`group rounded-xl border px-4 py-3 transition-colors ${
              isActive
                ? 'border-leather-300/50 bg-leather-300/12'
                : 'border-border/70 bg-stone-950/50 hover:border-leather-300/35 hover:bg-leather-300/[0.06]'
            }`}
          >
            <span className={`block text-sm font-medium ${isActive ? 'text-leather-200' : 'text-bone group-hover:text-leather-200'}`}>
              {mode.label}
            </span>
            <span className="mt-0.5 block text-xs text-bone-muted">{mode.hint}</span>
          </Link>
        )
      })}
    </nav>
  )
}
