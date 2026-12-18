# Kiaros — Technical Wiki (Internal Only)

> Not for public/user-facing use. First written from a live code read on 2026-07-01 (schema at migration
> 0025+). **Updated 2026-12-02**: §2–§8 carry dated status notes where the July findings have changed, and
> **§14 covers everything added since July** (migrations 0026–0063, switches, scheduled jobs, new modules).
> Git history on `main` starts 2026-10-21, so July–October work is documented from the code itself.

## Forecasts and connected insights · December 2026 branch update

See the [page index](guide/README.md) and [local setup](forecasts.md). Apply migrations 0071–0081 in order. These features use authenticated Supabase reads with owner policies. No new model, cron job or YouTube key is needed for the manual flow.

| Area | Implementation and data |
| --- | --- |
| Forecast library | 0071 creates channel bookmarks and attributed forecasts. The actions in app/(app)/forecasts use planner access for writes and allow removal. |
| Connections | 0072–0075 migrate links, restrict visibility, store discovery preferences and add constellations. Keep the catalogue and entitlement checks in sync with [Connections](connections.md). |
| Studies | 0076 stores questions as moments. Observations remain separate. See [Research](research.md). |
| Reviews | 0077 adds outcome and reviewed_on to forecasts. The record_forecast_review trigger maintains private, cascading forecast_reviews in the same transaction. Existing text has a null review date. Clearing the current review via the explicit clear action erases its history. |
| Today and Insights | ForecastToday reads scheduling metadata without private text. lib/forecasts/reviews.ts derives reminder dates and status from the planner date. |
| Comparison | /forecasts/compare uses day and span with optional repeated pick IDs. lib/forecasts/compare.ts intersects picks with the owner’s overlapping forecasts before comparing tags and links. Coverage counts, life records and chart contacts stay period-wide. day-sky.ts computes the selected interval in memory. Confirmed suggestions use updateConnections. |

Run `node --import tsx --test lib/forecasts/model.test.ts lib/forecasts/reviews.test.ts lib/forecasts/compare.test.ts lib/connections/model.test.ts lib/connections/discoveries.test.ts lib/studies/model.test.ts` and `npx tsc --noEmit`. Follow the [practice walkthrough](guide/README.md) with temporary local records. Keep this table and the page guides current when changing storage, interpretation or permissions.

> Not for public/user-facing use. Written from a live code read on 2026-07-01 (schema at migration 0025+,
> branch `main`). Verifies/corrects claims in `PRODUCT_BIBLE.md` and `CLAUDE.md` where they've drifted.
> Companion doc: [wiki-end-user.md](./wiki-end-user.md).

---

## 1. Stack Recap

Next.js 15 (App Router) · TypeScript · Tailwind · Clerk (auth) · Supabase/Postgres+RLS (data) · Anthropic
SDK direct via Vercel AI SDK (`generateText`/`streamText`, no AI Gateway) · `astronomia` (ephemeris) ·
shadcn/ui · Recharts (Phase 7, not yet used) · `@dnd-kit/sortable` (Phase 2, not yet used).

Route groups: `(onboarding)`, `(auth)`, `(app)`, `(admin)`, plus ungrouped public routes (`/`, `/pricing`,
`/contact`, `/privacy`, `/terms`, `/activate`, `/purchase`).

---

## 2. ⚠️ Urgent / Time-Sensitive Findings

### 2.1 Ascendant calculation bug — fixed in working tree, not yet applied to existing data

> **Status 2026-12-02:** the fix is committed (`lib/ephemeris/astronomia-adapter.ts`).
> `scripts/recompute-all-charts.ts` is in the repo; `scripts/backfill-house-cusps.ts` has been removed.
> Whether `recompute-all-charts.ts --apply` ran against production is still not recorded anywhere.

`lib/ephemeris/astronomia-adapter.ts` (currently **uncommitted**) fixes a real bug: both
`computePlacidusCusps` and `computeNatalChart` were computing the **Descendant** where the **Ascendant** was
expected (an `atan2(...)` off by 180°). The fix adds `+ 180`; comments in the diff cite verification against
a reference chart (MC exact, ASC previously 180° off) and against astro-charts.com (all 12 Placidus cusps
now within 0.01°). A second, related fix corrects the Placidus "below horizon" semi-arc formula.

**Blast radius:** every existing user's stored `natal_chart` (rising sign, ascendant longitude, and any
non-whole-sign house cusps) is wrong until recomputed. Blueprints already generated have the wrong Ascendant
baked permanently into their `astrological_context` — there's no backfill path for blueprint *content*
itself, only the profile's cached chart.

**Two new untracked scripts exist to address this:**
- `scripts/recompute-all-charts.ts` — unconditional recompute of `natal_chart` for every profile with birth
  data. This is the actual fix for the Ascendant bug. Dry-run by default; needs `--apply`.
- `scripts/backfill-house-cusps.ts` — narrower, addresses a separate earlier issue (migration 0026 defaulted
  `house_system` to `'porphyry'` on existing rows without recomputing charts). Only touches rows where
  `house_system` is set and mismatched. Also dry-run by default.

**Open questions for the founder (unresolved as of this writing):**
1. Has `recompute-all-charts.ts --apply` been run against production yet?
2. Is `backfill-house-cusps.ts` now redundant given `recompute-all-charts.ts` is unconditional and broader —
   should it just be deleted, or is there a reason to run both in a specific order?
3. `ephemeris_cache` (which embeds natal-chart-derived transit/house placements) is not touched by either
   script — does it need separate invalidation?

### 2.2 Default house system silently changed: Whole Sign → Placidus

> **Status 2026-12-02: resolved.** The null-fallback is `'whole_sign'` again in both
> `lib/ai/blueprint-generator.ts` and `app/api/profile/route.ts`, matching CLAUDE.md and the Product Bible.

