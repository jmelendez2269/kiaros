import Link from 'next/link'
import { SkyState, SKY_PRIMARY, SKY_SECONDARY } from '@/components/shared/Sky'

export default function NotFound() {
  return (
    <SkyState
      fullScreen
      kicker="Not found"
      title="This page isn’t in the sky"
      actions={
        <>
          <Link href="/today" className={SKY_PRIMARY}>Back to Today</Link>
          <Link href="/" className={SKY_SECONDARY}>Home</Link>
        </>
      }
    >
      The link may be old, or the page may have moved. Nothing of yours is lost.
    </SkyState>
  )
}
