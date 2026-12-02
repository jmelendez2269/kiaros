/**
 * ChatGPT memory import (paste-in): user-facing copy.
 */
import { BRAND } from '@/lib/brand'

export const CHATGPT_MEMORY_PROMPT =
  'List everything you remember about me, one fact per line. No commentary.'

export const memoryImportCopy = {
  heading: 'Bring your memories from ChatGPT',
  intro: `If ChatGPT already knows things about you, you can bring them here so ${BRAND.oracle} doesn't have to learn them again. You choose every fact that comes over.`,
  start: 'Bring memories over',
  howToHeading: 'Two ways to get them',
  howToManage:
    'In ChatGPT, open Settings → Personalization → Manage memories, select the list, and copy it.',
  howToAsk: 'Or paste this into a ChatGPT chat and copy its answer:',
  copyPrompt: 'Copy',
  copiedPrompt: 'Copied',
  pasteLabel: 'Paste what ChatGPT gave you',
  pastePlaceholder: 'Paste here…',
  pasteHelper: `We only keep the facts you choose on the next screen. The text you paste isn't saved.`,
  read: 'Read my memories',
  reading: 'Reading…',
  cancel: 'Cancel',
  reviewHeading(count: number) {
    return count === 1 ? 'We found 1 fact' : `We found ${count} facts`
  },
  reviewIntro: `Tick the ones ${BRAND.oracle} can draw on. You can edit any of them first. Anything you leave unticked is not saved.`,
  includeAll: 'Tick all',
  includeAllHelper: 'Private ones (health, money, other people) stay for you to tick yourself.',
  sensitiveBadge: 'Private',
  save(count: number) {
    return count === 1 ? 'Save 1 fact' : `Save ${count} facts`
  },
  saving: 'Saving…',
  nothingFound:
    "We couldn't find anything about you in that text. Try copying the Manage memories list, or the answer to the prompt above.",
  savedNote(count: number) {
    return count === 1 ? 'Saved 1 fact.' : `Saved ${count} facts.`
  },
  listHeading: 'From ChatGPT',
  listEmpty: 'Nothing imported yet.',
  includeToggle: `${BRAND.oracle} can draw on this`,
  edit: 'Edit',
  saveEdit: 'Save',
  delete: 'Delete',
  deleteAll: 'Delete everything from ChatGPT',
  deleteAllConfirm: 'Delete every fact you brought over from ChatGPT? This cannot be undone.',
  categories: {
    identity: 'About you',
    relationships: 'People',
    work: 'Work',
    health: 'Health',
    goals: 'Goals',
    preferences: 'Preferences',
    spiritual: 'Practice and belief',
    other: 'Other',
  },
  errors: {
    notAvailable: 'Memory import is not available.',
    profileNotFound: 'Profile not found.',
    needsStelloquy: `Bringing memories over is part of ${BRAND.oracle}.`,
    invalidRequest: 'Something in that request was not right. Please try again.',
    couldNotLoad: "We couldn't load your imported memories.",
    couldNotSave: "We couldn't save that. Please try again.",
    tooLong: 'That is a lot of text. Please paste 20,000 characters or fewer.',
  },
} as const