Same uncommitted diff changes the default house system everywhere it's referenced:
`computeNatalChart`'s default param, `blueprint-generator.ts`'s null-fallback, and `app/api/profile/route.ts`
PATCH's null-fallback (previously `"porphyry"`, now `"placidus"`). This directly contradicts
`CLAUDE.md`'s "Phase 3 Ephemeris Decisions" memory entry, which documents Whole Sign as the validated
default (2026-05-10). **This reads like a change that rode in alongside the Ascendant fix rather than a
deliberate product decision — confirm with the founder before treating it as final, and update CLAUDE.md
either way.**

### 2.3 Quarterly Reviews Q2 polish — RESOLVED, contrary to initial concern

`feature/warm-almanac-year` (the branch containing the streaming-reflection + stats-delta work from
`docs/handoff-2026-05-19-quarterly-reviews-polish.md`) **is merged into `main`** via merge commit `353387c`,
and local `main` matches `origin/main`. The Q2 review polish is live in production. (CLAUDE.md's gap note
about "Quarterly Reviews Q2 polish" should be re-verified against the actual UI/user experience, not just
assumed outstanding — the code is there.)

### 2.4 CLAUDE.md gap claim is stale: `area_goals` IS wired into the Oracle prompt

`app/api/oracle/chat/route.ts` (lines ~98-103, 169-186) queries `area_goals` directly, and
`buildLayer5()` in `lib/ai/oracle-system-prompt.ts` (lines ~527-538) renders itemized area goals into the
system prompt. This half of the CLAUDE.md gap ("Areas → Oracle wiring") is done. The other half — `area_goals`
feeding **Quarterly Review activity stats** — is confirmed still **not** done (see §9.3).

---

## 3. Ephemeris & Natal Chart

**Files:** `lib/ephemeris/astronomia-adapter.ts`, `lib/ephemeris/index.ts` (year ephemeris + transit calc),
`lib/astrology/**`.

**Core pipeline:** birth date/time/location → `astronomia`-based planetary longitude calc → house cusp calc
(Whole Sign / Porphyry / Placidus, user-selectable) → aspect calc → cached on `user_profiles.natal_chart`
(JSONB). Year-long transit data is precomputed once per user per plan year and cached in `ephemeris_cache`
(a `YearEphemeris` blob, one row per day of the year) — most features read from this cache rather than
recomputing ephemeris on every request.

No dedicated test suite for cusp math was found — verification is manual (code comments referencing one
reference chart + astro-charts.com cross-check). Regression risk on future ephemeris changes is real; worth
flagging for anyone touching `astronomia-adapter.ts`.

---

## 4. Blueprint Generation

**Files:** `app/api/blueprint/generate/route.ts`, `lib/ai/blueprint-generator.ts`,
`lib/ai/blueprint-system-prompt.ts`, `app/(app)/blueprint/**`.

**Pipeline:**
1. `POST /api/blueprint/generate` — looks up profile, computes `version = MAX(version)+1` per
   user+plan_year (confirmed matches CLAUDE.md convention), inserts a `status: 'generating'` row.
2. Fires `after(() => runBlueprintGeneration(...))` — work continues after the HTTP response returns
   (`maxDuration = 300` on the route).
3. `runBlueprintGeneration`: loads profile + goals + journal patterns + Oracle planner-flagged captures →
   loads/computes natal chart → loads/computes Human Design (skipped if birth time unknown) → loads/computes
   year ephemeris & transits → assembles prompt → `generateText` via Vercel AI SDK, model
   **`claude-sonnet-4-6`** (fixed string; note the hyphenated slug, was previously a typo'd `4.6` — fixed in
   commit `a701ac9`), `temperature: 0.7`, `maxOutputTokens: 16000`, 290s internal abort.
4. Strips markdown fences, `JSON.parse`s, validates coverage (4 quarters / 12 months / full 52-week
   coverage) — `validateFullYearBlueprint` was recently loosened (commit `12043fe`) from exact
   `YYYY-01-01`/`YYYY-12-31` boundary equality to a coverage + ±6-day plausibility check, since ISO
   Monday-anchored week generation doesn't land on exact date boundaries.
5. Writes to `blueprints`, sets `onboarding_completed_at` only on success.

**Admin regeneration:** `app/api/admin/users/[userId]/regenerate-blueprint/route.ts` follows the identical
versioning convention; polled by `RegenerateBlueprintButton.tsx` every 8s (20-min timeout) against
`GET /api/admin/blueprint/[blueprintId]`, then `router.refresh()`s the admin table.

**Year rollover:** `app/(app)/renewing/page.tsx` (client) — `app/(app)/layout.tsx` compares
`profile.plan_year` to the current calendar year and redirects here when behind. POSTs a rollover endpoint,
then polls blueprint status every 8s (10-min timeout), functionally parallel to the onboarding generation
screen but for returning users.

---

## 5. Human Design

**Files:** `app/(app)/human-design/page.tsx` (server component, no dedicated API route — all computation
inline), `lib/human-design.ts`, `lib/ephemeris/human-design/{design-chart,gate-wheel,bodygraph,gene-keys}.ts`.

Reuses core ephemeris primitives (`getSunLongitude`, `getDailyLongitudes`, `birthLocalToUTC`, `msToJDE`)
from the astrology adapter, but applies its own 64-gate Rave Mandala wheel (anchored at 302.25°, calibrated
against Ra Uru Hu's own chart via MyBodyGraph) and its own true-lunar-node calculation (Meeus 47.7, distinct
from whatever the astrology side uses). Two chart sets computed: Personality (birth-moment longitudes) and
Design (moment Sun was exactly 88° before natal Sun, solved via Newton iteration).

**Data model:** single JSONB column `user_profiles.human_design` (migration `0014_human_design.sql`) —
stores the full computed payload, not just inputs. `HUMAN_DESIGN_METHODOLOGY_VERSION = 1`; stale/mismatched
charts recompute lazily on page read via `createAdminSupabase()` (service-role, appropriate for a system
recompute path).

