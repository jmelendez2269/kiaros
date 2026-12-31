/** Page a Supabase read with .range(), matching lib/context/load.ts. */

export const PAGE_SIZE = 1000
/** Hard stop so a runaway table cannot unbounded-load a lifetime view. */
export const PAGE_CAP = 20_000

export async function loadPaged<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message?: string } | null }>,
): Promise<{ rows: T[]; error: boolean; truncated: boolean }> {
  const rows: T[] = []
  for (;;) {
    const { data, error } = await fetchPage(rows.length, rows.length + PAGE_SIZE - 1)
    if (error) return { rows, error: true, truncated: false }
    const page = data ?? []
    rows.push(...page)
    if (page.length < PAGE_SIZE) return { rows, error: false, truncated: false }
    if (rows.length >= PAGE_CAP) return { rows, error: false, truncated: true }
  }
}
