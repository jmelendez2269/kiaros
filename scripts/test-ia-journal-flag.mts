/**
 * NEXT_PUBLIC_IA_JOURNAL — route helpers and next.config redirect wiring.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  iaJournalFlagEnabled,
  journalTabEntriesHref,
  journalTabLookBackHref,
  journalTabPatternsHref,
  journalTabWriteHref,
  patternsPageHref,
  resolveJournalTabKey,
  resolveLookBackSubView,
  resolvePatternsSubView,
} from '../lib/journal/ia-journal-routes.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(import.meta.url)
const { featureFlagEnabled } = require('../lib/calendar/feature-flag-enabled.cjs')

console.log('=== NEXT_PUBLIC_IA_JOURNAL tests ===\n')

console.log('Flag env parsing (parity with next.config CJS helper)')
for (const sample of [undefined, '', 'false', 'TRUE', ' on ', 'yes', '1']) {
  assert.equal(iaJournalFlagEnabled(sample), featureFlagEnabled(sample))
}
console.log('✓ Flag parsing\n')

console.log('Journal tab hrefs')
assert.equal(journalTabWriteHref(), '/journal')
assert.equal(journalTabEntriesHref(), '/journal/entries')
assert.equal(journalTabPatternsHref(), '/journal/patterns')
assert.equal(journalTabPatternsHref('map'), '/journal/patterns?view=map')
assert.equal(journalTabLookBackHref(), '/journal/look-back')
assert.equal(journalTabLookBackHref('year'), '/journal/look-back?view=year')
assert.equal(resolveJournalTabKey('/journal'), 'write')
assert.equal(resolveJournalTabKey('/journal/entries'), 'entries')
assert.equal(resolveJournalTabKey('/journal/patterns'), 'patterns')
assert.equal(resolveJournalTabKey('/journal/look-back'), 'look-back')
assert.equal(resolvePatternsSubView('map'), 'map')
assert.equal(resolvePatternsSubView(undefined), 'patterns')
assert.equal(resolveLookBackSubView('quarter'), 'quarter')
assert.equal(patternsPageHref(false), '/insights/map')
assert.equal(patternsPageHref(true, 'captures'), '/journal/patterns?view=captures')
console.log('✓ Route helpers\n')

console.log('next.config redirects when flag on (non–insights/map)')
const nextConfigSource = readFileSync(join(root, 'next.config.js'), 'utf8')
assert.ok(nextConfigSource.includes('NEXT_PUBLIC_IA_JOURNAL'))
assert.ok(nextConfigSource.includes('iaJournalOn'))
assert.ok(nextConfigSource.includes("destination: '/journal/look-back'"))
assert.ok(nextConfigSource.includes('permanent: false'))
assert.ok(
  !nextConfigSource.includes("source: '/insights/map'"),
  'insights/map redirects must not live in next.config (tab must not forward)',
)
console.log('✓ next.config IA redirects\n')

console.log('/insights/map → journal routes in middleware (tab stripped)')
const middlewareSource = readFileSync(join(root, 'middleware.ts'), 'utf8')
assert.ok(middlewareSource.includes('NEXT_PUBLIC_IA_JOURNAL'))
assert.ok(middlewareSource.includes('iaJournalInsightsMapRedirect'))
assert.ok(middlewareSource.includes('tab === "journal"'))
assert.ok(middlewareSource.includes('"/journal/entries"'))
assert.ok(middlewareSource.includes('"/journal/patterns?view=map"'))
assert.ok(middlewareSource.includes('"/journal/patterns?view=captures"'))
assert.ok(middlewareSource.includes('"/journal/patterns"'))
assert.ok(middlewareSource.includes('307'))
console.log('✓ Middleware insights/map redirect wiring\n')

console.log('Sidebar: insight-first nav (Patterns and reviews live under Insights)')
const sidebarSource = readFileSync(join(root, 'components/almanac/AlmanacSidebar.tsx'), 'utf8')
assert.ok(sidebarSource.includes("key: 'insights'"), 'Insights must be a top-level nav item')
assert.ok(sidebarSource.includes("href: '/reviews'"), 'Insights must link to Reviews')
assert.ok(sidebarSource.includes("href: '/insights/map'"), 'Patterns must sit under Insights')
// The Insights path list is shared with the page colour wash, in feature-tones.ts.
const featureTonesSource = readFileSync(join(root, 'components/almanac/feature-tones.ts'), 'utf8')
assert.ok(sidebarSource.includes("import { FEATURE_TONE, isInsightsPath } from './feature-tones'"))
assert.ok(
  featureTonesSource.includes("pathname.startsWith('/journal/patterns')") &&
    featureTonesSource.includes("pathname.startsWith('/journal/look-back')"),
  'journal patterns and look back must highlight Insights',
)
assert.ok(
  sidebarSource.includes("return pathname.startsWith('/journal') && !isInsightsPath(pathname)"),
  'other /journal routes highlight Journal',
)
console.log('✓ Sidebar IA journal nav\n')

console.log('Journal layout gated on isIaJournalEnabled')
const journalLayout = readFileSync(join(root, 'app/(app)/journal/layout.tsx'), 'utf8')
assert.ok(journalLayout.includes('isIaJournalEnabled()'))
assert.ok(journalLayout.includes('JournalIaChrome'))
console.log('✓ Layout guard\n')

console.log('All IA journal flag tests passed.')
