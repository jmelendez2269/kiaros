'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function ForecastDrawer({
  title,
  close,
  wide = false,
  children,
}: {
  title: string
  wide?: boolean
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
      className={
        (wide ? 'max-w-4xl ' : 'max-w-xl ') +
        'fixed inset-y-0 left-auto right-0 m-0 h-dvh max-h-dvh w-full overflow-y-auto overscroll-contain border-l border-border bg-stone-950 text-bone backdrop:bg-black/60 backdrop:backdrop-blur-sm'
      }
    >
      <div className="min-h-full px-4 pb-12 [overflow-wrap:anywhere] motion-safe:animate-[forecast-in_200ms_ease-out]">
        <div className="sticky top-0 z-10 mb-3 flex items-center justify-between gap-3 border-b border-border bg-stone-950 py-3">
          <h2 className="font-display text-2xl">{title}</h2>
          <button
            type="button"
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-border px-3 text-sm"
            onClick={close}
          >
            <X size={16} />
            Close
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function PanelButton({
  title,
  children,
  className,
  label,
}: {
  title: string
  children: ReactNode
  className?: string
  label?: ReactNode
}) {
  const [show, set] = useState(false)
  return (
    <>
      <button
        type="button"
        className={
          className ?? 'min-h-11 rounded-2xl border border-border px-3 text-sm text-moss-200 hover:bg-white/5'
        }
        onClick={() => set(true)}
        aria-haspopup="dialog"
      >
        {label ?? title}
      </button>
      {show && (
        <ForecastDrawer title={title} close={() => set(false)}>
          {children}
        </ForecastDrawer>
      )}
    </>
  )
}
