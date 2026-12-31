import type { ReactNode } from 'react'

export const metadata = { robots: { index: false, follow: false } }

/** Invite and early join sit outside the app shell, so someone without setup can still see the invite. */
export default function SharedYearPublicLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-screen bg-stone-950 bg-shell-glow text-bone">{children}</div>
}
