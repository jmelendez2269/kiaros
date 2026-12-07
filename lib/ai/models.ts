/**
 * models.ts
 *
 * One place that says which model each AI feature runs on.
 *
 * The OpenAI trial: Claude stays the default everywhere. OpenAI runs only when
 *   - OPENAI_API_KEY is set, and
 *   - the caller is a Clerk user listed in KIAROS_OPENAI_TRIAL_USER_IDS
 *     (their real Stelloquy chat and month briefs run on OpenAI), or
 *   - an admin asks for it explicitly (the /admin/model-trial comparison page).
 *
 * Only the features in `AiFeature` are wired for the trial so far. Every other
 * generator still calls Anthropic directly.
 */

import 'server-only'

import { anthropic } from '@ai-sdk/anthropic'
import { openai } from '@ai-sdk/openai'
import type { LanguageModel, LanguageModelUsage } from 'ai'

export type AiProvider = 'anthropic' | 'openai'
export type AiFeature = 'oracle' | 'month_brief'

const ANTHROPIC_MODEL_IDS: Record<AiFeature, string> = {
  oracle: 'claude-sonnet-4-6',
  month_brief: 'claude-sonnet-4-6',
}

const DEFAULT_OPENAI_MODEL_ID = 'gpt-5.5'
const OPENAI_REASONING_EFFORTS = ['minimal', 'low', 'medium', 'high'] as const
type OpenAiReasoningEffort = (typeof OPENAI_REASONING_EFFORTS)[number]

export interface ResolvedModel {
  provider: AiProvider
  modelId: string
  model: LanguageModel
}

export function isOpenAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim())
}

export function openAiModelId(): string {
  return process.env.KIAROS_OPENAI_MODEL?.trim() || DEFAULT_OPENAI_MODEL_ID
}

function openAiReasoningEffort(): OpenAiReasoningEffort {
  const value = process.env.KIAROS_OPENAI_REASONING_EFFORT?.trim().toLowerCase()
  return (OPENAI_REASONING_EFFORTS as readonly string[]).includes(value ?? '')
    ? (value as OpenAiReasoningEffort)
    : 'low'
}

/** Clerk user ids whose real Stelloquy and month briefs run on OpenAI. */
export function isOpenAiTrialUser(clerkUserId: string): boolean {
  if (!isOpenAiConfigured()) return false
  const ids = (process.env.KIAROS_OPENAI_TRIAL_USER_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  return ids.includes(clerkUserId)
}

export function parseProvider(value: string | null | undefined): AiProvider | null {
  return value === 'openai' || value === 'anthropic' ? value : null
}

/** The provider a user's own requests run on, outside the admin comparison. */
export function defaultProviderFor(clerkUserId: string): AiProvider {
  return isOpenAiTrialUser(clerkUserId) ? 'openai' : 'anthropic'
}

export function resolveModel(feature: AiFeature, provider: AiProvider): ResolvedModel {
  if (provider === 'openai') {
    if (!isOpenAiConfigured()) {
      throw new Error('OPENAI_API_KEY is not set, so the OpenAI trial cannot run.')
    }
    const modelId = openAiModelId()
    return { provider, modelId, model: openai(modelId) }
  }
  const modelId = ANTHROPIC_MODEL_IDS[feature]
  return { provider, modelId, model: anthropic(modelId) }
}

type ProviderOptions = { openai: { reasoningEffort: OpenAiReasoningEffort } }

/** Provider-specific options (reasoning effort for OpenAI; nothing for Claude). */
export function providerOptionsFor(provider: AiProvider): ProviderOptions | undefined {
  return provider === 'openai' ? { openai: { reasoningEffort: openAiReasoningEffort() } } : undefined
}

/**
 * Per-provider call options. OpenAI's GPT-5 family reasons before it writes,
 * and those reasoning tokens count against maxOutputTokens, so a small budget
 * written for Claude can come back empty. We keep reasoning effort low (the
 * features here are prose, not puzzles) and give OpenAI extra output room.
 */
export function providerCallSettings(
  provider: AiProvider,
  maxOutputTokens: number,
): {
  maxOutputTokens: number
  providerOptions?: ProviderOptions
} {
  if (provider === 'openai') {
    return { maxOutputTokens: maxOutputTokens + 4000, providerOptions: providerOptionsFor(provider) }
  }
  return { maxOutputTokens }
}

/**
 * Cached-token counts for recordUsage, for either provider. Anthropic reports
 * cache writes; OpenAI caches automatically and only reports reads.
 */
export function cacheTokenUsage(
  provider: AiProvider,
  usage: LanguageModelUsage,
  providerMetadata: Record<string, unknown> | undefined,
): { inputTokensCached: number; cacheCreationTokens: number } {
  if (provider === 'anthropic') {
    const meta = providerMetadata?.anthropic as
      | { cacheReadInputTokens?: number; cacheCreationInputTokens?: number }
      | undefined
    return {
      inputTokensCached: meta?.cacheReadInputTokens ?? usage.inputTokenDetails?.cacheReadTokens ?? 0,
      cacheCreationTokens: meta?.cacheCreationInputTokens ?? usage.inputTokenDetails?.cacheWriteTokens ?? 0,
    }
  }
  return {
    inputTokensCached: usage.inputTokenDetails?.cacheReadTokens ?? 0,
    cacheCreationTokens: 0,
  }
}
