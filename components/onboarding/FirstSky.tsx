"use client";

import { useEffect, useState } from "react";
import type { PlaceSearchResult } from "@/lib/artifacts/fulfillment/place-search";
import type { NatalChart, ZodiacSign } from "@/types/blueprint";
import s from "./FirstSky.module.css";

export type FirstBirth = {
  display_name: string;
  birth_date: string;
  birth_time: string | null;
  birth_time_unknown: boolean;
  birth_time_approximate?: boolean;
  birth_city: string;
  birth_state?: string;
  birth_country?: string;
  birth_lat: number;
  birth_lng: number;
  birth_tz: string;
};

const placements = {
  sun: ["Sun", "What grounds you", "Astrologers read the Sun as a symbol of identity. When do you feel most like yourself?"],
  moon: ["Moon", "How you process feelings", "The Moon represents emotional needs in astrology. Think of the last time you felt unsettled. What helped?"],
  rising: ["Rising", "How you meet the world", "Your rising sign was on the eastern horizon when you were born. Astrologers connect it with first impressions. How do you approach an unfamiliar room?"],
} as const;
type Point = keyof typeof placements;
export type SkyFeedback = Partial<Record<Point, "yes" | "no">>;

const themes: Record<ZodiacSign, [string, string]> = {
  Aries: ["starting small", "Try one bold first step before deciding what comes next."],
  Taurus: ["finding a steady rhythm", "Choose a small ritual you can repeat, like making tea before opening a notebook."],
  Gemini: ["thinking out loud", "Try talking an idea through or writing a few lines to hear yourself think."],
  Cancer: ["feeling at home", "Bring a familiar comfort with you, like a favorite mug or a photo."],
  Leo: ["showing your work", "Share something unfinished with someone who cheers you on."],
  Virgo: ["tending to details", "Choose one small thing you can make a little easier today."],
  Libra: ["finding balance", "Notice where you’ve made room for others. What would make room for you too?"],
  Scorpio: ["exploring beneath the surface", "Write down the thought you keep coming back to. What makes it matter?"],
  Sagittarius: ["following your curiosity", "Follow a question that interests you for ten minutes, wherever it takes you."],
  Capricorn: ["building in stages", "Think of a goal you care about. What would the first milestone look like?"],
  Aquarius: ["trying a new approach", "Change one familiar routine and notice what becomes possible."],
  Pisces: ["making space for imagination", "Take a quiet minute and picture how you’d like the day to feel."],
};

function points(chart: NatalChart): Point[] {
  return chart.birthTimeUnknown || !chart.rising ? ["sun", "moon"] : ["sun", "moon", "rising"];
}

function signOf(chart: NatalChart, p: Point) {
  return p === "rising" ? chart.rising : chart[p].sign;
}

export function endorsedInsight(chart: NatalChart, feedback: SkyFeedback) {
  const p = points(chart).find(key => feedback[key] === "yes");
  if (!p) return undefined;
  const sign = signOf(chart, p);
  return sign + " " + placements[p][0] + " · " + themes[sign][0];
}

// Fixed zodiac with Aries at the left. Separate radii keep conjunctions selectable.
function xy(degrees: number, radius: number) {
  const a = degrees * Math.PI / 180;
  return [220 - Math.cos(a) * radius, 220 + Math.sin(a) * radius].map(n => Number(n.toFixed(3)));
}

export function SkyArt({chart, caption, active, onSelect, stage = 3}: {
  chart?: NatalChart;
  caption: string;
  active?: Point;
  onSelect?: (key: Point) => void;
  stage?: number;
}) {
  const markers = chart ? points(chart).map((p, i) => {
    const angle = p === "rising" ? chart.ascendantLongitude : chart[p].longitude;
    const [x, y] = xy(angle ?? 0, 150 - 53 * i);
    return {p, x, y, angle};
  }).filter(m => m.angle != null) : [];
  return <aside className={s.sky}>
    <div className={s.wheel}>
      <svg aria-hidden="true" viewBox="0 0 440 440">
        {Array.from({length: 120}, (_, i) =>
          <circle key={i} cx={(i * 73) % 433} cy={(i * i * 31) % 437} r={i % 7 ? .8 : 1.5}
            fill="#fff" opacity={i % 4 < stage ? .65 : .16} />)}
        {[44,97,150,170,207].map((r,i) =>
          <circle key={r} cx="220" cy="220" r={r} stroke="#d8c4a8" strokeOpacity={i > 2 ? .5 : .25}
            strokeDasharray={i < 3 ? "2 5" : undefined} fill="none" />)}
        {Array.from("♈♉♊♋♌♍♎♏♐♑♒♓", (glyph,i) => {
          const [x, y] = xy(i * 30 + 15, 188);
          return <g key={glyph} opacity={stage ? .95 : .45}>
            <path d="M13 220H50" stroke="#d8c4a866" transform={"rotate(" + (-30*i) + " 220 220)"} />
            <text x={x} y={y+7} fontSize="19" textAnchor="middle" fill="#f1d7a8">{glyph}︎</text>
          </g>;
        })}
        <path d="M220 187Q221 219 245 220Q221 221 220 253Q219 221 195 220Q219 219 220 187" fill="#fbe2b9" className={s.glow}/>
        {chart && (["mercury","venus","mars","jupiter","saturn","uranus","neptune","pluto"] as const).map((planet, i) => {
          const [x,y] = xy(chart[planet].longitude, i % 2 ? 121 : 70);
          return <circle key={planet} cx={x} cy={y} r="3" fill="#adf1f0" className={s.glow}/>;
        })}
        {markers.map(({p, angle}) => <path key={p} d="M220 220H50" stroke={active === p ? "#f1d7a8" : "#ffffff44"}
          transform={"rotate(" + (-Number(angle)) + " 220 220)"}/>)}
      </svg>
      {markers.map(({p,x,y}) => <button type="button" key={p} disabled={!onSelect}
        aria-hidden={!onSelect} aria-label={"Explore " + placements[p][0]} aria-pressed={active === p}
        style={{left:x/4.4+"%", top:y/4.4+"%"}} onClick={() => onSelect?.(p)}>
        {{sun:"☉", moon:"☽", rising:"↑"}[p]}
      </button>)}
    </div>
    <p>{caption}</p>
  </aside>;
}

