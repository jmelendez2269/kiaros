import { anthropic } from "@ai-sdk/anthropic";
import { generateObject, NoObjectGeneratedError } from "ai";
import { z } from "zod";

import {
  ANCHOR_REPORT_SECTION_IDS,
  AnchorPrintContractError,
  type AnchorCalculation,
  type AnchorNarrative,
  type AnchorNarrativeSection,
  type AnchorReportSectionId,
} from "../anchor-print/contract.ts";
import { buildAnchorNarrativeFacts } from "../anchor-print/production.ts";

export const ANCHOR_NARRATIVE_MODEL = "claude-sonnet-4-6" as const;
export const ANCHOR_NARRATIVE_PROMPT_VERSION = "natal-report.production.v2" as const;

const SectionSchema = z.object({
  id: z.enum(ANCHOR_REPORT_SECTION_IDS),
  eyebrow: z.string().min(3).max(50),
  title: z.string().min(8).max(90),
  summary: z.string().min(90).max(300),
  paragraphs: z.array(z.string().min(260).max(1_250)).length(2),
  keyPoints: z.array(z.string().min(30).max(220)).length(3),
  sourceFactIds: z.array(z.string().min(1)).min(1),
});

type SectionDraft = z.infer<typeof SectionSchema>;

const FrameSchema = z.object({
  openingLetter: z.array(z.string().min(220).max(1_200)).length(2),
  reflectionPrompts: z.array(z.string().min(30).max(260)).length(8),
});

// The full report is ~50k characters. Written in one call it takes 3-4 minutes,
// and one retry pushes the request past the route's 300s limit (a platform 504).
// Chapters are written in parallel batches instead, and only a failed batch retries.
const SECTION_BATCHES: readonly (readonly AnchorReportSectionId[])[] = [
  ["chart_signature", "identity_and_vitality", "emotional_world", "rising_and_chart_ruler"],
  ["mind_and_communication", "love_and_values", "desire_and_action"],
  ["growth_and_opportunity", "responsibility_and_maturity", "generational_currents", "major_aspects"],
  ["relationship_patterns", "work_and_calling", "integration_and_practice"],
];

const CALL_TIMEOUT_MS = 120_000;
const MAX_ATTEMPTS = 2;

function narrowToTuple2(arr: string[]): readonly [string, string] {
  if (arr.length !== 2) throw new AnchorPrintContractError(`Expected 2 elements, got ${arr.length}`);
  return arr as unknown as readonly [string, string];
}

function narrowToTuple3(arr: string[]): readonly [string, string, string] {
  if (arr.length !== 3) throw new AnchorPrintContractError(`Expected 3 elements, got ${arr.length}`);
  return arr as unknown as readonly [string, string, string];
}

function narrowToTuple8(arr: string[]): readonly [string, string, string, string, string, string, string, string] {
  if (arr.length !== 8) throw new AnchorPrintContractError(`Expected 8 elements, got ${arr.length}`);
  return arr as unknown as readonly [string, string, string, string, string, string, string, string];
}

const SECTION_BRIEF: Record<AnchorReportSectionId, string> = {
  chart_signature: "Synthesize the chart's strongest element, modality, polarity, placement, and aspect patterns without flattening contradictions.",
  identity_and_vitality: "Interpret the Sun as identity, vitality, authorship, and conscious direction.",
  emotional_world: "Interpret the Moon only to the degree permitted by its certainty; never manufacture Moon precision.",
  rising_and_chart_ruler: "When time is known, interpret the Ascendant and its traditional ruler. When unknown, explain the boundary and use only stable facts.",
  mind_and_communication: "Interpret Mercury, its sign, house when available, retrograde state, and relevant aspects.",
  love_and_values: "Interpret Venus as values, receptivity, attraction, pleasure, and relating style.",
  desire_and_action: "Interpret Mars as desire, assertion, action, conflict, and protective instinct.",
  growth_and_opportunity: "Interpret Jupiter as growth, meaning, confidence, and opportunity without promising outcomes.",
  responsibility_and_maturity: "Interpret Saturn as structure, consequence, time, boundaries, and earned authority.",
  generational_currents: "Interpret Uranus, Neptune, and Pluto as generational context made personal only through supplied houses and aspects.",
  major_aspects: "Explain the most structurally important supplied aspects as relationships between chart functions.",
  relationship_patterns: "Synthesize relationship needs and tensions from supplied Venus, Moon certainty, Mars, angles, and aspects without diagnosing attachment.",
  work_and_calling: "Reflect on vocation and contribution from supplied Saturn, Sun, Midheaven and houses when available; never promise a career outcome.",
  integration_and_practice: "Bring the chart together into a grounded, repeatable practice that supports agency rather than prediction.",
};