**Gene Keys:** only 4 of 11 documented spheres implemented (Life's Work, Evolution, Radiance, Purpose) —
even "Attraction" (often considered the 5th core sphere) is absent, not just the CLAUDE.md-listed
IQ/EQ/SQ/Core/Culture/Vocation. `gene-keys.ts`'s own doc comment states this explicitly.

**Accuracy caveat worth preserving in any future docs:** `gate-wheel.ts` self-documents as needing validation
against MyBodyGraph/Jovian Archive "before the math is trusted for production prompt integration" — CLAUDE.md's
"HD math validated" means calibrated against *one* reference chart, not exhaustively verified.

---

## 6. Oracle / Stelloquy

**Files:** `app/api/oracle/chat/route.ts`, `lib/ai/oracle-system-prompt.ts`,
`components/oracle/OracleConversation.tsx`.

Model: `claude-sonnet-4-6` (`ORACLE_MODEL_ID`; the dotted `4.6` slug noted in July is gone).
`streamText` + `maxDuration = 60`, streamed via `toUIMessageStreamResponse()`, consumed client-side by
`useChat` (`@ai-sdk/react`).

**Prompt caching is 2 cache segments, not literally "4 layers"** (contrary to a loose reading of
`PRODUCT_BIBLE.md`'s "4-layer prompt caching" phrasing) — though the code's own comments describe up to 7
conceptual content layers folded into those 2 segments:
- **`cached` segment** (`providerOptions.anthropic.cacheControl: { type: 'ephemeral' }`): persona, chosen
  interpretive tradition, natal chart + aspects, Human Design bodygraph, Goals + Blueprint (current
  week/quarter theme).
- **`dynamic` segment** (uncached, per-request): today's live transits/moon phase, plus "Produced Context" —
  goal categories, itemized `area_goals`, curriculum plans/sessions, tracker logs, journal entries, Oracle
  captures flagged `include_in_insights`, pattern insights, quarterly reviews.

**Usage limits found in code:** `ORACLE_MONTHLY_MESSAGE_LIMIT = 200`/month, `ORACLE_EXPLAIN_MONTHLY_LIMIT = 20`/month
for one-shot "Ask Oracle" deep links (`lib/ai/usage.ts`). No per-conversation token/cost ceiling beyond the
monthly message gate.

**Memory (updated 2026-12-02):** with `KIAROS_RELEVANCE_MEMORY` on (confirmed on in production 2026-09-23),
journal entries are chosen by relevance to the latest question (`lib/journal/memory-retrieval.ts`, RPC
`recall_journal_memories`), with the newest allowed entries as fallback. Imported ChatGPT facts are recalled
separately (§14.6). Both re-check consent after ranking. Sources go back in the `X-Kairos-Memory-Sources` and
`X-Kairos-Imported-Memory-Sources` response headers. The side panel (`lib/oracle/holding.ts`) names the
conversation's recurring themes.

**Captures:** `POST /api/oracle/captures` inserts into `oracle_captures`, fires `tagCaptureInBackground` via
`after()` — async, non-blocking.

**Topic extraction:** `lib/ai/capture-topic-extractor.ts`, model `claude-haiku-4-5`, structured output via
zod schema (`Output.object`), `maxOutputTokens: 600`. Extracts 5 axes (themes, natal_aspects, transit_aspects,
hd_elements, moods) with confidence scores; only ≥0.7 confidence tags are persisted to `capture_topics`.

**Insights map:** `GET /api/insights/map` reads all `capture_topics`, groups by `capture_id`, builds one node
per unique `(kind,label)` pair (count = frequency) and an edge per co-occurring pair within a capture (weight
= co-occurrence count). Rendered as the mind map star chart by `components/insights/StarChart.tsx`.

**Correction needed in `PRODUCT_BIBLE.md`:** it describes graph nodes as "captures" — the actual
implementation's nodes are **topics/tags**, not captures. Edges connect topics, not capture records. Worth
fixing in the Bible.

---

## 7. Cosmic Calendar, Today Dashboard, "Almanac"

**Files:** `app/(app)/year/page.tsx` (single file, dispatches by `?view=` query param to
`YearChartView`/`MonthChartView`/`WeekChartView`/`QuarterReviewView`), `app/(app)/today/page.tsx`,
`lib/today/**`, `lib/year/**`, `components/almanac/**`.

**Today dashboard** (`app/(app)/today/page.tsx`) is a Server Component; loads profile then in parallel calls
`lib/today/get-*` helpers (`getActiveTransits`, `getJournalStreak`, `getTodayIntention`, `getTodayCurriculum`,
`getSkyNow`, `getLifeArc`, `getJupiterSeason`). `getTodayContext()` computes today's Sun/Moon
position/sign/phase and the 7-day strip via direct ephemeris math (no DB call), pinned to `America/New_York`.
`getActiveTransits` reads the cached `ephemeris_cache` row for the year (not a live astronomical call per
request), calls `buildSkyTimeline` (shared with the Human Design module), filters to active transits, splits
into `current` (Moon–Jupiter) vs `lifetime` (Saturn–Pluto) by rarity.

**Journal quick-entry** (`app/(app)/today/actions.ts`, `'use server'` action `saveLineForToday`) inserts into
`journal_entries` + `journal_entry_sky` + `journal_entry_aspects`, triggers `refresh_user_pattern_insight`
RPC calls, `revalidatePath('/today')`.

**Year page** shares one `loadYearData()` across all four tabs — resolves profile, current blueprint,
`ephemeris_cache`, `curriculum_sessions`. Month view additionally queries `journal_entries` (day markers) and
`month_briefs`; Sabian symbol is computed from today's Sun degree if the displayed month contains today, else
the 15th of that month (an implicit, undocumented convention).

**Month Briefs:** `app/api/month-brief/route.ts` (`maxDuration = 90`) → `lib/ai/month-brief-generator.ts`.
Cache-checks `month_briefs` (unique on `user_id, plan_year, month`); on miss/force, gathers profile,
blueprint, pattern insights, planner-flagged Oracle captures, curriculum sessions, prior month's brief, most
recent completed quarterly review, calls `claude-sonnet-4-6` (temp 0.75, max 700 output tokens). Client panel
(`MonthBriefPanel.tsx`) supports regen (blocked if pinned), direct text edit (bypasses AI), and pin toggle —
same route, different request body shapes.

**"Almanac" is not a feature or route** — it's a shared presentational design-system module
(`components/almanac/`: Frame, Kicker, Seal, Divider, Stat, StarField, MoonGlyph, EphemerisWheel, color/font
tokens), imported by Today and Year/Calendar. If any doc implies it's a user-facing page, that's inaccurate.

**Year Unwrapped (updated 2026-12-02):** now built as the yearly reflection (`/year/unwrapped`, or
`/journal/look-back?view=year` with `NEXT_PUBLIC_IA_JOURNAL`) — see §14.4. The Recharts charts are not.

**`/dashboard` (updated 2026-12-02):** removed. `app/page.tsx` now redirects signed-in members to `/insights`.

---

## 8. Daily Tracker & Journal

> **Status 2026-12-02:** the Daily Tracker below is **not in the code** — no `/tracker` route, no tracker API,
> nothing reads or writes `tracker_metrics`. `daily_logs` is now written by the daily check-in on Today
> (§14.4). The Journal notes below still hold, with consent and memory changes in §14.5.

**Files:** `app/(app)/tracker/**`, `app/api/tracker/**`, `app/(app)/journal/**`, `app/api/journal/**`,
`lib/journal/intelligence.ts`, `lib/ai/journal-insight-synthesis.ts`.

**Tracker:** pure CRUD, no AI. `app/api/tracker/logs/route.ts` upserts `daily_logs` keyed on
`(user_id, log_date)`, stamps `lunar_phase`/`lunar_sign` from the cached `ephemeris_cache` and (if
`cycle_enabled`) computes `cycle_phase` arithmetically from `cycle_entries.period_start`. User-defined
metrics live in `tracker_metrics` (label, `data_type`, `config` JSON). **Confirmed write-only**: lunar/cycle
data is stamped onto every log row but no tracker UI component currently renders it — it's captured for later
cross-referencing (e.g. by Oracle context) but not surfaced on the Tracker page itself.

**Journal:** `POST /api/journal` validates with zod, upserts `journal_entries`, writes
`journal_entry_sky` (one row, sky summary) and `journal_entry_aspects` (one row per active transit) via
builder functions in `lib/journal/intelligence.ts`. Fires `getPatternRefreshTargets()` per entry → Postgres
RPC `refresh_user_pattern_insight()` (defined in migration `0012_journal_intelligence.sql`) per matching
pattern key.

**Pattern insights are rule-based SQL, not AI**, at the aggregation layer: `refresh_user_pattern_insight`
counts matching entries, computes `confidence = LEAST(1.00, sample_size / 5.0)`, writes a templated fallback
summary, upserts `user_pattern_insights` (unique on `user_id, pattern_type, pattern_key`).

**AI synthesis is a separate, optional layer on top** — `lib/ai/journal-insight-synthesis.ts` (note: lives
under `lib/ai/`, not `lib/journal/`, which is a minor CLAUDE.md-convention deviation worth flagging, not
necessarily fixing). Model `claude-haiku-4-5`, `maxOutputTokens: 220`, temp 0.6, 3 voice presets +
free-text custom voice (`user_settings.journal_insight_voice(_label)`). `regenerateAllForUser` runs
concurrency-5 via a manual work-stealing loop inside `after()` (202 response, `maxDuration = 300`).
`/api/journal/insights/status` is polled every 3s to drive the "Synthesising… N of M ready" banner.

**Confirmed gap:** AI synthesis does **not** regenerate automatically when a new journal entry updates a
pattern's `sample_size`/`evidence` — it only regenerates when the user explicitly hits "Save & apply to all"
in the Voice panel. A pattern card can show a stale AI summary next to a grown sample size. Unclear if
intentional (cost control) or an oversight — worth a founder call.

---

## 9. Curriculum, Areas + Goals, Quarterly Reviews

**Files:** `app/(app)/curriculum/**`, `app/api/curriculum/**`, `lib/ai/curriculum-session-generator.ts`,
`app/(app)/areas/[slug]/**`, `lib/areas.ts`, `app/api/areas/**`, `lib/reviews/save-review.ts`,
`lib/ai/quarterly-review-generator.ts`, `lib/ai/quarterly-review-system-prompt.ts`,
`app/api/quarterly-review/**`.

**Curriculum:** `POST /api/curriculum/generate` streams SSE progress (`analyzing`/`generating`/`saving`)
while Claude builds a plan (`curriculum_plans.curriculum`, JSON draft of weeks/sessions);
`POST /api/curriculum/detect` checks whether a prompt actually describes two separate courses. Session
content generated on demand (`POST /api/curriculum/[id]/sessions/[week]/[order]/generate`, cache-checked
against `curriculum_session_content` unless `?force=1`). Completion
(`PATCH .../complete`) upserts `curriculum_session_progress` and, if the plan is approved, best-effort syncs
`curriculum_sessions.status` so calendar/Today stay consistent.

**Areas + Goals:** `AREA_DEFINITIONS` (static config in `lib/areas.ts`) maps each area to primary/secondary
houses, energy mode, support strategies. Helpers cross-reference blueprint weeks/months against house
rulership to build the year narrative and timing windows. `area_goals` table (migration 0020):
`user_id, category_id, title, description, status, target_label, linked_week_number, sort_order`.

**Quarterly Reviews:** `saveQuarterlyReview()` upserts `quarterly_reviews` (onConflict
`user_id,plan_year,quarter`); `updateQuarterlyReviewSynthesis()` writes `ai_summary` + `stats_snapshot`
after. AI generation: `claude-sonnet-4-6`, temp 0.75, 600 max output tokens (streaming variant uses
`streamText().toTextStreamResponse()`, persists `onFinish`). `loadQuarterlyReviewPromptBundle()` pulls
profile, latest ready blueprint, pattern insights, quarter-scoped counts from `daily_logs`/`journal_entries`/
`oracle_captures`/`curriculum_sessions`, and the prior quarter's completed review. Delta-vs-prior-quarter is
computed **client-side** in `QuarterReviewPanel.tsx` by simple subtraction against a server-loaded prior
`stats_snapshot`.

### 9.3 Confirmed: `area_goals` still NOT wired into Quarterly Review stats

Grep confirms `area_goals` is used only in the Oracle chat route and the Areas UI/API — `statsSnapshot` in
`quarterly-review-generator.ts` only pulls `daily_logs`/`journal_entries`/`oracle_captures`/
`curriculum_sessions` counts. No goals-completed count, no area-goal status breakdown. This matches CLAUDE.md
and is a real, current gap (not touched by the 05-19 QR polish work, which explicitly lists this as a
still-open item).

**Other gaps confirmed from `docs/handoff-2026-05-19-quarterly-reviews-polish.md`** (still accurate as of this
read): Year Unwrapped is a 404 stub (Recharts not installed); 12 Sabian fallback interpretations intentionally
left blank pending a source PDF (deliberate, not a bug); Journal Intelligence pattern data computed but no
dedicated user-facing surface beyond `/journal/insights`; `/oracle` deprecation (in favor of some other entry
point?) deferred — worth clarifying what this means with the founder.

---

## 10. Onboarding, Auth, Commerce

**Files:** `app/(onboarding)/onboarding/**` (page.tsx, tradition, goals, study-focus, year-focus, cycle,
theme, generating), `app/(auth)/**` (Clerk), `app/api/onboarding/**`, `app/activate/**`,
`app/api/activate/{claim,complete}/route.ts`, `app/pricing/**`, `app/purchase/success/**`,
`app/api/commerce/**`, `lib/commerce/{config,entitlements,activation,etsy-mapping,stripe,
marketplace-orders,access}.ts`, `app/api/webhooks/{clerk,stripe}/route.ts`.

**Onboarding steps map to profile columns directly** — each step `PATCH`es `/api/profile` incrementally.
Step numbering in code comments doesn't always match a clean 1-6 (goals/study-focus ordering looked
inconsistent to one research pass) — not a functional bug, just worth a naming pass if step numbers ever
show up in user-facing copy.

**Blueprint generation trigger:** theme step (last step) redirects to `/onboarding/generating`, which
`POST`s `/api/blueprint/generate` and polls `/api/blueprint/status` every 8s (10-min timeout).

**Entitlement resolution:** `resolveUserAccess(entitlements[])` → `UserAccessSnapshot`
(`hasPlannerAccess`, `hasReadOnlyPlannerAccess`, `hasOracleAccess`). Per-entitlement state
(`resolveEntitlementAccessState`): `revoked` if marked; `active` if `today ∈ [starts_at, ends_at]`; past
`ends_at` → `read_only` if `access_plan = 'yearly'` (permanent), else `expired`. This is confirmed
intentional: annual purchasers keep lifetime read access as a loyalty mechanic; monthly subscribers lose
access entirely on lapse.

**Key tables:** `user_profiles`, `product_entitlements`, `marketplace_orders` (Etsy, imported via an
external N8N workflow hitting `/api/commerce/etsy-ingest`), `activation_claims` (7-day expiry tokens),
`direct_purchase_orders` (Stripe), `loyalty_rewards`.

**Stripe:** Both monthly and annual direct purchases are now `mode: "subscription"`. Monthly uses
`recurring.interval: "month"`; annual uses `recurring.interval: "year"`. Annual subscriptions extend
entitlements by 365 days on each renewal (detected via `invoice.payment_succeeded` with
`billing_reason: "subscription_cycle"`). When an annual subscription is canceled (`cancel_at_period_end`),
access continues through the paid period, then transitions to read-only. Legacy one-time annual purchases
(before 2026-09-24) remain as one-time payments. Etsy annual purchases remain one-time. Webhook
(`checkout.session.completed`, `invoice.payment_succeeded/failed`, `customer.subscription.updated/deleted`)
syncs `product_entitlements`.

**Etsy tier inference** (`lib/commerce/etsy-mapping.ts`): matches listing ID env vars first, then SKU env
vars, then falls back to checking whether listing text contains "oracle", finally defaults to base "planner"
tier.

**Access gate:** `requireActivePlannerAccess(clerkUserId)` — 403s writes when no active entitlement exists;
exempts users with Clerk `publicMetadata.isAdmin === true`.

**Open questions flagged by research (unresolved, worth asking the founder):**
- Is cycle-tracking data (collected at onboarding step 5) actually consumed anywhere downstream (blueprint
  prompt, Oracle context, tracker display) beyond the raw `cycle_phase` stamp on tracker logs? No consumer
  was found in this pass.
- How/when are `loyalty_rewards` (status `pending`) actually redeemed at the next renewal — no code path
  found for "delivering" them.
- `Clerk publicMetadata.isAdmin` — confirmed set manually via Clerk dashboard (no in-app admin-granting UI
  found); worth documenting the process somewhere if it isn't already.

---

## 11. Admin Console & Settings

**Files:** `app/(admin)/admin/{page,users,sources,imports,published,drafts,mapping,commerce,feedback}/
page.tsx`, `app/(admin)/layout.tsx`, 15 routes under `app/api/admin/**`, `lib/admin/**`,
`app/(app)/settings/page.tsx`, `app/api/profile/route.ts`.

**Auth gating — confirmed fully consistent** across all 15 admin API routes + the layout:
```ts
const user = await currentUser();
if (!user || user.publicMetadata?.isAdmin !== true) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```
Zero remaining references to the old, broken `isAdminSession(sessionClaims)` helper — commit `02c5377`'s
fix is fully applied with no stragglers.

**Admin console covers:** Users (table + regenerate-blueprint action), Sources/Imports/Drafts/Published/
Mapping (AI content-import pipeline: register sources → run imports → review AI-drafted "cards" → approve/
reject into published content → house/theme mapping), Commerce (manual order entry + Etsy order import),
Feedback review. Root `/admin` redirects to `/admin/sources`.

**`app/api/profile/route.ts` diff (uncommitted):** one-line change — the fallback default house system used
only when recomputing a chart server-side with `profile.house_system` null, changed `"porphyry"` →
`"placidus"`. Consistent with the broader default-house-system change in §2.2; does not touch the Settings
UI's own defaults (those come from `TRADITION_HOUSE_DEFAULTS`, tradition-driven).

**Nothing mocked found** in admin or settings — no TODO/mock/placeholder markers; regenerate-blueprint, card
approval, and settings save/billing-portal all call real Supabase/Clerk/Stripe integrations.

---

## 12. Cross-Feature Data Map

| Table | Written by | Read by |
|---|---|---|
| `user_profiles` | Onboarding, Settings, Clerk webhook | nearly everything |
| `blueprints` | Blueprint generator, Admin regen | Blueprint page, Calendar, Today, Areas, Month Briefs, QR, Oracle prompt |
| `ephemeris_cache` | Year ephemeris precompute (per user/year) | Today, Tracker, Journal, Calendar, Human Design (`buildSkyTimeline`) |
| `natal_chart` (on `user_profiles`) | Onboarding, recompute scripts, profile PATCH | Blueprint gen, Oracle prompt, Human Design, Areas |
| `human_design` (on `user_profiles`) | HD page (lazy compute) | HD page, Oracle prompt |
| `journal_entries` + `journal_entry_sky/aspects` | Journal, Today quick-entry | Journal UI, Pattern Insights RPC, Oracle "Produced Context", Month Briefs, QR stats |
| `daily_logs` | Tracker | Tracker UI, Oracle context, QR stats |
| `user_pattern_insights` | SQL RPC (rule-based) + AI synthesis layer | Journal Insights UI, Month Briefs, Oracle context, QR prompt |
| `oracle_captures` + `capture_topics` | Oracle chat, topic extractor | Insights map, Month Briefs (planner-flagged), QR stats, Oracle "Produced Context" |
| `area_goals` | Areas UI | Areas UI, Oracle prompt (NOT QR stats — confirmed gap) |
| `curriculum_plans/sessions/session_progress/session_content` | Curriculum | Curriculum UI, Today, Calendar, QR stats |
| `quarterly_reviews` | Quarterly Review save/synthesis | QR UI, Month Briefs (prior review reference) |
| `month_briefs` | Month Brief generator | Calendar month view |
| `product_entitlements` | Stripe webhook, Etsy activation, Admin commerce | Access gate everywhere |

---

## 13. Consolidated Open Questions For The Founder

> **Status 2026-12-02:** #3 is resolved (Whole Sign is the default again) and #8 is resolved (`/dashboard` was
> removed). #5 still stands: cycle data is unused, and five-screen onboarding drops the step. New questions
> are in §14.9.

