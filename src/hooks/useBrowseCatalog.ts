import { useEffect, useState } from "react";
import { tmdbFetch } from "../services/tmdb";
import type { MediaType } from "../types";

export type CatalogOption = { value: string; label: string };

type CatalogState = {
  genres: CatalogOption[];
  services: CatalogOption[];
  countries: CatalogOption[];
  languages: CatalogOption[];
};

const cache: Partial<Record<MediaType, CatalogState>> = {};

/** Genre/watch-provider/country/language option lists for the browse filter dropdowns — fetched once per media type and cached for the session. */
export function useBrowseCatalog(mediaType: MediaType): CatalogState {
  const [state, setState] = useState<CatalogState>(
    cache[mediaType] ?? { genres: [], services: [], countries: [], languages: [] }
  );

  useEffect(() => {
    if (cache[mediaType]) { setState(cache[mediaType]!); return; }
    let cancelled = false;

    Promise.all([
      tmdbFetch<{ genres: Array<{ id: number; name: string }> }>(`/genre/${mediaType}/list`),
      tmdbFetch<{ results: Array<{ provider_id: number; provider_name: string }> }>(
        `/watch/providers/${mediaType}`,
        { watch_region: "US" }
      ),
      tmdbFetch<Array<{ iso_3166_1: string; english_name: string }>>("/configuration/countries"),
      tmdbFetch<{ iso_639_1: string; english_name: string }[]>("/configuration/languages"),
    ])
      .then(([genreRes, providerRes, countryRes, languageRes]) => {
        if (cancelled) return;
        const next: CatalogState = {
          genres: genreRes.genres.map((g) => ({ value: String(g.id), label: g.name })),
          services: providerRes.results
            .slice(0, 30)
            .map((p) => ({ value: String(p.provider_id), label: p.provider_name }))
            .sort((a, b) => a.label.localeCompare(b.label)),
          countries: countryRes
            .map((c) => ({ value: c.iso_3166_1, label: c.english_name }))
            .sort((a, b) => a.label.localeCompare(b.label)),
          languages: languageRes
            .filter((l) => l.english_name)
            .map((l) => ({ value: l.iso_639_1, label: l.english_name }))
            .sort((a, b) => a.label.localeCompare(b.label)),
        };
        cache[mediaType] = next;
        setState(next);
      })
      .catch((err) => { console.error("useBrowseCatalog failed:", err); });

    return () => { cancelled = true; };
  }, [mediaType]);

  return state;
}
