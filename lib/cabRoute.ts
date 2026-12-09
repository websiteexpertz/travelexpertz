type Coordinates = {
  longitude: number;
  latitude: number;
};

type NominatimResult = {
  lat?: string;
  lon?: string;
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    municipality?: string;
    county?: string;
    state?: string;
    country?: string;
    country_code?: string;
  };
};

type OsrmRouteResult = {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
  }>;
};

function normalizeLocation(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}, ]/gu, "")
    .toLocaleLowerCase()
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function getLocationWords(value: string) {
  return normalizeLocation(value).flatMap((part) => part.split(/\s+/));
}

async function geocodeLocation(query: string): Promise<Coordinates> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "10");
  url.searchParams.set("countrycodes", "in");
  url.searchParams.set("addressdetails", "1");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "YatraExpertz/1.0 (cab booking route lookup)",
      },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 300 },
    });
  } catch {
    throw new Error("Location lookup is temporarily unavailable.");
  }
  if (!response.ok) {
    throw new Error("Location lookup is temporarily unavailable.");
  }

  const results = (await response.json()) as NominatimResult[];
  const queryWords = getLocationWords(query).filter(
    (word) => word.length > 1 && !/^\d+$/.test(word),
  );
  const candidates = results
    .filter(
      (result) =>
        result.address?.country_code === "in" &&
        Number.isFinite(Number(result.lat)) &&
        Number.isFinite(Number(result.lon)),
    )
    .map((result, index) => {
      const contextWords = getLocationWords(
        [
          result.display_name,
          result.address?.city,
          result.address?.town,
          result.address?.village,
          result.address?.municipality,
          result.address?.county,
          result.address?.state,
        ]
          .filter(Boolean)
          .join(", "),
      );
      const score = queryWords.reduce((total, word) => {
        const matchingWord = contextWords.find(
          (candidateWord) =>
            candidateWord === word ||
            candidateWord.startsWith(word) ||
            candidateWord.includes(word),
        );
        if (!matchingWord) return total + 100;
        if (matchingWord === word) return total;
        return total + 1;
      }, 0);
      return { result, index, score };
    })
    .filter(
      ({ score }) => score < 100 && queryWords.length > 0,
    )
    .sort((first, second) => first.score - second.score || first.index - second.index);

  const best = candidates[0]?.result;
  if (!best) {
    throw new Error(
      `Could not find a routable location for "${query}". Choose a suggested location and try again.`,
    );
  }

  return { longitude: Number(best.lon), latitude: Number(best.lat) };
}

export async function calculateCabRoute(
  pickup: string,
  dropoff: string,
  stops: string[] = [],
) {
  const locations = await Promise.all(
    [pickup, ...stops, dropoff].map(geocodeLocation),
  );
  const routeCoordinates = locations
    .map(({ longitude, latitude }) => `${longitude},${latitude}`)
    .join(";");
  const url = new URL(
    `https://router.project-osrm.org/route/v1/driving/${routeCoordinates}`,
  );
  url.searchParams.set("overview", "false");
  url.searchParams.set("steps", "false");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 300 },
    });
  } catch {
    throw new Error("Route calculation is temporarily unavailable.");
  }
  if (!response.ok) {
    throw new Error("Route calculation is temporarily unavailable.");
  }

  const data = (await response.json()) as OsrmRouteResult;
  const route = data.routes?.[0];
  if (
    !route ||
    data.code !== "Ok" ||
    typeof route.distance !== "number" ||
    !Number.isFinite(route.distance) ||
    typeof route.duration !== "number" ||
    !Number.isFinite(route.duration)
  ) {
    throw new Error(
      "No driving route was found for these locations. Choose another pickup or drop-off location.",
    );
  }

  const distanceKm = Math.round((route.distance / 1000) * 10) / 10;
  const durationMinutes = Math.max(1, Math.ceil(route.duration / 60));
  if (distanceKm < 1 || distanceKm > 5000) {
    throw new Error("The driving route must be between 1 and 5,000 km.");
  }

  return { distanceKm, durationMinutes };
}