1. Has `scripts/recompute-all-charts.ts --apply` run against production? (§2.1 — highest priority)
2. Is `scripts/backfill-house-cusps.ts` now redundant, or is there an intended run order? (§2.1)
3. Was the Whole Sign → Placidus default house system switch intentional, or should it revert? Either way,
   CLAUDE.md needs updating to match reality. (§2.2)
4. Is AI journal-insight synthesis supposed to regenerate automatically as new entries land, or is
   manual-only ("apply to all") intentional cost control? (§8)
5. Is cycle-tracking data meant to feed the blueprint prompt, Oracle context, or tracker display — currently
   it's collected and stamped but not visibly consumed anywhere. (§10)
6. How are `loyalty_rewards` actually redeemed at renewal — no code path found. (§10)
7. Should `PRODUCT_BIBLE.md` be corrected on: (a) Insights graph nodes = topics not captures (§6), (b) prompt
   caching = 2 segments not literally "4 layers" (§6), (c) Whole Sign vs Placidus default (§2.2)?
8. Is `/dashboard` (separate from `/today`) still in active use anywhere, or is `DashboardOverview.tsx`
   (1250 lines) dead weight worth removing? (§7)
9. What does "`/oracle` deprecation deferred" (noted in the 05-19 QR handoff) actually mean — is there a
   plan to replace the Oracle route/entry point? (§9.3)
