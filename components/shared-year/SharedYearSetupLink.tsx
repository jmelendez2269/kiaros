import Link from 'next/link'

export function SharedYearSetupLink({ showSpaces, inviteHref }: { showSpaces: boolean; inviteHref: string | null }) {
  if (!showSpaces && !inviteHref) return null
  return (
    <p className="px-4 pt-4 text-center text-sm text-bone-muted">
      {inviteHref ? (
        <Link href={inviteHref} className="underline underline-offset-4">Return to the shared year invite</Link>
      ) : null}
      {inviteHref && showSpaces ? ' · ' : null}
      {showSpaces ? (
        <Link href="/shared-year" className="underline underline-offset-4">Your shared years</Link>
      ) : null}
    </p>
  )
}
