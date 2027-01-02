/** What a member may attach to a forecast, and how the bytes are recognised. Pure. */

export const FORECAST_FILE_BUCKET = 'forecast-files'
export const FORECAST_FILE_MAX_BYTES = 8_000_000
export const FORECAST_FILE_MAX_COUNT = 5
export const FORECAST_SOURCE_MAX_CHARS = 120_000

export type ForecastFileExtract = 'pdf' | 'text' | null

export interface ForecastFileKind {
  mime: string
  ext: string
  extract: ForecastFileExtract
}

const TEXT_EXT = new Set(['txt', 'md', 'srt', 'vtt'])

function extension(name: string): string {
  const base = name.split(/[/\\]/).pop() ?? ''
  const dot = base.lastIndexOf('.')
  return dot >= 0 ? base.slice(dot + 1).toLowerCase() : ''
}

function startsWith(bytes: Uint8Array, ascii: string): boolean {
  if (bytes.length < ascii.length) return false
  for (let i = 0; i < ascii.length; i++) if (bytes[i] !== ascii.charCodeAt(i)) return false
  return true
}

function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
}

function isWebp(bytes: Uint8Array): boolean {
  return bytes.length >= 12 && startsWith(bytes, 'RIFF') && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
}

function isDocx(bytes: Uint8Array, ext: string): boolean {
  return ext === 'docx' && bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
}

function looksLikeText(bytes: Uint8Array): boolean {
  const sample = bytes.subarray(0, Math.min(bytes.length, 8000))
  return sample.length > 0 && !sample.includes(0)
}

/** A safe display name: no path, no empty name, at most 180 characters. */
export function forecastFileName(name: string): string {
  const base = (name.split(/[/\\]/).pop() ?? '').replace(/[\u0000-\u001f]/g, '').trim()
  return (base || 'forecast-file').slice(0, 180)
}

/** The kind we will store, or null when the file is not one we keep. */
export function forecastFileKind(name: string, bytes: Uint8Array): ForecastFileKind | null {
  const ext = extension(name)
  if (startsWith(bytes, '%PDF-')) return { mime: 'application/pdf', ext: 'pdf', extract: 'pdf' }
  if (isPng(bytes)) return { mime: 'image/png', ext: 'png', extract: null }
  if (isJpeg(bytes)) return { mime: 'image/jpeg', ext: 'jpg', extract: null }
  if (isWebp(bytes)) return { mime: 'image/webp', ext: 'webp', extract: null }
  if (isDocx(bytes, ext)) {
    return { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', ext: 'docx', extract: null }
  }
  if (TEXT_EXT.has(ext) && looksLikeText(bytes)) {
    const mime = ext === 'vtt' ? 'text/vtt' : ext === 'srt' ? 'application/x-subrip' : ext === 'md' ? 'text/markdown' : 'text/plain'
    return { mime, ext, extract: 'text' }
  }
  return null
}
