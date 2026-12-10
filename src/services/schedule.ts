// ─────────────────────────────────────────────────────────────────────────────
// GoodFilm — Upcoming / recent release schedule for followed titles.
// Shared by the Schedule tab (calendar view) and the notifications bell
// (detects releases that passed since the user last checked).
// ─────────────────────────────────────────────────────────────────────────────

import { tmdbFetch } from "./tmdb";
import { mapWithConcurrency } from "../utils/library";
import { POSTER_BASE } from "../config";
import type { LibraryItem, MediaType, UserLibrary } from "../types";

export type ScheduleEntry = {
  key: string;            // `${mediaType}-${tmdbId}` — stable per title, used for dedupe + "seen" tracking
  tmdbId: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null;
  date: string;           // ISO date (YYYY-MM-DD)
  kind: "episode" | "premiere";
  season?: number;
  episode?: number;
  episodeName?: string;
};

type TMDbEpisodeStub = {
  air_date: string | null;
  episode_number: number;
  season_number: number;
  name: string;
};

function uniqueFollowedItems(library: UserLibrary): LibraryItem[] {
  const seen = new Set<string>();
  const result: LibraryItem[] = [];
  for (const item of [...library.watchlist, ...library.watchingItems, ...(library.waitingItems || [])]) {
    const k = `${item.mediaType}-${item.id}`;
    if (seen.has(k)) continue;
    seen.add(k);
    result.push(item);
  }
  return result;
}

async function entryForItem(item: LibraryItem): Promise<ScheduleEntry | null> {
  try {
    if (item.mediaType === "tv") {
      const data = await tmdbFetch<{
        next_episode_to_air: TMDbEpisodeStub | null;
        last_episode_to_air: TMDbEpisodeStub | null;
      }>(`/tv/${item.id}`);
      // Prefer the next upcoming episode; fall back to the most recent one
      // (covers "just aired" for the notifications check).
      const ep = data.next_episode_to_air || data.last_episode_to_air;
      if (!ep?.air_date) return null;
      return {
        key: `tv-${item.id}`,
        tmdbId: item.id,
        mediaType: "tv",
        title: item.title,
        posterPath: item.posterPath,
        date: ep.air_date,
        kind: "episode",
        season: ep.season_number,
        episode: ep.episode_number,
        episodeName: ep.name,
      };
    }
    const data = await tmdbFetch<{ release_date: string | null }>(`/movie/${item.id}`);
    if (!data.release_date) return null;
    return {
      key: `movie-${item.id}`,
      tmdbId: item.id,
      mediaType: "movie",
      title: item.title,
      posterPath: item.posterPath,
      date: data.release_date,
      kind: "premiere",
    };
  } catch {
    return null;
  }
}

/** Fetches one upcoming/last-known date per followed title (watchlist + watching + waiting). */
export async function fetchScheduleForLibrary(library: UserLibrary): Promise<ScheduleEntry[]> {
  const items = uniqueFollowedItems(library);
  const entries = await mapWithConcurrency(items, 4, entryForItem);
  return entries.filter((e): e is ScheduleEntry => e !== null).sort((a, b) => a.date.localeCompare(b.date));
}

export function posterUrl(posterPath: string | null): string | null {
  return posterPath ? `${POSTER_BASE}${posterPath}` : null;
}
