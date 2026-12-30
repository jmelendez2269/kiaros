import { redirect } from 'next/navigation'

/** The forecast timeline now lives at /forecasts. */
export default async function OldForecastsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(await searchParams)) if (typeof v === 'string') query.set(k, v)
  redirect('/forecasts' + (query.size ? '?' + query : ''))
}
