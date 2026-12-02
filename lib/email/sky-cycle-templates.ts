import { BRAND } from '@/lib/brand'
import { cycleMeaning, journalHrefFor, phaseLabel } from '@/lib/sky-cycles/copy'
import type { SkyCycleStatus } from '@/lib/sky-cycles/types'
import type { RetentionEmailContent } from './templates'
import { EMAIL_COLORS, emailKicker, emailLink, emailPanel, emailParagraph, emailShell } from './email-layout'

function sentence(value: string): string {
  const v = value.trim()
  const capped = v.charAt(0).toUpperCase() + v.slice(1)
  return /[.!?]$/.test(capped) ? capped : `${capped}.`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Subject from the most important item: personal first, then the nearest. */
export function skyCycleEmailSubject(headsUps: SkyCycleStatus[], lookBacks: SkyCycleStatus[]): string {
  const first = headsUps[0] ?? lookBacks[0]
  const more = headsUps.length + lookBacks.length - 1
  const tail = more > 0 ? `, plus ${more} more` : ''
  if (headsUps[0]) {
    const when = phaseLabel(first)
    return `Heads up: ${first.cycle.title}, ${when.charAt(0).toLowerCase()}${when.slice(1)}${tail}`
  }
  return `${first.cycle.title} has ended. Your look back is ready${tail}`
}

export function skyCycleEmail(input: {
  displayName: string | null
  headsUps: SkyCycleStatus[]
  lookBacks: SkyCycleStatus[]
  appUrl: string
  unsubscribeUrl: string
}): RetentionEmailContent {
  const { appUrl } = input
  const greeting = input.displayName ? `${input.displayName},` : 'Hello,'
  type Block = { kicker: string; heading: string; lines: string[]; links: Array<{ label: string; href: string }> }
  const blocks: Block[] = []

  for (const s of input.headsUps) {
    blocks.push({
      kicker: `${phaseLabel(s)}${s.cycle.scope === 'personal' ? ' · your chart' : ''}`,
      heading: s.cycle.title,
      lines: [sentence(s.cycle.subtitle), cycleMeaning(s.cycle)],
      links: [
        { label: 'See it on Today', href: `${appUrl}/today` },
        { label: 'Write about it', href: `${appUrl}${journalHrefFor(s)}` },
      ],
    })
  }
  for (const s of input.lookBacks) {
    blocks.push({
      kicker: `Look back${s.cycle.scope === 'personal' ? ' · your chart' : ''}`,
      heading: `${s.cycle.title} has ended`,
      lines: [
        sentence(s.cycle.subtitle),
        'Your look back is ready: the sky, your plans, and what you wrote while it was happening.',
      ],
      links: [{ label: 'Read the look back', href: `${appUrl}/reviews` }],
    })
  }

  const intro =
    input.headsUps.length > 0
      ? `A note from the sky, so you can move with it rather than be surprised by it.`
      : `A cycle just closed. A good moment to look back.`
  const outro = `No preparation is required. Rest counts too. You can turn these notes off any time from ${BRAND.product}.`

  const text = [
    greeting,
    intro,
    ...blocks.map((b) => [`${b.kicker.toUpperCase()}: ${b.heading}`, ...b.lines, ...b.links.map((l) => `${l.label}: ${l.href}`)].join('\n')),
    outro,
  ].join('\n\n') + `\n\n—\nTurn off sky cycle emails: ${input.unsubscribeUrl}`

  const blockHtml = blocks
    .map((b) =>
      emailPanel(
        emailKicker(b.kicker) +
          `<p style="margin:0 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;line-height:1.3;color:${EMAIL_COLORS.ink};">${escapeHtml(b.heading)}</p>` +
          b.lines.map((l) => emailParagraph(escapeHtml(l), { dim: true, size: 15 })).join('') +
          `<p style="margin:4px 0 0;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;font-size:14px;">${b.links.map((l) => emailLink(l.label, l.href)).join(' &nbsp;·&nbsp; ')}</p>`,
      ),
    )
    .join('\n')

  const first = blocks[0]
  const html = emailShell({
    brand: BRAND.product,
    preheader: first ? `${first.heading}. ${intro}` : intro,
    title: input.headsUps.length > 0 ? 'Coming up in the sky' : 'A cycle has closed',
    bodyHtml:
      emailParagraph(escapeHtml(greeting)) +
      emailParagraph(escapeHtml(intro)) +
      blockHtml +
      emailParagraph(escapeHtml(outro), { dim: true, size: 15 }),
    footerHtml: emailLink('Turn off sky cycle emails', input.unsubscribeUrl),
  })

  return { subject: skyCycleEmailSubject(input.headsUps, input.lookBacks), text, html }
}
