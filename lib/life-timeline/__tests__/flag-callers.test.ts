import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(__dirname, '../../..')

function read(rel: string): string {
  return readFileSync(resolve(root, rel), 'utf8')
}

describe('life timeline flag callers', () => {
  it('keeps the kill switch on the server for the Self life-arc link', () => {
    const chapter = read('components/self/chapters/LifeArcChapter.tsx')
    assert.equal(chapter.includes('isLifeTimelineEnabled'), false)
    assert.equal(chapter.includes("from '@/lib/life-timeline/flag'"), false)
    assert.match(chapter, /timelineEnabled/)

    const view = read('components/self/SelfView.tsx')
    assert.match(view, /lifeTimelineEnabled/)
    assert.equal(view.includes('isLifeTimelineEnabled'), false)

    const page = read('app/(app)/self/page.tsx')
    assert.match(page, /isLifeTimelineEnabled\(\)/)
    assert.match(page, /lifeTimelineEnabled=\{isLifeTimelineEnabled\(\)\}/)
  })

  it('evaluates the flag on the timeline page, API, and Insights home', () => {
    assert.match(read('app/(app)/insights/timeline/page.tsx'), /isLifeTimelineEnabled\(\)/)
    assert.match(read('app/api/insights/timeline/route.ts'), /isLifeTimelineEnabled\(\)/)
    assert.match(read('app/(app)/insights/page.tsx'), /isLifeTimelineEnabled\(\)/)
  })
})
