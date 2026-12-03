'use client'

import Link from 'next/link'

/** Above a print document on screen: back, and print (or save as PDF). Never printed. */
export function PrintToolbar({ backHref, backLabel }: { backHref: string; backLabel: string }) {
  return (
    <div data-print-hide className="mx-auto mb-6 flex max-w-[210mm] flex-wrap items-center justify-between gap-3">
      <Link href={backHref} className="text-sm font-semibold text-bone-muted hover:text-bone">← {backLabel}</Link>
      <div className="flex items-center gap-3">
        <span className="hidden text-xs text-bone-muted sm:inline">Choose “Save as PDF” in the print window to keep a copy.</span>
        <PrintButton />
      </div>
    </div>
  )
}

/**
 * Opens the browser's print window, where "Save as PDF" keeps a copy. With
 * `onlyRoot`, only the element marked data-print-root reaches the paper.
 */
export function PrintButton({ label = 'Print or save as PDF', className, onlyRoot = false }: { label?: string; className?: string; onlyRoot?: boolean }) {
  function print() {
    const root = document.documentElement
    if (onlyRoot) {
      root.classList.add('print-only-root')
      window.addEventListener('afterprint', () => root.classList.remove('print-only-root'), { once: true })
    }
    window.print()
  }
  return (
    <button
      type="button"
      onClick={print}
      className={className ?? 'inline-flex items-center gap-2 rounded-full border border-leather-400/55 bg-leather-500/25 px-5 py-2.5 text-sm font-semibold text-bone hover:bg-leather-500/35'}
    >
      {label}
    </button>
  )
}
