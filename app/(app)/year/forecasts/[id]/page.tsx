import { redirect } from 'next/navigation'

export default async function OldForecastPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ t?: string }> }) {
  const [{ id }, { t }] = await Promise.all([params, searchParams])
  redirect(`/forecasts/${encodeURIComponent(id)}` + (typeof t === 'string' ? `?t=${encodeURIComponent(t)}` : ''))
}
