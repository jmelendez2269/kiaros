# Kiaros — End User Wiki

## Forecasts and connected insights · December 2026

Start with the [feature guide and practice walkthrough](guide/README.md). The linked guides cover the new branch features beyond the July snapshot below.

- [Today and Insights](guide/today.md) and [following astrologers](forecasts.md)
- [Comparing forecasts](guide/forecast-intelligence.md) and [private review history](guide/reviews.md)
- [Connections](connections.md), [Patterns and Mind Map](guide/patterns-and-map.md) and [personal studies](research.md)

> Internal source document for user-facing help content, Etsy listing material, and homepage copy.
> First written from a full read-through of the live code on 2026-07-01. **Updated 2026-12-02** from
> the code on `main` plus the ChatGPT memory import branch, adding everything shipped since July.
> Anywhere the code disagrees with `PRODUCT_BIBLE.md` or public marketing copy, this doc follows the code
> and flags the conflict.
>
> Public product name is **Kairos** (per `PRODUCT_BIBLE.md` §2); the repo/internal name is **Kiaros**.
>
> **Switched-on features.** Several newer features sit behind switches that are set per environment
> (production, preview). They're marked *(switch: NAME)* below. The technical wiki §14 lists every switch.
> Before publishing any of this copy, check the switch is on in production.

---

## 1. What Kiaros Is

A personalized yearly planning system built on your real natal chart, your own goals, and the actual
astronomical weather of your year. Everything in the product — the plan, the calendar, the journal, the
daily check-ins, the look backs, the chat companion — reads from the *same* underlying chart and the *same*
plan year, so nothing feels generic or repeated across features.

**Sections and colours.** The app is grouped into sections, each with its own colour that follows you
through the sidebar, the top of the page, and any card that belongs to that section wherever it appears:
Today (amber), Insights (cyan), Journal (violet), Stelloquy (blue), Calendar (rose), Blueprint (mint) and
Self (coral). Signed-in members land on **Insights**; the sidebar lists Today first, then Insights.

---

## 2. Getting Started: Onboarding

The original flow is six steps, then an async "building your blueprint" screen.

1. **Birth Data** — name, birth date, birth time (optional — you can say "I don't know my birth time" and
   still get a chart, just without house-level precision), and birth city. The city is geocoded automatically
   to get exact coordinates and timezone. This step also has an opt-in for product-update emails.
2. **Interpretive Tradition** — choose the astrological "lens" your readings are written through: Evolutionary,
   Karmic, Psychological, Traditional/Hellenistic, or Synthesis. Each tradition has a default *house system*
   (see box below), or you can pick a house system directly. Nobody is given a tradition they didn't choose.
3. **Study Focus** *(optional)* — what you're reading, studying, or learning this year.
4. **Year Focus** — your vision for the year, an optional word for the year, and what you want to release.
5. **Cycle Tracking** *(optional)* — average cycle length, period length, last period start date.
6. **Aesthetic Theme** — pick your visual theme. Applies instantly.

**Five-screen onboarding** *(switch: `NEXT_PUBLIC_IA_ONBOARDING5`)*: Timing Foundation → Focus Layers →
Year and Energy → Your Aesthetic → Building. The tradition step is skipped (Evolutionary is preselected and
can be changed later in Settings), and the cycle step is not part of this flow.

**Free week preview.** A new member who hasn't paid can build a **free one-week preview** instead of the full
year: the "Building" screen writes just their first week (`/preview`), which stays open for 7 days. Paying
turns it into the full Blueprint.

> **What is a "house system" and why does it matter?**
> Houses divide your chart into 12 areas of life (career, relationships, home, etc.). Different systems
> divide the sky differently, which changes which house a given planet lands in. Kiaros supports three:
> **Whole Sign** (the default — one zodiac sign per house), **Porphyry**, and **Placidus**. You don't need
> to know the difference to use Kiaros — pick a tradition and it's handled for you.

**Getting access without signing up first:** an **Etsy purchase**, a **direct website purchase**, or a
**gift code** — see §19 Commerce. Every path ends at the same onboarding flow.

