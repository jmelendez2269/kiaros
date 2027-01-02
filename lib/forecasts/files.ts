import 'server-only'

import { createAdminSupabase } from '@/lib/supabase/admin'
import {
  FORECAST_FILE_BUCKET,
  FORECAST_FILE_MAX_BYTES,
  FORECAST_FILE_MAX_COUNT,
  forecastFileKind,
  forecastFileName,
} from './file-kind'

type ServiceResult<T> = { success: true; data: T } | { success: false; error: string; status: number }

const ok = <T>(data: T): ServiceResult<T> => ({ success: true, data })
const fail = <T>(error: string, status = 400): ServiceResult<T> => ({ success: false, error, status })

export interface ForecastFile {
  id: string
  file_name: string
  mime_type: string
  byte_size: number
  created_at: string
}

const FILE_COLUMNS = 'id, file_name, mime_type, byte_size, created_at'

function dbFail<T>(where: string, error: { code?: string; message: string }): ServiceResult<T> {
  console.error(`[forecasts] ${where} failed`, { code: error.code, message: error.message })
  if (['42P01', 'PGRST205', '42703', 'PGRST204'].includes(error.code ?? '')) {
    return fail('Forecast files are not set up yet. Please try again later.', 503)
  }
  return fail('Something went wrong with that file. Please try again.', 500)
}

async function ownedForecast(profileId: string, forecastId: string): Promise<boolean> {
  const { data, error } = await createAdminSupabase()
    .from('followed_forecasts')
    .select('id')
    .eq('user_id', profileId)
    .eq('id', forecastId)
    .maybeSingle()
  if (error) {
    dbFail('find forecast for file', error)
    return false
  }
  return !!data
}

export async function listForecastFiles(profileId: string, forecastId: string): Promise<ServiceResult<ForecastFile[]>> {
  if (!(await ownedForecast(profileId, forecastId))) return fail('Forecast not found.', 404)
  const { data, error } = await createAdminSupabase()
    .from('forecast_files')
    .select(FILE_COLUMNS)
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
    .order('created_at', { ascending: true })
  if (error) return dbFail('list files', error)
  return ok((data ?? []) as ForecastFile[])
}

export async function saveForecastFile(
  profileId: string,
  forecastId: string,
  file: File,
): Promise<ServiceResult<ForecastFile>> {
  if (!(await ownedForecast(profileId, forecastId))) return fail('Forecast not found.', 404)
  if (file.size <= 0 || file.size > FORECAST_FILE_MAX_BYTES) return fail('Choose a file smaller than 8 MB.')

  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = forecastFileKind(file.name, bytes)
  if (!kind) return fail('Choose a PDF, Word file, image, or a TXT, Markdown, SRT or VTT file.')

  const admin = createAdminSupabase()
  const existing = await admin
    .from('forecast_files')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
  if (existing.error) return dbFail('count files', existing.error)
  if ((existing.count ?? 0) >= FORECAST_FILE_MAX_COUNT) return fail('This forecast already has five files.')

  const id = crypto.randomUUID()
  const storagePath = `${profileId}/${forecastId}/${id}.${kind.ext}`
  const uploaded = await admin.storage.from(FORECAST_FILE_BUCKET).upload(storagePath, bytes, {
    contentType: kind.mime,
    upsert: false,
  })
  if (uploaded.error) {
    console.error('[forecasts] file upload failed', { message: uploaded.error.message })
    return fail('That file could not be saved. Please try again.', 500)
  }

  const { data, error } = await admin
    .from('forecast_files')
    .insert({
      id,
      user_id: profileId,
      forecast_id: forecastId,
      file_name: forecastFileName(file.name),
      mime_type: kind.mime,
      byte_size: file.size,
      storage_path: storagePath,
    })
    .select(FILE_COLUMNS)
    .single()
  if (error) {
    await admin.storage.from(FORECAST_FILE_BUCKET).remove([storagePath])
    return dbFail('save file', error)
  }
  return ok(data as ForecastFile)
}

export async function readForecastFile(
  profileId: string,
  forecastId: string,
  fileId: string,
): Promise<ServiceResult<{ file: ForecastFile; bytes: Blob }>> {
  const { data, error } = await createAdminSupabase()
    .from('forecast_files')
    .select(`${FILE_COLUMNS}, storage_path`)
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
    .eq('id', fileId)
    .maybeSingle()
  if (error) return dbFail('read file', error)
  if (!data) return fail('File not found.', 404)
  const downloaded = await createAdminSupabase().storage.from(FORECAST_FILE_BUCKET).download(data.storage_path as string)
  if (downloaded.error || !downloaded.data) {
    console.error('[forecasts] file download failed', { message: downloaded.error?.message })
    return fail('That file could not be opened. Please try again.', 500)
  }
  return ok({
    file: {
      id: data.id as string,
      file_name: data.file_name as string,
      mime_type: data.mime_type as string,
      byte_size: data.byte_size as number,
      created_at: data.created_at as string,
    },
    bytes: downloaded.data,
  })
}

export async function deleteForecastFile(
  profileId: string,
  forecastId: string,
  fileId: string,
): Promise<ServiceResult<null>> {
  const admin = createAdminSupabase()
  const { data, error } = await admin
    .from('forecast_files')
    .select('storage_path')
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
    .eq('id', fileId)
    .maybeSingle()
  if (error) return dbFail('find file', error)
  if (!data) return fail('File not found.', 404)
  const removed = await admin.from('forecast_files').delete().eq('user_id', profileId).eq('id', fileId)
  if (removed.error) return dbFail('delete file', removed.error)
  await admin.storage.from(FORECAST_FILE_BUCKET).remove([data.storage_path as string])
  return ok(null)
}

/** Removes stored files for one forecast. The rows cascade when the forecast is deleted. */
export async function removeForecastFiles(profileId: string, forecastId: string): Promise<void> {
  const admin = createAdminSupabase()
  const { data, error } = await admin
    .from('forecast_files')
    .select('storage_path')
    .eq('user_id', profileId)
    .eq('forecast_id', forecastId)
  if (error) {
    console.error('[forecasts] could not list files to remove', { message: error.message })
    return
  }
  const paths = (data ?? []).map((row) => row.storage_path as string)
  if (!paths.length) return
  const removed = await admin.storage.from(FORECAST_FILE_BUCKET).remove(paths)
  if (removed.error) console.error('[forecasts] could not remove files', { message: removed.error.message })
}

/** Storage cleanup for a deleted account. Rows cascade from the profile. */
export async function removeMemberForecastFiles(profileId: string): Promise<void> {
  const admin = createAdminSupabase()
  const { data, error } = await admin.from('forecast_files').select('storage_path').eq('user_id', profileId)
  if (error) {
    console.error('[forecasts] could not list a deleted member\'s files', { message: error.message })
    return
  }
  const paths = (data ?? []).map((row) => row.storage_path as string)
  if (!paths.length) return
  const removed = await admin.storage.from(FORECAST_FILE_BUCKET).remove(paths)
  if (removed.error) console.error('[forecasts] could not remove a deleted member\'s files', { message: removed.error.message })
}
