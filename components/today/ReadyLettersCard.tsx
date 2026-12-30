import Link from 'next/link'
import { FEATURE_TONE, Frame, K, Kicker } from '@/components/almanac'
import { countReadyLetters } from '@/lib/letters/service'

/** Shown on Today while a sealed letter waits to be opened. */
export async function ReadyLettersCard({ today }: { today: string }) {
  const count = await countReadyLetters(today).catch(() => 0)
  if (!count) return null
  return (
    <Frame tone="umber" padding={22} feature="journal">
      <Kicker color={FEATURE_TONE.journal} opacity={1}>From an earlier you</Kicker>
      <p style={{ margin: '10px 0 0', fontFamily: K.fSerif, fontSize: 18, lineHeight: 1.5, color: K.ink }}>
        {count === 1 ? 'The sky you sealed a letter for has arrived.' : `${count} letters you sealed are ready to open.`}
      </p>
      <Link href="/journal/letters" style={{ display: 'inline-block', marginTop: 10, fontSize: 14, color: K.ink, textDecoration: 'underline', textUnderlineOffset: 4 }}>
        {count === 1 ? 'Go to your letter' : 'Go to your letters'}
      </Link>
    </Frame>
  )
}