---

## 3. Blueprint — Your Year, Structured

The Blueprint is the core deliverable: an AI-generated yearly plan broken into **4 quarters, 12 months, and
52 weeks**, plus flagged "push" periods (favorable stretches for action) and "rest" periods — built from:

- your natal chart (planets, houses, aspects) and, when you have one, your Human Design chart
- the real astronomical weather for your specific year (retrogrades, major transits, moon phases)
- your goals, the journal entries you've included, the Stelloquy moments you've saved for planning, and any
  approved courses that run into the year

**The Blueprint page** (`/blueprint`) lays out the whole year. Newer additions:

- **Year at a glance** — a strip across the year with the current week lit, and a link to *how the weeks
  actually went* in Reviews once weeks start closing.
- **The year's turning points** — your **profection year** (the house the year activates, with its "Lord of
  the Year"; if your birthday falls mid-year you see both years either side of it, the current one lit) and
  **every eclipse of the year**, placed in your houses, with any natal point it falls on or opposite. Faint
  eclipses are dimmed and named as something to notice, not plan around. These are calculated from the real
  sky, never guessed by the AI. Without a birth time, the houses and profection are left out with a note.
- **Courses** that run into the year appear in it.

**Regenerating:** creates a new version; your history is kept and the newest is shown everywhere.

**Monthly members** see the current week plus the next four weeks of the Blueprint; yearly members see the
whole year *(switch: `KIAROS_MONTHLY_BLUEPRINT_WINDOW`)*.

**The planner year turns on December 1** (midnight Eastern). See §17 for the turn of the year.

---

## 4. Stelloquy — the Oracle

Your reflective chat companion, at `/oracle` or through "Ask Stelloquy about this" links elsewhere. Five
tabs — Evolutionary, Karmic, Psychological, Traditional, Synthesis — each a separately remembered
conversation lens on the same chart.

Replies stream in as they're written. Stelloquy grounds emotionally loaded answers in something real: a
current transit or moon phase, a specific natal placement, and your Human Design when you have one.

**What Stelloquy remembers about you.** It reads:
- journal entries you've switched on for Stelloquy — and it now **looks for the ones relevant to your
  question**, not just the most recent ones;
- your daily check-ins, goals, courses, plan items, saved moments and quarterly check-ins;
- *(new, switch: `KIAROS_MEMORY_IMPORT`)* facts you've brought over from ChatGPT (§16).

**Side panel.** Beside the conversation, a panel names what the conversation is holding — the themes that
come up most in your saved conversations — and each theme links to the Mind map (§6).

**Captures.** Highlight any part of a reply (or your own message), save a full question + answer, or save a
whole thread. Each save lets you choose where it goes: Insights, future planning, or both. A saved moment
can also become a **journal draft** that quotes the words and asks what they stir now.

**Try it for $1 — the Stelloquy sampler** (`/sampler`, *switch: `KIAROS_PAID_SAMPLER`*): three Stelloquy
conversations grounded in your chart and the current sky, $1 one-time, once per account. It doesn't
unlock the rest of the planner.

**Limits:** 200 Stelloquy messages a month, plus 20 one-shot "Ask Stelloquy about this" explanations.

---

## 5. Today

Your daily page (`/today`). It now leads with the **daily check-in** and your own history beside the sky:

- **Sky banner** — today's date, Sun and Moon, the week's theme.
- **How today is sitting — the daily check-in.** One energy level (Resting, Low, Even, Lifted, Full) and one
  mood word. Saves on tap; tap again to clear. Optional and never scored. Stamped with that day's moon. After
  checking in, *"Write a line about it"* opens the journal with a gentle prompt.
- **Today's intention** — one line taken from your Blueprint (not something you write).
- **In the sky** — active transits, split into fast "current" transits and slow "lifetime" ones. Each has
  **"Write under this sky"**, which opens the journal with a question about that transit.
- **The sky turned today** — on days a retrograde starts or ends, an eclipse lands, a slow planet changes
  sign, or a slow transit to your chart goes exact, a popup names it.
