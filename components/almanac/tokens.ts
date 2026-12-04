/**
 * Almanac design tokens — Obsidian palette.
 *
 * Token names kept stable (K.copper, K.bg, etc.) so component code doesn't
 * have to change. Values are hex equivalents of the Obsidian theme defined
 * in app/globals.css :root, so /today and /year/month feel like the same
 * product as /year/year (CosmicCalendar) and the rest of the app.
 *
 * Why hex (not hsl()): components concatenate alpha suffixes — `${K.copper}22`,
 * `${tone}44` — which requires hex literals. If we ever migrate to Tailwind
 * classes, this file goes away.
 */
export const K = {
  // ── palette ── The neutrals (bg*, ink*, line*, midnight, borderStrong) are
  // the theme's own CSS variables, so Obsidian, Celestial and Dawn all apply.
  // Never append hex alpha to them (`${K.bg}88`); write hsl(var(--stone-950) / 0.53).
  // The accents below stay hex: they are feature and meaning colours, not theme ones.
  bg: "hsl(var(--stone-950))",        // stone-950: follows the theme
  bg2: "hsl(var(--stone-900))",       // stone-900
  bg3: "hsl(var(--stone-850))",       // stone-850
  bg4: "hsl(var(--stone-800))",       // stone-800
  line: "hsl(var(--bone) / 0.10)",
  lineHi: "hsl(var(--bone) / 0.18)",
  ink: "hsl(var(--bone))",       // bone
  inkDim: "hsl(var(--bone-muted))",    // bone-muted
  inkSoft: "hsl(var(--bone-muted) / 0.62)",   // borders and non-text only — use inkDim for text
  inkFaint: "hsl(var(--bone) / 0.4)",
  // "copper" / "brick" keep their slot names but now resolve to Obsidian's
  // hero violet — same role (primary accent) as leather-* in /calendar.
  brick: "#5a3eba",
  brickHi: "#704bd2",   // leather-500
  copper: "#a98aef",    // leather-400
  copperHi: "#c7b3f5",  // leather-300
  violetDim: "#bba3f3", // dim violet for labels and glyphs (contrast fix)
  violetOutline: "#7b64c4", // violet outline chips (contrast fix)
  aspectSquare: "#8466e6", // square aspect glyph (design)
  borderStrong: "hsl(var(--bone-muted) / 0.62)", // strong border for UI controls (contrast fix)
  ember: "#df9b3f",     // ember-400 — amber, used sparingly for warm signal
  sage: "#6798cb",      // moss-400 — Obsidian's "moss" is steel blue
  plum: "#b08cdc",      // plum-400
  midnight: "hsl(var(--stone-950))",  // stone-950 — for gradient anchors
  starlight: "#c1dcef", // moss-200 — pale steel
  // ── brand accents ── Stelloquy / Kairos identity, anchored on leather
  kairos: "#704bd2",
  kairosHi: "#a98aef",
  kairosLo: "#5a3eba",
  prism: "#4ee7fd",     // unchanged — distinct cyan accent
  // Stelloquy orb blues — cool counterweight to the violet accents
  stelloBlue: "#1a6ae8",
  stelloBlueDeep: "#163a86",
  stelloBlueSoft: "#8cc4f5", // readable blue for text/labels on dark
  chronos: "#df9b3f",   // amber
  // ── feature hues ── give each section its own colour (see feature-tones.ts)
  rose: "#e88fb4",      // Calendar
  mint: "#7dd6a0",      // Blueprint
  coral: "#f0907a",     // Self
  // ── fonts ──
  // Two typefaces: Fraunces (headings) and Figtree (everything else).
  // fMono is kept as a name for data and small labels but is Figtree too;
  // numbers line up via tabular figures, not a monospace face.
  fSerif: "var(--font-display), Georgia, serif",
  fBody: "var(--font-body), ui-sans-serif, system-ui, sans-serif",
  fMono: "var(--font-body), ui-sans-serif, system-ui, sans-serif",
  fDisplay: "var(--font-almanac-display), \"Trajan Pro\", serif",
} as const;

// Unicode glyphs — astrological. Index by planet or sign name.
export const GLYPH = {
  sun: "☉",
  moon: "☽",
  mercury: "☿",
  venus: "♀",
  mars: "♂",
  jupiter: "♃",
  saturn: "♄",
  uranus: "♅",
  neptune: "♆",
  pluto: "♇",
  northNode: "☊",
  southNode: "☋",
  chiron: "⚷",
  ascendant: "AC",
  aries: "♈",
  taurus: "♉",
  gemini: "♊",
  cancer: "♋",
  leo: "♌",
  virgo: "♍",
  libra: "♎",
  scorpio: "♏",
  sagittarius: "♐",
  capricorn: "♑",
  aquarius: "♒",
  pisces: "♓",
  conjunction: "☌",
  opposition: "☍",
  square: "□",
  trine: "△",
  sextile: "⚹",
} as const;

export type GlyphKey = keyof typeof GLYPH;
export type AspectKind = "conjunction" | "opposition" | "square" | "trine" | "sextile";
