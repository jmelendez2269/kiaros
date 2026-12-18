# Personal connections

Start in Insights → Connections. Quick capture saves a dated observation, question, milestone, transit or chapter with optional energy from 1 to 5. Today also offers Save transit with the transit name filled in. The sidebar uses the browser date and the Connections page uses the planner date. Both can be changed before saving.

See the [Connections walkthrough](guide/connections.md) for the personal landing page, memory cards, sky comparison and month browser.

## Follow a thread

1. Save a chapter and a milestone. Select one and press Connect beside the other.
2. Open a saved forecast, choose Explore connections and link the same milestone. Choose Discover. It shows the chapter through the milestone without creating a new connection.
3. Select a linked memory card or expand Explore as stars to move to another item. The date slider filters the six most recent visible neighbors by their item dates. The complete list above the map stays available through More connections. A chapter's dated links form its timeline.
4. Journal entries with matching Moon phase and sign on other dates can appear in Compare skies. This uses the recorded fields only. They are suggestions and do not affect pattern counts.
5. In Year in review, download a text copy. It includes titles, dates, energy and adjacent labels, including linked items from other years. Keep the downloaded file private.

## Data boundaries

The catalogue uses caller permissions. Only journal entries and Stelloquy saves included in Insights can appear. A saved passage is fetched only for the selected capture. The Stelloquy action supplies the type and count in its prompt. It does not copy passages, forecast notes or titles into the prompt.

The canonical table is personal_connections. Each endpoint is a source type and stable identifier separated by a colon. Topic identifiers contain a second colon. Order is immaterial. The old forecast shortcuts project pattern and topic edges from this table. Migration 0061 renames forecast_links in place, so older app builds need a coordinated rollout. Migration 0062 scopes the catalogue by owner and cleans up the final reference to a topic. Changing Insights consent hides affected links until consent returns. Deleting a source removes its direct links.

## Discoveries

Apply through migration `0063`. Open Insights and expand Show evidence. The feed is built at read time from eligible records. It uses no external model, transcripts or private forecast notes.

- Two saved forecasts linked to one item invite a comparison. Links to entries, captures or moments on at least three distinct dates can surface a recurring thread.
- An unlinked question can return after 14 days. Future records are excluded.
- Today’s sky compares earlier journal dates by exact transiting planet, aspect and natal planet when Stelloquy access and chart data are available. A combined Moon phase and sign match also qualifies. These are matches between records, not claims of independent transit cycles.
- Daily check-ins compare a phase against the overall average in the latest 400 logs. At least four energy scores in that phase spanning 21 days, four outside it and a difference of 0.6 on the five-point scale are needed. Quick capture energy is separate.
- Pin, hide and seven-day snooze preferences are per account. Restore from Set aside. Today's sky preferences follow the card as its matches change. Snoozing controls feed visibility without sending a notification.

Run `node --import tsx --test lib/connections/model.test.ts lib/connections/discoveries.test.ts lib/forecasts/model.test.ts` and follow [local setup](forecasts.md). The tests use temporary PostgreSQL instances. No Google key is needed.

## Mind Map

Apply migration `0064` after `0063`. Mind Map uses the planner time zone and counts tagged, Insights-enabled saves. Each save counts at most once per star and once per pair. Play months and the slider show cumulative history from the selected range start. Compare periods uses the same number of days immediately before the selected range. It compares counts, so check the total saves before interpreting a difference.

Find a star can bring a lower-frequency tag into the chart. Read memories opens three passages at a time, newest or oldest first. The browser gets dates and tags for the timeline. Passage text is fetched separately with a fresh consent check.

Save constellation creates a named moment and links it to selected stars in one transaction. Select it from Saved constellations or open it from Connections. Use Manage links to add or remove topics, attach other records or delete the group. Only linked topics filter the chart. Group membership does not create a line between unrelated stars.
