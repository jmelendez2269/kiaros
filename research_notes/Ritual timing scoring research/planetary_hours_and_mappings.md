# Planetary Hours Practice and Intention-to-Timing Mappings in Magical Traditions

Scope note: the primary-text findings come from the online transcriptions at esotericarchives.com: Mathers' *Key of Solomon*, the *Heptameron* attributed to Peter de Abano, and Agrippa's *Three Books*, Book II. Modern-practice findings come mostly from practitioner blogs and a few books, and are weaker sources. sacred-texts.com returned HTTP 403. I could not reach the actual text of Cunningham's books, the Llewellyn Moon Sign Book, Jason Miller's writing, or Coppock's. Claims attributed to those authors are listed under Gaps unless a source was found.

## How are planetary days and hours computed, and how do sources handle unequal vs. equal hours and high latitudes?

### Takeaway
The standard method takes sunrise to sunset and divides it into 12 "unequal" (temporal) hours, then divides sunset to the next sunrise into another 12. The hours follow the Chaldean order (Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon), and the day's ruler takes the first hour after sunrise. Agrippa already notes that some people used equal hours and argues against it. No source found gives a practitioner convention for polar day or polar night. At least one software library simply refuses to compute hours there.

### Cited Findings
- **Chaldean order:** the seven classical planets are listed slowest to fastest as seen from Earth: Saturn, Jupiter, Mars, Sun, Venus, Mercury, Moon. The planet that rules the first hour after sunrise is the ruler of the weekday. — [Wikipedia: Planetary hours](https://en.wikipedia.org/wiki/Planetary_hours); [Renaissance Astrology (Warnock)](https://renaissanceastrology.com/planetaryhoursarticle.html)
- **Weekday derivation:** 24 hours divided by 7 planets leaves a remainder of 3. So each day's first hour falls to the planet three places further along the Chaldean order than the previous day's. That yields Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, which matches the English and Romance weekday names. — [Wikipedia](https://en.wikipedia.org/wiki/Planetary_hours)
- **"Chaldean order" is a modern label:** the term first appears in *Popular Science* in January 1895. The order itself likely comes from a 2nd-century BC Hellenistic innovation rather than from Babylonian astrology (Zerubavel 1989). Vettius Valens and Dio Cassius describe the hourly succession. Valens begins the day at sunset, following Greek and Babylonian practice. — [Wikipedia](https://en.wikipedia.org/wiki/Planetary_hours)
- **Unequal hours (Warnock's method):** the day runs from sunrise to sunrise. Divide the daylight interval and the night interval by 12 each, working in seconds to avoid rounding error. Hours are equal only at the equinoxes. William Lilly called these "unequal hours." — [Renaissance Astrology](https://renaissanceastrology.com/planetaryhoursarticle.html)
- **Hour length:** a modern witchcraft guide notes that a planetary hour "could be 18 minutes or well over an hour depending" on season and place. — [The Alt Path](https://thealtpath.net/planetary-days-and-hours-for-witchcraft)
- **Latitude effect:** Barrett's *The Magus* (1801) observes that planetary hours depart further from clock hours with distance from the equator and nearness to the solstices. — [Wikipedia, fn. 3](https://en.wikipedia.org/wiki/Planetary_hours)
- **Agrippa on equal vs. unequal hours (Book II ch. 34):** he says most astrologers divide day and night into twelve *equal* hours each. He argues the magicians' view is that hours are unequal: "the ascensions of fifteen degrees in the Eclipticke constituteth an unequall or planetary hour." The length is found from tables of oblique ascensions for the region. This is a sidereal or ascensional definition, distinct from simply dividing the sunrise-to-sunset span by 12. — [Esoteric Archives, Agrippa II](https://www.esotericarchives.com/agrippa/agripp2c.htm)
- **Heptameron:** each day's ruling spirit also rules the first hour of that day, and the hours then pass to the planets in order. The text gives separate angel-name lists for day hours and night hours. — [Esoteric Archives, Heptameron](https://www.esotericarchives.com/solomon/heptamer.htm)
- **Software differences:** calculators can differ by several minutes because they define sunrise differently. One program uses the upper limb of the Sun and another the center. A Saturn hour differed by about 4 min 36 s between two programs. — [Kerykeion/search summary](https://kerykeion.net/content/learn-astrology/traditional-planetary-hours-calculation); [Renaissance Astrology](https://renaissanceastrology.com/planetaryhoursarticle.html)
- **High latitudes in software:** the open-source `stellium` library gets sunrise and sunset from Swiss Ephemeris. When the Sun is circumpolar it raises `ValueError("Sun is circumpolar at latitude …")`. Its window function skips those days ("# Skip days with circumpolar sun"). It has no equal-hour fallback. — [stellium source](https://stellium.readthedocs.io/en/stable/_modules/stellium/electional/planetary_hours.html)
- **Polar day and night as facts:** polar night (night longer than 24 h) occurs only inside the polar circles. Refraction makes polar day longer than polar night. — [Wikipedia: Polar night](https://www.wikipedia.com/wiki/Polar_night); [timeanddate: midnight sun](https://www.timeanddate.com/astronomy/midnight-sun.html)

### Inferences
- An implementation needs a stated policy for days with no sunrise or sunset. The options are to skip them (as `stellium` does), fall back to equal 2-hour blocks starting from local midnight or solar noon, or use twilight times. None of these has textual support in the traditional sources. Equal hours are the most defensible fallback, because Agrippa records that "most astrologers" of his day already used equal hours.
- The sunrise definition (upper limb with refraction, as in the US Naval Observatory convention, or disk center) should be fixed and documented, since it moves hour boundaries by minutes.
- Agrippa's ascensional definition is a third variant, beside "divide by 12" and "equal hours." Almost no modern calculator uses it.

### Gaps
- I found no source documenting how practitioners in Scandinavia, Alaska, or Antarctica actually handle planetary hours during polar day or night.
- I could not check what Picatrix says about computing hours.

## How important is the planetary hour relative to other factors? Is the hour alone sufficient?

### Takeaway
The Hermetic and Renaissance sources unanimously treat the hour as one condition among several. The Key of Solomon wants the day *and* the hour plus the Moon's phase and sign. Agrippa wants the planet dignified, the day and hour, *and* the Moon ("nothing without the assistance of the Moon"). Picatrix puts weight on the Ascendant and its lord and on the Moon. The modern Renaissance-revival view (Warnock) calls the hour a "secondary technique." Popular modern witchcraft treats the hour as a flexible enhancer: if the day is wrong, use the matching hour and adapt the spell.

### Cited Findings
- **Key of Solomon (Mathers, Bk I ch. 2):** working on both the planet's day and its hour makes experiments succeed better, and omitting one condition can prevent success. The Moon should be increasing in light, from new toward full. The waning Moon suits war and discord. Nothing should begin while the Moon is conjunct the Sun. A simplified rule is offered for those who find the sign rules too hard: work after the Moon leaves the Sun's beams and becomes visible. The text does *not* say the hour alone is enough. — [Esoteric Archives, Key of Solomon](https://www.esotericarchives.com/solomon/ksol.htm)
- **Agrippa II ch. 29:** place the planet "fortunate, and powerful," ruling the day, hour, and figure of heaven. "Thou shalt do nothing without the assistance of the Moon." Observe Mercury, and avoid oppositions and squares from Saturn or Mars. **Ch. 30:** planets are strongest in their own dignities and in angles, not combust. The Moon must not be void of course, eclipsed, combust, opposite the Sun, or hindered by Saturn or Mars. **Ch. 32:** the Moon is the "Golden Chain" passing all celestial influence down. Without her "we cannot at any time attract the power of the superiors." The text does not explicitly rank the hour against the planet's dignity; it requires all of them. — [Esoteric Archives, Agrippa II](https://www.esotericarchives.com/agrippa/agripp2c.htm)
- **Heptameron:** operate when the Moon is increasing and "equal" (roughly first quarter), not combust. The circle is drawn for the first hour of the Lord's day in spring. Seals are made in the correct hour and ideally in the correct sign: Sunday/Leo, Monday/Cancer, Tuesday/Aries or Scorpio, Wednesday/Gemini, Virgo or Capricorn, Thursday/Sagittarius or Pisces, Friday/Taurus or Libra. The pentacle is made on a Mercury day and hour with the Moon increasing. — [Esoteric Archives, Heptameron](https://www.esotericarchives.com/solomon/heptamer.htm)
- **Picatrix (excerpts as reported):** talisman recipes repeatedly require a fortunate Ascendant whose lord is strong, direct, and not cadent, retrograde, or combust. They also require the Moon free of the malefics, and sometimes a specific planetary hour. A practitioner commentary says Picatrix favors lunar *speed* over lunar *phase*. — [Renaissance Astrology, Picatrix talismans](https://renaissanceastrology.com/picatrix22talismans.html); search summary of practitioner commentary (secondary)
- Some Picatrix-tradition instructions put the hour first, others the Ascendant, others the Moon's phase or mansion. A practitioner blog argues the tradition is not uniform. — [Mysticryst blog](https://mysticryst.com/blogs/the-mystic-journal/why-medieval-astral-magic-wasnt-about-waiting-for-the-right-planet) (secondary, low authority)
- **Warnock (modern Renaissance revival):** planetary hours "may or may not be effective as the sole factor for an election." He calls them a secondary technique to combine with other factors. For talismans the hour matters more than the day, but he also requires the planet dignified, rising or culminating, and unafflicted, with the Moon unafflicted. He reports roughly 60–70% correspondence when he logged hours against events over a week. — [Renaissance Astrology](https://renaissanceastrology.com/planetaryhoursarticle.html)
- **Modern witchcraft (The Alt Path):** plan the day first, then choose the best hours. You can work on a different day if the hour matches, but "adapt the spell." Also watch for void-of-course Moon. — [The Alt Path](https://thealtpath.net/planetary-days-and-hours-for-witchcraft)
- **Jason Miller:** the only finding was a 2015 report that he holds financial magic "can't be done in a vacuum" and must sit alongside practical steps such as budgeting. That suggests timing is one layer among many for him, but it is not a statement about hours. — [Renaissance Astrology blog, 2015](https://renaissance-astrology.blogspot.com/2015)

### Inferences
- A scoring model faithful to the traditional sources would weight the Moon's condition (phase, not void, not combust, unafflicted) and the significator planet's dignity at or above the hour. The hour would be a modest bonus, with the day ruler adding a smaller bonus. Treating "hour alone" as sufficient matches modern folk and witchcraft practice, not the grimoires.
- Every primary source agrees on avoiding the Moon conjunct or combust the Sun. That makes the exact new moon a negative for most constructive work in the Hermetic stream, which conflicts with the modern "new moon = beginnings" view (see below).

### Gaps
- I could not reach Christopher Warnock's or Austin Coppock's (*36 Faces*) fuller statements on weighting, or the Llewellyn almanac's treatment of hours.
- I found no direct Jason Miller statement on whether the hour alone suffices.
- I could not read the primary Picatrix text (the Atallah or Greer–Warnock translations) to confirm the lunar speed vs. phase claim.

## Planetary rulership of purposes: grimoire lists vs. modern Wiccan and folk lists

### Takeaway
The grimoires and modern lists agree closely on the core of each planet. They differ in that the grimoires keep the "malefic" offices: Saturn for destruction and necromancy, Mars for war and wounding, Mercury for theft and deceit. Modern witchcraft recasts these as protection, banishing, boundaries, and uncrossing. The Moon in the grimoires is about travel, messages, and water. Modern lists make it about intuition, rest, dreams, and the psychic.

### Cited Findings
- **Key of Solomon (Mathers, Bk I ch. 2)**, per planet's days and hours:
  - Saturn: souls of the naturally dead; buildings; familiars in sleep; business and learning; destruction, death, discord.
  - Jupiter: honours, riches, friendships, health, attaining desires.
  - Mars: war, military honour, courage, defeating enemies; ruin, wounding, death.
  - Sun: wealth, hope, gain, fortune, divination, favour of princes, dissolving hostility, making friends.
  - Venus: friendship, kindness, love, pleasant undertakings, travel.
  - Mercury: eloquence, intelligence, business, science, divination, answers about the future; theft, writing, deceit, trade.
  - Moon: embassies, voyages, messages, navigation, reconciliation, love, trade by water.
  - Saturn, Mars, and Moon hours suit speaking with spirits. Mercury hours suit recovering stolen goods.
  - Source: [Esoteric Archives, Key of Solomon](https://www.esotericarchives.com/solomon/ksol.htm)
- **Key of Solomon, Moon by element:**
  - Earth signs: necromancy, recovering stolen goods.
  - Fire signs: love, grace, invisibility.
  - Water signs: hatred, discord, destruction.
  - Air signs: "unusual experiments."
  - Source: [Esoteric Archives, Key of Solomon](https://www.esotericarchives.com/solomon/ksol.htm)
- **Heptameron**, offices of each day's spirits:
  - Sunday: gold, gems, riches, favour, ending enmities, honours, causing or removing sickness.
  - Monday: silver; transporting things; swift horses; revealing past and future secrets.
  - Tuesday: war, death, burning, soldiers; sickness or health.
  - Wednesday: metals; revealing past, present, and future; swaying judges; victory; restoring lost sciences; healing; raising the poor; binding or loosing spirits; opening locks.
  - Thursday: women's affection, cheerfulness, settling quarrels, soothing enemies, healing, bringing or removing losses.
  - Friday and Saturday were not captured in the portion I read.
  - Source: [Esoteric Archives, Heptameron](https://www.esotericarchives.com/solomon/heptamer.htm)
- **Agrippa II ch. 38–42 (image chapters, as summarized):** Jupiter for felicity and honour, Venus for favour and love, Saturn (among other things) for prolonging life. — [Esoteric Archives, Agrippa II](https://www.esotericarchives.com/agrippa/agripp2c.htm)
- **Modern witchcraft (The Alt Path, 2025):**
  - Sunday/Sun: road-opening, success, study.
  - Monday/Moon: rest, meditation, journaling, shadow work, planning spells.
  - Tuesday/Mars: uncrossing, protection, banishing, boundaries, consecrating tools, stopping gossip, reversing hexes, rekindling love.
  - Wednesday/Mercury: communication, business, marketing, travel, learning, interviews, persuasion, habits.
  - Thursday/Jupiter: abundance, wealth, luck, healing, growth, threshold work, large goals.
  - Friday/Venus: love, self-love, glamour, confidence, repairing love (with the caution "never try and force someone to love you").
  - Saturday/Saturn: protection, blessings, uncrossing, return-to-sender, house blessings, wards.
  - Source: [The Alt Path](https://thealtpath.net/planetary-days-and-hours-for-witchcraft)
- **Warnock examples:** Mars hour for arguments; Jupiter for profit and business deals; Venus for pleasure and asking someone out; Mercury for calls, emails, and texts. — [Renaissance Astrology](https://renaissanceastrology.com/planetaryhoursarticle.html)
- **Cunningham's influence:** his *Encyclopedia of Magical Herbs* (1985) is credited with bringing planetary and elemental correspondence tables to a mass audience. His format is widely copied. — [grimoire encyclopedia page](https://grimoire-3sj.pages.dev/encyclopedia/correspondence-tables-spellwork) (secondary)

### Consolidated mapping table

Legend for tradition:
- **H** = Hermetic/Renaissance: Key of Solomon (KoS), Heptameron (Hept), Agrippa (Agr)
- **W** = Wiccan/modern pagan, including modern witchcraft blogs (AP = The Alt Path)
- **F** = folk/hoodoo-adjacent modern practice

**Uncited** means a common modern convention I could not tie to a source in this session. Treat it as a hypothesis to verify, not a finding.

| Intention | Planet(s) (tradition) | Signs / element | Moon direction / phase | Conflicts / notes |
|---|---|---|---|---|
| Love / attraction | Venus (H: KoS "love, friendship"; W: AP Friday). Also Moon (H: KoS lists "love, reconciliation" under the Moon). Jupiter (H: Hept Thursday "women's affection") | **H, KoS:** Moon in *fire* signs for love and grace. Venus signs Taurus/Libra for Friday sigils (Hept). **W:** water or earth signs (uncited) | Waxing (H: KoS; W: general attraction rule, [Wicca Living](https://wiccaliving.com/wiccan-full-moon-ritual/)) | KoS puts love under **fire** Moon signs, while modern lists usually give it to Venus-ruled or water signs (uncited). AP adds an ethical caveat against coercion. |
| Money / prosperity | Jupiter (H: KoS "riches"; W: AP Thursday). Sun (H: KoS "wealth, gain"; Hept Sunday "gold, riches"). Mercury for trade (H) | Earth signs in modern practice (Llewellyn blog: earth Moon suits finance, [Llewellyn journal](https://feedback.llewellyn.com/journal/print.php?id=2329)). Hept Thursday sigils: Sagittarius/Pisces | Waxing (H and W) | Grimoires split money between Sun (gold) and Jupiter (riches). Modern lists favour Jupiter, plus Venus or the Sun in some lists (uncited). |
| Protection | Mars (W: AP Tuesday). Saturn (W: AP Saturday "wards") | Uncited | Waxing to build a shield, waning to drive off harm (W, uncited) | The grimoires frame Mars and Saturn as *hostile* (war, destruction). The modern "protection" office is a reinterpretation. |
| Healing / health | Jupiter (H: KoS "health"; Hept Thursday; W: AP). Sun (H: Hept Sunday "remove sickness"). Mercury (H: Hept Wednesday) | Uncited | Waxing to increase health, waning to shrink illness (W, uncited) | Hept gives *both* healing and sickening to several days. The direction is set by intent, not the planet. |
| Banishing / release | Saturn (H: KoS destruction; W: AP return-to-sender, uncrossing). Mars (W: AP banishing) | KoS: Moon in **water** signs for "hatred, discord, destruction" | **Waning** (H: KoS waning suits "war and discord"; W). Dark moon (W, see next section) | Modern sources disagree on waning vs. dark moon (below). KoS assigns destructive work to water Moon signs, the opposite of modern use of water for emotion and healing. |
| Courage / victory | Mars (H: KoS "courage, defeating enemies"). Mercury for "victory" (H: Hept Wednesday) | Aries/Scorpio for Tuesday sigils (Hept). Fire signs (Llewellyn blog: "feisty") | Waxing (uncited) | |
| Communication / study | Mercury (H: KoS eloquence, science, writing; W: AP; Warnock: calls, emails). Sun for study (W: AP Sunday) | Air Moon signs ease communication (Llewellyn blog). Gemini/Virgo for Wednesday sigils (Hept) | Waxing (uncited) | Grimoires also give Mercury theft and deceit. |
| Career / honours / favour | Sun (H: KoS "favour of princes"; Hept "honours"). Jupiter (H: KoS "honours"). Mercury for interviews (W: AP) | Uncited (commonly Capricorn/10th house in modern astrology) | Waxing | The grimoires frame this as favour from superiors. |
| Fertility | Moon, Venus (W, uncited) | Water signs (uncited) | Waxing to full (uncited) | No primary-text finding. Agrippa ch. 32 gives the Moon governance of "generation, increase, and decrease" ([Agrippa II](https://www.esotericarchives.com/agrippa/agripp2c.htm)), which supports the Moon. |
| Divination / prophecy | Mercury (H: KoS "divination, answers about the future"; Hept Wednesday). Sun (H: KoS "divination"). Moon (H: Hept Monday "secrets past and future"; W) | KoS: earth Moon signs for necromancy; air signs for "unusual experiments" | Full moon (W, general); dark moon (W, [Mysticryst](https://mysticryst.com/blogs/the-mystic-journal/dark-moon-vs-new-moon-understanding-difference-magic)) | The grimoires give divination to **Mercury and the Sun**; modern practice gives it mostly to the Moon. |
| Cleansing / purification | Moon, Saturn (W, uncited) | Water signs (uncited) | Waning (W, uncited) | No primary-text finding. |
| New beginnings | Sun for road-opening (W: AP Sunday) | Aries / fire (uncited) | **H:** first visible crescent after the Sun's beams (KoS), never at conjunction. **W:** new moon ([search summary](https://mysticryst.com/blogs/the-mystic-journal/dark-moon-new-moon-magic-shadow-work-beginnings)) | Direct conflict: KoS forbids beginning work at the Sun–Moon conjunction, while modern practice treats the new moon as the moment for beginnings. Practitioners who define the "new moon" as the first crescent remove the conflict. |
| Grief / mourning | Saturn, Moon (uncited) | Water signs (Llewellyn 2023: time alone in water-sign Moon, [issuu excerpt](https://issuu.com/llewellyn/docs/9780738763972)) | Waning or dark (uncited) | No primary source found. Kiaros' anti-hustle voice suits Monday/Moon "rest" (AP). |
| Ancestors / the dead | Saturn (H: KoS "souls of those who died natural deaths"). Mars for those slain in battle (KoS). Moon (H: KoS spirit-speech hours) | KoS: earth Moon signs for necromancy | Waning or dark (W, uncited). Samhain season (W) | The strongest grimoire support of any intention: Saturn and Earth. |
| Creativity | Venus, Sun (uncited). Mercury for craft (uncited) | Fire or air (uncited) | Waxing (uncited) | No primary-text finding. |
| Justice / legal | Jupiter (uncited, modern). Mercury to sway judges (H: Hept Wednesday). Sun for favour of authorities (H) | Libra (uncited) | Waxing for a favourable ruling (uncited) | The grimoire support for courts is **Mercury** (Hept), while modern lists usually give justice to Jupiter (uncited). |

### Inferences
- Where Kiaros wants "warm, grounded" framing, the modern lists (Mars and Saturn as protection and boundaries) suit better than the grimoire framing (destruction, discord). Citing both and naming the tradition is the honest approach.
- The KoS element-of-Moon scheme does not match modern element associations; it puts love under fire and destruction under water. A table that blends the two without flagging this would be misleading.

### Gaps
- I could not read Cunningham's actual day and planet lists in *Wicca: A Guide for the Solitary Practitioner*, *Earth, Air, Fire & Water*, or the *Encyclopedia of Magical Herbs*.
- I did not get Agrippa's Book I chapters 23–29 (things under each planet) in full.
- I did not capture the Heptameron's Friday and Saturday offices.
- Fertility, cleansing, creativity, grief, and justice planet assignments are uncited modern conventions.

## Moon phases and moon signs in timing

### Takeaway
All traditions agree that the waxing Moon is for increasing and drawing, and the waning Moon for decreasing, banishing, or "war and discord" (KoS). They disagree on (a) whether the new moon or conjunction is good for beginnings, (b) whether the dark moon (the 1–3 invisible days) is for banishing, divination, or rest, and (c) how moon signs map to purposes. KoS has its own elemental scheme. Llewellyn-style modern almanacs use mood-based element readings.

### Cited Findings
- **KoS:** work while the Moon increases from new to full. Waning suits war and discord. Never begin at the Sun–Moon conjunction. A simplified rule is to work once the Moon has emerged from the Sun's beams. — [KoS](https://www.esotericarchives.com/solomon/ksol.htm)
- **Heptameron:** Moon increasing and "equal" (roughly first quarter), not combust. — [Heptameron](https://www.esotericarchives.com/solomon/heptamer.htm)
- **Agrippa:** the Moon's quarters are, in order, hot-moist, hot-dry, cold-dry, cold-moist. The Moon must not be void of course, combust, or opposite the Sun. A full Moon (opposition) is listed as a *hindrance*. — [Agrippa II](https://www.esotericarchives.com/agrippa/agripp2c.htm)
- **Modern Wicca:** many books describe the waxing Moon for attracting and the waning Moon for banishing. Some Witches refrain from magic just before the new moon to refresh their energy. — [Wicca Living](https://wiccaliving.com/wiccan-full-moon-ritual/) (secondary)
- **Dark moon vs. new moon (modern):**
  - Definitions: dark moon is the invisible days before the new moon; new moon is either the conjunction or the first crescent, depending on the source.
  - Dark moon: commonly used for banishing, shadow work, invisibility, return-to-sender, and divination.
  - New moon: commonly used for intentions and beginnings, and *not* recommended for banishing, which belongs to the waning Moon.
  - Some sources call fear of the dark moon a "fear-based myth." Sources disagree on whether the dark window is 1–3 days or longer.
  - Sources: [Mysticryst](https://mysticryst.com/blogs/the-mystic-journal/dark-moon-vs-new-moon-understanding-difference-magic); [Inked Goddess](https://inkedgoddesscreations.com/blogs/the-inked-grimoire/how-to-work-with-the-dark-moon); [grimoire encyclopedia](https://grimoire-3sj.pages.dev/encyclopedia/dark-moon-workings) (all practitioner blogs)
- **Picatrix:** reportedly prioritizes lunar speed and freedom from malefics over phase. The 28 lunar mansions are used for elections (Book I ch. 4) and talismans (Book IV ch. 9). — [Renaissance Astrology, mansions](https://renaissanceastrology.com/mansionsmoon.html); [Picatrix talismans](https://renaissanceastrology.com/picatrix22talismans.html)
- **Llewellyn (Sally Cragin, Moon Sign Book forecaster, blog):**
  - Fire-sign Moon: feisty or impulsive.
  - Earth-sign Moon: suits finance and practical matters.
  - Air-sign Moon: easy communication.
  - Water-sign Moon: sensitive.
  - The 2023 Moon Sign Book suggests alone time and meditation in water-sign Moons.
  - The almanac has a "Choose the Best Time for Your Activities" section that I could not read.
  - Sources: [Llewellyn journal](https://feedback.llewellyn.com/journal/print.php?id=2329); [2023 Moon Sign Book on issuu](https://issuu.com/llewellyn/docs/9780738763972)

### Inferences
- The Hermetic sources treat the full Moon (opposition to the Sun) as a hindrance (Agrippa ch. 30). Modern Wicca treats it as the peak of power (the esbat). This is a real conflict a scoring model must pick a side on, or expose to the user.
- Void-of-course Moon appears as a negative in both Agrippa and modern witchcraft (AP). It is a safe universal penalty.

### Gaps
- I could not read the Llewellyn Moon Sign Book's activity tables directly.
- I could not read Cunningham's own phase guidance.
- No scholarly source traces when "dark moon" became a distinct modern category.

## Wheel of the Year and seasons as timing; Southern Hemisphere conventions

### Takeaway
Southern Hemisphere pagans mostly shift the sabbats 180°, so that Samhain falls about 30 April or 1 May and Yule about 21 June. A minority keep the Northern calendar dates. Some argue for local-ecology wheels, since the seasons aren't a clean six-month mirror. The Heptameron already uses season as a ritual variable, with seasonal angels and the circle drawn in spring.

### Cited Findings
- Southern Hemisphere pagans typically shift the dates by 180°: Samhain 30 April, Yule 21 June, Imbolg 31 July, Ostara 23 September. — [Spiral Nature](https://www.spiralnature.com/spirituality/southernhemispherepaganism/)
- Some sources give Samhain as 30 April, others 1 May. — [Tragic Beautiful](https://tragicbeautiful.com/blogs/book-of-spells/southern-hemisphere-sabbat-dates); [Spells8](https://spells8.com/wheel-of-the-year-2025-southern-hemisphere/)
- There are two approaches: a seasonal shift and a calendar approach that keeps Northern dates. The seasons are not simply reversed by six months, and the question is still actively debated. Using Northern dates is not "inauthentic." — [grimoire encyclopedia](https://grimoire-3sj.pages.dev/encyclopedia/southern-hemisphere-wheel); [Patheos, Hearth Witch Down Under](https://www.patheos.com/blogs/hearthwitchdownunder/?p=422)
- There is an Australian-specific seasonal festival discussion, and an explicit Southern Hemisphere Wheel from Pagaian. — [Wikibooks: Australian Esoterica](https://en.wikibooks.org/wiki/Australian_Esoterica/Seasonal_Festivals); [Pagaian](https://pagaian.org/2024/02/01/a-southern-hemisphere-wheel-of-the-year/)
- **Heptameron:** the circle includes the current season's name and angels. The four seasons each have their own angels and "head of sign." The circle is drawn for the first hour of Sunday in spring. — [Heptameron](https://www.esotericarchives.com/solomon/heptamer.htm)

### Inferences
- An app should base sabbats on the user's hemisphere by default, using the solstice, equinox, or cross-quarter shifted 180° for latitude below 0. It should offer a "Northern calendar" override. Cross-quarters are best computed astronomically (the Sun at 15° of the fixed signs) rather than from fixed dates, since sources disagree by a day.
- Planetary hours and moon phases are hemisphere-neutral. Only the seasonal and sabbat layer flips.

### Gaps
- I did not establish how widely each Southern Hemisphere convention is used; no survey data was found.
- I found no source on equatorial or tropical practitioners, where seasonal sabbat imagery doesn't apply.
