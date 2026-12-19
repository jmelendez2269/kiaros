// Local-only, additive 2026 demo. Run with node --import tsx scripts/seed-mara-2026.ts
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { computeNatalChart } from '../lib/ephemeris/astronomia-adapter'
import { computeYearEphemeris } from '../lib/ephemeris/transit-calculator'
import {
  buildJournalTransitContext,
  buildJournalSkyInsert,
  buildJournalAspectInserts,
  humanizeLunarPhase,
  getPatternRefreshTargets,
} from '../lib/journal/intelligence'
import { coverage, type Period } from '../lib/forecasts/model'
import { addDays } from '../lib/reflections/periods'

function sql(input: string) {
  return execFileSync(
    'docker',
    [
      '--context',
      context,
      'exec',
      '-i',
      'supabase_db_Kiaros',
      'psql',
      '-X',
      '-qAt',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true },
  ).trim()
}
const context = execFileSync('docker', ['context', 'show'], { encoding: 'utf8' }).trim()
const endpoint = execFileSync(
  'docker',
  ['context', 'inspect', context, '--format', '{{.Endpoints.docker.Host}}'],
  { encoding: 'utf8' },
).trim()
if (!/^(npipe:|unix:)/.test(endpoint)) throw Error('Local Docker only')
const where =
  "email='mara@example.com' and clerk_user_id='user_3INN9u3PLZTKiNhDFUDEwT94Knh' and plan_year=2026"
