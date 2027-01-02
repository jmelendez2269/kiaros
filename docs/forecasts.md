# Forecast library

[Feature index](guide/README.md) · [Today and Insights](guide/today.md) · [Review history](guide/reviews.md) · [Forecast timeline](guide/forecast-timeline.md)

Use the search box to find a title, creator, channel handle or private note hashtag. Combine an astrologer and review status with the date and Week, Month or Year filters. The library date includes coverage, explicit revisits and the next automatic review. **Ready to review** combines due and overdue items. Clear filters restores all bookmarks.

Members use Calendar → Forecasts to follow a YouTube channel inside Kairos. A follow is a personal bookmark. It does not subscribe on YouTube. Forecasts have their own coverage interval and optional revisit date. Saved weekly forecasts cover seven days from the member’s chosen start. The comparison week defaults to Monday through Sunday, with rolling seven-day coverage available. Months and years use calendar boundaries. Playback opens the source on YouTube.

## Setup

For local testing, start Docker Desktop and run `supabase start` from the repository root. Check that `.env.staging.local` sets `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321` with the matching local keys and that `.env.local` uses development Clerk credentials. Then run

```sh
supabase migration up --local
node --env-file=.env.staging.local node_modules/next/dist/bin/next dev --hostname localhost --port 3699
```

Open [Forecasts](http://localhost:3699/forecasts). Use the same server command after adding a YouTube key. Plain `npm run dev` can pick up a hosted database from `.env.local`.

Apply migrations `0071` through `0081` in order for the full workflow. The tables rely on the existing Clerk identity function and profile policies. Do not run these migrations against production as part of a local test.

## Import and attribution

Migration `0080_forecast_imports.sql` adds `origin` and `source_url` to forecasts. Imported text occupies `note` with `origin='import'` and a maximum of 120,000 characters. Legacy and manually entered notes retain the 4,000-character limit. An import may omit video when its text is nonempty and seconds is zero. Preserve the creator, forecast title and optional HTTPS source or timed YouTube link.

`ImportText` reads TXT, MD, SRT and VTT in the browser. For PDFs, the authenticated planner route `POST /api/forecasts/extract` validates the file header and uses pdf-parse to return text with no-store caching. The file limit is 8,000,000 bytes. Scans need a supplied transcription. The library keeps the extracted text. A followed forecast also keeps the uploaded file in the private `forecast-files` bucket, and keeps the text on `followed_forecasts.source_text`, shown with the creator’s name. Up to five files may be kept with one forecast. Migration `0086` adds that storage. Do not apply it to production until it is confirmed.

Manual saving and file imports work without a Google credential. For Recent uploads, set the server-only `YOUTUBE_DATA_API_KEY` to a key enabled for YouTube Data API v3 and restart the application. Channel lookup and the latest ten uploads are requested on demand with a one-hour cache. The channel name is member-entered. The app does not verify affiliations, classify uploads, download transcripts or automatically add videos.

## Forecast Intelligence

Open [Forecast Intelligence](guide/forecast-intelligence.md) from Today, the library or Insights. Select a day, week, month or year. Each saved chapter’s comparison link opens its full coverage period and takes you to that chapter. No YouTube key is needed.

Discover builds period-specific cards from dated records, shared topics, chart prompts and explicit connections. Annual counts include a source in every month it covers. Migration 0081 stores date, period, card kind and source filters on discovery preferences for reopening a live view. No excerpt or journal copy is saved. The list can change when source data changes. Forecasts groups cards by creator. The gallery filters by forecast length and topic within the selected window. Card selections persist across gallery filters. Compare opens a side-by-side reader, then Explore can limit the full board with repeated `pick` parameters. The selection view uses direct links for memories and labels suggested studies separately. Full-library search runs on the server in user-scoped batches with English related terms. It excludes private reviews and returns at most 60 attributed snippets. A result uses `open` and a numeric offset in the URL fragment to highlight the source text without putting the query or transcript in the URL. Explore includes the story, timeline, personal chart, reviews and additional maps. Comparison links preserve a non-Monday weekly forecast’s coverage via `rolling=1`. The shared-topic calculation deduplicates case-insensitive tags per forecast. Imports additionally match a fixed set of English keywords. The matrix and constellation surface supporting passages and shared records. A topic match measures neither agreement nor creator accuracy. Reviews stay out of topic matching.

Migration `0077` records whole-forecast review history and maintains the outcome used for reminders. Migration `0079_forecast_passages.sql` adds separate member-scoped passage snapshots with a composite owner and forecast foreign key. Each review is checked against the saved text before insertion. Blank lines are skipped and long passages split at 4,000 characters or fewer. Editing the original text leaves earlier reviews unchanged. Deleting a forecast cascades to both review histories.

`link_forecast_discovery` creates one Observation and its connection in a single transaction using only the explicitly submitted title. The observation survives forecast deletion. The private reviews and imported text are excluded from the Connections catalogue.

The chart uses noon UTC samples, with up to three distinct closest contacts. Month and Year focus on Jupiter through Pluto. When the natal chart is missing, Kairos can compute it in memory from complete birth details. Linked Research studies use the same fallback. The life section shows eligible records from the Connections catalogue, excluding future dates. Only selected links are persisted.

## Checks

Run `node --import tsx --test lib/forecasts/model.test.ts lib/forecasts/passages.test.ts lib/forecasts/perspective-graph.test.ts lib/forecasts/story.test.ts` for parsing, date handling and an isolated PostgreSQL policy test. Run the following in a signed-in test environment with the migration applied.

1. Follow a handle on an active planner account. Confirm that opening the channel goes to YouTube. Try Recent uploads with and without a key.
2. Save a weekly video across New Year, a monthly video and an annual chapter. Verify the date filters, explicit revisit date and source timestamp. Unfollow and confirm the saved cards remain.
3. Upload an untagged text forecast with a work keyword and paste another with a related keyword. Confirm that Explore shows the source passages. Save an independent passage review and a whole review. Check the two histories and verify that only explicitly added discoveries enter Connections.
4. With Stelloquy access, link a forecast from a pattern and from a selected Mind map topic. Reopen the bookmark from both and follow the return links. Test both settings of NEXT_PUBLIC_IA_JOURNAL. Counts should stay unchanged. Unlink and verify removal after refresh.
5. Delete a test bookmark and verify that both connections disappear. Check that an unrelated account cannot read it. A private Stelloquy save should skip tagging and never enter the map.

Topic links point to existing map topics. Topics outside the selected period or chart size limit may be absent. The library does not create new stars from forecasts. Existing private capture tags are filtered at read time. This change does not delete historical tags.