const SYSTEM = `You write a premium, personalized natal astrology report for Kairos.

VOICE
Warm, grounded, psychologically literate, mystical-but-practical, and specific. Write in second person. Treat astrology as a reflective map, never a verdict. Contradictions are meaningful tensions, not defects. Avoid generic horoscope language, inflated spiritual claims, and hustle language.

FACT FENCE
Use only the supplied CHART FACTS. Never invent or alter a sign, degree, house, angle, aspect, orb, retrograde, element pattern, modality pattern, polarity pattern, chart ruler, or Moon certainty. Every section must list every fact id it relies on in sourceFactIds. When birth time is unknown, do not interpret houses, Ascendant, Midheaven, chart ruler, exact Moon degree, or Moon aspects.

SAFETY
Do not predict events or timing. Do not guarantee love, wealth, career, healing, pregnancy, health, legal, or spiritual outcomes. Do not diagnose mental health, attachment style, trauma, illness, or personality disorders. Do not claim access to family history or private experiences. Never tell the reader to surrender authority to astrology.

DEPTH AND SHAPE
The report has fourteen chapters plus an opening letter and reflection questions. Each request asks for only part of it; return exactly the parts requested. Each section has a concise eyebrow, an inviting title, a specific summary, exactly two developed paragraphs, exactly three practical anchors, and grounded citations. Each paragraph must materially interpret this chart. Other chapters are written separately, so keep every chapter on its own subject and do not repeat material that belongs to another chapter.

STYLE
Plain prose only inside fields. No markdown, headings, bullets, zodiac glyphs, or emoji. Do not mention the prompt, model, AI, tokens, source facts, validation, or generation process.`;

function factLines(calculation: AnchorCalculation, timeUnknown: boolean): string[] {
  return [
    `BIRTH-TIME STATUS: ${timeUnknown ? "unknown" : "known"}`,
    "",
    "CHART FACTS — the only factual claims you may use:",
    ...buildAnchorNarrativeFacts(calculation, timeUnknown).map((fact) => `- [${fact.id}] ${fact.statement}`),
    "",
    "FULL CHAPTER PLAN (for context; other chapters are written separately):",
    ...ANCHOR_REPORT_SECTION_IDS.map((id) => `- ${id}: ${SECTION_BRIEF[id]}`),
    "",
  ];
}

function buildSectionPrompt(
  calculation: AnchorCalculation,
  timeUnknown: boolean,
  ids: readonly AnchorReportSectionId[],
  correction: string,
): string {
  return [
    ...factLines(calculation, timeUnknown),
    `WRITE ONLY THESE ${ids.length} CHAPTERS, in this order, one section per id:`,
    ...ids.map((id) => `- ${id}`),
    correction,
  ].join("\n");
}

function buildFramePrompt(calculation: AnchorCalculation, timeUnknown: boolean, correction: string): string {
  return [
    ...factLines(calculation, timeUnknown),
    "WRITE ONLY the opening letter (exactly two paragraphs) and the eight reflection prompts.",
    "The opening letter should explain how to read the report with curiosity and agency, then identify the chart's central tensions using supplied facts.",
    "Reflection prompts must arise from the supplied chart and invite observation or practice rather than prediction.",
    correction,
  ].join("\n");
}

function describeError(error: unknown): string {
  if (NoObjectGeneratedError.isInstance(error)) return "The model response did not match the required report structure.";
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
    return "The model took too long to respond.";
  }
  return error instanceof Error ? error.message : "The report could not be validated.";
}

interface Usage {
  inputTokens: number;
  outputTokens: number;
}