- **Look backs** — last week's reflection (Monday to Wednesday), and for seven days after a month or quarter
  ends, its look back.
- **Moon-day nudge** — on new and full moon days, an invitation to write a ritual entry. Can be turned off in
  Settings.
- **Today's plan** — your plan items (§12). Ticking one off offers *"How did it go? Write a line."*
- **Today's course session**, the season read, a Jupiter season read, the week ribbon and a journal streak.

---

## 6. Insights — the Home Page

Insights (`/insights`) is where you land after signing in. It brings together what your own records show.

**Insights home.** Opens with your **pattern sky** — the moons and skies your journal keeps returning to,
drawn as stars — then the daily check-in and a line for today, so writing is right there. Before any pattern
has formed it shows a **new-member sky**: how many entries until your first pattern ("1 of N"), and what
arrives when. Also: the latest look backs, *Overhead today* (skies in the air today that you've journaled
under at least twice), and, with Stelloquy, the *Brightest star* (the theme in the most saved
conversations). Members without Stelloquy see constellation names and counts only.

**Reviews** (`/reviews`, *switch: `NEXT_PUBLIC_KIAROS_PERIOD_REVIEW`*) — the whole year on one line, as a
sky river or an almanac spine: months, quarters, the weeks under each month, the sky's cycles, and Yearly
Unwrapped at the end. Opens any look back (§7).

**Patterns** (`/journal/patterns`) — your recurring skies as **constellations**, each shown across the year,
linking back to the entries behind it and the months they fall in. Patterns are built only from entries you
include in Insights, and leave out slow and always-on skies that would match everything. **Under each moon**:
once you have eight check-ins, how your energy and mood sit under each moon phase against your own usual.
Patterns needs Stelloquy; without it you see a preview of your top three skies.

**Mind map** (`/insights/mind-map`) — topics from your saved Stelloquy conversations drawn as a living star
chart. Select a star to see the months it was brightest and up to three conversations behind it. Needs
Stelloquy.

---

## 7. Look Backs and Reflections

Kiaros writes back to you about each stretch of time you've lived. **Every look back reads the sky**, so a
week or month with nothing recorded still gets a reading — rest and unrecorded time are never explained or
scored.

- **Weekly, monthly, quarterly and yearly reflections** (`/reflections`, or Journal → Look back). Prepared
  automatically each morning for every member (including any periods missed since you joined), or on
  request. You can turn automatic preparation off. Each one shows what it will draw on before preparing it.
  You can correct an observation, carry an intention forward and note how it went. A reflection's
  *question to carry* has **"Answer it in your journal"**.
- **Month and quarter look backs** — read the period itself (major transits, personal and collective,
  ingresses, your intentions and check-ins), with a question anchored to one concrete thing from it.
- **Threads you've met before** — under a look back, the skies and themes from that period you've met before,
  linking to Patterns and the Mind map.
- **Yearly Unwrapped** — the yearly reflection: a five-frame story, then the full report, with a share card.
- **What counts as lived:** journal entries, your own saved Stelloquy words, check-ins, finished plan items,
  finished course sessions, intentions with an outcome, and your quarterly check-in. Finished plans are read
  as traces of where your time went, never counted or scored.

---

## 8. Sky Cycles

The big happenings of the sky, followed from start to finish: **retrogrades** (Mercury through Pluto),
**eclipse seasons**, **slow planets changing sign** (Jupiter through Pluto), the **four seasons**, and
**slow transits to your own chart**. For each one you get a **heads-up** before it starts, a **check-in**
while it's on, and a **look back** when it ends, saved so you can return to it.

**Email heads-ups** (opt-in, switched on from Today or Reviews): an email when a cycle is coming and a short
look-back note in the days after it ends. At most four items per email, your own transits first, and no cycle
is emailed twice. Separate from marketing emails, with its own unsubscribe link.

---

## 9. Cosmic Calendar

Tabs: **Year**, **Month**, **Week**, **Review** (your quarterly check-in, §11).

