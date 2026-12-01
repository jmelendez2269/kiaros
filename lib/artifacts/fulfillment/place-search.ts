/**
 * Birthplace lookup for the founder Etsy intake form.
 *
 * Uses the Open-Meteo geocoding API because one response carries everything
 * the chart needs: coordinates, the first-level region (state / province),
 * the country and the place's own IANA timezone. The timezone comes from the
 * place, never from the operator's browser.
 */

export interface PlaceSearchResult {
  id: number;
  city: string;
  state: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

type PlaceSearchResponse =
  | { success: true; data: PlaceSearchResult[] }
  | { success: false; error: string };

interface OpenMeteoPlace {
  id?: number;
  name?: string;
  latitude?: number;
  longitude?: number;
  timezone?: string;
  country?: string;
  admin1?: string;
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * Accepts "Portland", "Portland, Oregon" or "Portland, OR, United States".
 * The first part is the place name; any later parts narrow by state or country.
 */
export async function searchBirthplaces(query: string): Promise<PlaceSearchResponse> {
  const [name = "", ...qualifiers] = query.split(",").map((part) => part.trim()).filter(Boolean);
  if (name.length < 2) return { success: true, data: [] };

  const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
  url.searchParams.set("name", name.slice(0, 100));
  // Qualifiers are matched here, not by Open-Meteo, so partial ones like "Calif"
  // still work. That means the provider's cap applies before they narrow
  // anything, so a qualified search asks for the most it allows (100): a common
  // name like "Springfield" can have its wanted match well past the first 30.
  url.searchParams.set("count", qualifiers.length > 0 ? "100" : "10");
  url.searchParams.set("language", "en");
  url.searchParams.set("format", "json");

  let payload: { results?: OpenMeteoPlace[] };
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return { success: false, error: "Place search is unavailable right now." };
    payload = (await response.json()) as { results?: OpenMeteoPlace[] };
  } catch {
    return { success: false, error: "Place search is unavailable right now." };
  }

  const places: PlaceSearchResult[] = [];
  for (const place of payload.results ?? []) {
    if (
      typeof place.id !== "number" ||
      !place.name ||
      typeof place.latitude !== "number" ||
      typeof place.longitude !== "number" ||
      !place.timezone
    ) {
      continue;
    }
    places.push({
      id: place.id,
      city: place.name,
      state: place.admin1 ?? "",
      country: place.country ?? "",
      latitude: place.latitude,
      longitude: place.longitude,
      timezone: place.timezone,
    });
  }

  const wanted = qualifiers.map(normalize);
  const filtered = wanted.length === 0
    ? places
    : places.filter((place) => {
        const haystack = [place.state, place.country].map(normalize);
        // "Ore" matches "Oregon". If no result matches every term, all results are returned instead.
        return wanted.every((term) => haystack.some((field) => field.includes(term)));
      });

  return { success: true, data: (filtered.length > 0 ? filtered : places).slice(0, 8) };
}
