# Handoff — Planner-season social campaign (2026-11-04)

Picks up a planning conversation about using Claude to create social posts promoting **Kairos** for planner season (Nov 2026 – Jan 2027). Nothing has been designed, scheduled, or posted yet. All copy below is draft.

## Start here (next session)

1. **Pull brand guidelines from Notion.** The user is connecting Notion (`brand-voice:notion` needs `/mcp` auth). Load them and run `/brand-voice:enforce-voice` over every draft in this doc.
2. **Confirm Canva + Higgsfield tools are visible.** The user connected both, but neither appeared in the previous session — new connections load in a new session. If still missing, tell the user before designing.
3. **Ask what the weekly review shows** (user was shipping weekly reviews on 2026-11-04) and match those posts to the real screen.
4. Build the first assets: the **"last time"** carousel (Canva) + Reel script (Higgsfield), then the **Unwrapped** carousel + Reel.
5. Optional: package this as a reusable `kiaros-social` skill via `/skill-creator` (voice rules, pillars, platform formats, banned words, CTAs).

## Naming

- User-facing product name is **Kairos** (`lib/brand.ts` → `BRAND.product`). Repo/internal name is Kiaros. Posts always say Kairos.
- Oracle chat is **Stelloquy** (steh-LOH-kwee). Tagline: *"Your year, anchored to the sky."*

## Verified feature facts (checked against code 2026-11-04 — keep posts inside these)

| Claim used in posts | Where it lives |
|---|---|
| Journal entries are stamped with moon phase, moon sign, and the user's transits at time of writing | `journal_entry_sky` table (PRODUCT_BIBLE §schema) |
| Pattern insights across lunar phase, lunar sign, transit aspects, retrogrades; each links to supporting entries; AI synthesis on top | `/journal/insights`, `lib/ai/journal-insight-synthesis.ts` |
| "Last time" look-back: retrogrades, eclipses, ingresses, seasons, and personal transits (e.g. Saturn square Sun) know their previous occurrence and surface journal entries + Stelloquy saves from it | `lib/sky-cycles/` (`familyKey`, `load.ts`), shown on Today + Reviews |
| Reflections / look-backs name major personal and collective transits; monthly, quarterly, annual | `lib/reflections/periods.ts`, `components/reflections/ReflectionsHub.tsx` |
| **Yearly Unwrapped** is live, included in every paid plan, and only opens **after a year ends** — 2026 Unwrapped opens Jan 1, 2027 | `app/(app)/year/unwrapped/page.tsx`, `latestClosed()` in `periods.ts`, pricing copy in `PublicPricingPage.tsx` |
| Topic/capture map exists at `/insights/map` (nodes = themes, aspects, transits, HD elements, moods; edges = co-occurrence) | PRODUCT_BIBLE "Capture network" |
| Blueprint: 52 weeks / 12 months / 4 quarters from real natal chart + real ephemeris + user's goals | PRODUCT_BIBLE |
| Weekly reviews — **shipping 2026-11-04, unverified**. Don't publish weekly-review posts until confirmed live | — |

"Mindmap" — user called it upcoming. Unclear whether it's the existing `/insights/map` or something new. Treat as a **"coming soon" teaser** only; confirm with the user.

## Positioning — four pillars

1. **"Kairos remembers the last time"** (strongest hook). Astrologers on YouTube/TikTok constantly say *"think back to the last time this transit happened."* Nobody remembers. Kairos stamps every journal entry with the sky, learns patterns, and when a transit returns shows you what you wrote last time. *Astrology for yourself — the next step.*
2. **"The year you asked for vs. the year you got."** Reflect on January goals: how they changed, how you grew, what turned out differently. Frame as growth, never as falling short.
3. **"The generic planner is over."** Not a mass-printed astrology planner — built from your chart and your goals, reinforced by your journal.
4. **"Your astrology, Unwrapped."** Rides the year-end recap trend. Weekly → monthly → quarterly → Yearly Unwrapped = "your year, reviewed at every scale."

