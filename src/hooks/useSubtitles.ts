import { useEffect, useState } from "react";

export type SubtitleTrack = { url: string; label: string } | null;

// Per imdbId+lang, so switching servers/episodes on the same title doesn't re-fetch.
const _cache = new Map<string, SubtitleTrack>();

/**
 * English subtitle VTT URL for a title, via /api/subtitles (OpenSubtitles).
 * Pass season/episode for a TV episode's own subtitle instead of the show's.
 * Returns null while loading, on failure, or when the API isn't configured —
 * callers should treat null as "use the player's own subtitle menu instead".
 */
export function useSubtitles(
  imdbId: string | null | undefined,
  season?: number,
  episode?: number
): SubtitleTrack {
  const [track, setTrack] = useState<SubtitleTrack>(null);
  const key = imdbId ? `${imdbId}:${season ?? ""}:${episode ?? ""}` : null;

  useEffect(() => {
    if (!imdbId || !key) {
      setTrack(null);
      return;
    }
    const cached = _cache.get(key);
    if (cached !== undefined) {
      setTrack(cached);
      return;
    }
    let alive = true;
    setTrack(null);
    const params = new URLSearchParams({ imdb: imdbId, lang: "en" });
    if (season && episode) {
      params.set("season", String(season));
      params.set("episode", String(episode));
    }
    fetch(`/api/subtitles?${params}`)
      .then((r) => (r.ok ? { url: r.url, label: "English" } : null))
      .then((result) => {
        _cache.set(key, result);
        if (alive) setTrack(result);
      })
      .catch(() => {
        _cache.set(key, null);
        if (alive) setTrack(null);
      });
    return () => { alive = false; };
  }, [imdbId, key, season, episode]);

  return track;
}
