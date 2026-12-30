# First visit and Blueprint

## Where to start

Enter your name, date and birthplace. Pick a search result so Kairos uses the local time zone where you were born. Choose **Roughly** if you know your birth time only approximately; Kairos then marks your rising sign and houses as tentative. With **I don’t know**, Kairos estimates positions at noon, leaves out your rising sign and flags a Moon that could fall in two signs.

Open **More choices** on the same screen to pick an astrology tradition and house system, or to opt in to emails. Kairos starts with the evolutionary tradition and Porphyry houses. Both can be changed later in Settings, where you can also choose a theme.

## The steps

1. **My chart.** Tap the Sun, Moon, Rising, Mercury, Venus or Mars on the wheel or in the list. **That feels true** carries a reading into your plan. You can mark several, change your mind or continue without marking any. Browsing a placement alone leaves the plan unchanged.
2. **My year ahead.** A ring of the year’s eclipses, retrogrades and slow planets, showing which parts of your life they touch. Without a birth time, houses are counted from your Sun.
3. **What matters now.** Choose up to four life areas, each with the timing the sky gives it, and write a goal in your own words. A vision and a word for the year are optional. Your goals appear in their areas and help shape your Blueprint.
4. **Voices I follow.** Optionally add an astrologer’s forecast video. The transcript can come later, and the forecast stays credited to its astrologer.
5. **A question to follow.** Optionally start one Self-discovery question based on your chart and goals. It stays private unless you later choose to share it.
6. **Begin.** Kairos suggests one small step tied to this week’s real sky and to what you chose. **Why this step?** explains the connection. **Try another** or **Edit** changes it before you accept it.

Steps 3 to 5 can all be skipped. Your progress is saved as you go, so you can close the page and come back.

Without a planner, you see your chart and a glimpse of your year, then continue to your dated week reading.

## Bringing the plan into your day

**Add this to Today** saves a commitment and starts building your full Blueprint in the background. **Just look at Today** leaves it as a suggestion. **Explore my Blueprint** opens the starter plan while the full reading builds. You can leave and return to check progress. Your membership determines how much of the generated year is available.

In [Today](today.md), check the step, choose how it felt and optionally save a journal line. **Revisit my Blueprint** shows your progress. When your reading is ready, the starter week remains available above the year view.

A [short guide](guide-and-notices.md) is offered in the corner when you arrive.

## Exploring a generated year

Use the arrows beside the week to move through the dates your plan covers. An upcoming year opens at its first available week. Open **Astrology behind this week** for the original theme and context. In Layered view, expand a quarter and choose **Explore weeks** below its months. A short final week can cover the last day or two of December.

When separate journal permissions are enabled, you can include the first reflection in Insights and reviews without adding it to Stelloquy. The choice starts off for this reflection. You can revisit the entry from your starter plan to change its permissions.

## Trying it locally

In development, open `/first-visit-demo` to try June’s chart. This uses the same screens, with a sample forecast, and the starter cards without sign-in, journal writes or full-year generation. Start over or reload to discard the sample session.

For authenticated testing, install migration `0082_first_visit.sql` in the test database first. Without that column, or with `KAIROS_FIRST_VISIT=off`, new accounts use the older detailed setup. Migration `0084_journey_progress.sql` keeps unfinished progress on the account; without it, progress stays in the browser. A fresh planner account is needed to verify generation and a separate limited account to verify week-only access.
