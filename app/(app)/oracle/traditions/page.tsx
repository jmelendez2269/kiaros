import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TraditionsCompare } from '@/components/oracle/TraditionsCompare'
import { requireStelloquyActionAccess } from '@/lib/stelloquy-actions/access'
import { stelloquyActionsEnabled } from '@/lib/stelloquy-actions/flag'
import { ACTION_COPY } from '@/lib/stelloquy-actions/copy'
import { BRAND } from '@/lib/brand'

export const metadata = { title: 'Two traditions' }

export default async function TraditionsPage() {
  if (!stelloquyActionsEnabled()) notFound()
  const access = await requireStelloquyActionAccess()

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="shell-kicker mb-3 text-leather-200">{BRAND.oracle}</p>
        <h1 className="shell-section-title">{ACTION_COPY.traditionsTitle}</h1>
        <p className="mt-2 text-sm text-bone-muted">
          <Link href="/oracle" className="underline">Back to {BRAND.oracle}</Link>
        </p>
      </div>
      {!access.ok ? (
        <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100">{access.error}</p>
      ) : (
        <TraditionsCompare />
      )}
    </div>
  )
}