const profile = JSON.parse(
  sql(
    'select row_to_json(p) from (select id,birth_date,birth_time,birth_tz,birth_lat,birth_lng,house_system from user_profiles where ' +
      where +
      ') p',
  ),
)
const userId = profile.id
const today = '2026-12-15'
function id(label: string) {
  const h = createHash('sha256')
    .update('mara-world-2026:' + label)
    .digest('hex')
  return [h.slice(0, 8), h.slice(8, 12), '5' + h.slice(13, 16), 'a' + h.slice(17, 20), h.slice(20, 32)].join(
    '-',
  )
}
if (
  sql("select count(*) from journal_entries where user_id='" + userId + "' and id='" + id('entry0') + "'") !==
  '0'
) {
  console.log('Mara already seeded. No changes.')
  process.exit(0)
}
const chart = computeNatalChart(
  {
    date: profile.birth_date,
    time: profile.birth_time,
    timezone: profile.birth_tz,
    lat: profile.birth_lat,
    lng: profile.birth_lng,
    timeUnknown: false,
  },
  profile.house_system ?? 'whole_sign',
)
const year = computeYearEphemeris({ year: 2026, startDate: '2026-01-01', userId, natalChart: chart })
const sky = new Map(year.days.map((d) => [d.date, d]))
type Row = Record<string, unknown>
const tables = new Map<string, Row[]>()
function put(table: string, row: Row) {
  if (!tables.has(table)) tables.set(table, [])
  tables.get(table)!.push({ user_id: userId, ...row })
}
put('ephemeris_cache', { year: 2026, data: year })
const time = (day: string) => day + 'T18:30:00Z'
function link(a: string, b: string, date: string) {
  put('personal_connections', { id: id(a + b), a, b, created_at: time(date) })
}
const topic = (name: string) => 'topic:theme:' + name
// Each month follows Mara's shift from agency work to a community print studio.
const months = [
  [
    'Room for something else',
    'work',
    'boundaries',
    'I circled every meeting that could have been an email. Nine in one week',
    'Nico found my old carving tools under the stairs',
    'The bus crossed the river just as the fog lifted. I drew the cranes on a receipt',
    'I asked Tess how she found her first freelance client',
    'Lunch outside felt more useful than a third coffee',
    'Dad sent a photo of the first linocut I made at school',
    'I turned off work notifications after six',
    'I cleared the south window for a drawing table',
    'The first little block is a crooked fir tree. Keeping it',
  ],
  [
    'A press of my own',
    'creativity',
    'money',
    'I borrowed a tabletop press from June',
    'The red ink stained both cuffs of my favorite shirt',
    'I priced paper by the sheet for the first time',
    'Nico asked whether the dining table would ever come back',
    'A tiny blue heron emerged from the second block',
    'Tess wants six cards for the shop',
    'I quoted a price without adding a discount',
    'The shop paid my first tiny invoice',
    'Six envelopes in a row looked like a beginning',
  ],
  [
    'The shared key',
    'community',
    'creativity',
    'June invited me to the co-op open house',
    'I nearly turned around at the warehouse door',
    'Three people offered to show me the big press',
    'Nico and I walked home comparing studio rents',
    'I took the Saturday cleanup shift',
    'The smell of linseed oil is starting to mean home',
    'I put my name on the waitlist',
    'I picked up my studio key',
    'A spare mug and a pencil now live on my shelf',
  ],
  [
    'Asking for Fridays',
    'work',
    'rest',
    'I wrote a proposal for a four-day week',
    'Tess helped me take every apology out of it',
    'I sent the proposal before my birthday dinner',
    'We ate lemon cake on the porch in our coats',
    'My manager wanted a budget before she could say yes',
    'I calculated what one less day would really cost',
    'I offered a two-month trial',
    'My four-day trial got approved',
    'I blocked off Fridays before anyone could book them',
  ],
  [
    'Two calendars',
    'relationships',
    'boundaries',
    'Nico missed our usual Friday breakfasts',
    'I caught myself treating studio hours like another deadline',
    'We put two calendars side by side on the fridge',
    'I left the first Saturday in June completely empty',
    'A neighbor brought over more mint than we could use',
    'We agreed to keep phones out of the kitchen',
    'I declined a rush order and slept well',
    'We booked a weekend at the coast',
    'I packed a sketchbook and left the laptop behind',
  ],
  [
    'The tide table',
    'rest',
    'creativity',
    'We caught the first bus to the coast',
    'I spent an hour drawing only the gaps between rocks',
    'The tide erased our entire walk back',
    'Nico spotted a seal while I was hunting for a pen',
    'I took a nap at noon without setting an alarm',
    'Back home I carved three versions of the same wave',
    'June suggested printing the waves as a series',
    'I finished the first tide triptych',
    'The blue on the last print is exactly the color of that morning',
  ],
  [
    'What a print costs',
    'money',
    'work',
    'My studio trial ends this month',
    'A spreadsheet told me I forgot to charge for drying time',
    'I compared three local framers over lunch',
    'Tess asked if I would teach beginners',
    'I wrote down the minimum fee I could live with',
    'The agency offered to keep my four-day schedule',
    'I tried saying the new price out loud',
    'I raised my print prices',
    'One customer passed and another ordered two',
  ],
  [
    'Teaching the first class',
    'community',
    'confidence',
    'The library gave me a room for twelve',
    'I cut erasers into practice blocks',
    'My hands shook during the rehearsal',
    'June made me practice explaining the roller without jargon',
    'Nico found cheap aprons at a yard sale',
    'Seven people registered before dinner',
    'A kid asked if mistakes could be part of the print',
    'I taught my first workshop',
    'Everyone stayed to help clean the tables',
  ],
  [
    'An invitation downtown',
    'work',
    'confidence',
    'A gallery director saw the tide prints at the library',
    'I reread the invitation on the streetcar',
    'They wanted a dozen pieces by November',
    'I counted how many Fridays I actually had',
    'June offered a joint show instead',
    'I called the director with a smaller plan',
    'We settled on six prints each',
    'I signed the winter show agreement',
    'I sketched the wall layout on a grocery bag',
  ],
  [
    'The useful no',
    'boundaries',
    'relationships',
    'A client asked for three extra revisions',
    'I used the clause I had been afraid to mention',
    'My sister came down from Seattle with a bag of apples',
    'We made pie and talked about our mother',
    'I gave June the brighter half of the wall',
    'I caught a cold and lost a studio day',
    'Nico took over framing for one evening',
    'I declined a second November deadline',
    'I could breathe again on the train home',
  ],
  [
    'Opening night',
    'confidence',
    'community',
    'The last frame came back with a scratch',
    'June found a replacement at the thrift store',
    'I rewrote the artist statement in my own voice',
    'The gallery lights made the blue look almost silver',
    'My sister took the train down for the opening',
    'I recognized two people from the library class',
    'Someone bought the smallest wave before I arrived',
    'We opened our first joint show',
    'I kept the handwritten comment about the tide pools',
  ],
  [
    'A choice for January',
    'work',
    'boundaries',
    'The gallery sent a check and a very kind note',
    'I moved half the money into the studio fund',
    'The library asked about a winter series',
    'An old client offered a full-time design role',
    'Nico asked what I would miss about Fridays',
    'I priced the commute and the lost studio hours',
    'I asked for the offer in writing',
    'I countered with a three-day contract',
    'The client agreed to talk on Thursday. I still have my Friday at the press',
  ],
]
const pad = (n: number) => String(n).padStart(2, '0')
const date = (m: number, d: number) => '2026-' + pad(m + 1) + '-' + pad(d)
const entries: { entry_id: string; entry_date: string; title: string }[] = []
const milestones: string[] = []
const moods = [
  'curious',
  'hopeful',
  'restless',
  'grounded',
  'tender',
  'focused',
  'uncertain',
  'relieved',
  'proud',
]
const insights = [
  'What do I want to protect this month?',
  'I want to remember how that felt in my body.',
  'I wrote it down before I could talk myself out of it.',
  'It helped to have someone hear the whole story.',
  'I needed a slower afternoon than I expected.',
  'I’ll give it one more night before deciding what comes next.',
  'That took more nerve than I let on.',
  'I told Tess on the walk home.',
  'I’m curious what will still matter in a month.',
]
for (const [m, [chapter, main, side, ...lines]] of months.entries()) {
  const dates = m === 11 ? [1, 3, 5, 7, 9, 11, 12, 14, 15] : [2, 5, 8, 11, 14, 17, 20, 23, 26]
  const chapterId = id('chapter' + m)
  put('personal_moments', {
    id: chapterId,
    kind: 'Chapter',
    title: chapter,
    day: date(m, 1),
    created_at: time(date(m, 1)),
  })
  for (const [i, line] of lines.entries()) {
    const n = m * 9 + i,
      day = date(m, dates[i]),
      d = sky.get(day)!,
      entry = id('entry' + n),
      created_at = time(day),
      mood = moods[(i + 2 * m) % 9]
    const title = i === 8 && m === 11 ? 'Work · The Thursday call' : line.split('.')[0]
    const body = line + '. ' + insights[(i + m) % 9]
    entries.push({ entry_id: entry, entry_date: day, title })
    const args = { userId, journalEntryId: entry, entryDate: day, day: d }
    put('journal_entries', {
      id: entry,
      entry_date: day,
      title,
      body,
      mood_tag: mood,
      lunar_phase: humanizeLunarPhase(d.moon.lunarPhase),
      lunar_sign: d.moon.sign,
      transit_context: buildJournalTransitContext(null, d),
      include_in_insights: true,
      include_in_stelloquy: false,
      oracle_memory: false,
      created_at,
      updated_at: created_at,
    })
    put('journal_entry_sky', buildJournalSkyInsert(args))
    for (const row of buildJournalAspectInserts(args)) put('journal_entry_aspects', row)
    if (i % 2 === 0 || i === 7) {
      const capture = id('capture' + n)
      put('oracle_captures', {
        id: capture,
        captured_text:
          line +
          '. ' +
          [
            'What would a small first step look like?',
            'What do I need to ask for?',
            'What can wait until next week?',
            'Which part of this is actually mine to decide?',
            'How do I make room for this again?',
            'What do I want to carry forward?',
          ][Math.ceil(i / 2) + (i === 8 ? 1 : 0)],
        source_role: 'user',
        include_in_insights: true,
        include_in_planner: false,
        created_at,
        updated_at: created_at,
      })
      for (const [kind, label] of [
        ['theme', main],
        ['theme', i === 4 ? 'self-trust' : side],
        ['mood', mood],
        ...(i === 7
          ? [
              [
                'transit_aspect',
                getPatternRefreshTargets(d).find((t) => t.patternType === 'aspect')?.patternKey ?? '',
              ],
            ]
          : []),
      ]) {
        if (label) put('capture_topics', { capture_id: capture, kind, label, confidence: 1, created_at })
      }
      link('entry:' + entry, 'capture:' + capture, day)
    }
    if (i === 7 || (i === 8 && m === 11)) {
      const mid = id('milestone' + n)
      if (i === 7) milestones.push(mid)
      put('personal_moments', {
        id: mid,
        kind: i === 7 ? 'Milestone' : 'Observation',
        day,
        title: (i === 7 ? main.charAt(0).toUpperCase() + main.slice(1) + ' · ' : 'Work · ') + line,
        energy: 3 + (m % 3),
        created_at,
      })
      link('moment:' + mid, 'entry:' + entry, day)
      link('moment:' + chapterId, 'moment:' + mid, day)
      link('moment:' + mid, topic(main), day)
    }
  }
}
for (const [n, d] of year.days.entries()) {
  if (d.date >= today || n % 3 === 1) continue
  const phase = humanizeLunarPhase(d.moon.lunarPhase)
  put('daily_logs', {
    id: id('log' + n),
    log_date: d.date,
    energy_level: phase === 'Waxing Crescent' ? 4 + (n % 2) : 2 + ((n * 7 + Math.floor(n / 9)) % 3),
    mood_tag: moods[(n + Math.floor(n / 4)) % 9],
    lunar_phase: phase,
    lunar_sign: d.moon.sign,
    created_at: time(d.date),
    updated_at: time(d.date),
  })
}
const patterns = new Map<string, string>()
for (const [type, key] of [
  ['lunar_phase', 'Full'],
  ['lunar_phase', 'Waxing Crescent'],
  ['lunar_phase', 'New'],
  ['lunar_sign', 'Pisces'],
  ['lunar_sign', 'Taurus'],
  ['lunar_sign', 'Scorpio'],
  ['retrograde', 'Mercury'],
  ['aspect', 'Venus:trine:Moon'],
]) {
  const evidence = entries.filter((e) =>
    getPatternRefreshTargets(sky.get(e.entry_date)!).some(
      (t) => t.patternType === type && t.patternKey === key,
    ),
  )
  if (evidence.length < 3) continue
  const pid = id('pattern' + key)
  patterns.set(key, pid)
  const last = evidence[evidence.length - 1]
  put('user_pattern_insights', {
    id: pid,
    pattern_type: type,
    pattern_key: key,
    sample_size: evidence.length,
    confidence: Math.min(0.9, evidence.length / 18),
    first_seen: evidence[0].entry_date,
    last_seen: last.entry_date,
    last_entry_id: last.entry_id,
    summary: 'From “' + evidence[0].title + '” to “' + last.title + '”. What changed between these entries?',
    evidence,
    created_at: time(last.entry_date),
    updated_at: time(last.entry_date),
  })
  link('pattern:' + pid, 'entry:' + last.entry_id, last.entry_date)
}
for (const [n, [title, ...tags]] of [
  ['Making a living from art', 'work', 'creativity', 'money', 'confidence'],
  ['People and breathing room', 'community', 'relationships', 'rest', 'boundaries'],
].entries()) {
  const mid = id('collection' + n)
  put('personal_moments', {
    id: mid,
    kind: 'Constellation',
    day: '2026-12-10',
    title,
    created_at: time('2026-12-10'),
  })
  for (const t of tags) link('moment:' + mid, topic(t), '2026-12-10')
}
const studyIds: string[] = []
for (const [n, [key, title, start, end]] of [
  ['Pisces', 'Did I spend half an hour making art?', '2026-10-01', ''],
  ['Full', 'Did I turn down extra work today?', '2026-09-24', ''],
  ['Taurus', 'Did I eat lunch away from my desk?', '2026-04-01', '2026-07-31'],
  ['Mercury', 'Did I need to renegotiate a deadline?', '2026-01-01', '2026-11-30'],
].entries()) {
  const sid = id('study' + n),
    type = key === 'Full' ? 'lunar_phase' : key === 'Mercury' ? 'retrograde' : 'lunar_sign'
  studyIds.push(sid)
  put('personal_moments', { id: sid, kind: 'Study', title, day: start, created_at: time(start) })
  put('personal_studies', {
    id: sid,
    started: start,
    finished: end || null,
    direction: 'more',
    condition_type: type,
    condition_key: key,
    created_at: time(start),
  })
  const pid = patterns.get(key)
  if (pid) link('moment:' + sid, 'pattern:' + pid, today)
  for (const [j, d] of year.days.entries()) {
    if (d.date < start || d.date > (end || '2026-12-14') || j % 9 === n || (n === 3 && j % 2)) continue
    const matched = getPatternRefreshTargets(d).some((t) => t.patternType === type && t.patternKey === key)
    const yes = (j * 31 + n * 17) % 101 < (matched ? [80, 10, 64, 23][n] : [35, 29, 59, 24][n])
    put('study_observations', {
      study_id: sid,
      day: d.date,
      matched,
      outcome: j % 17 === 0 ? 'unsure' : yes ? 'yes' : 'no',
      note:
        yes && j % 11 === 0
          ? [
              'Carved a little before breakfast.',
              'Passed on a rush job.',
              'Took soup to the park.',
              'Moved the proof to Friday.',
            ][n]
          : '',
    })
  }
}
const names = [
  'Rowan Vale · Field Notes',
  'Mina Lark · The Slow Sky',
  'Inez North · House Lights',
  'Sol Arden · Open Orbit',
  'Kit Alder · Tidal Almanac',
]
const channels = names.map((name, n) => {
  const channel = 'demo:mara:' + n
  put('forecast_channels', {
    id: id(channel),
    channel,
    name: name + ' (Demo)',
    created_at: time('2025-12-' + (10 + n)),
  })
  return channel
})
const ideas = [
  ['Save a morning for the idea you keep postponing', 'Resist adding a second project just yet'],
  ['A small sale could validate the new work', 'Let the first edition be a gift before pricing it'],
  ['Take the invitation to a shared space', 'Keep a quiet workspace of your own'],
  ['Ask directly for a change in hours', 'Wait for the next budget cycle before asking'],
  ['Put a weekly ritual back on the calendar', 'Leave a little time unplanned for each other'],
  ['A change of scenery could restart a stalled project', 'Rest without trying to make anything useful'],
  ['A higher rate may bring fewer but better orders', 'Keep the price steady and cut the overhead'],
  ['Try teaching what still feels new', 'Find a mentor before offering a class'],
  ['Say yes to a public opportunity', 'Negotiate a smaller commitment with a partner'],
  ['A clear limit may ease tension at home', 'Leave room for an unexpected request from family'],
  ['A public event could lead to a commission', 'Watch for a quieter introduction through a friend'],
  [
    'Take the steady offer while it is on the table',
    'Counter with fewer days and protect Friday for the studio',
  ],
]
const annual = [
  'Make room for a second career',
  'Recovery is part of the practice',
  'A year of creative partnerships',
  'The courage to be seen',
  'What is enough?',
]
const themes = ['work', 'rest', 'relationships', 'confidence', 'money']
let serial = 0
function forecast(day: string, cadence: Period, author: number, angle: number) {
  const n = serial++,
    m = Number(day.slice(5, 7)) - 1,
    group = months[m],
    fid = id('source' + n)
  const { starts, ends } = coverage(day, cadence)!
  const yearly = cadence === 'Year',
    weekly = cadence === 'Week'
  const tag = yearly ? themes[author] : group[1],
    second = yearly ? 'creativity' : group[2]
  const title = yearly
    ? annual[author]
    : weekly
      ? [
          'A first move',
          'A question to sit with',
          'The turning point',
          'What to keep',
          'A bridge into next month',
        ][Math.floor((Number(day.slice(8)) - 1) / 7)] +
        ' · ' +
        day.slice(5)
      : group[0] + ' · ' + day.slice(0, 7)
  const take = yearly
    ? [
        'A small paid experiment could turn into a new way of working',
        'Schedule time away before the busiest part of autumn',
        'Look for a collaborator outside your usual circle',
        'A teaching invitation could lead to an exhibition',
        'Notice where a reliable income gives you freedom to experiment',
      ][author]
    : weekly && day === '2026-12-14'
      ? 'Ask for written terms and sleep on the answer before signing'
      : ideas[m][angle]
  const note =
    '#' +
    tag +
    ' ' +
    take +
    '.\n#' +
    second +
    ' ' +
    (yearly
      ? 'Keep a few hours free each week for uncommissioned work.'
      : weekly
        ? [
            'Try this once before committing.',
            'Talk it over with someone who knows the history.',
            'Give the decision a night.',
            'Check what actually helped.',
            'Let one thing carry over.',
          ][Math.floor((Number(day.slice(8)) - 1) / 7)]
        : 'Consider what this means for ' + group[0].toLowerCase() + '.')
  const past = ends < today,
    reviewed = past && ends < '2026-12-01'
  const reviewed_on = reviewed ? addDays(ends, 1) : null
  const outcome = reviewed ? ['partial', 'different', 'strong', 'none', 'partial'][n % 5] : null
  const related = entries.filter((e) => e.entry_date >= starts && e.entry_date <= ends)
  const reflection = reviewed
    ? [
        'Part of this fit.',
        'It played out differently than I pictured.',
        'This felt close to my experience.',
        'I didn’t see that prediction play out.',
        'The timing made sense to me, though the details surprised me.',
      ][n % 5] +
      ' ' +
      (related.at(-1)?.title ?? 'I left this week unplanned') +
      '.'
    : ''
  const created_at = time(day > today ? today : addDays(starts, -1))
  put('forecasts', {
    id: fid,
    astrologer: names[author] + ' (Demo)',
    channel: channels[author],
    title,
    video: 'MARA2026' + String(n).padStart(3, '0'),
    seconds: 0,
    cadence,
    starts,
    ends,
    revisit: day === '2026-12-14' ? today : yearly ? '2026-12-31' : null,
    watched: starts <= today && n % 8 !== 0,
    note,
    reflection,
    outcome,
    reviewed_on,
    created_at,
  })
  if (reviewed) {
    if (n % 5 === 1)
      put('forecast_reviews', {
        id: id('early' + n),
        forecast_id: fid,
        reviewed_on: ends,
        outcome: 'early',
        reflection: 'I need a little distance before I can answer.',
        created_at: time(ends),
      })
    put('forecast_reviews', {
      id: id('review' + n),
      forecast_id: fid,
      reviewed_on,
      outcome,
      reflection,
      created_at: time(reviewed_on!),
    })
  }
  if (!weekly || n % 3 === 0) link('forecast:' + fid, topic(tag), starts > today ? today : starts)
  if (!yearly && !weekly && angle === 0 && m !== 11)
    link('forecast:' + fid, 'moment:' + milestones[m], entries[m * 9 + 7].entry_date)
  if (weekly && reviewed && related.length)
    link('forecast:' + fid, 'entry:' + related[0].entry_id, related[0].entry_date)
  if (yearly && author < 4) link('forecast:' + fid, 'moment:' + studyIds[author], today)
  if (day === '2026-12-14' || (m === 11 && !weekly))
    link('forecast:' + fid, 'moment:' + milestones[11], '2026-12-14')
  const pid = patterns.get('Pisces')
  if (pid && (day === '2026-12-14' || (yearly && author === 0)))
    link('forecast:' + fid, 'pattern:' + pid, today)
}
for (let i = 0; i < 5; i++) forecast('2026-01-01', 'Year', i, 0)
for (let m = 0; m < 12; m++) for (let a = 0; a < 2; a++) forecast(date(m, 1), 'Month', (m + 2 * a) % 5, a)
for (let i = 0; i < 52; i++) forecast(addDays('2026-01-05', 7 * i), 'Week', i % 5, i % 2)

const quote = (v: unknown) => "'" + JSON.stringify(v).replaceAll("'", "''") + "'"
const statements = [
  'begin;',
  'do $$ begin if not exists(select from user_profiles where ' +
    where +
    " and id='" +
    userId +
    "') then raise exception 'Demo profile changed';end if;end $$;",
  'update user_profiles set natal_chart=' +
    quote(chart) +
    '::jsonb where ' +
    where +
    ' and natal_chart is null;',
]
for (const [table, rows] of tables) {
  const columns = Object.keys(rows[0]).join(',')
  statements.push(
    'insert into ' +
      table +
      ' (' +
      columns +
      ') select ' +
      columns +
      ' from jsonb_populate_recordset(null::' +
      table +
      ',' +
      quote(rows) +
      '::jsonb) on conflict do nothing;',
  )
}
statements.push('commit;')
console.log('Planned rows', Object.fromEntries([...tables].map(([k, v]) => [k, v.length])))
if (process.argv.includes('--apply')) {
  sql(statements.join('\n'))
  console.log('Committed to local Mara.')
}
