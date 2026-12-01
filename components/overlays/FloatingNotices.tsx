'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

const STACK_ID = 'kiaros-floating-notices'

/**
 * The corner where small, dismissible notices float (bottom left, above the
 * feedback button and clear of the Stelloquy dock), so they sit over the
 * page instead of pushing its content down. Mounted once in the app layout;
 * notices reach it through <FloatingNotice>.
 */
export function FloatingNoticeStack() {
  return (
    <div
      id={STACK_ID}
      aria-label="Notices"
      className="kiaros-floating-notices pointer-events-none fixed left-4 z-[45] flex flex-col gap-2 sm:left-5"
    />
  )
}

/** Renders its children as a floating card in the notice stack. */
export function FloatingNotice({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setTarget(document.getElementById(STACK_ID))
  }, [])

  if (!target) return null
  return createPortal(<div className="kiaros-floating-notice pointer-events-auto">{children}</div>, target)
}
