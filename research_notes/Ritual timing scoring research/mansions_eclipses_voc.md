# Lunar Mansions, Eclipses, Void-of-Course Moon (and other timing factors) for a Ritual-Timing Feature

Scope note: quantitative figures marked "[computed]" come from a script run by the researcher against the Kiaros ephemeris adapter (`lib/ephemeris/astronomia-adapter.ts`, astronomia/VSOP87B + Meeus Moon), 10-minute Moon sampling, planets sampled every 6h and interpolated, years 2026 and 2030. Script: `C:\Users\Jen_a\AppData\Local\Temp\claude\97f05b32eaa26995\82c90d64-d0ec-4761-89d4-66e79ca59eb9\scratchpad\voc.ts`. These are the researcher's own calculations, not published figures; they are consistent with the ~160 VOC periods/year count reported by an aggregator (below).

## Lunar mansions (manazil / nakshatras): definition, zodiac debate, the 28 and their purposes, modern usage

### Takeaway
The 28 Arabic mansions are a well-documented, easily computed layer (Moon longitude / 12°51'26") with a clear traditional purpose list (Picatrix Book I ch.4 elections, Book IV ch.9 talismans; Agrippa Book II ch.33). Western magical practice today is mostly tropical with equal division, but the tradition is genuinely mixed (sidereal and star-based variants exist), so a mainstream app should ship tropical-equal as default and treat mansions as an optional "advanced layer" rather than a core score input.

### Cited Findings
**What they are / division**
- Agrippa says each mansion spans 12°51' and about 26" (attributed to "Abraham"), i.e., 360/28; he also says the mansions are "fixed in the eighth sphere" (the fixed-star sphere) — [Esoteric Archives, Agrippa Bk II ch.33](https://www.esotericarchives.com/agrippa/agripp2c.htm)
- Agrippa's starting points: M1 head of Aries (0°), M2 12°51'22" Aries, M3 25°42'51" Aries, M4 8°34'17" Taurus, M5 21°25'40" Taurus, M6 4°17'09" Gemini, M7 17°08'34" Gemini; i.e., an equal 12°51'26" grid from 0° Aries — [Esoteric Archives, Agrippa](https://www.esotericarchives.com/agrippa/agripp2c.htm)
- Renaissance Astrology (Warnock) lists tropical starts: 1 Al-Sharatain 0 Ari; 2 Al-Butain 12 Ari 51; 3 Al-Thuraiya 25 Ari 42; 4 Al-Dabaran 8 Tau 34; 5 Al-Haqa 21 Tau 25; 6 Al-Hana 4 Gem 17; 7 Al-Dhira 17 Gem 08; 8 Al-Nathrah 0 Can; 9 Al-Tarf 12 Can 51; 10 Al-Jabhah 25 Can 42; 11 Al-Zubrah 8 Leo 34; 12 Al-Sarfah 21 Leo 25; 13 Al-Awwa 4 Vir 17; 14 Al-Simak 17 Vir 08; 15 Al-Ghafr 0 Lib; 16 Al-Zubana 12 Lib 51; 17 Al-Iklil 25 Lib 42; 18 Al-Qalb 8 Sco 34; 19 Al-Shaulah 21 Sco 25; 20 Al-Naaim 4 Sag 17; 21 Al-Baldah 17 Sag 08; 22 Sa'd al-Dhabih 0 Cap; 23 Sa'd Bula 12 Cap 51; 24 Sa'd al-Suud 25 Cap 42; 25 Sa'd al-Akhbiyah 8 Aqu 34; 26 Al-Fargh al-Awwal 21 Aqu 25; 27 Al-Fargh al-Thani 4 Pis 17; 28 Batn al-Hut 17 Pis 08 — [Renaissance Astrology: Mansions of the Moon](https://renaissanceastrology.com/mansionsmoon.html)
- Note the grid: every 7th mansion starts at a cardinal 0° (M1 Aries, M8 Cancer, M15 Libra, M22 Capricorn) — this is the tropical-equal convention — [Renaissance Astrology](https://renaissanceastrology.com/mansionsmoon.html)
- Indian nakshatras are 27 equal divisions of 13°20' in the sidereal zodiac (typically Lahiri ayanamsa) — [Renaissance Astrology](https://renaissanceastrology.com/mansionsmoon.html); [Celestial Dew substack](https://celestialdew.substack.com/p/cultural-approaches-to-the-ecliptic)

**Tropical vs sidereal vs star-based debate**
- Renaissance Astrology uses tropical boundaries (from Picatrix and Agrippa) as primary, also publishes irregular constellational (star-based) boundaries precessed to 2019, and says no single system is "right" — [Renaissance Astrology](https://renaissanceastrology.com/mansionsmoon.html)
- A Substack essay notes the mainstream claim is that the mansions "have basically always been used following the tropical zodiac" west of India and that a sidereal approach is "a relatively minority perspective," but argues usage was historically mixed: Sassanian/early Arabic stations likely sidereal; Abraham ibn Ezra argued for a constellational/sidereal approach to the stations while tropical elsewhere; later European texts (1596 German work, William Ramesey) hint at sidereal/constellational systems. The author personally favors sidereal-by-indicator-stars but advocates "both/and" — [Celestial Dew](https://celestialdew.substack.com/p/cultural-approaches-to-the-ecliptic)
- A reader comment on that essay (secondhand, attributed to scholar Olomi) says calculation shifted from sidereal to tropical by the 11th century; Abu Ma'shar reportedly used tropical for horoscopes and sidereal for talismans; al-Biruni fully tropical; Masha'allah mostly sidereal — [Celestial Dew (comment; unverified)](https://celestialdew.substack.com/p/cultural-approaches-to-the-ecliptic)
- Chinese xiu are unequal and follow indicator stars (constellational) — [Celestial Dew](https://celestialdew.substack.com/p/cultural-approaches-to-the-ecliptic)

**Traditional purposes of the 28 (Agrippa Bk II ch.33, paraphrased; closely parallels Picatrix)** — all from [Esoteric Archives, Agrippa](https://www.esotericarchives.com/agrippa/agripp2c.htm) unless noted
1. Alnath (Sharatain) — discord; journeys (Picatrix: good for journeys, [RA](https://renaissanceastrology.com/mansionsmoon.html))
2. Allothaim/Albochan (Butain) — finding treasure; retaining captives
3. Achaomazon/Athoray (Thuraiya, Pleiades) — good for sailors, hunters, alchemists (Picatrix talisman for "good things", [RA](https://renaissanceastrology.com/mansionsmoon.html))
4. Aldebaran — harms buildings, wells, mines; drives off creeping things; discord
5. Alchatay (Haqa) — safe return from travel, instruction of scholars, strengthens buildings, health, goodwill (Picatrix: journeys; favor of kings; divinatory dreams, [RA](https://renaissanceastrology.com/mansionsmoon.html))
6. Alhanna (Hana) — hunting, sieges, revenge; harms crops; hinders physicians
7. Aldimiach (Dhira) — gain, friendship, lovers; repels flies; destroys magistery (undoes magic)
8. Alnaza (Nathrah) — love and fellowship among travelers; drives off mice; confines captives
9. Archaam (Tarf) — hinders harvests and travelers; discord (Picatrix: bad for journeys)
10. Algelioche (Jabhah) — strengthens buildings; love, goodwill, help against enemies
11. Azobra (Zubrah) — voyages, trade gain, redemption of captives (Picatrix: power/victory talisman with 12)
12. Alzarpha (Sarfah) — prospers harvests and plantations; hinders sailors; helps servants/companions
13. Alhaire (Awwa) — benevolence, gain, voyages, harvests, freeing captives (Picatrix: love talisman)
14. Achureth (Simak, Spica) — cures the sick; helps sailors; hinders land journeys
15. Agrapha (Ghafr) — recovering treasure, digging pits; divorce/discord; destroys houses and enemies; hinders travelers
16. Azubene (Zubana) — hinders journeys, wedlock, harvests, merchandise; frees captives (Picatrix: prosperity talisman)
17. Alchil (Iklil) — betters bad fortune, makes love durable, strengthens buildings, helps sailors (Picatrix: against theft)
18. Alchas (Qalb, Antares) — discord, sedition, conspiracy against rulers; frees captives; builds
19. Allatha (Shaulah) — sieges, taking cities, expelling people; destroys sailors and captives
20. Abnahaya (Naaim) — tames beasts; strengthens prisons; destroys wealth of societies; compels a person to a place
21. Abeda (Baldah) — harvests, gain, buildings, travelers; causes divorce (Picatrix: good for journeys)
22. Sadahacha (Sa'd al-Dhabih) — flight of servants and captives; healing
23. Zabadola (Sa'd Bula) — divorce, liberty of captives, health
24. Sadabath (Sa'd al-Suud) — mutual love of spouses, soldiers' victory; hurts government execution
25. Sadalabra (Sa'd al-Akhbiyah) — sieges, revenge, destroying enemies, divorce; strengthens prisons and buildings; hastens messengers
26. Alpharg (Fargh al-Awwal) — union and love; health of captives; destroys prisons and buildings (Picatrix: love talisman)
27. Alcharya (Fargh al-Thani) — increases harvests, revenue, gain; heals; hinders buildings; endangers sailors
28. Albotham (Batn al-Hut) — increases harvest and merchandise; safe travel; joy of couples; strengthens prisons; loss of treasure (Picatrix: good for journeys)
- Picatrix journey summary: mansions 1, 5, 11, 13, 21, 28 help journeys; 9, 15, 16 hinder; 14 hinders land journeys — [Renaissance Astrology](https://renaissanceastrology.com/mansionsmoon.html)
- Picatrix Book IV ch.9 gives each mansion's talisman purpose, image, materials, incense, invocation and ruling spirit; Book I ch.4 gives the election list — [Renaissance Astrology](https://renaissanceastrology.com/mansionsmoon.html); Picatrix text excerpts at [Esoteric Archives Picatrix](https://esotericarchives.com/picatrix.htm)

**Modern practice**
- Warnock (Renaissance Astrology) makes mansion talismans with the Moon in the relevant mansion and publishes creation charts; elections for talismans are scarce ("four or five good elections in a year" for ideal conditions) — [Renaissance Astrology](https://renaissanceastrology.com/mansionsmoon.html); [Warnock search summary / RA blog](https://renaissance-astrology.blogspot.com/2017)
- Lunarium's mansion article uses Greer & Warnock's Picatrix names but omits most magical instructions (i.e., mainstream-facing sites present mansions as meanings, not operations) — [Lunarium](https://lunarium.co.uk/articles/lunar-mansions)

### Inferences
- Computation is trivial: `mansion = floor(tropicalMoonLon / (360/28)) + 1`. Moon spends ~0.98 day per mansion (27.3-day sidereal month / 28), so every day has 1–2 mansions — mansions never "exclude" windows by themselves; they *label* them with purposes. That makes them a good matching layer (intent → favorable mansion) rather than a filter.
- Many traditional purposes are archaic/baneful (captives, sieges, destroying enemies, divorce, prisons). A mainstream app must rewrite them into neutral modern intent tags (travel, love/relationship, money/harvest, healing, protection/home, release/banishing) and suppress harmful ones; this is an editorial job, not a computational one.
- Offer a zodiac setting (tropical-equal default; sidereal-equal via ayanamsa offset optional). Star-based unequal boundaries add data-maintenance cost for little mainstream value.
- Assessment: **optional advanced layer**, high fit for a "witchy/traditional" persona, low cost to compute.

### Gaps
- Could not find a citable source for Austin Coppock's specific lunar-mansions work (whether tropical/sidereal, and his published tables). Searches returned only his 2015 almanac and podcast appearances.
- Did not obtain the Greer & Warnock Picatrix translation text directly; Picatrix purposes above are partial (via Renaissance Astrology), with Agrippa used for the full 28.

## Eclipses: traditional avoidance, modern witchcraft views, eclipse seasons, computation

### Takeaway
Electional tradition and most modern electional advice say don't begin things near eclipses; modern witchcraft is split between "avoid, it's chaotic" and "potent for release/banishing, advanced only." Eclipses are rare (4–7 per year, clustered in two ~34.5-day seasons), so treating the eclipse day (and a short buffer) as a flagged/caution window is cheap and widely expected; a full "eclipse season" penalty excludes ~19% of the year and is more contested.

### Cited Findings
- Electional sources advise against starting anything on or near an eclipse ("famous for bringing volatile energy") — [Cafe Astrology: Electional Astrology, Business](https://cafeastrology.com/astrologytopics/best_time_start_business.html)
- One source treats eclipse season as roughly 2 weeks before/after eclipses and risky for launches (single-source convention, not standard) — [search result summary; source in results](https://wellandgood.com/?p=1136395)
- The main Western electional source is Dorotheus of Sidon Book V (1st c. CE) — [Wikipedia: Electional astrology](https://wikipedia.com/wiki/Electional_astrology)
- Greeks and Romans viewed eclipses as negative omens, especially for rulers — [Pagan Grimoire: Can You Do Magic During an Eclipse?](https://www.pagangrimoire.com/can-you-do-magic-during-an-eclipse/); royals sometimes installed substitute kings until an eclipse passed — [Oxford TORCH](https://www.torch.ox.ac.uk/node/4841316)
- Modern witchcraft split: "traditional witchcraft often avoids spellcasting during eclipses, seeing them as chaotic"; others treat eclipse magic as advanced, used especially for removing/banishing; one practitioner says not advisable for beginners — [Pagan Grimoire](https://www.pagangrimoire.com/can-you-do-magic-during-an-eclipse/); [Patheos Starlight: Eclipse Magic](https://www.patheos.com/blogs/starlight/2019/07/eclipse-magic-how-to-harness-the-power-of-eclipses-with-intention/); [Patheos, John Beckett](https://www.patheos.com/blogs/johnbeckett/?p=30344)
- Eclipse season: the Sun takes ~34.5 days to cross the ~34°-wide eclipse zone around each lunar node (range 31–37 days); at least 2, at most 3 eclipses per season; a New Moon within ~17° of a node yields a solar eclipse somewhere on Earth — [Wikipedia: Eclipse season](https://en.wikipedia.org/wiki/Eclipse_season); [Wikipedia: Eclipse cycle](https://www.wikipedia.com/wiki/Eclipse_cycle); [ESA: Predicting eclipses with lunar nodes](https://www.esa.int/ESA_Multimedia/Images/2026/05/Predicting_eclipses_with_lunar_nodes)
- Saros ≈ 6,585.3 days; NASA GSFC maintains canonical solar/lunar eclipse catalogs — [NASA GSFC Lunar Eclipse Saros catalog](https://eclipse.gsfc.nasa.gov/LEsaroscat.html)
- Warnock's published talisman-avoidance rules focus on planetary dignity (e.g., avoid Venus peregrine/combust, Mercury in detriment and retrograde) rather than eclipses — [Renaissance Astrology blog 2017](https://renaissance-astrology.blogspot.com/2017)

### Inferences
- Computation: `astronomia` ships an `eclipse` module (seen in `node_modules/astronomia/lib/eclipse.cjs`) implementing Meeus' eclipse search; alternatively hard-code a dated list from the NASA catalog for the app's year range (only ~4–7 events/yr; e.g., 2026 has a Feb 17 annular solar, Mar 3 total lunar, Aug 12 total solar, Aug 28 partial lunar — researcher's knowledge; verify against NASA before shipping). Eclipse season = Sun within ~17–18° of a lunar node (Kiaros already has `getTrueNodeLongitude`).
- Two eclipse seasons × ~34.5 days ≈ 69 days ≈ 19% of the year if penalized wholesale. A ±3-day buffer around the 4–5 eclipses ≈ 28–35 days (~8–10%). ±1 day ≈ 3–4%.
- Assessment: **core as a flag** (eclipse day ± a short buffer, shown as "caution / not for beginnings; some practitioners use for release"), with intent-dependence (penalize for beginnings/attraction, neutral-or-boost for banishing if the user opts in). Eclipse-season-wide penalty = **optional advanced** setting.

### Gaps
- Could not retrieve a primary traditional text giving a specific day-count before/after eclipses for elections (e.g., Ptolemy's Tetrabiblos rule on eclipse duration of effects, Bonatti, Lilly). The "3 days" / "2 weeks" buffers commonly heard are not sourced here beyond one popular site.
- No sourced Warnock or Coppock statement on eclipses for magic.

## Void-of-course Moon: definitions, computation, practical impact

### Takeaway
"VOC" means very different things: the modern sign-based rule (last exact Ptolemaic aspect → sign ingress, popularized by Al H. Morrison and the calendar tradition) makes the Moon void ~23% of the time (~19% if outer planets count), while Lilly's orb-based reading (~3%) and the Hellenistic 30° rule (<1%) are rare events. Choice of definition is the single biggest determinant of how many windows a ritual-timing feature excludes.

### Cited Findings
**Definitions**
- Hellenistic *kenodromia* ("running in the void," 1st c. CE): Moon is void if she forms no exact Ptolemaic aspect with any planet within the next 30°, regardless of sign boundaries — [Anthony Louis, "Lilly's definition of the VOC Moon"](https://www.goodreads.com/author_blog_posts/21017999-lilly-s-definition-of-the-void-of-course-moon)
- Ancient orb-based version: void when not applying to another planet within orb, so can occur mid-sign; Dorotheus, Antiochus, Firmicus define it by lack of applying aspect with no reference to sign; Rhetorius uses both orb-based and 30° versions — [Medieval Astrology Guide: The Pathless Moon](https://medievalastrologyguide.com/void-moon)
- Sign-based version appears to emerge with Masha'allah / Abu Ma'shar; Bonatti defines void as separated from one planet and not applying to another — [Medieval Astrology Guide](https://medievalastrologyguide.com/void-moon)
- Lilly: "A planet is void of course, when he is separated from a planet, nor doth ... apply to any other" while in its sign; Sue Ward showed "apply" means within joint orbs (moieties), not perfecting within the sign — e.g., Moon 26° Aries applying to Mercury 3° Taurus counts as not void. Orb conventions vary (Dariot moieties; some used 5–6°; Schöner "according the orbs and rays of the planets") — [Anthony Louis](https://www.goodreads.com/author_blog_posts/21017999-lilly-s-definition-of-the-void-of-course-moon)
- Lilly defines by sign boundaries in Christian Astrology p.112 but elsewhere (pp. 238, 386, 401, 467, 471) uses it in Bonatti's sense — [Medieval Astrology Guide](https://medievalastrologyguide.com/void-moon)
- The modern concept (aspect must perfect before sign change) "is based on a misunderstanding of Lilly promulgated by A.H. Morrison" — [Anthony Louis, "When is the Moon truly VOC?"](https://www.goodreads.com/author_blog_posts/21355344-when-is-the-moon-truly-void-of-course); the Morrison view was the popular one when Ward published — [Anthony Louis](https://www.goodreads.com/author_blog_posts/21017999-lilly-s-definition-of-the-void-of-course-moon)
- Popular modern definition: void if the Moon perfects no further major aspect before leaving her sign; can occur every ~2.5 days, minutes to hours (or days) long — [Medieval Astrology Guide](https://medievalastrologyguide.com/void-moon); [Cafe Astrology VOC times](https://cafeastrology.com/void-of-course-moon-times.html)

**Lilly's exceptions**
- Christian Astrology p.122: the Moon void in Taurus, Cancer, Sagittarius or Pisces still "performs somewhat" — [Anthony Louis, "What did Lilly mean by 'hardly'?"](https://www.goodreads.com/author_blog_posts/14889296-what-did-lilly-mean-by-hardly); Lilly and Bonatti say she is much less impeded there, likely because these are dignities of benefics (Moon exalted in Taurus, rules Cancer; Jupiter's Sagittarius and Pisces) — [Medieval Astrology Guide](https://medievalastrologyguide.com/void-moon)
- "Matters go hardly on" = events proceed with difficulty/delay, not necessarily failure; a void Moon in horary usually signals delay — [Medieval Astrology Guide](https://medievalastrologyguide.com/void-moon); contested reading (event "almost never occurs") — [Anthony Louis](https://www.goodreads.com/author_blog_posts/14889296-what-did-lilly-mean-by-hardly)

**Frequency / duration**
- Aggregators count roughly 160 VOC periods per year; durations from minutes to over a day — [My Zodiac AI VOC 2026](https://my-zodiac-ai.com/void-of-course-moon-2026); [Authority Astrology 2026 VOC calendar](https://authorityastrology.com/voc/2026)
- [computed] 2026, modern sign-based, Sun–Saturn only: **23.3% of time**, 158 episodes, mean 12.9h, median 9.7h, max 57h; 73 episodes ≥12h, 24 ≥24h. 2030: 23.5%, 160 episodes, median 8.8h.
- [computed] 2026, modern sign-based incl. Uranus/Neptune/Pluto: **19.0%**, 157 episodes, mean 10.6h, median 6.7h, max 45h (2030: 19.3%).
- [computed] 2026, Lilly-style (not void if Moon comes within combined moiety of an applying aspect before leaving sign; orbs Moon 12, Sun 15, Mer/Ven 7, Mars 8, Jup/Sat 9): **3.5%**, ~30 episodes/yr (2030: 3.0%).
- [computed] 2026, Hellenistic 30° rule (Sun–Saturn): **0.6%**, ~5–7 episodes/yr.
- [computed] Share of 9am–9pm (UTC−5) hours that are modern-VOC: 23.8% (2026) — i.e., no daytime bias; roughly one waking hour in four.
- [inference from above] Applying Lilly's four-sign exemption to the modern rule would remove roughly a third of VOC time (4 of 12 signs), dropping exclusion to ~15–16%.

### Inferences
- Computation (modern): for each Moon sign interval, find exact Ptolemaic aspect perfections (0/60/90/120/180) between Moon and the chosen planet set; VOC starts at the last perfection before ingress and ends at ingress. Root-find on (Moon−planet−aspect) crossing zero; Moon speed ~12–15°/day so 10-minute stepping + bisection is plenty. Kiaros' adapter already exposes the needed longitudes.
- Outer-planet inclusion is a pure convention choice (modern calendars typically include them); it changes exclusion by ~4 points.
- Assessment: **core, but as a configurable flag**, not a hard filter. Default display: modern sign-based (what users see in Llewellyn-style calendars and apps, so the app will be "wrong" in their eyes if it disagrees), shown as "Moon void — good for rest, reflection, finishing; traditionally poor for beginnings." Offer "traditional (Lilly) VOC" as an advanced toggle. Hard-excluding 23% of hours by default is heavy and conflicts with the product's anti-hustle "rest is strategy" voice only if framed as punishment — framing as rest/reflection fits it.

### Gaps
- Did not retrieve a primary source documenting Morrison's own definition or Llewellyn's Astrological Calendar convention text (e.g., whether Llewellyn includes outer planets); relied on Anthony Louis's attribution.
- No published VOC-percentage statistic found; percentages here are researcher-computed and depend on orb/planet assumptions (Lilly-style result is especially orb-sensitive).
- Brennan's *Hellenistic Astrology* not directly accessed; the kenodromia/30° description comes via Anthony Louis and Medieval Astrology Guide.

## Other commonly cited timing factors: Moon out of bounds, Mercury retrograde, ingresses, stations

### Takeaway
These are mostly modern conventions with no consistent magical doctrine. Mercury retrograde and station days are widely recognized by users (worth flagging); Moon out-of-bounds is a modern declination technique whose frequency swings from ~0% to ~36% of the year over the 18.6-year nodal cycle (so it can't sensibly be a filter); ingresses are labels, not scores.

### Cited Findings
- Out of bounds = declination beyond the Sun's maximum (~23°26'–23°28'); Moon is the most frequently OOB body; OOB monthly during the major-standstill phase of the 18.6-year cycle — [Kerykeion: OOB Moon](https://kerykeion.net/content/learn-astrology/declination-out-of-bounds-moon); [Augurine OOB](https://www.augurine.com/learn/declination/out-of-bounds); [Lunarium OOB](https://lunarium.co.uk/articles/out-of-bounds)
- OOB is "best treated as a modern declination convention rather than an ancient doctrine"; interpreted as intensified/unconventional emotional expression — [Kerykeion](https://kerykeion.net/content/learn-astrology/out-of-bounds-moon)
- [computed] Moon OOB (|dec| > 23.44°): **36.0% of 2026** (max |dec| 28.4°, near major standstill) vs **0.6% of 2030** (max 23.6°).
- Mercury retrograde: synodic cycle ~115 days; practitioners split — some avoid new starts, communication spells, contracts; others dispute the idea that all magic should cease; cautious timing still allows spells for clear communication — [Grimoire: Retrograde planets magick](https://grimoire-3sj.pages.dev/encyclopedia/retrograde-planets-magick); [Patheos Agora: Simple Witchery](https://www.patheos.com/blogs/agora/2023/08/simple-witchery-blue-moon-with-mercury-retrograde/); [Ali Murray substack](https://alimurray.substack.com/p/modern-witchs-guide-to-mercury-retro)
- Traditional talisman practice (Warnock) avoids Mercury in detriment and retrograde for Mercury talismans — i.e., retrogradation matters for the planet being used, not globally — [Renaissance Astrology blog 2017](https://renaissance-astrology.blogspot.com/2017)
- Popular electional advice avoids Mercury, Venus or Mars retrograde and favors a waxing Moon / start shortly after New Moon — [Cafe Astrology Electional Business](https://cafeastrology.com/astrologytopics/best_time_start_business.html)
- Stations: station days described as the most intense point; days around outer-planet stations "more noticeable than the retrograde period itself"; shadow periods carry some retrograde flavor — [Astrostyle: Stationing Planets](https://astrostyle.com/astrology/stationing-planets/)
- No empirical evidence that retrogrades or stations affect spell outcomes; advice is tradition/practice-based — [Scientific American](https://www.scientificamerican.com/article/how-to-survive-mercury-in-retrograde/)

### Inferences
- Mercury retrograde: **core as a flag** (user expectation is very high; Kiaros already has `isPlanetRetrograde`), intent-scoped (penalize communication/contracts/new tech starts; neutral or favorable for "re-" work: review, return, revision). Retrograde of the ritual's ruling planet (traditional talismanic rule) is a natural **advanced** extension.
- Station days (±1 day of a station, especially Mercury/Venus/Mars): **optional advanced** caution flag.
- Moon OOB: **noise for a mainstream score**; at most an informational label for the advanced layer, since its frequency depends on the 18.6-year cycle (in 2026 it would flag over a third of the year).
- Planetary ingresses: **informational labels** (e.g., "Venus enters Taurus today"), not score inputs; no consistent ritual-timing doctrine found.

### Gaps
- No traditional (pre-modern) source found on Moon OOB in elections; the Mercury-retrograde-in-magic material is mostly practitioner blogs.
- No sourced doctrine on planetary ingress days as ritual-timing factors.
