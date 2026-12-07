# Sky timing and almanac layer — build plan

**Status:** Phases 0, 1 and 2 (sky lines) committed; Phase 1b code written 2026-12-01 (uncommitted; migration 0062 (first numbered 0060) applied to production 2026-12-01; Prismarium side uncommitted on its feature branch). All twelve open decisions are settled on the recommendations (see "Decisions" below). Next: Phase 1b (feed), then the Phase 2 of-the-day strip.
**Mockup:** `docs/mockups/kairos-today-planner.html` (published: https://claude.ai/artifact/XRc6vGvRXsgs7qiwCzyvZT)
**Research:** `reports/Ritual timing scoring research.md` (scoring spec, sources, open questions) and `research_notes/Ritual timing scoring research/`

## What this is

Kairos began as an interactive, chart-aware take on the witches' almanac and datebook planners. This plan folds the almanac pieces into the screens Kairos already has. There is no new tab. It adds two things Kairos can't do yet:

1. **Almanac details on Today, Planner and Calendar:** void-of-course Moon, the current planetary hour, "good today for", colour/stone/herb of the day, sabbats, and personal moon events such as the lunar return.
2. **"Find a good time":** a timing engine that scores real sky windows for a task against the user's chart. It always returns Strongest, Soonest good and Tonight, then places the task on the Planner.

## Product rules for this work

- **Rituals stay in Kairos.** No "Build the full working in Prismarium" anywhere. A ritual placed on the Planner opens the existing journal ritual mode (`moonDayRitualEntryHref` pattern), not another paid product.
- **The one Prismarium link is the correspondences.** Colour, stone and herb of the day each show a one-line "why" inside Kairos, and link out to that entry in Prismarium for the full write-up. Prismarium's library is a paid feature, so this is the introduction.
- **No time-gating.** Tonight is always offered, cautions included. A void Moon or a weak window demotes a time, it never blocks or hides it.
- **Deterministic and explained.** Every score comes with up to four plain "why" lines that name their source tradition when traditions disagree. Scores show as words (Very supportive / Good / Workable), not numbers. Interpretation beyond that belongs to Stelloquy.
- **Prismarium is the single source of truth for correspondences.** Kairos receives them through a daily feed, so anything newly approved in Prismarium appears in Kairos without a Kairos release. Kairos shows a name and a short teaser, never the full narrative; the full entry stays in Prismarium behind its paywall.
- **Correspondences are picked for the moment.** They're chosen from the whole library to fit the day's sky, the user's chart, their goals, and the task being timed. They're never a fixed weekday list.

## What already exists (don't rebuild)

| Need | Already in Kairos |
|---|---|
| Moon phase and sign, sky wheel | `SkyBanner`, `SkyNow` (`lib/today/get-sky-now.ts`) |
| Week strip | `WeekRibbon` (`lib/today/get-today-context.ts`) |
| Transits to the natal chart | `ActiveTransits` (`lib/today/get-active-transits.ts`) |
| Energy windows, planetary hours | `lib/planetary/energy-windows.ts`, `computePlanetaryHourBands()` in `lib/planetary/planetary-hours.ts`, `RightNowCard`, Planner `EnergyWindowRail` / `PlanetaryHourRail` / `SkyTimingToggle` |
| Planet positions, retrogrades, moon phases | `lib/ephemeris/astronomia-adapter.ts` (`getDailyLongitudes`, `isPlanetRetrograde`, `getMoonPhasesForYear`) |
| Ingresses on the calendar | `components/calendar/WeekView.tsx` |
| New and full moon ritual prompt | `MoonDayRitualNudge` → journal in ritual mode |
| Timed tasks and placement | `plan_items` (`start_minute`, `duration_minutes`, `source`, migrations 0030/0033), `app/api/plan-items/place/route.ts` |
| User location for the day | `lib/planner/resolve-planner-location.ts` |
| Feature flags | `lib/feature-flags.ts` (env-driven) |
| Funnel events | `isFunnelEventsEnabled()` / analytics events route |

## Phases

Each phase ships behind its own flag and can be released on its own.

### Phase 0 — decisions and data (no UI)

1. **Make the open decisions below**, at least the four marked *needed for phase 1*.
2. **Agree the feed contract with Prismarium** (see Phase 1b): which categories go in, the teaser rule, and how cautions are marked. The contract is in `types/correspondence-feed.ts`. Prismarium's endpoint copies it in Phase 1b.
3. **Tag the timing intentions.** These are in `lib/timing/intentions.ts`, checked by `npm run test:timing-intentions`. Write `lib/timing/intentions.ts`: a starter set of about 12 task kinds (release, cleanse, begin, ask, money, love/mending, courage, study/writing, rest, creative, home, health routine). Each gets planet(s), polarity (increase / decrease), matter class and a source-tradition tag, per the report's mapping table. Keep the report's unverified rows (fertility, grief, justice and so on) out of v1.

### Phase 1 — sky primitives (lib only, tested)

Built 2026-12-01. These are pure functions, checked by `npm run test:sky-almanac` against fixtures for the week of 30 Nov 2026.

- **`lib/ephemeris/moon-events.ts`:** one module covering four functions.
  - `getVoidOfCourseWindows(start, end, { includeOuterPlanets })` uses the modern definition: last exact Ptolemaic aspect to the Sun through Saturn, then the next sign ingress. Each window carries its last aspect and the next sign, and a window that started before the range is returned whole. Lilly's definition isn't built yet.
  - `getMoonIngresses(start, end)` gives the times the Moon changes sign.
  - `getLunarReturns(natalMoonLon, start, end)` gives the times the Moon returns to the natal Moon.
  - `findMoonLongitudeCrossings` is the shared root-finder under all three.
  - Fixture times agree with a 5-minute brute-force scan to within about 4 minutes. Three months of 2026 come out inside the expected ~23% void share.
- **`lib/almanac/wheel-of-year.ts`:** `getSabbatsForYear(year, { hemisphere, timeZone })`, `getNextSabbat(fromDate, …)`, `hemisphereFromLatitude(lat)` and `sunIngressInstant(...)`. Solstices and equinoxes are the exact instants the Sun reaches the cardinal points, with local dates in the user's time zone (so the 2026 September equinox is 22 Sep in New York). The cross-quarter days are fixed dates. Southern names shift half a year.
- **`lib/almanac/good-for.ts`:** `getGoodFor({ phase, moonSign, dayRuler, voidWakingMinutes })` returns 3–4 tags and the task kinds the day favours. It also exports `moonPhaseDirection` (dark and full = within 12°), `SIGN_RULER` and `DAY_RULER`. A void covering 6 or more waking hours leads with "rest and routine".
- **Later (not v1):** eclipses (astronomia `eclipse` module or the NASA catalog), dignity tables (domicile/exaltation/detriment/fall only for v1, per the report), lunar mansions.

### Phase 1b — correspondence feed from Prismarium (two repos)

Prismarium already stores what Kairos needs:
- `correspondences` holds `id, slug, name, category, description` and a type.
- `entity_intentions` holds the intention links.
- `correspondence_relationships` holds the typed edges to planets, signs and elements.
- Each entry already has a stable address: `/graph?type=correspondences&focus=<id>`.

**In Prismarium (`C:\Projects\Digital-Grimoire`):**
- Add `GET /api/feeds/correspondences`, a server-to-server endpoint authenticated with a shared secret header (`PRISMARIUM_FEED_SECRET`). It returns approved entries only, in the categories Kairos uses: stones, herbs and plants, trees, metals, colours, and celebrations for sabbats.
- Each item carries:
  - `id`, `slug`, `name`, `category`, `type`;
  - `teaser`: the first sentence of the approved description, capped at about 140 characters. This is the only text Kairos shows; the narrative stays in Prismarium;
  - `cautions[]`: toxicity, pregnancy, smoke, skin contact;
  - `planets[]`, `signs[]`, `elements[]`, `intentions[]`, from the existing links and one-hop relationships;
  - `entryUrl`, `updatedAt`, and `removed`, a tombstone flag for entries that are unapproved or merged.
- It's incremental via `?since=<updatedAt>`, and paginated.

**In Kairos:**
- **Migration** (confirm before running): a `correspondence_feed` table mirroring the fields above, with array columns and GIN indexes on `planets`, `signs`, `intentions`. Readable by server loaders, written only by the sync job with the service-role client (CLAUDE.md allows service role for system jobs). Also `correspondence_feed_sync` for the last cursor, last success time and error.
- **Sync job:**
  - `GET /api/cron/correspondences`, added to `vercel.json` next to the existing `emails` and `reflections` crons. It runs daily, pulls since the last cursor, upserts, and deletes tombstoned entries.
  - On first deploy, run it once by hand to fill the table.
  - Before adding it, check the Vercel plan's cron limits. The roadmap log notes that Hobby allows only daily schedules, and this would be the third cron.
  - If a sync fails, the last good copy stays live and the failure shows on `/admin/metrics`.
- **Picker (`lib/almanac/pick-correspondences.ts`):** a deterministic, explainable selection from the whole feed.
  - **Score factors, given a context:**
    - the day ruler matching the entry's planets;
    - the Moon's sign;
    - the Moon's phase direction against the entry's intentions;
    - planets in the user's active transits;
    - the user's goals and areas, through the intention tags;
    - for Find a good time, the task's kind and the chosen window's planet.
  - **Variety:** pick one per bucket (colour, stone, herb). A seed of date plus user rotates among ties, so the same item doesn't repeat within a week.
  - **Why line:** composed from the factors that matched ("Mars's day · Virgo Moon · your career goal"), then the teaser.
  - **If the feed is empty** or nothing scores, the strip hides rather than showing filler.
- **Measuring the bridge:** every "Read the full entry in Prismarium ↗" click logs a funnel event with the entry id and the surface it came from (Today, Find a good time, sabbat). Links carry attribution params, so Prismarium can see sign-ups that came from Kairos.

### Phase 2 — Today additions (flag `KIAROS_ALMANAC_TODAY`)

**Built 2026-12-01 behind `KIAROS_ALMANAC_TODAY`:**
- **Loader:** `lib/today/get-almanac-today.ts`. It's pure and computed per request from the planner location and the natal Moon, with labels formatted in the user's time zone. If it fails, Today renders without it.
- **Lines built:** the current-hour line, the void-of-course line under Sky now, the good-for tags, week voids, next sabbat, and the lunar-return row.
- **Checked:** in the browser on 1 Dec, and on 2 Dec (a void day) via `?mockToday=`. `npm run test:sky-almanac` covers the loader: midnight-crossing voids, no chart, and the Southern Hemisphere.
- **Dev config:** `.claude/launch.json` has a `kairos-dev-almanac` config on port 3701 with the flag on.
- **Of-the-day strip:** built 2026-12-01 (`lib/today/get-today-correspondences.ts`, `components/today/OfTheDay.tsx`), inside Shape of today. It hides itself until migration 0062 (first numbered 0060) is applied and the first sync has run. Without the table, Today logs one warning and renders normally (checked in the browser).
- **Not built yet:** sabbat days in the moon-day nudge, and the funnel event on Prismarium link clicks. The links carry `utm_source=kairos` meanwhile; the event waits on `LOCK-METRICS`.

Matches the mockup, in the page's existing order (`app/(app)/today/page.tsx`):

- **`RightNowCard`:** a current-hour chip ("☽ Moon hour 3:42 – 4:29pm · next ♄ Saturn") from `computePlanetaryHourBands`.
- **`SkyNow`:** a line under the wheel with the Moon's sign and either "Not void today · Next void …" or today's void window.
- **`ShapeOfTodayCards`:** "Good today for" tags, plus the of-the-day strip from the picker (Phase 1b). Each item opens a small sheet with the why line, the teaser, any caution, and "Read the full entry in Prismarium ↗" (new tab).
- **`WeekRibbon`:** void times on the days that have them, and a "next sabbat" tile.
- **`ActiveTransits`:** a lunar-return row when one falls in the next 48 hours.
- **`MoonDayRitualNudge`:** no Prismarium door. Optionally extend it to sabbat days with the same journal ritual-mode link (decision below).

Data loading: add the new pieces to the existing Today loaders, not new client fetches (CLAUDE.md: no Supabase from client components).

### Phase 3 — Planner and Calendar (flag `KIAROS_ALMANAC_PLANNER`)

- **Planner day grid:** a void-of-course band rail beside `EnergyWindowRail` and `PlanetaryHourRail`, toggled through the existing `SkyTimingToggle` preference. Label: "Void of course · fine for routine, hold off on beginnings".
- **Cosmic Calendar:** sabbats as day events in the Month and Year views, and void windows in the Week view alongside the ingresses it already shows.

### Phase 4 — Find a good time (flag `KIAROS_SKY_TIMING`)

- **Engine (`lib/timing/score-windows.ts`):** implements the report's spec.
  - **Candidates:** planetary-hour bands over the next lunation, at the user's location.
  - **Scoring:** v1 uses the "magical" mode: the Moon's phase direction against the intention's polarity, the Moon's sign against the intention's planet, the day and hour ruler, a light void penalty, retrograde of the intention's planet, and natal contacts as a tiebreaker.
  - **Cautions** (void Moon, eclipse ±1 day once eclipses exist) keep a window out of Strongest and Soonest good, never out of Tonight.
  - **Selection:** always return Strongest, Soonest good (or "Also good" when it would repeat Strongest), and Tonight. Tonight always carries an adaptation line when it's weak ("use tonight to prepare; make the ask on the 10th").
  - **Output:** each window carries its reasons (text plus source tag) and a word tier.
- **API:** `POST /api/timing/find` with `{ title, kind?, durationMinutes }` returns `ApiResponse<{ kind, windows }>`. When `kind` is missing, classify the title with Haiku against the phase 0 intention tags (the same pattern as Prismarium's `resolve-intent.ts`). If classification fails, return a clear error and let the user pick a kind from chips.
- **UI:**
  - **Entry points:** "✦ Find a good time" on Today plan items and on Planner `UnscheduledTray` items.
  - **Result:** a side panel with three cards and "Place it".
  - **Placing:** sets `item_date`, `start_minute` and `duration_minutes`, and writes the window's reasons so the block can show "why this time".
  - **Ritual-kind blocks** get "Open in journal (ritual mode) →".
  - **Each result card** also shows two or three correspondences the picker chose for that task and window, linking to Prismarium. That puts the bridge exactly where someone is planning to act.
- **Migration 0058 (confirm before running):**
  - allow `source = 'sky-timed'` on `plan_items`;
  - add a nullable `timing jsonb` column holding `{ tier, reasons[], windowStartUtc, kind }`;
  - existing RLS policies cover it.
  - Note: 0057 (`year_thresholds`) is still waiting to be applied, so apply these in order.

### Phase 5 — follow-ups (not scheduled)

- A Stelloquy tool that calls the same engine ("when should I…?" in chat), so the engine's reasons become the grounding.
- Eclipses, dignity tables and Lilly's void definition as an advanced toggle in Settings.
- Lunar mansions as an optional advanced layer. Their 28 purposes need an editorial rewrite first.
- Of-the-day varied by Moon sign as well as weekday.

## Testing and done

- Each `lib/` function gets a `scripts/test-*.mts` with fixed-date fixtures (the Dec 2026 week above is the first fixture), plus an `npm run test:sky-almanac` entry.
- Definition of Done per CLAUDE.md:
  - golden path plus one edge case in the browser: a void-heavy day, a polar or high-latitude location for hours, a Southern Hemisphere user for sabbats;
  - RLS checked with a second user for `plan_items.timing`;
  - user-visible error messages when location or birth time is missing. Without a birth time the engine still works, minus the natal tiebreaker, and says so.
- Check against the roadmap's file locks before starting. Phase 2 touches Today files that other initiatives may hold.

## Decisions

Decided 2026-12-01: the founder accepted every recommendation in this table as written.

| # | Decision | Decided | Needed for |
|---|---|---|---|
| 1 | Void-of-course definition | Modern sign-based by default (it's what calendars show; ~23% of the time). Lilly's as an advanced option later | Phase 1 |
| 2 | Outer planets in the void check | Leave them out (classical Sun–Saturn), matching Lilly and the default above | Phase 1 |
| 3 | Cross-quarter sabbat dates | Fixed calendar dates (Feb 1, May 1, Aug 1, Oct 31), with the astronomical midpoint as a later option | Phase 1 |
| 4 | Hemisphere source | The Planner's current location latitude, with a manual override in Settings | Phase 1 |
| 5 | Moon in its fall (Scorpio) for release work | Weight it lightly and say traditions differ, as in the mockup | Phase 4 |
| 6 | Waning Moon for "increase" tasks | Demote to Workable with an adaptation line; never exclude | Phase 4 |
| 7 | Which plan gets Find a good time | Decide with the pricing audit. Whatever the tier, no time-drip locks | Phase 4 |
| 8 | What non-members see at a Prismarium entry | Links use the existing `/graph?type=correspondences&focus=<id>`. Prismarium should show the entry name and teaser with a clear way in, not a bare login wall | Phase 1b |
| 11 | Teaser length and source | First sentence of the approved description, about 140 characters. Prismarium could add a dedicated `teaser` field later if first sentences read badly | Phase 1b |
| 12 | Feed categories | Stones, herbs and plants, trees, metals, colours, celebrations. Deities and beings stay in Prismarium only | Phase 1b |
| 9 | Sabbat days in the moon-day nudge | Yes, same journal ritual-mode link | Phase 2 |
| 10 | Tradition labels on reasons | Show the source tag only when traditions disagree, to keep cards short | Phase 4 |

## Suggested order

- **Phase 1 and Phase 1b run in parallel.** 1b spans both repos and needs one Kairos migration, the feed table.
- **Phase 2 needs both.** The sky lines can ship before the of-the-day strip if the feed isn't ready.
- **Phase 3** can run alongside phase 2 once phase 1 is done.
- **Phase 4** comes after. It needs the intention tags, the void function, the picker and migration 0058.
- **Migration order:** 0057 (already written), then the feed table, then 0058.
