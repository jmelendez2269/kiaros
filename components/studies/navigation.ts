import { useSearchParams } from 'next/navigation'

// Keep the server-loaded study intact while browsing its local views.
export function navigateResearch(values: Record<string, string>) {
  const url = new URL(window.location.href)
  for (const [key, value] of Object.entries(values)) {
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
  }
  window.history.replaceState(null, '', url)
}
export function useResearchView<T extends string>(options: readonly T[], fallback: T, param = 'view') {
  const requested = useSearchParams().get(param)
  return options.find((t) => slug(t) === requested) ?? fallback
}
export const slug = (text: string) => text.toLowerCase().replaceAll(' ', '-')
export const sections = [
  'Exploring',
  'Discoveries',
  'Calendar',
  'Connections',
  'Advanced',
  'Completed',
] as const
export const studyViews = ['Check in', 'Results', 'Calendar', 'Connections', 'Advanced', 'Answers'] as const