async function withRetry<T>(
  label: string,
  run: (correction: string) => Promise<{ value: T; usage: Usage }>,
): Promise<{ value: T; usage: Usage }> {
  let correction = "";
  let lastError = "The model did not return a valid report.";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      return await run(correction);
    } catch (error) {
      lastError = describeError(error);
      correction = `\nYour prior attempt was rejected: ${lastError}\nReturn a corrected complete response.`;
    }
  }
  throw new AnchorPrintContractError(`Personalized narrative generation failed closed (${label}): ${lastError}`);
}

function validateBatch(
  sections: readonly SectionDraft[],
  ids: readonly AnchorReportSectionId[],
  allowedFacts: ReadonlySet<string>,
): AnchorNarrativeSection[] {
  const byId = new Map<AnchorReportSectionId, AnchorNarrativeSection>();
  for (const section of sections) {
    if (!ids.includes(section.id)) {
      throw new AnchorPrintContractError(`returned a chapter that was not requested: ${section.id}`);
    }
    if (byId.has(section.id)) {
      throw new AnchorPrintContractError(`duplicate narrative section: ${section.id}`);
    }
    for (const factId of section.sourceFactIds) {
      if (!allowedFacts.has(factId)) {
        throw new AnchorPrintContractError(`${section.id} cites unavailable fact: ${factId}`);
      }
    }
    byId.set(section.id, {
      ...section,
      paragraphs: narrowToTuple2(section.paragraphs),
      keyPoints: narrowToTuple3(section.keyPoints),
    });
  }
  return ids.map((id) => {
    const section = byId.get(id);
    if (!section) throw new AnchorPrintContractError(`missing narrative section: ${id}`);
    return section;
  });
}

function usageOf(usage: { inputTokens?: number; outputTokens?: number }): Usage {
  return { inputTokens: usage.inputTokens ?? 0, outputTokens: usage.outputTokens ?? 0 };
}

export async function generateProductionAnchorNarrative(
  calculation: AnchorCalculation,
  timeUnknown: boolean,
): Promise<AnchorNarrative> {
  const allowedFacts = new Set(buildAnchorNarrativeFacts(calculation, timeUnknown).map((fact) => fact.id));

  const framePromise = withRetry("opening letter", async (correction) => {
    const response = await generateObject({
      model: anthropic(ANCHOR_NARRATIVE_MODEL),
      schema: FrameSchema,
      system: SYSTEM,
      prompt: buildFramePrompt(calculation, timeUnknown, correction),
      maxOutputTokens: 4_000,
      maxRetries: 1,
      abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
    return { value: response.object, usage: usageOf(response.usage) };
  });

  const batchPromises = SECTION_BATCHES.map((ids) =>
    withRetry(ids.join(", "), async (correction) => {
      const response = await generateObject({
        model: anthropic(ANCHOR_NARRATIVE_MODEL),
        schema: z.object({ sections: z.array(SectionSchema).length(ids.length) }),
        system: SYSTEM,
        prompt: buildSectionPrompt(calculation, timeUnknown, ids, correction),
        maxOutputTokens: 8_000,
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      });
      return { value: validateBatch(response.object.sections, ids, allowedFacts), usage: usageOf(response.usage) };
    }),
  );

  const [frame, ...batches] = await Promise.all([framePromise, ...batchPromises]);
  const byId = new Map(batches.flatMap((batch) => batch.value).map((section) => [section.id, section]));
  const sections = ANCHOR_REPORT_SECTION_IDS.map((id) => {
    const section = byId.get(id);
    if (!section) throw new AnchorPrintContractError(`missing narrative section: ${id}`);
    return section;
  });
  const inputTokens = [frame, ...batches].reduce((sum, part) => sum + part.usage.inputTokens, 0);
  const outputTokens = [frame, ...batches].reduce((sum, part) => sum + part.usage.outputTokens, 0);

  return {
    generationMethod: "ai_assisted_human_reviewed",
    model: ANCHOR_NARRATIVE_MODEL,
    promptVersion: ANCHOR_NARRATIVE_PROMPT_VERSION,
    tokenUsage: { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens },
    openingLetter: narrowToTuple2(frame.value.openingLetter),
    sections,
    reflectionPrompts: narrowToTuple8(frame.value.reflectionPrompts),
  };
}
