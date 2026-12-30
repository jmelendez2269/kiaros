import "server-only";

import { featureFlagEnabled } from "@/lib/calendar/calendar-day-routes";
import { isIaOverlaysEnabled as iaOverlaysEnabled } from "@/lib/ia-overlays-flag";
import { isIaSettingsEnabled as iaSettingsEnabled } from "@/lib/ia-settings-flag";
import { isIaOnboarding5Enabled as iaOnboarding5Enabled } from "@/lib/ia-onboarding-flag";

function enabled(value: string | undefined): boolean {
  return featureFlagEnabled(value);
}

export function isJournalConsentV2Enabled(): boolean {
  return enabled(process.env.KIAROS_JOURNAL_CONSENT_V2);
}

/**
 * Journal memory defaults (entries start included, one-time past-entries prompt,
 * simplified per-entry control). On unless explicitly disabled, so it acts as a
 * kill switch: set KIAROS_MEMORY_DEFAULTS=false to turn it off.
 */
export function isMemoryDefaultsEnabled(): boolean {
  const value = process.env.KIAROS_MEMORY_DEFAULTS;
  if (value === undefined || value.trim() === "") return true;
  return enabled(value);
}

/**
 * "Bring in a reading" (paste a conversation from elsewhere, add a photo of
 * the spread). Off until migration 0064 is applied: set KIAROS_READING_IMPORT=true.
 */
export function isReadingImportEnabled(): boolean {
  return enabled(process.env.KIAROS_READING_IMPORT);
}

/**
 * Almanac lines on Today: current planetary hour, void-of-course Moon, "good
 * today for", week voids, next sabbat and the lunar return. Off unless set.
 * Plan: docs/planning/sky-timing-almanac-plan.md (Phase 2).
 */
export function isAlmanacTodayEnabled(): boolean {
  return enabled(process.env.KIAROS_ALMANAC_TODAY);
}

export function isFunnelEventsEnabled(): boolean {
  return enabled(process.env.KIAROS_FUNNEL_EVENTS);
}

export function isMonthlyBlueprintWindowEnabled(): boolean {
  return enabled(process.env.KIAROS_MONTHLY_BLUEPRINT_WINDOW);
}

export function isRelevanceMemoryEnabled(): boolean {
  return enabled(process.env.KIAROS_RELEVANCE_MEMORY);
}

/** ChatGPT memory import (paste-in). Off unless KIAROS_MEMORY_IMPORT is set. */
export function isMemoryImportEnabled(): boolean {
  return enabled(process.env.KIAROS_MEMORY_IMPORT);
}

export function isPaidSamplerEnabled(): boolean {
  return enabled(process.env.KIAROS_PAID_SAMPLER);
}

export function isPersonalizedWeekExperimentEnabled(): boolean {
  return enabled(process.env.KIAROS_PERSONALIZED_WEEK_EXPERIMENT);
}

export function isEtsyArtifactAdminEnabled(): boolean {
  return enabled(process.env.KIAROS_ETSY_ARTIFACT_ADMIN);
}

export function isEtsyArtifactPersistenceEnabled(): boolean {
  return enabled(process.env.KIAROS_ETSY_ARTIFACT_PERSISTENCE);
}

export function isEtsyArtifactRealIntakeEnabled(): boolean {
  return enabled(process.env.KIAROS_ETSY_ARTIFACT_REAL_INTAKE);
}

export function isMetaCapiEnabled(): boolean {
  return enabled(process.env.KIAROS_META_CAPI);
}

/** Retention lifecycle emails (week-ahead / quiet-sky cron). Off unless exactly `true`. */
export function isRetentionEmailsEnabled(): boolean {
  return process.env.KIAROS_RETENTION_EMAILS_ENABLED === "true";
}

/** Calendar Day view (planner day moved under /calendar). Off by default. */
export function isCalendarDayEnabled(): boolean {
  return enabled(process.env.KIAROS_CALENDAR_DAY);
}

/** Journal tab row IA (Write / Entries / Patterns / Look back). Off by default. */
export function isIaJournalEnabled(): boolean {
  return enabled(process.env.NEXT_PUBLIC_IA_JOURNAL);
}

/** Goals and study nav grouping (Life areas + Curriculum). Off by default. */
export function isIaGoalsEnabled(): boolean {
  return enabled(process.env.NEXT_PUBLIC_IA_GOALS);
}

/** Stelloquy tab, notice area, feedback in help menu. Off by default. */
export function isIaOverlaysEnabled(): boolean {
  return iaOverlaysEnabled();
}

/** Settings regroup (section nav, birth data first). Off by default. */
export function isIaSettingsEnabled(): boolean {
  return iaSettingsEnabled();
}

/** Five-screen onboarding (tradition default, merged year/cycle, one generating screen). Off by default. */
export function isIaOnboarding5Enabled(): boolean {
  return iaOnboarding5Enabled();
}

/** On-demand month/quarter period reviews (Today card, Look back, Year). Off in production by default. */
export function isPeriodReviewEnabled(): boolean {
  return (
    enabled(process.env.KIAROS_PERIOD_REVIEW) ||
    enabled(process.env.NEXT_PUBLIC_KIAROS_PERIOD_REVIEW)
  );
}

/**
 * Split Blueprint generation: a frame call, then the weeks one quarter at a
 * time in parallel (lib/ai/blueprint-split-generator.ts). Off unless set.
 */
export function isBlueprintSplitEnabled(): boolean {
  return enabled(process.env.KIAROS_BLUEPRINT_SPLIT);
}

/** Forecast readings pinned to the year's sky. On unless KIAROS_FORECASTS=false. */
export function isForecastsEnabled(): boolean {
  const value = process.env.KIAROS_FORECASTS;
  if (value === undefined || value.trim() === "") return true;
  return enabled(value);
}

/** Letters sealed until a sky returns. Off until migration 0086 is applied: set KIAROS_SEALED_LETTERS=true. */
export function isSealedLettersEnabled(): boolean {
  return enabled(process.env.KIAROS_SEALED_LETTERS);
}
