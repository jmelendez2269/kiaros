import 'server-only'
import { stepCountIs, type ToolSet, type UIMessage } from 'ai'
import type { NatalChart } from '@/types/blueprint'
import { buildStelloquyActionsPrompt } from '@/lib/ai/stelloquy-actions-system-prompt'
import { threadHasCrisis, userTextsFromMessages } from './crisis'
import { stelloquyActionsEnabled } from './flag'
import { buildStelloquyActionTools } from './tools'
import { createServerSupabase } from '@/lib/supabase/server'

export const STELLOQUY_ACTION_STEP_LIMIT = 6

async function plannerIdBlock(plansShared: boolean, today: string): Promise<string> {
  if (!plansShared) return ''
  const supabase = await createServerSupabase()
  const { data } = await supabase
    .from('plan_items')
    .select('id, item_date, title')
    .gte('item_date', today)
    .order('item_date', { ascending: true })
    .limit(20)
  if (!data || data.length === 0) return ''
  const lines = data.map((item) => `- ${item.id}: ${item.item_date} ${item.title}`)
  return `Planner item ids for move or set aside:\n${lines.join('\n')}`
}

export async function stelloquyActionChatOptions(opts: {
  messages: UIMessage[]
  profileId: string
  natalChart: NatalChart | null
  today: string
  plansShared: boolean
}): Promise<{
  extraSystem: string
  tools?: ToolSet
  stopWhen?: ReturnType<typeof stepCountIs>
}> {
  if (!stelloquyActionsEnabled()) return { extraSystem: '' }
  const crisis = threadHasCrisis(userTextsFromMessages(opts.messages))
  const ids = crisis ? '' : await plannerIdBlock(opts.plansShared, opts.today)
  const prompt = buildStelloquyActionsPrompt({ crisis, plansShared: opts.plansShared })
  return {
    extraSystem: ids ? `${prompt}\n\n${ids}` : prompt,
    tools: buildStelloquyActionTools({
      profileId: opts.profileId,
      natalChart: opts.natalChart,
      today: opts.today,
      crisis,
    }),
    stopWhen: stepCountIs(STELLOQUY_ACTION_STEP_LIMIT),
  }
}
