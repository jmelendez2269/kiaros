"use client";

import type { NatalChart } from "@/types/blueprint";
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
function points(chart: NatalChart): Point[] {
  return chart.birthTimeUnknown || !chart.rising ? ["sun", "moon"] : ["sun", "moon", "rising"];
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