10. Etsy/homepage marketing gaps — see `wiki-end-user.md` §18 for the full list (naming, under-sold features,
    stale pricing in `docs/etsy-listing-prep.md`, empty Privacy/Terms pages). None of these were changed;
    all need a founder decision before publishing new assets.

---

## 14. Added Since 2026-07-01 (updated 2026-12-02)

Read from the code on `main` (head `4640795`) plus branch `claude/youthful-pascal-xzgsby` for the ChatGPT
memory import. User-facing descriptions are in [wiki-end-user.md](./wiki-end-user.md).

### 14.1 Switches (feature flags)

All read in `lib/feature-flags.ts` (plus `lib/ia-*-flag.ts`). Production values were not checked for this
update; read them in Vercel before relying on one. Only `KIAROS_RELEVANCE_MEMORY=true` is recorded as
confirmed (roadmap, 2026-09-23).

| Switch | Turns on |
|---|---|
| `KIAROS_JOURNAL_CONSENT_V2` | Separate Insights / Stelloquy include switches per entry |
| `KIAROS_MEMORY_DEFAULTS` | Journal memory presets ("use my entries" / "choose each"). **On unless set to false** |
| `KIAROS_RELEVANCE_MEMORY` | Question-relevant journal recall in Stelloquy |
| `KIAROS_MEMORY_IMPORT` | ChatGPT memory import (paste-in), §14.6 |
| `KIAROS_PAID_SAMPLER` | $1 Stelloquy sampler (`/sampler`) |
| `KIAROS_MONTHLY_BLUEPRINT_WINDOW` | Monthly members see current week + next four |
| `KIAROS_PERIOD_REVIEW` / `NEXT_PUBLIC_KIAROS_PERIOD_REVIEW` | Month/quarter look backs and `/reviews` (Reviews needs the public one too) |
| `KIAROS_CALENDAR_DAY` | `/calendar` day view; `/planner` redirects into it |
| `NEXT_PUBLIC_IA_JOURNAL` | Journal tab row; `/reflections` and `/year/unwrapped` redirect to `/journal/look-back` |
| `NEXT_PUBLIC_IA_GOALS` | Areas + Curriculum as "Goals and study" |
| `NEXT_PUBLIC_IA_OVERLAYS` | Stelloquy tab, notice area, help feedback |
| `NEXT_PUBLIC_IA_SETTINGS` | Regrouped Settings |
| `NEXT_PUBLIC_IA_ONBOARDING5` | Five-screen onboarding (tradition preselected as Evolutionary, no cycle step) |
| `KIAROS_RETENTION_EMAILS_ENABLED` | Retention emails (must be exactly `true`) |
| `KIAROS_FUNNEL_EVENTS` | First-party funnel events |
| `KIAROS_META_CAPI` | Meta Conversions API |
| `KIAROS_PERSONALIZED_WEEK_EXPERIMENT` | Personalized free-week experiment |
| `KIAROS_ETSY_ARTIFACT_ADMIN` / `_PERSISTENCE` / `_REAL_INTAKE` | Etsy artifact admin, durable storage, real intake (gated; see roadmap) |
| `ONE_TIME_ANNUAL_ROLLS_FORWARD` | One-time and Etsy annual access follows the subscriber window instead of its purchased year |

