import {
  TMDB_API_KEY, TMDB_BEARER, USE_BEARER,
  API_BASE, IMDB_API_BASE,
} from "../config";
import type { MediaItem, MediaType, LibraryItem, IMDbTitleData } from "../types";
import { getTitle, getYear } from "../utils/library";

// ── Request helpers ───────────────────────────────────────────────────────────

function getHeaders(): Record<string, string> {
  if (USE_BEARER) {
    return {
      Authorization: `Bearer ${TMDB_BEARER}`,
      "Content-Type": "application/json",
    };
  }
  return { "Content-Type": "application/json" };
}

function buildUrl(
  path: string,
  params?: Record<string, string | number | undefined>
): string {
  const url = new URL(`${API_BASE}${path}`);
  if (!USE_BEARER && TMDB_API_KEY) url.searchParams.set("api_key", TMDB_API_KEY);
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  });
  return url.toString();
}

// ── In-memory request cache ───────────────────────────────────────────────────
// Prevents duplicate TMDB calls when multiple components request the same
// endpoint (e.g. a movie shown in a rail and then opened in the detail panel).
// TTL: 1 min for search results (volatile), 5 min for everything else.

const _tmdbCache = new Map<string, { data: unknown; exp: number }>();

// Identical requests already on the wire share one promise (e.g. React
// StrictMode running an effect twice, or two rails asking for the same list).
const _inFlight = new Map<string, Promise<unknown>>();

// ── Concurrency limiter ───────────────────────────────────────────────────────
// TMDB rate-limits bursts (~40–50 req/s per IP) and answers with 429. The home
// screen alone asks for ~45 lists at once, so cap how many are in flight.

const MAX_CONCURRENT = 6;
let _active = 0;
// Higher priority jumps ahead of what's already queued — without this, a
// detail-page fetch issued while ~100+ Home-page list/logo requests are
// still queued/retrying has to wait behind all of them, which can look like
// the detail page is stuck for tens of seconds.
const _queue: Array<{ resolve: () => void; priority: number }> = [];

async function withSlot<T>(task: () => Promise<T>, priority = 0): Promise<T> {
  if (_active >= MAX_CONCURRENT) {
    await new Promise<void>(resolve => {
      const insertAt = _queue.findIndex(q => q.priority < priority);
      const entry = { resolve, priority };
      if (insertAt === -1) _queue.push(entry);
      else _queue.splice(insertAt, 0, entry);
    }); // slot is handed over, count unchanged
  } else {
    _active++;
  }
  try {
    return await task();
  } finally {
    const next = _queue.shift();
    if (next) next.resolve();
    else _active--;
  }
}

