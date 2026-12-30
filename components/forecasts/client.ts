export const ERROR_CLASS = 'rounded-2xl border border-red-500/30 bg-red-950/25 p-4 text-sm text-red-100'
export const INPUT_CLASS =
  'w-full min-w-0 rounded-xl border border-border/80 bg-stone-950/70 px-4 py-3 text-bone placeholder:text-bone-muted/45 focus:outline-none focus:ring-2 focus:ring-leather-400'
export const PRIMARY_BUTTON =
  'rounded-2xl border border-leather-400/50 bg-leather-500/35 px-5 py-3 text-sm font-semibold text-bone disabled:opacity-50'
export const QUIET_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border/70 px-4 text-sm text-bone-muted transition-colors hover:border-leather-400/45 hover:text-bone disabled:opacity-50'

export async function send<T = unknown>(url: string, method: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  try {
    const res = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const json = (await res.json().catch(() => null)) as { success?: boolean; data?: T; error?: string } | null
    if (!res.ok || !json?.success) return { ok: false, error: json?.error ?? 'Something went wrong. Please try again.' }
    return { ok: true, data: json.data as T }
  } catch {
    return { ok: false, error: "We couldn't reach Kairos. Check your connection and try again." }
  }
}

export const landedHref = (year: number, id: string, long: boolean) =>
  `/forecasts?year=${year}&read=${id}${long ? '&long=1' : ''}#timeline`