**Honest Unwrapped framing:** someone joining in November gets a short 2026 Unwrapped (whatever they log until New Year's) and a full one at the end of 2027. Message: *"Start now so your Unwrapped has something to show you."*

## Calendar

- **November:** Pillar 1, 2–3×/week.
- **Late Nov (BF/CM):** Pillar 3 + offer. First Unwrapped teaser.
- **December:** Pillars 2 + 4 (reflection, "2026 Unwrapped opens Jan 1").
- **January:** "Show us your Unwrapped" UGC push; Pillar 3 ("planner season is over, your year isn't"); mindmap teasers.

## Draft posts

### P1 — Reel, Higgsfield (Pillar 1)
- **On-screen hook:** "Every astrologer: 'Think back to the last time Saturn hit this spot…' Me: 🫠"
- **Beat 2:** screen recording — a personal transit opening its "last time" panel with old journal entries.
- **Caption:** "You're not supposed to remember 2019. Kairos stamps every journal entry with the sky you wrote it under, so when a transit comes back, you can read what you were living through last time. Astrology for yourself, with your own notes."

### P2 — Carousel, Canva (Pillar 1)
1. Mercury retrograde again. What happened last time?
2. You probably don't remember. That's normal.
3. Kairos does. Every entry you write saves the moon and your transits.
4. Over time it finds patterns: how you feel under certain moons, which transits keep coming up for you.
5. Next time it comes around, you read your own history first.
6. Your chart, plus your journal, is the next step in astrology.

### P3 — Carousel (Pillar 2, December)
1. In January you asked for one year.
2. You got a different one.
3. Kairos Reflections lays your goals next to what actually happened, with the major transits you moved through.
4. Not a scorecard. A record of how you grew.
5. Start this year's entries now, so next December has something to show you.

### P4 — Talking-head / text Reel (Pillar 3)
- **Hook:** "Your astrology planner was printed before anyone knew your birth time."
- **Body:** "Kairos builds your 2027 from your actual natal chart and the real sky for the year: 52 weeks, 12 months, 4 quarters. It's anchored to your goals, in your words, and the journal keeps it current as you live it."
- **CTA:** "Your year, anchored to the sky."

### P5 — Pinterest pin (Pillar 3)
- **Title:** A 2027 planner built on your birth chart
- **Description:** Not a generic astrology planner. A year plan from your real chart and real transits, a journal that learns your patterns, and look-backs when each transit returns.

### P6 — Reel, Higgsfield (Pillar 4, late Nov + Dec)
- **Hook:** "Everyone's about to post their year-end recaps. What if you had one for your astrology?"
- **Beats:** biggest transits of the year → the moon phase you journaled under most → the pattern that kept returning → January's goal next to who you became.
- **Caption:** "Kairos Yearly Unwrapped looks back on your year through your chart, the transits you actually lived through, and what you wrote along the way. Your 2026 Unwrapped opens January 1. Start journaling now and it has more to tell you."

### P7 — Carousel, Canva (Pillar 4)
1. Your 2026, Unwrapped.
2. The transit that defined your year.
3. The moon you kept writing under.
4. What you asked for in January.
5. What actually happened.
6. Who you became in between.
7. Opens January 1. The more you write, the more it shows.

### P8 — Weekly reviews (HOLD until feature confirmed live)
- **Hook:** "You don't need to wait until December to look back."
- **Caption:** "Every week, Kairos looks back with you: what you wrote, what the sky was doing, and what's coming next. Small look-backs add up to your Yearly Unwrapped."
- Companion carousel: "Your year, reviewed at every scale" — week → month → quarter → Unwrapped.

### P9 — Mindmap teaser (confirm what it is first)
- "Soon: see your year as a map. Themes, transits and moods, linked by how often they show up together for you."

### P10 — January UGC
- "Show us your Unwrapped." Invite users to share screenshots.

## Guardrails

- **Tone (CLAUDE.md):** warm, grounded, mystical-but-practical, anti-hustle, rest is strategy. Never "optimise / level up / grind," never generic fortune-cookie astrology, never imply the user is self-deceiving.
- **Only claim live features.** Use real transits from the app's ephemeris for any specific astrology in posts — don't invent dates.
- **"Wrapped" is Spotify's.** "Unwrapped" + referencing the recap trend is fine; no Spotify name, logo, or green/black look in posts or ads.
- **No direct posting.** No social-posting connector exists; Claude drafts, the user publishes (or adds Buffer/Later later). Ask before anything goes public.
- Real product screenshots can be captured with the built-in browser; Etsy brand imagery lives in `docs/assets/etsy/`.
