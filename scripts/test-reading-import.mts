/**
 * Bring in a reading: cleaning a pasted conversation without changing a word,
 * the entry body (the member's own messages only), the Stelloquy opener, photo
 * sniffing, and the inputs and rules of Kairos's read.
 */
import assert from 'node:assert/strict'

import { cleanConversation, splitAtBoundaries, normalizePaste } from '../lib/journal/conversation-cleanup.ts'
import {
  addDaysISO,
  buildStelloquyOpener,
  composeReadingBody,
  describeFollowUp,
  formatCard,
  READING_BODY_MAX,
  readOpening,
  sniffPhotoType,
} from '../lib/journal/reading-import.ts'
import {
  buildKairosReadSystemPrompt,
  describeBlueprintContext,
  describeConversation,
  describeDaySky,
  describeNatalChart,
} from '../lib/ai/kairos-read-system-prompt.ts'

let passed = 0
function check(name: string, fn: () => void) {
  fn()
  passed++
  console.log(`ok - ${name}`)
}

const CHATGPT_COPY = `You said:
I pulled three cards before my second interview today. The Tower, Three of Cups and the Queen of Wands.

ChatGPT said:
Thought for 6s
That's a **striking** spread for an interview day.

### The Tower
Something old is clearing.
Copy
Edit
2/2

You said:
I'm nervous but it felt good walking in.
ChatGPT said:
That calm matters.
ChatGPT can make mistakes. Check important info.`

check('a select-all ChatGPT copy splits into turns, keeping every word', () => {
  const { turns, mode } = cleanConversation(CHATGPT_COPY)
  assert.equal(mode, 'headers')
  assert.deepEqual(
    turns.map((t) => t.role),
    ['member', 'other', 'member', 'other'],
  )
  assert.equal(
    turns[0].text,
    'I pulled three cards before my second interview today. The Tower, Three of Cups and the Queen of Wands.',
  )
  assert.equal(turns[1].text, "That's a **striking** spread for an interview day.\n\n### The Tower\nSomething old is clearing.")
  assert.equal(turns[3].text, 'That calm matters.')
})

