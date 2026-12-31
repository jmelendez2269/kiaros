import { generateText } from 'ai'
import { NextResponse } from 'next/server'
import { requireStelloquyActionAccess } from '@/lib/stelloquy-actions/access'
import { traditionsAskSchema } from '@/lib/stelloquy-actions/schemas'
import { buildTraditionsPrompt } from '@/lib/ai/stelloquy-actions-system-prompt'
import { createServerSupabase } from '@/lib/supabase/server'
import {
  ORACLE_MONTHLY_MESSAGE_LIMIT,
  getMonthlyUsage,
  recordUsage,
} from '@/lib/ai/usage'
import { defaultProviderFor, resolveModel, providerOptionsFor } from '@/lib/ai/models'
import type { NatalChart } from '@/types/blueprint'
import { ACTION_COPY } from '@/lib/stelloquy-actions/copy'

export const maxDuration = 60

const LABELS: Record<string, string> = {
  evolutionary: 'Evolutionary',
  karmic: 'Karmic',
  psychological: 'Psychological / modern',
  traditional: 'Traditional / Hellenistic',
  synthesis: 'Synthesis',
}

function chartBlock(chart: NatalChart | null): string {
  if (!chart) return 'Natal chart data is not available.'
  const line = (name: string, pos: { sign: string; degree: number; house: number }) =>
    `${name}: ${Math.floor(pos.degree)} deg ${pos.sign}, house ${pos.house}`
  return [
    line('Sun', chart.sun),
    line('Moon', chart.moon),
    `Rising: ${chart.rising}`,
    line('Mercury', chart.mercury),
    line('Venus', chart.venus),
    line('Mars', chart.mars),
    line('Jupiter', chart.jupiter),
    line('Saturn', chart.saturn),
  ].join('\n')
}

export async function POST(req: Request) {
  const access = await requireStelloquyActionAccess()
  if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status })

  try {
    const body = traditionsAskSchema.parse(await req.json())
    const profileId = access.profileId
    const clerkUserId = access.clerkUserId
    const usage = await getMonthlyUsage(profileId, 'oracle')
    if (usage.messageCount + 2 > ORACLE_MONTHLY_MESSAGE_LIMIT) {
      return NextResponse.json({ error: ACTION_COPY.monthLimit }, { status: 429 })
    }

    const supabase = await createServerSupabase()
    const { data: profile } = await supabase.from('user_profiles').select('natal_chart').maybeSingle()
    const chart = (profile?.natal_chart ?? null) as NatalChart | null
    const facts = chartBlock(chart)
    const provider = defaultProviderFor(clerkUserId)
    const { model, modelId } = resolveModel('oracle', provider)
    const providerOptions = providerOptionsFor(provider)

    async function read(tradition: string) {
      const result = await generateText({
        model,
        system: buildTraditionsPrompt(LABELS[tradition] ?? tradition, facts),
        prompt: body.question,
        ...(providerOptions ? { providerOptions } : {}),
      })
      await recordUsage({
        userId: profileId,
        feature: 'oracle',
        model: modelId,
        messages: 1,
        inputTokens: result.usage.inputTokens ?? 0,
        outputTokens: result.usage.outputTokens ?? 0,
      })
      return result.text
    }

    const [left, right] = await Promise.all([read(body.left), read(body.right)])
    return NextResponse.json({
      aiWritten: true,
      left: { tradition: body.left, label: LABELS[body.left], text: left },
      right: { tradition: body.right, label: LABELS[body.right], text: right },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The readings could not be written.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
