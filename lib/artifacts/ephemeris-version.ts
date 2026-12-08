/**
 * The astronomia version every Etsy artifact states in its provenance line.
 *
 * Kept as a constant, not read from node_modules, because these modules are
 * also imported by browser-side admin screens. scripts/check-ephemeris-version.mts
 * fails if it ever disagrees with the installed package (package-lock.json pins it).
 */
export const ASTRONOMIA_VERSION = "4.3.1" as const;
