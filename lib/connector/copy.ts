import { BRAND } from '@/lib/brand'

export const connectorCopy = {
  title: 'Send to Kairos',
  lede: `Let an assistant place a note in your review inbox. ${BRAND.product} does not read your journal or chart back to the assistant.`,
  chatgpt: 'ChatGPT connects by signing in. It has no field for a pasted token. Use the connector address and approve access when ChatGPT asks.',
  tokenPath: 'A personal token is for an assistant that can send an Authorization header, such as a desktop client you configure yourself.',
  addressLabel: 'Connector address',
  switchOn: 'Connector is on',
  switchOff: 'Connector is off',
  turnOn: 'Switch the connector on',
  turnOff: 'Switch the connector off',
  makeToken: 'Make a personal token',
  tokenOnce: 'Copy this token now. It is shown once.',
  revoke: 'Revoke',
  promptTitle: 'Prompt for assistants without a connector',
  promptHelp: 'Copy this into the assistant when it cannot use a connector. Then paste what it writes into the review inbox.',
  passedAlong: 'Passed along by an AI, and possibly paraphrased.',
  errors: {
    notAvailable: 'The connector is not available.',
    off: 'Switch the connector on in Kairos first.',
    auth: 'Send a valid connector token.',
    rate: 'This connector has reached its hourly limit.',
    size: 'That note is longer than the connector accepts.',
    save: 'The note could not be placed in the inbox.',
    planner: 'An active planner is needed to receive notes.',
  },
} as const

export function connectorFallbackPrompt(origin: string): string {
  return [
    `You can help me keep a dated note for ${BRAND.product}.`,
    'Write only what I asked you to keep. Do not add interpretation.',
    'Start with a date as YYYY-MM-DD, then a short title, then the note.',
    `I will paste it into ${origin}/insights/connections/import and review it before anything is kept.`,
    'Say that the note was passed along by an AI and may be paraphrased.',
  ].join(' ')
}
