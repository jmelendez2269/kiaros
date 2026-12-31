import 'server-only'
import { Resend } from 'resend'

const NOTIFY_EMAIL = 'support@kairosplanner.xyz'

/** Same inbox the feedback form uses. Skips quietly when mail is not configured. */
export async function notifyPracticeAdmin(subject: string, lines: string[]): Promise<void> {
  if (!process.env.RESEND_API_KEY) return
  try {
    const resend = new Resend(process.env.RESEND_API_KEY)
    await resend.emails.send({
      from: 'Kairos Practice <noreply@kairosplanner.xyz>',
      to: NOTIFY_EMAIL,
      subject,
      text: lines.join('\n'),
    })
  } catch (err) {
    console.error('[practice] admin notice failed', err)
  }
}
