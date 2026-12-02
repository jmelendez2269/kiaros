/**
 * The look every Kairos email shares: the app's night sky, a moon mark, serif
 * type and one clear button. Email clients ignore most CSS, so everything is
 * inline on tables, with bgcolor kept for the clients that drop styles. No
 * images, so nothing is blocked or tracked. Pure, so templates stay testable.
 */

export const EMAIL_COLORS = {
  night: '#0a0c14',
  card: '#12141f',
  line: '#272a3d',
  ink: '#e3e2ed',
  inkDim: '#a4a3b1',
  inkSoft: '#73728a',
  violet: '#a98aef',
  violetHi: '#c9b6f6',
} as const

const C = EMAIL_COLORS
const SERIF = "Georgia,'Times New Roman',serif"
const SANS = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** A paragraph of body copy. `html` is trusted markup; escape text before passing it. */
export function emailParagraph(html: string, opts: { dim?: boolean; size?: number } = {}): string {
  return `<p style="margin:0 0 18px;font-family:${SERIF};font-size:${opts.size ?? 17}px;line-height:1.6;color:${opts.dim ? C.inkDim : C.ink};">${html}</p>`
}

/** A small label in caps, above a heading. */
export function emailKicker(text: string): string {
  return `<p style="margin:0 0 6px;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:0.16em;text-transform:uppercase;color:${C.violet};">${escapeEmailHtml(text)}</p>`
}

/** The one button an email leads with. A table, so Outlook draws it too. */
export function emailButton(label: string, href: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 24px;"><tr>
    <td bgcolor="${C.violet}" style="border-radius:999px;background:${C.violet};box-shadow:0 8px 24px rgba(169,138,239,0.35);">
      <a href="${escapeEmailHtml(href)}" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:15px;font-weight:600;color:${C.night};text-decoration:none;border-radius:999px;">${escapeEmailHtml(label)}</a>
    </td></tr></table>`
}

/** A quieter text link. */
export function emailLink(label: string, href: string): string {
  return `<a href="${escapeEmailHtml(href)}" style="color:${C.violetHi};text-decoration:underline;text-underline-offset:3px;">${escapeEmailHtml(label)}</a>`
}

/** A bordered block inside the card, for one cycle, one code, one note. */
export function emailPanel(innerHtml: string): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;"><tr>
    <td style="padding:18px 20px;border:1px solid ${C.line};border-left:2px solid ${C.violet};border-radius:14px;background:${C.night};">${innerHtml}</td>
  </tr></table>`
}

/**
 * The whole email: night background, a moon mark and the wordmark, a card with
 * an optional kicker and title, the body, and a small footer.
 */
export function emailShell(opts: {
  /** The grey line clients show beside the subject. */
  preheader: string
  kicker?: string
  title?: string
  bodyHtml: string
  /** Trusted footer markup, e.g. the unsubscribe link. */
  footerHtml?: string
  brand: string
}): string {
  const title = opts.title
    ? `<h1 style="margin:0 0 20px;font-family:${SERIF};font-size:28px;line-height:1.25;font-weight:400;color:${C.ink};">${escapeEmailHtml(opts.title)}</h1>`
    : ''
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="dark">
    <meta name="supported-color-schemes" content="dark">
    <title>${escapeEmailHtml(opts.brand)}</title>
  </head>
  <body bgcolor="${C.night}" style="margin:0;padding:0;background:${C.night};">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeEmailHtml(opts.preheader)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.night}" style="background:${C.night};background-image:radial-gradient(60% 40% at 50% 0%,#241d3d 0%,${C.night} 70%);">
      <tr><td align="center" style="padding:40px 16px 48px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
          <tr><td align="center" style="padding:0 0 22px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td align="center" valign="middle" width="44" height="44" style="width:44px;height:44px;border-radius:999px;border:1px solid #5d4b8f;background:#1c1830;font-family:${SERIF};font-size:20px;line-height:44px;color:${C.violetHi};">&#9790;</td>
            </tr></table>
            <p style="margin:10px 0 0;font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:0.28em;text-transform:uppercase;color:${C.inkDim};">${escapeEmailHtml(opts.brand)}</p>
          </td></tr>
          <tr><td bgcolor="${C.card}" style="padding:34px 32px 18px;background:${C.card};border:1px solid ${C.line};border-radius:20px;">
            ${opts.kicker ? emailKicker(opts.kicker) : ''}
            ${title}
            ${opts.bodyHtml}
          </td></tr>
          <tr><td align="center" style="padding:22px 12px 0;font-family:${SANS};font-size:12px;line-height:1.6;color:${C.inkSoft};">
            ${opts.footerHtml ?? ''}
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`
}