const placeName = (p: PlaceSearchResult) => [p.city, p.state, p.country].filter(Boolean).join(", ");

export function FirstDiscovery({birth, chart, onBack, onNext, initial, moonUncertain, limited}: {
  birth: FirstBirth;
  chart: NatalChart;
  onBack: () => void;
  onNext: (feedback: SkyFeedback) => void;
  initial?: SkyFeedback;
  moonUncertain?: boolean;
  limited?: boolean;
}) {
  const available = points(chart);
  const [feedback, setFeedback] = useState<SkyFeedback>(() => {
    const valid = limited ? {} as SkyFeedback : {...initial};
    if (moonUncertain) delete valid.moon;
    if (!available.includes("rising")) delete valid.rising;
    return valid;
  });
  const [active, setActive] = useState<Point>(() => available.find(p => feedback[p] === "yes") ?? "sun");
  const [more, setMore] = useState(false);
  const select = (p: Point) => {setActive(p); setMore(false);};
  const sign = signOf(chart, active);
  const [label, heading, framing] = placements[active];
  const [theme, example] = themes[sign];
  const uncertain = active === "moon" && moonUncertain;
  const choice = endorsedInsight(chart, feedback);

  function respond(value: "yes" | "no") {
    const next = {...feedback};
    if (next[active] === value) delete next[active];
    else {
      // Only an explicit endorsement influences the plan. Browsing changes nothing.
      if (value === "yes") for (const key of available) if (next[key] === "yes") delete next[key];
      next[active] = value;
    }
    setFeedback(next);
  }

  return <div className={s.shell}>
    <SkyArt chart={chart} caption={uncertain ? "An uncertain Moon" : sign + " " + label}
      active={active} onSelect={select}/>
    <section className={s.body}>
      <button type="button" className={s.back} onClick={onBack}>← Edit birth details</button>
      <span className={s.kicker}>A first look · {birth.display_name}</span>
      <h1>{heading}</h1>
      <div className={s.row}>{available.map(p =>
        <button type="button" key={p} onClick={() => select(p)} aria-pressed={p === active}>
          <strong>{placements[p][0]} {feedback[p] === "yes" && "♡"}</strong>
          {p === "moon" && moonUncertain ? "Uncertain" : signOf(chart,p)}
        </button>)}</div>
      <div aria-live="polite">
        {uncertain ? <p>The Moon changed signs around your birth. A closer birth time would help us tell which sign fits.</p> : <>
          <p>In astrology, {sign} {label} can suggest <strong>{theme}</strong>. {example}</p>
          {birth.birth_time_approximate && active !== "sun" &&
            <p className={s.note}>This placement may change with a more precise birth time.</p>}
          {chart.birthTimeUnknown && <p className={s.note}>These are noon estimates. Your rising sign needs a birth time.</p>}
          {more && <p>{framing}</p>}
        </>}
      </div>
      {!uncertain && <div className={s.row}>
        {!limited && <button type="button" aria-pressed={feedback[active] === "yes"} onClick={() => respond("yes")}>♡ That feels like me</button>}
        {!limited && <button type="button" aria-pressed={feedback[active] === "no"} onClick={() => respond("no")}>Not quite</button>}
        <button type="button" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Show less" : "Tell me more"}</button>
      </div>}
      {!limited && <p className={s.note} role="status">{choice ? "For your plan · " + choice : "Choose one idea for your plan, or keep going without one."}</p>}
      <button type="button" className={s.go} onClick={() => onNext(feedback)}>{limited ? "See my week reading" : "Choose my focus"} <span>→</span></button>
    </section>
  </div>;
}

