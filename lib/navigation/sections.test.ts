/** Run: npx tsx --test lib/navigation/sections.test.ts */
import { it } from 'node:test'
import assert from 'node:assert/strict'
import { sectionForPath, sectionTabs } from './sections'

const all = { hasOracleAccess: true, reviewsTimeline: true }
const at = (url: string, options = all) => {
  const u = new URL(url, 'https://x')
  return sectionTabs(u.pathname, u.searchParams, options)
}

it('groups related pages', () => {
  assert.equal(sectionForPath('/insights/mind-map'), 'patterns')
  assert.equal(sectionForPath('/year', 'review'), 'reviews')
  assert.equal(sectionForPath('/planner'), 'calendar')
  assert.equal(sectionForPath('/insights'), null)
  assert.equal(sectionForPath('/year/forecasts'), null)
})

it('marks exactly one tab on every page', () => {
  for (const url of ['/insights/map', '/planner', '/reviews']) {
    for (const tab of at(url)!.tabs) {
      assert.deepEqual(at(tab.href)!.tabs.filter((t) => t.active).map((t) => t.label), [tab.label])
    }
  }
})

it('leaves out tabs a member cannot open', () => {
  const none = { hasOracleAccess: false, reviewsTimeline: false }
  assert.deepEqual(at('/insights/map', none)!.tabs.map((t) => t.label), ['Patterns', 'Connections'])
  assert.equal(at('/reflections', none)!.tabs[0].label, 'Reflections')
})

it('keeps the date across calendar views', () => {
  assert.equal(at('/planner?date=2027-03-09')!.tabs[2].href, '/year?view=month&month=2027-03')
  assert.equal(at('/year?view=month&month=2027-03')!.tabs[0].href, '/planner?date=2027-03-01')
  assert.equal(at('/year?view=week&date=bad')!.tabs[0].href, '/planner')
})

it('adds optional pages only while their features are on', () => {
  const on = { ...all, lifeTimeline: true, dateFinder: true, sharedYear: true, calendarFeed: true }
  assert.ok(!at('/insights/map')!.tabs.some((t) => t.label === 'Life timeline'))
  assert.ok(!at('/planner')!.tabs.some((t) => t.label === 'Subscribe'))
  for (const url of ['/insights/timeline', '/planner/find-a-time', '/year/shared', '/year/subscribe']) {
    const tabs = at(url, on)!.tabs
    assert.deepEqual(tabs.filter((t) => t.active).map((t) => t.href), [url])
  }
})
