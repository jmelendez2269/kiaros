import type { ReactNode } from 'react'

export const metadata = { robots: { index: false, follow: false } }

/**
 * Print documents: on screen, white paper sheets on a dark desk, so the
 * member sees what will print; on paper, just the sheets. Outside the app
 * shell, so no sidebar or dock ever reaches the page.
 */
export default function PrintLayout({ children }: { children: ReactNode }) {
  return <div className="print-desk min-h-screen bg-stone-950 px-3 py-6 sm:px-6 sm:py-10">{children}</div>
}
