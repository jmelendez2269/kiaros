const ISO = /^(\d{4})-(\d{2})-(\d{2})$/

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !ISO.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function toIsoDate(value: string | number | Date | null | undefined): string | null {
  if (value == null || value === '') return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000
    const dt = new Date(ms)
    if (Number.isNaN(dt.getTime())) return null
    return dt.toISOString().slice(0, 10)
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return value.toISOString().slice(0, 10)
  }
  const raw = String(value).trim()
  if (isIsoDate(raw.slice(0, 10))) return raw.slice(0, 10)
  const dmy = raw.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/)
  if (dmy) {
    const iso = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
    return isIsoDate(iso) ? iso : null
  }
  const parsed = new Date(raw)
  if (!Number.isNaN(parsed.getTime()) && /\d{4}/.test(raw)) return parsed.toISOString().slice(0, 10)
  return null
}

export function clip(text: string, max: number): string {
  const trimmed = text.replace(/\u0000/g, '').trim()
  return trimmed.length <= max ? trimmed : trimmed.slice(0, max)
}
