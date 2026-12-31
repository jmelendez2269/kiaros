'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { UserButton } from '@clerk/nextjs'
import { Menu, X } from 'lucide-react'
import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'

const NAV_LINKS = [
  { href: '/admin/users', label: 'Users', glyph: '☉' },
  { href: '/admin/sources', label: 'Sources', glyph: '✦' },
  { href: '/admin/imports', label: 'Imports', glyph: '↓' },
  { href: '/admin/commerce', label: 'Commerce', glyph: '◈' },
  { href: '/admin/metrics', label: 'Metrics', glyph: '◐' },
  { href: '/admin/drafts', label: 'Drafts', glyph: '✎' },
  { href: '/admin/published', label: 'Published', glyph: '☽' },
  { href: '/admin/mapping', label: 'Mapping', glyph: '⌖' },
  { href: '/admin/feedback', label: 'Feedback', glyph: '✉' },
  { href: '/admin/model-trial', label: 'Model trial', glyph: '⚖' },
]

function NavLinks({
  onNavigate,
  showArtifactWorkflow,
  showPractice,
}: {
  onNavigate?: () => void
  showArtifactWorkflow: boolean
  showPractice: boolean
}) {
  const pathname = usePathname()
  const base = showPractice
    ? [...NAV_LINKS.slice(0, 9), { href: '/admin/practice', label: 'Practice', glyph: '☉' }, ...NAV_LINKS.slice(9)]
    : NAV_LINKS
  const links = showArtifactWorkflow
    ? [
        ...base.slice(0, 4),
        { href: '/admin/artifacts', label: 'Artifacts', glyph: '❖' },
        ...base.slice(4),
      ]
    : base
  return (
    <ul className="space-y-0.5" role="list">
      {links.map(({ href, label, glyph }) => (
        <li key={href}>
          <Link
            href={href}
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-2.5 rounded-lg border-l-2 px-2.5 py-2 text-sm transition-colors hover:bg-leather-500/10 hover:text-foreground',
              pathname.startsWith(href) ? 'border-leather-400 bg-leather-500/15 text-foreground shadow-[inset_0_0_18px_-8px_hsl(var(--leather-400))]' : 'border-transparent text-muted-foreground'
            )}
          >
            <span className="w-4 text-center text-base leading-none text-leather-300" aria-hidden>
              {glyph}
            </span>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function AdminSidebar({ showArtifactWorkflow = false, showPractice = false }: { showArtifactWorkflow?: boolean; showPractice?: boolean }) {
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    if (!mobileOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [mobileOpen])

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="relative hidden w-60 shrink-0 flex-col border-r border-border bg-card/80 backdrop-blur-sm md:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-border px-5">
          <Link
            href="/admin/sources"
            className="flex items-center gap-2.5 transition-colors hover:text-muted-foreground"
          >
            <span aria-hidden className="ob-quiet grid h-7 w-7 place-items-center rounded-full text-xs text-leather-100">✦</span>
            <span className="font-serif text-lg font-normal">Kairos <span className="text-muted-foreground">· Admin</span></span>
          </Link>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <NavLinks showArtifactWorkflow={showArtifactWorkflow} showPractice={showPractice} />
        </nav>
        <div className="flex h-14 shrink-0 items-center border-t border-border px-4">
          <UserButton />
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-50 flex h-14 items-center justify-between border-b border-border bg-card px-4 md:hidden">
        <Link
          href="/admin/sources"
          className="flex items-center gap-2.5"
        >
          <span aria-hidden className="ob-quiet grid h-7 w-7 place-items-center rounded-full text-xs text-leather-100">✦</span>
            <span className="font-serif text-lg font-normal">Kairos <span className="text-muted-foreground">· Admin</span></span>
        </Link>
        <div className="flex items-center gap-3">
          <UserButton />
          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-md border border-border transition-colors hover:bg-muted"
          >
            {mobileOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 md:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="h-full w-64 border-r border-border bg-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center border-b border-border px-5">
              <span className="font-serif text-lg">Menu</span>
            </div>
            <nav className="overflow-y-auto px-3 py-4">
              <NavLinks
                onNavigate={() => setMobileOpen(false)}
                showArtifactWorkflow={showArtifactWorkflow}
                showPractice={showPractice}
              />
            </nav>
          </div>
        </div>
      )}
    </>
  )
}
