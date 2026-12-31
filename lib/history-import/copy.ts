import { BRAND } from '@/lib/brand'

export const historyImportCopy = {
  title: 'Bring in your history',
  lede: `Bring dated turning points, old journals, a calendar, or conversations you choose. Each piece waits in a review inbox until you keep it in ${BRAND.product}.`,
  inbox: 'Review inbox',
  emptyInbox: 'Nothing is waiting. Add a turning point or a file when you are ready.',
  lifeStory: 'Life story',
  lifeStoryLede:
    'Dated pieces you kept, in order, each with the sky calculated for that day. Software records the sky. Astrologers often read a returning sky as a season that rhymes, and the words stay yours.',
  compareSkies: 'Compare skies',
  connections: 'Connections',
  download: 'Download a copy',
  downloadLede:
    'Journal entries and life events as Markdown, with the date, moon and transits in the front matter. The importer reads this format back.',
  bringInReading: 'Bring in a reading',
  memoryImport: 'Imported memories live in Settings',
  photoCap: 'Notebook photos this month have reached the limit. You can type the page instead.',
  errors: {
    notAvailable: 'History import is not available.',
    signIn: 'Sign in again.',
    planner: 'An active planner is needed to bring history in.',
    profile: 'Could not find your profile.',
    save: 'Unable to save. Check the dates and the text, then try again.',
    load: 'Your history could not load just now.',
    parse: 'That file could not be read. Try a text, Markdown, CSV, calendar, or JSON export.',
    tooLarge: 'That file is larger than this page can hold. The list stops at the limit. Split the export, or choose fewer conversations.',
    zip: 'If this is a zip, extract conversations.json and choose that file.',
    photo: 'That photo could not be read. A JPEG, PNG or screenshot works.',
    transcribe: 'The page could not be read just now. You can type what it says.',
    batch: 'Choose fewer pieces for this batch.',
    needDate: 'Add a date before keeping this piece.',
    leftover: 'The inbox is full. These pieces were left out:',
    keeping: 'That piece is already being kept.',
    duplicate: 'That piece is already in the inbox.',
    aiMoment: 'Words written by an AI stay out of life events. Keep them as a private journal entry, or discard them.',
    aiInsights: 'Words written by an AI stay out of Insights and patterns.',
  },
} as const

export const SOURCE_LABEL: Record<string, string> = {
  turning_point: 'Turning point',
  journal_file: 'Journal file',
  calendar: 'Calendar',
  chatgpt: 'ChatGPT',
  claude: 'Claude',
  photo: 'Notebook page',
  kairos_export: `${BRAND.product} copy`,
  connector: 'Passed along by an AI',
}