### 14.2 Scheduled jobs (`vercel.json`)

| Path | UTC | Does |
|---|---|---|
| `/api/cron/emails` | 13:00 daily | Retention emails (when switched on) and sky cycle emails (`lib/email/send-*.ts`) |
| `/api/cron/reflections` | 13:15 daily | Prepares due reflections, including missed periods (`lib/reflections/schedule.ts`) |

### 14.3 Migrations 0026–0063

| # | What |
|---|---|
| 0026–0028 | Tradition + house system on profiles, feedback table, tradition per blueprint; defaults removed so no one carries a tradition they didn't choose |
| 0029 | Jupiter season read cache on `user_settings` |
| 0030, 0033 | `plan_items`; times of day and a link to `area_goals` |
| 0031 | `marketing_consent` on profiles |
| 0032 | Pausing a course |
| 0034 | Planner location override (`planner_lat/lng/tz`) |
| 0035 | Free week preview: `preview_access` (7 days), `profile_setup_completed_at` |
| 0036 | `retention_email_log`, `last_seen_at` |
| 0037 | `oracle_captures.thread_messages`, `tradition` |
| 0038, 0051 | `first_party_funnel_events`, field notes submit event |
| 0039–0041 | Journal consent: `include_in_insights` / `include_in_stelloquy`, audit table, pattern layer rebuilt from consented entries only |
| 0043 | Raw Blueprint rows server-only; monthly access is a projection (`lib/blueprint/access-projection.ts`) |
| 0045–0046 | Etsy artifact fulfillment tables (`artifact_*`), natal report package |
| 0047, 0055, 0056 | Reflections tables; weekly reflections; automatic preparation on by default for everyone |
| 0048 | `stelloquy_sampler_purchases` (one per account, 3 credits, no entitlement row) |
| 0049 | Journal memory defaults on `user_settings` |
| 0050 | Revoked anon/authenticated EXECUTE on SECURITY DEFINER functions (reconstructed from production) |
| 0052 | `period_reviews` |
| 0053, 0054 | `sky_cycle_reviews`; `sky_cycle_email_log` + opt-in on profiles |
| 0057 | `year_thresholds` |
| 0058 | `goal_year_choices` (carry / reshape / release for next year) |
| 0059 | `gift_purchases` |
| 0060 | `curriculum_plans.area_goal_id` |
| 0063 | `memory_imports`, `imported_memories`, RPC `recall_imported_memories` (applied 2026-12-02) |

