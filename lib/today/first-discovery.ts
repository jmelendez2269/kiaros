import { patternsPageHref, reflectionsHubHref, iaJournalFlagEnabled } from '../journal/ia-journal-routes'

type Milestones = { hasEntry: boolean; included: number; oracle: boolean; map: boolean; following: boolean }

export function nextDiscovery(
  facts: Milestones,
  days: number,
  recurring: boolean,
  seen: string[],
) {
  const ia = iaJournalFlagEnabled(process.env.NEXT_PUBLIC_IA_JOURNAL)
  const { hasEntry, included, oracle, map, following } = facts
  const ideas = [
    { id: 'week', ready: days >= 7 && hasEntry, label: 'Look back on your week', text: 'Which moment would you like to carry forward?', href: reflectionsHubHref(ia, 'week') },
    { id: 'journal', ready: hasEntry, label: 'Revisit your journal', text: 'Each entry keeps a snapshot of the sky. You choose what appears in Insights.', href: '/journal' },
    { id: 'insights', ready: included >= 3, label: 'Open Insights', text: 'See your memories alongside the skies you wrote under.', href: '/insights' },
    { id: 'patterns', ready: oracle && recurring, label: 'Explore Patterns', text: 'A sky pattern appears in several entries. Read them side by side.', href: patternsPageHref(ia) },
    { id: 'map', ready: oracle && map, label: 'See your Mind Map', text: 'Explore themes in moments you saved from conversations.', href: '/insights/mind-map' },
    { id: 'research', ready: oracle && recurring && seen.includes('patterns'), label: 'Try Self-discovery', text: 'Choose a question and see what you notice over time.', href: '/insights/research' },
    { id: 'forecasts', ready: oracle && following, label: 'Explore Forecasts', text: 'Save a prediction from someone you follow and revisit it later.', href: '/forecasts' },
  ]
  return ideas.find(idea => idea.ready && !seen.includes(idea.id))
}