export function FirstSky({initial = {}, onSubmit, busy, error, preview}: {
  initial?: Partial<FirstBirth>;
  onSubmit: (birth: FirstBirth) => void;
  busy?: boolean;
  error?: string;
  preview?: boolean;
}) {
  const [name, setName] = useState(initial.display_name ?? "");
  const [date, setDate] = useState(initial.birth_date ?? "");
  const [time, setTime] = useState(initial.birth_time?.slice(0,5) ?? "");
  const [mode, setMode] = useState(initial.birth_time_unknown ? "Unknown" : initial.birth_time_approximate ? "Approximate" : "Exact");
  const [place, setPlace] = useState<PlaceSearchResult | null>(() =>
    initial.birth_city && initial.birth_tz && initial.birth_lat != null && initial.birth_lng != null
      ? {id:0, city:initial.birth_city, state:initial.birth_state ?? "", country:initial.birth_country ?? "",
        latitude:initial.birth_lat, longitude:initial.birth_lng, timezone:initial.birth_tz}
      : null);
  const [query, setQuery] = useState(place ? placeName(place) : "");
  const [matches, setMatches] = useState<PlaceSearchResult[]>([]);
  const [status, setStatus] = useState("");
  const [retry, setRetry] = useState(0);
  const unknown = mode === "Unknown";
  const today = new Date();
  const max = new Date(today.getTime() - today.getTimezoneOffset()*60000).toISOString().slice(0,10);

  useEffect(() => {
    if (place || preview || query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("Finding places…");
      try {
        const res = await fetch("/api/geocode?q=" + encodeURIComponent(query.trim()), {signal:controller.signal});
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error();
        if (controller.signal.aborted) return;
        setMatches(data.places);
        setStatus(data.places.length ? "Choose your birthplace below." : "No matches. Try a nearby town or add the country.");
      } catch {
        if (!controller.signal.aborted) setStatus("City search unavailable.");
      }
    }, 350);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [place, preview, query, retry]);

  return <div className={s.shell}>
    <SkyArt stage={Number(!!date)+Number(!!place)+Number(unknown || !!time)}
      caption={place ? [place.city, place.state || place.country].filter(Boolean).join(", ") : "Your sky is taking shape"} />
    <form className={s.body} onSubmit={e => {
      e.preventDefault();
      if (busy) return;
      if (!place) {setStatus("Choose your birthplace from the search results."); return;}
      onSubmit({display_name:name.trim(),birth_date:date,birth_time:unknown ? null : time,
        birth_time_unknown:unknown,birth_time_approximate:mode === "Approximate",
        birth_city:place.city,birth_state:place.state,birth_country:place.country,
        birth_lat:place.latitude,birth_lng:place.longitude,birth_tz:place.timezone});
    }}>
      <span className={s.kicker}>Your birth chart</span>
      <h1>Let’s start with your sky.</h1>
      <p>{preview ? "Explore with a sample birth chart. Try changing how precisely you know the time." :
        "Your birthday and birthplace help us map the sky when you arrived."}</p>
      <fieldset disabled={busy}>
        <div className={s.pair}>
          <label>First name<input required readOnly={preview} value={name} pattern=".*\S.*" maxLength={80}
            autoComplete="given-name" onChange={e => setName(e.target.value)} /></label>
          <label>Birth date<input required type="date" readOnly={preview} value={date} max={max}
            autoComplete="bday" onChange={e => setDate(e.target.value)} /></label>
        </div>
        <label>Birthplace<input required readOnly={preview} autoComplete="off" maxLength={200} placeholder="City or town" value={query}
          onChange={e => {setQuery(e.target.value); setPlace(null); setStatus(""); setMatches([]);}}/></label>
        <div role="status">{status}</div>
        {status === "City search unavailable." && <button type="button" onClick={() => setRetry(n => n+1)}>Try again</button>}
        {!!matches.length && <div className={s.matches}>
          {matches.map(p => <button key={p.id} type="button" onClick={() => {
            setPlace(p); setQuery(placeName(p)); setMatches([]); setStatus("");
          }}>{placeName(p)}</button>)}
        </div>}
        <fieldset>
          <legend>Birth time</legend>
          <div className={s.row}>{["Exact","Approximate","Unknown"].map(m =>
            <button type="button" key={m} aria-pressed={mode === m} onClick={() => setMode(m)}>{m}</button>)}</div>
          {!unknown && <input aria-label="Local birth time" required type="time" readOnly={preview}
            value={time} onChange={e => setTime(e.target.value)} />}
          <p className={s.note}>{unknown ? "We’ll use local noon as an estimate and leave out your rising sign." :
            mode === "Approximate" ? "An estimate can change your rising sign and houses." :
            "Use local time at your birthplace to include your rising sign and houses."}</p>
        </fieldset>
      </fieldset>
      {!preview && <a className={s.note} href="/privacy" target="_blank" rel="noreferrer">How we handle your data ↗</a>}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className={s.go}>{busy ? "Mapping your sky…" : "Show me my chart"} <span>→</span></button>
    </form>
  </div>;
}
