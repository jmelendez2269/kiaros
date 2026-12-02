import { BRAND } from '@/lib/brand'
import { emailButton, emailLink, emailParagraph, emailShell, escapeEmailHtml } from './email-layout'

export interface RetentionEmailContent {
  subject: string
  text: string
  html: string
}

/** The note's shell: its paragraphs, one button into the app, and the unsubscribe line. */
function wrapHtml(opts: { preheader: string; title: string; paragraphs: string[]; button: { label: string; href: string }; unsubscribeUrl: string }): string {
  return emailShell({
    brand: BRAND.product,
    preheader: opts.preheader,
    title: opts.title,
    bodyHtml: opts.paragraphs.map((p) => emailParagraph(escapeEmailHtml(p))).join('\n') + emailButton(opts.button.label, opts.button.href),
    footerHtml: `A note from ${escapeEmailHtml(BRAND.product)}. ${emailLink('Unsubscribe from these notes', opts.unsubscribeUrl)}`,
  })
}

export function weekAheadEmail(input: {
  displayName: string | null
  weekTheme: string | null
  transitLine: string
  wordOfYear: string | null
  appUrl: string
  unsubscribeUrl: string
}): RetentionEmailContent {
  const greeting = input.displayName ? `${input.displayName},` : 'Hello,'
  const wordLine = input.wordOfYear
    ? `You named this year "${input.wordOfYear}" — worth carrying into these seven days.`
    : null

  const paragraphs = [
    greeting,
    `A new week is opening.`,
    wordLine,
    `Open ${BRAND.product} to see what is currently available with your account: ${input.appUrl}/today`,
  ].filter((p): p is string => Boolean(p))

  return {
    subject: 'A new week in Kairos',
    text: paragraphs.join('\n\n') + `\n\n—\nUnsubscribe: ${input.unsubscribeUrl}`,
    html: wrapHtml({
      preheader: wordLine ?? 'A new week is opening.',
      title: 'A new week is opening',
      paragraphs: [greeting, wordLine, `Open ${BRAND.product} to see what is currently available with your account.`].filter((p): p is string => Boolean(p)),
      button: { label: 'Open this week', href: `${input.appUrl}/today` },
      unsubscribeUrl: input.unsubscribeUrl,
    }),
  }
}

export function quietSkyEmail(input: {
  displayName: string | null
  transitLine: string
  appUrl: string
  unsubscribeUrl: string
}): RetentionEmailContent {
  const greeting = input.displayName ? `${input.displayName},` : 'Hello,'

  const paragraphs = [
    greeting,
    `It's been a little while.`,
    `No catching up required. Rest counts too. You can review what is currently available with your account here: ${input.appUrl}/today`,
  ]

  return {
    subject: 'The sky, while you were away',
    text: paragraphs.join('\n\n') + `\n\n—\nUnsubscribe: ${input.unsubscribeUrl}`,
    html: wrapHtml({
      preheader: 'No catching up required. Rest counts too.',
      title: 'It’s been a little while',
      paragraphs: [greeting, 'No catching up required. Rest counts too. You can review what is currently available with your account whenever you like.'],
      button: { label: `Open ${BRAND.product}`, href: `${input.appUrl}/today` },
      unsubscribeUrl: input.unsubscribeUrl,
    }),
  }
}