**Migration history caution.** Production's history does not match `main`. It also holds
`0057_open_year_reflection`, `0060_correspondence_feed`, `0061_followed_forecasts` and
`0062_forecast_moment_takes` from branches not yet merged (`claude/sweet-lovelace-j341ed`,
`ccr-410419ea-go8x43`), and the 0045/0046 artifact migrations are applied even though their headers say not
to apply them remotely. There is no 0042 or 0044. Check `list_migrations` before choosing a number.

### 14.4 Insights, look backs, reflections, check-in, sky cycles

- **Landing page** is `/insights` (`app/page.tsx`); `lib/insights/load-home.ts`, `new-member-sky.ts`,
  `pattern-sky.ts`. No AI on the home page.
- **Daily check-in** — `components/today/TodayCheckIn.tsx`, `lib/today/check-in.ts`, one `daily_logs` row
  per member per day in the planner timezone. A journal entry takes the day's mood into
  `journal_entries.mood_tag`, and later check-ins update that day's entries.
- **Look backs** (`lib/period-review/`, `period_reviews`, Sonnet) for months, quarters and sky cycles;
  **Reflections** (`lib/reflections/`, `reflection_reports`, Sonnet + Haiku) for weeks, months, quarters
  and years. Every reflection carries a sky reading (`lib/reflections/sky-reading.ts`). One `isLived` rule
  (`lib/reflections/report-schema.ts`). Cross-period data is limited to names, counts and dates
  (`lib/period-review/returning-threads.ts`).
- **Patterns** constellations and year strips (`lib/insights/pattern-sky.ts`); slow and always-on skies are
  excluded. **Under each moon**: `lib/insights/check-in-rhythms.ts`, no AI.
- **Mind map** star chart: `components/insights/StarChart.tsx`, `lib/insights/star-chart.ts`.
- **Sky cycles** (`lib/sky-cycles/`): detection is pure over a daily longitude series (`detect.ts`) —
  retrogrades Mercury–Pluto, eclipse seasons by node distance (18° solar, 12° lunar, grouped within 20
  days), slow ingresses Jupiter–Pluto, seasons, and personal slow transits. `turns.ts` drives the
  "sky turned today" popup; `email-selection.ts` caps an email at four items, personal first.
- **Year anchors** for the Blueprint (`lib/blueprint/year-anchors.ts`): eclipses via astronomia's Meeus
  ch. 54 module (checked against 2024–2027; one known miss, the faint 2027-07-18 lunar eclipse) and the
  annual profection with Lord of the Year. Computed server-side, so existing Blueprints show them.

### 14.5 Journal, planner, curriculum, turn of the year, commerce