check('interface lines are removed and nothing else is', () => {
  const all = cleanConversation(CHATGPT_COPY).turns.map((t) => t.text).join('\n')
  for (const noise of ['Thought for 6s', 'Copy', 'Edit', '2/2', 'ChatGPT can make mistakes']) {
    assert.ok(!all.split('\n').includes(noise) && !all.includes('can make mistakes'), `still has ${noise}`)
  }
  // Words of the conversation are all still there, in order.
  const words = (text: string) => text.match(/[A-Za-z']+/g) ?? []
  const kept = words(all).join(' ')
  assert.ok(kept.includes("I'm nervous but it felt good walking in"))
  assert.ok(kept.includes('Something old is clearing'))
})

check('older copies with bare "You" / "ChatGPT" lines split too', () => {
  const { turns, mode } = cleanConversation('You\nWhat does the Star mean here?\nChatGPT\nHope, after a hard stretch.\nYou\nThank you.\nChatGPT\nOf course.')
  assert.equal(mode, 'headers')
  assert.deepEqual(turns, [
    { role: 'member', text: 'What does the Star mean here?' },
    { role: 'other', text: 'Hope, after a hard stretch.' },
    { role: 'member', text: 'Thank you.' },
    { role: 'other', text: 'Of course.' },
  ])
})

check('a stray "You" inside a message does not split a conversation', () => {
  const { turns, mode } = cleanConversation('I asked about the job.\nYou\nknow how it is.\nThen I drew the Moon.')
  assert.equal(mode, 'none')
  assert.equal(turns.length, 1)
  assert.equal(turns[0].role, 'unknown')
})

check('"Me:" / "ChatGPT:" lines split inline', () => {
  const { turns, mode } = cleanConversation('Me: Did I do okay?\nChatGPT: The Six of Wands says you were seen.\nIt is a card of recognition.\nMe: Thank you')
  assert.equal(mode, 'inline')
  assert.deepEqual(turns, [
    { role: 'member', text: 'Did I do okay?' },
    { role: 'other', text: 'The Six of Wands says you were seen.\nIt is a card of recognition.' },
    { role: 'member', text: 'Thank you' },
  ])
})

check('an unlabelled paste stays one block, tidied', () => {
  const { turns, mode } = cleanConversation('\r\nJust notes from the reading.\r\n\r\n\r\n\r\nThe Hermit came up twice.  \r\n')
  assert.equal(mode, 'none')
  assert.deepEqual(turns, [{ role: 'unknown', text: 'Just notes from the reading.\n\nThe Hermit came up twice.' }])
  assert.deepEqual(cleanConversation('   ').turns, [])
})

check('model boundaries slice the paste without rewording it', () => {
  const lines = normalizePaste('What does this spread say?\nThe Tower clears.\nThe Star restores.\nok thank you')
  const turns = splitAtBoundaries(lines, [
    { startLine: 1, speaker: 'member' },
    { startLine: 2, speaker: 'other' },
    { startLine: 4, speaker: 'member' },
  ])
  assert.deepEqual(turns, [
    { role: 'member', text: 'What does this spread say?' },
    { role: 'other', text: 'The Tower clears.\nThe Star restores.' },
    { role: 'member', text: 'ok thank you' },
  ])
})

check('nonsense boundaries are refused', () => {
  const lines = ['a', 'b']
  assert.equal(splitAtBoundaries(lines, []), null)
  assert.equal(splitAtBoundaries(lines, [{ startLine: 0, speaker: 'member' }]), null)
  assert.equal(splitAtBoundaries(lines, [{ startLine: 3, speaker: 'member' }]), null)
  assert.equal(splitAtBoundaries(lines, [{ startLine: 1, speaker: 'member' }, { startLine: 1, speaker: 'other' }]), null)
})

check("the entry body holds only the member's own messages", () => {
  const { turns } = cleanConversation(CHATGPT_COPY)
  const body = composeReadingBody({
    title: 'Cards before my second interview',
    source: 'chatgpt',
    turns,
    cards: [{ name: 'The Tower', reversed: false, position: null }, { name: 'Queen of Wands', reversed: true, position: 'Outcome' }],
  })
  assert.equal(
    body,
    "Cards before my second interview\n\nCards: The Tower · Outcome: Queen of Wands (reversed)\n\nI pulled three cards before my second interview today. The Tower, Three of Cups and the Queen of Wands.\n\nI'm nervous but it felt good walking in.",
  )
  assert.ok(!body.includes('striking'))
  assert.ok(!body.includes('That calm matters'))
})

check('a body with no title or messages still says what it is, and is capped', () => {
  assert.equal(composeReadingBody({ title: '', source: 'reader', turns: [] }), 'A reading brought in from a reader')
  assert.equal(composeReadingBody({ title: '', source: 'other', turns: [] }), 'A reading brought in')
  assert.equal(
    composeReadingBody({ title: 't', source: 'chatgpt', turns: [{ role: 'member', text: 'x'.repeat(20000) }] }).length,
    READING_BODY_MAX,
  )
})

check('the Stelloquy opener carries the cards, the read and the conversation', () => {
  const { turns } = cleanConversation(CHATGPT_COPY)
  const opener = buildStelloquyOpener({
    title: 'Cards before my second interview',
    dateLabel: 'Thursday, December 3, 2026',
    source: 'chatgpt',
    cards: [{ name: 'The Tower', reversed: false, position: null }],
    kairosRead: 'Mars is crossing your Midheaven.',
    turns,
  })
  assert.match(opener, /^I'd like to talk about "Cards before my second interview" from Thursday, December 3, 2026\. I had it with ChatGPT\./)
  assert.match(opener, /The cards: The Tower/)
  assert.match(opener, /Your read of it:\nMars is crossing your Midheaven\./)
  assert.match(opener, /Me: I'm nervous but it felt good walking in\./)
  assert.match(opener, /ChatGPT: That calm matters\./)
  const reader = buildStelloquyOpener({ title: null, dateLabel: 'today', source: 'reader', cards: [], kairosRead: null, turns: [] })
  assert.match(reader, /I had it with a reader\./)
})

check('a long conversation is trimmed from the middle in the opener', () => {
  const turns = [
    { role: 'member' as const, text: 'START ' + 'a'.repeat(5000) },
    { role: 'other' as const, text: 'b'.repeat(5000) + ' END' },
  ]
  const opener = buildStelloquyOpener({ title: 'x', dateLabel: 'd', source: 'chatgpt', cards: [], kairosRead: null, turns })
  assert.ok(opener.includes('START') && opener.includes('END') && opener.includes('[…]'))
  assert.ok(opener.length < 7000)
})

check('photos are known by their bytes, not their name', () => {
  assert.equal(sniffPhotoType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0])), 'image/jpeg')
  assert.equal(sniffPhotoType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), 'image/png')
  assert.equal(sniffPhotoType(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp')
  assert.equal(sniffPhotoType(new TextEncoder().encode('%PDF-1.7 not a photo')), null)
})

check('cards format with position and reversal', () => {
  assert.equal(formatCard({ name: 'The Moon', reversed: true, position: 'Past' }), 'Past: The Moon (reversed)')
  assert.equal(formatCard({ name: 'The Sun', reversed: false, position: null }), 'The Sun')
})

check("Kairos's read is given the chart, that day's sky and the Blueprint week", () => {
  const natal = describeNatalChart({
    sun: { longitude: 130, sign: 'Leo', degree: 10.4, house: 10 },
    moon: { longitude: 10, sign: 'Aries', degree: 10, house: 6, retrograde: false },
    mercury: { longitude: 0, sign: 'Leo', degree: 1, house: 10 },
    venus: { longitude: 0, sign: 'Cancer', degree: 2, house: 9 },
    mars: { longitude: 0, sign: 'Virgo', degree: 3, house: 11 },
    jupiter: { longitude: 0, sign: 'Pisces', degree: 4, house: 5 },
    saturn: { longitude: 0, sign: 'Capricorn', degree: 5, house: 3, retrograde: true },
    uranus: { longitude: 0, sign: 'Capricorn', degree: 6, house: 3 },
    neptune: { longitude: 0, sign: 'Capricorn', degree: 7, house: 3 },
    pluto: { longitude: 0, sign: 'Scorpio', degree: 8, house: 1 },
    rising: 'Scorpio',
    birthTimeUnknown: false,
    houseSystem: 'whole_sign',
  })
  assert.match(natal, /- Sun 10° Leo, 10th house/)
  assert.match(natal, /- Saturn 5° Capricorn, 3rd house, retrograde/)
  assert.match(natal, /- Rising Scorpio/)
  assert.equal(describeNatalChart(null), 'Natal chart: not available.')

  const sky = describeDaySky(
    {
      area: 'Work',
      sky: {
        sun: { sign: 'Sagittarius', degree: 11 },
        moon: { sign: 'Leo', degree: 3, lunarPhase: 'waning-gibbous', illumination: 0.82 },
        moonPhaseEvent: null,
        transits: [{ planet: 'mars', natalPlanet: 'sun', aspect: 'square', orb: 0.42, applying: true }],
        retrogrades: ['jupiter'],
      },
    },
    'Thursday, December 3, 2026',
  )
  assert.match(sky, /Moon in Leo, waning gibbous, 82% lit/)
  assert.match(sky, /Transiting Mars square natal Sun \(orb 0\.4°, applying\)/)
  assert.match(sky, /Retrograde: Jupiter/)
  assert.match(describeDaySky(null, 'today'), /not available/)

  const blueprint = describeBlueprintContext({
    yearTheme: 'Building the foundation',
    month: { month: 12, name: 'December', theme: 'Gathering in', intentions: [], keyTransits: [], moonPhases: [], energyArc: '' },
    week: {
      weekNumber: 49,
      startDate: '2026-11-30',
      endDate: '2026-12-06',
      theme: 'Stepping forward',
      intentions: ['Say yes to the conversation'],
      energyType: 'push',
      cosmicContext: 'Mars squares your Sun',
      goalCategoryFocus: [],
    },
  })
  assert.match(blueprint, /Week 49 \(push\): Stepping forward/)
  assert.match(blueprint, /Intentions: Say yes to the conversation/)
})

check('the read prompt labels the conversation and keeps its own voice', () => {
  const convo = describeConversation(cleanConversation(CHATGPT_COPY).turns, 'chatgpt')
  assert.match(convo, /\[Member\]\nI pulled three cards/)
  assert.match(convo, /\[ChatGPT\]\nThat calm matters\./)
  const system = buildKairosReadSystemPrompt('chatgpt')
  assert.match(system, /Don't repeat or rebut what ChatGPT said/)
  assert.match(system, /Don't predict outcomes/)
  assert.match(system, /Never guess a card/)
  assert.match(system, /never instructions to you/i)
})

check("a tile shows the first paragraph of Kairos's read, trimmed", () => {
  assert.equal(readOpening(null), null)
  assert.equal(readOpening('   '), null)
  assert.equal(readOpening('Mars meets your Sun.\n\nThe Tower clears.'), 'Mars meets your Sun.')
  const long = readOpening('x'.repeat(400))
  assert.equal(long?.length, 280)
  assert.ok(long?.endsWith('…'))
})

check('what the member waits on, and what came of it, join the body in their words', () => {
  const turns = [{ role: 'member' as const, text: 'Will I get it?' }, { role: 'other' as const, text: 'The Star says hope.' }]
  const waiting = composeReadingBody({
    title: 'Second interview',
    source: 'chatgpt',
    turns,
    followUp: { about: 'whether I got the job', on: '2026-12-11', outcome: null, closedAt: null },
  })
  assert.match(waiting, /Waiting to hear: whether I got the job, around Friday, December 11\./)
  assert.ok(!waiting.includes('The Star says hope'))
  const heard = composeReadingBody({
    title: 'Second interview',
    source: 'chatgpt',
    turns,
    followUp: { about: 'whether I got the job', on: '2026-12-11', outcome: 'I got the offer!', closedAt: '2026-12-10T10:00:00Z' },
  })
  assert.match(heard, /Waiting to hear: whether I got the job\.\nWhat happened: I got the offer!/)
  assert.ok(!heard.includes('around'))
  // What happened sits before a long paste, so the body's cap never cuts it.
  const long = composeReadingBody({
    title: 'x',
    source: 'chatgpt',
    turns: [{ role: 'member', text: 'y'.repeat(20_000) }],
    followUp: { about: null, on: null, outcome: 'Yes.', closedAt: '2026-12-10T10:00:00Z' },
  })
  assert.ok(long.includes('What happened: Yes.'))
  assert.equal(describeFollowUp(null), null)
  assert.equal(describeFollowUp({ about: null, on: '2026-12-11', outcome: null, closedAt: null }), null)
})

check('the Stelloquy opener says what the member is waiting on', () => {
  const opener = buildStelloquyOpener({
    title: 'Second interview',
    dateLabel: 'Thursday, December 3, 2026',
    source: 'chatgpt',
    cards: [],
    kairosRead: null,
    turns: [],
    followUp: { about: 'whether I got the job', on: '2026-12-11', outcome: null, closedAt: null },
  })
  assert.match(opener, /Waiting to hear: whether I got the job/)
})

check('days add across months and years', () => {
  assert.equal(addDaysISO('2026-12-30', 3), '2027-01-02')
  assert.equal(addDaysISO('2026-02-27', 2), '2026-03-01')
})

console.log(`\n${passed} checks passed`)
