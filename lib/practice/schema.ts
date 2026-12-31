import { z } from 'zod'
import {
  MAX_BIO,
  MAX_COVERING,
  MAX_GUIDE_BODY,
  MAX_MOMENT_BODY,
  MAX_NAME,
  MAX_NOTE,
  MAX_OPT_NOTE,
  MAX_THEME,
  MAX_THEMES,
  MAX_TITLE,
  MAX_URL,
} from './model'

export const httpUrl = z
  .string()
  .trim()
  .max(MAX_URL)
  .refine((value) => {
    try {
      const url = new URL(value)
      return url.protocol === 'http:' || url.protocol === 'https:'
    } catch {
      return false
    }
  }, 'Use a link that starts with http:// or https://.')

export const optionalHttpUrl = z
  .string()
  .trim()
  .max(MAX_URL)
  .refine((value) => value === '' || httpUrl.safeParse(value).success, 'Use a link that starts with http:// or https://.')
  .transform((value) => (value === '' ? null : value))

export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-21.')

export const profileSchema = z.object({
  displayName: z.string().trim().min(1, 'Add the name you practice under.').max(MAX_NAME),
  bio: z.string().trim().min(1, 'Add a short note about your work.').max(MAX_BIO),
  websiteUrl: httpUrl,
})

export const publicNameSchema = z.object({
  displayName: z.string().trim().min(1, 'Add the name you practice under.').max(MAX_NAME),
})

export const spaceSchema = z.object({
  title: z.string().trim().min(1, 'Give this space a name.').max(MAX_TITLE),
  themes: z.array(z.string().trim().min(1).max(MAX_THEME)).max(MAX_THEMES),
})

export const momentSchema = z.object({
  spaceId: z.string().uuid(),
  occursOn: isoDate,
  title: z.string().trim().min(1, 'Name this moment.').max(MAX_TITLE),
  body: z.string().trim().max(MAX_MOMENT_BODY),
})

export const noteSchema = z.object({
  spaceId: z.string().uuid(),
  momentId: z.string().uuid(),
  body: z.string().trim().min(1, 'Write a note before saving.').max(MAX_NOTE),
})

export const recapSchema = z.object({
  spaceId: z.string().uuid(),
  noteIds: z.array(z.string().uuid()).min(1, 'Choose at least one note to send.').max(40),
  coveringNote: z.string().trim().max(MAX_COVERING),
})

export const guideSchema = z.object({
  title: z.string().trim().min(1, 'Name this guide.').max(MAX_TITLE),
  originalUrl: httpUrl,
  planYear: z.number().int().min(2000).max(2100),
})

export const guideEntrySchema = z.object({
  guideId: z.string().uuid(),
  occursOn: isoDate,
  title: z.string().trim().min(1, 'Name this entry.').max(MAX_TITLE),
  body: z.string().trim().max(MAX_GUIDE_BODY),
})

export const optOutSchema = z.object({
  astrologerName: z.string().trim().min(1, 'Add the name to leave out.').max(MAX_TITLE),
  workUrl: optionalHttpUrl,
  note: z.string().trim().max(MAX_OPT_NOTE),
})

export const uuidSchema = z.string().uuid()
export const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{20,80}$/)
export const codeSchema = z.string().regex(/^[a-z0-9]{8,16}$/)

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Please check the form and try again.'
}