- **Journal consent and memory** — two switches per entry; presets in `lib/journal/memory-defaults.ts`;
  bulk "include past entries" in `lib/journal/past-entries-consent.ts`; changes audited in
  `journal_entry_consent_audit`. Entry context (area, week, theme) is saved inside `transit_context`
  (`lib/journal/entry-context.ts`). `?date=`, `?prompt=` and `?ritual=1` open the composer pre-filled.
- **Planner** — `plan_items`, `/api/plan-items/*`. Import from text, URL or PDF (≤ 8 MB) via
  `lib/ai/plan-import-generator.ts` (Sonnet); `place` suggests times for unscheduled items
  (`lib/ai/plan-placement-generator.ts`).
- **Curriculum** — sky-aware scheduling (`lib/curriculum/schedule.ts`, `schedule-sky.ts`), learner context
  from Mercury and the 3rd/9th houses (`learner-context.ts`), course look back
  (`lib/ai/course-look-back-generator.ts`), course → goal link (`course-goal.ts`, tolerates the column
  being absent), approved courses fed into Blueprint generation (`lib/blueprint/courses-for-year.ts`).
- **Turn of the year** — look-ahead window Nov 1–30 in America/New_York (`lib/look-ahead/`); write ahead,
  December 1 roll for early writers, early renewal, monthly → yearly switch (`lib/season/turn-of-year.ts`,
  `/api/blueprint/write-ahead`, `/api/billing/renew`, `/api/billing/switch-to-yearly`); threshold flow
  (`lib/threshold/`, `/threshold`, `year_thresholds`). Nothing generates without the member choosing to.
- **Commerce** — gifts (`lib/commerce/gift*.ts`, `/gift`, `/gift/redeem`, entitlement source `gift`,
  closed on `charge.refunded`); sampler (`/sampler`, `stelloquy_sampler_purchases`); free week preview
  (`preview_access`, `/onboarding/generating-week`, `lib/ai/week-preview-generator.ts`). Prices unchanged:
  Planner $14/$140, Planner + Oracle $22/$220 (`lib/commerce/config.ts`).
- **Emails** — `lib/email/`: retention (`templates.ts`), sky cycles (with signed unsubscribe tokens), gifts.
- **Public** — `/guides` + four guides (`lib/marketing/guides-constants.ts`), `robots.txt`, `sitemap.xml`,
  `/field-notes`, `/stelloquy`.
- **Admin** — `/admin/metrics` (funnel and retention metrics from the roadmap), `/admin/artifacts/*`
  (Etsy artifact workflows: Star Origin, Year Ahead, Celestial Connection; gated).
- **Feature colours** — one per section in `components/almanac/feature-tones.ts`, applied by
  `FeatureToneScope` (see CLAUDE.md).

### 14.6 ChatGPT memory import (paste-in)

On branch `claude/youthful-pascal-xzgsby`, behind `KIAROS_MEMORY_IMPORT`. Migration 0063 is applied.

- **Flow:** `POST /api/memory-import/extract` → Haiku 4.5 splits pasted text into facts (category,
  sensitive). Nothing stored; capped at 20,000 characters in, 150 facts out, 10 extractions a month
  (`ai_usage` feature `memory_import`). `POST /api/memory-import` saves only the facts the member ticks.
  `GET`/`DELETE /api/memory-import` and `PATCH`/`DELETE /api/memory-import/[id]` manage them.
- **Access:** adding or switching a fact on needs active planner access with Stelloquy; listing, editing,
  switching off and deleting don't (`lib/memory-import/route-guard.ts`).
- **Storage:** `memory_imports` (one per import) and `imported_memories`, separate from `journal_entries` so
  they never touch reflections or patterns. RLS on, own-row reads only, writes through the service role.
  `occurred_on` / `date_precision` are reserved for a later dated import.
- **Recall:** `recall_imported_memories` (SECURITY DEFINER, service role only) → `lib/memory-import/recall.ts`
  → at most 2 facts, 900 characters, relevance ≥ 0.05, consent re-checked; labelled in the prompt as brought
  over from ChatGPT (`lib/ai/oracle-system-prompt.ts`). No recency fallback.
- **Tests:** `npm run test:memory-import`. Not yet verified in a browser or with a second account.

### 14.7 AI models in use (corrects §4 / §6 and the Product Bible table)

| Model | Used by |
|---|---|
| Sonnet 4.6 | Blueprint, Stelloquy chat and explain, month briefs, quarterly check-in, look backs, reflections, curriculum plans, course look back, plan import and placement, week preview, admin cards, Etsy artifact narratives |
| Haiku 4.5 | Capture topics, journal pattern voice, season read, Jupiter season, life arc, curriculum detector and sessions, reflections (alongside Sonnet), ChatGPT import |

Season read is Haiku, not Sonnet as the Product Bible says.

### 14.8 Data map additions

| Table | Written by | Read by |
|---|---|---|
| `daily_logs` | Today check-in | Patterns (Under each moon), reflections, look backs, Stelloquy, journal mood |
| `plan_items` | Planner, plan import | Today, Calendar, reflections |
| `reflection_*`, `period_reviews`, `sky_cycle_reviews` | Reflection cron/on request, look back modal | Reflections, Reviews, Today, Insights home |
| `sky_cycle_email_log`, `retention_email_log` | Email cron | Email cron (dedupe) |
| `year_thresholds`, `goal_year_choices` | Threshold, look-ahead goal review | Threshold, Blueprint generation |
| `gift_purchases` | Stripe webhook | Gift redeem |
| `stelloquy_sampler_purchases` | Stripe webhook | Stelloquy access |
| `preview_access` | Free week onboarding | Preview, conversion |
| `memory_imports`, `imported_memories` | ChatGPT import | Settings, Stelloquy recall |

### 14.9 Open questions added 2026-12-02

11. Which switches in §14.1 are on in production? Nothing in the repo records it.
12. Merge or renumber the branches that own production's `0057_open_year_reflection`,
    `0060_correspondence_feed`, `0061` and `0062`, so the repo matches production again.
13. Were the 0045/0046 artifact migrations meant to be in production, given their "do not apply remotely"
    headers?
14. Still open from July: has `recompute-all-charts.ts --apply` run in production (§2.1)?