- **Month** — moon phases on each day, the month's theme and Month Brief, intentions, key transits, a Sabian
  symbol, course sessions, **marks for days you checked in and days you wrote**, retrograde shading, and a
  *From Insights* card. A day marked as written opens the journal on that day.
- **Week** — per-day sky detail and scheduled sessions.
- **Day view** *(switch: `KIAROS_CALENDAR_DAY`)* — a calendar with its own tab row and a day view that
  replaces the separate Planner page (§12).

**Month Briefs** — a short AI-written narrative for each month. Edit it, regenerate it, or pin it.

---

## 10. Journal

Tabs *(switch: `NEXT_PUBLIC_IA_JOURNAL`)*: **Write**, **Entries**, **Patterns**, **Look back**.

- **Every entry is sky-stamped** — the moon phase and sign, active transits and retrogrades of that day,
  shown above the editor and on each entry.
- **Your check-in joins the entry.** An entry takes that day's check-in mood, and a check-in made later
  reaches the day's entries too.
- **Entries remember what they were written for** — opened from an Area window, a course session or Today's
  intention, the entry carries that context (e.g. "Career · week 12") and reads it back.
- **Prompts come to you** from the sky (Today's transits), look backs, intentions you're carrying, and new
  and full moons.
- **Your words, your choice.** Each entry has two switches: **include in Insights** (patterns, reflections,
  reviews) and **include in Stelloquy**. In Settings you choose how new entries start: *Use my entries*
  (new entries start included; the default) or *I'll choose each entry* (new entries start private). You
  can also include everything you wrote before in one step.
- **Pattern voice** — choose how pattern observations are written: Grounded, Mystic-but-practical,
  Clinical, or your own instruction.

---

## 11. Quarterly Check-in

At the end of each quarter you write your own **Wins**, **Challenges**, **Pivots** and **Next Quarter
Intentions**. Kiaros saves what you wrote, then streams back a short reflection that quotes your words, ties
them to one real placement or transit, and acknowledges your prior quarter without inventing a throughline.
An activity panel compares the quarter with the one before (journal entries, check-ins, saved moments,
course sessions, and goals linked to courses).

---

## 12. Planner — Plan Items

A checkable plan alongside the sky: your own **plan items**, by day, week or month (`/planner`, or the
Calendar's day view when that's switched on).

- Add items by hand, give them a time, and link them to an area goal.
- **Import a plan** you already have — paste text, a link, or a PDF (up to 8 MB) — and Kiaros turns it into
  dated items for you to review.
- **Place my day** — suggests times for the day's unscheduled items around what's already set.
- **Planner location** — plan from where you live now if it's not where you were born.
- Your plan shows on Today, and finished items feed your look backs.

---

## 13. Self — Areas, Goals and Human Design

**Self** (`/self`) gathers who you are: your big three (Sun, Moon, Rising), your goals in your own words (the
first active goal in each area), and links back to Insights.

**Areas + Goals.** An Area is one of Kiaros's life domains (Relationships, Financial, Work & Career, etc.).
Each area page shows the natal houses that rule it, the planets in them for you, a year narrative, and
**timing windows** — weeks where the sky especially favors that area (a nudge, not a deadline). Goals under
an area move through active → paused → completed → archived. A goal can be served by a course (§14).
With *(switch: `NEXT_PUBLIC_IA_GOALS`)*, Areas and Curriculum sit together as **Goals and study**.

**Human Design** (`/human-design`) — Type, Strategy, Authority, Profile, Signature/Not-self, Centers,
Channels, and four Gene Keys "Prime Gifts" (Life's Work, Evolution, Radiance, Purpose) as
Shadow → Gift → Siddhi. Framed as one input among many, not a verdict. Hidden if your birth time is unknown.

---

## 14. Curriculum — Courses

Describe what you want to learn; Kiaros builds a multi-week course of sessions, generated on demand.

**New since July:**
- **Scheduling follows your sky.** Sessions follow the Blueprint week's energy, reviews land in Mercury
  retrograde, and a daily cap keeps long sessions apart.
- **"Pick up from today"** moves unfinished sessions along without marking anything missed.
- **Courses read your chart** — how you learn (Mercury, the 3rd and 9th houses), the year's quarters and
  rest weeks, the day's sky, and your latest course journal entry (if you included it in Insights).
- **Pause** a course without losing progress.
- **Course look back** when a course ends, with a next course and a goal it could become.
- **Link a course to an area goal**; the area page and quarterly check-in show it.

---

## 15. Settings

Grouped into sections *(switch: `NEXT_PUBLIC_IA_SETTINGS`)*: your year (plan year, vision, release theme,
study focus), look and voice (theme, pattern voice), journal and reminders, plan and usage, and the rest.

- **Journal and memory** — how new entries start, and include past entries (§10).
- **Moon-day reminders** — turn the new/full moon nudge on or off.
- **Bring your memories from ChatGPT** — §16.
- **Plan and usage** — your access window, Stelloquy usage this month, billing portal.
- **Interpretive lens, identity, birth data** — as before. Changing birth location means re-running onboarding.

---

## 16. Bring Your Memories From ChatGPT *(new, switch: `KIAROS_MEMORY_IMPORT`)*

For Stelloquy members. If ChatGPT already knows things about you, bring them over so Stelloquy doesn't have
to learn them again.

1. In Settings, choose **Bring memories over**.
2. Get the text from ChatGPT one of two ways: copy the list from *Settings → Personalization → Manage
   memories*, or paste *"List everything you remember about me, one fact per line. No commentary."* into a
   ChatGPT chat and copy its answer.
3. Paste it in. Kiaros splits it into single facts and marks private ones (health, money, sexuality, legal
   matters, other people). **The text you paste is not saved.**
4. Review: every fact starts unticked. Edit any of them. *Tick all* skips the private ones, which you tick
   yourself. Only what you tick is saved.
5. Afterwards, each fact can be switched off for Stelloquy, edited or deleted, and there's a *Delete
   everything from ChatGPT* button. Managing and deleting work even if your plan has ended.

Stelloquy only uses a fact when it's relevant to your question (at most two at a time) and knows it came
from ChatGPT, not your journal. Imported facts never feed patterns or look backs. Up to 10 imports a month.

---

## 17. The Turn of the Year

The planner year turns on **December 1** at midnight Eastern.

- **Look ahead** (`/look-ahead`, November 1–30) — every member with active planner access (monthly or
  yearly; not Etsy-only access) can look into the next year: its sky and season band, and a **goal review**
  where you carry, reshape or release each goal. Your current goals stay as they are until the year turns.
- **Write next year early** — in November, yearly members whose access already reaches December 1 can write
  next year's Blueprint early, and rewrite it until January 1.
- **Renew early, or switch monthly to yearly** — yearly members whose access ends before the new year can
  renew early with no days lost; monthly members can switch to yearly, with what they already paid this month
  taken off the first yearly charge.
- **The threshold** (`/threshold`, from December 1) — crossing into the new year is **your choice, not
  automatic**. You're invited to look back at the year that's closing, choose what to carry, set new
  intentions (last year's are kept, not overwritten), and only then build, rebuild or keep the new year's
  Blueprint. *Remind me later* is there if now isn't the time. Nothing generates on its own.
- Etsy and one-time annual purchases stay on the year they were bought for.

---

## 18. Gift a Year

From October through December, anyone can **give someone a year of Kairos** (`/gift`) — no account needed to
buy. One payment, no renewal. The buyer gets a gift code (like `KAIROS-7HQK-M2XP-9DFA`, built so it survives
being read aloud) and a link to pass on. The recipient redeems it on their own account (`/gift/redeem`) for a
year of access. A refunded gift is closed automatically.

---

## 19. Commerce & Access

**Direct purchase (Stripe).** Planner ($14/month or $140/year) or Planner + Oracle ($22/month or $220/year).
Both monthly and yearly are subscriptions that renew until canceled.

**Etsy purchase.** Verify at `/activate` with your Etsy order number and email. Same product as direct.
Etsy annual purchases are one-time and stay on their plan year.

**Gift codes** — §18. **Stelloquy sampler** — §4. **Free week preview** — §2.

**Access states:**
- **Active** — full access; Stelloquy if your tier includes it.
- **Read-only** — a yearly plan's year has ended: you keep everything you made but can't add more until you
  renew. Canceling a yearly subscription keeps full access through the year you paid for.
- **Expired** — a monthly subscription lapsed or was canceled.
- **Revoked** — an admin-applied state (refund/abuse).

**Loyalty:** direct one-time annual purchases (before 2026-09-24) and Etsy annual purchases get an $18
reward on next year's renewal. Subscriptions from 2026-09-24 keep their founding price instead.

**Common messages:**
| Situation | What you'll see |
|---|---|
| Etsy order number doesn't match | "We couldn't find an Etsy purchase that matches that order number." |
| Email doesn't match the Etsy purchase | "That email does not match the Etsy purchase on file for this order." |
| Order already activated | "This Etsy purchase has already been activated on a Kiaros account." |
| Activation link older than 7 days | "This activation claim has expired. Please verify your Etsy purchase again." |
| Blueprint taking a while | A generation screen, up to ~10 minutes, with a retry option |
| Creating content without active access | A message that an active planner subscription is required |

---

## 20. Emails

- **Product updates** — only if you opted in at sign-up.
- **Sky cycle heads-ups** — opt-in (§8).
- **Retention emails** *(switch: `KIAROS_RETENTION_EMAILS_ENABLED`)* — "A new week in Kairos", and "The sky,
  while you were away" for members who've been quiet.
- **Gift emails** — to the buyer, with the code.

---

## 21. Public Pages

`/` home, `/pricing`, `/stelloquy` (Stelloquy explained), `/sampler`, `/gift`, `/activate`, `/field-notes`
(email sign-up), and **Guides** (`/guides`): *Natal chart year planner*, *New moon and full moon
journaling*, *Quarterly review with timing reflection*, *Planning rest with personal timing*.

---

## 22. How It All Connects

```
Your birth data ──> Natal chart ──┬──> Blueprint (52 wks · turning points · courses)
                                  ├──> Human Design
                                  └──> Today's sky ──> Sky cycles (heads-up · check-in · look back)

Blueprint ──> Calendar · Areas + Goals · Today's intention · course scheduling

You record:  check-ins · journal (sky-stamped) · plan items · course sessions · saved Stelloquy moments
             · quarterly check-ins · imported ChatGPT facts (Stelloquy only)
                    │
                    ├──> Patterns · Under each moon · Mind map        (Insights)
                    ├──> Weekly / monthly / quarterly / yearly look backs (always read the sky too)
                    └──> Stelloquy's memory (only what you've switched on)
```

---

## 23. Known Gaps (internal awareness — not for publishing)

- **Year Unwrapped charts** — Unwrapped ships as a story + report + share card; the planned charts aren't built.
- **Consent for check-ins and plans** — journal entries and saved conversations have an include switch;
  check-ins, plan items and course sessions don't, and reflections read them all.
- **Gene Keys** — 4 of 11 spheres.
- **Cycle tracking** — collected, but not used anywhere downstream, and not part of five-screen onboarding.
- **ChatGPT import has no dates** — paste-in facts carry the import date only. A paid deep import from the
  ChatGPT export file is planned, not built.
- **Opened vs prepared** — a reflection counts as "read" once it exists; nothing records whether you opened it.
- **Naming** — "Kairos" vs "Kiaros" still mixed in places.
- **Etsy pricing in `docs/etsy-listing-prep.md`** doesn't match `lib/commerce/config.ts`.
- **Homepage and pricing** may still under-sell Insights, look backs, sky cycles, courses and the planner.
- **Privacy and Terms** — no longer stubs (both pages have full policy text now). Check they cover the
  ChatGPT import, gifts and sky cycle emails before those are promoted.
