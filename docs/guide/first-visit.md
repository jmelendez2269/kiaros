# First visit and Blueprint

## Where to start

Enter your name, date and birthplace. Pick a search result so Kairos uses the local time zone where you were born. Use **Approximate** if you know roughly when you were born. With **Unknown**, Kairos estimates positions at noon, leaves out your rising sign and flags a Moon that could fall in two signs.

Choose **Detailed setup** on the opening screen if you prefer to set your tradition, goals, year vision and theme yourself. Guided setup uses the evolutionary tradition and Porphyry houses. A limited reading goes from chart exploration to a dated week reading.

## What shapes your first week

Explore the Sun, Moon and Rising markers. **Tell me more** explains the placement. **That feels like me** carries one idea into your plan. You can change your mind or continue without endorsing anything. Browsing a placement alone leaves the plan unchanged.

Choose a focus and, optionally, a smaller detail. For example, **I want to make things again** and **Writing** suggest ten minutes of free writing. With June’s Gemini Moon endorsed, the week also suggests talking the idea through first.

The Starter Blueprint is an immediate suggestion based on those answers. Your focus and endorsed idea help shape the full reading. **Why this suggestion?** explains the connection. **Try another suggestion** or **Edit** changes the first step before you accept it.

## Bringing the plan into your day

**Add this to Today** saves a commitment. **Just look at Today** leaves it as a suggestion. **Explore my Blueprint** opens the starter plan while the full reading builds. You can leave and return to check progress. Your membership determines how much of the generated year is available.

In [Today](today.md), check the step, choose how it felt and optionally save a journal line. **Revisit my Blueprint** shows your progress. When your reading is ready, the starter week remains available above the year view.

## Exploring a generated year

Use the arrows beside the week to move through the dates your plan covers. An upcoming year opens at its first available week. Open **Astrology behind this week** for the original theme and context. In Layered view, expand a quarter and choose **Explore weeks** below its months. A short final week can cover the last day or two of December.

When separate journal permissions are enabled, you can include the first reflection in Insights and reviews without adding it to Stelloquy. The choice starts off for this reflection. You can revisit the entry from your starter plan to change its permissions.

## Trying it locally

In development, open `/first-visit-demo` to try June’s chart. This uses the guided screens and the starter cards without sign-in, journal writes or full-year generation. Start over or reload to discard the sample session.

For authenticated testing, install migration `0082_first_visit.sql` in the test database first. Without that column, or with `KAIROS_FIRST_VISIT=off`, new accounts use detailed setup. A fresh planner account is needed to verify generation and a separate limited account to verify week-only access.
