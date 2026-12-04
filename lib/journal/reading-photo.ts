import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { READING_PHOTO_MAX_BYTES, sniffPhotoType, type ReadingPhotoType } from '@/lib/journal/reading-import'

export const JOURNAL_PHOTO_BUCKET = 'journal-photos'

export type ReadingPhoto = { data: Uint8Array; mediaType: ReadingPhotoType; size: number }

export type ReadPhotoResult =
  | { success: true; data: ReadingPhoto | null }
  | { success: false; error: string }

/** The optional `photo` field of a reading form. */
export async function readPhotoField(value: FormDataEntryValue | null): Promise<ReadPhotoResult> {
  if (value === null || value === '') return { success: true, data: null }
  if (!(value instanceof File)) return { success: false, error: 'The photo did not come through. Please add it again.' }
  if (value.size === 0) return { success: true, data: null }
  if (value.size > READING_PHOTO_MAX_BYTES) {
    return { success: false, error: 'That photo is too large. Please use one under 4 MB.' }
  }
  const data = new Uint8Array(await value.arrayBuffer())
  const mediaType = sniffPhotoType(data)
  if (!mediaType) {
    return { success: false, error: 'That photo format could not be read. A JPEG, PNG or screenshot works.' }
  }
  return { success: true, data: { data, mediaType, size: data.byteLength } }
}

export function photoExtension(type: ReadingPhotoType): string {
  return type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg'
}

/**
 * Removes every photo a member brought in (<clerk user id>/<entry id>/<file>).
 * For the Clerk user.deleted webhook, with the service-role client. Errors are
 * logged and never stop the account deletion.
 */
export async function removeMemberJournalPhotos(
  admin: SupabaseClient,
  clerkUserId: string,
): Promise<void> {
  const bucket = admin.storage.from(JOURNAL_PHOTO_BUCKET)
  const { data: folders, error } = await bucket.list(clerkUserId, { limit: 1000 })
  if (error) {
    console.error('[journal-photos] could not list a deleted member\'s photos:', error.message)
    return
  }
  for (const folder of folders ?? []) {
    const prefix = `${clerkUserId}/${folder.name}`
    const { data: files } = await bucket.list(prefix, { limit: 1000 })
    const paths = (files ?? []).map((file) => `${prefix}/${file.name}`)
    if (paths.length === 0) continue
    const { error: removeError } = await bucket.remove(paths)
    if (removeError) console.error('[journal-photos] could not remove photos:', removeError.message)
  }
}
