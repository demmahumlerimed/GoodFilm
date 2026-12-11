import { useEffect, useState } from "react";
import { tmdbFetch } from "../services/tmdb";
import { omdbFetch } from "../services/omdb";
import { getTitle } from "../utils/library";
import { useDebouncedValue } from "./useDebouncedValue";
import type { MediaItem } from "../types";

type OmdbSearchItem = { Title: string; Year: string; imdbID: string; Type: string; Poster: string };

/**
 * TMDB multi-search + OMDB title merge, shared by the navbar's search overlay
 * wherever it's mounted (Home's TopPillNav and the detail page's copy of it).
 */
export function useMultiSearch(query: string) {
  const [results, setResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debouncedQuery = useDebouncedValue(query, 400);

  useEffect(() => {
    const q = debouncedQuery.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);

    Promise.all([
      tmdbFetch<{ results: MediaItem[] }>("/search/multi", { query: q, include_adult: "false" }),
      omdbFetch({ s: q, type: "movie" }).catch(() => null),
      omdbFetch({ s: q, type: "series" }).catch(() => null),
    ])
      .then(async ([tmdbRes, omdbMovies, omdbSeries]) => {
        const tmdbResults = (tmdbRes.results || []).filter(
          (x) => x.media_type === "movie" || x.media_type === "tv"
        );

        const omdbItems = [
          ...((omdbMovies as { Search?: OmdbSearchItem[] } | null)?.Search || []),
          ...((omdbSeries as { Search?: OmdbSearchItem[] } | null)?.Search || []),
        ];

        const tmdbTitles = new Set(tmdbResults.map((r) => getTitle(r).toLowerCase()));
        const extraTitles = omdbItems
          .filter((o) => !tmdbTitles.has(o.Title.toLowerCase()))
          .slice(0, 5);

        let extras: MediaItem[] = [];
        if (extraTitles.length > 0) {
          const extraFetches = await Promise.allSettled(
            extraTitles.map((o) =>
              tmdbFetch<{ results: MediaItem[] }>("/search/multi", {
                query: o.Title,
                year: o.Year?.slice(0, 4),
                include_adult: "false",
              })
                .then((r) =>
                  (r.results || [])
                    .filter((x) => x.media_type === "movie" || x.media_type === "tv")
                    .slice(0, 1)
                )
                .catch(() => [])
            )
          );
          extras = extraFetches
            .filter((r): r is PromiseFulfilledResult<MediaItem[]> => r.status === "fulfilled")
            .flatMap((r) => r.value);
        }

        const seen = new Set<number>();
        const merged = [...tmdbResults, ...extras].filter((item) => {
          if (seen.has(item.id)) return false;
          seen.add(item.id);
          return true;
        });

        setResults(merged);
        setError(null);
      })
      .catch(() => setError("Search request failed."))
      .finally(() => setLoading(false));
  }, [debouncedQuery]);

  return { results, loading, error };
}