class TmdbHttpError extends Error {
  status: number;
  retryAfterMs: number | null;
  constructor(status: number, retryAfterMs: number | null, path: string) {
    super(`TMDB failed: ${status} ${path}`);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

async function fetchOnce<T>(url: string, path: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(url, { headers: getHeaders(), signal: controller.signal });
    if (!res.ok) {
      const ra = Number(res.headers.get("Retry-After"));
      throw new TmdbHttpError(res.status, Number.isFinite(ra) && ra > 0 ? ra * 1000 : null, path);
    }
    return await res.json() as T;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWithRetry<T>(url: string, path: string, priority = 0): Promise<T> {
  const MAX_ATTEMPTS = 4;
  for (let attempt = 1; ; attempt++) {
    try {
      return await withSlot(() => fetchOnce<T>(url, path), priority);
    } catch (err) {
      // Retry only what can succeed later: rate limits, server errors, network/timeouts.
      const status = err instanceof TmdbHttpError ? err.status : 0;
      const retryable = status === 0 || status === 429 || status >= 500;
      if (!retryable || attempt >= MAX_ATTEMPTS) throw err;
      const backoff = 500 * 2 ** (attempt - 1) + Math.random() * 250;
      const hinted = err instanceof TmdbHttpError ? err.retryAfterMs : null;
      await sleep(Math.min(hinted ?? backoff, 8_000));
    }
  }
}

export async function tmdbFetch<T>(
  path: string,
  params?: Record<string, string | number | undefined>,
  priority = 0
): Promise<T> {
  const url = buildUrl(path, params);
  const hit = _tmdbCache.get(url);
  if (hit && hit.exp > Date.now()) return hit.data as T;

  const pending = _inFlight.get(url);
  if (pending) return pending as Promise<T>;

  const request = fetchWithRetry<T>(url, path, priority)
    .then((data) => {
      const ttl = path.includes("/search/") ? 60_000 : 300_000;
      _tmdbCache.set(url, { data, exp: Date.now() + ttl });

      // Prevent unbounded growth — evict oldest 50 when over 200 entries
      if (_tmdbCache.size > 200) {
        const keys = Array.from(_tmdbCache.keys()).slice(0, 50);
        keys.forEach(k => _tmdbCache.delete(k));
      }
      return data;
    })
    .finally(() => { _inFlight.delete(url); });

  _inFlight.set(url, request);
  return request;
}

// ── Logo fetching ─────────────────────────────────────────────────────────────

type LogoResult = { path: string | null; width: number; height: number };

const logoCache = new Map<string, LogoResult>();
const logoInflight = new Map<string, Promise<LogoResult>>();

// Every poster card asks for its logo on mount. Cap logos below MAX_CONCURRENT
// so hundreds of them can't take every tmdbFetch slot and stall the home lists.
const LOGO_MAX_CONCURRENT = 4;
let logoActive = 0;
const logoQueue: Array<() => void> = [];

async function withLogoSlot<T>(fn: () => Promise<T>): Promise<T> {
  if (logoActive >= LOGO_MAX_CONCURRENT) {
    await new Promise<void>(resolve => logoQueue.push(resolve)); // slot is handed over, count unchanged
  } else {
    logoActive++;
  }
  try {
    return await fn();
  } finally {
    const next = logoQueue.shift();
    if (next) next();
    else logoActive--;
  }
}

export function fetchTMDBLogoPath(
  mediaType: MediaType,
  id: number
): Promise<LogoResult> {
  const cacheKey = `${mediaType}-${id}`;
  const cached = logoCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);
  const pending = logoInflight.get(cacheKey);
  if (pending) return pending;

  const request = withLogoSlot(() => loadTMDBLogo(mediaType, id, cacheKey))
    .finally(() => logoInflight.delete(cacheKey));
  logoInflight.set(cacheKey, request);
  return request;
}

async function loadTMDBLogo(
  mediaType: MediaType,
  id: number,
  cacheKey: string
): Promise<LogoResult> {
  try {
    const path = mediaType === "movie" ? `/movie/${id}/images` : `/tv/${id}/images`;
    const data = await tmdbFetch<{
      logos?: Array<{
        file_path?: string | null;
        iso_639_1?: string | null;
        vote_average?: number;
        width?: number;
        height?: number;
      }>;
    }>(path, { include_image_language: "en,null" });

    const logos = Array.isArray(data.logos) ? data.logos : [];
    const best = logos
      .filter(l => Boolean(l.file_path) && Boolean(l.width) && Boolean(l.height))
      .map(l => {
        const w = l.width  || 0;
        const h = l.height || 0;
        const ratio  = h > 0 ? w / h : 0;
        const area   = w * h;
        const langScore    = l.iso_639_1 === "en" ? 3 : l.iso_639_1 === null ? 2 : 1;
        const extremePen   = ratio > 8 ? 3 : ratio > 6 ? 1.5 : 0;
        const tinyPen      = h < 120 ? 2 : h < 180 ? 1 : 0;
        const shapeBonus   = ratio >= 2.2 && ratio <= 5.8 ? 2 : ratio >= 1.6 && ratio <= 6.6 ? 1 : 0;
        const qualityScore = langScore * 1_000_000 + shapeBonus * 100_000 + area + (l.vote_average || 0) * 1_000 - extremePen * 100_000 - tinyPen * 100_000;
        return { ...l, w, h, qualityScore };
      })
      .sort((a, b) => b.qualityScore - a.qualityScore)[0];

    const result: LogoResult = { path: best?.file_path || null, width: best?.w || 0, height: best?.h || 0 };
    logoCache.set(cacheKey, result);
    return result;
  } catch {
    // Not cached: a transient 429 shouldn't hide this title's logo for the whole session
    return { path: null, width: 0, height: 0 };
  }
}

// ── TMDB search match ─────────────────────────────────────────────────────────

export async function searchTMDBMatchForLibraryItem(
  item: LibraryItem
): Promise<MediaItem | null> {
  const path      = item.mediaType === "tv" ? "/search/tv" : "/search/movie";
  const yearParam = item.mediaType === "tv" ? "first_air_date_year" : "year";
  const query     = item.title.replace(/\([^)]*\)/g, "").trim();
  const params: Record<string, string | number | undefined> = { query };
  if (item.year && item.year !== "—") params[yearParam] = item.year;

  const res     = await tmdbFetch<{ results: MediaItem[] }>(path, params);
  const results = res.results || [];
  if (!results.length) return null;

  const norm  = query.toLowerCase();
  const exact = results.find(c => getTitle(c).toLowerCase() === norm && getYear(c) === item.year);
  if (exact) return exact;

  const sameYear = results.find(c => getYear(c) === item.year);
  return sameYear ?? results[0] ?? null;
}

// ── IMDb API ──────────────────────────────────────────────────────────────────

export async function imdbFetchTitle(imdbId: string): Promise<IMDbTitleData | null> {
  try {
    const res = await fetch(`${IMDB_API_BASE}/titles/${imdbId}`, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export function extractIMDbRating(data: IMDbTitleData | null): number | null {
  if (!data) return null;
  const v = data.rating?.aggregateRating ?? data.ratingsSummary?.aggregateRating;
  return typeof v === "number" ? v : null;
}

export function extractIMDbVotes(data: IMDbTitleData | null): number | null {
  if (!data) return null;
  const v = data.rating?.voteCount ?? data.ratingsSummary?.voteCount;
  return typeof v === "number" ? v : null;
}
