import 'server-only'
import { stepCountIs, type ToolSet } from 'ai'
import type { NatalChart } from '@/types/blueprint'
import { buildStelloquyActionsPrompt } from '@/lib/ai/stelloquy-actions-system-prompt'
import { isCrisisMessage } from './crisis'
import { stelloquyActionsEnabled } from './flag'
import { buildStelloquyActionTools } from './tools'

export const STELLOQUY_ACTION_STEP_LIMIT = 6

export function stelloquyActionChatOptions(opts: {
  latestQuestion: string
  profileId: string
  natalChart: NatalChart | null
  today: string
  plansShared: boolean
}): {
  extraSystem: string
  tools?: ToolSet
  stopWhen?: ReturnType<typeof stepCountIs>
} {
  if (!stelloquyActionsEnabled()) return { extraSystem: '' }
  const crisis = isCrisisMessage(opts.latestQuestion)
  return {
    extraSystem: buildStelloquyActionsPrompt({ crisis, plansShared: opts.plansShared }),
    tools: buildStelloquyActionTools({
      profileId: opts.profileId,
      natalChart: opts.natalChart,
      today: opts.today,
      crisis,
    }),
    stopWhen: stepCountIs(STELLOQUY_ACTION_STEP_LIMIT),
  }
}
